export type ExternalProviderId =
  | 'openai'
  | 'gemini'
  | 'openrouter'
  | 'groq'
  | 'mistral'
  | 'together'
  | 'custom'

export type ExternalProvider = {
  id: ExternalProviderId
  label: string
  baseUrl: string
  keyPlaceholder: string
  recommendedModel: string
  docsUrl?: string
}

export const EXTERNAL_PROVIDERS: ExternalProvider[] = [
  {
    id: 'openai',
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    keyPlaceholder: 'sk-…',
    recommendedModel: 'gpt-4o-mini',
    docsUrl: 'https://platform.openai.com/api-keys',
  },
  {
    id: 'gemini',
    label: 'Google Gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    keyPlaceholder: 'AIza…',
    recommendedModel: 'gemini-2.5-flash',
    docsUrl: 'https://aistudio.google.com/app/apikey',
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    keyPlaceholder: 'sk-or-…',
    recommendedModel: 'openai/gpt-4o-mini',
    docsUrl: 'https://openrouter.ai/keys',
  },
  {
    id: 'groq',
    label: 'Groq',
    baseUrl: 'https://api.groq.com/openai/v1',
    keyPlaceholder: 'gsk_…',
    recommendedModel: 'llama-3.3-70b-versatile',
    docsUrl: 'https://console.groq.com/keys',
  },
  {
    id: 'mistral',
    label: 'Mistral',
    baseUrl: 'https://api.mistral.ai/v1',
    keyPlaceholder: '…',
    recommendedModel: 'mistral-small-latest',
    docsUrl: 'https://console.mistral.ai/api-keys',
  },
  {
    id: 'together',
    label: 'Together AI',
    baseUrl: 'https://api.together.xyz/v1',
    keyPlaceholder: '…',
    recommendedModel: 'meta-llama/Llama-3.3-70B-Instruct-Turbo',
    docsUrl: 'https://api.together.ai/settings/api-keys',
  },
  {
    id: 'custom',
    label: 'Custom (OpenAI-compatible)',
    baseUrl: '',
    keyPlaceholder: 'Optional',
    recommendedModel: '',
  },
]

export const DEFAULT_EXTERNAL_PROVIDER: ExternalProviderId = 'openai'

export function getExternalProvider(id: ExternalProviderId): ExternalProvider {
  return (
    EXTERNAL_PROVIDERS.find((provider) => provider.id === id) ??
    EXTERNAL_PROVIDERS[0]
  )
}

export function resolveExternalBaseUrl(
  id: ExternalProviderId,
  customBaseUrl: string,
): string {
  if (id === 'custom') return customBaseUrl
  return getExternalProvider(id).baseUrl
}
