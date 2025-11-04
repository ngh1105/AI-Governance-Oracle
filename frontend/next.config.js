/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  webpack: (config, { isServer }) => {
    config.resolve.fallback = {
      ...config.resolve.fallback,
      fs: false,
      net: false,
      tls: false,
    };
    // Alias porto/internal to a local shim to avoid z.encode build-time error
    config.resolve.alias = {
      ...(config.resolve.alias || {}),
      'porto/internal': require('path').resolve(__dirname, 'shims/porto-internal.js'),
    };
    
    // Ignore warnings about missing optional dependencies
    config.ignoreWarnings = [
      { module: /node_modules\/@metamask\/sdk/ },
      { module: /node_modules\/pino/ },
    ];
    
    return config;
  },
  // Experimental flags
  experimental: {
    // Disable Next DevTools to avoid manifest mismatches seen on some Windows setups
    nextDevtools: { enabled: false },
    // Remove optimizePackageImports for stability; can be re-enabled later
    // optimizePackageImports: ['@rainbow-me/rainbowkit', 'wagmi', 'genlayer-js'],
  },
};

module.exports = nextConfig;
