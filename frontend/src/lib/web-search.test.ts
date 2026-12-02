import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  buildWebSearchPrompt,
  parseBraveMarkdown,
  parseDuckDuckGoLiteMarkdown,
  searchWeb,
} from './web-search'

const liteMarkdown = `Title: latest AI news at DuckDuckGo

Markdown Content:
1.[Result **One**](https://duckduckgo.com/l/?uddg=https%3A%2F%2Fexample.com%2Fpage&rut=abc)
A useful snippet about the topic.
example.com/page

2.[Result Two](https://duckduckgo.com/l/?uddg=https%3A%2F%2Fsecond.example.org%2Fstory&rut=def)
Another result description.
second.example.org/story`

const braveMarkdown = `Title: Brave Search

Markdown Content:
[![Image 1: 🌐](https://imgs.search.brave.com/icon) NBC News nbcnews.com › artificial-intelligence Artificial intelligence news: Chat AI | NBC News](https://www.nbcnews.com/artificial-intelligence)

1 week ago -

First on NBC News: **Tens of thousands of voters have turned to an AI app**.

[![Image 2: 🌐](https://imgs.search.brave.com/icon) Reuters reuters.com › technology › artificial-intelligence Artificial Intelligence - AI News](https://www.reuters.com/technology/artificial-intelligence/)

6 hours ago -

How Artificial Intelligence is creating the next normal.

[View all](https://search.brave.com/videos)
`

const challengeMarkdown = `Title: DuckDuckGo

Markdown Content:
Unfortunately, bots use DuckDuckGo too.

Please complete the following challenge.`

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('parseDuckDuckGoLiteMarkdown', () => {
  it('extracts titles, decoded URLs, and snippets', () => {
    expect(parseDuckDuckGoLiteMarkdown(liteMarkdown)).toEqual([
      {
        title: 'Result One',
        url: 'https://example.com/page',
        snippet: 'A useful snippet about the topic.',
      },
      {
        title: 'Result Two',
        url: 'https://second.example.org/story',
        snippet: 'Another result description.',
      },
    ])
  })

  it('honors the result limit', () => {
    expect(parseDuckDuckGoLiteMarkdown(liteMarkdown, 1)).toHaveLength(1)
  })

  it('returns an empty list for challenge pages', () => {
    expect(parseDuckDuckGoLiteMarkdown(challengeMarkdown)).toEqual([])
  })
})

describe('parseBraveMarkdown', () => {
  it('extracts titles, URLs, and snippets', () => {
    expect(parseBraveMarkdown(braveMarkdown)).toEqual([
      {
        title: 'Artificial intelligence news: Chat AI | NBC News',
        url: 'https://www.nbcnews.com/artificial-intelligence',
        snippet:
          'First on NBC News: Tens of thousands of voters have turned to an AI app.',
      },
      {
        title: 'Artificial Intelligence - AI News',
        url: 'https://www.reuters.com/technology/artificial-intelligence/',
        snippet: 'How Artificial Intelligence is creating the next normal.',
      },
    ])
  })
})

describe('searchWeb', () => {
  it('normalizes the query and returns DuckDuckGo results', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(liteMarkdown))
    vi.stubGlobal('fetch', fetchMock)

    const result = await searchWeb('  latest   AI news ')

    expect(fetchMock.mock.calls[0][0]).toContain('q=latest+AI+news')
    expect(result.query).toBe('latest AI news')
    expect(result.status).toBe('complete')
    expect(result.results).toHaveLength(2)
  })

  it('falls back to Brave when DuckDuckGo is challenged', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(challengeMarkdown))
      .mockResolvedValueOnce(new Response(braveMarkdown))
    vi.stubGlobal('fetch', fetchMock)

    const result = await searchWeb('fallback test query')

    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(result.results[0]?.url).toBe(
      'https://www.nbcnews.com/artificial-intelligence',
    )
  })

  it('throws when every provider fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response('rate limited', { status: 429 })),
    )

    await expect(searchWeb('total failure query')).rejects.toThrow(
      'Rate limit exceeded',
    )
  })
})

describe('buildWebSearchPrompt', () => {
  it('includes sources and citation instructions', () => {
    const prompt = buildWebSearchPrompt({
      query: 'latest AI news',
      status: 'complete',
      results: [
        {
          title: 'Example',
          url: 'https://example.com',
          snippet: 'A snippet.',
        },
      ],
    })

    expect(prompt).toContain('latest AI news')
    expect(prompt).toContain('https://example.com')
    expect(prompt).toContain('cite relevant sources')
  })

  it('explains search failures to the model', () => {
    const prompt = buildWebSearchPrompt({
      query: 'test',
      results: [],
      status: 'error',
      error: 'Search timed out.',
    })

    expect(prompt).toContain('search was unavailable')
  })
})
