"use client";

import { useState } from "react";
import { ArrowRight, RefreshCw } from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export interface RecentReportItem {
  id: string;
  reason: string;
  status: "OPEN" | "RESOLVED" | "DISMISSED";
  reportedId: string;
  createdAt: string;
}

export interface ModStatsResponse {
  live: {
    onlineCount: number;
    queueSize: number;
    activeRooms: number;
  };
  openReports: number;
  activeBans: number;
  enabledFilters: number;
  disabledFilters?: number;
  totalFriendships: number;
  analytics?: {
    trend: Array<{
      date: string;
      label: string;
      devices: number;
      reports: number;
    }>;
    reportStatus: {
      open: number;
      resolved: number;
      dismissed: number;
    };
    recentReports: RecentReportItem[];
    recentOpenReports?: RecentReportItem[];
  };
}

interface StatsTabProps {
  stats: ModStatsResponse | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onNavigateReports: () => void;
}

const TEAL = "#5bc0be";
const AMBER = "#f59e0b";
const SLATE = "#64748b";
const RED = "#f87171";

function ChartTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ name?: string; value?: number; color?: string }>;
  label?: string;
}) {
  if (!active || !payload || payload.length === 0) return null;

  return (
    <div className="whispr-pop-in rounded-xl border border-border/80 bg-surface/92 px-3 py-2 text-xs shadow-[0_10px_28px_rgba(0,0,0,0.24)] backdrop-blur-md">
      {label && <p className="mb-1.5 font-medium text-foreground">{label}</p>}
      <div className="space-y-1">
        {payload.map((entry, idx) => (
          <div key={idx} className="flex items-center justify-between gap-5">
            <span className="inline-flex items-center gap-1.5 text-muted-foreground">
              <span
                className="size-2 rounded-full"
                style={{ backgroundColor: entry.color || TEAL }}
                aria-hidden="true"
              />
              {entry.name}
            </span>
            <span className="font-semibold tabular-nums text-foreground">
              {entry.value ?? 0}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function StatsSkeleton() {
  return (
    <div className="space-y-5 animate-pulse">
      <div className="grid grid-cols-2 divide-y divide-border rounded-xl border border-border bg-surface lg:grid-cols-4 lg:divide-x lg:divide-y-0">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="p-4">
            <div className="h-3 w-20 rounded bg-surface-muted" />
            <div className="mt-2.5 h-7 w-14 rounded bg-surface-muted" />
            <div className="mt-2 h-2.5 w-24 rounded bg-surface-muted" />
          </div>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="h-72 rounded-xl border border-border bg-surface lg:col-span-2" />
        <div className="h-72 rounded-xl border border-border bg-surface" />
      </div>
    </div>
  );
}

export function StatsTab({
  stats,
  loading,
  error,
  onRetry,
  onNavigateReports,
}: StatsTabProps) {
  const [hoveredSlice, setHoveredSlice] = useState<string | null>(null);
  const [hoveredBar, setHoveredBar] = useState<number | null>(null);

  if (!stats && loading) {
    return <StatsSkeleton />;
  }

  if (error && !stats) {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-border bg-surface py-12 text-center">
        <p className="text-sm font-medium text-red-400">{error}</p>
        <button
          type="button"
          onClick={onRetry}
          className="mt-3 inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-border px-3 text-xs font-medium text-foreground hover:bg-surface-muted"
        >
          <RefreshCw className="size-3.5" />
          Try again
        </button>
      </div>
    );
  }

  if (!stats) return null;

  const trend = stats.analytics?.trend ?? [];
  const statusData = stats.analytics
    ? [
        { name: "Open", value: stats.analytics.reportStatus.open, color: AMBER },
        { name: "Resolved", value: stats.analytics.reportStatus.resolved, color: TEAL },
        { name: "Dismissed", value: stats.analytics.reportStatus.dismissed, color: SLATE },
      ].filter((item) => item.value > 0)
    : [];

  const totalReports = stats.analytics
    ? stats.analytics.reportStatus.open +
      stats.analytics.reportStatus.resolved +
      stats.analytics.reportStatus.dismissed
    : stats.openReports;

  const concurrencyData = [
    { name: "Online", value: stats.live.onlineCount, fill: TEAL },
    { name: "Random rooms", value: stats.live.activeRooms, fill: "#38bdf8" },
    { name: "Queued", value: stats.live.queueSize, fill: AMBER },
  ];

  const recentReports = stats.analytics?.recentReports ?? [];
  const disabledFilters = stats.disabledFilters ?? 0;

  return (
    <div className="space-y-5">
      {error && (
        <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-400">
          {error}
        </p>
      )}

      {/* Restrained hairline KPI strip (no card soup) */}
      <div className="grid grid-cols-2 divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface lg:grid-cols-4 lg:divide-x lg:divide-y-0">
        <div className="p-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Online now</span>
            <span className="whispr-pulse size-2 rounded-full bg-accent" aria-hidden="true" />
          </div>
          <p className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums text-foreground">
            {stats.live.onlineCount}
          </p>
          <p className="mt-1 text-[11px] tabular-nums text-muted-foreground">
            {stats.live.activeRooms} random rooms · {stats.live.queueSize} queued
          </p>
        </div>

        <div className="border-l border-border p-4 lg:border-l-0">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Open reports</span>
            {stats.openReports > 0 && (
              <span className="size-2 rounded-full bg-amber-400" aria-hidden="true" />
            )}
          </div>
          <p
            className={`mt-1.5 text-2xl font-semibold tracking-tight tabular-nums ${
              stats.openReports > 0 ? "text-amber-400" : "text-foreground"
            }`}
          >
            {stats.openReports}
          </p>
          <p className="mt-1 text-[11px] tabular-nums text-muted-foreground">
            {totalReports} total filed
          </p>
        </div>

        <div className="p-4">
          <p className="text-xs text-muted-foreground">Active bans</p>
          <p className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums text-foreground">
            {stats.activeBans}
          </p>
          <p className="mt-1 text-[11px] tabular-nums text-muted-foreground">
            {stats.enabledFilters} filter rules active
          </p>
        </div>

        <div className="border-l border-border p-4 lg:border-l-0">
          <p className="text-xs text-muted-foreground">Mutual friendships</p>
          <p className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums text-foreground">
            {stats.totalFriendships}
          </p>
          <p className="mt-1 text-[11px] text-muted-foreground">
            Anonymous device pairs
          </p>
        </div>
      </div>

      {/* Primary Charts Row */}
      <div className="grid gap-4 lg:grid-cols-3">
        {/* 7-day Area Chart */}
        <div className="rounded-xl border border-border bg-surface p-4 lg:col-span-2">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-foreground">7-Day Activity</h3>
              <p className="text-xs text-muted-foreground">
                New anonymous devices and submitted reports per day (UTC)
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full" style={{ backgroundColor: TEAL }} />
                New devices
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full" style={{ backgroundColor: AMBER }} />
                Reports
              </span>
            </div>
          </div>

          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trend} margin={{ top: 6, right: 8, left: -24, bottom: 0 }}>
                <defs>
                  <linearGradient id="whisprDevicesFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={TEAL} stopOpacity={0.26} />
                    <stop offset="100%" stopColor={TEAL} stopOpacity={0.0} />
                  </linearGradient>
                  <linearGradient id="whisprReportsFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={AMBER} stopOpacity={0.2} />
                    <stop offset="100%" stopColor={AMBER} stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  stroke="currentColor"
                  strokeOpacity={0.06}
                  vertical={false}
                />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                  axisLine={false}
                  tickLine={false}
                  dy={4}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  content={<ChartTooltip />}
                  cursor={{
                    stroke: "var(--muted-foreground)",
                    strokeOpacity: 0.22,
                    strokeWidth: 1,
                    strokeDasharray: "3 3",
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="devices"
                  name="New devices"
                  stroke={TEAL}
                  strokeWidth={2.2}
                  strokeLinecap="round"
                  fill="url(#whisprDevicesFill)"
                  animationDuration={650}
                  animationEasing="ease-out"
                  activeDot={{
                    r: 4.5,
                    fill: TEAL,
                    stroke: TEAL,
                    strokeOpacity: 0.24,
                    strokeWidth: 7,
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="reports"
                  name="Reports"
                  stroke={AMBER}
                  strokeWidth={2.2}
                  strokeLinecap="round"
                  fill="url(#whisprReportsFill)"
                  animationDuration={650}
                  animationEasing="ease-out"
                  activeDot={{
                    r: 4.5,
                    fill: AMBER,
                    stroke: AMBER,
                    strokeOpacity: 0.24,
                    strokeWidth: 7,
                  }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Report Status Donut */}
        <div className="flex flex-col rounded-xl border border-border bg-surface p-4">
          <h3 className="text-sm font-semibold text-foreground">Report Breakdown</h3>
          <p className="text-xs text-muted-foreground">Status across all filed reports</p>

          {statusData.length === 0 ? (
            <div className="flex flex-1 items-center justify-center py-10 text-center text-xs text-muted-foreground">
              No reports filed yet.
            </div>
          ) : (
            <div className="mt-2 flex flex-1 flex-col items-center justify-center">
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={statusData}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={48}
                      outerRadius={70}
                      paddingAngle={4}
                      cornerRadius={6}
                      stroke="none"
                      animationDuration={650}
                      animationEasing="ease-out"
                      onMouseEnter={(_, index) => setHoveredSlice(statusData[index]?.name ?? null)}
                      onMouseLeave={() => setHoveredSlice(null)}
                    >
                      {statusData.map((entry) => {
                        const dimmed = hoveredSlice !== null && hoveredSlice !== entry.name;
                        return (
                          <Cell
                            key={entry.name}
                            fill={entry.color}
                            fillOpacity={dimmed ? 0.32 : 1}
                            style={{ transition: "fill-opacity 180ms ease" }}
                          />
                        );
                      })}
                    </Pie>
                    <Tooltip content={<ChartTooltip />} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-2 flex w-full justify-center gap-3 text-[11px]">
                {statusData.map((entry) => {
                  const active = hoveredSlice === null || hoveredSlice === entry.name;
                  return (
                    <button
                      key={entry.name}
                      type="button"
                      onMouseEnter={() => setHoveredSlice(entry.name)}
                      onMouseLeave={() => setHoveredSlice(null)}
                      onFocus={() => setHoveredSlice(entry.name)}
                      onBlur={() => setHoveredSlice(null)}
                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-1.5 py-0.5 text-muted-foreground transition-opacity ${
                        active ? "opacity-100" : "opacity-45"
                      }`}
                    >
                      <span
                        className="size-2 rounded-full"
                        style={{ backgroundColor: entry.color }}
                      />
                      <span>{entry.name}</span>
                      <span className="font-semibold tabular-nums text-foreground">
                        {entry.value}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Secondary Row: Live Concurrency Bar + Recent Reports */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="flex flex-col rounded-xl border border-border bg-surface p-4">
          <h3 className="text-sm font-semibold text-foreground">Live Concurrency</h3>
          <p className="mb-4 text-xs text-muted-foreground">
            Real-time sockets and random-chat matchmaking (friend DMs excluded)
          </p>

          <div className="h-44 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={concurrencyData}
                margin={{ top: 4, right: 8, left: -24, bottom: 0 }}
                onMouseLeave={() => setHoveredBar(null)}
              >
                <CartesianGrid stroke="currentColor" strokeOpacity={0.06} vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                  axisLine={false}
                  tickLine={false}
                  dy={4}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  content={<ChartTooltip />}
                  cursor={{ fill: "var(--accent)", fillOpacity: 0.06, radius: 10 }}
                />
                <Bar
                  dataKey="value"
                  name="Count"
                  radius={[8, 8, 2, 2]}
                  maxBarSize={48}
                  animationDuration={650}
                  animationEasing="ease-out"
                  onMouseEnter={(_, index) => setHoveredBar(index)}
                  onMouseLeave={() => setHoveredBar(null)}
                >
                  {concurrencyData.map((entry, idx) => {
                    const dimmed = hoveredBar !== null && hoveredBar !== idx;
                    return (
                      <Cell
                        key={entry.name}
                        fill={entry.fill}
                        fillOpacity={dimmed ? 0.35 : 0.92}
                        style={{ transition: "fill-opacity 180ms ease" }}
                      />
                    );
                  })}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-[11px] text-muted-foreground">
            <span>
              Moderation rules:{" "}
              <strong className="font-semibold tabular-nums text-foreground">
                {stats.enabledFilters}
              </strong>{" "}
              enabled
              {disabledFilters > 0 ? (
                <>
                  {" "}
                  ·{" "}
                  <strong className="font-semibold tabular-nums text-foreground">
                    {disabledFilters}
                  </strong>{" "}
                  disabled
                </>
              ) : null}
            </span>
            <span className="tabular-nums">
              <strong className="font-semibold text-foreground">{stats.activeBans}</strong> active
              bans
            </span>
          </div>
        </div>

        {/* Recent Reports List */}
        <div className="flex flex-col rounded-xl border border-border bg-surface">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <h3 className="text-sm font-semibold text-foreground">Recent Reports</h3>
            <button
              type="button"
              onClick={onNavigateReports}
              className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-accent transition-opacity hover:opacity-80"
            >
              <span>View all</span>
              <ArrowRight className="size-3.5" />
            </button>
          </div>

          {recentReports.length === 0 ? (
            <div className="flex flex-1 items-center justify-center p-8 text-xs text-muted-foreground">
              Queue is clear — no recent reports.
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {recentReports.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={onNavigateReports}
                    className="flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors hover:bg-surface-muted"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-foreground">
                        {item.reason}
                      </p>
                      <p className="mt-0.5 truncate font-mono text-[10px] text-muted-foreground">
                        {item.reportedId}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span
                        className="size-2 rounded-full"
                        style={{
                          backgroundColor:
                            item.status === "OPEN"
                              ? AMBER
                              : item.status === "RESOLVED"
                                ? TEAL
                                : RED,
                        }}
                        aria-hidden="true"
                      />
                      <span className="text-[11px] tabular-nums text-muted-foreground">
                        {new Date(item.createdAt).toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric",
                          timeZone: "UTC",
                        })}{" "}
                        UTC
                      </span>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
