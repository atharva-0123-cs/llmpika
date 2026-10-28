import { useAuiState } from '@assistant-ui/react'
import { IconLoader2 } from '@tabler/icons-react'
import { AnimatePresence, motion } from 'motion/react'
import type { LocalSearchMetadata } from '@/lib/context-sources'
import { cn } from '@/lib/utils'

const scopeLabel: Record<LocalSearchMetadata['scope'], string> = {
  knowledge: 'Searching knowledge for',
  memory: 'Checking memories for',
  both: 'Searching knowledge and memories for',
}

export function LocalSearchStatus({ className }: { className?: string }) {
  const search = useAuiState(
    (state) => state.message.metadata.custom?.localSearch,
  ) as LocalSearchMetadata | undefined
  const isRunning = useAuiState(
    (state) => state.message.status?.type === 'running',
  )

  if (!search || search.status !== 'searching' || !isRunning) return null

  return (
    <AnimatePresence initial={false}>
      <motion.div
        initial={{ opacity: 0, y: -4 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -2 }}
        transition={{ duration: 0.18, ease: 'easeOut' }}
        className={cn(
          'text-muted-foreground mt-3 flex items-center gap-2 border-t pt-2.5 text-xs',
          className,
        )}
      >
        <IconLoader2 className="size-3.5 shrink-0 animate-spin" />
        <span className="truncate">
          {scopeLabel[search.scope]} “{search.query}”…
        </span>
      </motion.div>
    </AnimatePresence>
  )
}
