"use client";

import { useCallback, useEffect, useState } from "react";
import { Ban, Check, RefreshCw, X } from "lucide-react";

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
}

type StatusFilter = "OPEN" | "RESOLVED" | "DISMISSED" | "ALL";

export function ReportsTab({ searchQuery = "" }: { searchQuery?: string }) {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("OPEN");
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [banHours, setBanHours] = useState<number>(24);

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const query = statusFilter === "ALL" ? "" : `?status=${statusFilter}`;
      const res = await fetch(`/api/mod/reports${query}`, {
        credentials: "include",
      });
      if (!res.ok) {
        throw new Error("Failed to load reports.");
      }
      const data = (await res.json()) as { reports: ReportItem[] };
      setReports(data.reports ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load reports.");
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    let cancelled = false;
    const query = statusFilter === "ALL" ? "" : `?status=${statusFilter}`;
    fetch(`/api/mod/reports${query}`, { credentials: "include" })
      .then(async (res) => {
        if (!res.ok) throw new Error("Failed to load reports.");
  return (await res.json()) as { reports: ReportItem[] };
      })
      .then((data) => {
        if (!cancelled) {
          setReports(data.reports ?? []);
          setError(null);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load reports.");
          setLoading(false);
        }
      });

  return () => {
      cancelled = true;
    };
  }, [statusFilter]);

  async function handleAction(
    report: ReportItem,
    status: "RESOLVED" | "DISMISSED",
    banDevice: boolean
  ) {
    setBusyId(report.id);
    setError(null);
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
      if (!res.ok) {
        throw new Error("Unable to update report.");
      }
      await loadReports();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update report.");
    } finally {
      setBusyId(null);
    }
  }

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const visibleReports = normalizedQuery
    ? reports.filter((report) => {
        const snapshotText = Array.isArray(report.snapshotJson)
          ? report.snapshotJson.map((m) => m.text ?? "").join(" ")
          : "";
        return (
          report.reason.toLowerCase().includes(normalizedQuery) ||
          report.reportedId.toLowerCase().includes(normalizedQuery) ||
          report.reporterId.toLowerCase().includes(normalizedQuery) ||
          snapshotText.toLowerCase().includes(normalizedQuery)
        );
      })
    : reports;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {(["OPEN", "RESOLVED", "DISMISSED", "ALL"] as StatusFilter[]).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`h-8 cursor-pointer rounded-full px-3 text-xs font-medium transition-colors ${
                statusFilter === status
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
              onChange={(e) => setBanHours(Number(e.target.value))}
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
            onClick={() => void loadReports()}
            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-border px-2.5 text-xs text-muted-foreground hover:bg-surface-muted hover:text-foreground"
          >
            <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {error && <p className="text-xs text-red-400">{error}</p>}

      {loading ? (
        <p className="py-8 text-center text-xs text-muted-foreground">Loading reports…</p>
      ) : visibleReports.length === 0 ? (
        <p className="py-8 text-center text-xs text-muted-foreground">
          {normalizedQuery
            ? `No reports match "${searchQuery}".`
            : `No ${statusFilter === "ALL" ? "" : statusFilter.toLowerCase()} reports found.`}
        </p>
      ) : (
        <div className="space-y-3">
          {visibleReports.map((report) => {
            const snapshot = Array.isArray(report.snapshotJson) ? report.snapshotJson : [];
            const expanded = expandedId === report.id;
            const busy = busyId === report.id;

  return (
              <div
                key={report.id}
                className="rounded-xl border border-border bg-background/60 p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          report.status === "OPEN"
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
                            className={`font-semibold ${
                              msg.sender === "stranger" ? "text-red-400" : "text-accent"
                            }`}
                          >
                            {msg.sender === "stranger" ? "Reported" : "Reporter"}:
                          </span>{" "}
                          <span className="text-foreground break-words">{msg.text}</span>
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
                      onClick={() => void handleAction(report, "RESOLVED", true)}
                      className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg bg-red-500 px-3 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
                    >
                      <Ban className="size-3.5" />
                      <span>Resolve &amp; Ban</span>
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
    </div>
  );
}
