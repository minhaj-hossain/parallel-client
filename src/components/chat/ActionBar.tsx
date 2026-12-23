"use client";

import { useRef } from "react";
import { Ban, Check, Clock, Flag, UserCheck, UserPlus } from "lucide-react";
import type { FriendRequestState } from "@/hooks/useRandomChat";

interface ActionBarProps {
  friendState: FriendRequestState;
  onRequestFriend: () => void;
  onConfirmBlock: () => void;
  onOpenReport: () => void;
}

export function ActionBar({
  friendState,
  onRequestFriend,
  onConfirmBlock,
  onOpenReport,
}: ActionBarProps) {
  const blockDialogRef = useRef<HTMLDialogElement>(null);

  function handleConfirmBlock() {
    blockDialogRef.current?.close();
    onConfirmBlock();
  }

  let friendLabel = "Add Friend";
  let FriendIcon = UserPlus;
  let friendDisabled = false;
  let friendClass =
    "border-border bg-surface text-foreground hover:bg-surface-muted";

  if (friendState === "pending_me") {
    friendLabel = "Pending…";
    FriendIcon = Clock;
    friendDisabled = true;
    friendClass = "border-border bg-surface-muted text-muted-foreground";
  } else if (friendState === "pending_them") {
    friendLabel = "Accept Friend";
    FriendIcon = UserCheck;
    friendClass =
      "border-accent/50 bg-accent/15 text-accent hover:bg-accent/25";
  } else if (friendState === "mutual") {
    friendLabel = "Friends";
    FriendIcon = Check;
    friendDisabled = true;
    friendClass = "border-accent/40 bg-accent/10 text-accent";
  }

  return (
    <>
      <div className="w-full px-3 pt-1 sm:px-6">
        <div className="mx-auto flex max-w-2xl items-center justify-center gap-2">
          <button
            type="button"
            onClick={onRequestFriend}
            disabled={friendDisabled}
            className={`inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-[11px] font-medium transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-95 disabled:cursor-default disabled:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${friendClass}`}
          >
            <FriendIcon className="size-3.5" aria-hidden="true" />
            <span>{friendLabel}</span>
          </button>

          <button
            type="button"
            onClick={() => blockDialogRef.current?.showModal()}
            className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-full border border-border bg-surface px-3 text-[11px] font-medium text-muted-foreground transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-surface-muted hover:text-foreground active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <Ban className="size-3.5" aria-hidden="true" />
            <span>Block</span>
          </button>

          <button
            type="button"
            onClick={onOpenReport}
            className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-full border border-border bg-surface px-3 text-[11px] font-medium text-muted-foreground transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-surface-muted hover:text-red-400 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <Flag className="size-3.5" aria-hidden="true" />
            <span>Report</span>
          </button>
        </div>
      </div>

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
    </>
  );
}
