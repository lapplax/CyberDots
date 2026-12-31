import type { NextConfig } from 'next';

const OPTIONAL_DOC_PACKAGES = ['exceljs', 'mammoth', 'unpdf'];

const nextConfig: NextConfig = {
  allowedDevOrigins: ['linggo.local', 'linggo.test', 'lg.test'],
  experimental: {
    cpus: 4,
    webpackMemoryOptimizations: true,
  },
  serverExternalPackages: ['sharp', 'pixelmatch', ...OPTIONAL_DOC_PACKAGES],
  webpack: (config, { isServer }) => {
    if (isServer) {
      const prev = Array.isArray(config.externals) ? config.externals : config.externals ? [config.externals] : [];
      config.externals = [...prev, 'node:sqlite', ...OPTIONAL_DOC_PACKAGES];
    }
    return config;
  },
};

export default nextConfig;
