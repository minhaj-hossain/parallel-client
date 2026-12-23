"use client";

import type { ChatMessageItem } from "@/hooks/useRandomChat";

function formatTime(epochMs: number): string {
  return new Date(epochMs).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function ChatBubble({ message }: { message: ChatMessageItem }) {
  if (message.sender === "system") {
    return (
      <div className="my-3 flex justify-center">
        <span className="rounded-full bg-surface-muted px-3 py-1 text-xs text-muted-foreground">
          {message.text}
        </span>
      </div>
    );
  }

  const isMe = message.sender === "me";

  return (
    <div className={`flex flex-col ${isMe ? "items-end" : "items-start"}`}>
      <div
        className={`max-w-[82%] rounded-2xl px-3.5 py-2 text-sm leading-relaxed whitespace-pre-wrap break-words sm:max-w-[70%] ${
          isMe
            ? "rounded-br-sm bg-accent text-accent-foreground"
            : "rounded-bl-sm border border-border bg-surface text-foreground"
        } ${message.pending ? "opacity-75" : ""}`}
      >
        {message.text}
      </div>
      <span className="mt-1 px-1 text-[11px] tabular-nums text-muted-foreground">
        {message.pending ? "Sending…" : formatTime(message.sentAt)}
      </span>
    </div>
  );
}

export function TypingDots() {
  return (
    <div className="flex items-start" aria-live="polite" aria-label="Stranger is typing">
      <div className="inline-flex items-center gap-1 rounded-2xl rounded-bl-sm border border-border bg-surface px-3.5 py-3">
        <span className="whispr-typing-dot size-1.5 rounded-full bg-muted-foreground" />
        <span
          className="whispr-typing-dot size-1.5 rounded-full bg-muted-foreground"
          style={{ animationDelay: "0.16s" }}
        />
        <span
          className="whispr-typing-dot size-1.5 rounded-full bg-muted-foreground"
          style={{ animationDelay: "0.32s" }}
        />
      </div>
    </div>
  );
}
