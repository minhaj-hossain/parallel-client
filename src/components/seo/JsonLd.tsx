import { siteConfig } from "@/lib/siteConfig";

interface JsonLdProps {
  data: Record<string, unknown>;
}

/**
 * Safely embeds JSON-LD structured data in a Server Component.
 * Escapes `<` so embedded values can never break out of the <script> tag.
 */
export function JsonLd({ data }: JsonLdProps) {
  const safeJson = JSON.stringify(data).replace(/</g, "\\u003c");

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: safeJson }}
    />
  );
}

export const whisprWebsiteJsonLd: Record<string, unknown> = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: siteConfig.name,
  url: `${siteConfig.url}/`,
  description: siteConfig.description,
  inLanguage: "en",
};

export const whisprFaqJsonLd: Record<string, unknown> = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: [
    {
      "@type": "Question",
      name: `Is ${siteConfig.name} anonymous?`,
      acceptedAnswer: {
        "@type": "Answer",
        text: "Yes. No account, email, or phone number is required to start a 1-on-1 text chat.",
      },
    },
    {
      "@type": "Question",
      name: "Are casual chats stored on the server?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "No. Casual conversations are relayed in memory and never stored permanently in the database. Chat history is saved only inside your browser via IndexedDB and can be cleared anytime.",
      },
    },
    {
      "@type": "Question",
      name: `Who can use ${siteConfig.name}?`,
      acceptedAnswer: {
        "@type": "Answer",
        text: `${siteConfig.name} is strictly for adults aged 18 and older.`,
      },
    },
  ],
};
