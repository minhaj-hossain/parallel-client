import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";
import { siteConfig } from "@/lib/siteConfig";

export const metadata: Metadata = {
  title: "Rules & Privacy",
  description: `Safety guidelines, 18+ policy, and browser-only privacy details for ${siteConfig.name} anonymous 1-on-1 chat.`,
  alternates: {
    canonical: "/rules",
  },
};

export default function RulesPage() {
  return (
    <div className="flex min-h-dvh flex-col">
      <Header />

      <main className="mx-auto w-full max-w-2xl flex-1 px-6 py-12 sm:py-16">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 rounded-sm text-xs font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          Back to {siteConfig.name}
        </Link>

        <h1 className="mt-6 text-3xl font-semibold tracking-tight sm:text-4xl">
          Rules &amp; Privacy
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-base">
          Simple guidelines that keep {siteConfig.name} calm, safe, and genuinely anonymous.
        </p>

        <div className="mt-10 space-y-10 divide-y divide-border">
          <section className="space-y-3">
            <h2 className="text-lg font-semibold tracking-tight">18+ Ground Rules</h2>
            <ul className="space-y-2.5 text-sm leading-relaxed text-muted-foreground">
              <li>
                <strong className="font-medium text-foreground">Adults only (18+).</strong>{" "}
                You must confirm you are at least 18 years old before entering random chat.
              </li>
              <li>
                <strong className="font-medium text-foreground">Be respectful.</strong>{" "}
                Harassment, hate speech, threats, scams, and illegal content are not allowed and
                lead to bans.
              </li>
              <li>
                <strong className="font-medium text-foreground">Protect your privacy.</strong>{" "}
                Do not share phone numbers, home addresses, passwords, or external links.
              </li>
              <li>
                <strong className="font-medium text-foreground">Walk away anytime.</strong>{" "}
                Use Skip or Stop whenever a conversation feels uncomfortable.
              </li>
            </ul>
          </section>

          <section className="space-y-3 pt-10">
            <h2 className="text-lg font-semibold tracking-tight">No-Trace Server Policy</h2>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Casual 1-on-1 conversations are relayed in memory and are{" "}
              <strong className="font-medium text-foreground">never stored permanently</strong>{" "}
              in our database.
            </p>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Our server stores only what is required for safety and anonymous friendships:
              salted SHA-256 hashes of device tokens and IP addresses (never raw secrets or
              plain-text IPs), mutual friend links, block pairs, filter rules, and temporary
              report snapshots (at most the last 20 messages when a user files an abuse report).
            </p>
          </section>

          <section className="space-y-3 pt-10">
            <h2 className="text-lg font-semibold tracking-tight">Your Browser, Your Data</h2>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Chat history is saved locally in your own browser using{" "}
              <strong className="font-medium text-foreground">IndexedDB</strong> so conversations
              stay on your device across refreshes without creating an account.
            </p>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Tap the <strong className="font-medium text-foreground">trash icon</strong> in the
              chat header anytime to wipe all saved local conversations in one tap. Your dark/light
              theme and 18+ confirmation remain intact.
            </p>
          </section>
        </div>

        <div className="mt-12 border-t border-border pt-8">
          <Link
            href="/"
            className="inline-flex h-10 items-center justify-center rounded-full bg-accent px-6 text-sm font-semibold text-accent-foreground shadow-[var(--btn-shadow)] transition-transform hover:-translate-y-px active:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            Start Chat
          </Link>
        </div>
      </main>

      <Footer />
    </div>
  );
}
