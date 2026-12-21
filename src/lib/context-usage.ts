import type { ThreadMessage } from "@assistant-ui/react";
import type { LlamaStats } from "@/lib/llama/types";

function partTokens(part: ThreadMessage["content"][number]): number {
  switch (part.type) {
    case "text":
    case "reasoning":
      return Math.ceil(part.text.length / 4);
    case "image":
    case "file":
      return 1_000;
    case "source":
      return Math.ceil((part.title?.length ?? part.url?.length ?? 0) / 4);
    default:
      return 0;
  }
}

export function estimateMessageTokens(message: ThreadMessage): number {
  return (
    4 + message.content.reduce((total, part) => total + partTokens(part), 0)
  );
}

export function responseContextTokens(message: ThreadMessage): number | null {
  if (message.role !== "assistant") return null;
  const stats = message.metadata.custom.stats as LlamaStats | undefined;
  const usage = stats?.usage;
  if (usage?.total_tokens !== undefined) return usage.total_tokens;

  const prompt = usage?.prompt_tokens ?? stats?.timings?.prompt_n;
  if (prompt === undefined) return null;
  const completion =
    usage?.completion_tokens ?? stats?.timings?.predicted_n ?? 0;
  return prompt + completion;
}

export function usedContextTokens(
  messages: readonly ThreadMessage[],
  systemPrompt = "",
): number {
  const systemTokens = systemPrompt.trim()
    ? Math.ceil(systemPrompt.trim().length / 4)
    : 0;

  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (!message) continue;
    const responseTokens = responseContextTokens(message);
    if (responseTokens === null) continue;

    return (
      responseTokens +
      messages
        .slice(index + 1)
        .reduce((total, entry) => total + estimateMessageTokens(entry), 0)
    );
  }

  return (
    systemTokens +
    messages.reduce(
      (total, message) => total + estimateMessageTokens(message),
      0,
    )
  );
}

export function formatTokenCount(tokens: number): string {
  if (tokens >= 1_000_000) {
    return `${(tokens / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  }
  if (tokens >= 10_000) return `${Math.round(tokens / 1_000)}K`;
  if (tokens >= 1_000)
    return `${(tokens / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
  return `${Math.round(tokens)}`;
}
