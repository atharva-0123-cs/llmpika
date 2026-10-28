import {
  IconCheck,
  IconDownload,
  IconEye,
  IconEyeOff,
  IconLayoutSidebar,
  IconMoon,
  IconPaw,
  IconSun,
} from '@tabler/icons-react'
import { useAuiState } from '@assistant-ui/react'
import { ConnectionBadge } from '@/components/chat/connection-badge'
import { SettingsDialog } from '@/components/chat/settings-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useModelsStore } from '@/lib/models-store'
import { getExternalProvider } from '@/lib/llama/providers'
import { formatContextWindow, modelLabel, supportsVision } from '@/lib/llama/models'
import { useSettingsStore } from '@/lib/settings-store'
import { usePetStore } from '@/lib/pet-store'
import { PETS } from '@/lib/pets'
import { exportConversation } from '@/lib/export-chat'

export function ChatHeader({ onOpenSidebar }: { onOpenSidebar?: () => void }) {
  const messages = useAuiState((state) => state.thread.messages)
  const modelId = useSettingsStore((state) => state.model)
  const theme = useSettingsStore((state) => state.theme)
  const provider = useSettingsStore((state) => state.provider)
  const externalProvider = useSettingsStore((state) => state.externalProvider)
  const update = useSettingsStore((state) => state.update)
  const models = useModelsStore((state) => state.models)
  const model = models.find((entry) => entry.id === modelId)
  const petId = usePetStore((state) => state.petId)
  const petVisible = usePetStore((state) => state.visible)
  const setPet = usePetStore((state) => state.setPet)
  const setPetVisible = usePetStore((state) => state.setVisible)
  const context = formatContextWindow(model?.contextWindow)
  const providerLabel =
    provider === 'local' ? 'Local' : getExternalProvider(externalProvider).label

  return (
    <header className="bg-background/80 sticky top-0 z-20 border-b backdrop-blur">
      <div className="mx-auto flex h-14 w-full items-center justify-between gap-3 px-4">
        <div className="flex min-w-0 items-center gap-2.5">
          {onOpenSidebar && (
            <Button
              variant="ghost"
              size="icon-sm"
              className="text-muted-foreground hover:text-foreground md:hidden"
              aria-label="Open chat history"
              onClick={onOpenSidebar}
            >
              <IconLayoutSidebar />
            </Button>
          )}
          <div className="flex min-w-0 items-baseline gap-2">
            <span className="text-sm font-semibold tracking-tight">PIKA</span>
            <span className="text-muted-foreground hidden text-xs sm:inline">
              {providerLabel}
            </span>
          </div>
          <Badge
            variant="outline"
            className="ml-1 hidden max-w-56 truncate font-mono text-[11px] md:inline-flex"
            title={[
              modelId,
              context,
              supportsVision(model) ? 'vision' : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          >
            {modelLabel(model)}
            {context ? ` · ${context}` : ''}
          </Badge>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <ConnectionBadge />
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="text-muted-foreground hover:text-foreground"
                  aria-label="Pet companion"
                />
              }
            >
              <IconPaw className={petVisible ? undefined : 'opacity-50'} />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuGroup>
                <DropdownMenuLabel>Pet companion</DropdownMenuLabel>
                {PETS.map((pet) => (
                  <DropdownMenuItem
                    key={pet.id}
                    onClick={() => setPet(pet.id)}
                    className="gap-2.5"
                  >
                    <span className="bg-muted flex size-7 shrink-0 items-center justify-center rounded-md">
                      <IconPaw className="size-4" />
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-sm">{pet.name}</span>
                      <span className="text-muted-foreground truncate text-[11px]">
                        {pet.type} type
                      </span>
                    </span>
                    {petVisible && petId === pet.id && (
                      <IconCheck className="text-primary ml-auto size-4 shrink-0" />
                    )}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => setPetVisible(!petVisible)}>
                {petVisible ? <IconEyeOff /> : <IconEye />}
                {petVisible ? 'Hide pet' : 'Show pet'}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="text-muted-foreground hover:text-foreground"
                  aria-label="Export conversation"
                  disabled={messages.length === 0}
                />
              }
            >
              <IconDownload />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-44">
              <DropdownMenuItem
                onClick={() => exportConversation(messages, 'markdown')}
              >
                Export as Markdown
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => exportConversation(messages, 'json')}
              >
                Export as JSON
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Button
            variant="ghost"
            size="icon-sm"
            className="text-muted-foreground hover:text-foreground"
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            onClick={() => update({ theme: theme === 'dark' ? 'light' : 'dark' })}
          >
            {theme === 'dark' ? <IconSun /> : <IconMoon />}
          </Button>
          <SettingsDialog />
        </div>
      </div>
    </header>
  )
}
