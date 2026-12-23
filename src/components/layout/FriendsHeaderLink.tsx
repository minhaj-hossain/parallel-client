"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Users } from "lucide-react";
import { listConversations } from "@/lib/db-local";

/**
 * Shows a direct `/friends` link in the homepage pill header ONLY when this browser
 * has at least one saved mutual friend in IndexedDB — keeps `/` ultra-minimal for new visitors.
 */
export function FriendsHeaderLink() {
  const [count, setCount] = useState(0);

  useEffect(() => {
    let cancelled = false;
    listConversations("friend")
      .then((friends) => {
        if (!cancelled) setCount(friends.length);
      })
      .catch(() => {
        // Non-fatal if IndexedDB is blocked
      });

    return () => {
      cancelled = true;
    };
  }, []);

  if (count === 0) return null;

  return (
    <Link
      href="/friends"
      aria-label={`Open Friends (${count})`}
      title={`Friends (${count})`}
      className="inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-surface-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
    >
      <Users className="size-3.5 text-accent" aria-hidden="true" />
      <span>Friends</span>
    </Link>
  );
}
