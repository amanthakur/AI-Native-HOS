import type { NextConfig } from "next";

// Exported as static files, so it runs on GitHub Pages, Vercel, Netlify or any web server.
// Set NEXT_PUBLIC_BASE_PATH when the app does not live at the root of its domain.
const config: NextConfig = {
  output: "export",
  basePath: process.env.NEXT_PUBLIC_BASE_PATH ?? "",
  trailingSlash: true,
  images: { unoptimized: true },
  agentRules: false,
};

export default config;
