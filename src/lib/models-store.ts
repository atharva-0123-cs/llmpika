import { create } from 'zustand'
import type { LlamaModel } from '@/lib/llama/types'
import { fetchModels } from '@/lib/llama/models'
import { getConnectionConfig, useSettingsStore } from '@/lib/settings-store'

type ModelsState = {
  models: LlamaModel[]
  status: 'idle' | 'loading' | 'ready' | 'error'
  error: string | null
  lastUpdated: number | null
  refresh: () => Promise<LlamaModel[]>
}

let requestId = 0
let lastConfigKey: string | null = null

export const useModelsStore = create<ModelsState>()((set) => ({
  models: [],
  status: 'idle',
  error: null,
  lastUpdated: null,
  refresh: async () => {
    const current = ++requestId
    const settings = useSettingsStore.getState()
    const { baseUrl, apiKey } = getConnectionConfig(settings)
    const { model, update } = settings

    if (!baseUrl.trim()) {
      lastConfigKey = null
      set({ models: [], status: 'ready', error: null, lastUpdated: Date.now() })
      if (model) update({ model: '' })
      return []
    }

    const configKey = [
      settings.provider,
      settings.externalProvider,
      baseUrl,
      apiKey,
    ].join('|')
    const configChanged = lastConfigKey !== configKey
    lastConfigKey = configKey

    if (configChanged) {
      set({ models: [], status: 'loading', error: null })
      if (model) update({ model: '' })
    } else {
      set({ status: 'loading', error: null })
    }

    try {
      const models = await fetchModels({ baseUrl, apiKey })
      if (current !== requestId) return models

      const selected = useSettingsStore.getState().model
      const stillExists = models.some((entry) => entry.id === selected)
      if (!stillExists) {
        update({ model: models[0]?.id ?? '' })
      }

      set({
        models,
        status: 'ready',
        error: null,
        lastUpdated: Date.now(),
      })
      return models
    } catch (error) {
      if (current !== requestId) return []
      const message = error instanceof Error ? error.message : 'Unable to load models'
      set({ status: 'error', error: message })
      return []
    }
  },
}))

export function getSelectedModel(): LlamaModel | undefined {
  const modelId = useSettingsStore.getState().model
  return useModelsStore.getState().models.find((entry) => entry.id === modelId)
}
