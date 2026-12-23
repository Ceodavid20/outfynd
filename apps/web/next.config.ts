import type { NextConfig } from 'next';
const config: NextConfig = {
  transpilePackages: ['@outfynd/domain'],
  serverExternalPackages: ['node:sqlite'],
  poweredByHeader: false,
  async headers() {
    return [{ source: '/:path*', headers: [
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'Referrer-Policy', value: 'same-origin' },
      { key: 'X-Frame-Options', value: 'DENY' },
      { key: 'Permissions-Policy', value: 'geolocation=(), microphone=()' }
    ] }];
  }
};
export default config;
