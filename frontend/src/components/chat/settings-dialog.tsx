import { useState } from 'react'
import {
  IconBook,
  IconBrain,
  IconCheck,
  IconCircleCheck,
  IconCircleX,
  IconCloud,
  IconLoader2,
  IconPaw,
  IconRefresh,
  IconServer2,
  IconSettings,
} from '@tabler/icons-react'
import { LayoutGroup, motion } from 'motion/react'
import { toast } from 'sonner'
import { KnowledgeSettings } from '@/components/chat/knowledge-settings'
import { MemorySettings } from '@/components/chat/memory-settings'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Slider } from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { useModelsStore } from '@/lib/models-store'
import { checkConnection } from '@/lib/llama/health'
import { formatContextWindow, supportsVision } from '@/lib/llama/models'
import {
  EXTERNAL_PROVIDERS,
  getExternalProvider,
  type ExternalProviderId,
} from '@/lib/llama/providers'
import { DEFAULT_PET_ID, PETS, type PetId } from '@/lib/pets'
import { usePetStore } from '@/lib/pet-store'
import {
  defaultSettings,
  getConnectionConfig,
  useSettingsStore,
  type Settings,
  type Theme,
} from '@/lib/settings-store'
import { cn } from '@/lib/utils'

type SettingsTab = 'local' | 'external' | 'knowledge' | 'memory' | 'pet'

const tabs: { id: SettingsTab; label: string; icon: typeof IconServer2 }[] = [
  { id: 'local', label: 'Local', icon: IconServer2 },
  { id: 'external', label: 'External', icon: IconCloud },
  { id: 'knowledge', label: 'Knowledge', icon: IconBook },
  { id: 'memory', label: 'Memory', icon: IconBrain },
  { id: 'pet', label: 'Pet', icon: IconPaw },
]

function currentSettings(): Settings {
  const state = useSettingsStore.getState()
  return {
    provider: state.provider,
    localBaseUrl: state.localBaseUrl,
    localApiKey: state.localApiKey,
    externalProvider: state.externalProvider,
    externalBaseUrl: state.externalBaseUrl,
    externalApiKey: state.externalApiKey,
    model: state.model,
    systemPrompt: state.systemPrompt,
    temperature: state.temperature,
    maxTokens: state.maxTokens,
    thinking: state.thinking,
    webSearch: state.webSearch,
    ragEnabled: state.ragEnabled,
    ragTopK: state.ragTopK,
    memoryEnabled: state.memoryEnabled,
    theme: state.theme,
    showTiming: state.showTiming,
  }
}

function currentPet(): { id: PetId; visible: boolean } {
  const state = usePetStore.getState()
  return { id: state.petId, visible: state.visible }
}

export function SettingsDialog() {
  const models = useModelsStore((state) => state.models)
  const modelsStatus = useModelsStore((state) => state.status)
  const modelsError = useModelsStore((state) => state.error)
  const refreshModels = useModelsStore((state) => state.refresh)
  const update = useSettingsStore((state) => state.update)
  const setPet = usePetStore((state) => state.setPet)
  const setPetVisible = usePetStore((state) => state.setVisible)

  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState<Settings>(currentSettings)
  const [petDraft, setPetDraft] = useState(currentPet)
  const [activeTab, setActiveTab] = useState<SettingsTab>('local')
  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(
    null,
  )

  const isExternal = draft.provider === 'external'
  const isCustomExternal = isExternal && draft.externalProvider === 'custom'
  const externalProvider = getExternalProvider(draft.externalProvider)
  const connection = getConnectionConfig(draft)

  const handleOpenChange = (next: boolean) => {
    setOpen(next)
    if (next) {
      const settings = currentSettings()
      setDraft(settings)
      setPetDraft(currentPet())
      setActiveTab(settings.provider === 'external' ? 'external' : 'local')
      setTestResult(null)
      if (models.length === 0 && modelsStatus !== 'loading') {
        void refreshModels()
      }
    }
  }

  const selectTab = (tab: SettingsTab) => {
    setActiveTab(tab)
    if (tab === 'local') {
      setDraft((value) => ({ ...value, provider: 'local' }))
    } else if (tab === 'external') {
      setDraft((value) => ({ ...value, provider: 'external' }))
    }
  }

  const handleRefreshModels = async () => {
    const saved = currentSettings()
    const savedConfig = getConnectionConfig(saved)
    if (
      saved.provider !== draft.provider ||
      saved.externalProvider !== draft.externalProvider ||
      savedConfig.baseUrl !== connection.baseUrl ||
      savedConfig.apiKey !== connection.apiKey
    ) {
      toast.info('Save settings first', {
        description: 'PIKA loads models from the saved server configuration.',
      })
      return
    }

    const next = await refreshModels()
    if (next.length > 0 && !next.some((model) => model.id === draft.model)) {
      setDraft((value) => ({ ...value, model: next[0].id }))
    }
  }

  const handleTest = async () => {
    setTesting(true)
    setTestResult(null)
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 8000)
    try {
      const result = await checkConnection({
        baseUrl: connection.baseUrl,
        apiKey: connection.apiKey,
        provider: draft.provider,
        signal: controller.signal,
      })
      setTestResult({ ok: result.online, message: result.detail })
    } catch (error) {
      setTestResult({
        ok: false,
        message: error instanceof Error ? error.message : 'Connection failed',
      })
    } finally {
      clearTimeout(timeout)
      setTesting(false)
    }
  }

  const handleSave = () => {
    if (!connection.baseUrl.trim()) {
      toast.error(
        isExternal ? 'Enter an API base URL' : 'Enter a llama.cpp server URL',
      )
      return
    }

    update(draft)
    setPet(petDraft.id)
    setPetVisible(petDraft.visible)
    setOpen(false)
    toast.success('Settings saved')
  }

  const handleReset = () => {
    setDraft(defaultSettings)
    setPetDraft({ id: DEFAULT_PET_ID, visible: true })
    setActiveTab('local')
  }

  const selectedModel = models.find((model) => model.id === draft.model)
  const context = formatContextWindow(selectedModel?.contextWindow)

  const generalSettings = (
    <div className="flex flex-col gap-4">
      <div className="text-muted-foreground text-[11px] font-medium tracking-wide uppercase">
        General
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="system-prompt">System prompt</Label>
        <Textarea
          id="system-prompt"
          value={draft.systemPrompt}
          placeholder="You are a helpful assistant."
          className="min-h-20 resize-y"
          onChange={(event) =>
            setDraft((value) => ({ ...value, systemPrompt: event.target.value }))
          }
        />
      </div>

      <div className="flex items-center justify-between gap-4">
        <div className="flex flex-col gap-0.5">
          <Label htmlFor="show-timing">Show response stats</Label>
          <p className="text-muted-foreground text-xs">
            Display duration, token count, and tokens per second.
          </p>
        </div>
        <Switch
          id="show-timing"
          checked={draft.showTiming}
          onCheckedChange={(checked) =>
            setDraft((value) => ({ ...value, showTiming: checked }))
          }
        />
      </div>

      <div className="flex items-center justify-between gap-4">
        <div className="flex flex-col gap-0.5">
          <Label htmlFor="theme">Theme</Label>
          <p className="text-muted-foreground text-xs">Light, dark, or system.</p>
        </div>
        <Select
          value={draft.theme}
          onValueChange={(value) =>
            setDraft((current) => ({ ...current, theme: value as Theme }))
          }
        >
          <SelectTrigger className="w-28" id="theme">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="light">Light</SelectItem>
            <SelectItem value="dark">Dark</SelectItem>
            <SelectItem value="system">System</SelectItem>
          </SelectContent>
        </Select>
      </div>
    </div>
  )

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            className="text-muted-foreground hover:text-foreground"
            aria-label="Open settings"
          />
        }
      >
        <IconSettings />
      </DialogTrigger>
      <DialogContent className="flex h-[min(88dvh,820px)] max-h-[90dvh] flex-col gap-4 overflow-hidden p-4 sm:max-w-4xl">
        <DialogHeader className="shrink-0">
          <DialogTitle>Settings</DialogTitle>
          <DialogDescription>
            Connect a model server, manage knowledge and memory, and pick a pet companion.
          </DialogDescription>
        </DialogHeader>

        <LayoutGroup id="settings-tabs">
          <div
            role="tablist"
            aria-label="Settings sections"
            className="bg-muted/60 flex w-fit shrink-0 items-center gap-1 rounded-lg p-1"
          >
            {tabs.map((tab) => {
              const Icon = tab.icon
              const selected = activeTab === tab.id
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  aria-label={tab.label}
                  title={tab.label}
                  onClick={() => selectTab(tab.id)}
                  className={cn(
                    'group relative flex items-center justify-center rounded-md transition-colors',
                    selected
                      ? 'text-foreground'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {selected && (
                    <motion.span
                      layoutId="settings-tab-pill"
                      className="bg-background absolute inset-0 rounded-md shadow-sm"
                      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                    />
                  )}
                  <span className="relative z-10 flex items-center px-2.5 py-1.5">
                    <Icon className="size-4 shrink-0" />
                    <span
                      className={cn(
                        'overflow-hidden text-sm font-medium whitespace-nowrap transition-[max-width,opacity,margin-left] duration-300 ease-out',
                        selected
                          ? 'ml-1.5 max-w-28 opacity-100'
                          : 'ml-0 max-w-0 opacity-0 group-hover:ml-1.5 group-hover:max-w-28 group-hover:opacity-100',
                      )}
                    >
                      {tab.label}
                    </span>
                  </span>
                </button>
              )
            })}
          </div>
        </LayoutGroup>

        <div className="bg-muted/40 text-muted-foreground shrink-0 rounded-lg border px-3 py-2 text-xs leading-relaxed">
          Chats, knowledge, and memories are stored in your MongoDB workspace and
          scoped to your account with JWT sessions. API keys are encrypted in
          this browser and sent only to the selected model server.
        </div>

        <div className="-me-2 min-h-0 w-full flex-1 overflow-x-hidden overflow-y-auto pe-2">
        {activeTab === 'local' && (
          <div className="grid gap-5 md:grid-cols-2">
            <div className="flex flex-col gap-4">
              <div className="text-muted-foreground text-[11px] font-medium tracking-wide uppercase">
                Local server
              </div>

              <div className="flex flex-col gap-2">
                <Label htmlFor="local-base-url">Server URL</Label>
                <Input
                  id="local-base-url"
                  value={draft.localBaseUrl}
                  placeholder="http://localhost:8080/v1"
                  spellCheck={false}
                  onChange={(event) =>
                    setDraft((value) => ({
                      ...value,
                      localBaseUrl: event.target.value,
                    }))
                  }
                />
                <p className="text-muted-foreground text-xs">
                  Base URL of the llama.cpp server, including /v1.
                </p>
              </div>

              <div className="flex flex-col gap-2">
                <Label htmlFor="local-api-key">API key (optional)</Label>
                <Input
                  id="local-api-key"
                  type="password"
                  value={draft.localApiKey}
                  placeholder="Only if your server uses --api-key"
                  autoComplete="off"
                  onChange={(event) =>
                    setDraft((value) => ({
                      ...value,
                      localApiKey: event.target.value,
                    }))
                  }
                />
                <p className="text-muted-foreground text-xs">
                  Leave empty unless the llama.cpp server was started with --api-key.
                </p>
              </div>

              <p className="text-muted-foreground text-xs">
                Switch the local model and thinking mode from the prompt box.
                Sampling uses the llama.cpp server defaults.
              </p>
            </div>
            {generalSettings}
          </div>
        )}

        {activeTab === 'external' && (
          <div className="grid gap-5 md:grid-cols-2">
            <div className="flex flex-col gap-4">
              <div className="text-muted-foreground text-[11px] font-medium tracking-wide uppercase">
                External API
              </div>

              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-3">
                  <Label htmlFor="external-provider">API provider</Label>
                  {externalProvider.docsUrl && (
                    <a
                      href={externalProvider.docsUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-primary shrink-0 text-xs underline-offset-3 hover:underline"
                    >
                      Get API key
                    </a>
                  )}
                </div>
                <Select
                  value={draft.externalProvider}
                  onValueChange={(value) =>
                    setDraft((current) => ({
                      ...current,
                      externalProvider: value as ExternalProviderId,
                      model: '',
                    }))
                  }
                >
                  <SelectTrigger className="w-full" id="external-provider">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {EXTERNAL_PROVIDERS.map((provider) => (
                      <SelectItem key={provider.id} value={provider.id}>
                        {provider.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-muted-foreground text-xs">
                  Choose a hosted provider. PIKA uses its OpenAI-compatible endpoint.
                </p>
              </div>

              {isCustomExternal ? (
                <div className="flex flex-col gap-2">
                  <Label htmlFor="external-base-url">API base URL</Label>
                  <Input
                    id="external-base-url"
                    value={draft.externalBaseUrl}
                    placeholder="https://your-server.example.com/v1"
                    spellCheck={false}
                    onChange={(event) =>
                      setDraft((value) => ({
                        ...value,
                        externalBaseUrl: event.target.value,
                      }))
                    }
                  />
                  <p className="text-muted-foreground text-xs">
                    OpenAI-compatible base URL, including /v1. Requests go directly
                    from your browser.
                  </p>
                </div>
              ) : null}

              <div className="flex flex-col gap-2">
                <Label htmlFor="external-api-key">
                  {externalProvider.id === 'custom'
                    ? 'API key'
                    : `${externalProvider.label} API key`}
                </Label>
                <Input
                  id="external-api-key"
                  type="password"
                  value={draft.externalApiKey}
                  placeholder={externalProvider.keyPlaceholder}
                  autoComplete="off"
                  onChange={(event) =>
                    setDraft((value) => ({
                      ...value,
                      externalApiKey: event.target.value,
                    }))
                  }
                />
                <p className="text-muted-foreground text-xs">
                  Encrypted in this browser and sent as a Bearer token to the API
                  base URL.
                </p>
              </div>

              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="model">Model ID</Label>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={handleRefreshModels}
                    disabled={modelsStatus === 'loading'}
                  >
                    <IconRefresh
                      className={
                        modelsStatus === 'loading' ? 'animate-spin' : undefined
                      }
                    />
                    Refresh
                  </Button>
                </div>
                <Input
                  id="model"
                  value={draft.model}
                  placeholder={externalProvider.recommendedModel || 'Model ID'}
                  spellCheck={false}
                  list="available-models"
                  onChange={(event) =>
                    setDraft((value) => ({ ...value, model: event.target.value }))
                  }
                />
                <datalist id="available-models">
                  {models.map((model) => (
                    <option key={model.id} value={model.id} />
                  ))}
                </datalist>
                <p className="text-muted-foreground text-xs">
                  Enter the model ID for {externalProvider.label}. Saved models are
                  suggested when the API supports /models.
                </p>
                {modelsError && (
                  <p className="text-destructive text-xs">{modelsError}</p>
                )}
                {selectedModel && (
                  <p className="text-muted-foreground text-xs">
                    {selectedModel.id}
                    {context ? ` · ${context}` : ''}
                    {supportsVision(selectedModel) ? ' · vision' : ''}
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-col gap-4">
              <div className="text-muted-foreground text-[11px] font-medium tracking-wide uppercase">
                Generation
              </div>
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <Label>Temperature</Label>
                  <span className="text-muted-foreground text-xs tabular-nums">
                    {draft.temperature.toFixed(1)}
                  </span>
                </div>
                <Slider
                  value={[draft.temperature]}
                  min={0}
                  max={2}
                  step={0.1}
                  onValueChange={(value) => {
                    const next = Array.isArray(value) ? value[0] : value
                    setDraft((current) => ({
                      ...current,
                      temperature: next ?? 0.7,
                    }))
                  }}
                />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="max-tokens">Max tokens</Label>
                <Input
                  id="max-tokens"
                  type="number"
                  min={0}
                  max={32768}
                  value={draft.maxTokens}
                  onChange={(event) =>
                    setDraft((value) => ({
                      ...value,
                      maxTokens: Math.max(0, Number(event.target.value) || 0),
                    }))
                  }
                />
                <p className="text-muted-foreground text-xs">
                  Set to 0 to let the server use its default.
                </p>
              </div>
              {generalSettings}
            </div>
          </div>
        )}

        {activeTab === 'knowledge' && (
          <KnowledgeSettings
            enabled={draft.ragEnabled}
            topK={draft.ragTopK}
            onEnabledChange={(enabled) =>
              setDraft((value) => ({ ...value, ragEnabled: enabled }))
            }
            onTopKChange={(topK) =>
              setDraft((value) => ({ ...value, ragTopK: topK }))
            }
          />
        )}

        {activeTab === 'memory' && (
          <MemorySettings
            enabled={draft.memoryEnabled}
            onEnabledChange={(enabled) =>
              setDraft((value) => ({ ...value, memoryEnabled: enabled }))
            }
          />
        )}

        {activeTab === 'pet' && (
          <div className="grid gap-5 md:grid-cols-2">
            <div className="flex flex-col gap-4">
              <div className="text-muted-foreground text-[11px] font-medium tracking-wide uppercase">
                Companion
              </div>
              <div className="flex items-center justify-between gap-4">
                <div className="flex flex-col gap-0.5">
                  <Label htmlFor="show-pet">Show pet</Label>
                  <p className="text-muted-foreground text-xs">
                    Keep a companion on screen while you chat.
                  </p>
                </div>
                <Switch
                  id="show-pet"
                  checked={petDraft.visible}
                  onCheckedChange={(checked) =>
                    setPetDraft((value) => ({ ...value, visible: checked }))
                  }
                />
              </div>
              <div className="bg-muted/40 text-muted-foreground rounded-lg border p-3 text-xs leading-relaxed">
                Pets react to the app: they run while a response is streaming,
                investigate during web search, and look worried when a run fails.
                Click one to wave, click rapidly to unleash its signature power,
                or drag it anywhere on screen.
              </div>
            </div>

            <div className="flex flex-col gap-4">
              <div className="text-muted-foreground text-[11px] font-medium tracking-wide uppercase">
                Choose a pet
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {PETS.map((pet) => {
                  const selected = petDraft.id === pet.id
                  return (
                    <button
                      key={pet.id}
                      type="button"
                      onClick={() =>
                        setPetDraft((value) => ({
                          ...value,
                          id: pet.id,
                          visible: true,
                        }))
                      }
                      className={cn(
                        'focus-visible:ring-ring/50 flex flex-col gap-1 rounded-lg border p-3 text-start transition-colors outline-none focus-visible:ring-2',
                        selected
                          ? 'bg-muted/60 border-foreground/25'
                          : 'hover:bg-muted/40',
                      )}
                    >
                      <span className="flex items-center gap-2">
                        <IconPaw className="text-muted-foreground size-4" />
                        <span className="text-sm font-medium">{pet.name}</span>
                        <span className="text-muted-foreground ml-auto text-[10px] tracking-wide uppercase">
                          {pet.type}
                        </span>
                        {selected && <IconCheck className="text-primary size-4" />}
                      </span>
                      <span className="text-muted-foreground text-xs leading-relaxed">
                        {pet.description}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          </div>
        )}

        {testResult && (
          <div
            className={
              testResult.ok
                ? 'flex items-center gap-2 text-xs text-emerald-600 dark:text-emerald-400'
                : 'text-destructive flex items-center gap-2 text-xs'
            }
          >
            {testResult.ok ? (
              <IconCircleCheck className="size-4" />
            ) : (
              <IconCircleX className="size-4" />
            )}
            <span>{testResult.message}</span>
          </div>
        )}
        </div>

        <DialogFooter className="shrink-0">
          <Button type="button" variant="ghost" onClick={handleReset}>
            Reset
          </Button>
          {(activeTab === 'local' || activeTab === 'external') && (
            <Button
              type="button"
              variant="outline"
              onClick={handleTest}
              disabled={testing}
            >
              {testing ? <IconLoader2 className="animate-spin" /> : null}
              Test connection
            </Button>
          )}
          <Button type="button" onClick={handleSave}>
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
