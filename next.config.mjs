/** @type {import('next').NextConfig} */
const nextConfig = {
  webpack: (config, { dev }) => {
    if (dev) {
      // Disable filesystem cache in dev to reduce memory pressure
      config.cache = false
    }
    return config
  },
};

export default nextConfig;
