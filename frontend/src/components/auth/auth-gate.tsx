import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { IconPaw } from '@tabler/icons-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAuthStore } from '@/lib/auth'

export function AuthGate({ children }: { children: ReactNode }) {
  const status = useAuthStore((state) => state.status)
  const error = useAuthStore((state) => state.error)
  const init = useAuthStore((state) => state.init)
  const login = useAuthStore((state) => state.login)
  const register = useAuthStore((state) => state.register)
  const clearError = useAuthStore((state) => state.clearError)

  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    void init()
  }, [init])

  useEffect(() => {
    const handleUnauthorized = () =>
      useAuthStore.getState().handleUnauthorized()
    window.addEventListener('pika:unauthorized', handleUnauthorized)
    return () =>
      window.removeEventListener('pika:unauthorized', handleUnauthorized)
  }, [])

  if (status === 'authenticated') return <>{children}</>

  const switchMode = () => {
    setMode((current) => (current === 'login' ? 'register' : 'login'))
    clearError()
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (submitting) return
    setSubmitting(true)
    try {
      if (mode === 'login') {
        await login(email, password)
      } else {
        await register(email, password)
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="bg-background flex min-h-dvh items-center justify-center p-4">
      <div className="w-full max-w-sm rounded-2xl border p-6 shadow-sm">
        <div className="mb-6 flex flex-col items-center gap-2 text-center">
          <div className="bg-primary text-primary-foreground flex size-11 items-center justify-center rounded-2xl">
            <IconPaw className="size-6" />
          </div>
          <h1 className="text-lg font-semibold tracking-tight">PIKA</h1>
          <p className="text-muted-foreground text-sm">
            {mode === 'login'
              ? 'Sign in to keep your chats, memories, and knowledge in sync.'
              : 'Create an account to save your chats, memories, and knowledge.'}
          </p>
        </div>

        {status === 'loading' ? (
          <div className="text-muted-foreground flex items-center justify-center gap-2 py-8 text-sm">
            <span className="border-muted-foreground/40 border-t-foreground size-4 animate-spin rounded-full border-2" />
            Restoring session…
          </div>
        ) : (
          <form className="flex flex-col gap-4" onSubmit={submit}>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="auth-email">Email</Label>
              <Input
                id="auth-email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="auth-password">Password</Label>
              <Input
                id="auth-password"
                type="password"
                autoComplete={
                  mode === 'login' ? 'current-password' : 'new-password'
                }
                placeholder={
                  mode === 'register' ? 'At least 8 characters' : 'Your password'
                }
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />
            </div>

            {error && (
              <p className="text-destructive text-sm" role="alert">
                {error}
              </p>
            )}

            <Button type="submit" size="lg" disabled={submitting}>
              {submitting
                ? 'Please wait…'
                : mode === 'login'
                  ? 'Sign in'
                  : 'Create account'}
            </Button>

            <button
              type="button"
              onClick={switchMode}
              className="text-muted-foreground hover:text-foreground text-sm transition-colors"
            >
              {mode === 'login'
                ? "Don't have an account? Sign up"
                : 'Already have an account? Sign in'}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
