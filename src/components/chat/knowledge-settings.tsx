import { useCallback, useEffect, useRef, useState } from 'react'
import {
  IconBook,
  IconFileText,
  IconLoader2,
  IconPlus,
  IconTrash,
  IconUpload,
} from '@tabler/icons-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Slider } from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import {
  addNote,
  deleteDocument,
  listDocuments,
  uploadDocument,
  type KnowledgeDocument,
} from '@/lib/knowledge-api'

type KnowledgeSettingsProps = {
  enabled: boolean
  topK: number
  onEnabledChange: (enabled: boolean) => void
  onTopKChange: (topK: number) => void
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function KnowledgeSettings({
  enabled,
  topK,
  onEnabledChange,
  onTopKChange,
}: KnowledgeSettingsProps) {
  const [documents, setDocuments] = useState<KnowledgeDocument[]>([])
  const [embeddings, setEmbeddings] = useState(false)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [content, setContent] = useState('')
  const fileInput = useRef<HTMLInputElement>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await listDocuments()
      setDocuments(data.documents)
      setEmbeddings(data.embeddings)
    } catch (loadError) {
      setError(
        loadError instanceof Error ? loadError.message : 'Could not load library',
      )
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const handleFile = async (file: File | undefined) => {
    if (!file) return
    setBusy(true)
    try {
      await uploadDocument(file)
      toast.success('Document added', { description: file.name })
      await load()
    } catch (uploadError) {
      toast.error('Could not add document', {
        description:
          uploadError instanceof Error ? uploadError.message : 'Upload failed',
      })
    } finally {
      setBusy(false)
      if (fileInput.current) fileInput.current.value = ''
    }
  }

  const handleNote = async () => {
    if (!content.trim()) return
    setBusy(true)
    try {
      await addNote(name.trim() || 'Pasted note', content)
      setName('')
      setContent('')
      toast.success('Note added to knowledge')
      await load()
    } catch (addError) {
      toast.error('Could not add note', {
        description:
          addError instanceof Error ? addError.message : 'Request failed',
      })
    } finally {
      setBusy(false)
    }
  }

  const handleDelete = async (document: KnowledgeDocument) => {
    try {
      await deleteDocument(document.id)
      setDocuments((current) =>
        current.filter((entry) => entry.id !== document.id),
      )
    } catch (deleteError) {
      toast.error('Could not delete document', {
        description:
          deleteError instanceof Error ? deleteError.message : 'Request failed',
      })
    }
  }

  return (
    <div className="grid gap-5 md:grid-cols-2">
      <div className="flex flex-col gap-4">
        <div className="text-muted-foreground text-[11px] font-medium tracking-wide uppercase">
          Local knowledge
        </div>

        <div className="flex items-center justify-between gap-4">
          <div className="flex flex-col gap-0.5">
            <Label htmlFor="rag-enabled">Use knowledge in chat</Label>
            <p className="text-muted-foreground text-xs">
              Retrieve relevant excerpts from your library before each reply.
            </p>
          </div>
          <Switch
            id="rag-enabled"
            checked={enabled}
            onCheckedChange={onEnabledChange}
          />
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <Label>Excerpts per reply</Label>
            <span className="text-muted-foreground text-xs tabular-nums">
              {topK}
            </span>
          </div>
          <Slider
            value={[topK]}
            min={1}
            max={12}
            step={1}
            onValueChange={(value) => {
              const next = Array.isArray(value) ? value[0] : value
              onTopKChange(next ?? 5)
            }}
          />
          <p className="text-muted-foreground text-xs">
            {embeddings
              ? 'Server embeddings are enabled for semantic retrieval.'
              : 'Knowledge retrieval is disabled. Configure PIKA_EMBEDDING_* on the API server to enable semantic search.'}
          </p>
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <Label>Upload a text document</Label>
            <input
              ref={fileInput}
              type="file"
              className="hidden"
              accept=".txt,.md,.markdown,.csv,.json,.jsonl,.yaml,.yml,.toml,.xml,.html,.htm,.css,.js,.jsx,.ts,.tsx,.py,.rb,.go,.rs,.java,.c,.h,.cpp,.hpp,.sql,.sh,.log,text/*,application/json"
              onChange={(event) => void handleFile(event.target.files?.[0])}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={() => fileInput.current?.click()}
            >
              {busy ? (
                <IconLoader2 className="animate-spin" />
              ) : (
                <IconUpload />
              )}
              Upload
            </Button>
          </div>
          <p className="text-muted-foreground text-xs">
            Text, Markdown, code, CSV, JSON, and HTML up to 4 MB.
          </p>
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="note-name">Or paste a note</Label>
          <Input
            id="note-name"
            value={name}
            placeholder="Optional title"
            onChange={(event) => setName(event.target.value)}
          />
          <Textarea
            value={content}
            placeholder="Paste reference text, documentation, or notes…"
            className="min-h-24"
            onChange={(event) => setContent(event.target.value)}
          />
          <Button
            type="button"
            size="sm"
            className="self-start"
            disabled={busy || !content.trim()}
            onClick={() => void handleNote()}
          >
            <IconPlus />
            Add to knowledge
          </Button>
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-3">
        <div className="flex items-center justify-between">
          <div className="text-muted-foreground text-[11px] font-medium tracking-wide uppercase">
            Library
          </div>
          <Badge variant="outline" className="font-mono text-[10px]">
            {documents.length} docs
          </Badge>
        </div>

        {loading ? (
          <div className="text-muted-foreground flex items-center gap-2 text-xs">
            <IconLoader2 className="size-3.5 animate-spin" />
            Loading library…
          </div>
        ) : error ? (
          <p className="text-destructive text-xs">{error}</p>
        ) : documents.length === 0 ? (
          <div className="bg-muted/40 text-muted-foreground rounded-lg border border-dashed p-4 text-xs leading-relaxed">
            Nothing here yet. Add a document and PIKA can cite it in answers.
          </div>
        ) : (
          <div className="flex max-h-80 flex-col gap-2 overflow-y-auto pe-1">
            {documents.map((document) => (
              <div
                key={document.id}
                className="bg-muted/30 flex items-start gap-2.5 rounded-lg border px-2.5 py-2"
              >
                <IconFileText className="text-muted-foreground mt-0.5 size-4 shrink-0" />
                <div className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-xs font-medium">
                    {document.name}
                  </span>
                  <span className="text-muted-foreground text-[10px] tabular-nums">
                    {document.chunkCount} chunks · {formatBytes(document.size)}
                  </span>
                </div>
                <button
                  type="button"
                  aria-label={`Delete ${document.name}`}
                  className="text-muted-foreground hover:bg-background hover:text-destructive flex size-6 shrink-0 items-center justify-center rounded-md"
                  onClick={() => void handleDelete(document)}
                >
                  <IconTrash className="size-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="bg-muted/40 text-muted-foreground flex items-start gap-2 rounded-lg border p-3 text-xs leading-relaxed">
          <IconBook className="mt-0.5 size-3.5 shrink-0" />
          Documents stay in the local SQLite database. Nothing is uploaded to a
          third party unless you configure an embedding server.
        </div>
      </div>
    </div>
  )
}
