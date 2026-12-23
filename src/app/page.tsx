import { MessageCircle, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { siteConfig } from "@/lib/siteConfig";

export default function HomePage() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center px-6 py-20 text-center">
      <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-neutral-200 px-3 py-1 text-xs font-medium text-neutral-600 dark:border-neutral-800 dark:text-neutral-400">
        <ShieldCheck className="size-3.5" />
        18+ Anonymous · Zero Sign-Up
      </div>

      <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">
        {siteConfig.name}
      </h1>

      <p className="mt-4 max-w-md text-sm leading-relaxed text-neutral-600 sm:text-base dark:text-neutral-400">
        {siteConfig.description}
      </p>

      <div className="mt-8 flex items-center gap-3">
        <Button size="lg" disabled>
          <MessageCircle />
          Start Chat (Coming Soon)
        </Button>
      </div>
    </main>
  );
}
