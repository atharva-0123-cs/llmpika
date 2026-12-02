import { httpStatusMessage } from './http-errors'

export type WebSearchResult = {
  title: string
  url: string
  snippet: string
}

export type WebSearchMetadata = {
  query: string
  results: WebSearchResult[]
  status: 'searching' | 'complete' | 'error'
  error?: string
}

const CACHE_TTL_MS = 5 * 60 * 1000
const searchCache = new Map<string, { expiresAt: number; value: WebSearchMetadata }>()

function cleanMarkdown(text: string): string {
  return text
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\*\*/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function unwrapUrl(raw: string): string {
  try {
    const url = new URL(raw)
    return url.searchParams.get('uddg') ?? raw
  } catch {
    return raw
  }
}

function looksLikeDomain(text: string): boolean {
  return /^[\w.-]+\.[a-z]{2,}(?:\/\S*)?$/i.test(text)
}

function clipSnippet(text: string): string {
  const clean = cleanMarkdown(text)
  return clean.length > 420 ? `${clean.slice(0, 417)}...` : clean
}

export function parseDuckDuckGoLiteMarkdown(
  markdown: string,
  limit = 5,
): WebSearchResult[] {
  const results: WebSearchResult[] = []
  const pattern =
    /^\d+\.\[([^\]]+)\]\((https:\/\/duckduckgo\.com\/l\/\?uddg=[^)]+)\)\n([^\n]*)(?:\n([^\n]*))?/gm

  for (const match of markdown.matchAll(pattern)) {
    if (results.length >= limit) break
    const title = cleanMarkdown(match[1] ?? '')
    const url = unwrapUrl(match[2] ?? '')
    if (!title || !url) continue

    let snippet = clipSnippet(match[3] ?? '')
    if (looksLikeDomain(snippet)) snippet = ''
    if (!snippet) {
      const nextLine = clipSnippet(match[4] ?? '')
      if (!looksLikeDomain(nextLine)) snippet = nextLine
    }

    results.push({ title, url, snippet })
  }

  return results
}

const BRAVE_RESULT_LINE =
  /^\[!\[Image \d+(?:: [^\]]*)?\]\([^)]*\)\s*(.+?)\]\((https?:\/\/[^)\s]+)\)\s*$/gm
const BRAVE_DATE_LINE =
  /^(?:\d+\s+(?:minute|hour|day|week|month|year)s?\s+ago|[A-Z][a-z]{2}\s+\d{1,2},\s+\d{4})\b/i

function cleanBraveTitle(raw: string): string {
  let title = cleanMarkdown(raw)
  if (title.includes('›')) {
    title = title.replace(/^.*›\s*/, '')
    title = title.replace(/^[^\s]+\s+/, '')
  }
  return title.length > 200 ? `${title.slice(0, 197)}...` : title
}

function braveSnippet(between: string): string {
  for (const rawLine of between.split('\n')) {
    const line = rawLine.trim()
    if (!line) continue
    if (line.startsWith('[') || line.startsWith('![')) continue
    if (BRAVE_DATE_LINE.test(line)) continue
    if (line === 'Videos' || line === 'View all' || line === 'Find elsewhere') {
      continue
    }
    return clipSnippet(line)
  }
  return ''
}

export function parseBraveMarkdown(
  markdown: string,
  limit = 5,
): WebSearchResult[] {
  const results: WebSearchResult[] = []
  const seen = new Set<string>()
  const matches = [...markdown.matchAll(BRAVE_RESULT_LINE)]

  for (let index = 0; index < matches.length; index += 1) {
    if (results.length >= limit) break
    const match = matches[index]
    const rawTitle = match[1] ?? ''
    if ((rawTitle.match(/!\[/g) ?? []).length > 1) continue

    const title = cleanBraveTitle(rawTitle)
    const url = match[2] ?? ''
    if (!title || !url || seen.has(url)) continue
    if (/^https?:\/\/(?:[^/]+\.)?brave\.com\//.test(url)) continue

    const start = (match.index ?? 0) + match[0].length
    const end = matches[index + 1]?.index ?? markdown.length
    const snippet = braveSnippet(markdown.slice(start, end))

    seen.add(url)
    results.push({ title, url, snippet })
  }

  return results
}

type SearchProvider = {
  name: string
  url: (query: string) => string
  parse: (markdown: string, limit: number) => WebSearchResult[]
}

const providers: SearchProvider[] = [
  {
    name: 'DuckDuckGo',
    url: (query) =>
      `https://r.jina.ai/https://lite.duckduckgo.com/lite/?${new URLSearchParams({ q: query }).toString()}`,
    parse: parseDuckDuckGoLiteMarkdown,
  },
  {
    name: 'Brave',
    url: (query) =>
      `https://r.jina.ai/https://search.brave.com/search?${new URLSearchParams({ q: query }).toString()}`,
    parse: parseBraveMarkdown,
  },
]

export async function searchWeb(
  rawQuery: string,
  options: { limit?: number; signal?: AbortSignal } = {},
): Promise<WebSearchMetadata> {
  const query = rawQuery.trim().replace(/\s+/g, ' ').slice(0, 400)
  if (!query) return { query, results: [], status: 'complete' }

  const cached = searchCache.get(query)
  if (cached && cached.expiresAt > Date.now()) return cached.value

  let lastError: unknown
  for (const provider of providers) {
    try {
      const response = await fetch(provider.url(query), {
        headers: { Accept: 'text/plain' },
        cache: 'no-store',
        signal: options.signal,
      })
      if (!response.ok) {
        throw new Error(
          `${provider.name}: ${httpStatusMessage(response.status)} (HTTP ${response.status})`,
        )
      }

      const markdown = await response.text()
      const results = provider.parse(markdown, options.limit ?? 5)
      if (results.length === 0) {
        throw new Error(`${provider.name} returned no usable results.`)
      }

      const value: WebSearchMetadata = { query, results, status: 'complete' }
      searchCache.set(query, { expiresAt: Date.now() + CACHE_TTL_MS, value })
      if (searchCache.size > 20) {
        const oldest = searchCache.keys().next().value
        if (oldest) searchCache.delete(oldest)
      }
      return value
    } catch (error) {
      if (options.signal?.aborted) throw error
      lastError = error
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error('The search returned no usable results.')
}

export function buildWebSearchPrompt(search: WebSearchMetadata): string {
  const today = new Date().toISOString().slice(0, 10)
  const header = `Web search results for "${search.query}" (retrieved ${today}). Ground your answer in these results, cite relevant sources as inline Markdown links, and do not invent URLs or facts not supported by them. If the results do not answer the question, say so.`

  if (search.error) {
    return `${header}\n\nWeb search was requested but failed: ${search.error} Tell the user the web search was unavailable.`
  }

  if (search.results.length === 0) {
    return `${header}\n\nNo web results were found. Tell the user the search returned nothing.`
  }

  const entries = search.results
    .map(
      (result, index) =>
        `[${index + 1}] ${result.title}\nURL: ${result.url}\n${result.snippet}`,
    )
    .join('\n\n')

  return `${header}\n\n${entries}`
}
