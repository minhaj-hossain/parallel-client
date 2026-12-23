"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, RefreshCw, Trash2 } from "lucide-react";

interface FilterRuleItem {
  id: string;
  type: "WORD" | "REGEX" | "LINK";
  pattern: string;
  action: "MASK" | "BLOCK";
  enabled: boolean;
}

export function FiltersTab({ searchQuery = "" }: { searchQuery?: string }) {
  const [filters, setFilters] = useState<FilterRuleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [type, setType] = useState<"WORD" | "REGEX" | "LINK">("WORD");
  const [pattern, setPattern] = useState("");
  const [action, setAction] = useState<"MASK" | "BLOCK">("MASK");
  const [submitting, setSubmitting] = useState(false);

  const loadFilters = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/mod/filters", { credentials: "include" });
      if (!res.ok) throw new Error("Failed to load filter rules.");
      const data = (await res.json()) as { filters: FilterRuleItem[] };
      setFilters(data.filters ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load filter rules.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/mod/filters", { credentials: "include" })
      .then(async (res) => {
        if (!res.ok) throw new Error("Failed to load filter rules.");
  return (await res.json()) as { filters: FilterRuleItem[] };
      })
      .then((data) => {
        if (!cancelled) {
          setFilters(data.filters ?? []);
          setError(null);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load filter rules.");
          setLoading(false);
        }
      });

  return () => {
      cancelled = true;
    };
  }, []);

  async function handleAdd(event: React.FormEvent) {
    event.preventDefault();
    if (!pattern.trim()) return;
    setSubmitting(true);
    setError(null);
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
      await loadFilters();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to create filter rule.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggle(rule: FilterRuleItem) {
    setError(null);
    try {
      const res = await fetch(`/api/mod/filters/${rule.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ enabled: !rule.enabled }),
      });
      if (!res.ok) throw new Error("Unable to update filter rule.");
      await loadFilters();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update filter rule.");
    }
  }

  async function handleDelete(id: string) {
    setError(null);
    try {
      const res = await fetch(`/api/mod/filters/${id}`, {
        method: "DELETE",
        credentials: "include",
      });
      if (!res.ok) throw new Error("Unable to delete filter rule.");
      await loadFilters();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to delete filter rule.");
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
          placeholder={type === "WORD" ? "word or phrase" : "regex pattern"}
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
          <span>Add</span>
        </button>
      </form>

      <div className="flex items-center justify-between">
        <p className="text-xs font-medium text-muted-foreground">
          Custom rules ({visibleFilters.length}) — built-in URL &amp; BD phone masks are always active.
        </p>
        <button
          type="button"
          onClick={() => void loadFilters()}
          className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-border px-2.5 text-xs text-muted-foreground hover:bg-surface-muted hover:text-foreground"
        >
          <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>Refresh</span>
        </button>
      </div>

      {error && <p className="text-xs text-red-400">{error}</p>}

      {loading ? (
        <p className="py-8 text-center text-xs text-muted-foreground">Loading rules…</p>
      ) : visibleFilters.length === 0 ? (
        <p className="py-8 text-center text-xs text-muted-foreground">
          {normalizedQuery ? `No filter rules match "${searchQuery}".` : "No filter rules yet."}
        </p>
      ) : (
        <div className="space-y-2">
          {visibleFilters.map((rule) => (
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
                  onClick={() => void handleToggle(rule)}
                  className={`h-8 cursor-pointer rounded-lg border px-3 text-xs font-medium transition-colors ${
                    rule.enabled
                      ? "border-accent/40 bg-accent/10 text-accent"
                      : "border-border text-muted-foreground hover:bg-surface-muted"
                  }`}
                >
                  {rule.enabled ? "Enabled" : "Disabled"}
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelete(rule.id)}
                  aria-label="Delete filter rule"
                  className="inline-flex size-8 cursor-pointer items-center justify-center rounded-lg border border-border text-muted-foreground hover:bg-surface-muted hover:text-red-400"
                >
                  <Trash2 className="size-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
