import type {
  AttachmentAdapter,
  CompleteAttachment,
  PendingAttachment,
} from '@assistant-ui/react'
import { getSelectedModel } from '@/lib/models-store'
import { supportsVision } from '@/lib/llama/models'
import { clipText } from '@/lib/llama/messages'
import { v4 as uuidv4 } from 'uuid'

const MAX_TEXT_BYTES = 1024 * 1024
const MAX_IMAGE_BYTES = 8 * 1024 * 1024

const TEXT_EXTENSIONS = new Set([
  'txt',
  'md',
  'markdown',
  'mdx',
  'csv',
  'tsv',
  'json',
  'jsonc',
  'yaml',
  'yml',
  'toml',
  'xml',
  'html',
  'htm',
  'css',
  'scss',
  'less',
  'js',
  'jsx',
  'ts',
  'tsx',
  'mjs',
  'cjs',
  'py',
  'rb',
  'go',
  'rs',
  'java',
  'kt',
  'swift',
  'c',
  'h',
  'cpp',
  'hpp',
  'cs',
  'php',
  'sh',
  'bash',
  'zsh',
  'fish',
  'sql',
  'graphql',
  'gql',
  'ini',
  'conf',
  'env',
  'log',
  'tex',
  'diff',
  'patch',
])

const LANGUAGE_BY_EXTENSION: Record<string, string> = {
  ts: 'ts',
  tsx: 'tsx',
  js: 'js',
  jsx: 'jsx',
  py: 'python',
  rb: 'ruby',
  rs: 'rust',
  go: 'go',
  java: 'java',
  kt: 'kotlin',
  swift: 'swift',
  c: 'c',
  h: 'c',
  cpp: 'cpp',
  hpp: 'cpp',
  cs: 'csharp',
  php: 'php',
  sh: 'bash',
  bash: 'bash',
  zsh: 'bash',
  sql: 'sql',
  html: 'html',
  htm: 'html',
  css: 'css',
  scss: 'scss',
  json: 'json',
  jsonc: 'json',
  yaml: 'yaml',
  yml: 'yaml',
  toml: 'toml',
  xml: 'xml',
  md: 'markdown',
  markdown: 'markdown',
}

function extension(name: string): string {
  const dot = name.lastIndexOf('.')
  return dot === -1 ? '' : name.slice(dot + 1).toLowerCase()
}

function isImage(file: File): boolean {
  return file.type.startsWith('image/') || /\.(png|jpe?g|gif|webp|bmp|avif)$/i.test(file.name)
}

function isText(file: File): boolean {
  if (file.type.startsWith('text/')) return true
  if (['application/json', 'application/xml', 'application/javascript'].includes(file.type)) {
    return true
  }
  return TEXT_EXTENSIONS.has(extension(file.name))
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.addEventListener('load', () => resolve(String(reader.result)))
    reader.addEventListener('error', () => reject(new Error(`Could not read ${file.name}`)))
    reader.readAsDataURL(file)
  })
}

const textAccept =
  'text/*,application/json,application/xml,application/javascript,.md,.markdown,.mdx,.txt,.csv,.tsv,.json,.yaml,.yml,.toml,.xml,.html,.css,.scss,.js,.jsx,.ts,.tsx,.py,.rb,.go,.rs,.java,.kt,.swift,.c,.h,.cpp,.hpp,.cs,.php,.sh,.bash,.zsh,.sql,.graphql,.ini,.conf,.env,.log,.tex,.diff,.patch'

const imageAccept = 'image/png,image/jpeg,image/gif,image/webp,image/bmp,image/avif'

export class LlamaAttachmentAdapter implements AttachmentAdapter {
  accept = `${textAccept},${imageAccept}`

  async add({ file }: { file: File }): Promise<PendingAttachment> {
    if (isImage(file)) {
      if (!supportsVision(getSelectedModel())) {
        throw new Error(
          'The selected model does not support images. Choose a vision-capable model in Settings.',
        )
      }
      if (file.size > MAX_IMAGE_BYTES) {
        throw new Error(`${file.name} is larger than 8 MB.`)
      }
      return {
        id: uuidv4(),
        type: 'image',
        name: file.name,
        contentType: file.type || 'image/*',
        file,
        status: { type: 'requires-action', reason: 'composer-send' },
      }
    }

    if (!isText(file)) {
      throw new Error(`${file.name} is not a text file. Attach text, code, or images.`)
    }

    if (file.size > MAX_TEXT_BYTES) {
      throw new Error(`${file.name} is larger than 1 MB.`)
    }

    return {
      id: uuidv4(),
      type: 'document',
      name: file.name,
      contentType: file.type || 'text/plain',
      file,
      status: { type: 'requires-action', reason: 'composer-send' },
    }
  }

  async remove(): Promise<void> {}

  async send(attachment: PendingAttachment): Promise<CompleteAttachment> {
    const file = attachment.file

    if (attachment.type === 'image') {
      const image = await readAsDataUrl(file)
      return {
        ...attachment,
        status: { type: 'complete' },
        content: [
          {
            type: 'image',
            image,
            filename: attachment.name,
          },
        ],
      }
    }

    const text = await file.text()
    const language = LANGUAGE_BY_EXTENSION[extension(attachment.name)] ?? ''
    const body = clipText(text)

    return {
      ...attachment,
      status: { type: 'complete' },
      content: [
        {
          type: 'text',
          text: `Attached file: ${attachment.name}\n\n\`\`\`${language}\n${body}\n\`\`\``,
        },
      ],
    }
  }
}
