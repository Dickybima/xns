// Sample registry used in preview mode. Replace with reads from the registrar once deployed.

export type NameRecord = {
  id?: string; // token id (on-chain mode)
  label: string;
  owner: string;
  registeredAt: string; // ISO date
  expiresAt: string;
  bio: string;
  links: { kind: "x" | "github" | "web" | "farcaster"; value: string }[];
  /** Set when the name is listed for sale (price in OKB). */
  listing?: { price: number; seller: string };
};

const A = "0x7a3F9b21C4e0D5a6B8f1e2D3c4B5a69788c1D2e3";
const B = "0x2b91D0eF8a7C6b5A4f3E2d1C0b9A8f7E6d5C4b3A";
const C = "0x90F7c3bA1e2D3f4C5b6A7e8D9f0A1b2C3d4E5f60";
const D = "0x4c1E2d3F4a5B6c7D8e9F0a1B2c3D4e5F6a7B8c9D";

export const SAMPLE_NAMES: NameRecord[] = [
  {
    label: "gm", owner: A, registeredAt: "2026-11-12", expiresAt: "2027-11-12",
    bio: "First post of the day, every day, on X Layer.",
    links: [{ kind: "x", value: "gm_xeno" }],
  },
  {
    label: "orbit", owner: B, registeredAt: "2026-11-12", expiresAt: "2028-11-12",
    bio: "Gas, collateral and vibes.",
    links: [{ kind: "x", value: "orbit_xeno" }, { kind: "web", value: "orbit.example" }],
  },
  {
    label: "kinetic", owner: C, registeredAt: "2026-11-15", expiresAt: "2027-11-15",
    bio: "Staking maxi. Always moving.",
    links: [{ kind: "github", value: "kinetic-dev" }],
  },
  {
    label: "builder", owner: D, registeredAt: "2026-11-17", expiresAt: "2027-11-17",
    bio: "Ships daily. Commits speak louder.",
    links: [{ kind: "github", value: "builder-xeno" }, { kind: "farcaster", value: "builder" }],
  },
  {
    label: "satoshi", owner: A, registeredAt: "2026-11-18", expiresAt: "2027-11-18",
    bio: "Not that one.",
    links: [],
  },
  {
    label: "pixel", owner: B, registeredAt: "2026-11-20", expiresAt: "2027-11-20",
    bio: "Draws one square at a time.",
    links: [{ kind: "x", value: "pixel_xeno" }],
    listing: { price: 25, seller: B },
  },
  {
    label: "xlayer", owner: C, registeredAt: "2026-11-21", expiresAt: "2029-11-21",
    bio: "Home chain.",
    links: [],
  },
  {
    label: "anon", owner: D, registeredAt: "2026-11-23", expiresAt: "2027-11-23",
    bio: "",
    links: [],
    listing: { price: 8.5, seller: D },
  },
  {
    label: "wagmi", owner: A, registeredAt: "2026-11-25", expiresAt: "2027-11-25",
    bio: "We are, in fact, going to make it.",
    links: [{ kind: "x", value: "wagmi_xeno" }],
  },
  {
    label: "agent", owner: B, registeredAt: "2026-11-27", expiresAt: "2027-11-27",
    bio: "An onchain agent with a name instead of a hex string.",
    links: [{ kind: "web", value: "agent.example" }],
    listing: { price: 3, seller: B },
  },
  {
    label: "nova", owner: C, registeredAt: "2026-11-28", expiresAt: "2027-11-28",
    bio: "Builder by day, collector by night.",
    links: [{ kind: "x", value: "nova_xeno" }],
  },
];

export const PREVIEW_WALLET = C;
