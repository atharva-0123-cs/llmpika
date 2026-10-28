import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { createSecureSettingsStorage } from '@/lib/secure-settings-storage'
import { DEFAULT_BASE_URL } from '@/lib/llama/models'
import {
  DEFAULT_EXTERNAL_PROVIDER,
  resolveExternalBaseUrl,
  type ExternalProviderId,
} from '@/lib/llama/providers'

export type Theme = 'light' | 'dark' | 'system'
export type Provider = 'local' | 'external'

export type Settings = {
  provider: Provider
  localBaseUrl: string
  localApiKey: string
  externalProvider: ExternalProviderId
  externalBaseUrl: string
  externalApiKey: string
  model: string
  systemPrompt: string
  temperature: number
  maxTokens: number
  thinking: boolean
  webSearch: boolean
  ragEnabled: boolean
  ragTopK: number
  memoryEnabled: boolean
  theme: Theme
  showTiming: boolean
}

type SettingsState = Settings & {
  update: (settings: Partial<Settings>) => void
  reset: () => void
}

export const defaultSettings: Settings = {
  provider: 'local',
  localBaseUrl: DEFAULT_BASE_URL,
  localApiKey: '',
  externalProvider: DEFAULT_EXTERNAL_PROVIDER,
  externalBaseUrl: '',
  externalApiKey: '',
  model: '',
  systemPrompt: '',
  temperature: 0.7,
  maxTokens: 2048,
  thinking: true,
  webSearch: false,
  ragEnabled: false,
  ragTopK: 5,
  memoryEnabled: true,
  theme: 'dark',
  showTiming: true,
}

export function getConnectionConfig(
  settings: Pick<
    Settings,
    | 'provider'
    | 'localBaseUrl'
    | 'localApiKey'
    | 'externalProvider'
    | 'externalBaseUrl'
    | 'externalApiKey'
  >,
): { baseUrl: string; apiKey: string } {
  return settings.provider === 'local'
    ? { baseUrl: settings.localBaseUrl, apiKey: settings.localApiKey }
    : {
        baseUrl: resolveExternalBaseUrl(
          settings.externalProvider,
          settings.externalBaseUrl,
        ),
        apiKey: settings.externalApiKey,
      }
}

type PersistedSettings = Partial<Settings> & {
  baseUrl?: string
  apiKey?: string
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      ...defaultSettings,
      update: (settings) => set(settings),
      reset: () => set(defaultSettings),
    }),
    {
      name: 'llama-chat-settings',
      storage: createSecureSettingsStorage<Settings>(),
      version: 5,
      migrate: (persisted, version) => {
        const state = (persisted ?? {}) as PersistedSettings
        if (version < 2) {
          const { baseUrl, apiKey, ...rest } = state
          return {
            ...defaultSettings,
            ...rest,
            provider: 'local' as const,
            localBaseUrl: baseUrl ?? defaultSettings.localBaseUrl,
            localApiKey: apiKey ?? '',
          }
        }
        return {
          ...defaultSettings,
          ...state,
          externalProvider:
            state.externalProvider ??
            (state.externalBaseUrl ? 'custom' : DEFAULT_EXTERNAL_PROVIDER),
        }
      },
    },
  ),
)
