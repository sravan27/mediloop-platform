import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  transpilePackages: [
    "@mediloop/ui",
    "@mediloop/public-jobs-api",
    "@mediloop/public-app-urls",
    "@mediloop/public-supabase-auth",
  ],
};

export default nextConfig;
