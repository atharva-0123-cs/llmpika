import { describe, expect, it } from 'vitest'
import {
  DEFAULT_KEYBINDINGS,
  bindingFromEvent,
  formatBinding,
  formatBindingParts,
  matchesKeybinding,
  normalizeKeybindings,
} from './keybindings'

function event(
  overrides: Partial<Parameters<typeof bindingFromEvent>[0]> & {
    key?: string
    code?: string
  },
) {
  return {
    key: '',
    code: '',
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    shiftKey: false,
    ...overrides,
  }
}

describe('keybindings', () => {
  it('normalizes modifiers and physical keys', () => {
    expect(
      bindingFromEvent(
        event({ key: 'k', code: 'KeyK', ctrlKey: true }),
      ),
    ).toBe('Mod+K')
    expect(
      bindingFromEvent(
        event({ key: 'k', code: 'KeyK', metaKey: true }),
      ),
    ).toBe('Mod+K')
    expect(
      bindingFromEvent(
        event({ key: '˜', code: 'KeyN', altKey: true }),
      ),
    ).toBe('Alt+N')
    expect(
      bindingFromEvent(
        event({ key: 'E', code: 'KeyE', ctrlKey: true, shiftKey: true }),
      ),
    ).toBe('Mod+Shift+E')
    expect(
      bindingFromEvent(
        event({ key: '?', code: 'Slash', shiftKey: true }),
      ),
    ).toBe('Shift+/')
  })

  it('ignores modifier-only key presses', () => {
    expect(
      bindingFromEvent(event({ key: 'Control', code: 'ControlLeft', ctrlKey: true })),
    ).toBeNull()
    expect(
      bindingFromEvent(event({ key: 'Shift', code: 'ShiftLeft', shiftKey: true })),
    ).toBeNull()
  })

  it('matches stored bindings against keyboard events', () => {
    expect(
      matchesKeybinding(
        event({ key: ',', code: 'Comma', ctrlKey: true }),
        'Mod+,',
      ),
    ).toBe(true)
    expect(
      matchesKeybinding(event({ key: 'Escape', code: 'Escape' }), 'Escape'),
    ).toBe(true)
    expect(
      matchesKeybinding(event({ key: '/', code: 'Slash' }), '/'),
    ).toBe(true)
    expect(
      matchesKeybinding(event({ key: '/', code: 'Slash', shiftKey: true }), '/'),
    ).toBe(false)
  })

  it('formats bindings for different platforms', () => {
    expect(formatBindingParts('Mod+Shift+X', true)).toEqual(['⌘', '⇧', 'X'])
    expect(formatBindingParts('Mod+Shift+X', false)).toEqual([
      'Ctrl',
      'Shift',
      'X',
    ])
    expect(formatBinding('Mod+,', false)).toBe('Ctrl+,')
    expect(formatBinding('Alt+N', true)).toBe('⌥N')
    expect(formatBinding('Alt+N', false)).toBe('Alt+N')
  })

  it('normalizes persisted keybindings safely', () => {
    expect(normalizeKeybindings(undefined)).toEqual(DEFAULT_KEYBINDINGS)
    expect(
      normalizeKeybindings({ searchChats: 'Alt+F', unknown: 'Alt+U' }),
    ).toEqual({
      ...DEFAULT_KEYBINDINGS,
      searchChats: 'Alt+F',
    })
    expect(normalizeKeybindings({ searchChats: 42 })).toEqual(
      DEFAULT_KEYBINDINGS,
    )
  })
})
