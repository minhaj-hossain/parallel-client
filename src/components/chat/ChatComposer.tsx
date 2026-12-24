"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Pencil, SendHorizonal, SkipForward, Square, X } from "lucide-react";

const MAX_LENGTH = 1000;

export interface EditingMessageDraft {
  id: string;
  text: string;
}

interface ChatComposerProps {
  disabled: boolean;
  canSkip: boolean;
  canStop: boolean;
  editingMessage?: EditingMessageDraft | null;
  onCancelEdit?: () => void;
  onSaveEdit?: (messageId: string, text: string) => void;
  onSend: (text: string) => void;
  onTyping: (isTyping: boolean) => void;
  onSkip: () => void;
  onStop: () => void;
}

export function ChatComposer({
  disabled,
  canSkip,
  canStop,
  editingMessage = null,
  onCancelEdit,
  onSaveEdit,
  onSend,
  onTyping,
  onSkip,
  onStop,
}: ChatComposerProps) {
  const [text, setText] = useState("");
  const [prevEditingId, setPrevEditingId] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const nextEditingId = editingMessage?.id ?? null;
  if (nextEditingId !== prevEditingId) {
    setPrevEditingId(nextEditingId);
    setText(editingMessage ? editingMessage.text : "");
  }

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    if (editingMessage) {
      resizeTextarea(el);
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    } else {
      resetHeight();
    }
  }, [editingMessage]);

  function resetHeight() {
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.style.overflowY = "hidden";
    }
  }

  function resizeTextarea(el: HTMLTextAreaElement) {
    const maxHeight =
      typeof window !== "undefined" && window.innerWidth >= 640 ? 148 : 120;
    el.style.height = "auto";
    if (el.scrollHeight > maxHeight) {
      el.style.height = `${maxHeight}px`;
      el.style.overflowY = "auto";
    } else {
      el.style.height = `${el.scrollHeight}px`;
      el.style.overflowY = "hidden";
    }
  }

  function submit() {
    const trimmed = text.trim();
    if (!trimmed || disabled) return;

    if (editingMessage && onSaveEdit) {
      if (trimmed !== editingMessage.text.trim()) {
        onSaveEdit(editingMessage.id, trimmed);
      }
      onCancelEdit?.();
      setText("");
      resetHeight();
      textareaRef.current?.focus();
      return;
    }

    onSend(trimmed);
    setText("");
    resetHeight();
    textareaRef.current?.focus();
  }

  function handleChange(event: React.ChangeEvent<HTMLTextAreaElement>) {
    const next = event.target.value;
    setText(next);
    if (!editingMessage) {
      onTyping(next.trim().length > 0);
    }

    const el = textareaRef.current;
    if (el) {
      resizeTextarea(el);
    }
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Escape" && editingMessage) {
      event.preventDefault();
      onCancelEdit?.();
      return;
    }
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      submit();
    }
  }

  return (
    <div className="w-full px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2 sm:px-6">
      <div className="mx-auto max-w-2xl">
        {editingMessage && (
          <div className="mb-1.5 flex items-center justify-between gap-2 rounded-2xl border border-accent/30 bg-surface px-3 py-1.5 text-xs">
            <span className="inline-flex min-w-0 items-center gap-2 text-foreground">
              <Pencil className="size-3.5 shrink-0 text-accent" aria-hidden="true" />
              <span className="truncate">
                <strong className="font-semibold text-accent">Editing:</strong>{" "}
                <span className="text-muted-foreground">{editingMessage.text}</span>
              </span>
            </span>
            <button
              type="button"
              onClick={onCancelEdit}
              aria-label="Cancel editing"
              className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-surface-muted hover:text-foreground"
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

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
            className="whispr-textarea max-h-[120px] sm:max-h-[148px] min-h-[38px] flex-1 resize-none overflow-y-hidden bg-transparent py-2 pr-2 text-base leading-snug text-foreground placeholder:text-muted-foreground focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm"
          />

          <button
            type="button"
            onClick={submit}
            disabled={disabled || text.trim().length === 0}
            aria-label={editingMessage ? "Save edit" : "Send message"}
            className="inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-accent text-accent-foreground transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-header"
          >
            {editingMessage ? (
              <Check className="size-4" strokeWidth={2.4} aria-hidden="true" />
            ) : (
              <SendHorizonal className="size-4" strokeWidth={2.2} aria-hidden="true" />
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
