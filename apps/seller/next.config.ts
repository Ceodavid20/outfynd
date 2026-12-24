import type { NextConfig } from "next";
const config: NextConfig = {
  distDir:
    process.env.OUTFYND_E2E === "1"
      ? ".next-e2e"
      : process.env.OUTFYND_BUILD === "1"
        ? ".next-build"
        : ".next",
  devIndicators: false,
  transpilePackages: ["@outfynd/domain"],
  serverExternalPackages: ["node:sqlite"],
  poweredByHeader: false,
  env: { OUTFYND_PORTAL: "seller" },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "same-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Permissions-Policy", value: "geolocation=(), microphone=()" },
        ],
      },
    ];
  },
};
export default config;
