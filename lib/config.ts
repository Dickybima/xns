// XENOID site configuration.
//
// While `contracts` is null the site runs as a preview: search, pricing and every page work with
// sample data and nothing is sent on-chain. Deploy at /deploy, then paste the resulting JSON into
// lib/deployment.json, or set it as NEXT_PUBLIC_XENOID_CONTRACTS at build time.

import deployment from "./deployment.json";

export type Contracts = {
  deployBlock?: number;
  registrar: `0x${string}`;
  resolver: `0x${string}`;
  controller: `0x${string}`;
  priceSource: `0x${string}`;
  market: `0x${string}`;
};

const fromEnv = process.env.NEXT_PUBLIC_XENOID_CONTRACTS ? (JSON.parse(process.env.NEXT_PUBLIC_XENOID_CONTRACTS) as Contracts) : null;
const vercelHost = process.env.VERCEL_PROJECT_PRODUCTION_URL;

export const config = {
  // Canonical address, used for link previews and the sitemap.
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL || (vercelHost ? `https://${vercelHost}` : "http://localhost:3000"),
  // Privy app id (public, safe to ship). The site's domain must be allowed in that app's Privy dashboard.
  privyAppId: process.env.NEXT_PUBLIC_PRIVY_APP_ID || "cmx3ed25z03a70gk0ks7k7uj8",
  // The project's X account, e.g. { handle: "name", url: "https://x.com/name" }. Links are hidden while null.
  x: null as { handle: string; url: string } | null,
  suffix: "xeno",

  chain: {
    name: "X Layer",
    chainId: 196,
    nativeSymbol: "OKB",
    // The public RPC is rate-limited: use a provider endpoint in production.
    rpc: [process.env.NEXT_PUBLIC_XLAYER_RPC || "https://rpc.xlayer.tech"],
    explorer: "https://www.okx.com/web3/explorer/xlayer",
  },

  pricing: {
    // Yearly price in USD by name length. Mirrors XenoController's defaults (used in preview).
    byLength: { 3: 5, 4: 3, 5: 1 } as Record<number, number>,
    default: 0, // 6+ characters are free
    extraPerNameAfterTwo: 100,
    maxNamesPerWallet: 5,
    previewOkbUsd: 89,
  },

  contracts: fromEnv ?? (deployment as Contracts | null),
};

export const isPreview = config.contracts === null;
