import {
  IconLayoutSidebar,
  IconLayoutSidebarLeftCollapse,
  IconMessage,
  IconPlus,
  IconSearch,
  IconTrash,
} from '@tabler/icons-react'
import {
  ThreadListItemPrimitive,
  ThreadListPrimitive,
  useAuiState,
} from '@assistant-ui/react'
import { useModelsStore } from '@/lib/models-store'
import { modelLabel } from '@/lib/llama/models'
import { formatBinding } from '@/lib/keybindings'
import { usedContextTokens, formatTokenCount } from '@/lib/context-usage'
import { useSettingsStore } from '@/lib/settings-store'
import { cn } from '@/lib/utils'

type ChatSidebarProps = {
  onNavigate?: () => void
  onToggle?: () => void
  onOpenSearch: () => void
  collapsed?: boolean
}

function ThreadListItem({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <ThreadListItemPrimitive.Root className="group relative flex items-center rounded-lg data-[active=true]:bg-muted">
      <ThreadListItemPrimitive.Trigger
        onClick={onNavigate}
        className="flex min-w-0 flex-1 items-center gap-2 rounded-lg px-2 py-2 text-start text-sm transition-colors hover:bg-muted/60 focus-visible:ring-ring/50 outline-none focus-visible:ring-2"
      >
        <IconMessage className="text-muted-foreground size-3.5 shrink-0" />
        <span className="min-w-0 flex-1 truncate">
          <ThreadListItemPrimitive.Title fallback="New chat" />
        </span>
      </ThreadListItemPrimitive.Trigger>
      <ThreadListItemPrimitive.Delete
        type="button"
        aria-label="Delete chat"
        title="Delete chat"
        className="text-muted-foreground hover:bg-background hover:text-destructive me-1 flex size-6 shrink-0 items-center justify-center rounded-md opacity-100 transition-opacity focus-visible:ring-ring/50 outline-none focus-visible:ring-2 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100"
      >
        <IconTrash className="size-3.5" />
      </ThreadListItemPrimitive.Delete>
    </ThreadListItemPrimitive.Root>
  )
}

export function ChatSidebar({
  onNavigate,
  onToggle,
  onOpenSearch,
  collapsed = false,
}: ChatSidebarProps) {
  const modelId = useSettingsStore((state) => state.model)
  const systemPrompt = useSettingsStore((state) => state.systemPrompt)
  const keybindings = useSettingsStore((state) => state.keybindings)
  const messages = useAuiState((state) => state.thread.messages)
  const models = useModelsStore((state) => state.models)
  const model = models.find((entry) => entry.id === modelId)
  const contextWindow = model?.contextWindow
  const usedTokens = usedContextTokens(messages, systemPrompt)
  const searchShortcut = formatBinding(keybindings.searchChats)
  const newChatShortcut = formatBinding(keybindings.newChat)
  const percent =
    contextWindow && contextWindow > 0
      ? Math.min(100, Math.round((usedTokens / contextWindow) * 100))
      : null

  if (collapsed) {
    return (
      <ThreadListPrimitive.Root className="bg-sidebar text-sidebar-foreground flex h-full flex-col items-center gap-2 px-2 py-2">
        <button
          type="button"
          onClick={onToggle}
          aria-label="Open chat history"
          title="Open chat history"
          className="bg-sidebar-primary text-sidebar-primary-foreground flex size-10 shrink-0 items-center justify-center rounded-2xl text-base font-bold transition-transform hover:scale-105"
        >
          P
        </button>
        <ThreadListPrimitive.New
          onClick={onNavigate}
          aria-label={`New chat (${newChatShortcut})`}
          title={`New chat (${newChatShortcut})`}
          className="hover:bg-muted focus-visible:ring-ring/50 flex size-10 shrink-0 items-center justify-center rounded-2xl border transition-[transform,background-color,border-color] duration-150 outline-none hover:-translate-y-0.5 focus-visible:ring-2 active:translate-y-0 motion-reduce:transform-none"
        >
          <IconPlus className="size-4" />
        </ThreadListPrimitive.New>
        <button
          type="button"
          onClick={onOpenSearch}
          aria-label={`Search chats (${searchShortcut})`}
          title={`Search chats (${searchShortcut})`}
          className="text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-ring/50 flex size-10 shrink-0 items-center justify-center rounded-2xl transition-colors outline-none focus-visible:ring-2"
        >
          <IconSearch className="size-4" />
        </button>
        <div className="bg-border my-1 h-px w-8 shrink-0" />
        <button
          type="button"
          onClick={onToggle}
          aria-label="Open chat history"
          title="Open chat history"
          className="text-muted-foreground hover:bg-muted hover:text-foreground flex size-10 items-center justify-center rounded-2xl transition-colors"
        >
          <IconLayoutSidebar className="size-4" />
        </button>
        <div
          role="progressbar"
          aria-label="Context window used"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent ?? 0}
          aria-valuetext={`${percent ?? 0}% of context window used`}
          title={
            contextWindow
              ? `${usedTokens.toLocaleString()} of ${contextWindow.toLocaleString()} tokens used`
              : `${usedTokens.toLocaleString()} tokens used`
          }
          className="relative mt-auto mb-1 size-10 shrink-0"
        >
          <svg viewBox="0 0 40 40" className="size-10 -rotate-90">
            <circle
              cx="20"
              cy="20"
              r="16"
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
              className="text-muted"
            />
            <circle
              cx="20"
              cy="20"
              r="16"
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
              strokeDasharray={2 * Math.PI * 16}
              strokeDashoffset={2 * Math.PI * 16 * (1 - (percent ?? 0) / 100)}
              className={cn(
                'transition-[stroke-dashoffset] duration-500',
                (percent ?? 0) >= 90
                  ? 'text-destructive'
                  : (percent ?? 0) >= 75
                    ? 'text-amber-500'
                    : 'text-primary',
              )}
            />
          </svg>
          <span className="text-muted-foreground absolute inset-0 flex items-center justify-center font-mono text-[9px] font-medium tabular-nums">
            {percent === null ? '—' : `${percent}%`}
          </span>
        </div>
      </ThreadListPrimitive.Root>
    )
  }

  return (
    <ThreadListPrimitive.Root className="bg-sidebar text-sidebar-foreground flex h-full flex-col">
      <div className="flex h-14 shrink-0 items-center justify-between border-b px-3">
        <span className="text-sm font-semibold tracking-tight">Chats</span>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={onOpenSearch}
            aria-label={`Search chats (${searchShortcut})`}
            title={`Search chats (${searchShortcut})`}
            className="text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-ring/50 flex size-7 items-center justify-center rounded-lg transition-colors outline-none focus-visible:ring-2"
          >
            <IconSearch className="size-4" />
          </button>
          {onToggle && (
            <button
              type="button"
              onClick={onToggle}
              aria-label="Close chat history"
              title="Close chat history"
              className="text-muted-foreground hover:bg-muted hover:text-foreground flex size-7 items-center justify-center rounded-lg transition-colors"
            >
              <IconLayoutSidebarLeftCollapse className="size-4" />
            </button>
          )}
        </div>
      </div>

      <div className="shrink-0 p-2">
        <ThreadListPrimitive.New
          onClick={onNavigate}
          title={`New chat (${newChatShortcut})`}
          className="group/new-chat hover:bg-muted focus-visible:ring-ring/50 relative flex w-full items-center gap-2 overflow-hidden rounded-lg border px-2.5 py-2 text-sm font-medium transition-[transform,background-color,border-color] duration-200 ease-out outline-none hover:translate-x-0.5 hover:-translate-y-0.5 focus-visible:ring-2 active:translate-x-0 active:translate-y-0 motion-reduce:transform-none"
        >
          <span
            aria-hidden="true"
            className="bg-foreground/10 pointer-events-none absolute inset-y-0 -left-1/2 w-1/2 -skew-x-12 opacity-0 group-hover/new-chat:animate-[retro-sweep_220ms_ease-out] group-hover/new-chat:opacity-100 motion-reduce:hidden"
          />
          <IconPlus className="size-4 transition-transform duration-150 ease-out group-hover/new-chat:rotate-90" />
          <span className="transition-[letter-spacing] duration-150 ease-out group-hover/new-chat:tracking-wider">
            New chat
          </span>
        </ThreadListPrimitive.New>
      </div>

      <div className="mt-2 min-h-0 flex-1 overflow-y-auto px-2 pb-3">
        <ThreadListPrimitive.Items>
          {() => <ThreadListItem onNavigate={onNavigate} />}
        </ThreadListPrimitive.Items>
      </div>

      <div className="bg-sidebar shrink-0 border-t px-3 py-3">
        <div className="text-muted-foreground/70 mb-2 truncate text-[11px]">
          {model ? modelLabel(model) : 'No model selected'}
        </div>
        <div className="flex flex-col gap-1.5 text-xs">
          <div
            className="flex items-center justify-between gap-3"
            title={
              contextWindow
                ? `${usedTokens.toLocaleString()} of ${contextWindow.toLocaleString()} tokens used`
                : `${usedTokens.toLocaleString()} tokens used`
            }
          >
            <span className="text-muted-foreground">Context used</span>
            <span className="text-foreground font-mono text-[11px] font-medium tabular-nums">
              {percent === null ? '—' : `${percent}%`}
            </span>
          </div>
          {contextWindow ? (
            <>
              <div
                role="progressbar"
                aria-label="Context window used"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={percent ?? 0}
                aria-valuetext={`${percent ?? 0}% of context window used`}
                className="bg-muted h-2 overflow-hidden rounded-full"
              >
                <div
                  className={cn(
                    'h-full rounded-full transition-[width] duration-500',
                    (percent ?? 0) >= 90
                      ? 'bg-destructive'
                      : (percent ?? 0) >= 75
                        ? 'bg-amber-500'
                        : 'bg-primary',
                  )}
                  style={{ width: `${percent ?? 0}%` }}
                />
              </div>
              <div className="text-muted-foreground/70 flex items-center justify-between gap-3 font-mono text-[10px] tabular-nums">
                <span>
                  {formatTokenCount(usedTokens)} / {formatTokenCount(contextWindow)}{' '}
                  tokens
                </span>
                <span>
                  {formatTokenCount(Math.max(0, contextWindow - usedTokens))} left
                </span>
              </div>
            </>
          ) : (
            <div className="text-muted-foreground/70 font-mono text-[10px] tabular-nums">
              {formatTokenCount(usedTokens)} tokens used
            </div>
          )}
        </div>
      </div>
    </ThreadListPrimitive.Root>
  )
}
