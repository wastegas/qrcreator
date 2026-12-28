/** @type {import('next').NextConfig} */

// The app is entirely client-side, so it can be exported as a plain static
// site (out/) for any static host. Cache Components / partial prefetching
// are not supported with output: 'export' (and add nothing to a static app),
// so STATIC_EXPORT=1 (npm run build:static) disables them.
const isStaticExport = process.env.STATIC_EXPORT === "1";

const nextConfig = {
  cacheComponents: !isStaticExport,
  partialPrefetching: !isStaticExport,
  ...(isStaticExport ? { output: "export" } : {}),
};

export default nextConfig;
