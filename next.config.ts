import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Leaflet CSS/images are bundled locally; no external tile CDN other than
  // OpenStreetMap tiles at runtime (see components/RadiusMap.tsx).
};

export default nextConfig;
