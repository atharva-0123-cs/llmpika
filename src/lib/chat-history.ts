import { useEffect, useMemo, useRef } from "react";
import { useAui } from "@assistant-ui/react";
import type {
  RemoteThreadListAdapter,
  RuntimeAdapters,
  ThreadHistoryAdapter,
  ThreadMessage,
} from "@assistant-ui/react";

import type {
  RemoteThreadInitializeResponse,
  RemoteThreadListResponse,
  RemoteThreadMetadata,
} from "@assistant-ui/core";

import { createAssistantStream } from "assistant-stream";
import { createSimpleTitleAdapter } from "@assistant-ui/react";
import { v4 as uuidv4 } from "uuid";
import { api, apiJson } from "@/lib/api";
import { isUuid } from "@/lib/thread-route";
import {
  threadHistoryCache,
  type StoredRepository,
} from "@/lib/thread-history-cache";

class ServerHistoryAdapter implements ThreadHistoryAdapter {
  private getAui: () => ReturnType<typeof useAui>;

  constructor(getAui: () => ReturnType<typeof useAui>) {
    this.getAui = getAui;
  }

  async load(): Promise<StoredRepository> {
    const remoteId = this.getAui().threadListItem.getState().remoteId;
    if (!remoteId) return { messages: [] };
    const cached = threadHistoryCache.get(remoteId);
    if (cached) return cached;
    const data = await api<StoredRepository>(
      `/api/threads/${encodeURIComponent(remoteId)}/messages`,
    );
    const repository = {
      headId: data.headId ?? undefined,
      messages: data.messages,
    };
    threadHistoryCache.set(remoteId, repository);
    return repository;
  }

  async append(item: { parentId: string | null; message: ThreadMessage }) {
    const { remoteId } = await this.getAui().threadListItem.initialize();
    await apiJson<void>(
      `/api/threads/${encodeURIComponent(remoteId)}/messages/${encodeURIComponent(item.message.id)}`,
      "PUT",
      { ...item, head: true },
    );
    threadHistoryCache.upsert(remoteId, item, { head: true });
  }

  async update(item: { parentId: string | null; message: ThreadMessage }) {
    const { remoteId } = await this.getAui().threadListItem.initialize();
    await apiJson<void>(
      `/api/threads/${encodeURIComponent(remoteId)}/messages/${encodeURIComponent(item.message.id)}`,
      "PUT",
      { ...item, head: false },
    );
    threadHistoryCache.upsert(remoteId, item, { head: false });
  }

  async delete(items: Array<{ message: ThreadMessage }>) {
    const remoteId = this.getAui().threadListItem.getState().remoteId;
    if (!remoteId) return;
    const ids = items.map((item) => item.message.id);
    await apiJson<void>(
      `/api/threads/${encodeURIComponent(remoteId)}/messages`,
      "DELETE",
      { ids },
    );
    threadHistoryCache.removeMessages(remoteId, ids);
  }
}

function useServerThreadAdapters(): RuntimeAdapters {
  const aui = useAui();
  const auiRef = useRef(aui);
  useEffect(() => {
    auiRef.current = aui;
  });
  return useMemo(
    () => ({ history: new ServerHistoryAdapter(() => auiRef.current) }),
    [],
  );
}

const titleGenerator = createSimpleTitleAdapter();
const pendingThreadIds = new Map<string, string>();

function remoteIdForThread(threadId: string): string {
  if (isUuid(threadId)) return threadId;
  const existing = pendingThreadIds.get(threadId);
  if (existing) return existing;
  const remoteId = uuidv4();
  pendingThreadIds.set(threadId, remoteId);
  return remoteId;
}

export const threadListAdapter: RemoteThreadListAdapter = {
  unstable_useAdapters: useServerThreadAdapters,

  async list(): Promise<RemoteThreadListResponse> {
    const data = await api<{ threads: RemoteThreadMetadata[] }>("/api/threads");
    return { threads: data.threads };
  },

  async initialize(
    threadId: string,
    options?: { custom?: Record<string, unknown> },
  ): Promise<RemoteThreadInitializeResponse> {
    const remoteId = remoteIdForThread(threadId);
    await apiJson<void>(
      `/api/threads/${encodeURIComponent(remoteId)}`,
      "PUT",
      options?.custom ? { custom: options.custom } : {},
    );
    return { remoteId };
  },

  async rename(remoteId: string, newTitle: string): Promise<void> {
    await apiJson<void>(
      `/api/threads/${encodeURIComponent(remoteId)}`,
      "PATCH",
      { title: newTitle },
    );
  },

  async updateCustom(
    remoteId: string,
    custom: Record<string, unknown> | undefined,
  ): Promise<void> {
    await apiJson<void>(
      `/api/threads/${encodeURIComponent(remoteId)}`,
      "PATCH",
      { custom: custom ?? null },
    );
  },

  async archive(remoteId: string): Promise<void> {
    await apiJson<void>(
      `/api/threads/${encodeURIComponent(remoteId)}`,
      "PATCH",
      { status: "archived" },
    );
  },

  async unarchive(remoteId: string): Promise<void> {
    await apiJson<void>(
      `/api/threads/${encodeURIComponent(remoteId)}`,
      "PATCH",
      { status: "regular" },
    );
  },

  async delete(remoteId: string): Promise<void> {
    await api<void>(`/api/threads/${encodeURIComponent(remoteId)}`, {
      method: "DELETE",
    });
    threadHistoryCache.delete(remoteId);
    for (const [threadId, pendingRemoteId] of pendingThreadIds) {
      if (pendingRemoteId === remoteId) pendingThreadIds.delete(threadId);
    }
  },

  async fetch(threadId: string): Promise<RemoteThreadMetadata> {
    return api<RemoteThreadMetadata>(
      `/api/threads/${encodeURIComponent(threadId)}`,
    );
  },

  async generateTitle(remoteId: string, messages: readonly ThreadMessage[]) {
    const title = await titleGenerator.generateTitle(messages);
    await apiJson<void>(
      `/api/threads/${encodeURIComponent(remoteId)}`,
      "PATCH",
      { title },
    );
    return createAssistantStream((controller) => {
      controller.appendText(title);
    });
  },
};
