import { describe, expect, it } from 'vitest'
import { formatHttpError, httpStatusMessage } from './http-errors'

describe('http errors', () => {
  it('explains rate limits', () => {
    expect(httpStatusMessage(429)).toContain('Rate limit exceeded')
    expect(formatHttpError(429)).toContain('(HTTP 429)')
  })

  it('explains authentication and model lookup failures', () => {
    expect(httpStatusMessage(401)).toContain('Authentication failed')
    expect(httpStatusMessage(403)).toContain('Access denied')
    expect(httpStatusMessage(404)).toContain('model was not found')
  })

  it('explains request size and validation failures', () => {
    expect(httpStatusMessage(413)).toContain('too large')
    expect(httpStatusMessage(422)).toContain('rejected the request parameters')
  })

  it('explains server and gateway failures', () => {
    expect(httpStatusMessage(500)).toContain('internal error')
    expect(httpStatusMessage(502)).toContain('invalid response')
    expect(httpStatusMessage(503)).toContain('unavailable')
    expect(httpStatusMessage(504)).toContain('took too long')
  })

  it('falls back for unknown statuses', () => {
    expect(httpStatusMessage(418)).toBe('The API rejected the request.')
    expect(httpStatusMessage(599)).toContain('failed')
  })

  it('uses provider error codes when available', () => {
    expect(formatHttpError(429, '', 'insufficient_quota')).toContain(
      'quota is exhausted',
    )
    expect(formatHttpError(400, '', 'context_length_exceeded')).toContain(
      'conversation is too long',
    )
  })

  it('includes useful provider details', () => {
    expect(
      formatHttpError(429, 'Rate limit reached for this model.'),
    ).toContain('Rate limit reached for this model. (HTTP 429)')
  })

  it('ignores generic HTTP status details', () => {
    expect(formatHttpError(503, 'Service Unavailable')).toBe(
      'The service is unavailable. Try again shortly. (HTTP 503)',
    )
  })
})
