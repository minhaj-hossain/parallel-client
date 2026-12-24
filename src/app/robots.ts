import type { MetadataRoute } from "next";
import { siteConfig } from "@/lib/siteConfig";

/**
 * Intentionally excludes STAFF_ROUTE_SLUG — robots.txt is public,
 * and hidden staff routes are protected by server-side 404 + noindex.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/rules"],
      disallow: ["/chat", "/friends", "/api/"],
    },
    sitemap: `${siteConfig.url}/sitemap.xml`,
  };
}
