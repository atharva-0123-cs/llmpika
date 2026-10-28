import type { PersistStorage, StorageValue } from 'zustand/middleware'

const DB_NAME = 'pika-secrets'
const STORE_NAME = 'keys'
const KEY_ID = 'settings-key'
const PREFIX = 'enc:v1:'
const SECRET_FIELDS = ['localApiKey', 'externalApiKey'] as const

let keyPromise: Promise<CryptoKey | null> | null = null
let warned = false
let writeQueue: Promise<void> = Promise.resolve()

function storage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage
  } catch {
    return null
  }
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

function transactionDone(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve()
    transaction.onerror = () => reject(transaction.error)
    transaction.onabort = () => reject(transaction.error)
  })
}

let dbPromise: Promise<IDBDatabase | null> | null = null

function database(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null)
  dbPromise ??= new Promise((resolve) => {
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) {
        request.result.createObjectStore(STORE_NAME)
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => resolve(null)
  })
  return dbPromise
}

async function loadKey(): Promise<CryptoKey | null> {
  if (!globalThis.crypto?.subtle) return null
  const db = await database()
  if (!db) return null

  const existing = await requestResult(
    db.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).get(KEY_ID),
  ).catch(() => null)
  if (existing instanceof CryptoKey) return existing

  const key = await crypto.subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
  const transaction = db.transaction(STORE_NAME, 'readwrite')
  transaction.objectStore(STORE_NAME).put(key, KEY_ID)
  await transactionDone(transaction)
  return key
}

function encryptionKey(): Promise<CryptoKey | null> {
  keyPromise ??= loadKey().catch(() => null)
  return keyPromise
}

function toBase64(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary)
}

function fromBase64(value: string): Uint8Array {
  const binary = atob(value)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index)
  }
  return bytes
}

async function encrypt(key: CryptoKey, value: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const encoded = new TextEncoder().encode(value)
  const encrypted = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded),
  )
  const payload = new Uint8Array(iv.length + encrypted.length)
  payload.set(iv)
  payload.set(encrypted, iv.length)
  return `${PREFIX}${toBase64(payload)}`
}

async function decrypt(key: CryptoKey, value: string): Promise<string> {
  const payload = fromBase64(value.slice(PREFIX.length))
  const decrypted = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: payload.slice(0, 12) },
    key,
    payload.slice(12),
  )
  return new TextDecoder().decode(decrypted)
}

function secretsOf(state: Record<string, unknown>) {
  return SECRET_FIELDS.flatMap((field) => {
    const value = state[field]
    return typeof value === 'string' && value ? [{ field, value }] : []
  })
}

function warnUnavailable() {
  if (warned) return
  warned = true
  console.warn(
    '[pika] Secure storage is unavailable in this browser context. API keys will not be persisted.',
  )
}

async function protectState<S extends object>(
  state: S,
  key: CryptoKey | null,
): Promise<S> {
  const next = { ...state } as Record<string, unknown>
  for (const { field, value } of secretsOf(next)) {
    if (value.startsWith(PREFIX)) continue
    if (!key) {
      next[field] = ''
      warnUnavailable()
      continue
    }
    next[field] = await encrypt(key, value)
  }
  return next as S
}

function enqueueWrite(task: () => Promise<void>): Promise<void> {
  const next = writeQueue.then(task, task)
  writeQueue = next.catch(() => undefined)
  return next
}

export function createSecureSettingsStorage<S extends object>(): PersistStorage<S> {
  return {
    async getItem(name: string): Promise<StorageValue<S> | null> {
      const store = storage()
      const raw = store?.getItem(name)
      if (!store || !raw) return null

      let parsed: StorageValue<S>
      try {
        parsed = JSON.parse(raw) as StorageValue<S>
      } catch {
        return null
      }
      if (!parsed || typeof parsed !== 'object' || !parsed.state) return null

      const state = parsed.state as Record<string, unknown>
      const key = await encryptionKey()
      let needsMigration = false

      for (const { field, value } of secretsOf(state)) {
        if (!value.startsWith(PREFIX)) {
          needsMigration = true
          continue
        }
        if (!key) {
          state[field] = ''
          continue
        }
        try {
          state[field] = await decrypt(key, value)
        } catch {
          state[field] = ''
        }
      }

      if (needsMigration) {
        await this.setItem(name, parsed)
      }
      return parsed
    },

    setItem(name: string, value: StorageValue<S>): Promise<void> {
      return enqueueWrite(async () => {
        const store = storage()
        if (!store) return
        const key = await encryptionKey()
        const state = await protectState(value.state, key)
        store.setItem(name, JSON.stringify({ ...value, state }))
      })
    },

    removeItem(name: string): Promise<void> {
      return enqueueWrite(async () => {
        storage()?.removeItem(name)
      })
    },
  }
}
