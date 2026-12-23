import Link from "next/link";
import { siteConfig } from "@/lib/siteConfig";

export function Footer() {
  return (
    <footer className="px-6 py-5 text-center text-xs text-muted-foreground">
      <div className="inline-flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1">
        <span>&copy; 2026 {siteConfig.name}</span>
        <span aria-hidden="true">&middot;</span>
        <Link
          href="/rules"
          className="rounded-sm underline-offset-4 transition-colors hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          Rules &amp; Privacy
        </Link>
      </div>
    </footer>
  );
}
