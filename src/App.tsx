import { useEffect } from 'react'
import { ChatShell } from '@/components/chat/chat-shell'
import { ThemeSync } from '@/components/theme-sync'
import { useModelsStore } from '@/lib/models-store'
import { useSettingsStore } from '@/lib/settings-store'

function App() {
  const provider = useSettingsStore((state) => state.provider)
  const localBaseUrl = useSettingsStore((state) => state.localBaseUrl)
  const localApiKey = useSettingsStore((state) => state.localApiKey)
  const externalProvider = useSettingsStore((state) => state.externalProvider)
  const externalBaseUrl = useSettingsStore((state) => state.externalBaseUrl)
  const externalApiKey = useSettingsStore((state) => state.externalApiKey)

  useEffect(() => {
    void useModelsStore.getState().refresh()
  }, [
    provider,
    localBaseUrl,
    localApiKey,
    externalProvider,
    externalBaseUrl,
    externalApiKey,
  ])

  return (
    <>
      <ThemeSync />
      <ChatShell />
    </>
  )
}

export default App
