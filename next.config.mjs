/** @type {import('next').NextConfig} */
const isGitHubPages = process.env.GITHUB_PAGES === 'true';
const nextConfig = {
  reactStrictMode: true,
  allowedDevOrigins: ['127.0.0.1', 'localhost'],
  devIndicators: false,
  // La racine du site est un segment dynamique ([locale]) : seule cette
  // convention permet une vraie page « introuvable » pour toute URL inconnue.
  experimental: { globalNotFound: true },
  ...(isGitHubPages ? {
    output: 'export',
    basePath: '/Portfolio-Glwadys',
    trailingSlash: true,
  } : {
    async redirects() {
      return [{ source: '/', destination: '/fr', permanent: false }];
    },
  }),
  images: {
    unoptimized: isGitHubPages,
    formats: ['image/avif', 'image/webp'],
  },
};
export default nextConfig;
