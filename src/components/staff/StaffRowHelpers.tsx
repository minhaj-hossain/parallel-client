"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";

export function shortenDeviceId(id: string): string {
  if (id.length <= 12) return id;
  return `${id.slice(0, 5)}…${id.slice(-4)}`;
}

export function formatRelativeTime(iso: string): string {
  const timestamp = new Date(iso).getTime();
  if (Number.isNaN(timestamp)) return "";
  const diffSec = Math.round((Date.now() - timestamp) / 1000);
  const abs = Math.abs(diffSec);
  const future = diffSec < 0;

  if (abs < 60) return future ? "in <1m" : "just now";
  const mins = Math.round(abs / 60);
  if (mins < 60) return future ? `in ${mins}m` : `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return future ? `in ${hours}h` : `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 14) return future ? `in ${days}d` : `${days}d ago`;

  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

export function CopyableDeviceId({
  id,
  full = false,
}: {
  id: string;
  full?: boolean;
}) {
  const [copied, setCopied] = useState(false);

  async function handleCopy(e: React.MouseEvent) {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(id);
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    } catch {
      // Clipboard API unavailable
    }
  }

  return (
    <button
      type="button"
      onClick={(e) => void handleCopy(e)}
      title={copied ? "Copied!" : `Copy full ID: ${id}`}
      className="inline-flex cursor-pointer items-center gap-1 rounded px-1 py-0.5 font-mono text-[11px] text-muted-foreground transition-colors hover:bg-surface-muted hover:text-foreground"
    >
      <span className="truncate">{full ? id : shortenDeviceId(id)}</span>
      {copied ? (
        <Check className="size-3 shrink-0 text-accent" aria-hidden="true" />
      ) : (
        <Copy className="size-2.5 shrink-0 opacity-60" aria-hidden="true" />
      )}
    </button>
  );
}
