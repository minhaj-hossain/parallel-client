"use client";

import { useState } from "react";
import { RefreshCw, UserPlus } from "lucide-react";
import { useInlineConfirm, useStaffResource } from "@/hooks/useStaffResource";

interface StaffAccount {
  id: string;
  name: string;
  email: string;
  role: "ADMIN" | "MODERATOR";
  isActive: boolean;
  createdAt: string;
}

interface StaffResponse {
  staff: StaffAccount[];
}

interface StaffRolesTabProps {
  currentUserId: string;
  searchQuery?: string;
  refreshToken?: number;
}

export function StaffRolesTab({
  currentUserId,
  searchQuery = "",
  refreshToken = 0,
}: StaffRolesTabProps) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"MODERATOR" | "ADMIN">("MODERATOR");
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const confirm = useInlineConfirm(4000);
  const { data, loading, error, reload } = useStaffResource<StaffResponse>({
    url: "/api/admin/staff",
    refreshToken,
    errorMessage: "Failed to load staff accounts.",
  });

  const staff = data?.staff ?? [];
  const displayError = actionError ?? error;

  async function handleCreate(event: React.FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    setActionError(null);
    try {
      const res = await fetch("/api/admin/staff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim().toLowerCase(),
          password,
          role,
        }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error || "Unable to create staff account.");
      }
      setName("");
      setEmail("");
      setPassword("");
      setRole("MODERATOR");
      reload();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Unable to create staff account.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUpdate(
    accountId: string,
    patch: { role?: "ADMIN" | "MODERATOR"; isActive?: boolean }
  ) {
    setBusyId(accountId);
    setActionError(null);
    confirm.clearConfirm();
    try {
      const res = await fetch(`/api/admin/staff/${accountId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(patch),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error || "Unable to update staff account.");
      }
      reload();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Unable to update staff account.");
    } finally {
      setBusyId(null);
    }
  }

  function handleActiveClick(account: StaffAccount) {
    if (account.isActive) {
      const key = `revoke:${account.id}`;
      if (!confirm.isArmed(key)) {
        confirm.armConfirm(key);
        return;
      }
    }
    void handleUpdate(account.id, { isActive: !account.isActive });
  }

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const visibleStaff = normalizedQuery
    ? staff.filter(
        (account) =>
          account.name.toLowerCase().includes(normalizedQuery) ||
          account.email.toLowerCase().includes(normalizedQuery) ||
          account.role.toLowerCase().includes(normalizedQuery)
      )
    : staff;

  return (
    <div className="space-y-5">
      {/* Create Staff Form */}
      <form
        onSubmit={handleCreate}
        className="grid gap-2.5 rounded-xl border border-border bg-background/60 p-4 sm:grid-cols-2 lg:grid-cols-5"
      >
        <input
          type="text"
          required
          minLength={2}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Full name"
          aria-label="Staff name"
          className="h-9 rounded-lg border border-border bg-surface px-3 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-accent"
        />
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Email address"
          aria-label="Staff email"
          className="h-9 rounded-lg border border-border bg-surface px-3 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-accent"
        />
        <input
          type="password"
          required
          minLength={10}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Password (min 10 chars)"
          aria-label="Staff password"
          className="h-9 rounded-lg border border-border bg-surface px-3 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-accent"
        />
        <select
          value={role}
          onChange={(e) => setRole(e.target.value as "MODERATOR" | "ADMIN")}
          aria-label="Staff role"
          className="h-9 rounded-lg border border-border bg-surface px-2.5 text-xs text-foreground"
        >
          <option value="MODERATOR">MODERATOR</option>
          <option value="ADMIN">ADMIN</option>
        </select>
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-accent px-3.5 text-xs font-semibold text-accent-foreground hover:opacity-90 disabled:opacity-50"
        >
          <UserPlus className="size-3.5" />
          <span>{submitting ? "Adding…" : "Add staff"}</span>
        </button>
      </form>

      <div className="flex items-center justify-between">
        <p className="text-xs font-medium text-muted-foreground">
          Staff accounts ({visibleStaff.length})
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

      {loading && staff.length === 0 ? (
        <p className="py-8 text-center text-xs text-muted-foreground">Loading staff…</p>
      ) : visibleStaff.length === 0 ? (
        <p className="py-8 text-center text-xs text-muted-foreground">
          No staff accounts match &quot;{searchQuery}&quot;.
        </p>
      ) : (
        <div className="space-y-2">
          {visibleStaff.map((account) => {
            const isSelf = account.id === currentUserId;
            const busy = busyId === account.id;
            const revokeArmed = confirm.isArmed(`revoke:${account.id}`);
            return (
              <div
                key={account.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-background/60 p-3.5"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-xs font-semibold text-foreground">{account.name}</p>
                    <span
                      className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                        account.role === "ADMIN"
                          ? "bg-accent/15 text-accent"
                          : "bg-surface-muted text-foreground"
                      }`}
                    >
                      {account.role}
                    </span>
                    {!account.isActive && (
                      <span className="rounded-md bg-red-500/15 px-2 py-0.5 text-[10px] font-semibold text-red-400">
                        Revoked
                      </span>
                    )}
                    {isSelf && (
                      <span className="text-[10px] text-muted-foreground">(you)</span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground">{account.email}</p>
                </div>

                {!isSelf && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void handleUpdate(account.id, {
                          role: account.role === "ADMIN" ? "MODERATOR" : "ADMIN",
                        })
                      }
                      className="h-8 cursor-pointer rounded-lg border border-border px-3 text-xs font-medium text-foreground hover:bg-surface-muted disabled:opacity-50"
                    >
                      {account.role === "ADMIN" ? "Set MODERATOR" : "Promote ADMIN"}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleActiveClick(account)}
                      className={`h-8 cursor-pointer rounded-lg border px-3 text-xs font-medium transition-colors disabled:opacity-50 ${
                        account.isActive
                          ? revokeArmed
                            ? "border-red-500 bg-red-500/15 text-red-400"
                            : "border-red-500/40 text-red-400 hover:bg-red-500/10"
                          : "border-accent/40 text-accent hover:bg-accent/10"
                      }`}
                    >
                      {account.isActive
                        ? revokeArmed
                          ? "Confirm revoke?"
                          : "Revoke"
                        : "Reactivate"}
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
