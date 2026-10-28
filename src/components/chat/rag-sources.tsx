import { useAuiState } from '@assistant-ui/react'
import { IconBook } from '@tabler/icons-react'
import { motion } from 'motion/react'
import type { RagMetadata } from '@/lib/context-sources'
import { cn } from '@/lib/utils'

export function RagSources({ className }: { className?: string }) {
  const rag = useAuiState(
    (state) => state.message.metadata.custom?.ragSources,
  ) as RagMetadata | undefined

  if (!rag?.sources.length) return null

  return (
    <motion.div
      initial={{ opacity: 0, y: -4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18, ease: 'easeOut' }}
      className={cn('mt-3 border-t pt-2.5', className)}
    >
      <div className="text-muted-foreground mb-2 flex items-center gap-1.5 text-[11px] font-medium tracking-wide uppercase">
        <IconBook className="size-3" />
        Knowledge sources
      </div>
      <div className="flex flex-wrap gap-1.5">
        {rag.sources.map((source, index) => (
          <span
            key={`${source.id}-${index}`}
            title={source.content.slice(0, 500)}
            className="bg-muted/50 text-muted-foreground max-w-64 truncate rounded-md border px-2 py-1 text-xs"
          >
            [Source: {source.documentName}]
          </span>
        ))}
      </div>
    </motion.div>
  )
}
