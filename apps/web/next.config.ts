import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";

const apiUrl = process.env.API_URL ?? "http://localhost:4000";

const config: NextConfig = {
  // Browsers only ever talk to this origin. /api/* is forwarded to the API service, which keeps
  // the session cookie first-party and means the API needs no CORS.
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${apiUrl}/:path*` }];
  },
  images: {
    remotePatterns: [{ protocol: "https", hostname: "avatars.githubusercontent.com" }],
  },
  poweredByHeader: false,
  // `next dev` writes an AGENTS.md into apps/web when it spots an AI coding agent: agent rules, and
  // separately (on by default) upgrade reminders. The repo's own AGENTS.md and CLAUDE.md already
  // say how to work here, and Dependabot proposes upgrades, so a second, generated file only adds
  // an untracked file to every worktree. With both off, Next removes what it wrote before.
  agentRules: false,
  experimental: { agentUpgrade: false },
  // The share card route reads its fonts and artwork from disk (src/lib/share-assets.server.ts).
  // Ship them with it, in the Docker image's standalone server and in serverless functions alike.
  outputFileTracingIncludes: {
    "/share/card": ["./assets/card-fonts/**", "./public/brand/**", "./public/languages/**"],
  },
  // The Docker image (apps/web/Dockerfile) needs a self-contained server that includes the
  // workspace packages. Vercel and `next start` don't, and `next start` warns if it's set.
  ...(process.env.NEXT_OUTPUT === "standalone" && {
    output: "standalone",
    outputFileTracingRoot: fileURLToPath(new URL("../..", import.meta.url)),
  }),
};

export default config;
