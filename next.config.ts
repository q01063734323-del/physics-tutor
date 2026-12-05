import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  ...(process.env.ROYALE_ARENA_PREVIEW === "1" ? { distDir: ".next/royale-arena-preview" } :
    process.env.TEACHER_PRO_V3_PREVIEW === "1" ? { distDir: ".next/teacher-pro-v3" } :
      process.env.TEACHER_PRO_LOCAL_PREVIEW === "1" ? { distDir: ".next/teacher-pro-preview" } : {}),
  outputFileTracingExcludes: { "*": ["./.local/pdf-imports/**", "./tmp/pdfs/**"] },
  async headers() {
    return [
      { source: "/royale/chest-preview/models/:file", headers: [
        { key: "Cache-Control", value: "public, max-age=86400" },
      ] },
      { source: "/royale/chests/:file", headers: [
        { key: "Cache-Control", value: "public, max-age=86400" },
      ] },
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
};

export default nextConfig;
