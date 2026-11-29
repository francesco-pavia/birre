import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The meme renderer loads its bundled font with fs at runtime; make sure the
  // serverless trace includes it.
  outputFileTracingIncludes: {
    "/*": ["./src/lib/daily/fonts/*"],
  },
  experimental: {
    serverActions: {
      // Photo uploads are resized in the browser before sending; Vercel caps
      // request bodies near 4.5 MB, so keep the framework limit below that.
      bodySizeLimit: "4mb",
    },
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
        ],
      },
    ];
  },
};

export default nextConfig;
