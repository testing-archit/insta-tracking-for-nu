// Plain JavaScript on purpose: a TypeScript settings file would need Next's compiler on the server, which the image leaves out.
/** @type {import('next').NextConfig} */
export default {
  poweredByHeader: false, compress: false /* Caddy does it */, generateEtags: false, devIndicators: false,
  typescript: { ignoreBuildErrors: true }, // `npm run build` checks the types first, for the server and tests too
  assetPrefix: process.env.ASSET_URL || undefined, // a CDN for the app's own files, read when building
  cacheMaxMemorySize: 8 * 1024 * 1024, images: { unoptimized: true },
  experimental: { isrFlushToDisk: false, preloadEntriesOnStart: false },
  rewrites: async () => ({
    beforeFiles: ['k', 'c'].map((key) => ({ source: '/kit', has: [{ type: 'query', key }], destination: '/kit/private' })),
    afterFiles: [], fallback: [{ source: '/:page((?!api/|_next/|m/)[^.]*)', destination: '/' }],
  }),
};
