import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./i18n/request.ts");

const nextConfig: NextConfig = {
  // Everything in this app is per-user and behind a login, so pages render
  // on each request. Cache Components (static shells) would add no benefit.
  cacheComponents: false,
  // PGlite ships WASM + data files that must be loaded from node_modules at runtime.
  serverExternalPackages: ["@electric-sql/pglite", "exceljs"],
  experimental: {
    serverActions: {
      // Task photos are compressed in the browser to ~300-600 KB, but allow headroom.
      // Vercel rejects request bodies over 4.5 MB before they reach the app, so stay under that.
      bodySizeLimit: "4mb",
    },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default withNextIntl(nextConfig);
