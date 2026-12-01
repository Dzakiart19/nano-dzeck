import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // "standalone" output hanya untuk self-hosting; Vercel tidak membutuhkannya.
  ...(process.env.VERCEL ? {} : { output: "standalone" as const }),
  typescript: {
    ignoreBuildErrors: true,
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  reactStrictMode: false,
};

export default nextConfig;
