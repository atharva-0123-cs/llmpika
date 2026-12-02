import {
  IconCheck,
  IconChevronDown,
  IconCpu,
  IconRefresh,
} from '@tabler/icons-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useModelsStore } from '@/lib/models-store'
import { modelLabel } from '@/lib/llama/models'
import { getExternalProvider } from '@/lib/llama/providers'
import { useSettingsStore } from '@/lib/settings-store'

export function ModelPicker() {
  const modelId = useSettingsStore((state) => state.model)
  const provider = useSettingsStore((state) => state.provider)
  const externalProvider = useSettingsStore((state) => state.externalProvider)
  const update = useSettingsStore((state) => state.update)
  const models = useModelsStore((state) => state.models)
  const status = useModelsStore((state) => state.status)
  const refresh = useModelsStore((state) => state.refresh)

  const selected = models.find((model) => model.id === modelId)
  const label = selected
    ? modelLabel(selected)
    : modelId
      ? (modelId.split('/').pop() ?? modelId)
      : 'Select model'
  const providerLabel =
    provider === 'local' ? 'Local' : getExternalProvider(externalProvider).label

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="text-muted-foreground hover:text-foreground max-w-32 gap-1.5 px-2 font-normal sm:max-w-44"
            aria-label="Select model"
          />
        }
      >
        <IconCpu className="size-3.5 shrink-0" />
        <span className="min-w-0 truncate text-xs">{label}</span>
        <IconChevronDown className="size-3 shrink-0 opacity-60" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" side="top" className="w-72">
        <div className="text-muted-foreground px-1.5 py-1 text-xs font-medium">
          Model · {providerLabel}
        </div>
        {modelId && !selected && (
          <DropdownMenuItem onClick={() => update({ model: modelId })}>
            <span className="truncate font-mono text-xs">{modelId}</span>
            <IconCheck className="ml-auto size-3.5" />
          </DropdownMenuItem>
        )}
        {models.map((model) => (
          <DropdownMenuItem
            key={model.id}
            onClick={() => update({ model: model.id })}
            title={model.id}
          >
            <span className="min-w-0 flex-1 truncate">{modelLabel(model)}</span>
            {model.id === modelId && <IconCheck className="size-3.5 shrink-0" />}
          </DropdownMenuItem>
        ))}
        {models.length === 0 && (
          <DropdownMenuItem disabled>
            {status === 'loading' ? 'Loading models…' : 'No models available'}
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onClick={() => void refresh()}
          disabled={status === 'loading'}
        >
          <IconRefresh
            className={status === 'loading' ? 'animate-spin' : undefined}
          />
          Refresh models
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
