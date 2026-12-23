"use client";

import { useCallback, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";

interface AuditLogEntry {
  id: string;
  actorRole: "ADMIN" | "MODERATOR";
  action: string;
  targetType: string;
  targetId: string | null;
  metaJson: Record<string, unknown> | null;
  createdAt: string;
  actor: {
    name: string;
    email: string;
    role: "ADMIN" | "MODERATOR";
  };
}

const ACTION_FILTERS = [
  "ALL",
  "device.ban",
  "device.unban",
  "report.resolve",
  "report.dismiss",
  "filter.create",
  "filter.update",
  "filter.delete",
  "staff.create",
  "staff.update",
] as const;

export function AuditLogTab({ searchQuery = "" }: { searchQuery?: string }) {
  const [actionFilter, setActionFilter] = useState<string>("ALL");
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const query = actionFilter === "ALL" ? "" : `?action=${encodeURIComponent(actionFilter)}`;
      const res = await fetch(`/api/admin/audit-logs${query}`, {
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to load audit logs.");
      const data = (await res.json()) as { logs: AuditLogEntry[] };
      setLogs(data.logs ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load audit logs.");
    } finally {
      setLoading(false);
    }
  }, [actionFilter]);

  useEffect(() => {
    let cancelled = false;
    const query = actionFilter === "ALL" ? "" : `?action=${encodeURIComponent(actionFilter)}`;
    fetch(`/api/admin/audit-logs${query}`, { credentials: "include" })
      .then(async (res) => {
        if (!res.ok) throw new Error("Failed to load audit logs.");
  return (await res.json()) as { logs: AuditLogEntry[] };
      })
      .then((data) => {
        if (!cancelled) {
          setLogs(data.logs ?? []);
          setError(null);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load audit logs.");
          setLoading(false);
        }
      });

  return () => {
      cancelled = true;
    };
  }, [actionFilter]);

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const visibleLogs = normalizedQuery
    ? logs.filter(
        (entry) =>
          entry.action.toLowerCase().includes(normalizedQuery) ||
          entry.actor.name.toLowerCase().includes(normalizedQuery) ||
          entry.actor.email.toLowerCase().includes(normalizedQuery) ||
          entry.targetType.toLowerCase().includes(normalizedQuery) ||
          (entry.targetId ?? "").toLowerCase().includes(normalizedQuery)
      )
    : logs;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <select
          value={actionFilter}
          onChange={(e) => setActionFilter(e.target.value)}
          aria-label="Filter audit logs by action"
          className="h-8 rounded-lg border border-border bg-background px-2.5 text-xs text-foreground"
        >
          {ACTION_FILTERS.map((action) => (
            <option key={action} value={action}>
              {action === "ALL" ? "All actions" : action}
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={() => void loadLogs()}
          className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-border px-2.5 text-xs text-muted-foreground hover:bg-surface-muted hover:text-foreground"
        >
          <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>Refresh</span>
        </button>
      </div>

      {error && <p className="text-xs text-red-400">{error}</p>}

      {loading ? (
        <p className="py-8 text-center text-xs text-muted-foreground">Loading audit trail…</p>
      ) : visibleLogs.length === 0 ? (
        <p className="py-8 text-center text-xs text-muted-foreground">
          {normalizedQuery ? `No audit events match "${searchQuery}".` : "No audit events found."}
        </p>
      ) : (
        <div className="space-y-2">
          {visibleLogs.map((entry) => (
            <div
              key={entry.id}
              className="rounded-xl border border-border bg-background/60 p-3.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-md bg-surface-muted px-2 py-0.5 font-mono text-[10px] font-semibold text-foreground">
                    {entry.action}
                  </span>
                  <span className="text-xs font-medium text-foreground">
                    {entry.actor.name}
                  </span>
                  <span className="text-[11px] text-accent">{entry.actorRole}</span>
                </div>
                <span className="text-[11px] tabular-nums text-muted-foreground">
                  {new Date(entry.createdAt).toLocaleString()}
                </span>
              </div>

              <p className="mt-1 text-[11px] text-muted-foreground">
                Target: <span className="text-foreground">{entry.targetType}</span>
                {entry.targetId ? (
                  <>
                    {" "}
                    (<code className="font-mono text-foreground">{entry.targetId}</code>)
                  </>
                ) : null}
              </p>

              {entry.metaJson && Object.keys(entry.metaJson).length > 0 && (
                <p className="mt-1 truncate font-mono text-[10px] text-muted-foreground">
                  {JSON.stringify(entry.metaJson)}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
