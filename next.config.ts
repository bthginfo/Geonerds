import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), interest-cohort=()" },
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
  // Conservative CSP: blocks framing/object embeds and stray base tags without
  // restricting first-party scripts/styles (so Next's runtime keeps working).
  {
    key: "Content-Security-Policy",
    value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'",
  },
];

/** Pictures, flags and map data rarely change, and rebuilt covers get a new query string. */
const ASSET_CACHE = [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=2592000" }];

const nextConfig: NextConfig = {
  // Unrelated parent lockfiles must not expand Turbopack's watch and resolve root.
  turbopack: {
    root: process.cwd(),
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      { source: "/:folder(covers|flags|flags-true|flags1x1|geo|golf|balloon|images)/:path*", headers: ASSET_CACHE },
    ];
  },
};

export default nextConfig;
