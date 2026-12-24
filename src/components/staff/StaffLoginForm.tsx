"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Lock } from "lucide-react";

export function StaffLoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/auth/sign-in/email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          password,
        }),
      });

      if (!res.ok) {
        if (res.status === 429) {
          setError("Too many attempts. Please wait and try again.");
        } else if (res.status === 401) {
          setError("Invalid credentials.");
        } else if (res.status === 403) {
          setError("Request blocked (origin not allowed).");
        } else {
          setError(`Sign-in service error (HTTP ${res.status}).`);
        }
        return;
      }

      // Verify the signed-in account is an active staff member before refreshing
      const sessionRes = await fetch("/api/auth/get-session", {
        credentials: "include",
        cache: "no-store",
      });
      if (sessionRes.ok) {
        const sessionData = (await sessionRes.json()) as {
          user?: { role?: string; isActive?: boolean };
        } | null;
        const user = sessionData?.user;
        if (
          !user ||
          user.isActive !== true ||
          (user.role !== "ADMIN" && user.role !== "MODERATOR")
        ) {
          setError("This account is not authorized to access the staff panel.");
          return;
        }
      }

      router.refresh();
    } catch {
      setError("Unable to reach server. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-dvh items-center justify-center bg-background px-4 text-foreground">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm rounded-2xl border border-border bg-surface p-6 shadow-xl"
      >
        <div className="flex items-center gap-2.5">
          <div className="flex size-8 items-center justify-center rounded-full bg-surface-muted text-muted-foreground">
            <Lock className="size-4" aria-hidden="true" />
          </div>
          <h1 className="text-base font-semibold tracking-[-0.01em]">Sign in</h1>
        </div>

        <div className="mt-5 space-y-3">
          <div>
            <label htmlFor="staff-email" className="block text-xs font-medium text-muted-foreground">
              Email
            </label>
            <input
              id="staff-email"
              type="email"
              required
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 h-10 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-accent"
            />
          </div>

          <div>
            <label htmlFor="staff-password" className="block text-xs font-medium text-muted-foreground">
              Password
            </label>
            <input
              id="staff-password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 h-10 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-accent"
            />
          </div>
        </div>

        {error && (
          <p role="alert" className="mt-3 text-xs font-medium text-red-400">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="mt-5 inline-flex h-10 w-full cursor-pointer items-center justify-center rounded-lg bg-accent px-4 text-sm font-semibold text-accent-foreground transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {submitting ? "Signing in…" : "Continue"}
        </button>
      </form>
    </div>
  );
}
