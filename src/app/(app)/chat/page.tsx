"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowDown, MessageCircle } from "lucide-react";
import { AGE_VERIFIED_STORAGE_KEY } from "@/components/chat/AgeGateDialog";
import { ChatBubble, TypingDots } from "@/components/chat/ChatBubble";
import { ChatComposer, type EditingMessageDraft } from "@/components/chat/ChatComposer";
import { ChatHeader } from "@/components/chat/ChatHeader";
import {
  MessageActionMenu,
  type MessageMenuAnchor,
} from "@/components/chat/MessageActionMenu";
import { MutualFriendCard } from "@/components/chat/MutualFriendCard";
import { ReportDialog } from "@/components/chat/ReportDialog";
import {
  MESSAGE_EDIT_WINDOW_MS,
  useRandomChat,
  type ChatMessageItem,
} from "@/hooks/useRandomChat";
import { useVisualViewport } from "@/hooks/useVisualViewport";

const GROUP_WINDOW_MS = 60_000;
const NEAR_BOTTOM_PX = 120;

function subscribeStorage(callback: () => void) {
  window.addEventListener("storage", callback);
  return () => window.removeEventListener("storage", callback);
}

function getAgeSnapshot(): boolean {
  try {
    return localStorage.getItem(AGE_VERIFIED_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

export default function ChatPage() {
  const storedVerified = useSyncExternalStore(
    subscribeStorage,
    getAgeSnapshot,
    () => null
  );
  const [inlineVerified, setInlineVerified] = useState(false);
  const [expandedTimestampId, setExpandedTimestampId] = useState<string | null>(null);
  const [menuState, setMenuState] = useState<{
    message: ChatMessageItem;
    anchor: MessageMenuAnchor | null;
    openedAt: number;
  } | null>(null);
  const [showScrollButton, setShowScrollButton] = useState(false);
  const [seenCount, setSeenCount] = useState(0);
  const [reportOpen, setReportOpen] = useState(false);
  const [editingMessage, setEditingMessage] = useState<EditingMessageDraft | null>(null);

  const ageChecked = storedVerified !== null;
  const ageVerified = Boolean(storedVerified) || inlineVerified;

  const chat = useRandomChat(ageChecked && ageVerified);
  const viewport = useVisualViewport();
  const scrollContainerRef = useRef<HTMLElement>(null);
  const scrollEndRef = useRef<HTMLDivElement>(null);
  const isNearBottomRef = useRef(true);
  const scrollRafRef = useRef<number | null>(null);
  const scrollbarHideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flashScrollbar = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    el.setAttribute("data-scrolling", "true");
    if (scrollbarHideTimerRef.current) {
      clearTimeout(scrollbarHideTimerRef.current);
    }
    scrollbarHideTimerRef.current = setTimeout(() => {
      el.removeAttribute("data-scrolling");
      scrollbarHideTimerRef.current = null;
    }, 850);
  }, []);

  const cancelAutoScroll = useCallback(() => {
    if (scrollRafRef.current !== null) {
      cancelAnimationFrame(scrollRafRef.current);
      scrollRafRef.current = null;
    }
  }, []);

  const smoothScrollToBottom = useCallback(
    (forceSmooth = false) => {
      const el = scrollContainerRef.current;
      if (!el) return;

      cancelAutoScroll();

      const prefersReduced =
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      const targetTop = el.scrollHeight - el.clientHeight;
      const distance = targetTop - el.scrollTop;

      if (distance <= 1) return;

      // Instant scroll for small live updates avoids multi-frame rAF jitter with incoming bubbles;
      // use native compositor smooth scrolling only when explicitly requested or jumping far.
      if (prefersReduced || (!forceSmooth && distance < 140)) {
        el.scrollTop = targetTop;
        return;
      }

      scrollRafRef.current = requestAnimationFrame(() => {
        scrollRafRef.current = null;
        el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
      });
    },
    [cancelAutoScroll]
  );

  useEffect(() => {
    return () => {
      cancelAutoScroll();
      if (scrollbarHideTimerRef.current) {
        clearTimeout(scrollbarHideTimerRef.current);
      }
    };
  }, [cancelAutoScroll]);

  const latestIncomingId = (() => {
    for (let i = chat.messages.length - 1; i >= 0; i--) {
      const m = chat.messages[i];
      if (m && m.sender === "stranger" && !m.pending) return m.id;
    }
    return null;
  })();

  const lastOutgoingId = (() => {
    for (let i = chat.messages.length - 1; i >= 0; i--) {
      const m = chat.messages[i];
      if (m && m.sender === "me") return m.id;
    }
    return null;
  })();

  const flushSeen = useCallback(() => {
    if (!latestIncomingId || chat.phase !== "chatting") return;
    if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
    if (!isNearBottomRef.current) return;
    chat.markSeenUpTo(latestIncomingId);
  }, [latestIncomingId, chat]);

  useEffect(() => {
    flushSeen();
  }, [flushSeen]);

  useEffect(() => {
    if (chat.phase !== "chatting") return;
    const onVisible = () => flushSeen();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [chat.phase, flushSeen]);

  const handleScroll = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    flashScrollbar();
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const nearBottom = distanceFromBottom < NEAR_BOTTOM_PX;
    isNearBottomRef.current = nearBottom;
    setShowScrollButton(!nearBottom);
    if (nearBottom) {
      setSeenCount(chat.messages.length);
      flushSeen();
    }
  }, [chat.messages.length, flashScrollbar, flushSeen]);

  const scrollToBottom = useCallback(() => {
    isNearBottomRef.current = true;
    setShowScrollButton(false);
    setSeenCount(chat.messages.length);
    smoothScrollToBottom(true);
    flushSeen();
  }, [chat.messages.length, smoothScrollToBottom, flushSeen]);

  useEffect(() => {
    if (isNearBottomRef.current) {
      smoothScrollToBottom(false);
    }
  }, [chat.messages.length, chat.partnerTyping, smoothScrollToBottom]);

  useEffect(() => {
    isNearBottomRef.current = true;
    smoothScrollToBottom(false);
  }, [chat.phase, smoothScrollToBottom]);

  const handleToggleTimestamp = useCallback(
    (id: string) => {
      setExpandedTimestampId((prev) => {
        const isOpening = prev !== id;
        if (isOpening && isNearBottomRef.current) {
          requestAnimationFrame(() => smoothScrollToBottom(false));
        }
        return isOpening ? id : null;
      });
    },
    [smoothScrollToBottom]
  );

  // Smoothly auto-hide expanded message timestamp when clicking/tapping anywhere else (Messenger-style)
  useEffect(() => {
    if (!expandedTimestampId) return;

    function handleOutsidePointerDown(event: PointerEvent) {
      const target = event.target as HTMLElement | null;
      if (target?.closest?.('[data-message-bubble="true"]')) return;
      setExpandedTimestampId(null);
    }

    document.addEventListener("pointerdown", handleOutsidePointerDown);
    return () => {
      document.removeEventListener("pointerdown", handleOutsidePointerDown);
    };
  }, [expandedTimestampId]);

  const handleOpenMenu = useCallback(
    (message: ChatMessageItem, anchor: MessageMenuAnchor | null) => {
      setMenuState({ message, anchor, openedAt: Date.now() });
    },
    []
  );

  const handleCloseMenu = useCallback(() => {
    setMenuState(null);
  }, []);

  function handleConfirmAgeInline() {
    try {
      localStorage.setItem(AGE_VERIFIED_STORAGE_KEY, "true");
    } catch {
      // Allow proceeding even if storage is blocked
    }
    setInlineVerified(true);
  }

  const isOffline =
    chat.status === "disconnected" || chat.status === "reconnecting" || chat.status === "banned";

  const unreadCount = showScrollButton
    ? chat.messages
        .slice(Math.min(seenCount, chat.messages.length))
        .filter((m) => m.sender === "stranger").length
    : 0;

  const handleStartEdit = useCallback((message: ChatMessageItem) => {
    setEditingMessage({ id: message.id, text: message.text });
  }, []);

  const handleCancelEdit = useCallback(() => {
    setEditingMessage(null);
  }, []);

  const isMenuMessageEditable = Boolean(
    menuState?.message &&
      chat.phase === "chatting" &&
      !isOffline &&
      menuState.message.sender === "me" &&
      !menuState.message.pending &&
      !menuState.message.failed &&
      !menuState.message.undelivered &&
      menuState.openedAt - menuState.message.sentAt <= MESSAGE_EDIT_WINDOW_MS
  );

  const activeEditingMessage =
    chat.phase === "chatting" && !isOffline ? editingMessage : null;

  return (
    <div
      className="fixed inset-x-0 flex flex-col overflow-hidden bg-background text-foreground"
      style={{
        top: viewport.offsetTop,
        height: viewport.height !== null ? `${viewport.height}px` : "100dvh",
      }}
    >
      {/* Contextual Floating Chat Header */}
      <ChatHeader
        status={chat.status}
        phase={chat.phase}
        partnerAlias={chat.partnerAlias}
        partnerTyping={chat.partnerTyping}
        partnerReconnecting={chat.partnerReconnecting}
        onlineCount={chat.onlineCount}
        clearedNotice={chat.clearedNotice}
        friendState={chat.friendState}
        onRequestFriend={chat.requestFriend}
        onConfirmBlock={chat.blockStranger}
        onOpenReport={() => setReportOpen(true)}
        onClearHistory={() => {
          setExpandedTimestampId(null);
          setMenuState(null);
          setEditingMessage(null);
          void chat.clearHistory();
        }}
      />

      {/* Inline Friend Message Notification Banner */}
      {chat.incomingFriendNotice && (
        <div className="mx-auto mt-2 w-full max-w-2xl px-4">
          <div className="flex items-center justify-between gap-3 rounded-xl border border-accent/30 bg-surface px-3.5 py-2 text-xs text-foreground">
            <span className="inline-flex min-w-0 items-center gap-2">
              <MessageCircle className="size-3.5 shrink-0 text-accent" aria-hidden="true" />
              <span className="truncate">
                {chat.incomingFriendNotice.senderCount > 1 ? (
                  <>
                    <strong>
                      {chat.incomingFriendNotice.senderCount} friends
                    </strong>{" "}
                    ({chat.incomingFriendNotice.unreadCount} new):{" "}
                    {chat.incomingFriendNotice.alias} —{" "}
                    {chat.incomingFriendNotice.preview}
                  </>
                ) : (
                  <>
                    <strong>{chat.incomingFriendNotice.alias}</strong>
                    {chat.incomingFriendNotice.unreadCount > 1
                      ? ` (${chat.incomingFriendNotice.unreadCount})`
                      : ""}
                    : {chat.incomingFriendNotice.preview}
                  </>
                )}
              </span>
            </span>
            <span className="flex shrink-0 items-center gap-2.5">
              <Link
                href="/friends"
                onClick={chat.clearFriendNotice}
                className="font-semibold text-accent hover:opacity-80"
              >
                Open
              </Link>
              <button
                type="button"
                onClick={chat.clearFriendNotice}
                className="cursor-pointer font-medium text-muted-foreground hover:text-foreground"
              >
                Dismiss
              </button>
            </span>
          </div>
        </div>
      )}

      {/* Inline Warning / Ban Banner */}
      {chat.lastWarning && (
        <div className="mx-auto mt-2 w-full max-w-2xl px-4">
          <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface px-3.5 py-2 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-2">
              <AlertTriangle className="size-3.5 shrink-0 text-accent" aria-hidden="true" />
              {chat.lastWarning.message}
            </span>
            <button
              type="button"
              onClick={chat.clearWarning}
              className="cursor-pointer font-medium text-foreground hover:opacity-80"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Main Chat Area */}
      <div className="relative flex min-h-0 flex-1 flex-col">
        <main
          ref={scrollContainerRef}
          onScroll={handleScroll}
          onWheel={cancelAutoScroll}
          onTouchStart={cancelAutoScroll}
          className="whispr-scroll mx-auto flex w-full max-w-2xl flex-1 flex-col overflow-y-auto px-4 py-4 sm:px-6"
        >
          {!ageChecked ? null : !ageVerified ? (
            <div className="m-auto w-full max-w-sm rounded-xl border border-border bg-surface p-6 text-left shadow-2xl">
              <h1 className="text-base font-semibold">Are you 18+?</h1>
              <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                Whispr is for adults only. Be respectful, and don&apos;t share phone
                numbers or links.
              </p>
              <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Link
                  href="/"
                  className="inline-flex h-10 items-center justify-center rounded-md border border-border bg-transparent px-4 text-xs font-medium text-foreground transition-colors hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
                >
                  Leave
                </Link>
                <button
                  type="button"
                  onClick={handleConfirmAgeInline}
                  className="inline-flex h-10 cursor-pointer items-center justify-center rounded-md bg-accent px-5 text-xs font-semibold text-accent-foreground transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
                >
                  Yes, I&apos;m 18+
                </button>
              </div>
            </div>
          ) : chat.status === "banned" && chat.bannedInfo ? (
            <div className="m-auto max-w-sm rounded-2xl border border-border bg-surface p-6 text-center">
              <h1 className="text-base font-semibold">Access Restricted</h1>
              <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                {chat.bannedInfo.reason}
              </p>
              {chat.bannedInfo.expiresAt && (
                <p className="mt-2 text-[11px] text-muted-foreground">
                  Expires: {new Date(chat.bannedInfo.expiresAt).toLocaleString()}
                </p>
              )}
              <button
                type="button"
                onClick={chat.retryConnection}
                className="mt-5 inline-flex h-9 cursor-pointer items-center justify-center rounded-lg border border-border px-4 text-xs font-medium text-foreground transition-colors hover:bg-surface-muted"
              >
                Check status
              </button>
            </div>
          ) : chat.phase === "searching" ? (
            <div className="m-auto flex flex-col items-center text-center">
              <div className="whispr-pulse size-3 rounded-full bg-accent" aria-hidden="true" />
              <p className="mt-4 text-sm font-medium text-foreground">Looking for a stranger…</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Usually takes just a moment.
              </p>
              <button
                type="button"
                onClick={chat.stopChat}
                className="mt-6 inline-flex h-9 cursor-pointer items-center justify-center rounded-full border border-border px-5 text-xs font-medium text-foreground transition-colors hover:bg-surface-muted"
              >
                Cancel
              </button>
            </div>
          ) : (
            <div className="flex flex-1 flex-col justify-end">
              {chat.messages.map((msg, idx) => {
                const prev = idx > 0 ? chat.messages[idx - 1] : null;
                const next = idx < chat.messages.length - 1 ? chat.messages[idx + 1] : null;

                const isFirstInGroup =
                  !prev ||
                  prev.sender === "system" ||
                  msg.sender === "system" ||
                  prev.sender !== msg.sender ||
                  Math.abs(msg.sentAt - prev.sentAt) > GROUP_WINDOW_MS;

                const isLastInGroup =
                  !next ||
                  next.sender === "system" ||
                  msg.sender === "system" ||
                  next.sender !== msg.sender ||
                  Math.abs(next.sentAt - msg.sentAt) > GROUP_WINDOW_MS;

                if (msg.id.startsWith("sys-friend-")) {
                  return (
                    <MutualFriendCard
                      key={msg.id}
                      currentAlias={chat.partnerAlias}
                      onSave={(alias) => {
                        void chat.renameCurrentFriend(alias);
                      }}
                    />
                  );
                }

                return (
                  <ChatBubble
                    key={msg.tempId ?? msg.id}
                    message={msg}
                    isFirstInGroup={isFirstInGroup}
                    isLastInGroup={isLastInGroup}
                    isLastOutgoing={msg.id === lastOutgoingId}
                    isTimestampOpen={expandedTimestampId === msg.id}
                    onToggleTimestamp={handleToggleTimestamp}
                    onOpenMenu={handleOpenMenu}
                  />
                );
              })}
              {chat.partnerTyping && <TypingDots />}

              {(chat.phase === "idle" || chat.phase === "ended") && (
                <div className="flex flex-col items-center py-6 text-center">
                  <button
                    type="button"
                    onClick={chat.startSearch}
                    disabled={!chat.sessionReady || isOffline}
                    className="inline-flex h-11 cursor-pointer items-center justify-center rounded-full bg-accent px-7 text-sm font-semibold text-accent-foreground shadow-[var(--btn-shadow)] transition-transform hover:-translate-y-px active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Find New Stranger
                  </button>
                </div>
              )}

              <div ref={scrollEndRef} />
            </div>
          )}
        </main>

        {/* Floating Scroll-to-Bottom Button (smooth fade + slide) */}
        {ageChecked && ageVerified && chat.phase !== "searching" && (
          <div
            className={`pointer-events-none absolute inset-x-0 bottom-3 flex justify-center transition-all duration-220 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              showScrollButton
                ? "translate-y-0 opacity-100"
                : "translate-y-2 opacity-0"
            }`}
          >
            <button
              type="button"
              onClick={scrollToBottom}
              tabIndex={showScrollButton ? 0 : -1}
              aria-hidden={!showScrollButton}
              aria-label={
                unreadCount > 0
                  ? `Scroll to latest (${unreadCount} new)`
                  : "Scroll to latest message"
              }
              className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-border bg-surface/95 px-3 text-xs font-medium text-foreground shadow-lg backdrop-blur-md transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:bg-surface active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                showScrollButton ? "pointer-events-auto" : "pointer-events-none"
              }`}
            >
              <ArrowDown className="size-3.5 text-accent" aria-hidden="true" />
              {unreadCount > 0 && (
                <span className="rounded-full bg-accent px-1.5 py-0.5 text-[10px] font-semibold leading-none text-accent-foreground tabular-nums">
                  {unreadCount}
                </span>
              )}
            </button>
          </div>
        )}
      </div>

      {/* Pinned Composer Dock */}
      {ageChecked && ageVerified && chat.status !== "banned" && (
        <ChatComposer
          disabled={chat.phase !== "chatting" || isOffline}
          canSkip={chat.sessionReady && !isOffline && (chat.phase === "chatting" || chat.phase === "ended")}
          canStop={chat.phase === "chatting" || chat.phase === "searching"}
          editingMessage={activeEditingMessage}
          onCancelEdit={handleCancelEdit}
          onSaveEdit={chat.editMessage}
          onSend={chat.sendMessage}
          onTyping={chat.setTyping}
          onSkip={chat.skipChat}
          onStop={chat.stopChat}
        />
      )}

      {/* Long-press / Right-click Message Action Menu */}
      <MessageActionMenu
        message={menuState?.message ?? null}
        anchor={menuState?.anchor ?? null}
        canEdit={isMenuMessageEditable}
        onEdit={handleStartEdit}
        onClose={handleCloseMenu}
      />

      {/* Report Dialog */}
      <ReportDialog
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        onSubmit={chat.reportStranger}
      />
    </div>
  );
}
