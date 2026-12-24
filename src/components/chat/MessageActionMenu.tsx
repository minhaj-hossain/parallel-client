"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Copy, Pencil } from "lucide-react";
import type { ChatMessageItem } from "@/hooks/useRandomChat";

export interface MessageMenuAnchor {
  x: number;
  y: number;
}

interface MessageActionMenuProps {
  message: ChatMessageItem | null;
  anchor: MessageMenuAnchor | null;
  canEdit?: boolean;
  onEdit?: (message: ChatMessageItem) => void;
  onClose: () => void;
}

const POPOVER_WIDTH = 188;
const POPOVER_HEIGHT = 104;
const EXIT_MS = 180;

export function MessageActionMenu({
  message,
  anchor,
  canEdit = false,
  onEdit,
  onClose,
}: MessageActionMenuProps) {
  const [copied, setCopied] = useState(false);
  const [closing, setClosing] = useState(false);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const requestClose = useCallback(() => {
    if (closeTimerRef.current) return;
    setClosing(true);
    closeTimerRef.current = setTimeout(() => {
      closeTimerRef.current = null;
      setClosing(false);
      setCopied(false);
      onClose();
    }, EXIT_MS);
  }, [onClose]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) {
        clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!message) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        requestClose();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [message, requestClose]);

  if (!message) return null;

  const isDesktopAnchored = anchor !== null;
  let popoverStyle: React.CSSProperties | undefined;

  if (isDesktopAnchored && typeof window !== "undefined") {
    const padding = 12;
    const left = Math.min(
      Math.max(padding, anchor.x),
      window.innerWidth - POPOVER_WIDTH - padding
    );
    const top = Math.min(
      Math.max(padding, anchor.y),
      window.innerHeight - POPOVER_HEIGHT - padding
    );
    popoverStyle = { left, top, width: POPOVER_WIDTH };
  }

  async function handleCopy() {
    if (!message) return;
    try {
      await navigator.clipboard.writeText(message.text);
    } catch {
      const textarea = document.createElement("textarea");
      textarea.value = message.text;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.focus();
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
    }
    setCopied(true);
    setTimeout(() => {
      requestClose();
    }, 420);
  }

  function handleEditClick() {
    if (!message || !onEdit) return;
    const target = message;
    requestClose();
    onEdit(target);
  }

  const showEdit = Boolean(canEdit && onEdit);
  const formattedTime = new Date(message.sentAt).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });

  return (
    <div
      className="fixed inset-0 z-50"
      role="presentation"
      onClick={requestClose}
      onContextMenu={(e) => {
        e.preventDefault();
        requestClose();
      }}
    >
      {/* Dimmed backdrop */}
      <div
        className={`absolute inset-0 ${
          isDesktopAnchored ? "bg-black/15" : "bg-black/50 backdrop-blur-[3px]"
        } ${closing ? "whispr-backdrop-out" : "whispr-backdrop-in"}`}
        aria-hidden="true"
      />

      {isDesktopAnchored ? (
        <div
          role="menu"
          aria-label="Message actions"
          style={popoverStyle}
          onClick={(e) => e.stopPropagation()}
          className={`fixed overflow-hidden rounded-xl border border-border bg-surface p-1 shadow-2xl ${
            closing ? "whispr-pop-out" : "whispr-pop-in"
          }`}
        >
          {showEdit && (
            <button
              type="button"
              role="menuitem"
              onClick={handleEditClick}
              className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-foreground transition-colors duration-150 hover:bg-surface-muted active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <Pencil className="size-3.5 text-muted-foreground" aria-hidden="true" />
              <span>Edit message</span>
            </button>
          )}
          <button
            type="button"
            role="menuitem"
            onClick={() => void handleCopy()}
            className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-foreground transition-colors duration-150 hover:bg-surface-muted active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            {copied ? (
              <>
                <Check className="size-3.5 text-accent" aria-hidden="true" />
                <span className="text-accent">Copied</span>
              </>
            ) : (
              <>
                <Copy className="size-3.5 text-muted-foreground" aria-hidden="true" />
                <span>Copy text</span>
              </>
            )}
          </button>
        </div>
      ) : (
        <div
          role="menu"
          aria-label="Message actions"
          onClick={(e) => e.stopPropagation()}
          className={`fixed inset-x-0 bottom-0 rounded-t-2xl border-t border-border bg-surface px-4 pt-3 pb-[calc(env(safe-area-inset-bottom)+1rem)] shadow-2xl ${
            closing ? "whispr-sheet-out" : "whispr-sheet-in"
          }`}
        >
          <div className="mx-auto mb-3 h-1 w-9 rounded-full bg-border" aria-hidden="true" />

          <div className="mb-3 rounded-xl bg-surface-muted px-3 py-2">
            <p className="line-clamp-2 text-xs text-foreground">{message.text}</p>
            <p className="mt-1 text-[10px] tabular-nums text-muted-foreground">
              {message.sender === "me" ? "You" : "Stranger"} · {formattedTime}
            </p>
          </div>

          {showEdit && (
            <button
              type="button"
              role="menuitem"
              onClick={handleEditClick}
              className="flex h-11 w-full cursor-pointer items-center gap-3 rounded-xl px-3 text-left text-sm font-medium text-foreground transition-all duration-150 hover:bg-surface-muted active:scale-[0.98] active:bg-surface-muted"
            >
              <Pencil className="size-4 text-muted-foreground" aria-hidden="true" />
              <span>Edit message</span>
            </button>
          )}
          <button
            type="button"
            role="menuitem"
            onClick={() => void handleCopy()}
            className="flex h-11 w-full cursor-pointer items-center gap-3 rounded-xl px-3 text-left text-sm font-medium text-foreground transition-all duration-150 hover:bg-surface-muted active:scale-[0.98] active:bg-surface-muted"
          >
            {copied ? (
              <>
                <Check className="size-4 text-accent" aria-hidden="true" />
                <span className="text-accent">Copied to clipboard</span>
              </>
            ) : (
              <>
                <Copy className="size-4 text-muted-foreground" aria-hidden="true" />
                <span>Copy text</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={requestClose}
            className="mt-2 flex h-10 w-full cursor-pointer items-center justify-center rounded-xl border border-border text-xs font-medium text-muted-foreground transition-all duration-150 hover:bg-surface-muted hover:text-foreground active:scale-[0.98]"
          >
            Cancel
          </button>
        </div>
      )}
    </div>
  );
}
