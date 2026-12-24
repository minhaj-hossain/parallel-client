import { StartChatButton } from "@/components/chat/AgeGateDialog";
import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";
import {
  JsonLd,
  whisprFaqJsonLd,
  whisprWebsiteJsonLd,
} from "@/components/seo/JsonLd";

export default function HomePage() {
  return (
    <div className="flex min-h-dvh flex-col">
      <JsonLd data={whisprWebsiteJsonLd} />
      <JsonLd data={whisprFaqJsonLd} />
      <Header />

      <main className="flex flex-1 flex-col items-center justify-center px-6 py-20 text-center">
        <h1 className="max-w-lg text-3xl font-semibold tracking-tight leading-[1.1] sm:text-5xl">
          Talk to a stranger.
        </h1>

        <p className="mt-3 max-w-sm text-sm leading-relaxed text-muted-foreground sm:text-base">
          Private 1-on-1 anonymous chat. Instant match, zero sign-up.
        </p>

        <StartChatButton />

        <p className="mt-4 text-xs text-muted-foreground">
          18+ &middot; No account &middot; Saved only in your browser
        </p>
      </main>

      <Footer />
    </div>
  );
}
