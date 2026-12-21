import { useEffect, useState, type ReactNode } from 'react'
import {
  IconLoader2,
  IconMessage,
  IconSearch,
} from '@tabler/icons-react'
import { useAui } from '@assistant-ui/react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import {
  listRecentChats,
  searchChats,
  type ChatSearchMatch,
  type RecentChat,
} from '@/lib/chat-search'
import { cn } from '@/lib/utils'

type ChatSearchDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  onNavigate?: () => void
}

type DisplayChat = {
  remoteId: string
  title?: string
  lastMessageAt?: string
  snippet?: string
  role?: 'user' | 'assistant'
}

function HighlightedText({
  text,
  query,
}: {
  text: string
  query: string
}) {
  if (!query) return <>{text}</>

  const lowerText = text.toLowerCase()
  const lowerQuery = query.toLowerCase()
  const parts: ReactNode[] = []
  let cursor = 0
  let index = lowerText.indexOf(lowerQuery)

  while (index !== -1 && lowerQuery.length > 0) {
    if (index > cursor) parts.push(text.slice(cursor, index))
    parts.push(
      <mark
        key={`${index}-${cursor}`}
        className="bg-primary/15 text-foreground rounded-[2px] px-0.5"
      >
        {text.slice(index, index + lowerQuery.length)}
      </mark>,
    )
    cursor = index + lowerQuery.length
    index = lowerText.indexOf(lowerQuery, cursor)
  }

  if (cursor < text.length) parts.push(text.slice(cursor))
  return <>{parts}</>
}

function formatTimestamp(value?: string): string {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const now = new Date()
  if (date.toDateString() === now.toDateString()) {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  }
  if (date.getFullYear() === now.getFullYear()) {
    return date.toLocaleDateString([], { month: 'short', day: 'numeric' })
  }
  return date.toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Could not load chats.'
}

export function ChatSearchDialog({
  open,
  onOpenChange,
  onNavigate,
}: ChatSearchDialogProps) {
  const aui = useAui()
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<ChatSearchMatch[]>([])
  const [recent, setRecent] = useState<RecentChat[]>([])
  const [recentLoading, setRecentLoading] = useState(open)
  const [searching, setSearching] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [activeIndex, setActiveIndex] = useState(0)

  const trimmedQuery = query.trim()
  const showingRecent = trimmedQuery.length === 0
  const items: DisplayChat[] = showingRecent ? recent : results

  const handleQueryChange = (value: string) => {
    setQuery(value)
    const nextTrimmed = value.trim()
    if (nextTrimmed === trimmedQuery) return
    setResults([])
    setActiveIndex(0)
    setError(null)
    setSearching(nextTrimmed.length > 0)
  }

  useEffect(() => {
    if (!open) return

    const controller = new AbortController()
    listRecentChats(controller.signal)
      .then((chats) => {
        if (!controller.signal.aborted) setRecent(chats)
      })
      .catch((loadError) => {
        if (!controller.signal.aborted) setError(errorMessage(loadError))
      })
      .finally(() => {
        if (!controller.signal.aborted) setRecentLoading(false)
      })

    return () => controller.abort()
  }, [open])

  useEffect(() => {
    if (!open || !trimmedQuery) return

    const controller = new AbortController()
    const timeout = setTimeout(() => {
      searchChats(trimmedQuery, controller.signal)
        .then((matches) => {
          if (controller.signal.aborted) return
          setResults(matches)
          setActiveIndex(0)
        })
        .catch((searchError) => {
          if (controller.signal.aborted) return
          setError(errorMessage(searchError))
          setResults([])
        })
        .finally(() => {
          if (!controller.signal.aborted) setSearching(false)
        })
    }, 180)

    return () => {
      clearTimeout(timeout)
      controller.abort()
    }
  }, [trimmedQuery, open])

  const openChat = (threadId: string) => {
    aui.threads.switchToThread(threadId)
    onOpenChange(false)
    onNavigate?.()
  }

  const handleInputKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      if (items.length > 0) {
        setActiveIndex((index) => (index + 1) % items.length)
      }
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      if (items.length > 0) {
        setActiveIndex((index) => (index - 1 + items.length) % items.length)
      }
    } else if (event.key === 'Enter') {
      const item = items[activeIndex]
      if (item) {
        event.preventDefault()
        openChat(item.remoteId)
      }
    }
  }

  const loading = showingRecent ? recentLoading : searching
  const emptyMessage = showingRecent
    ? 'No chats yet. Start a conversation to see it here.'
    : `No chats found for “${trimmedQuery}”.`

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex h-[min(78dvh,640px)] max-h-[88dvh] flex-col gap-3 overflow-hidden p-4 sm:max-w-2xl">
        <DialogHeader className="shrink-0 pe-8">
          <DialogTitle>Search chats</DialogTitle>
          <DialogDescription>
            Find conversations by title or message content.
          </DialogDescription>
        </DialogHeader>

        <div className="relative shrink-0">
          <IconSearch className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2" />
          <Input
            autoFocus
            value={query}
            onChange={(event) => handleQueryChange(event.target.value)}
            onKeyDown={handleInputKeyDown}
            placeholder="Search chat history..."
            aria-label="Search chat history"
            className="h-9 pr-9 pl-8"
          />
          {loading && (
            <IconLoader2 className="text-muted-foreground absolute top-1/2 right-2.5 size-4 -translate-y-1/2 animate-spin" />
          )}
        </div>

        <div className="bg-muted/20 min-h-0 flex-1 overflow-y-auto rounded-lg border p-1.5">
          {loading && items.length === 0 ? (
            <div className="text-muted-foreground flex h-full items-center justify-center gap-2 text-sm">
              <IconLoader2 className="size-4 animate-spin" />
              {showingRecent ? 'Loading chats…' : 'Searching…'}
            </div>
          ) : items.length > 0 ? (
            <>
              {showingRecent && (
                <div className="text-muted-foreground/80 px-2.5 py-1.5 text-[11px] font-medium tracking-wide uppercase">
                  Recent chats
                </div>
              )}
              {items.map((item, index) => (
                <button
                  key={item.remoteId}
                  type="button"
                  onClick={() => openChat(item.remoteId)}
                  onMouseEnter={() => setActiveIndex(index)}
                  className={cn(
                    'focus-visible:ring-ring/50 flex w-full items-start gap-3 rounded-lg px-2.5 py-2 text-start transition-colors outline-none focus-visible:ring-2',
                    index === activeIndex ? 'bg-muted' : 'hover:bg-muted/60',
                  )}
                >
                  <span className="bg-background text-muted-foreground mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md border">
                    <IconMessage className="size-3.5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="truncate text-sm font-medium">
                        <HighlightedText
                          text={item.title || 'New chat'}
                          query={trimmedQuery}
                        />
                      </span>
                      <span className="text-muted-foreground shrink-0 font-mono text-[10px] tabular-nums">
                        {formatTimestamp(item.lastMessageAt)}
                      </span>
                    </span>
                    {item.snippet && (
                      <span className="text-muted-foreground mt-0.5 flex items-start gap-1.5 text-xs leading-relaxed">
                        {item.role && (
                          <span className="bg-muted text-foreground/80 shrink-0 rounded px-1 py-0.5 text-[10px] leading-none font-medium">
                            {item.role === 'user' ? 'You' : 'Assistant'}
                          </span>
                        )}
                        <span className="line-clamp-2 min-w-0 flex-1">
                          <HighlightedText
                            text={item.snippet}
                            query={trimmedQuery}
                          />
                        </span>
                      </span>
                    )}
                  </span>
                </button>
              ))}
            </>
          ) : error ? (
            <div className="text-destructive flex h-full items-center justify-center px-4 text-center text-sm">
              {error}
            </div>
          ) : (
            <div className="text-muted-foreground flex h-full items-center justify-center px-4 text-center text-sm">
              {emptyMessage}
            </div>
          )}
        </div>

        <div className="text-muted-foreground flex shrink-0 items-center justify-between gap-2 px-1 text-[11px]">
          <span>
            {trimmedQuery
              ? `${items.length} result${items.length === 1 ? '' : 's'}`
              : `${recent.length} recent chat${recent.length === 1 ? '' : 's'}`}
          </span>
          <span className="hidden sm:inline">↑↓ navigate · Enter open</span>
        </div>
      </DialogContent>
    </Dialog>
  )
}
