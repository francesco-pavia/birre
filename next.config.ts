import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    serverActions: {
      // Photo uploads are resized in the browser before sending; Vercel caps
      // request bodies near 4.5 MB, so keep the framework limit below that.
      bodySizeLimit: "4mb",
    },
  },
};

export default nextConfig;
