"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { AlertTriangle, Check, Trash2, WifiOff } from "lucide-react";
import { AGE_VERIFIED_STORAGE_KEY } from "@/components/chat/AgeGateDialog";
import { ChatBubble, TypingDots } from "@/components/chat/ChatBubble";
import { ChatComposer } from "@/components/chat/ChatComposer";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { useRandomChat } from "@/hooks/useRandomChat";
import { siteConfig } from "@/lib/siteConfig";

function WhisprMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d="M4 12a8 8 0 0 1 13.6-5.7"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M20 12a8 8 0 0 1-13.6 5.7"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        opacity="0.45"
      />
      <circle cx="12" cy="12" r="2.2" fill="currentColor" />
    </svg>
  );
}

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

  const ageChecked = storedVerified !== null;
  const ageVerified = Boolean(storedVerified) || inlineVerified;

  const chat = useRandomChat(ageChecked && ageVerified);
  const scrollEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chat.messages.length, chat.partnerTyping, chat.phase]);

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

  return (
    <div className="flex h-dvh flex-col bg-background text-foreground">
      {/* Floating Dusk Pill Header */}
      <header className="w-full shrink-0 px-3 pt-3 sm:px-6 sm:pt-4">
        <div className="mx-auto flex h-12 max-w-2xl items-center justify-between rounded-full border border-border bg-header/95 px-4 backdrop-blur-md sm:px-5">
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-full text-sm font-semibold tracking-[-0.02em] text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-header"
          >
            <WhisprMark className="size-5 text-accent" />
            <span>{siteConfig.name}</span>
          </Link>

          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground tabular-nums">
              {chat.status === "connected" ? (
                <>
                  <span className="whispr-pulse size-1.5 rounded-full bg-accent" aria-hidden="true" />
                  <span>{chat.onlineCount > 0 ? `${chat.onlineCount} online` : "Online"}</span>
                </>
              ) : chat.status === "banned" ? (
                <span className="text-red-400">Banned</span>
              ) : (
                <>
                  <WifiOff className="size-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Reconnecting…</span>
                </>
              )}
            </span>

            <span className="h-3.5 w-px bg-border" aria-hidden="true" />

            <button
              type="button"
              onClick={() => void chat.clearHistory()}
              aria-label="Clear local chat history"
              title="Clear local chats"
              className="inline-flex size-7 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-surface-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              {chat.clearedNotice ? (
                <Check className="size-3.5 text-accent" aria-hidden="true" />
              ) : (
                <Trash2 className="size-3.5" aria-hidden="true" />
              )}
            </button>

            <ThemeToggle />
          </div>
        </div>
      </header>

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
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col overflow-y-auto px-4 py-4 sm:px-6">
        {!ageChecked ? null : !ageVerified ? (
          <div className="m-auto max-w-sm rounded-2xl border border-border bg-surface p-6 text-center">
            <h1 className="text-base font-semibold">Are you 18+?</h1>
            <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
              Please confirm you are at least 18 years old before joining a random chat.
            </p>
            <div className="mt-5 flex justify-center gap-2">
              <Link
                href="/"
                className="inline-flex h-10 items-center justify-center rounded-full border border-border px-4 text-xs font-medium text-foreground hover:bg-surface-muted"
              >
                Go back
              </Link>
              <button
                type="button"
                onClick={handleConfirmAgeInline}
                className="inline-flex h-10 cursor-pointer items-center justify-center rounded-full bg-accent px-5 text-xs font-semibold text-accent-foreground hover:opacity-90"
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
          <div className="flex flex-1 flex-col justify-end space-y-2.5">
            {chat.messages.map((msg) => (
              <ChatBubble key={msg.id} message={msg} />
            ))}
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

      {/* Pinned Composer Dock */}
      {ageChecked && ageVerified && chat.status !== "banned" && (
        <ChatComposer
          disabled={chat.phase !== "chatting" || isOffline}
          canSkip={chat.sessionReady && !isOffline && (chat.phase === "chatting" || chat.phase === "ended")}
          canStop={chat.phase === "chatting" || chat.phase === "searching"}
          onSend={chat.sendMessage}
          onTyping={chat.setTyping}
          onSkip={chat.skipChat}
          onStop={chat.stopChat}
        />
      )}
    </div>
  );
}
