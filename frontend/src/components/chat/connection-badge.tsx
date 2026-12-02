import { useConnectionStatus } from '@/hooks/use-connection-status'
import { cn } from '@/lib/utils'

const labels = {
  checking: 'Checking',
  online: 'Online',
  offline: 'Offline',
} as const

export function ConnectionBadge() {
  const { status, detail, refresh } = useConnectionStatus()

  return (
    <button
      type="button"
      onClick={refresh}
      title={detail}
      className="text-muted-foreground hover:bg-muted hover:text-foreground flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-xs transition-colors"
    >
      <span
        className={cn(
          'size-1.5 rounded-full',
          status === 'online' && 'bg-emerald-500',
          status === 'offline' && 'bg-destructive',
          status === 'checking' && 'bg-amber-500 animate-pulse',
        )}
      />
      <span className="hidden sm:inline">{labels[status]}</span>
      <span className="sr-only">Connection status: {labels[status]}. {detail}</span>
    </button>
  )
}
