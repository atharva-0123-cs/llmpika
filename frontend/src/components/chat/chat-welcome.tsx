import { useCallback, useEffect, useRef, useState } from 'react'
import {
  IconArrowUpRight,
  IconBook2,
  IconCode,
  IconRefresh,
  IconSparkles,
  IconWand,
} from '@tabler/icons-react'
import { useAui } from '@assistant-ui/react'
import { Button } from '@/components/ui/button'
import { useModelsStore } from '@/lib/models-store'
import { modelLabel } from '@/lib/llama/models'
import { getExternalProvider } from '@/lib/llama/providers'
import {
  FALLBACK_SUGGESTIONS,
  generatePromptSuggestions,
  type PromptSuggestion,
} from '@/lib/llama/suggestions'
import { useSettingsStore } from '@/lib/settings-store'

const promptIcons = [IconSparkles, IconCode, IconBook2, IconWand]

function shuffledFallback(): PromptSuggestion[] {
  return [...FALLBACK_SUGGESTIONS].sort(() => Math.random() - 0.5)
}

export function ChatWelcome() {
  const aui = useAui()
  const modelId = useSettingsStore((state) => state.model)
  const provider = useSettingsStore((state) => state.provider)
  const externalProvider = useSettingsStore((state) => state.externalProvider)
  const models = useModelsStore((state) => state.models)
  const status = useModelsStore((state) => state.status)
  const [suggestions, setSuggestions] = useState<PromptSuggestion[]>(shuffledFallback)
  const [generated, setGenerated] = useState(false)
  const [generating, setGenerating] = useState(false)
  const requestRef = useRef<AbortController | null>(null)
  const seenRef = useRef<string[]>([])

  const model = models.find((entry) => entry.id === modelId)
  const source =
    provider === 'local'
      ? 'through llama.cpp on your machine'
      : `through the ${getExternalProvider(externalProvider).label} API`

  const loadSuggestions = useCallback(async () => {
    const controller = new AbortController()
    requestRef.current?.abort()
    requestRef.current = controller
    setGenerating(true)
    setGenerated(false)

    try {
      const next = await generatePromptSuggestions(
        4,
        controller.signal,
        seenRef.current,
      )
      if (controller.signal.aborted || next.length === 0) return

      setSuggestions(next)
      setGenerated(true)
      seenRef.current = [
        ...next.map((suggestion) => suggestion.prompt),
        ...seenRef.current,
      ].slice(0, 20)
    } finally {
      if (requestRef.current === controller) {
        requestRef.current = null
        setGenerating(false)
      }
    }
  }, [])

  useEffect(() => {
    return () => {
      requestRef.current?.abort()
    }
  }, [modelId, provider, externalProvider])

  const sendPrompt = (prompt: string) => {
    aui.composer.setText(prompt)
    aui.composer.send()
  }

  return (
    <div className="animate-in fade-in slide-in-from-bottom-2 mb-8 flex flex-col gap-6 px-2 duration-300">
      <div className="flex flex-col gap-2">
        <div className="bg-muted text-muted-foreground flex size-10 items-center justify-center rounded-xl">
          <IconSparkles className="size-5" />
        </div>
        <h1 className="text-2xl font-semibold tracking-tight">
          What can I help you with?
        </h1>
        <p className="text-muted-foreground max-w-md text-sm leading-relaxed">
          {model
            ? `Talking to ${modelLabel(model)} ${source}.${
                provider === 'local' ? ' Everything stays on your machine.' : ''
              }`
            : status === 'loading'
              ? 'Loading models from the server…'
              : 'Choose a local or external model in Settings to get started.'}
        </p>
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-muted-foreground text-xs">
            {generated && model
              ? `Ideas from ${modelLabel(model)}`
              : 'Starter ideas'}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="xs"
            className="text-muted-foreground hover:text-foreground"
            onClick={() => void loadSuggestions()}
            disabled={generating || !modelId}
            aria-label="Generate new suggestions"
          >
            <IconRefresh
              className={generating ? 'size-3 animate-spin' : 'size-3'}
            />
            {generating ? 'Thinking…' : 'New ideas'}
          </Button>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          {suggestions.map(({ title, prompt }, index) => {
            const Icon = promptIcons[index % promptIcons.length]
            return (
              <button
                key={prompt}
                type="button"
                onClick={() => sendPrompt(prompt)}
                className="group hover:bg-muted/60 focus-visible:ring-ring/50 flex items-start gap-3 rounded-xl border p-3 text-start transition-colors outline-none focus-visible:ring-2"
              >
                <span className="bg-muted text-muted-foreground group-hover:bg-background flex size-8 shrink-0 items-center justify-center rounded-lg transition-colors">
                  <Icon className="size-4" />
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="flex items-center gap-1 text-sm font-medium">
                    {title}
                    <IconArrowUpRight className="text-muted-foreground/50 size-3.5 opacity-0 transition-opacity group-hover:opacity-100" />
                  </span>
                  <span className="text-muted-foreground line-clamp-2 text-xs leading-relaxed">
                    {prompt}
                  </span>
                </span>
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
