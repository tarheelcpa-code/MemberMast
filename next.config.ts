import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Every page in this app is per-user and per-organization, so it is rendered
  // on each request. Cache Components is left off to keep things simple.
  poweredByHeader: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
