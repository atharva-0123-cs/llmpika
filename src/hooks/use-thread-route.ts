import { useCallback, useEffect, useState } from 'react'
import { threadHash, threadIdFromHash } from '@/lib/thread-route'

function currentThreadId(): string | undefined {
  if (typeof window === 'undefined') return undefined
  return threadIdFromHash(window.location.hash)
}

export function useThreadRoute() {
  const [threadId, setThreadId] = useState<string | undefined>(currentThreadId)

  useEffect(() => {
    const syncFromUrl = () => {
      setThreadId(currentThreadId())
    }
    window.addEventListener('popstate', syncFromUrl)
    window.addEventListener('hashchange', syncFromUrl)
    return () => {
      window.removeEventListener('popstate', syncFromUrl)
      window.removeEventListener('hashchange', syncFromUrl)
    }
  }, [])

  const onThreadIdChange = useCallback((nextThreadId: string | undefined) => {
    setThreadId(nextThreadId)
    if (typeof window === 'undefined') return

    const nextHash = threadHash(nextThreadId)
    if (window.location.hash === nextHash) return

    const nextUrl = `${window.location.pathname}${window.location.search}${nextHash}`
    const method =
      nextThreadId && (!window.location.hash || window.location.hash === '#/')
        ? 'replaceState'
        : 'pushState'
    window.history[method](
      { threadId: nextThreadId ?? null },
      '',
      nextUrl,
    )
  }, [])

  return { threadId, onThreadIdChange }
}
