// On-chain reads and writes for XENOID on X Layer (used when config.contracts is set).

import {
  createPublicClient,
  createWalletClient,
  custom,
  defineChain,
  encodeFunctionData,
  parseEther,
  fallback,
  http,
  parseAbi,
  type Abi,
  type Address,
  type EIP1193Provider,
} from "viem";
import { config, type Contracts } from "./config";
import type { NameRecord } from "./sample";

export const xlayer = defineChain({
  id: config.chain.chainId,
  name: config.chain.name,
  nativeCurrency: { name: "OKB", symbol: "OKB", decimals: 18 },
  rpcUrls: { default: { http: config.chain.rpc } },
  blockExplorers: { default: { name: "OKX Explorer", url: config.chain.explorer } },
  contracts: { multicall3: { address: "0xcA11bde05977b3631167028862bE2a173976CA11" } },
});

export const publicClient = createPublicClient({
  chain: xlayer,
  transport: fallback(config.chain.rpc.map((u) => http(u))),
  batch: { multicall: true },
});

export const abi = {
  registrar: parseAbi([
    "function count() view returns (uint256)",
    "function page(uint256 offset, uint256 limit) view returns ((uint256 id, string label, address owner, uint256 registeredAt, uint256 expires)[])",
  ]),
  resolver: parseAbi([
    "function text(uint256 id, string key) view returns (string)",
    "function primaryId(address account) view returns (uint256)",
    "function setPrimary(uint256 id)",
    "function setTexts(uint256 id, string[] keys, string[] values)",
  ]),
  controller: parseAbi([
    "error NotAvailable()",
    "error WalletLimit()",
    "error InsufficientPayment(uint256 required)",
    "error Stale()",
    "function registerPrice(string label, uint256 duration, address buyer) view returns (uint256 usd, uint256 okb)",
    "function renewPrice(string label, uint256 duration) view returns (uint256 usd, uint256 okb)",
    "function registeredBy(address) view returns (uint256)",
    "function register(string label, uint256 duration, bool makePrimary) payable returns (uint256)",
    "function renew(string label, uint256 duration) payable",
    "function available(string label) view returns (bool)",
  ]),
  market: parseAbi([
    "error ListingStale()",
    "error NotListed()",
    "error WrongPrice(uint256 price)",
    "function listings(uint256 id) view returns (address seller, uint256 price)",
    "function isValid(uint256 id) view returns (bool)",
    "function salesCount() view returns (uint256)",
    "function volume() view returns (uint256)",
    "function recentSales(uint256 limit) view returns ((uint256 id, address seller, address buyer, uint256 price, uint256 time)[])",
    "function list(uint256 id, uint256 price)",
    "function cancel(uint256 id)",
    "function buy(uint256 id) payable",
  ]),
  erc721: parseAbi([
    "function getApproved(uint256 id) view returns (address)",
    "function approve(address to, uint256 id)",
  ]),
};

export const YEAR = 365n * 24n * 3600n;

function c(): Contracts {
  if (!config.contracts) throw new Error("contracts not configured");
  return config.contracts;
}

const dateOf = (secs: bigint) => new Date(Number(secs) * 1000).toISOString().slice(0, 10);

/** Every registered, still-active name with its profile. */
export async function loadNames(): Promise<NameRecord[]> {
  const k = c();
  const total = await publicClient.readContract({ address: k.registrar, abi: abi.registrar, functionName: "count" });
  const size = 100n;
  const pages = [];
  for (let at = 0n; at < total; at += size)
    pages.push(publicClient.readContract({ address: k.registrar, abi: abi.registrar, functionName: "page", args: [at, size] }));
  const now = BigInt(Math.floor(Date.now() / 1000));
  const active = (await Promise.all(pages)).flat().filter((n) => n.expires > now && BigInt(n.owner) !== 0n);

  const keys = ["description", "com.x", "com.github", "url"] as const;
  return Promise.all(
    active.map(async (n) => {
      const [bio, x, github, url] = await Promise.all(
        keys.map((key) => publicClient.readContract({ address: k.resolver, abi: abi.resolver, functionName: "text", args: [n.id, key] })),
      );
      const links: NameRecord["links"] = [];
      if (x) links.push({ kind: "x", value: x });
      if (github) links.push({ kind: "github", value: github });
      if (url) links.push({ kind: "web", value: url.replace(/^https?:\/\//, "") });
      return { id: n.id.toString(), label: n.label, owner: n.owner, registeredAt: dateOf(n.registeredAt), expiresAt: dateOf(n.expires), bio, links };
    }),
  );
}

export async function quote(label: string, years: number, buyer?: Address) {
  const [usd, okb] = await publicClient.readContract({
    address: c().controller,
    abi: abi.controller,
    functionName: "registerPrice",
    args: [label, BigInt(years) * YEAR, buyer ?? "0x0000000000000000000000000000000000000000"],
  });
  return { usd: Number(usd) / 1e18, okb };
}

export async function renewQuote(label: string, years: number) {
  const [usd, okb] = await publicClient.readContract({
    address: c().controller,
    abi: abi.controller,
    functionName: "renewPrice",
    args: [label, BigInt(years) * YEAR],
  });
  return { usd: Number(usd) / 1e18, okb };
}

export async function primaryLabel(account: Address, names: NameRecord[]) {
  const id = await publicClient.readContract({ address: c().resolver, abi: abi.resolver, functionName: "primaryId", args: [account] });
  return id === 0n ? null : (names.find((n) => n.id === id.toString())?.label ?? null);
}

// ------------------------------------------------------------------ market

export type ListingInfo = { price: number; seller: string };
export type SaleInfo = { id: string; price: number; seller: string; buyer: string; time: string };

/** Valid listings by name id, recent sales and lifetime totals. */
export async function loadMarket(ids: string[]) {
  const address = c().market;
  const listings = new Map<string, ListingInfo>();
  const [recent, count, volume] = await Promise.all([
    publicClient.readContract({ address, abi: abi.market, functionName: "recentSales", args: [20n] }),
    publicClient.readContract({ address, abi: abi.market, functionName: "salesCount" }),
    publicClient.readContract({ address, abi: abi.market, functionName: "volume" }),
    ...ids.map(async (id) => {
      const [valid, [seller, price]] = await Promise.all([
        publicClient.readContract({ address, abi: abi.market, functionName: "isValid", args: [BigInt(id)] }),
        publicClient.readContract({ address, abi: abi.market, functionName: "listings", args: [BigInt(id)] }),
      ]);
      if (valid) listings.set(id, { price: Number(price) / 1e18, seller });
    }),
  ]);
  const sales: SaleInfo[] = recent.map((s) => ({ id: s.id.toString(), price: Number(s.price) / 1e18, seller: s.seller, buyer: s.buyer, time: dateOf(s.time) }));
  return { listings, sales, salesCount: Number(count), volume: Number(volume) / 1e18 };
}

/** Approves the market for this one name (if needed), then lists it. Two wallet prompts the first time. */
export async function listName(account: Address, id: string, priceOkb: string) {
  const k = c();
  const price = parseEther(priceOkb);
  if (price <= 0n) throw new Error("Enter a price above 0");
  const approved = await publicClient.readContract({ address: k.registrar, abi: abi.erc721, functionName: "getApproved", args: [BigInt(id)] });
  if (approved.toLowerCase() !== k.market.toLowerCase()) {
    await send(account, { address: k.registrar, abi: abi.erc721, functionName: "approve", args: [k.market, BigInt(id)] });
  }
  return send(account, { address: k.market, abi: abi.market, functionName: "list", args: [BigInt(id), price] });
}

export async function cancelListing(account: Address, id: string) {
  return send(account, { address: c().market, abi: abi.market, functionName: "cancel", args: [BigInt(id)] });
}

export async function buyName(account: Address, id: string) {
  const [, price] = await publicClient.readContract({ address: c().market, abi: abi.market, functionName: "listings", args: [BigInt(id)] });
  return send(account, { address: c().market, abi: abi.market, functionName: "buy", args: [BigInt(id)], value: price });
}

// ------------------------------------------------------------------ wallet

declare global {
  interface Window {
    ethereum?: EIP1193Provider;
  }
}

/** The wallet the user picked in the wallet modal. All signing goes through it. */
let active: EIP1193Provider | null = null;

export function activeProvider() {
  return active;
}

export async function connectWallet(provider: EIP1193Provider): Promise<Address> {
  const [account] = (await provider.request({ method: "eth_requestAccounts" })) as Address[];
  if (!account) throw new Error("The wallet returned no account");
  active = provider;
  await ensureChain();
  return account;
}

/** Silent reconnect: returns the account if the wallet already authorised this site. */
export async function resumeWallet(provider: EIP1193Provider): Promise<Address | null> {
  const [account] = (await provider.request({ method: "eth_accounts" })) as Address[];
  if (!account) return null;
  active = provider;
  return account;
}

export function disconnectWallet() {
  active = null;
}

function eth() {
  if (!active) throw new Error("Connect a wallet first");
  return active;
}

async function ensureChain() {
  const provider = eth();
  const hex = `0x${config.chain.chainId.toString(16)}` as const;
  if ((await provider.request({ method: "eth_chainId" })) === hex) return;
  try {
    await provider.request({ method: "wallet_switchEthereumChain", params: [{ chainId: hex }] });
  } catch {
    await provider.request({
      method: "wallet_addEthereumChain",
      params: [
        {
          chainId: hex,
          chainName: config.chain.name,
          nativeCurrency: { name: "OKB", symbol: "OKB", decimals: 18 },
          rpcUrls: config.chain.rpc,
          blockExplorerUrls: [config.chain.explorer],
        },
      ],
    });
  }
}

export async function wallet(account: Address) {
  await ensureChain();
  return createWalletClient({ account, chain: xlayer, transport: custom(eth()) });
}

type WriteReq = { address: Address; abi: Abi; functionName: string; args?: readonly unknown[]; value?: bigint };

/** Simulates first (so reverts show a reason before the wallet opens), then sends and waits. */
async function send(account: Address, req: WriteReq) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { request } = await publicClient.simulateContract({ ...(req as any), account });
  // Fill in gas and fees from the X Layer RPC, so the wallet only has to sign.
  const data = encodeFunctionData({ abi: req.abi, functionName: req.functionName, args: req.args } as never);
  const [gas, fees] = await Promise.all([
    publicClient.estimateGas({ account, to: req.address, data, value: req.value }),
    publicClient.estimateFeesPerGas(),
  ]);
  const hash = await (await wallet(account)).writeContract({ ...request, ...fees, gas: (gas * 13n) / 10n } as never);
  const r = await publicClient.waitForTransactionReceipt({ hash });
  if (r.status !== "success") throw new Error("Transaction reverted");
  return hash;
}

export async function register(account: Address, label: string, years: number, makePrimary: boolean) {
  const { okb } = await quote(label, years, account);
  // 1% headroom for a price update between quote and inclusion; the contract refunds the excess.
  const value = okb + okb / 100n;
  return send(account, {
    address: c().controller,
    abi: abi.controller,
    functionName: "register",
    args: [label, BigInt(years) * YEAR, makePrimary],
    value,
  });
}

export async function renew(account: Address, label: string, years: number) {
  const { okb } = await renewQuote(label, years);
  return send(account, {
    address: c().controller,
    abi: abi.controller,
    functionName: "renew",
    args: [label, BigInt(years) * YEAR],
    value: okb + okb / 100n,
  });
}

export async function setPrimary(account: Address, id: string) {
  return send(account, { address: c().resolver, abi: abi.resolver, functionName: "setPrimary", args: [BigInt(id)] });
}

export async function setBio(account: Address, id: string, bio: string) {
  return send(account, { address: c().resolver, abi: abi.resolver, functionName: "setTexts", args: [BigInt(id), ["description"], [bio]] });
}
