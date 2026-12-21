export const KEYBINDINGS = [
  {
    id: 'newChat',
    label: 'New chat',
    description: 'Start a fresh conversation.',
    defaultBinding: 'Alt+N',
  },
  {
    id: 'searchChats',
    label: 'Search chats',
    description: 'Open the chat history search dialog.',
    defaultBinding: 'Mod+K',
    allowInInput: true,
  },
  {
    id: 'toggleSidebar',
    label: 'Toggle sidebar',
    description: 'Collapse or expand the chat history sidebar.',
    defaultBinding: 'Mod+B',
  },
  {
    id: 'openSettings',
    label: 'Open settings',
    description: 'Open the PIKA settings dialog.',
    defaultBinding: 'Mod+,',
    allowInInput: true,
  },
  {
    id: 'focusComposer',
    label: 'Focus message box',
    description: 'Move the cursor to the message composer.',
    defaultBinding: '/',
  },
  {
    id: 'stopGeneration',
    label: 'Stop generating',
    description: 'Cancel an in-progress response.',
    defaultBinding: 'Escape',
    allowInInput: true,
  },
  {
    id: 'skipThinking',
    label: 'Skip thinking',
    description: 'Restart the active response without model reasoning.',
    defaultBinding: 'Mod+Shift+X',
    allowInInput: true,
  },
  {
    id: 'toggleThinking',
    label: 'Toggle thinking mode',
    description: 'Turn local model thinking on or off.',
    defaultBinding: 'Alt+T',
  },
  {
    id: 'copyLastResponse',
    label: 'Copy last response',
    description: 'Copy the latest assistant message to the clipboard.',
    defaultBinding: 'Alt+C',
  },
  {
    id: 'exportMarkdown',
    label: 'Export chat',
    description: 'Download the current conversation as Markdown.',
    defaultBinding: 'Mod+Shift+E',
  },
  {
    id: 'nextModel',
    label: 'Next model',
    description: 'Switch to the next available model.',
    defaultBinding: 'Alt+M',
  },
  {
    id: 'toggleTheme',
    label: 'Toggle theme',
    description: 'Switch between light and dark themes.',
    defaultBinding: 'Alt+D',
  },
  {
    id: 'togglePet',
    label: 'Toggle pet',
    description: 'Show or hide the desktop pet companion.',
    defaultBinding: 'Alt+P',
  },
  {
    id: 'openKeybindings',
    label: 'Open keybindings',
    description: 'Open the keyboard shortcuts settings.',
    defaultBinding: '?',
    allowInInput: true,
  },
] as const

export type KeybindingAction = (typeof KEYBINDINGS)[number]['id']
export type KeybindingDefinition = (typeof KEYBINDINGS)[number]
export type Keybindings = Record<KeybindingAction, string>

export const DEFAULT_KEYBINDINGS = Object.fromEntries(
  KEYBINDINGS.map((binding) => [binding.id, binding.defaultBinding]),
) as Keybindings

type KeyboardEventLike = Pick<
  KeyboardEvent,
  'key' | 'code' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'
>

const MODIFIER_CODES = new Set([
  'ControlLeft',
  'ControlRight',
  'MetaLeft',
  'MetaRight',
  'AltLeft',
  'AltRight',
  'ShiftLeft',
  'ShiftRight',
  'OSLeft',
  'OSRight',
])

const CODE_KEYS: Record<string, string> = {
  Comma: ',',
  Period: '.',
  Slash: '/',
  Backslash: '\\',
  Semicolon: ';',
  Quote: "'",
  BracketLeft: '[',
  BracketRight: ']',
  Minus: '-',
  Equal: '=',
  Backquote: '`',
  Space: 'Space',
  Escape: 'Escape',
  Enter: 'Enter',
  NumpadEnter: 'Enter',
  Backspace: 'Backspace',
  Delete: 'Delete',
  Tab: 'Tab',
  ArrowUp: 'ArrowUp',
  ArrowDown: 'ArrowDown',
  ArrowLeft: 'ArrowLeft',
  ArrowRight: 'ArrowRight',
  Home: 'Home',
  End: 'End',
  PageUp: 'PageUp',
  PageDown: 'PageDown',
}

function keyFromEvent(event: KeyboardEventLike): string | null {
  const { code, key } = event
  if (/^Key[A-Z]$/.test(code)) return code.slice(3)
  if (/^Digit[0-9]$/.test(code)) return code.slice(5)
  if (/^F([1-9]|1[0-2])$/.test(code)) return code
  if (CODE_KEYS[code]) return CODE_KEYS[code]
  if (key === ' ') return 'Space'
  if (key === '+') return 'Plus'
  if (key.length === 1) return key.toUpperCase()
  if (key) return key
  return null
}

export function bindingFromEvent(event: KeyboardEventLike): string | null {
  if (MODIFIER_CODES.has(event.code)) return null
  const key = keyFromEvent(event)
  if (!key) return null

  const parts: string[] = []
  if (event.ctrlKey || event.metaKey) parts.push('Mod')
  if (event.altKey) parts.push('Alt')
  if (event.shiftKey) parts.push('Shift')
  parts.push(key)
  return parts.join('+')
}

export function matchesKeybinding(
  event: KeyboardEventLike,
  binding: string,
): boolean {
  if (!binding) return false
  return bindingFromEvent(event) === binding
}

export function normalizeKeybindings(value: unknown): Keybindings {
  const result = { ...DEFAULT_KEYBINDINGS }
  if (!value || typeof value !== 'object') return result

  const record = value as Record<string, unknown>
  for (const definition of KEYBINDINGS) {
    const binding = record[definition.id]
    if (typeof binding === 'string') {
      result[definition.id] = binding.trim()
    }
  }
  return result
}

export function isMacPlatform(): boolean {
  if (typeof navigator === 'undefined') return false
  const platform =
    typeof navigator.platform === 'string' ? navigator.platform : ''
  return /mac|iphone|ipad|ipod/i.test(platform || navigator.userAgent)
}

const KEY_LABELS: Record<string, string> = {
  Plus: '+',
  Space: 'Space',
  Escape: 'Esc',
  Enter: '↵',
  Backspace: '⌫',
  Delete: 'Del',
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
  PageUp: 'PgUp',
  PageDown: 'PgDn',
}

export function formatBindingParts(
  binding: string,
  mac = isMacPlatform(),
): string[] {
  if (!binding) return []
  return binding
    .split('+')
    .filter(Boolean)
    .map((part) => {
      if (part === 'Mod') return mac ? '⌘' : 'Ctrl'
      if (part === 'Alt') return mac ? '⌥' : 'Alt'
      if (part === 'Shift') return mac ? '⇧' : 'Shift'
      return KEY_LABELS[part] ?? part
    })
}

export function formatBinding(
  binding: string,
  mac = isMacPlatform(),
): string {
  const parts = formatBindingParts(binding, mac)
  return parts.join(mac ? '' : '+')
}
