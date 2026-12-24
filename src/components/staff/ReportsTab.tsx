"use client";

import { useState } from "react";
import {
  Ban,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  X,
} from "lucide-react";
import {
  useDebouncedValue,
  useInlineConfirm,
  useStaffResource,
} from "@/hooks/useStaffResource";
import { CopyableDeviceId, formatRelativeTime } from "./StaffRowHelpers";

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

      setExpandedId((prev) => (prev === report.id ? null : prev));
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
      {/* Calm single-row filter bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-surface-muted/70 p-0.5">
          {(["OPEN", "RESOLVED", "DISMISSED", "ALL"] as StatusFilter[]).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => {
                setStatusFilter(status);
                setExpandedId(null);
                confirm.clearConfirm();
              }}
              className={`h-7 cursor-pointer rounded-md px-2.5 text-xs font-medium transition-colors ${
                statusFilter === status
                  ? "bg-surface text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {status.charAt(0) + status.slice(1).toLowerCase()}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={reload}
          className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-xs text-muted-foreground transition-colors hover:bg-surface-muted hover:text-foreground"
        >
          <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>Refresh</span>
        </button>
      </div>

      {displayError && <p className="text-xs text-red-400">{displayError}</p>}

      {loading && reports.length === 0 ? (
        <p className="py-10 text-center text-xs text-muted-foreground">Loading reports…</p>
      ) : reports.length === 0 ? (
        <p className="py-10 text-center text-xs text-muted-foreground">
          {debouncedQuery
            ? `No reports match "${debouncedQuery}".`
            : `No ${statusFilter === "ALL" ? "" : statusFilter.toLowerCase()} reports found.`}
        </p>
      ) : (
        <div className="divide-y divide-border border-t border-border">
          {reports.map((report) => {
            const snapshot = Array.isArray(report.snapshotJson) ? report.snapshotJson : [];
            const expanded = expandedId === report.id;
            const busy = busyId === report.id;
            const banArmed = confirm.isArmed(`ban:${report.id}`);
            const dotColor =
              report.status === "OPEN"
                ? "bg-amber-400"
                : report.status === "RESOLVED"
                  ? "bg-accent"
                  : "bg-slate-400";

            return (
              <div key={report.id} className="transition-colors">
                {/* Clean single-line summary row */}
                <div
                  className={`flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3 transition-colors ${
                    expanded ? "" : "hover:bg-surface-muted/40"
                  }`}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <span
                      className={`size-2 shrink-0 rounded-full ${dotColor}`}
                      title={report.status}
                      aria-label={report.status}
                    />
                    <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-0.5">
                      <span className="truncate text-sm font-medium text-foreground">
                        {report.reason}
                      </span>
                      <CopyableDeviceId id={report.reportedId} />
                      <span
                        title={new Date(report.createdAt).toLocaleString()}
                        className="text-[11px] tabular-nums text-muted-foreground"
                      >
                        {formatRelativeTime(report.createdAt)}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setExpandedId(expanded ? null : report.id);
                      confirm.clearConfirm();
                    }}
                    aria-expanded={expanded}
                    className="inline-flex h-7 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-surface-muted hover:text-foreground"
                  >
                    <span>
                      {report.status === "OPEN" ? "Review" : "Details"}
                      {snapshot.length > 0 ? ` (${snapshot.length})` : ""}
                    </span>
                    <ChevronDown
                      className={`size-3.5 transition-transform duration-150 ${
                        expanded ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                </div>

                {/* Soft expanded review drawer */}
                {expanded && (
                  <div className="mb-3 space-y-3 rounded-xl bg-surface-muted/45 p-3.5">
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        Reported: <CopyableDeviceId id={report.reportedId} full />
                      </span>
                      <span className="inline-flex items-center gap-1">
                        Reporter: <CopyableDeviceId id={report.reporterId} />
                      </span>
                      <span>{new Date(report.createdAt).toLocaleString()}</span>
                    </div>

                    {report.status !== "OPEN" && (report.reviewedBy || report.resolvedAt) && (
                      <p className="text-[11px] text-muted-foreground">
                        {report.status}
                        {report.reviewedBy ? (
                          <>
                            {" "}
                            by{" "}
                            <span className="font-medium text-foreground">
                              {report.reviewedBy.name}
                            </span>
                          </>
                        ) : null}
                        {report.resolvedAt
                          ? ` · ${new Date(report.resolvedAt).toLocaleString()}`
                          : null}
                      </p>
                    )}

                    <div className="max-h-56 space-y-1.5 overflow-y-auto rounded-lg bg-surface/80 p-3">
                      {snapshot.length === 0 ? (
                        <p className="text-xs text-muted-foreground">No messages attached.</p>
                      ) : (
                        snapshot.map((msg, idx) => (
                          <div key={idx} className="text-xs leading-relaxed">
                            <span
                              className={`font-semibold ${
                                msg.sender === "stranger" ? "text-red-400" : "text-accent"
                              }`}
                            >
                              {msg.sender === "stranger" ? "Reported" : "Reporter"}:
                            </span>{" "}
                            <span className="break-words text-foreground">{msg.text}</span>
                          </div>
                        ))
                      )}
                    </div>

                    {report.status === "OPEN" && (
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleBanClick(report)}
                            className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-xs font-semibold text-white transition-colors hover:opacity-90 disabled:opacity-50 ${
                              banArmed ? "bg-red-600 ring-2 ring-red-400/50" : "bg-red-500"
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
                            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-xs font-medium text-muted-foreground transition-colors hover:bg-surface hover:text-foreground disabled:opacity-50"
                          >
                            <X className="size-3.5" />
                            <span>Dismiss</span>
                          </button>
                        </div>

                        <label className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                          <span>Ban for</span>
                          <select
                            value={banHours}
                            onChange={(e) => {
                              setBanHours(Number(e.target.value));
                              confirm.clearConfirm();
                            }}
                            className="h-8 rounded-lg border border-border bg-surface px-2 text-xs text-foreground"
                          >
                            <option value={1}>1h</option>
                            <option value={24}>24h</option>
                            <option value={168}>7d</option>
                            <option value={720}>30d</option>
                            <option value={0}>Permanent</option>
                          </select>
                        </label>
                      </div>
                    )}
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
              className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-surface-muted disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft className="size-3.5" />
              <span>Previous</span>
            </button>
            <button
              type="button"
              disabled={!hasMore || loading}
              onClick={() => setOffset((prev) => prev + PAGE_SIZE)}
              className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-surface-muted disabled:cursor-not-allowed disabled:opacity-40"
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
