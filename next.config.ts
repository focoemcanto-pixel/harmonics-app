import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Disable source maps in production to reduce bundle size
  productionBrowserSourceMaps: false,

  // CRITICAL: OpenNext requires standalone mode
  output: "standalone",

  // Cache do roteador no navegador (memória da aba, por sessão): páginas já visitadas voltam sem ir ao servidor
  // por 5 min. A saída da conta recarrega a página inteira (window.location), o que esvazia esse cache.
  experimental: {
    staleTimes: { dynamic: 300, static: 300 },
  },

  // Turbopack configuration (Next.js 16 default)
  turbopack: {},

  typescript: {
    ignoreBuildErrors: false,
  },
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: 'img.youtube.com' },
      { protocol: 'https', hostname: 'i.ytimg.com' },
    ],
  },
};

export default nextConfig;
