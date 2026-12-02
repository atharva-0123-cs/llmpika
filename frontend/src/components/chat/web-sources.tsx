import { useAuiState } from '@assistant-ui/react'
import {
  IconAlertTriangle,
  IconLoader2,
  IconWorld,
} from '@tabler/icons-react'
import { AnimatePresence, motion } from 'motion/react'
import type { WebSearchMetadata } from '@/lib/web-search'
import { cn } from '@/lib/utils'

function hostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

export function WebSources({ className }: { className?: string }) {
  const search = useAuiState(
    (state) => state.message.metadata.custom?.webSearch,
  ) as WebSearchMetadata | undefined
  const isRunning = useAuiState(
    (state) => state.message.status?.type === 'running',
  )

  if (!search) return null
  if (search.status === 'searching' && !isRunning) return null

  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={search.status}
        initial={{ opacity: 0, y: -4 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -2 }}
        transition={{ duration: 0.18, ease: 'easeOut' }}
        className={cn('mt-3 border-t pt-2.5', className)}
      >
        {search.status === 'searching' ? (
          <div className="text-muted-foreground flex items-center gap-2 text-xs">
            <IconLoader2 className="size-3.5 shrink-0 animate-spin" />
            <span className="truncate">
              Searching the web for “{search.query}”…
            </span>
          </div>
        ) : search.status === 'error' ? (
          <div className="text-destructive flex items-start gap-2 text-xs">
            <IconAlertTriangle className="mt-0.5 size-3.5 shrink-0" />
            <span>Web search failed: {search.error ?? 'Unknown error'}</span>
          </div>
        ) : search.results.length > 0 ? (
          <>
            <div className="text-muted-foreground mb-2 flex items-center gap-1.5 text-[11px] font-medium tracking-wide uppercase">
              <IconWorld className="size-3" />
              Web sources
            </div>
            <div className="flex flex-wrap gap-1.5">
              {search.results.map((result) => (
                <motion.a
                  key={result.url}
                  href={result.url}
                  target="_blank"
                  rel="noreferrer noopener"
                  title={result.title}
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.97 }}
                  className="bg-muted/50 text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-ring max-w-56 truncate rounded-md border px-2 py-1 text-xs no-underline transition-colors focus-visible:ring-2 focus-visible:outline-none"
                >
                  {hostname(result.url)}
                </motion.a>
              ))}
            </div>
          </>
        ) : null}
      </motion.div>
    </AnimatePresence>
  )
}
