"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Ban,
  Bell,
  Check,
  CheckCheck,
  Filter,
  Flag,
  LayoutDashboard,
  LogOut,
  Menu,
  RefreshCw,
  ScrollText,
  Search,
  Users,
  X,
} from "lucide-react";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { WhisprMark } from "@/components/layout/WhisprMark";
import { AuditLogTab } from "./AuditLogTab";
import { BansTab } from "./BansTab";
import { FiltersTab } from "./FiltersTab";
import { ReportsTab } from "./ReportsTab";
import { StaffRolesTab } from "./StaffRolesTab";
import { StatsTab, type ModStatsResponse } from "./StatsTab";

export interface StaffSessionUser {
  id: string;
  name: string;
  email: string;
  role: "ADMIN" | "MODERATOR";
}

type StaffTab = "stats" | "reports" | "bans" | "filters" | "staff" | "audit";

interface StaffShellProps {
  user: StaffSessionUser;
}

interface NavItem {
  id: StaffTab;
  label: string;
  searchPlaceholder: string;
  icon: typeof LayoutDashboard;
}

const MONITOR_NAV: NavItem[] = [
  { id: "stats", label: "Overview", searchPlaceholder: "Search reports & jump to tab…", icon: LayoutDashboard },
  { id: "reports", label: "Reports", searchPlaceholder: "Search reason, device ID, or message…", icon: Flag },
  { id: "bans", label: "Bans", searchPlaceholder: "Search banned device ID or reason…", icon: Ban },
  { id: "filters", label: "Filters", searchPlaceholder: "Search word, regex, or type…", icon: Filter },
];

const ADMIN_NAV: NavItem[] = [
  { id: "staff", label: "Staff & Roles", searchPlaceholder: "Search name, email, or role…", icon: Users },
  { id: "audit", label: "Audit Log", searchPlaceholder: "Search action, actor, or target…", icon: ScrollText },
];

export function StaffShell({ user }: StaffShellProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<StaffTab>("stats");
  const [searchQuery, setSearchQuery] = useState("");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [refreshToken, setRefreshToken] = useState(0);
  const [signingOut, setSigningOut] = useState(false);
  const [summary, setSummary] = useState<ModStatsResponse | null>(null);
  const [statsLoading, setStatsLoading] = useState(true);
  const [statsError, setStatsError] = useState<string | null>(null);
  const [readNotifIds, setReadNotifIds] = useState<string[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      const raw = localStorage.getItem(`whispr-staff-read-notifs-${user.id}`);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as unknown;
      return Array.isArray(parsed)
        ? parsed.filter((id): id is string => typeof id === "string").slice(-200)
        : [];
    } catch {
      return [];
    }
  });

  const readStorageKey = `whispr-staff-read-notifs-${user.id}`;

  const persistReadIds = useCallback(
    (nextIds: string[]) => {
      const trimmed = Array.from(new Set(nextIds)).slice(-200);
      setReadNotifIds(trimmed);
      try {
        localStorage.setItem(readStorageKey, JSON.stringify(trimmed));
      } catch {
        // Ignore storage errors
      }
    },
    [readStorageKey]
  );

  const markNotifRead = useCallback(
    (id: string) => {
      persistReadIds([...readNotifIds, id]);
    },
    [persistReadIds, readNotifIds]
  );

  const markAllRead = useCallback(
    (ids: string[]) => {
      persistReadIds([...readNotifIds, ...ids]);
    },
    [persistReadIds, readNotifIds]
  );

  const searchRef = useRef<HTMLInputElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);

  const allNav = user.role === "ADMIN" ? [...MONITOR_NAV, ...ADMIN_NAV] : MONITOR_NAV;
  const activeItem = allNav.find((item) => item.id === activeTab) ?? MONITOR_NAV[0]!;

  const fetchSummary = useCallback(async (signal?: AbortSignal) => {
    try {
      const res = await fetch("/api/mod/stats", {
        credentials: "include",
        signal,
      });
      if (!res.ok) throw new Error("Failed to load analytics.");
      const data = (await res.json()) as ModStatsResponse;
      setSummary(data);
      setStatsError(null);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setStatsError(err instanceof Error ? err.message : "Failed to load analytics.");
    } finally {
      setStatsLoading(false);
    }
  }, []);

  // Single source of truth for /api/mod/stats with visibility-aware 15s polling
  useEffect(() => {
    let activeController: AbortController | null = null;
    let cancelled = false;

    const runFetch = () => {
      activeController?.abort();
      const controller = new AbortController();
      activeController = controller;

      fetch("/api/mod/stats", {
        credentials: "include",
        signal: controller.signal,
      })
        .then(async (res) => {
          if (!res.ok) throw new Error("Failed to load analytics.");
          return (await res.json()) as ModStatsResponse;
        })
        .then((data) => {
          if (!cancelled) {
            setSummary(data);
            setStatsError(null);
            setStatsLoading(false);
          }
        })
        .catch((err) => {
          if (cancelled || (err instanceof DOMException && err.name === "AbortError")) {
            return;
          }
          setStatsError(err instanceof Error ? err.message : "Failed to load analytics.");
          setStatsLoading(false);
        });
    };

    runFetch();

    const interval = setInterval(() => {
      if (document.visibilityState === "visible") {
        runFetch();
      }
    }, 15_000);

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        runFetch();
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      cancelled = true;
      activeController?.abort();
      clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [refreshToken]);

  const handleDataMutated = useCallback(() => {
    void fetchSummary();
  }, [fetchSummary]);

  // Keyboard shortcut: "/" or Cmd/Ctrl+K focuses search
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        searchRef.current?.focus();
      } else if (
        event.key === "/" &&
        !(event.target instanceof HTMLInputElement) &&
        !(event.target instanceof HTMLTextAreaElement)
      ) {
        event.preventDefault();
        searchRef.current?.focus();
      } else if (event.key === "Escape") {
        setNotifOpen(false);
        setMobileNavOpen(false);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Close notifications popover on outside click
  useEffect(() => {
    if (!notifOpen) return;
    function handlePointerDown(event: MouseEvent | TouchEvent) {
      if (notifRef.current && !notifRef.current.contains(event.target as Node)) {
        setNotifOpen(false);
      }
    }
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
    };
  }, [notifOpen]);

  function selectTab(tab: StaffTab) {
    if (tab !== activeTab) {
      setSearchQuery("");
    }
    setActiveTab(tab);
    setMobileNavOpen(false);
    setNotifOpen(false);
  }

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await fetch("/api/auth/sign-out", {
        method: "POST",
        credentials: "include",
      });
    } finally {
      router.refresh();
    }
  }

  const openReportsCount = summary?.openReports ?? 0;
  const openRecentReports =
    summary?.analytics?.recentOpenReports ??
    summary?.analytics?.recentReports.filter((r) => r.status === "OPEN") ??
    [];
  const readIdSet = new Set(readNotifIds);
  const unreadReports = openRecentReports.filter((r) => !readIdSet.has(r.id));
  const unreadCount = unreadReports.length;

  function renderSidebarContent() {
    return (
      <div className="flex h-full flex-col">
        {/* Brand */}
        <div className="flex h-14 items-center justify-between border-b border-border px-4">
          <div className="flex items-center gap-2.5">
            <WhisprMark className="size-5 text-accent" />
            <span className="text-sm font-semibold tracking-[-0.02em] text-foreground">
              Whispr
            </span>
          </div>
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            aria-label="Close navigation"
            className="inline-flex size-7 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:bg-surface-muted md:hidden"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Navigation Groups */}
        <nav aria-label="Workspace navigation" className="flex-1 space-y-5 overflow-y-auto p-3">
          <div>
            <p className="mb-1.5 px-2.5 text-[11px] font-medium text-muted-foreground">
              Monitor
            </p>
            <div className="space-y-0.5">
              {MONITOR_NAV.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => selectTab(item.id)}
                    className={`flex h-9 w-full cursor-pointer items-center justify-between rounded-lg px-2.5 text-xs font-medium transition-colors ${active
                      ? "bg-accent/12 text-accent"
                      : "text-muted-foreground hover:bg-surface-muted hover:text-foreground"
                      }`}
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <Icon className="size-4" aria-hidden="true" />
                      {item.label}
                    </span>
                    {item.id === "reports" && openReportsCount > 0 && (
                      <span className="rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-amber-400">
                        {openReportsCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {user.role === "ADMIN" && (
            <div>
              <p className="mb-1.5 px-2.5 text-[11px] font-medium text-muted-foreground">
                Administration
              </p>
              <div className="space-y-0.5">
                {ADMIN_NAV.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => selectTab(item.id)}
                      className={`flex h-9 w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 text-xs font-medium transition-colors ${active
                        ? "bg-accent/12 text-accent"
                        : "text-muted-foreground hover:bg-surface-muted hover:text-foreground"
                        }`}
                    >
                      <Icon className="size-4" aria-hidden="true" />
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </nav>

        {/* User Footer */}
        <div className="border-t border-border p-3">
          <div className="flex items-center gap-2.5 rounded-lg px-2 py-1.5">
            <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-surface-muted text-xs font-semibold text-foreground">
              {user.name.charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1 leading-tight">
              <p className="truncate text-xs font-semibold text-foreground">{user.name}</p>
              <p className="truncate text-[10px] font-medium text-accent">{user.role}</p>
            </div>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              disabled={signingOut}
              aria-label="Sign out"
              title="Sign out"
              className="inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-surface-muted hover:text-foreground disabled:opacity-50"
            >
              <LogOut className="size-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh bg-background text-foreground">
      {/* Desktop Sidebar */}
      <aside className="hidden w-60 shrink-0 border-r border-border bg-header md:block">
        <div className="sticky top-0 h-dvh">{renderSidebarContent()}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div
            className="whispr-backdrop-in absolute inset-0 bg-black/50 backdrop-blur-[2px]"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative h-full w-64 border-r border-border bg-header shadow-2xl">
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Workspace */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Clean Slim Top Bar */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-border bg-background/90 px-4 backdrop-blur-md sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation"
              className="inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted-foreground hover:bg-surface-muted hover:text-foreground md:hidden"
            >
              <Menu className="size-4" />
            </button>
            <h1 className="truncate text-sm font-semibold tracking-[-0.01em] text-foreground">
              {activeItem.label}
            </h1>
          </div>

          <div className="flex items-center gap-2">
            {/* Search Bar */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (activeTab === "stats" && searchQuery.trim()) {
                  setActiveTab("reports");
                }
              }}
              className="relative hidden sm:block"
            >
              <Search
                className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <input
                ref={searchRef}
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={activeItem.searchPlaceholder}
                aria-label="Search dashboard"
                className="h-8 w-56 rounded-lg border border-border bg-surface pr-10 pl-8 text-xs text-foreground placeholder:text-muted-foreground transition-all focus:w-72 focus:outline-none focus:ring-2 focus:ring-accent"
              />
              <kbd className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 rounded border border-border px-1 text-[10px] font-medium text-muted-foreground">
                /
              </kbd>
            </form>

            {/* Notifications Bell */}
            <div ref={notifRef} className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((prev) => !prev)}
                aria-label={
                  unreadCount > 0 ? `Notifications (${unreadCount} unread)` : "Notifications"
                }
                aria-haspopup="menu"
                aria-expanded={notifOpen}
                className="relative inline-flex size-8 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-surface-muted hover:text-foreground"
              >
                <Bell className="size-4" aria-hidden="true" />
                {unreadCount > 0 && (
                  <span
                    className="absolute -top-0.5 -right-0.5 inline-flex min-w-4 items-center justify-center rounded-full bg-amber-400 px-1 text-[10px] font-bold leading-4 tabular-nums text-[#0b132b] ring-2 ring-background"
                    aria-hidden="true"
                  >
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div
                  role="menu"
                  aria-label="Notifications"
                  className="whispr-pop-in absolute right-0 z-40 mt-2 w-80 overflow-hidden rounded-xl border border-border bg-surface shadow-2xl"
                >
                  <div className="flex items-center justify-between border-b border-border px-3.5 py-2.5">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-foreground">
                        Notifications
                      </span>
                      {unreadCount > 0 && (
                        <span className="rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-amber-400">
                          {unreadCount} unread
                        </span>
                      )}
                    </div>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={() => markAllRead(openRecentReports.map((r) => r.id))}
                        className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-medium text-accent transition-opacity hover:opacity-80"
                      >
                        <CheckCheck className="size-3.5" aria-hidden="true" />
                        <span>Mark all read</span>
                      </button>
                    )}
                  </div>

                  {openRecentReports.length === 0 ? (
                    <p className="px-4 py-6 text-center text-xs text-muted-foreground">
                      You&apos;re all caught up — no open reports.
                    </p>
                  ) : (
                    <ul className="max-h-72 divide-y divide-border overflow-y-auto">
                      {openRecentReports.map((item) => {
                        const isUnread = !readIdSet.has(item.id);
                        return (
                          <li
                            key={item.id}
                            className={`flex items-start gap-2 px-3.5 py-2.5 transition-colors hover:bg-surface-muted ${isUnread ? "bg-amber-500/[0.04]" : "opacity-65"
                              }`}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                markNotifRead(item.id);
                                selectTab("reports");
                              }}
                              className="flex min-w-0 flex-1 cursor-pointer items-start gap-2.5 text-left"
                            >
                              <span
                                className={`mt-1.5 size-1.5 shrink-0 rounded-full ${isUnread ? "bg-amber-400" : "bg-transparent"
                                  }`}
                                aria-hidden="true"
                              />
                              <div className="min-w-0 flex-1">
                                <p
                                  className={`truncate text-xs text-foreground ${isUnread ? "font-semibold" : "font-normal"
                                    }`}
                                >
                                  New report: {item.reason}
                                </p>
                                <p className="mt-0.5 text-[11px] tabular-nums text-muted-foreground">
                                  {new Date(item.createdAt).toLocaleString()}
                                </p>
                              </div>
                            </button>

                            {isUnread && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  markNotifRead(item.id);
                                }}
                                aria-label="Mark as read"
                                title="Mark as read"
                                className="mt-0.5 inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-surface hover:text-accent"
                              >
                                <Check className="size-3.5" aria-hidden="true" />
                              </button>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}

                  <div className="border-t border-border p-2">
                    <button
                      type="button"
                      onClick={() => selectTab("reports")}
                      className="h-8 w-full cursor-pointer rounded-lg text-xs font-medium text-accent transition-colors hover:bg-surface-muted"
                    >
                      Open reports queue ({openReportsCount})
                    </button>
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setRefreshToken((n) => n + 1)}
              aria-label="Refresh data"
              title="Refresh data"
              className="inline-flex size-8 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-surface-muted hover:text-foreground"
            >
              <RefreshCw className="size-3.5" aria-hidden="true" />
            </button>

            <ThemeToggle />
          </div>
        </header>

        {/* Mobile Search Bar */}
        <div className="border-b border-border px-4 py-2 sm:hidden">
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={activeItem.searchPlaceholder}
              aria-label="Search dashboard"
              className="h-8 w-full rounded-lg border border-border bg-surface pr-3 pl-8 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-accent"
            />
          </div>
        </div>

        {/* Active Panel Content */}
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-5 sm:px-6">
          {activeTab === "stats" && (
            <StatsTab
              stats={summary}
              loading={statsLoading}
              error={statsError}
              onRetry={() => void fetchSummary()}
              onNavigateReports={() => selectTab("reports")}
            />
          )}
          {activeTab === "reports" && (
            <div className="rounded-xl border border-border bg-surface p-4 sm:p-5">
              <ReportsTab
                searchQuery={searchQuery}
                refreshToken={refreshToken}
                onMutated={handleDataMutated}
              />
            </div>
          )}
          {activeTab === "bans" && (
            <div className="rounded-xl border border-border bg-surface p-4 sm:p-5">
              <BansTab
                searchQuery={searchQuery}
                refreshToken={refreshToken}
                onMutated={handleDataMutated}
              />
            </div>
          )}
          {activeTab === "filters" && (
            <div className="rounded-xl border border-border bg-surface p-4 sm:p-5">
              <FiltersTab
                searchQuery={searchQuery}
                refreshToken={refreshToken}
                onMutated={handleDataMutated}
              />
            </div>
          )}
          {activeTab === "staff" && user.role === "ADMIN" && (
            <div className="rounded-xl border border-border bg-surface p-4 sm:p-5">
              <StaffRolesTab
                currentUserId={user.id}
                searchQuery={searchQuery}
                refreshToken={refreshToken}
              />
            </div>
          )}
          {activeTab === "audit" && user.role === "ADMIN" && (
            <div className="rounded-xl border border-border bg-surface p-4 sm:p-5">
              <AuditLogTab searchQuery={searchQuery} refreshToken={refreshToken} />
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
