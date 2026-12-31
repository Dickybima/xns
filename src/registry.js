import {
  createPublicClient, createWalletClient, custom, defineChain, formatEther, getAddress, http, isAddress, parseEther,
} from 'viem';
import artifact from './registry.json';
import { X_LAYER, connectWallet } from './chain.js';
import { LAUNCH_PRICES, REGISTRY } from './config.js';

const { abi, bytecode } = artifact;
export const live = isAddress(REGISTRY);

const chain = defineChain({
  id: Number(X_LAYER.chainId),
  name: X_LAYER.chainName,
  nativeCurrency: X_LAYER.nativeCurrency,
  rpcUrls: { default: { http: X_LAYER.rpcUrls } },
});
const client = createPublicClient({ chain, transport: http(), batch: { multicall: false } });

export const read = (functionName, ...args) =>
  client.readContract({ address: REGISTRY, abi, functionName, args });

export async function allNames() {
  const total = await read('totalSupply');
  const size = 50n;
  const pages = [];
  for (let at = 0n; at < total; at += size) pages.push(read('page', at, size));
  return (await Promise.all(pages)).flat();
}

export const prices = async () =>
  live ? Promise.all([0n, 1n, 2n, 3n].map((i) => read('yearlyPrice', i))) : LAUNCH_PRICES.map((p) => parseEther(p));

// ---- wallet ----

let account = null;
export const getAccount = () => account;
const listeners = new Set();
export const onAccount = (fn) => listeners.add(fn);
const setAccount = (a) => {
  account = a ? getAddress(a) : null;
  listeners.forEach((fn) => fn(account));
};

export async function connect() {
  setAccount(await connectWallet());
  return account;
}

globalThis.ethereum?.on?.('accountsChanged', ([a]) => setAccount(a));
export async function restore() {
  const [a] = (await globalThis.ethereum?.request({ method: 'eth_accounts' }).catch(() => [])) ?? [];
  if (a) setAccount(a);
}

const signer = async () => {
  await connect(); // also puts the wallet back on X Layer if it moved
  return createWalletClient({ account, chain, transport: custom(globalThis.ethereum) });
};

async function mined(hash) {
  const receipt = await client.waitForTransactionReceipt({ hash });
  if (receipt.status !== 'success') throw new Error('The transaction was reverted');
  return receipt;
}

export async function write(functionName, args = [], value = 0n) {
  const wallet = await signer();
  const { request } = await client.simulateContract({ address: REGISTRY, abi, functionName, args, value, account });
  return mined(await wallet.writeContract(request));
}

export async function sendOkb(to, value) {
  const wallet = await signer();
  return mined(await wallet.sendTransaction({ to, value }));
}

export async function deploy() {
  const wallet = await signer();
  const args = [LAUNCH_PRICES.map((p) => parseEther(p))];
  return (await mined(await wallet.deployContract({ abi, bytecode, args }))).contractAddress;
}

// ---- helpers ----

export const okb = (wei) => `${formatEther(wei)} OKB`;
export const isValid = (label) => /^(?!-)[a-z0-9-]{3,32}(?<!-)$/.test(label);
export const tier = (label) => Math.min(label.length - 3, 3);
export const active = (n) => Number(n.expires) * 1000 > Date.now();

const REASONS = {
  Unavailable: 'Someone already holds that name.',
  WrongPayment: 'The price changed. Reload and try again.',
  NotNameOwner: 'Only the holder of this name can do that.',
  NotForSale: 'This name is no longer for sale.',
  Expired: 'This name has expired.',
  TextTooLong: 'That text is too long.',
};
export function explain(err) {
  const chainErr = err.walk?.((e) => e.data?.errorName);
  if (chainErr?.data) return REASONS[chainErr.data.errorName] ?? chainErr.data.errorName;
  if (err.code === 4001 || err.walk?.((e) => e.code === 4001)) return 'Cancelled in your wallet.';
  return err.shortMessage ?? err.message ?? 'Something went wrong.';
}
