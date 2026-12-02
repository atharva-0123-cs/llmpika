import { useAuiState, useMessageTiming } from '@assistant-ui/react'
import { useSettingsStore } from '@/lib/settings-store'
import type { LlamaStats } from '@/lib/llama/types'
import { cn } from '@/lib/utils'

function formatDuration(ms?: number): string | null {
  if (ms === undefined) return null
  if (ms < 1000) return `${Math.round(ms)}ms`
  return `${(ms / 1000).toFixed(1)}s`
}

function formatRate(rate?: number): string | null {
  if (rate === undefined || !Number.isFinite(rate)) return null
  return `${rate.toFixed(1)} tok/s`
}

export function MessageStats({ className }: { className?: string }) {
  const showTiming = useSettingsStore((state) => state.showTiming)
  const timing = useMessageTiming()
  const stats = useAuiState(
    (state) => state.message.metadata.custom?.stats,
  ) as LlamaStats | undefined

  if (!showTiming || !timing) return null

  const duration = formatDuration(timing.totalStreamTime)
  const rate = formatRate(timing.tokensPerSecond)
  const items = [
    duration,
    timing.tokenCount ? `${timing.tokenCount} tokens` : null,
    rate,
  ].filter((item): item is string => item !== null)

  if (items.length === 0) return null

  const promptTokens = stats?.usage?.prompt_tokens
  const completionTokens = stats?.usage?.completion_tokens
  const detail = [
    promptTokens !== undefined ? `Prompt: ${promptTokens} tokens` : null,
    completionTokens !== undefined
      ? `Completion: ${completionTokens} tokens`
      : null,
    stats?.timings?.prompt_per_second
      ? `Prompt speed: ${stats.timings.prompt_per_second.toFixed(1)} tok/s`
      : null,
    stats?.timings?.predicted_per_second
      ? `Generation: ${stats.timings.predicted_per_second.toFixed(1)} tok/s`
      : null,
    stats?.finishReason ? `Finish: ${stats.finishReason}` : null,
  ]
    .filter((item): item is string => item !== null)
    .join('\n')

  return (
    <span
      title={detail || undefined}
      className={cn(
        'aui-message-stats text-muted-foreground/70 ms-auto me-2 hidden text-[11px] tabular-nums sm:inline',
        className,
      )}
    >
      {items.join(' · ')}
    </span>
  )
}
