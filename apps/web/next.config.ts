import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Stop `next dev` generating an AGENTS.md file in this folder.
  agentRules: false,
};

export default nextConfig;
