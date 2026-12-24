"use client";

import { useState } from "react";
import { Ban, Check, ChevronLeft, ChevronRight, RefreshCw, X } from "lucide-react";
import {
  useDebouncedValue,
  useInlineConfirm,
  useStaffResource,
} from "@/hooks/useStaffResource";

interface SnapshotMessage {
  sender?: "me" | "stranger" | string;
  text?: string;
  sentAt?: string;
}

interface ReportItem {
  id: string;
  reporterId: string;
  reportedId: string;
  reason: string;
  snapshotJson: SnapshotMessage[];
  status: "OPEN" | "RESOLVED" | "DISMISSED";
  createdAt: string;
  resolvedAt: string | null;
  reviewedBy?: {
    name: string;
    email: string;
  } | null;
}

interface ReportsResponse {
  reports: ReportItem[];
  total: number;
  hasMore: boolean;
}

type StatusFilter = "OPEN" | "RESOLVED" | "DISMISSED" | "ALL";

const PAGE_SIZE = 20;

interface ReportsTabProps {
  searchQuery?: string;
  refreshToken?: number;
  onMutated?: () => void;
}

function formatBanDuration(hours: number): string {
  if (hours <= 0) return "perm";
  if (hours >= 24 && hours % 24 === 0) return `${hours / 24}d`;
  return `${hours}h`;
}

export function ReportsTab({
  searchQuery = "",
  refreshToken = 0,
  onMutated,
}: ReportsTabProps) {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("OPEN");
  const [pagination, setPagination] = useState<{ key: string; offset: number }>({
    key: "OPEN::",
    offset: 0,
  });
  const [busyId, setBusyId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [banHours, setBanHours] = useState<number>(24);
  const [actionError, setActionError] = useState<string | null>(null);

  const debouncedQuery = useDebouncedValue(searchQuery.trim(), 250);
  const confirm = useInlineConfirm(4000);

  const filterKey = `${statusFilter}::${debouncedQuery}`;
  const offset = pagination.key === filterKey ? pagination.offset : 0;

  const setOffset = (updater: (prev: number) => number) => {
    setPagination((curr) => {
      const prevOffset = curr.key === filterKey ? curr.offset : 0;
      return { key: filterKey, offset: updater(prevOffset) };
    });
  };

  const params = new URLSearchParams();
  if (statusFilter !== "ALL") params.set("status", statusFilter);
  if (debouncedQuery) params.set("q", debouncedQuery);
  params.set("limit", String(PAGE_SIZE));
  params.set("offset", String(offset));

  const { data, loading, error, reload } = useStaffResource<ReportsResponse>({
    url: `/api/mod/reports?${params.toString()}`,
    refreshToken,
    errorMessage: "Failed to load reports.",
  });

  const reports = data?.reports ?? [];
  const total = data?.total ?? 0;
  const hasMore = data?.hasMore ?? false;
  const displayError = actionError ?? error;

  async function handleAction(
    report: ReportItem,
    status: "RESOLVED" | "DISMISSED",
    banDevice: boolean
  ) {
    setBusyId(report.id);
    setActionError(null);
    confirm.clearConfirm();
    try {
      const res = await fetch(`/api/mod/reports/${report.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          status,
          banDevice,
          ...(banDevice
            ? {
              banReason: `Banned from report: ${report.reason}`,
              banDurationHours: banHours > 0 ? banHours : null,
            }
            : {}),
        }),
      });

      if (res.status === 409) {
        setActionError("This report was already reviewed by another moderator.");
        reload();
        onMutated?.();
        return;
      }

      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error || "Unable to update report.");
      }

      reload();
      onMutated?.();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Unable to update report.");
    } finally {
      setBusyId(null);
    }
  }

  function handleBanClick(report: ReportItem) {
    const key = `ban:${report.id}`;
    if (!confirm.isArmed(key)) {
      confirm.armConfirm(key);
      return;
    }
    void handleAction(report, "RESOLVED", true);
  }

  const rangeStart = total === 0 ? 0 : offset + 1;
  const rangeEnd = offset + reports.length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {(["OPEN", "RESOLVED", "DISMISSED", "ALL"] as StatusFilter[]).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => {
                setStatusFilter(status);
                confirm.clearConfirm();
              }}
              className={`h-8 cursor-pointer rounded-full px-3 text-xs font-medium transition-colors ${statusFilter === status
                ? "bg-accent text-accent-foreground"
                : "border border-border text-muted-foreground hover:bg-surface-muted hover:text-foreground"
                }`}
            >
              {status}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <label className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <span>Ban duration</span>
            <select
              value={banHours}
              onChange={(e) => {
                setBanHours(Number(e.target.value));
                confirm.clearConfirm();
              }}
              className="h-8 rounded-lg border border-border bg-background px-2 text-xs text-foreground"
            >
              <option value={1}>1h</option>
              <option value={24}>24h</option>
              <option value={168}>7d</option>
              <option value={720}>30d</option>
              <option value={0}>Permanent</option>
            </select>
          </label>
          <button
            type="button"
            onClick={reload}
            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-border px-2.5 text-xs text-muted-foreground hover:bg-surface-muted hover:text-foreground"
          >
            <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {displayError && <p className="text-xs text-red-400">{displayError}</p>}

      {loading && reports.length === 0 ? (
        <p className="py-8 text-center text-xs text-muted-foreground">Loading reports…</p>
      ) : reports.length === 0 ? (
        <p className="py-8 text-center text-xs text-muted-foreground">
          {debouncedQuery
            ? `No reports match "${debouncedQuery}".`
            : `No ${statusFilter === "ALL" ? "" : statusFilter.toLowerCase()} reports found.`}
        </p>
      ) : (
        <div className="space-y-3">
          {reports.map((report) => {
            const snapshot = Array.isArray(report.snapshotJson) ? report.snapshotJson : [];
            const expanded = expandedId === report.id;
            const busy = busyId === report.id;
            const banArmed = confirm.isArmed(`ban:${report.id}`);

            return (
              <div
                key={report.id}
                className="rounded-xl border border-border bg-background/60 p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${report.status === "OPEN"
                          ? "bg-amber-500/15 text-amber-400"
                          : report.status === "RESOLVED"
                            ? "bg-accent/15 text-accent"
                            : "bg-surface-muted text-muted-foreground"
                          }`}
                      >
                        {report.status}
                      </span>
                      <span className="text-xs font-semibold text-foreground">
                        {report.reason}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      Reported device:{" "}
                      <code className="font-mono text-foreground">{report.reportedId}</code> ·{" "}
                      {new Date(report.createdAt).toLocaleString()}
                    </p>
                    {report.status !== "OPEN" && (report.reviewedBy || report.resolvedAt) && (
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        Reviewed
                        {report.reviewedBy ? (
                          <>
                            {" "}
                            by <span className="font-medium text-foreground">{report.reviewedBy.name}</span>
                          </>
                        ) : null}
                        {report.resolvedAt
                          ? ` on ${new Date(report.resolvedAt).toLocaleString()}`
                          : null}
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setExpandedId(expanded ? null : report.id)}
                    className="h-7 cursor-pointer rounded-lg border border-border px-2.5 text-[11px] font-medium text-foreground hover:bg-surface-muted"
                  >
                    {expanded ? "Hide snapshot" : `View snapshot (${snapshot.length})`}
                  </button>
                </div>

                {expanded && (
                  <div className="mt-3 max-h-60 space-y-1.5 overflow-y-auto rounded-lg border border-border bg-surface p-3">
                    {snapshot.length === 0 ? (
                      <p className="text-xs text-muted-foreground">No messages attached.</p>
                    ) : (
                      snapshot.map((msg, idx) => (
                        <div key={idx} className="text-xs">
                          <span
                            className={`font-semibold ${msg.sender === "stranger" ? "text-red-400" : "text-accent"
                              }`}
                          >
                            {msg.sender === "stranger" ? "Reported" : "Reporter"}:
                          </span>{" "}
                          <span className="break-words text-foreground">{msg.text}</span>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {report.status === "OPEN" && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleBanClick(report)}
                      className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-xs font-semibold text-white transition-colors hover:opacity-90 disabled:opacity-50 ${banArmed ? "bg-red-600 ring-2 ring-red-400/50" : "bg-red-500"
                        }`}
                    >
                      <Ban className="size-3.5" />
                      <span>
                        {banArmed
                          ? `Confirm ${formatBanDuration(banHours)} ban?`
                          : "Resolve & Ban"}
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleAction(report, "RESOLVED", false)}
                      className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg bg-accent px-3 text-xs font-semibold text-accent-foreground hover:opacity-90 disabled:opacity-50"
                    >
                      <Check className="size-3.5" />
                      <span>Resolve</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleAction(report, "DISMISSED", false)}
                      className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-border px-3 text-xs font-medium text-muted-foreground hover:bg-surface-muted hover:text-foreground disabled:opacity-50"
                    >
                      <X className="size-3.5" />
                      <span>Dismiss</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })}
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
