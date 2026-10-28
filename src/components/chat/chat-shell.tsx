import { useState } from 'react'
import { Toaster, toast } from 'sonner'
import {
  AssistantRuntimeProvider,
  useAuiEvent,
  useLocalRuntime,
  useRemoteThreadListRuntime,
} from '@assistant-ui/react'
import { Thread } from '@/components/assistant-ui/elements/thread.aui'
import { ChatHeader } from '@/components/chat/chat-header'
import { ChatSidebar } from '@/components/chat/chat-sidebar'
import { ChatWelcome } from '@/components/chat/chat-welcome'
import { ComposerControls } from '@/components/chat/composer-controls'
import { PetLayer } from '@/components/pets/pet-layer'
import { LlamaAttachmentAdapter } from '@/lib/attachments'
import { threadListAdapter } from '@/lib/chat-history'
import { llamaChatAdapter } from '@/lib/llama/chat-model-adapter'
import { useSettingsStore } from '@/lib/settings-store'
import { cn } from '@/lib/utils'

const attachmentAdapter = new LlamaAttachmentAdapter()

function useChatRuntime() {
  return useLocalRuntime(llamaChatAdapter, {
    adapters: { attachments: attachmentAdapter },
    unstable_enableMessageQueue: true,
  })
}

function AttachmentErrorToaster() {
  useAuiEvent('composer.attachmentAddError', ({ message }) => {
    toast.error('Attachment failed', { description: message })
  })
  return null
}

export function ChatShell() {
  const theme = useSettingsStore((state) => state.theme)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const runtime = useRemoteThreadListRuntime({
    runtimeHook: useChatRuntime,
    adapter: threadListAdapter,
  })
  const closeSidebar = () => setSidebarOpen(false)

  return (
    <AssistantRuntimeProvider runtime={runtime}>
      <div className="bg-background flex h-dvh overflow-hidden">
        {sidebarOpen && (
          <button
            type="button"
            aria-label="Close chat history"
            onClick={closeSidebar}
            className="fixed inset-0 z-30 bg-black/40 md:hidden"
          />
        )}
        <aside
          className={cn(
            'bg-sidebar fixed inset-y-0 left-0 z-40 w-64 border-r transition-transform duration-200 md:static md:z-auto md:translate-x-0 md:transition-none',
            sidebarOpen ? 'translate-x-0' : '-translate-x-full',
          )}
        >
          <ChatSidebar onNavigate={closeSidebar} onClose={closeSidebar} />
        </aside>
        <div className="flex min-w-0 flex-1 flex-col">
          <ChatHeader onOpenSidebar={() => setSidebarOpen(true)} />
          <main className="flex min-h-0 flex-1 flex-col">
            <Thread
              components={{
                Welcome: ChatWelcome,
                ComposerExtra: ComposerControls,
              }}
            />
          </main>
        </div>
      </div>
      <PetLayer />
      <AttachmentErrorToaster />
      <Toaster
        theme={theme}
        position="bottom-right"
        toastOptions={{ className: 'font-sans' }}
      />
    </AssistantRuntimeProvider>
  )
}
