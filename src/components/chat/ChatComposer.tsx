"use client";

import { useRef, useState } from "react";
import { SendHorizonal, SkipForward, Square } from "lucide-react";

const MAX_LENGTH = 1000;

interface ChatComposerProps {
  disabled: boolean;
  canSkip: boolean;
  canStop: boolean;
  onSend: (text: string) => void;
  onTyping: (isTyping: boolean) => void;
  onSkip: () => void;
  onStop: () => void;
}

export function ChatComposer({
  disabled,
  canSkip,
  canStop,
  onSend,
  onTyping,
  onSkip,
  onStop,
}: ChatComposerProps) {
  const [text, setText] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  function resetHeight() {
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }
  }

  function submit() {
    const trimmed = text.trim();
    if (!trimmed || disabled) return;
    onSend(trimmed);
    setText("");
    resetHeight();
    textareaRef.current?.focus();
  }

  function handleChange(event: React.ChangeEvent<HTMLTextAreaElement>) {
    const next = event.target.value;
    setText(next);
    onTyping(next.trim().length > 0);

    const el = textareaRef.current;
    if (el) {
      el.style.height = "auto";
      el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
    }
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      submit();
    }
  }

  return (
    <div className="w-full px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2 sm:px-6">
      <div className="mx-auto max-w-2xl">
        {text.length >= 900 && (
          <div className="mb-1.5 text-right text-[11px] tabular-nums text-muted-foreground">
            {text.length}/{MAX_LENGTH}
          </div>
        )}

        <div className="flex items-end gap-2 rounded-3xl border border-border bg-header p-1.5 pl-2.5 shadow-[var(--btn-shadow)]">
          {/* Compact Skip / Stop Controls */}
          <div className="flex items-center gap-0.5 pb-1">
            <button
              type="button"
              onClick={onSkip}
              disabled={!canSkip}
              aria-label="Next stranger"
              title="Next stranger"
              className="inline-flex size-8 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-surface-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <SkipForward className="size-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onStop}
              disabled={!canStop}
              aria-label="Stop chat"
              title="Stop chat"
              className="inline-flex size-8 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-surface-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <Square className="size-3.5" aria-hidden="true" />
            </button>
          </div>

          <span className="mb-2.5 h-5 w-px bg-border" aria-hidden="true" />

          <textarea
            ref={textareaRef}
            rows={1}
            value={text}
            maxLength={MAX_LENGTH}
            disabled={disabled}
            onChange={handleChange}
            onKeyDown={handleKeyDown}
            onBlur={() => onTyping(false)}
            placeholder={disabled ? "Waiting for a match…" : "Write a message…"}
            aria-label="Message"
            className="max-h-[120px] min-h-[38px] flex-1 resize-none bg-transparent py-2 text-sm leading-snug text-foreground placeholder:text-muted-foreground focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
          />

          <button
            type="button"
            onClick={submit}
            disabled={disabled || text.trim().length === 0}
            aria-label="Send message"
            className="inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-accent text-accent-foreground transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-header"
          >
            <SendHorizonal className="size-4" strokeWidth={2.2} aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
