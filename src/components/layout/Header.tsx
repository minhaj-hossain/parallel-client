import Link from "next/link";
import { siteConfig } from "@/lib/siteConfig";
import { FriendsHeaderLink } from "./FriendsHeaderLink";
import { ThemeToggle } from "./ThemeToggle";
import { WhisprMark } from "./WhisprMark";

export function Header() {
  return (
    <header className="sticky top-0 z-20 w-full px-4 pt-4 sm:px-6">
      <div className="mx-auto flex h-12 max-w-2xl items-center justify-between rounded-full border border-border bg-header/95 px-4 backdrop-blur-md sm:px-5">
        <Link
          href="/"
          className="inline-flex items-center gap-2 rounded-full text-sm font-semibold tracking-[-0.02em] text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-header"
        >
          <WhisprMark className="size-5 text-accent" />
          <span>{siteConfig.name}</span>
        </Link>

        <div className="flex items-center gap-3.5">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <span
              className="whispr-pulse size-1.5 rounded-full bg-accent"
              aria-hidden="true"
            />
            <span>Online</span>
          </span>
          <span className="h-3.5 w-px bg-border" aria-hidden="true" />
          <FriendsHeaderLink />
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
