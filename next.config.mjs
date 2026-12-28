/** @type {import('next').NextConfig} */

// The app is entirely client-side, so it can be exported as a plain static
// site (out/) for any static host. Cache Components / partial prefetching
// are not supported with output: 'export' (and add nothing to a static app),
// so STATIC_EXPORT=1 (npm run build:static) disables them.
const isStaticExport = process.env.STATIC_EXPORT === "1";

// Deploy under a subpath (e.g. https://user.github.io/repo/)?
// Build with: BASE_PATH=/repo npm run build:static
// Next.js automatically prefixes all asset URLs, fonts and the favicon
// with basePath; the app itself makes no path-sensitive requests.
const basePath = (process.env.BASE_PATH || "").trim().replace(/\/+$/, "");

const nextConfig = {
  cacheComponents: !isStaticExport,
  partialPrefetching: !isStaticExport,
  ...(isStaticExport ? { output: "export" } : {}),
  ...(basePath ? { basePath } : {}),
};

export default nextConfig;
