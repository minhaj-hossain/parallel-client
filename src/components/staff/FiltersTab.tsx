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
    <div className="space-y-4">
      {/* Slim Borderless Add Rule Bar */}
      <form
        onSubmit={handleAdd}
        className="grid gap-2 rounded-xl bg-surface-muted/45 p-3 sm:grid-cols-[auto_1fr_auto_auto]"
      >
        <select
          value={type}
          onChange={(e) => setType(e.target.value as "WORD" | "REGEX" | "LINK")}
          aria-label="Filter type"
          className="h-9 rounded-lg border border-border bg-surface px-2.5 text-xs text-foreground"
        >
          <option value="WORD">Word</option>
          <option value="REGEX">Regex</option>
          <option value="LINK">Link</option>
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
          <option value="MASK">Mask</option>
          <option value="BLOCK">Block</option>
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

      <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
        <p className="text-xs text-muted-foreground">
          {visibleFilters.length} custom {visibleFilters.length === 1 ? "rule" : "rules"} · built-in URL &amp; BD phone masks always on
        </p>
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

      {loading && filters.length === 0 ? (
        <p className="py-10 text-center text-xs text-muted-foreground">Loading rules…</p>
      ) : visibleFilters.length === 0 ? (
        <p className="py-10 text-center text-xs text-muted-foreground">
          {normalizedQuery ? `No filter rules match "${searchQuery}".` : "No filter rules yet."}
        </p>
      ) : (
        <div className="divide-y divide-border border-t border-border">
          {visibleFilters.map((rule) => {
            const busy = busyId === rule.id;
            const deleteArmed = confirm.isArmed(`delete:${rule.id}`);
            return (
              <div
                key={rule.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3 transition-colors hover:bg-surface-muted/35"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span
                      className={`truncate font-mono text-sm ${
                        rule.enabled ? "text-foreground" : "text-muted-foreground line-through"
                      }`}
                    >
                      {rule.pattern}
                    </span>
                  </div>
                  <div className="mt-0.5 flex items-center gap-2 text-[11px] text-muted-foreground">
                    <span>{rule.type}</span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1">
                      <span
                        className={`size-1.5 rounded-full ${
                          rule.action === "BLOCK" ? "bg-red-400" : "bg-accent"
                        }`}
                        aria-hidden="true"
                      />
                      {rule.action === "BLOCK" ? "Block" : "Mask"}
                    </span>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2.5">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={rule.enabled}
                    aria-label={rule.enabled ? "Disable filter rule" : "Enable filter rule"}
                    disabled={busy}
                    onClick={() => void handleToggle(rule)}
                    className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-accent focus:ring-offset-2 focus:ring-offset-surface disabled:opacity-50 ${
                      rule.enabled ? "bg-accent" : "bg-surface-muted ring-1 ring-border"
                    }`}
                  >
                    <span
                      className={`inline-block size-3.5 rounded-full bg-white shadow-sm transition-transform duration-150 ${
                        rule.enabled ? "translate-x-[18px]" : "translate-x-1"
                      }`}
                    />
                  </button>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleDelete(rule.id)}
                    aria-label={deleteArmed ? "Confirm delete filter rule" : "Delete filter rule"}
                    className={`inline-flex h-7 cursor-pointer items-center justify-center gap-1 rounded-lg px-2 text-xs font-medium transition-colors disabled:opacity-50 ${
                      deleteArmed
                        ? "bg-red-500/15 text-red-400 ring-1 ring-red-500/40"
                        : "text-muted-foreground hover:bg-surface-muted hover:text-red-400"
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
