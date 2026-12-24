"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Ban,
  Check,
  Clock,
  Flag,
  MoreVertical,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  WifiOff,
} from "lucide-react";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import type { ChatPhase, FriendRequestState } from "@/hooks/useRandomChat";
import type { SocketConnectionStatus } from "@/hooks/useSocket";

interface ChatHeaderProps {
  status: SocketConnectionStatus;
  phase: ChatPhase;
  partnerAlias: string;
  partnerTyping: boolean;
  partnerReconnecting?: boolean;
  onlineCount: number;
  clearedNotice: boolean;
  friendState: FriendRequestState;
  onRequestFriend: () => void;
  onConfirmBlock: () => void;
  onOpenReport: () => void;
  onClearHistory: () => void;
}

export function ChatHeader({
  status,
  phase,
  partnerAlias,
  partnerTyping,
  partnerReconnecting = false,
  onlineCount,
  clearedNotice,
  friendState,
  onRequestFriend,
  onConfirmBlock,
  onOpenReport,
  onClearHistory,
}: ChatHeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuContainerRef = useRef<HTMLDivElement>(null);
  const confirmDialogRef = useRef<HTMLDialogElement>(null);
  const blockDialogRef = useRef<HTMLDialogElement>(null);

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

  const isOffline = status === "disconnected" || status === "reconnecting";
  const isChatting = phase === "chatting" && !isOffline;

  let title = "New chat";
  let subtitle = "Ready to match";
  let dotClass = "bg-muted-foreground/60";
  let subtitleAccent = false;

  if (status === "banned") {
    title = "Access restricted";
    subtitle = "Banned";
    dotClass = "bg-red-400";
  } else if (phase === "searching") {
    title = "Finding stranger…";
    subtitle = isOffline ? "Reconnecting…" : "Waiting in queue";
    dotClass = isOffline ? "bg-muted-foreground/60" : "whispr-pulse bg-accent";
  } else if (phase === "chatting") {
    title = partnerAlias || "Stranger";
    if (isOffline) {
      subtitle = "Reconnecting…";
      dotClass = "bg-muted-foreground/60";
    } else if (partnerReconnecting) {
      subtitle = "Reconnecting…";
      dotClass = "whispr-pulse bg-amber-400";
    } else if (partnerTyping) {
      subtitle = "typing…";
      dotClass = "whispr-pulse bg-accent";
      subtitleAccent = true;
    } else if (friendState === "pending_them") {
      subtitle = "Wants to be friends";
      dotClass = "whispr-pulse bg-accent";
      subtitleAccent = true;
    } else {
      subtitle = "Connected";
      dotClass = "bg-accent";
    }
  } else if (phase === "ended") {
    title = partnerAlias || "Stranger";
    subtitle = "Chat ended";
    dotClass = "bg-muted-foreground/50";
  } else if (isOffline) {
    subtitle = "Reconnecting…";
  }

  let FriendIcon = UserPlus;
  let friendAriaLabel = "Add friend";
  let friendDisabled = false;
  let friendClass =
    "text-muted-foreground hover:bg-surface-muted hover:text-foreground";

  if (friendState === "pending_me") {
    FriendIcon = Clock;
    friendAriaLabel = "Friend request pending";
    friendDisabled = true;
    friendClass = "text-muted-foreground/70";
  } else if (friendState === "pending_them") {
    FriendIcon = UserCheck;
    friendAriaLabel = "Accept friend request";
    friendClass =
      "bg-accent/15 text-accent ring-1 ring-accent/40 hover:bg-accent/25 whispr-pulse";
  } else if (friendState === "mutual") {
    FriendIcon = Check;
    friendAriaLabel = "Mutual friends";
    friendDisabled = true;
    friendClass = "bg-accent/10 text-accent";
  }

  function handleOpenClearDialog() {
    setMenuOpen(false);
    confirmDialogRef.current?.showModal();
  }

  function handleConfirmClear() {
    confirmDialogRef.current?.close();
    onClearHistory();
  }

  function handleOpenBlockDialog() {
    setMenuOpen(false);
    blockDialogRef.current?.showModal();
  }

  function handleConfirmBlock() {
    blockDialogRef.current?.close();
    onConfirmBlock();
  }

  function handleOpenReport() {
    setMenuOpen(false);
    onOpenReport();
  }

  return (
    <>
      <header className="relative z-30 w-full shrink-0 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-6 sm:pt-4">
        <div className="mx-auto flex h-13 max-w-2xl items-center justify-between gap-2 rounded-full border border-border bg-header/95 px-2.5 backdrop-blur-md sm:px-3.5">
          {/* Left: Back + Partner context */}
          <div className="flex min-w-0 items-center gap-2">
            <Link
              href="/"
              aria-label="Back to home"
              className="inline-flex size-8 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-surface-muted hover:text-foreground active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <ArrowLeft className="size-4" aria-hidden="true" />
            </Link>

            <div className="relative flex size-8 shrink-0 items-center justify-center rounded-full bg-surface-muted text-xs font-semibold text-foreground">
              {phase === "chatting" || phase === "ended" ? (
                <span>{(partnerAlias || "S").charAt(0).toUpperCase()}</span>
              ) : (
                <span className={`size-2 rounded-full ${dotClass}`} aria-hidden="true" />
              )}
              {(phase === "chatting" || phase === "ended") && (
                <span
                  className={`absolute right-0 bottom-0 size-2.5 rounded-full ring-2 ring-header ${dotClass}`}
                  aria-hidden="true"
                />
              )}
            </div>

            <div className="min-w-0 leading-tight">
              <p className="truncate text-sm font-semibold tracking-[-0.01em] text-foreground">
                {title}
              </p>
              <p
                className={`truncate text-[11px] font-medium ${
                  subtitleAccent ? "text-accent" : "text-muted-foreground"
                }`}
              >
                {clearedNotice ? (
                  <span className="inline-flex items-center gap-1 text-accent">
                    <Check className="size-3" aria-hidden="true" />
                    Local chats cleared
                  </span>
                ) : (
                  subtitle
                )}
              </p>
            </div>
          </div>

          {/* Right: Live count + Contextual Add Friend + Theme + Overflow menu */}
          <div className="flex shrink-0 items-center gap-1 sm:gap-2">
            <span className="inline-flex items-center gap-1.5 px-1 text-[11px] font-medium text-muted-foreground tabular-nums">
              {status === "connected" ? (
                <>
                  <span className="whispr-pulse size-1.5 rounded-full bg-accent" aria-hidden="true" />
                  <span className="hidden sm:inline">
                    {onlineCount > 0 ? `${onlineCount} online` : "Online"}
                  </span>
                  {onlineCount > 0 && <span className="sm:hidden">{onlineCount}</span>}
                </>
              ) : status === "banned" ? (
                <span className="text-red-400">Banned</span>
              ) : (
                <WifiOff className="size-3.5" aria-hidden="true" />
              )}
            </span>

            <span className="h-3.5 w-px bg-border" aria-hidden="true" />

            {/* Contextual Add Friend button while chatting; otherwise quick link to /friends */}
            {isChatting ? (
              <button
                type="button"
                onClick={onRequestFriend}
                disabled={friendDisabled}
                aria-label={friendAriaLabel}
                title={friendAriaLabel}
                className={`inline-flex size-8 cursor-pointer items-center justify-center rounded-full transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-90 disabled:cursor-default disabled:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${friendClass}`}
              >
                <FriendIcon className="size-4" aria-hidden="true" />
              </button>
            ) : (
              <Link
                href="/friends"
                aria-label="Friends"
                title="Friends"
                className="inline-flex size-8 items-center justify-center rounded-full text-muted-foreground transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-surface-muted hover:text-foreground active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <Users className="size-4" aria-hidden="true" />
              </Link>
            )}

            <ThemeToggle />

            <div ref={menuContainerRef} className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                aria-label="Chat options"
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                className="inline-flex size-8 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-surface-muted hover:text-foreground active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <MoreVertical className="size-4" aria-hidden="true" />
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  aria-label="Chat options"
                  className="whispr-pop-in absolute right-0 z-30 mt-2 w-52 origin-top-right overflow-hidden rounded-xl border border-border bg-surface p-1 shadow-xl"
                >
                  <Link
                    href="/friends"
                    role="menuitem"
                    onClick={() => setMenuOpen(false)}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-foreground transition-colors duration-150 hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  >
                    <Users className="size-3.5 text-muted-foreground" aria-hidden="true" />
                    <span>Friends</span>
                  </Link>

                  {isChatting && (
                    <>
                      <div className="my-1 h-px bg-border" role="separator" />
                      <button
                        type="button"
                        role="menuitem"
                        onClick={handleOpenBlockDialog}
                        className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-foreground transition-colors duration-150 hover:bg-surface-muted active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                      >
                        <Ban className="size-3.5 text-muted-foreground" aria-hidden="true" />
                        <span>Block stranger</span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={handleOpenReport}
                        className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-red-400 transition-colors duration-150 hover:bg-surface-muted active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                      >
                        <Flag className="size-3.5" aria-hidden="true" />
                        <span>Report stranger</span>
                      </button>
                    </>
                  )}

                  <div className="my-1 h-px bg-border" role="separator" />
                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleOpenClearDialog}
                    className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-foreground transition-colors duration-150 hover:bg-surface-muted active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  >
                    <Trash2 className="size-3.5 text-muted-foreground" aria-hidden="true" />
                    <span>Clear local chats</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Block Confirmation Dialog */}
      <dialog
        ref={blockDialogRef}
        aria-labelledby="block-dialog-title"
        aria-describedby="block-dialog-desc"
        onClick={(event) => {
          if (event.target === blockDialogRef.current) {
            blockDialogRef.current.close();
          }
        }}
        className="whispr-dialog m-auto w-[calc(100%-2rem)] max-w-sm rounded-xl border border-border bg-surface p-6 text-left text-foreground shadow-2xl"
      >
        <h2 id="block-dialog-title" className="text-base font-semibold tracking-[-0.01em]">
          Block this stranger?
        </h2>
        <p id="block-dialog-desc" className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
          This chat will end immediately and you will not be matched with this device again.
        </p>
        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={() => blockDialogRef.current?.close()}
            className="inline-flex h-9 cursor-pointer items-center justify-center rounded-md border border-border bg-transparent px-4 text-xs font-medium text-foreground transition-colors hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirmBlock}
            className="inline-flex h-9 cursor-pointer items-center justify-center rounded-md bg-red-500 px-4 text-xs font-semibold text-white transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
          >
            Block &amp; leave
          </button>
        </div>
      </dialog>

      {/* Clear Local Chats Confirmation Dialog */}
      <dialog
        ref={confirmDialogRef}
        aria-labelledby="clear-chats-title"
        aria-describedby="clear-chats-desc"
        onClick={(event) => {
          if (event.target === confirmDialogRef.current) {
            confirmDialogRef.current.close();
          }
        }}
        className="whispr-dialog m-auto w-[calc(100%-2rem)] max-w-sm rounded-xl border border-border bg-surface p-6 text-left text-foreground shadow-2xl"
      >
        <h2 id="clear-chats-title" className="text-base font-semibold tracking-[-0.01em]">
          Clear all local chats?
        </h2>
        <p id="clear-chats-desc" className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
          This permanently deletes all saved chat history from this browser. Whispr does not
          store casual chats on the server, so this cannot be undone.
        </p>
        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={() => confirmDialogRef.current?.close()}
            className="inline-flex h-9 cursor-pointer items-center justify-center rounded-md border border-border bg-transparent px-4 text-xs font-medium text-foreground transition-colors hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirmClear}
            className="inline-flex h-9 cursor-pointer items-center justify-center rounded-md bg-red-500 px-4 text-xs font-semibold text-white transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
          >
            Clear history
          </button>
        </div>
      </dialog>
    </>
  );
}
