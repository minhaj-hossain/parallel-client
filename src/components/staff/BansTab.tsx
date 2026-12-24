"use client";

import { useState } from "react";
import { Ban, RefreshCw, ShieldCheck } from "lucide-react";
import { useInlineConfirm, useStaffResource } from "@/hooks/useStaffResource";

interface BannedDeviceItem {
  id: string;
  isBanned: boolean;
  banReason: string | null;
  banExpiresAt: string | null;
  lastSeenAt: string;
}

interface BansResponse {
  bans: BannedDeviceItem[];
}

interface BansTabProps {
  searchQuery?: string;
  refreshToken?: number;
  onMutated?: () => void;
}

export function BansTab({
  searchQuery = "",
  refreshToken = 0,
  onMutated,
}: BansTabProps) {
  const [deviceId, setDeviceId] = useState("");
  const [reason, setReason] = useState("");
  const [durationHours, setDurationHours] = useState(24);
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const confirm = useInlineConfirm(4000);
  const { data, loading, error, reload } = useStaffResource<BansResponse>({
    url: "/api/mod/bans",
    refreshToken,
    errorMessage: "Failed to load active bans.",
  });

  const bans = data?.bans ?? [];
  const displayError = actionError ?? error;

  async function handleManualBan(event: React.FormEvent) {
    event.preventDefault();
    const trimmedId = deviceId.trim();
    const trimmedReason = reason.trim();
    if (!trimmedId || !trimmedReason) return;

    setSubmitting(true);
    setActionError(null);
    try {
      const res = await fetch("/api/mod/bans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          deviceId: trimmedId,
          reason: trimmedReason,
          durationHours: durationHours > 0 ? durationHours : null,
        }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error || "Unable to ban device.");
      }
      setDeviceId("");
      setReason("");
      reload();
      onMutated?.();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Unable to ban device.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUnban(targetId: string) {
    const key = `unban:${targetId}`;
    if (!confirm.isArmed(key)) {
      confirm.armConfirm(key);
      return;
    }

    setBusyId(targetId);
    setActionError(null);
    confirm.clearConfirm();
    try {
      const res = await fetch(`/api/mod/bans/${encodeURIComponent(targetId)}`, {
        method: "DELETE",
        credentials: "include",
      });
      if (res.status === 409) {
        setActionError("Device is already unbanned.");
        reload();
        onMutated?.();
        return;
      }
      if (!res.ok) throw new Error("Unable to unban device.");
      reload();
      onMutated?.();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Unable to unban device.");
    } finally {
      setBusyId(null);
    }
  }

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const visibleBans = normalizedQuery
    ? bans.filter(
        (ban) =>
          ban.id.toLowerCase().includes(normalizedQuery) ||
          (ban.banReason ?? "").toLowerCase().includes(normalizedQuery)
      )
    : bans;

  return (
    <div className="space-y-5">
      {/* Manual Ban Form */}
      <form
        onSubmit={handleManualBan}
        className="grid gap-2.5 rounded-xl border border-border bg-background/60 p-4 sm:grid-cols-[1fr_1fr_auto_auto]"
      >
        <input
          type="text"
          required
          value={deviceId}
          onChange={(e) => setDeviceId(e.target.value)}
          placeholder="Device ID"
          aria-label="Device ID to ban"
          className="h-9 rounded-lg border border-border bg-surface px-3 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-accent"
        />
        <input
          type="text"
          required
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Ban reason"
          aria-label="Ban reason"
          className="h-9 rounded-lg border border-border bg-surface px-3 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-accent"
        />
        <select
          value={durationHours}
          onChange={(e) => setDurationHours(Number(e.target.value))}
          aria-label="Ban duration"
          className="h-9 rounded-lg border border-border bg-surface px-2.5 text-xs text-foreground"
        >
          <option value={1}>1h</option>
          <option value={24}>24h</option>
          <option value={168}>7d</option>
          <option value={720}>30d</option>
          <option value={0}>Permanent</option>
        </select>
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-red-500 px-3.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
        >
          <Ban className="size-3.5" />
          <span>{submitting ? "Banning…" : "Ban"}</span>
        </button>
      </form>

      <div className="flex items-center justify-between">
        <p className="text-xs font-medium text-muted-foreground">
          Active bans ({visibleBans.length})
        </p>
        <button
          type="button"
          onClick={reload}
          className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-border px-2.5 text-xs text-muted-foreground hover:bg-surface-muted hover:text-foreground"
        >
          <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>Refresh</span>
        </button>
      </div>

      {displayError && <p className="text-xs text-red-400">{displayError}</p>}

      {loading && bans.length === 0 ? (
        <p className="py-8 text-center text-xs text-muted-foreground">Loading bans…</p>
      ) : visibleBans.length === 0 ? (
        <p className="py-8 text-center text-xs text-muted-foreground">
          {normalizedQuery ? `No bans match "${searchQuery}".` : "No active bans."}
        </p>
      ) : (
        <div className="space-y-2">
          {visibleBans.map((ban) => {
            const busy = busyId === ban.id;
            const armed = confirm.isArmed(`unban:${ban.id}`);
            return (
              <div
                key={ban.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-background/60 p-3.5"
              >
                <div className="min-w-0">
                  <p className="truncate font-mono text-xs font-semibold text-foreground">
                    {ban.id}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {ban.banReason || "No reason specified"}
                  </p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    {ban.banExpiresAt
                      ? `Expires: ${new Date(ban.banExpiresAt).toLocaleString()}`
                      : "Permanent"}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleUnban(ban.id)}
                  className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors disabled:opacity-50 ${
                    armed
                      ? "border-accent bg-accent/15 text-accent"
                      : "border-border text-foreground hover:bg-surface-muted"
                  }`}
                >
                  <ShieldCheck className="size-3.5 text-accent" />
                  <span>{armed ? "Confirm unban?" : "Unban"}</span>
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
