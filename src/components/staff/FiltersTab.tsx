"use client";

import { useState } from "react";
import { Plus, RefreshCw, Trash2 } from "lucide-react";
import { useInlineConfirm, useStaffResource } from "@/hooks/useStaffResource";

interface FilterRuleItem {
  id: string;
  type: "WORD" | "REGEX" | "LINK";
  pattern: string;
  action: "MASK" | "BLOCK";
  enabled: boolean;
}

interface FiltersResponse {
  filters: FilterRuleItem[];
}

interface FiltersTabProps {
  searchQuery?: string;
  refreshToken?: number;
  onMutated?: () => void;
}

function getPatternPlaceholder(type: "WORD" | "REGEX" | "LINK"): string {
  if (type === "WORD") return "word or phrase";
  if (type === "LINK") return "e.g. discord\\.gg or example\\.com (regex)";
  return "regex pattern";
}

export function FiltersTab({
  searchQuery = "",
  refreshToken = 0,
  onMutated,
}: FiltersTabProps) {
  const [type, setType] = useState<"WORD" | "REGEX" | "LINK">("WORD");
  const [pattern, setPattern] = useState("");
  const [action, setAction] = useState<"MASK" | "BLOCK">("MASK");
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const confirm = useInlineConfirm(4000);
  const { data, loading, error, reload } = useStaffResource<FiltersResponse>({
    url: "/api/mod/filters",
    refreshToken,
    errorMessage: "Failed to load filter rules.",
  });

  const filters = data?.filters ?? [];
  const displayError = actionError ?? error;

  async function handleAdd(event: React.FormEvent) {
    event.preventDefault();
    if (!pattern.trim()) return;
    setSubmitting(true);
    setActionError(null);
    try {
      const res = await fetch("/api/mod/filters", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          type,
          pattern: pattern.trim(),
          action,
          enabled: true,
        }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error || "Unable to create filter rule.");
      }
      setPattern("");
      reload();
      onMutated?.();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Unable to create filter rule.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggle(rule: FilterRuleItem) {
    setBusyId(rule.id);
    setActionError(null);
    try {
      const res = await fetch(`/api/mod/filters/${rule.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ enabled: !rule.enabled }),
      });
      if (!res.ok) throw new Error("Unable to update filter rule.");
      reload();
      onMutated?.();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Unable to update filter rule.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(id: string) {
    const key = `delete:${id}`;
    if (!confirm.isArmed(key)) {
      confirm.armConfirm(key);
      return;
    }

    setBusyId(id);
    setActionError(null);
    confirm.clearConfirm();
    try {
      const res = await fetch(`/api/mod/filters/${id}`, {
        method: "DELETE",
        credentials: "include",
      });
      if (!res.ok) throw new Error("Unable to delete filter rule.");
      reload();
      onMutated?.();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Unable to delete filter rule.");
    } finally {
      setBusyId(null);
    }
  }

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const visibleFilters = normalizedQuery
    ? filters.filter(
        (rule) =>
          rule.pattern.toLowerCase().includes(normalizedQuery) ||
          rule.type.toLowerCase().includes(normalizedQuery) ||
          rule.action.toLowerCase().includes(normalizedQuery)
      )
    : filters;

  return (
    <div className="space-y-5">
      {/* Add Rule Form */}
      <form
        onSubmit={handleAdd}
        className="grid gap-2.5 rounded-xl border border-border bg-background/60 p-4 sm:grid-cols-[auto_1fr_auto_auto]"
      >
        <select
          value={type}
          onChange={(e) => setType(e.target.value as "WORD" | "REGEX" | "LINK")}
          aria-label="Filter type"
          className="h-9 rounded-lg border border-border bg-surface px-2.5 text-xs text-foreground"
        >
          <option value="WORD">WORD</option>
          <option value="REGEX">REGEX</option>
          <option value="LINK">LINK</option>
        </select>
        <input
          type="text"
          required
          maxLength={200}
          value={pattern}
          onChange={(e) => setPattern(e.target.value)}
          placeholder={getPatternPlaceholder(type)}
          aria-label="Filter pattern"
          className="h-9 rounded-lg border border-border bg-surface px-3 font-mono text-xs text-foreground placeholder:font-sans placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-accent"
        />
        <select
          value={action}
          onChange={(e) => setAction(e.target.value as "MASK" | "BLOCK")}
          aria-label="Filter action"
          className="h-9 rounded-lg border border-border bg-surface px-2.5 text-xs text-foreground"
        >
          <option value="MASK">MASK</option>
          <option value="BLOCK">BLOCK</option>
        </select>
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-accent px-3.5 text-xs font-semibold text-accent-foreground hover:opacity-90 disabled:opacity-50"
        >
          <Plus className="size-3.5" />
          <span>{submitting ? "Adding…" : "Add"}</span>
        </button>
      </form>

      <div className="flex items-center justify-between">
        <p className="text-xs font-medium text-muted-foreground">
          Custom rules ({visibleFilters.length}) — built-in URL &amp; BD phone masks are always active.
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

      {loading && filters.length === 0 ? (
        <p className="py-8 text-center text-xs text-muted-foreground">Loading rules…</p>
      ) : visibleFilters.length === 0 ? (
        <p className="py-8 text-center text-xs text-muted-foreground">
          {normalizedQuery ? `No filter rules match "${searchQuery}".` : "No filter rules yet."}
        </p>
      ) : (
        <div className="space-y-2">
          {visibleFilters.map((rule) => {
            const busy = busyId === rule.id;
            const deleteArmed = confirm.isArmed(`delete:${rule.id}`);
            return (
              <div
                key={rule.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-background/60 p-3.5"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-md bg-surface-muted px-2 py-0.5 text-[10px] font-semibold text-foreground">
                      {rule.type}
                    </span>
                    <span
                      className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                        rule.action === "BLOCK"
                          ? "bg-red-500/15 text-red-400"
                          : "bg-accent/15 text-accent"
                      }`}
                    >
                      {rule.action}
                    </span>
                  </div>
                  <p className="mt-1.5 truncate font-mono text-xs text-foreground">
                    {rule.pattern}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleToggle(rule)}
                    className={`h-8 cursor-pointer rounded-lg border px-3 text-xs font-medium transition-colors disabled:opacity-50 ${
                      rule.enabled
                        ? "border-accent/40 bg-accent/10 text-accent"
                        : "border-border text-muted-foreground hover:bg-surface-muted"
                    }`}
                  >
                    {rule.enabled ? "Enabled" : "Disabled"}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleDelete(rule.id)}
                    aria-label={deleteArmed ? "Confirm delete filter rule" : "Delete filter rule"}
                    className={`inline-flex h-8 cursor-pointer items-center justify-center gap-1 rounded-lg border px-2.5 text-xs font-medium transition-colors disabled:opacity-50 ${
                      deleteArmed
                        ? "border-red-500 bg-red-500/15 text-red-400"
                        : "border-border text-muted-foreground hover:bg-surface-muted hover:text-red-400"
                    }`}
                  >
                    <Trash2 className="size-3.5" />
                    {deleteArmed && <span>Delete?</span>}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
