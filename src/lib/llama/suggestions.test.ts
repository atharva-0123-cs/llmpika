import { describe, expect, it } from 'vitest'
import { parseSuggestions } from './suggestions'

describe('parseSuggestions', () => {
  it('parses a JSON array wrapped in markdown', () => {
    const raw = [
      '```json',
      '[',
      '  {"title":"Plan a trip","prompt":"Plan a three-day trip to Kyoto."},',
      '  {"title":"Debug code","prompt":"Explain how to debug a memory leak in Node.js."}',
      ']',
      '```',
    ].join('\n')

    expect(parseSuggestions(raw)).toEqual([
      { title: 'Plan a trip', prompt: 'Plan a three-day trip to Kyoto.' },
      {
        title: 'Debug code',
        prompt: 'Explain how to debug a memory leak in Node.js.',
      },
    ])
  })

  it('drops invalid entries, duplicates, and extra results', () => {
    const raw = JSON.stringify([
      { title: 'One', prompt: 'First prompt' },
      { title: 'One again', prompt: 'First prompt' },
      { title: '', prompt: 'Missing title' },
      { title: 'Two', prompt: 'Second prompt' },
      { title: 'Three', prompt: 'Third prompt' },
    ])

    expect(parseSuggestions(raw, 2)).toEqual([
      { title: 'One', prompt: 'First prompt' },
      { title: 'Two', prompt: 'Second prompt' },
    ])
  })

  it('returns an empty list for invalid output', () => {
    expect(parseSuggestions('Here are some ideas:')).toEqual([])
  })
})
