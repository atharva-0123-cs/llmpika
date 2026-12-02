import { useCallback, useEffect, useRef, useState } from 'react'
import { getConnectionConfig, useSettingsStore } from '@/lib/settings-store'
import { checkConnection } from '@/lib/llama/health'

export type ConnectionState = 'checking' | 'online' | 'offline'

export function useConnectionStatus() {
  const provider = useSettingsStore((state) => state.provider)
  const localBaseUrl = useSettingsStore((state) => state.localBaseUrl)
  const localApiKey = useSettingsStore((state) => state.localApiKey)
  const externalProvider = useSettingsStore((state) => state.externalProvider)
  const externalBaseUrl = useSettingsStore((state) => state.externalBaseUrl)
  const externalApiKey = useSettingsStore((state) => state.externalApiKey)
  const { baseUrl, apiKey } = getConnectionConfig({
    provider,
    localBaseUrl,
    localApiKey,
    externalProvider,
    externalBaseUrl,
    externalApiKey,
  })
  const [status, setStatus] = useState<ConnectionState>('checking')
  const [detail, setDetail] = useState('Checking server…')
  const abortRef = useRef<AbortController | null>(null)

  const run = useCallback(
    async (showChecking = false) => {
      abortRef.current?.abort()
      const controller = new AbortController()
      abortRef.current = controller
      let timedOut = false
      if (showChecking) {
        setStatus('checking')
        setDetail('Checking server…')
      }

      const timeout = setTimeout(() => {
        timedOut = true
        controller.abort()
      }, 7000)

      try {
        const result = await checkConnection({
          baseUrl,
          apiKey,
          provider,
          signal: controller.signal,
        })
        if (controller.signal.aborted) return
        setStatus(result.online ? 'online' : 'offline')
        setDetail(result.detail)
      } catch (error) {
        if (timedOut) {
          setStatus('offline')
          setDetail('Connection timed out')
        } else if (!controller.signal.aborted) {
          setStatus('offline')
          setDetail(error instanceof Error ? error.message : 'Server unreachable')
        }
      } finally {
        clearTimeout(timeout)
      }
    },
    [apiKey, baseUrl, provider],
  )

  useEffect(() => {
    void run(false)
    const interval = setInterval(
      () => void run(false),
      provider === 'external' ? 60_000 : 15_000,
    )
    const onFocus = () => void run(false)
    window.addEventListener('focus', onFocus)
    return () => {
      clearInterval(interval)
      window.removeEventListener('focus', onFocus)
      abortRef.current?.abort()
    }
  }, [provider, run])

  return {
    status,
    detail,
    refresh: () => void run(true),
  }
}
