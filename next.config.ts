import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  ...(process.env.TEACHER_PRO_V3_PREVIEW === "1" ? { distDir: ".next/teacher-pro-v3" } :
    process.env.TEACHER_PRO_LOCAL_PREVIEW === "1" ? { distDir: ".next/teacher-pro-preview" } : {}),
  outputFileTracingExcludes: { "*": ["./.local/pdf-imports/**", "./tmp/pdfs/**"] },
  async headers() {
    return [
      { source: "/sw.js", headers: [
        { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
        { key: "Service-Worker-Allowed", value: "/" },
      ] },
      { source: "/manifest.webmanifest", headers: [
        { key: "Content-Type", value: "application/manifest+json; charset=utf-8" },
        { key: "Cache-Control", value: "no-cache" },
      ] },
    ];
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        // Tailwind is imported only here. Next must compile .module.css itself
        // so components receive their scoped class names.
        condition: { path: /^src\/app\/globals\.css$/ },
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
