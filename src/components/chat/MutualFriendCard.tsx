"use client";

import { useState } from "react";
import { Check, Pencil, UserCheck } from "lucide-react";

interface MutualFriendCardProps {
  currentAlias: string;
  onSave: (alias: string) => void;
}

export function MutualFriendCard({ currentAlias, onSave }: MutualFriendCardProps) {
  const [savedName, setSavedName] = useState<string | null>(null);
  const [editing, setEditing] = useState(true);
  const [draft, setDraft] = useState(currentAlias === "Friend" || currentAlias === "Stranger" ? "" : currentAlias);

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = draft.trim().slice(0, 32);
    if (!trimmed) return;
    onSave(trimmed);
    setSavedName(trimmed);
    setEditing(false);
  }

  if (!editing && savedName) {
    return (
      <div className="whispr-msg-in my-3 flex justify-center">
        <div className="inline-flex items-center gap-2 rounded-full border border-accent/30 bg-accent/10 px-3 py-1 text-xs text-foreground">
          <Check className="size-3.5 shrink-0 text-accent" aria-hidden="true" />
          <span>
            Saved as <span className="font-semibold">{savedName}</span>
          </span>
          <button
            type="button"
            onClick={() => {
              setDraft(savedName);
              setEditing(true);
            }}
            aria-label="Edit nickname"
            className="inline-flex cursor-pointer items-center gap-0.5 text-[11px] font-medium text-accent transition-opacity hover:opacity-80"
          >
            <Pencil className="size-2.5" aria-hidden="true" />
            <span>Edit</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="whispr-msg-in my-3 flex justify-center px-2">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-xs rounded-2xl border border-border bg-surface/95 p-3 shadow-sm"
      >
        <div className="flex items-center gap-2 text-xs font-medium text-foreground">
          <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-accent/15 text-accent">
            <UserCheck className="size-3.5" aria-hidden="true" />
          </span>
          <span>You&apos;re mutual friends!</span>
        </div>

        <div className="mt-2.5 flex items-center gap-1.5">
          <input
            type="text"
            maxLength={32}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Add a private nickname…"
            aria-label="Friend nickname"
            className="h-8 min-w-0 flex-1 rounded-full border border-border bg-background px-3 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-accent"
          />
          <button
            type="submit"
            disabled={draft.trim().length === 0}
            className="inline-flex h-8 shrink-0 cursor-pointer items-center justify-center rounded-full bg-accent px-3 text-xs font-semibold text-accent-foreground transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Save
          </button>
        </div>
      </form>
    </div>
  );
}
