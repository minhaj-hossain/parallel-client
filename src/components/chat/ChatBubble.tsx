"use client";

import { memo, useRef } from "react";
import { Check, CheckCheck, MoreHorizontal } from "lucide-react";
import type { ChatMessageItem } from "@/hooks/useRandomChat";
import type { MessageMenuAnchor } from "./MessageActionMenu";

const LONG_PRESS_MS = 450;
const MOVE_CANCEL_PX = 10;

function formatTime(epochMs: number): string {
  return new Date(epochMs).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

interface ChatBubbleProps {
  message: ChatMessageItem;
  isFirstInGroup?: boolean;
  isLastInGroup?: boolean;
  isLastOutgoing?: boolean;
  isTimestampOpen: boolean;
  onToggleTimestamp: (id: string) => void;
  onOpenMenu: (message: ChatMessageItem, anchor: MessageMenuAnchor | null) => void;
}

function buildAnchor(el: HTMLElement, x: number, y: number): MessageMenuAnchor {
  const rect = el.getBoundingClientRect();
  return {
    x,
    y,
    rect: {
      top: rect.top,
      bottom: rect.bottom,
      left: rect.left,
      right: rect.right,
      width: rect.width,
      height: rect.height,
    },
  };
}

export const ChatBubble = memo(function ChatBubble({
  message,
  isFirstInGroup = true,
  isLastInGroup = true,
  isLastOutgoing = false,
  isTimestampOpen,
  onToggleTimestamp,
  onOpenMenu,
}: ChatBubbleProps) {
  const bubbleRef = useRef<HTMLDivElement>(null);
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const longPressedRef = useRef(false);

  if (message.sender === "system") {
    return (
      <div className="whispr-msg-in my-3 flex justify-center">
        <span className="rounded-full bg-surface-muted px-3 py-1 text-xs text-muted-foreground">
          {message.text}
        </span>
      </div>
    );
  }

  const isMe = message.sender === "me";
  const showDeliveryStatus = Boolean(
    message.failed || message.pending || message.undelivered
  );
  const showReceiptStatus = Boolean(isMe && isLastOutgoing && !showDeliveryStatus);
  const showMeta =
    showDeliveryStatus || showReceiptStatus || Boolean(message.editedAt) || isTimestampOpen;

  const bubbleRadius = isMe
    ? `rounded-2xl ${!isFirstInGroup ? "rounded-tr-md" : ""} ${
        isLastInGroup ? "rounded-br-sm" : "rounded-br-md"
      }`
    : `rounded-2xl ${!isFirstInGroup ? "rounded-tl-md" : ""} ${
        isLastInGroup ? "rounded-bl-sm" : "rounded-bl-md"
      }`;

  function clearLongPress() {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    touchStartRef.current = null;
  }

  function handleTouchStart(event: React.TouchEvent<HTMLDivElement>) {
    const touch = event.touches[0];
    if (!touch) return;
    longPressedRef.current = false;
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
    const startX = touch.clientX;
    const startY = touch.clientY;
    longPressTimerRef.current = setTimeout(() => {
      longPressedRef.current = true;
      longPressTimerRef.current = null;
      if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
        navigator.vibrate(10);
      }
      const el = bubbleRef.current;
      onOpenMenu(message, el ? buildAnchor(el, startX, startY) : { x: startX, y: startY });
    }, LONG_PRESS_MS);
  }

  function handleTouchEnd(event: React.TouchEvent<HTMLDivElement>) {
    clearLongPress();
    if (longPressedRef.current) {
      // Prevent browser from synthesizing a click that immediately closes the pill
      event.preventDefault();
      longPressedRef.current = false;
    }
  }

  function handleTouchMove(event: React.TouchEvent<HTMLDivElement>) {
    const start = touchStartRef.current;
    const touch = event.touches[0];
    if (!start || !touch) return;
    if (
      Math.abs(touch.clientX - start.x) > MOVE_CANCEL_PX ||
      Math.abs(touch.clientY - start.y) > MOVE_CANCEL_PX
    ) {
      clearLongPress();
    }
  }

  function handleClick() {
    if (longPressedRef.current) {
      longPressedRef.current = false;
      return;
    }
    // Don't toggle timestamp when the user is selecting text on desktop
    const selection = typeof window !== "undefined" ? window.getSelection()?.toString() : "";
    if (selection && selection.length > 0) return;

    onToggleTimestamp(message.id);
  }

  function handleContextMenu(event: React.MouseEvent<HTMLDivElement>) {
    event.preventDefault();
    if (longPressedRef.current) return;
    const el = bubbleRef.current;
    onOpenMenu(
      message,
      el ? buildAnchor(el, event.clientX, event.clientY) : { x: event.clientX, y: event.clientY }
    );
  }

  function handleMoreClick(event: React.MouseEvent<HTMLButtonElement>) {
    event.stopPropagation();
    const el = bubbleRef.current ?? event.currentTarget;
    const rect = el.getBoundingClientRect();
    onOpenMenu(message, buildAnchor(el, rect.left, rect.top));
  }

  return (
    <div
      className={`whispr-msg-in group flex flex-col ${isMe ? "items-end" : "items-start"} ${
        isFirstInGroup ? "mt-2.5" : "mt-0.5"
      }`}
    >
      <div
        className={`flex max-w-full items-center gap-1.5 ${
          isMe ? "flex-row" : "flex-row-reverse"
        }`}
      >
        {/* Subtle desktop hover action button */}
        <button
          type="button"
          onClick={handleMoreClick}
          aria-label="Message actions"
          className="hidden size-6 shrink-0 scale-90 cursor-pointer items-center justify-center rounded-full text-muted-foreground opacity-0 transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-surface-muted hover:text-foreground focus-visible:scale-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent group-hover:scale-100 group-hover:opacity-100 active:scale-90 sm:inline-flex"
        >
          <MoreHorizontal className="size-3.5" aria-hidden="true" />
        </button>

        <div
          ref={bubbleRef}
          data-message-bubble="true"
          role="button"
          tabIndex={0}
          aria-expanded={isTimestampOpen}
          onClick={handleClick}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              onToggleTimestamp(message.id);
            }
          }}
          onContextMenu={handleContextMenu}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onTouchCancel={clearLongPress}
          style={{ WebkitTouchCallout: "none" }}
          className={`max-w-[82vw] cursor-pointer px-3.5 py-2 text-sm leading-relaxed whitespace-pre-wrap break-words transition-[transform,opacity,filter,border-color,background-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.985] select-text sm:max-w-[26rem] ${bubbleRadius} ${
            isMe
              ? "bg-accent text-accent-foreground hover:brightness-105"
              : "border border-border bg-surface text-foreground hover:border-border/80 hover:bg-surface-muted/80"
          } ${message.pending ? "opacity-75" : ""} ${
            message.failed || message.undelivered ? "opacity-55" : ""
          } focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-1 focus-visible:ring-offset-background`}
        >
          {message.text}
        </div>
      </div>

      {/* Tap-to-reveal timestamp (delivery status & edited indicator always visible) */}
      <div
        className={`grid transition-[grid-template-rows,opacity] duration-220 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          showMeta ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
        }`}
      >
        <div className="overflow-hidden">
          <span
            className={`inline-flex items-center gap-1 px-1 pt-0.5 text-[11px] tabular-nums text-muted-foreground transition-transform duration-220 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              showMeta ? "translate-y-0" : "-translate-y-1"
            }`}
          >
            {message.failed ? (
              "Not sent"
            ) : message.undelivered ? (
              "Offline — not delivered"
            ) : message.pending ? (
              "Sending…"
            ) : showReceiptStatus ? (
              <>
                {isTimestampOpen && <span>{formatTime(message.sentAt)} ·</span>}
                {message.seenAt ? (
                  <>
                    <CheckCheck className="size-3.5 text-accent" aria-hidden="true" />
                    <span className="text-accent/90">Seen</span>
                  </>
                ) : (
                  <>
                    <Check className="size-3 text-muted-foreground" aria-hidden="true" />
                    <span>Sent</span>
                  </>
                )}
                {message.editedAt && <span>· edited</span>}
              </>
            ) : message.editedAt ? (
              isTimestampOpen ? (
                `${formatTime(message.sentAt)} · edited`
              ) : (
                "edited"
              )
            ) : (
              formatTime(message.sentAt)
            )}
          </span>
        </div>
      </div>
    </div>
  );
});

export function TypingDots() {
  return (
    <div className="whispr-msg-in mt-2.5 flex items-start" aria-live="polite" aria-label="Stranger is typing">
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
