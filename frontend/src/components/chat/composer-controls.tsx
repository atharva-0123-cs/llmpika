import { IconBrain, IconWorld } from '@tabler/icons-react'
import { ModelPicker } from '@/components/chat/model-picker'
import { Button } from '@/components/ui/button'
import { useSettingsStore } from '@/lib/settings-store'
import { cn } from '@/lib/utils'

function ThinkingToggle() {
  const provider = useSettingsStore((state) => state.provider)
  const thinking = useSettingsStore((state) => state.thinking)
  const update = useSettingsStore((state) => state.update)

  if (provider !== 'local') return null

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      aria-pressed={thinking}
      aria-label={thinking ? 'Disable thinking mode' : 'Enable thinking mode'}
      title={thinking ? 'Thinking mode on' : 'Thinking mode off'}
      onClick={() => update({ thinking: !thinking })}
      className={cn(
        'gap-1.5 px-2 font-normal',
        thinking ? 'text-primary' : 'text-muted-foreground hover:text-foreground',
      )}
    >
      <IconBrain className="size-3.5" />
      <span className="hidden text-xs sm:inline">Thinking</span>
      <span
        className={cn(
          'size-1.5 rounded-full',
          thinking ? 'bg-emerald-500' : 'bg-muted-foreground/40',
        )}
      />
    </Button>
  )
}

function WebSearchToggle() {
  const webSearch = useSettingsStore((state) => state.webSearch)
  const update = useSettingsStore((state) => state.update)

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      aria-pressed={webSearch}
      aria-label={webSearch ? 'Disable web search' : 'Enable web search'}
      title={webSearch ? 'Web search on' : 'Web search off'}
      onClick={() => update({ webSearch: !webSearch })}
      className={cn(
        'gap-1.5 px-2 font-normal',
        webSearch ? 'text-primary' : 'text-muted-foreground hover:text-foreground',
      )}
    >
      <IconWorld className="size-3.5" />
      <span className="hidden text-xs sm:inline">Web</span>
      <span
        className={cn(
          'size-1.5 rounded-full',
          webSearch ? 'bg-emerald-500' : 'bg-muted-foreground/40',
        )}
      />
    </Button>
  )
}

export function ComposerControls() {
  return (
    <div className="flex items-center gap-0.5">
      <ModelPicker />
      <ThinkingToggle />
      <WebSearchToggle />
    </div>
  )
}
