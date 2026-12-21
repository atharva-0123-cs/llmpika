import type { ThreadMessage } from "@assistant-ui/react";
import { getSelectedModel } from "@/lib/models-store";
import { useSettingsStore } from "@/lib/settings-store";

export type ExportFormat = "markdown" | "json";

function timestamp(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}`;
}

type ExportPart =
  | { type: "text"; text: string }
  | { type: "reasoning"; text: string }
  | { type: "image"; name: string };

function messageParts(message: ThreadMessage): ExportPart[] {
  const parts: ExportPart[] = [];
  const content = [
    ...message.content,
    ...(message.role === "user"
      ? message.attachments.flatMap((attachment) => attachment.content)
      : []),
  ];
  for (const part of content) {
    if (part.type === "text") {
      parts.push({ type: "text", text: part.text });
    } else if (part.type === "reasoning") {
      parts.push({ type: "reasoning", text: part.text });
    } else if (part.type === "image") {
      parts.push({ type: "image", name: part.filename ?? "image" });
    }
  }
  return parts;
}

export function conversationToMarkdown(
  messages: readonly ThreadMessage[],
  options: { model?: string; title?: string } = {},
): string {
  const lines: string[] = [];
  const title = options.title ?? "PIKA chat";
  lines.push(`# ${title}`, "");
  if (options.model) lines.push(`**Model:** ${options.model}  `);
  lines.push(`**Exported:** ${new Date().toLocaleString()}`, "", "---", "");

  if (messages.length === 0) {
    lines.push("_No messages._");
  }

  for (const message of messages) {
    const role =
      message.role === "assistant"
        ? "Assistant"
        : message.role === "system"
          ? "System"
          : "You";
    lines.push(`## ${role}`, "");

    for (const part of messageParts(message)) {
      if (part.type === "text") {
        lines.push(part.text.trim(), "");
      } else if (part.type === "reasoning") {
        lines.push(
          "<details>",
          "<summary>Thinking</summary>",
          "",
          part.text.trim(),
          "",
          "</details>",
          "",
        );
      } else {
        lines.push(`_[image: ${part.name}]_`, "");
      }
    }
  }

  return lines.join("\n").trimEnd() + "\n";
}

export function conversationToJson(
  messages: readonly ThreadMessage[],
  options: { model?: string } = {},
): string {
  return JSON.stringify(
    {
      title: "PIKA chat",
      model: options.model ?? null,
      exportedAt: new Date().toISOString(),
      messages: messages.map((message) => ({
        role: message.role,
        createdAt: message.createdAt.toISOString(),
        parts: messageParts(message),
      })),
    },
    null,
    2,
  );
}

export function exportConversation(
  messages: readonly ThreadMessage[],
  format: ExportFormat,
): void {
  const settings = useSettingsStore.getState();
  const model = getSelectedModel();
  const modelId = model?.id ?? settings.model;
  const content =
    format === "markdown"
      ? conversationToMarkdown(messages, { model: modelId })
      : conversationToJson(messages, { model: modelId });
  const extension = format === "markdown" ? "md" : "json";
  const mime = format === "markdown" ? "text/markdown" : "application/json";
  const blob = new Blob([content], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `pika-chat-${timestamp(new Date())}.${extension}`;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
