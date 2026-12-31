import type { NextConfig } from 'next';

const apiPort = process.env.API_PORT ?? '4000';

const nextConfig: NextConfig = {
  // Stop `next dev` generating an AGENTS.md file in this folder.
  agentRules: false,
  // Compression can hold back the live trace stream.
  compress: false,
  // The browser calls /api/... on the web app, which forwards to the API.
  rewrites: async () => [
    { source: '/api/:path*', destination: `http://127.0.0.1:${apiPort}/:path*` },
  ],
};

export default nextConfig;
