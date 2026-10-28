const STATUS_MESSAGES: Record<number, string> = {
  400: 'The request was rejected. Check the model and request settings.',
  401: 'Authentication failed. Check your API key.',
  402: 'Payment is required. Check your API plan or billing details.',
  403: 'Access denied. Your API key may not have permission to use this model.',
  404: 'The API endpoint or model was not found. Check the base URL and model name.',
  405: 'The API does not allow this request method.',
  406: 'The API could not provide a response in a supported format.',
  408: 'The request timed out. Try again.',
  409: 'The request conflicts with the current server state. Try again.',
  410: 'The requested API resource is no longer available.',
  413: 'The request is too large. Reduce the prompt, attachments, or max tokens.',
  415: 'The API does not support this request format.',
  422: 'The API rejected the request parameters. Check the model and settings.',
  429: 'Rate limit exceeded. Wait a moment and try again, or check your API quota and billing.',
  500: 'The server hit an internal error. Try again.',
  501: 'The API does not support this feature.',
  502: 'The server returned an invalid response. Try again.',
  503: 'The service is unavailable. Try again shortly.',
  504: 'The server took too long to respond. Try again.',
  529: 'The provider is overloaded. Try again shortly.',
}

const GENERIC_DETAILS = new Set([
  'bad request',
  'unauthorized',
  'payment required',
  'forbidden',
  'not found',
  'method not allowed',
  'not acceptable',
  'request timeout',
  'conflict',
  'gone',
  'payload too large',
  'unsupported media type',
  'unprocessable entity',
  'too many requests',
  'internal server error',
  'not implemented',
  'bad gateway',
  'service unavailable',
  'gateway timeout',
  'overloaded',
])

const CODE_MESSAGES: Record<string, string> = {
  insufficient_quota:
    'Your API quota is exhausted. Check your billing and usage limits.',
  rate_limit_exceeded: 'Rate limit exceeded. Wait a moment and try again.',
  context_length_exceeded:
    'The conversation is too long for this model. Start a new chat or reduce the context.',
  invalid_api_key: 'Authentication failed. Check your API key.',
  model_not_found:
    'The selected model is not available. Choose a different model.',
}

type ErrorBody = {
  error?: { message?: unknown; code?: unknown } | string
  message?: unknown
  code?: unknown
}

export function httpStatusMessage(status: number): string {
  const known = STATUS_MESSAGES[status]
  if (known) return known
  if (status >= 500) return 'The server failed to complete the request. Try again.'
  if (status >= 400) return 'The API rejected the request.'
  return 'The request failed.'
}

function cleanDetail(value: unknown): string {
  if (typeof value !== 'string') return ''
  return value.replace(/\s+/g, ' ').trim().slice(0, 400)
}

export function formatHttpError(
  status: number,
  detail = '',
  code = '',
): string {
  const knownCode = CODE_MESSAGES[code]
  const message = knownCode ?? httpStatusMessage(status)
  const cleaned = cleanDetail(detail)
  const normalizedDetail = cleaned.toLowerCase()
  const sameMessage = normalizedDetail === message.toLowerCase()
  const genericDetail = GENERIC_DETAILS.has(normalizedDetail)

  if (!cleaned || sameMessage || genericDetail) {
    return `${message} (HTTP ${status})`
  }
  return `${message} ${cleaned} (HTTP ${status})`
}

export async function responseHttpError(response: Response): Promise<string> {
  let detail = ''
  let code = ''

  try {
    const body = (await response.json()) as ErrorBody
    if (typeof body.error === 'string') {
      detail = body.error
    } else {
      detail = cleanDetail(body.error?.message) || cleanDetail(body.message)
      code = cleanDetail(body.error?.code) || cleanDetail(body.code)
    }
  } catch {
    detail = cleanDetail(response.statusText)
  }

  return formatHttpError(response.status, detail, code)
}

export function networkErrorMessage(baseUrl: string, error: unknown): string {
  const reason = error instanceof Error ? error.message : 'Unknown network error'
  return `Could not reach ${baseUrl}. Check the base URL, network, and CORS settings. ${reason}`
}
