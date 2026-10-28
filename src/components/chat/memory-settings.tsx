import { useCallback, useEffect, useState } from 'react'
import {
  IconBrain,
  IconLoader2,
  IconPin,
  IconPinned,
  IconPlus,
  IconTrash,
} from '@tabler/icons-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import {
  addMemory,
  deleteMemory,
  listMemories,
  updateMemory,
  type Memory,
} from '@/lib/memory-api'

type MemorySettingsProps = {
  enabled: boolean
  onEnabledChange: (enabled: boolean) => void
}

export function MemorySettings({
  enabled,
  onEnabledChange,
}: MemorySettingsProps) {
  const [memories, setMemories] = useState<Memory[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [content, setContent] = useState('')
  const [tags, setTags] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      setMemories(await listMemories())
    } catch (loadError) {
      setError(
        loadError instanceof Error ? loadError.message : 'Could not load memories',
      )
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const handleAdd = async () => {
    if (!content.trim()) return
    setBusy(true)
    try {
      const memory = await addMemory(content, {
        tags: tags
          .split(',')
          .map((tag) => tag.trim())
          .filter(Boolean),
      })
      setMemories((current) => [memory, ...current])
      setContent('')
      setTags('')
      toast.success('Memory saved')
    } catch (addError) {
      toast.error('Could not save memory', {
        description:
          addError instanceof Error ? addError.message : 'Request failed',
      })
    } finally {
      setBusy(false)
    }
  }

  const handlePin = async (memory: Memory) => {
    try {
      const next = await updateMemory(memory.id, { pinned: !memory.pinned })
      setMemories((current) =>
        current
          .map((entry) => (entry.id === next.id ? next : entry))
          .sort((a, b) => Number(b.pinned) - Number(a.pinned)),
      )
    } catch (pinError) {
      toast.error('Could not update memory', {
        description:
          pinError instanceof Error ? pinError.message : 'Request failed',
      })
    }
  }

  const handleDelete = async (memory: Memory) => {
    try {
      await deleteMemory(memory.id)
      setMemories((current) => current.filter((entry) => entry.id !== memory.id))
    } catch (deleteError) {
      toast.error('Could not delete memory', {
        description:
          deleteError instanceof Error
            ? deleteError.message
            : 'Request failed',
      })
    }
  }

  return (
    <div className="grid gap-5 md:grid-cols-2">
      <div className="flex flex-col gap-4">
        <div className="text-muted-foreground text-[11px] font-medium tracking-wide uppercase">
          Long-term memory
        </div>

        <div className="flex items-center justify-between gap-4">
          <div className="flex flex-col gap-0.5">
            <Label htmlFor="memory-enabled">Use memories in chat</Label>
            <p className="text-muted-foreground text-xs">
              PIKA retrieves relevant facts and preferences before replying.
            </p>
          </div>
          <Switch
            id="memory-enabled"
            checked={enabled}
            onCheckedChange={onEnabledChange}
          />
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="memory-content">Add a memory</Label>
          <Textarea
            id="memory-content"
            value={content}
            placeholder="I prefer TypeScript and pnpm. My timezone is IST."
            className="min-h-24"
            onChange={(event) => setContent(event.target.value)}
          />
          <Input
            value={tags}
            placeholder="Tags, comma separated (optional)"
            onChange={(event) => setTags(event.target.value)}
          />
          <Button
            type="button"
            size="sm"
            className="self-start"
            disabled={busy || !content.trim()}
            onClick={() => void handleAdd()}
          >
            {busy ? <IconLoader2 className="animate-spin" /> : <IconPlus />}
            Save memory
          </Button>
        </div>

        <div className="bg-muted/40 text-muted-foreground flex items-start gap-2 rounded-lg border p-3 text-xs leading-relaxed">
          <IconBrain className="mt-0.5 size-3.5 shrink-0" />
          Memories are stored in the local SQLite database. Pinned memories are
          always considered; the rest are matched to your message.
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-3">
        <div className="flex items-center justify-between">
          <div className="text-muted-foreground text-[11px] font-medium tracking-wide uppercase">
            Saved memories
          </div>
          <Badge variant="outline" className="font-mono text-[10px]">
            {memories.length}
          </Badge>
        </div>

        {loading ? (
          <div className="text-muted-foreground flex items-center gap-2 text-xs">
            <IconLoader2 className="size-3.5 animate-spin" />
            Loading memories…
          </div>
        ) : error ? (
          <p className="text-destructive text-xs">{error}</p>
        ) : memories.length === 0 ? (
          <div className="bg-muted/40 text-muted-foreground rounded-lg border border-dashed p-4 text-xs leading-relaxed">
            No memories yet. Add preferences, project context, or facts you want
            PIKA to remember.
          </div>
        ) : (
          <div className="flex max-h-80 flex-col gap-2 overflow-y-auto pe-1">
            {memories.map((memory) => (
              <div
                key={memory.id}
                className="bg-muted/30 flex items-start gap-2 rounded-lg border px-2.5 py-2"
              >
                <button
                  type="button"
                  aria-label={memory.pinned ? 'Unpin memory' : 'Pin memory'}
                  className={
                    memory.pinned
                      ? 'text-primary mt-0.5 shrink-0'
                      : 'text-muted-foreground hover:text-foreground mt-0.5 shrink-0'
                  }
                  onClick={() => void handlePin(memory)}
                >
                  {memory.pinned ? (
                    <IconPinned className="size-3.5" />
                  ) : (
                    <IconPin className="size-3.5" />
                  )}
                </button>
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <p className="text-xs leading-relaxed whitespace-pre-wrap">
                    {memory.content}
                  </p>
                  {memory.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {memory.tags.map((tag) => (
                        <span
                          key={tag}
                          className="bg-background text-muted-foreground rounded px-1.5 py-0.5 text-[10px]"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  aria-label="Delete memory"
                  className="text-muted-foreground hover:bg-background hover:text-destructive flex size-6 shrink-0 items-center justify-center rounded-md"
                  onClick={() => void handleDelete(memory)}
                >
                  <IconTrash className="size-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
