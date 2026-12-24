"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight, RefreshCw } from "lucide-react";
import { useDebouncedValue, useStaffResource } from "@/hooks/useStaffResource";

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

interface AuditLogsResponse {
  logs: AuditLogEntry[];
  total: number;
  hasMore: boolean;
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

const PAGE_SIZE = 25;

interface AuditLogTabProps {
  searchQuery?: string;
  refreshToken?: number;
}

export function AuditLogTab({
  searchQuery = "",
  refreshToken = 0,
}: AuditLogTabProps) {
  const [actionFilter, setActionFilter] = useState<string>("ALL");
  const [pagination, setPagination] = useState<{ key: string; offset: number }>({
    key: "ALL::",
    offset: 0,
  });

  const debouncedQuery = useDebouncedValue(searchQuery.trim(), 250);
  const filterKey = `${actionFilter}::${debouncedQuery}`;
  const offset = pagination.key === filterKey ? pagination.offset : 0;

  const setOffset = (updater: (prev: number) => number) => {
    setPagination((curr) => {
      const prevOffset = curr.key === filterKey ? curr.offset : 0;
      return { key: filterKey, offset: updater(prevOffset) };
    });
  };

  const params = new URLSearchParams();
  if (actionFilter !== "ALL") params.set("action", actionFilter);
  if (debouncedQuery) params.set("q", debouncedQuery);
  params.set("limit", String(PAGE_SIZE));
  params.set("offset", String(offset));

  const { data, loading, error, reload } = useStaffResource<AuditLogsResponse>({
    url: `/api/admin/audit-logs?${params.toString()}`,
    refreshToken,
    errorMessage: "Failed to load audit logs.",
  });

  const logs = data?.logs ?? [];
  const total = data?.total ?? 0;
  const hasMore = data?.hasMore ?? false;
  const rangeStart = total === 0 ? 0 : offset + 1;
  const rangeEnd = offset + logs.length;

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
          onClick={reload}
          className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-border px-2.5 text-xs text-muted-foreground hover:bg-surface-muted hover:text-foreground"
        >
          <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>Refresh</span>
        </button>
      </div>

      {error && <p className="text-xs text-red-400">{error}</p>}

      {loading && logs.length === 0 ? (
        <p className="py-8 text-center text-xs text-muted-foreground">Loading audit trail…</p>
      ) : logs.length === 0 ? (
        <p className="py-8 text-center text-xs text-muted-foreground">
          {debouncedQuery ? `No audit events match "${debouncedQuery}".` : "No audit events found."}
        </p>
      ) : (
        <div className="space-y-2">
          {logs.map((entry) => (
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

      {/* Pagination Bar */}
      {total > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-xs text-muted-foreground">
          <span className="tabular-nums">
            Showing {rangeStart}–{rangeEnd} of {total}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={offset === 0 || loading}
              onClick={() => setOffset((prev) => Math.max(0, prev - PAGE_SIZE))}
              className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-border px-2.5 text-xs font-medium text-foreground hover:bg-surface-muted disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft className="size-3.5" />
              <span>Previous</span>
            </button>
            <button
              type="button"
              disabled={!hasMore || loading}
              onClick={() => setOffset((prev) => prev + PAGE_SIZE)}
              className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-border px-2.5 text-xs font-medium text-foreground hover:bg-surface-muted disabled:cursor-not-allowed disabled:opacity-40"
            >
              <span>Next</span>
              <ChevronRight className="size-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
