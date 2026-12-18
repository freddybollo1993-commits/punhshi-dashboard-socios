/** @type {import('next').NextConfig} */
const nextConfig = {
  // App 100% del lado del cliente: se genera como sitio estático en out/ (Cloudflare)
  output: 'export',
};

export default nextConfig;
