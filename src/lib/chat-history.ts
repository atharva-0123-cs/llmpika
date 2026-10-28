import {
  createLocalStorageAdapter,
  createSimpleTitleAdapter,
  type AsyncStorageLike,
} from '@assistant-ui/core/react'

const storage: AsyncStorageLike = {
  getItem: async (key) => window.localStorage.getItem(key),
  setItem: async (key, value) => window.localStorage.setItem(key, value),
  removeItem: async (key) => window.localStorage.removeItem(key),
}

export const threadListAdapter = createLocalStorageAdapter({
  storage,
  prefix: 'cola:chat:',
  titleGenerator: createSimpleTitleAdapter(),
})
