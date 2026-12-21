import { useEffect } from 'react'
import { useAui } from '@assistant-ui/react'
import { toast } from 'sonner'
import { exportConversation } from '@/lib/export-chat'
import {
  KEYBINDINGS,
  matchesKeybinding,
  type KeybindingAction,
} from '@/lib/keybindings'
import { skipActiveThinking } from '@/lib/llama/chat-model-adapter'
import { useModelsStore } from '@/lib/models-store'
import { usePetStore } from '@/lib/pet-store'
import { useSettingsStore } from '@/lib/settings-store'

type KeybindingsListenerProps = {
  onOpenSearch: () => void
  onOpenSettings: () => void
  onToggleSidebar: () => void
  onCloseSidebar: () => void
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  if (target.isContentEditable) return true
  return target.matches('input, textarea, select, [contenteditable="true"]')
}

function hasOpenOverlay(): boolean {
  return Boolean(
    document.querySelector(
      '[data-slot="dialog-content"], [role="menu"][data-state="open"], [data-slot="select-content"], [data-slot="dropdown-menu-content"]',
    ),
  )
}

function focusComposer(): boolean {
  const input = document.querySelector<HTMLTextAreaElement>(
    'textarea[aria-label="Message input"]',
  )
  if (!input) return false
  input.focus()
  return true
}

export function KeybindingsListener({
  onOpenSearch,
  onOpenSettings,
  onToggleSidebar,
  onCloseSidebar,
}: KeybindingsListenerProps) {
  const aui = useAui()

  useEffect(() => {
    const handleAction = (action: KeybindingAction): boolean => {
      const settings = useSettingsStore.getState()

      switch (action) {
        case 'newChat':
          aui.threads.switchToNewThread()
          onCloseSidebar()
          requestAnimationFrame(() => focusComposer())
          return true
        case 'searchChats':
          onOpenSearch()
          return true
        case 'toggleSidebar':
          onToggleSidebar()
          return true
        case 'openSettings':
          onOpenSettings()
          return true
        case 'focusComposer':
          return focusComposer()
        case 'stopGeneration':
          if (!aui.thread.getState().isRunning) return false
          aui.thread.cancelRun()
          return true
        case 'skipThinking':
          return skipActiveThinking()
        case 'toggleThinking':
          if (settings.provider !== 'local') return false
          settings.update({ thinking: !settings.thinking })
          return true
        case 'copyLastResponse': {
          const messages = aui.thread.getState().messages
          for (let index = messages.length - 1; index >= 0; index -= 1) {
            if (messages[index]?.role !== 'assistant') continue
            const text = aui.thread.message({ index }).getCopyText()
            if (!text.trim()) return false
            void navigator.clipboard
              .writeText(text)
              .then(() => toast.success('Copied last response'))
              .catch(() => toast.error('Could not copy response'))
            return true
          }
          return false
        }
        case 'exportMarkdown': {
          const messages = aui.thread.getState().messages
          if (messages.length === 0) return false
          exportConversation(messages, 'markdown')
          return true
        }
        case 'nextModel': {
          const { models } = useModelsStore.getState()
          if (models.length === 0) return false
          const current = models.findIndex((model) => model.id === settings.model)
          const next = models[(current + 1 + models.length) % models.length]
          if (!next) return false
          settings.update({ model: next.id })
          return true
        }
        case 'toggleTheme': {
          const isDark = document.documentElement.classList.contains('dark')
          settings.update({ theme: isDark ? 'light' : 'dark' })
          return true
        }
        case 'togglePet': {
          const pet = usePetStore.getState()
          pet.setVisible(!pet.visible)
          return true
        }
        case 'openKeybindings': {
          onOpenSettings()
          return true
        }
      }
      return false
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing) return
      if (hasOpenOverlay()) return

      const bindings = useSettingsStore.getState().keybindings
      const editable = isEditableTarget(event.target)

      for (const definition of KEYBINDINGS) {
        const binding = bindings[definition.id]
        if (!binding || !matchesKeybinding(event, binding)) continue

        const allowInInput = 'allowInInput' in definition ? definition.allowInInput : false
        if (editable && !allowInInput) return

        if (handleAction(definition.id)) {
          event.preventDefault()
          event.stopPropagation()
        }
        return
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [
    aui,
    onCloseSidebar,
    onOpenSearch,
    onOpenSettings,
    onToggleSidebar,
  ])

  return null
}
