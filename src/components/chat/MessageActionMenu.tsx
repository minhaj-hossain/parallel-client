"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Copy, Pencil } from "lucide-react";
import type { ChatMessageItem } from "@/hooks/useRandomChat";

export interface MessageMenuAnchor {
  x: number;
  y: number;
  rect?: {
    top: number;
    bottom: number;
    left: number;
    right: number;
    width: number;
    height: number;
  };
}

interface MessageActionMenuProps {
  message: ChatMessageItem | null;
  anchor: MessageMenuAnchor | null;
  canEdit?: boolean;
  onEdit?: (message: ChatMessageItem) => void;
  onClose: () => void;
}

const PILL_HEIGHT = 44;
const PILL_GAP = 8;
const VIEWPORT_PADDING = 12;
const EXIT_MS = 160;
const DISMISS_GUARD_MS = 350;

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
  const openedAtRef = useRef<number>(0);

  useEffect(() => {
    if (message) {
      openedAtRef.current = performance.now();
    }
  }, [message]);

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

  const handleBackdropDismiss = useCallback(
    (event?: React.MouseEvent | React.PointerEvent) => {
      // Ignore synthetic click / Android contextmenu fired by the opening long-press
      if (performance.now() - openedAtRef.current < DISMISS_GUARD_MS) {
        event?.preventDefault();
        return;
      }
      requestClose();
    },
    [requestClose]
  );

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

  const showEdit = Boolean(canEdit && onEdit);
  const estimatedWidth = showEdit ? 172 : 96;
  const isMe = message.sender === "me";

  let pillStyle: React.CSSProperties = {
    left: "50%",
    bottom: 96,
    transform: "translateX(-50%)",
  };

  if (typeof window !== "undefined" && anchor) {
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    let rawLeft: number;
    let top: number;

    if (anchor.rect) {
      rawLeft = isMe
        ? anchor.rect.right - estimatedWidth
        : anchor.rect.left;
      const aboveTop = anchor.rect.top - PILL_HEIGHT - PILL_GAP;
      const belowTop = anchor.rect.bottom + PILL_GAP;
      top =
        aboveTop >= VIEWPORT_PADDING + 52
          ? aboveTop
          : Math.min(belowTop, vh - PILL_HEIGHT - VIEWPORT_PADDING);
    } else {
      rawLeft = anchor.x - estimatedWidth / 2;
      const aboveTop = anchor.y - PILL_HEIGHT - PILL_GAP;
      top =
        aboveTop >= VIEWPORT_PADDING + 52
          ? aboveTop
          : Math.min(anchor.y + PILL_GAP, vh - PILL_HEIGHT - VIEWPORT_PADDING);
    }

    const left = Math.min(
      Math.max(VIEWPORT_PADDING, rawLeft),
      Math.max(VIEWPORT_PADDING, vw - estimatedWidth - VIEWPORT_PADDING)
    );

    pillStyle = {
      left,
      top: Math.max(VIEWPORT_PADDING, top),
    };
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
    }, 360);
  }

  function handleEditClick() {
    if (!message || !onEdit) return;
    const target = message;
    requestClose();
    onEdit(target);
  }

  return (
    <div
      className="fixed inset-0 z-50"
      role="presentation"
      onClick={handleBackdropDismiss}
      onContextMenu={(e) => {
        e.preventDefault();
        handleBackdropDismiss(e);
      }}
    >
      {/* Subtle dimmed backdrop */}
      <div
        className={`absolute inset-0 bg-black/25 backdrop-blur-[2px] ${
          closing ? "whispr-backdrop-out" : "whispr-backdrop-in"
        }`}
        aria-hidden="true"
      />

      {/* Floating Action Pill */}
      <div
        role="menu"
        aria-label="Message actions"
        style={pillStyle}
        onClick={(e) => e.stopPropagation()}
        onContextMenu={(e) => e.preventDefault()}
        className={`fixed inline-flex h-11 items-center gap-0.5 rounded-full border border-border bg-surface/95 px-1.5 shadow-2xl backdrop-blur-md ${
          isMe ? "origin-bottom-right" : "origin-bottom-left"
        } ${closing ? "whispr-pop-out" : "whispr-pop-in"}`}
      >
        {showEdit && (
          <>
            <button
              type="button"
              role="menuitem"
              onClick={handleEditClick}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-3 text-xs font-medium text-foreground transition-colors duration-150 hover:bg-surface-muted active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <Pencil className="size-3.5 text-muted-foreground" aria-hidden="true" />
              <span>Edit</span>
            </button>
            <span className="h-4 w-px bg-border" aria-hidden="true" />
          </>
        )}

        <button
          type="button"
          role="menuitem"
          onClick={() => void handleCopy()}
          className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-3 text-xs font-medium text-foreground transition-colors duration-150 hover:bg-surface-muted active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          {copied ? (
            <>
              <Check className="size-3.5 text-accent" aria-hidden="true" />
              <span className="text-accent">Copied</span>
            </>
          ) : (
            <>
              <Copy className="size-3.5 text-muted-foreground" aria-hidden="true" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}
