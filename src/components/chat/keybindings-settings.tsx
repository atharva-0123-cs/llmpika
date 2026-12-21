import { useEffect, useRef, useState } from 'react'
import { IconRefresh } from '@tabler/icons-react'
import { toast } from 'sonner'
import { Kbd } from '@/components/ui/kbd'
import {
  KEYBINDINGS,
  bindingFromEvent,
  formatBinding,
  formatBindingParts,
  type KeybindingAction,
  type KeybindingDefinition,
  type Keybindings,
} from '@/lib/keybindings'
import { cn } from '@/lib/utils'

type KeybindingsSettingsProps = {
  value: Keybindings
  onChange: (value: Keybindings) => void
}

type KeybindingRowProps = {
  definition: KeybindingDefinition
  value: Keybindings
  recording: boolean
  onStartRecording: () => void
  onStopRecording: () => void
  onChange: (value: Keybindings) => void
}

function KeybindingRow({
  definition,
  value,
  recording,
  onStartRecording,
  onStopRecording,
  onChange,
}: KeybindingRowProps) {
  const buttonRef = useRef<HTMLButtonElement>(null)
  const binding = value[definition.id]
  const parts = formatBindingParts(binding)

  useEffect(() => {
    if (recording) buttonRef.current?.focus()
  }, [recording])

  const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (!recording) return
    event.preventDefault()
    event.stopPropagation()

    if (event.key === 'Escape') {
      onStopRecording()
      return
    }
    if (
      (event.key === 'Backspace' || event.key === 'Delete') &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey &&
      !event.shiftKey
    ) {
      onChange({ ...value, [definition.id]: '' })
      onStopRecording()
      return
    }

    const next = bindingFromEvent(event)
    if (!next) return

    const conflict = KEYBINDINGS.find(
      (entry) => entry.id !== definition.id && value[entry.id] === next,
    )
    if (conflict) {
      toast.error('Shortcut already in use', {
        description: `${conflict.label} already uses ${formatBinding(next)}.`,
      })
      return
    }

    onChange({ ...value, [definition.id]: next })
    onStopRecording()
  }

  return (
    <div className="bg-background/40 flex items-center justify-between gap-4 rounded-lg border px-3 py-2.5">
      <div className="min-w-0">
        <div className="text-sm font-medium">{definition.label}</div>
        <div className="text-muted-foreground mt-0.5 text-xs leading-relaxed">
          {definition.description}
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <button
          ref={buttonRef}
          type="button"
          onClick={onStartRecording}
          onKeyDown={handleKeyDown}
          onBlur={() => {
            if (recording) onStopRecording()
          }}
          aria-label={`Change shortcut for ${definition.label}`}
          title={
            recording
              ? 'Press a shortcut, Esc to cancel, Backspace to unbind'
              : 'Click to record a new shortcut'
          }
          className={cn(
            'focus-visible:ring-ring/50 flex h-8 min-w-24 items-center justify-center rounded-md border px-2 transition-colors outline-none focus-visible:ring-2',
            recording
              ? 'border-primary bg-muted ring-ring/30 ring-2'
              : 'hover:bg-muted/60',
          )}
        >
          {recording ? (
            <span className="text-muted-foreground animate-pulse text-xs">
              Press keys…
            </span>
          ) : parts.length > 0 ? (
            <span className="flex items-center gap-1">
              {parts.map((part, index) => (
                <Kbd key={`${part}-${index}`}>{part}</Kbd>
              ))}
            </span>
          ) : (
            <span className="text-muted-foreground text-xs">Unbound</span>
          )}
        </button>
        <button
          type="button"
          onClick={() =>
            onChange({ ...value, [definition.id]: definition.defaultBinding })
          }
          disabled={binding === definition.defaultBinding}
          aria-label={`Reset shortcut for ${definition.label}`}
          title="Reset to default"
          className="text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-ring/50 flex size-8 items-center justify-center rounded-md transition-colors outline-none focus-visible:ring-2 disabled:pointer-events-none disabled:opacity-30"
        >
          <IconRefresh className="size-3.5" />
        </button>
      </div>
    </div>
  )
}

export function KeybindingsSettings({
  value,
  onChange,
}: KeybindingsSettingsProps) {
  const [recording, setRecording] = useState<KeybindingAction | null>(null)

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <div className="text-muted-foreground text-[11px] font-medium tracking-wide uppercase">
          Keyboard shortcuts
        </div>
        <p className="text-muted-foreground text-xs leading-relaxed">
          Click a shortcut to record a new combination. Mod is Ctrl on
          Windows/Linux and ⌘ on Mac. Press Esc to cancel recording or
          Backspace to unbind a shortcut. Changes apply when you save settings.
        </p>
      </div>

      <div className="grid gap-2 md:grid-cols-2">
        {KEYBINDINGS.map((definition) => (
          <KeybindingRow
            key={definition.id}
            definition={definition}
            value={value}
            recording={recording === definition.id}
            onStartRecording={() => setRecording(definition.id)}
            onStopRecording={() =>
              setRecording((current) =>
                current === definition.id ? null : current,
              )
            }
            onChange={onChange}
          />
        ))}
      </div>

      <div className="bg-muted/40 text-muted-foreground rounded-lg border p-3 text-xs leading-relaxed">
        Shortcuts are ignored while typing in a field or while a dialog is
        open, except for actions that explicitly work everywhere. Built-in
        composer keys: Enter sends, Shift+Enter adds a new line.
      </div>
    </div>
  )
}
