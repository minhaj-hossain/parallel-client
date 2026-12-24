"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  Ban,
  Check,
  Eraser,
  Flag,
  MessageCircle,
  MoreVertical,
  Pencil,
  SendHorizonal,
  Trash2,
  UserMinus,
  Users,
  X,
} from "lucide-react";
import { ChatBubble, TypingDots } from "@/components/chat/ChatBubble";
import type { EditingMessageDraft } from "@/components/chat/ChatComposer";
import {
  MessageActionMenu,
  type MessageMenuAnchor,
} from "@/components/chat/MessageActionMenu";
import { ReportDialog } from "@/components/chat/ReportDialog";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { useFriends } from "@/hooks/useFriends";
import { useVisualViewport } from "@/hooks/useVisualViewport";
import {
  MESSAGE_EDIT_WINDOW_MS,
  type ChatMessageItem,
} from "@/hooks/useRandomChat";

const GROUP_WINDOW_MS = 60_000;
const NEAR_BOTTOM_PX = 120;
const MAX_LENGTH = 1000;

function formatRelative(epochMs: number): string {
  const diffMin = Math.floor((Date.now() - epochMs) / 60_000);
  if (diffMin < 1) return "now";
  if (diffMin < 60) return `${diffMin}m`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h`;
  return new Date(epochMs).toLocaleDateString([], { month: "short", day: "numeric" });
}

export default function FriendsPage() {
  const friendsState = useFriends();
  const viewport = useVisualViewport();
  const [text, setText] = useState("");
  const [expandedTimestampId, setExpandedTimestampId] = useState<string | null>(null);
  const [menuState, setMenuState] = useState<{
    message: ChatMessageItem;
    anchor: MessageMenuAnchor | null;
    openedAt: number;
  } | null>(null);
  const [editingMessage, setEditingMessage] = useState<EditingMessageDraft | null>(null);
  const [editingAlias, setEditingAlias] = useState(false);
  const [aliasDraft, setAliasDraft] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmAction, setConfirmAction] = useState<
    "clear" | "unfriend" | "block" | "remove" | null
  >(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const confirmDialogRef = useRef<HTMLDialogElement>(null);
  const menuContainerRef = useRef<HTMLDivElement>(null);
  const isNearBottomRef = useRef(true);
  const scrollbarTimersRef = useRef<WeakMap<HTMLElement, ReturnType<typeof setTimeout>>>(
    new WeakMap()
  );

  const flashScrollbar = useCallback((el: HTMLElement | null) => {
    if (!el) return;
    el.setAttribute("data-scrolling", "true");
    const existing = scrollbarTimersRef.current.get(el);
    if (existing) clearTimeout(existing);
    const timer = setTimeout(() => {
      el.removeAttribute("data-scrolling");
      scrollbarTimersRef.current.delete(el);
    }, 850);
    scrollbarTimersRef.current.set(el, timer);
  }, []);

  const activeFriend =
    friendsState.friends.find(
      (f) => (f.friendshipId ?? f.id) === friendsState.activeFriendId
    ) ?? null;

  const activeFid = activeFriend ? (activeFriend.friendshipId ?? activeFriend.id) : null;
  const isActiveOnline =
    activeFid && !activeFriend?.disconnected
      ? Boolean(friendsState.onlineByFriendship[activeFid])
      : false;
  const isActiveTyping =
    activeFid && !activeFriend?.disconnected
      ? Boolean(friendsState.typingByFriendship[activeFid])
      : false;
  const isActiveDisconnected = Boolean(activeFriend?.disconnected);

  const latestIncomingId = (() => {
    for (let i = friendsState.messages.length - 1; i >= 0; i--) {
      const m = friendsState.messages[i];
      if (m && m.sender === "stranger" && !m.pending) return m.id;
    }
    return null;
  })();

  const lastOutgoingId = (() => {
    for (let i = friendsState.messages.length - 1; i >= 0; i--) {
      const m = friendsState.messages[i];
      if (m && m.sender === "me") return m.id;
    }
    return null;
  })();

  const { activeFriendId, sessionReady, markSeenUpTo } = friendsState;

  const flushSeen = useCallback(() => {
    if (!latestIncomingId || !activeFriendId || !sessionReady) return;
    if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
    if (!isNearBottomRef.current) return;
    markSeenUpTo(latestIncomingId);
  }, [latestIncomingId, activeFriendId, sessionReady, markSeenUpTo]);

  useEffect(() => {
    flushSeen();
  }, [flushSeen]);

  useEffect(() => {
    if (!activeFid) return;
    const onVisible = () => flushSeen();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [activeFid, flushSeen]);

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
    isNearBottomRef.current = true;
  }, [friendsState.messages.length, friendsState.activeFriendId, isActiveTyping]);

  const handleToggleTimestamp = useCallback((id: string) => {
    setExpandedTimestampId((prev) => (prev === id ? null : id));
  }, []);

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

  const handleStartEdit = useCallback((message: ChatMessageItem) => {
    setEditingMessage({ id: message.id, text: message.text });
    setText(message.text);
    requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (!el) return;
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
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    });
  }, []);

  const handleCancelEdit = useCallback(() => {
    setEditingMessage(null);
    setText("");
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.style.overflowY = "hidden";
    }
  }, []);

  const isMenuMessageEditable = Boolean(
    menuState?.message &&
    friendsState.sessionReady &&
    menuState.message.sender === "me" &&
    !menuState.message.pending &&
    !menuState.message.failed &&
    !menuState.message.undelivered &&
    menuState.openedAt - menuState.message.sentAt <= MESSAGE_EDIT_WINDOW_MS
  );

  function submitMessage() {
    const trimmed = text.trim();
    if (!trimmed || !activeFriend || !friendsState.sessionReady) return;

    if (editingMessage) {
      if (trimmed !== editingMessage.text.trim()) {
        friendsState.editMessage(editingMessage.id, trimmed);
      }
      handleCancelEdit();
      textareaRef.current?.focus();
      return;
    }

    friendsState.sendMessage(trimmed);
    setText("");
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.style.overflowY = "hidden";
      textareaRef.current.focus();
    }
  }

  function handleSaveAlias() {
    if (!activeFriend) return;
    const fid = activeFriend.friendshipId ?? activeFriend.id;
    void friendsState.renameFriend(fid, aliasDraft);
    setEditingAlias(false);
  }

  useEffect(() => {
    if (!menuOpen) return;

    function handlePointerDown(event: MouseEvent | TouchEvent) {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(event.target as Node)
      ) {
        setMenuOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMenuOpen(false);
      }
    }

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [menuOpen]);

  function openConfirmDialog(action: "clear" | "unfriend" | "block" | "remove") {
    setMenuOpen(false);
    setActionError(null);
    setConfirmAction(action);
    confirmDialogRef.current?.showModal();
  }

  function handleConfirmAction() {
    const action = confirmAction;
    confirmDialogRef.current?.close();
    setConfirmAction(null);
    if (!activeFriend || !action) return;
    const fid = activeFriend.friendshipId ?? activeFriend.id;

    if (action === "clear") {
      void friendsState.clearFriendChat(fid);
      return;
    }
    if (action === "remove") {
      void friendsState.removeDisconnectedFriend(fid);
      return;
    }
    if (action === "unfriend") {
      const ok = friendsState.unfriend(fid);
      if (!ok) setActionError("You're offline. Reconnect to unfriend.");
      return;
    }
    if (action === "block") {
      const ok = friendsState.blockFriend(fid);
      if (!ok) setActionError("You're offline. Reconnect to block this user.");
    }
  }

  function handleSubmitFriendReport(reason: string) {
    if (!activeFriend) return;
    const fid = activeFriend.friendshipId ?? activeFriend.id;
    const ok = friendsState.reportFriend(fid, reason);
    if (!ok) {
      setActionError("You're offline. Reconnect to submit a report.");
    }
  }

  const isMobileThreadOpen = activeFriend !== null;

  return (
    <div
      className="fixed inset-x-0 flex flex-col overflow-hidden bg-background text-foreground"
      style={{
        top: viewport.offsetTop,
        height: viewport.height !== null ? `${viewport.height}px` : "100dvh",
      }}
    >
      {/* Floating Dusk Pill Header */}
      <header className="w-full shrink-0 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-6 sm:pt-4">
        <div className="mx-auto flex h-13 max-w-4xl items-center justify-between gap-2 rounded-full border border-border bg-header/95 px-2.5 backdrop-blur-md sm:px-4">
          <div className="flex min-w-0 items-center gap-2">
            {isMobileThreadOpen ? (
              <button
                type="button"
                onClick={() => {
                  setEditingAlias(false);
                  void friendsState.selectFriend(null);
                }}
                aria-label="Back to friends list"
                className="inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-all hover:bg-surface-muted hover:text-foreground active:scale-90 sm:hidden"
              >
                <ArrowLeft className="size-4" aria-hidden="true" />
              </button>
            ) : null}

            <Link
              href="/chat"
              aria-label="Back to random chat"
              className={`inline-flex size-8 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-all hover:bg-surface-muted hover:text-foreground active:scale-90 ${isMobileThreadOpen ? "hidden sm:inline-flex" : "inline-flex"
                }`}
            >
              <ArrowLeft className="size-4" aria-hidden="true" />
            </Link>

            <div className="min-w-0 leading-tight">
              <p className="truncate text-sm font-semibold tracking-[-0.01em] text-foreground">
                Friends
              </p>
              <p className="truncate text-[11px] font-medium text-muted-foreground">
                Stored locally on this device
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <Link
              href="/chat"
              className="hidden h-8 items-center gap-1.5 rounded-full border border-border bg-surface px-3 text-[11px] font-medium text-foreground transition-colors hover:bg-surface-muted sm:inline-flex"
            >
              {friendsState.activeRandomChat ? (
                <span className="whispr-pulse size-1.5 rounded-full bg-accent" aria-hidden="true" />
              ) : (
                <MessageCircle className="size-3.5 text-accent" aria-hidden="true" />
              )}
              <span>{friendsState.activeRandomChat ? "Back to chat" : "Random Chat"}</span>
            </Link>
            <ThemeToggle />
          </div>
        </div>
      </header>

      {/* Inline warning / action error banner */}
      {(friendsState.lastWarning || actionError) && (
        <div className="mx-auto mt-2 w-full max-w-4xl px-4">
          <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface px-3.5 py-2 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-2">
              <AlertTriangle className="size-3.5 shrink-0 text-accent" aria-hidden="true" />
              {actionError ?? friendsState.lastWarning?.message}
            </span>
            <button
              type="button"
              onClick={() => {
                setActionError(null);
                friendsState.clearWarning();
              }}
              className="cursor-pointer font-medium text-foreground hover:opacity-80"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Main Master-Detail Area */}
      <main className="mx-auto flex min-h-0 w-full max-w-4xl flex-1 gap-3 px-3 py-3 sm:px-6 sm:py-4">
        {/* Friend List Sidebar */}
        <aside
          className={`flex min-h-0 w-full flex-col overflow-hidden rounded-2xl border border-border bg-surface/60 sm:w-72 sm:shrink-0 ${isMobileThreadOpen ? "hidden sm:flex" : "flex"
            }`}
        >
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <span className="text-xs font-semibold text-foreground">
              Mutual Friends ({friendsState.friends.length})
            </span>
          </div>

          {!friendsState.loaded ? (
            <div className="flex flex-1 items-center justify-center p-6 text-xs text-muted-foreground">
              Loading friends…
            </div>
          ) : friendsState.friends.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center p-6 text-center">
              <div className="flex size-11 items-center justify-center rounded-full bg-surface-muted text-muted-foreground">
                <Users className="size-5" aria-hidden="true" />
              </div>
              <p className="mt-3 text-sm font-medium text-foreground">No friends yet</p>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                When both you and a stranger tap Add Friend in a chat, they&apos;ll appear here.
              </p>
              <Link
                href="/chat"
                className="mt-5 inline-flex h-9 items-center justify-center rounded-full bg-accent px-5 text-xs font-semibold text-accent-foreground transition-opacity hover:opacity-90"
              >
                Start Chat
              </Link>
            </div>
          ) : (
            <ul
              onScroll={(e) => flashScrollbar(e.currentTarget)}
              className="whispr-scroll flex-1 overflow-y-auto p-1.5"
            >
              {friendsState.friends.map((friend) => {
                const fid = friend.friendshipId ?? friend.id;
                const online = Boolean(friendsState.onlineByFriendship[fid]);
                const typing = Boolean(friendsState.typingByFriendship[fid]);
                const unreadCount = friendsState.unreadByFriendship[fid] ?? 0;
                const selected = fid === friendsState.activeFriendId;
                return (
                  <li key={fid}>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingAlias(false);
                        handleCancelEdit();
                        void friendsState.selectFriend(fid);
                      }}
                      className={`flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${selected
                        ? "bg-accent/12 text-foreground"
                        : "hover:bg-surface-muted text-foreground"
                        }`}
                    >
                      <div className="relative flex size-9 shrink-0 items-center justify-center rounded-full bg-surface-muted text-xs font-semibold">
                        <span>{friend.alias.charAt(0).toUpperCase()}</span>
                        <span
                          className={`absolute right-0 bottom-0 size-2.5 rounded-full ring-2 ring-surface ${online ? "bg-accent" : "bg-muted-foreground/45"
                            }`}
                          aria-hidden="true"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="truncate text-xs font-semibold">{friend.alias}</p>
                          <span className="shrink-0 text-[10px] tabular-nums text-muted-foreground">
                            {formatRelative(friend.updatedAt)}
                          </span>
                        </div>
                        <div className="mt-0.5 flex items-center justify-between gap-2">
                          <p
                            className={`truncate text-[11px] ${typing
                              ? "font-medium text-accent"
                              : unreadCount > 0
                                ? "font-medium text-foreground"
                                : "text-muted-foreground"
                              }`}
                          >
                            {typing
                              ? "typing…"
                              : friend.lastMessagePreview || (online ? "Online now" : "Offline")}
                          </p>
                          {unreadCount > 0 && (
                            <span
                              aria-label={`${unreadCount} unread messages`}
                              className="inline-flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-semibold tabular-nums text-accent-foreground"
                            >
                              {unreadCount > 99 ? "99+" : unreadCount}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </aside>

        {/* Active Friend Thread */}
        <section
          className={`flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-border bg-surface/40 ${isMobileThreadOpen ? "flex" : "hidden sm:flex"
            }`}
        >
          {!activeFriend ? (
            <div className="flex flex-1 flex-col items-center justify-center p-6 text-center">
              <p className="text-sm font-medium text-foreground">Select a friend</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Your messages stay in this browser&apos;s IndexedDB.
              </p>
            </div>
          ) : (
            <>
              {/* Thread Sub-Header */}
              <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-2.5">
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className="relative flex size-8 shrink-0 items-center justify-center rounded-full bg-surface-muted text-xs font-semibold">
                    <span>{activeFriend.alias.charAt(0).toUpperCase()}</span>
                    <span
                      className={`absolute right-0 bottom-0 size-2 rounded-full ring-2 ring-surface ${isActiveOnline ? "bg-accent" : "bg-muted-foreground/45"
                        }`}
                      aria-hidden="true"
                    />
                  </div>

                  {editingAlias ? (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        maxLength={32}
                        value={aliasDraft}
                        onChange={(e) => setAliasDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") handleSaveAlias();
                          if (e.key === "Escape") setEditingAlias(false);
                        }}
                        autoFocus
                        aria-label="Friend nickname"
                        className="h-7 w-36 rounded-md border border-border bg-background px-2 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-accent"
                      />
                      <button
                        type="button"
                        onClick={handleSaveAlias}
                        aria-label="Save nickname"
                        className="inline-flex size-7 cursor-pointer items-center justify-center rounded-full bg-accent text-accent-foreground"
                      >
                        <Check className="size-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingAlias(false)}
                        aria-label="Cancel rename"
                        className="inline-flex size-7 cursor-pointer items-center justify-center rounded-full text-muted-foreground hover:bg-surface-muted"
                      >
                        <X className="size-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  ) : (
                    <div className="min-w-0 leading-tight">
                      <p className="truncate text-sm font-semibold">{activeFriend.alias}</p>
                      <p
                        className={`text-[11px] font-medium ${
                          isActiveTyping || isActiveOnline
                            ? "text-accent"
                            : "text-muted-foreground"
                        }`}
                      >
                        {isActiveDisconnected
                          ? "No longer friends"
                          : isActiveTyping
                            ? "typing…"
                            : isActiveOnline
                              ? "Online"
                              : "Offline"}
                      </p>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-1">
                  {!editingAlias && (
                    <button
                      type="button"
                      onClick={() => {
                        setAliasDraft(activeFriend.alias);
                        setEditingAlias(true);
                      }}
                      aria-label="Rename friend locally"
                      title="Rename locally"
                      className="inline-flex size-8 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-surface-muted hover:text-foreground"
                    >
                      <Pencil className="size-3.5" aria-hidden="true" />
                    </button>
                  )}
                  <div ref={menuContainerRef} className="relative">
                    <button
                      type="button"
                      onClick={() => setMenuOpen((prev) => !prev)}
                      aria-label="Friend options"
                      aria-haspopup="menu"
                      aria-expanded={menuOpen}
                      className="inline-flex size-8 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-surface-muted hover:text-foreground"
                    >
                      <MoreVertical className="size-4" aria-hidden="true" />
                    </button>

                    {menuOpen && (
                      <div
                        role="menu"
                        aria-label="Friend options"
                        className="whispr-pop-in absolute right-0 z-30 mt-2 w-48 origin-top-right overflow-hidden rounded-xl border border-border bg-surface p-1 shadow-xl"
                      >
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => openConfirmDialog("clear")}
                          className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-foreground transition-colors hover:bg-surface-muted"
                        >
                          <Eraser className="size-3.5 text-muted-foreground" aria-hidden="true" />
                          <span>Clear chat</span>
                        </button>

                        <div className="my-1 h-px bg-border" role="separator" />

                        {isActiveDisconnected ? (
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => openConfirmDialog("remove")}
                            className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-red-400 transition-colors hover:bg-surface-muted"
                          >
                            <Trash2 className="size-3.5" aria-hidden="true" />
                            <span>Remove</span>
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => openConfirmDialog("unfriend")}
                              className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-foreground transition-colors hover:bg-surface-muted"
                            >
                              <UserMinus className="size-3.5 text-muted-foreground" aria-hidden="true" />
                              <span>Unfriend</span>
                            </button>
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => openConfirmDialog("block")}
                              className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-red-400 transition-colors hover:bg-surface-muted"
                            >
                              <Ban className="size-3.5" aria-hidden="true" />
                              <span>Block</span>
                            </button>
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setMenuOpen(false);
                                setActionError(null);
                                setReportOpen(true);
                              }}
                              className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-red-400 transition-colors hover:bg-surface-muted"
                            >
                              <Flag className="size-3.5" aria-hidden="true" />
                              <span>Report</span>
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Messages */}
              <div
                ref={scrollContainerRef}
                onScroll={(e) => {
                  const el = e.currentTarget;
                  flashScrollbar(el);
                  const dist = el.scrollHeight - el.scrollTop - el.clientHeight;
                  isNearBottomRef.current = dist < NEAR_BOTTOM_PX;
                  if (isNearBottomRef.current) flushSeen();
                }}
                className="whispr-scroll flex flex-1 flex-col overflow-y-auto px-4 py-4"
              >
                <div className="flex flex-1 flex-col justify-end">
                  {friendsState.messages.length === 0 && !isActiveTyping ? (
                    <div className="my-auto py-8 text-center text-xs text-muted-foreground">
                      No messages saved yet. Say hi to {activeFriend.alias}!
                    </div>
                  ) : (
                    <>
                      {friendsState.messages.map((msg, idx) => {
                        const prev = idx > 0 ? friendsState.messages[idx - 1] : null;
                        const next =
                          idx < friendsState.messages.length - 1
                            ? friendsState.messages[idx + 1]
                            : null;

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
                      {isActiveTyping && <TypingDots />}
                    </>
                  )}
                </div>
              </div>

              {/* Composer (or read-only disconnected banner) */}
              {isActiveDisconnected ? (
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-surface/60 px-4 py-3 text-xs">
                  <span className="text-muted-foreground">
                    You are no longer friends with{" "}
                    <strong className="font-medium text-foreground">
                      {activeFriend.alias}
                    </strong>
                    . Chat history is kept read-only on this device.
                  </span>
                  <button
                    type="button"
                    onClick={() => openConfirmDialog("remove")}
                    className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-red-500/40 bg-red-500/10 px-3 text-xs font-medium text-red-400 transition-colors hover:bg-red-500/20"
                  >
                    <Trash2 className="size-3.5" aria-hidden="true" />
                    <span>Remove</span>
                  </button>
                </div>
              ) : (
                <div className="border-t border-border p-2.5">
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
                        onClick={handleCancelEdit}
                        aria-label="Cancel editing"
                        className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-surface-muted hover:text-foreground"
                      >
                        <X className="size-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  )}

                  <div className="flex items-end gap-2 rounded-3xl border border-border bg-header p-1.5 pl-4">
                    <textarea
                      ref={textareaRef}
                      rows={1}
                      maxLength={MAX_LENGTH}
                      value={text}
                      disabled={!friendsState.sessionReady}
                      onChange={(e) => {
                        const el = e.target;
                        setText(el.value);
                        if (!editingMessage) {
                          friendsState.setTyping(el.value.trim().length > 0);
                        }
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
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Escape" && editingMessage) {
                          e.preventDefault();
                          handleCancelEdit();
                          return;
                        }
                        if (e.key === "Enter" && !e.shiftKey) {
                          e.preventDefault();
                          submitMessage();
                        }
                      }}
                      placeholder={
                        editingMessage
                          ? "Edit message…"
                          : isActiveOnline
                            ? `Message ${activeFriend.alias}…`
                            : "Friend is offline (messages aren't queued on server)"
                      }
                      aria-label={editingMessage ? "Edit message" : "Message friend"}
                      className="whispr-textarea max-h-[120px] sm:max-h-[148px] min-h-[38px] flex-1 resize-none overflow-y-hidden bg-transparent py-2 pr-2 text-base leading-snug text-foreground placeholder:text-muted-foreground focus:outline-none disabled:opacity-60 sm:text-sm"
                    />
                    <button
                      type="button"
                      onClick={submitMessage}
                      disabled={!friendsState.sessionReady || text.trim().length === 0}
                      aria-label={editingMessage ? "Save edit" : "Send message"}
                      className="inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-accent text-accent-foreground transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      {editingMessage ? (
                        <Check className="size-4" strokeWidth={2.2} aria-hidden="true" />
                      ) : (
                        <SendHorizonal className="size-4" strokeWidth={2.2} aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </section>
      </main>

      {/* Parameterized Confirmation Dialog (Clear / Unfriend / Block / Remove) */}
      <dialog
        ref={confirmDialogRef}
        aria-labelledby="friend-action-title"
        onCancel={(e) => {
          e.preventDefault();
          confirmDialogRef.current?.close();
          setConfirmAction(null);
        }}
        onClick={(e) => {
          if (e.target === confirmDialogRef.current) {
            confirmDialogRef.current.close();
            setConfirmAction(null);
          }
        }}
        className="whispr-dialog m-auto w-[calc(100%-2rem)] max-w-sm rounded-xl border border-border bg-surface p-6 text-left text-foreground shadow-2xl"
      >
        <h2 id="friend-action-title" className="text-base font-semibold">
          {confirmAction === "clear"
            ? "Clear chat history?"
            : confirmAction === "unfriend"
              ? `Unfriend ${activeFriend?.alias ?? "this friend"}?`
              : confirmAction === "block"
                ? `Block ${activeFriend?.alias ?? "this friend"}?`
                : "Remove conversation?"}
        </h2>
        <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
          {confirmAction === "clear"
            ? "Deletes saved messages from this browser only. You will stay friends and can keep chatting."
            : confirmAction === "unfriend"
              ? "Removes this friendship on both sides so they can no longer message you. Your saved chat will be removed from this browser."
              : confirmAction === "block"
                ? "Removes them as a friend and permanently prevents matching again. Your saved chat will be removed from this browser."
                : `Removes ${activeFriend?.alias ?? "this conversation"} and saved messages from this browser permanently.`}
        </p>
        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={() => {
              confirmDialogRef.current?.close();
              setConfirmAction(null);
            }}
            className="inline-flex h-9 cursor-pointer items-center justify-center rounded-md border border-border px-4 text-xs font-medium text-foreground hover:bg-surface-muted"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirmAction}
            className={`inline-flex h-9 cursor-pointer items-center justify-center rounded-md px-4 text-xs font-semibold text-white hover:opacity-90 ${
              confirmAction === "clear" ? "bg-accent text-accent-foreground" : "bg-red-500"
            }`}
          >
            {confirmAction === "clear"
              ? "Clear chat"
              : confirmAction === "unfriend"
                ? "Unfriend"
                : confirmAction === "block"
                  ? "Block"
                  : "Remove"}
          </button>
        </div>
      </dialog>

      <ReportDialog
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        onSubmit={handleSubmitFriendReport}
        title={`Report ${activeFriend?.alias ?? "friend"}`}
        description="Up to 20 recent messages are sent to moderators for safety review. This also unfriends and blocks the user."
      />

      <MessageActionMenu
        message={menuState?.message ?? null}
        anchor={menuState?.anchor ?? null}
        canEdit={isMenuMessageEditable}
        onEdit={handleStartEdit}
        onClose={() => setMenuState(null)}
      />
    </div>
  );
}
