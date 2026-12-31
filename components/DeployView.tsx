"use client";

// Admin page (in Indonesian): deploys the contracts from the connected browser wallet, or, once the
// site is live, refreshes the OKB price. Progress is kept in this browser, so a failed run resumes.

import { useEffect, useState } from "react";
import { encodeDeployData, encodeFunctionData, formatEther, getAddress, isAddress, parseEther, type Abi, type Address, type EIP1193Provider, type Hex } from "viem";
import artifactsJson from "@/lib/artifacts.json";
import { config } from "@/lib/config";
import { connectWallet, publicClient, wallet } from "@/lib/chain";
import { errorText } from "@/lib/store";
import { WalletPicker } from "./WalletPicker";

const artifacts = artifactsJson as unknown as Record<string, { abi: Abi; bytecode: Hex }>;
const PRICE_MAX_AGE = 30n * 24n * 3600n; // a posted price stays valid for 30 days
const PRICE_MAX_MOVE_BPS = 2000n; // keepers may move it 20% per update; the owner may override
const MARKET_FEE_BPS = 250n;

const STEPS = [
  ["registrar", "Registrar (NFT nama .xeno)"],
  ["resolver", "Resolver (alamat, bio, nama utama)"],
  ["priceSource", "Sumber harga OKB/USD"],
  ["controller", "Controller (pendaftaran dan harga)"],
  ["market", "Market (jual beli, biaya 2,5%)"],
  ["wire", "Izinkan Controller mendaftarkan nama"],
] as const;
type Saved = Partial<Record<(typeof STEPS)[number][0] | "deployBlock" | "team", string>>;

const keyOf = (account: string) => `xenoid-deploy-${account}`;

async function sendTx(account: Address, data: Hex, to?: Address) {
  const [gas, fees] = await Promise.all([publicClient.estimateGas({ account, to, data }), publicClient.estimateFeesPerGas()]);
  const hash = await (await wallet(account)).sendTransaction({ to: to ?? null, data, gas: (gas * 13n) / 10n, ...fees } as never);
  const receipt = await publicClient.waitForTransactionReceipt({ hash });
  if (receipt.status !== "success") throw new Error("Transaksi gagal");
  return receipt;
}

export function DeployView() {
  const live = config.contracts;
  const [picking, setPicking] = useState(false);
  const [account, setAccount] = useState<Address | null>(null);
  const [balance, setBalance] = useState<bigint>(0n);
  const [saved, setSaved] = useState<Saved>({});
  const [team, setTeam] = useState("");
  const [price, setPrice] = useState("");
  const [active, setActive] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("https://www.okx.com/api/v5/market/ticker?instId=OKB-USDT")
      .then((r) => r.json())
      .then((j) => setPrice((p) => p || Number(j.data[0].last).toFixed(2)))
      .catch(() => {}); // the field stays empty and can be typed in
  }, []);

  const connect = async (provider: EIP1193Provider) => {
    const a = getAddress(await connectWallet(provider));
    const s = JSON.parse(localStorage.getItem(keyOf(a)) ?? "{}") as Saved;
    setBalance(await publicClient.getBalance({ address: a }));
    setAccount(a);
    setSaved(s);
    setTeam(s.team ?? a);
    setPicking(false);
  };

  const usd = () => {
    if (!(Number(price) > 0)) throw new Error("Isi harga OKB dalam USD, misalnya 89.20.");
    return parseEther(Number(price).toFixed(6));
  };

  const deploy = async () => {
    setError(null);
    const owner = account!;
    const s: Saved = { ...saved };
    const step = async (k: (typeof STEPS)[number][0], run: () => Promise<string>) => {
      if (s[k]) return;
      setActive(k);
      s[k] = await run();
      localStorage.setItem(keyOf(owner), JSON.stringify(s));
      setSaved({ ...s });
    };
    const create = (name: string, args: unknown[]) => async () => {
      const r = await sendTx(owner, encodeDeployData({ ...artifacts[name], args }));
      if (!r.contractAddress) throw new Error(`Deploy ${name} gagal`);
      s.deployBlock ??= r.blockNumber.toString();
      return getAddress(r.contractAddress);
    };
    try {
      const okbUsd = usd();
      // Fixed at the first step, so a resumed run can't split fees between two wallets.
      s.team ??= isAddress(team.trim()) ? getAddress(team.trim()) : undefined;
      if (!s.team) throw new Error("Alamat dompet tim tidak valid.");
      await step("registrar", create("XenoRegistrar", [owner]));
      await step("resolver", create("XenoResolver", [s.registrar]));
      await step("priceSource", create("ManualPriceSource", [owner, okbUsd, PRICE_MAX_AGE, PRICE_MAX_MOVE_BPS]));
      await step("controller", create("XenoController", [owner, s.registrar, s.resolver, s.priceSource, s.team]));
      await step("market", create("NameMarket", [owner, s.registrar, s.team, MARKET_FEE_BPS]));
      await step("wire", async () => {
        await sendTx(owner, encodeFunctionData({ abi: artifacts.XenoRegistrar.abi, functionName: "setController", args: [s.controller, true] }), s.registrar as Address);
        return "done";
      });
    } catch (e) {
      setError(`${errorText(e)} Klik Deploy lagi untuk melanjutkan; kontrak yang sudah jadi tidak dibuat ulang.`);
    } finally {
      setActive(null);
    }
  };

  const updatePrice = async () => {
    setError(null);
    setNote(null);
    setActive("price");
    try {
      await sendTx(account!, encodeFunctionData({ abi: artifacts.ManualPriceSource.abi, functionName: "update", args: [usd()] }), live!.priceSource);
      setNote(`Harga diperbarui ke $${price}. Berlaku 30 hari.`);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setActive(null);
    }
  };

  const done = !!saved.wire;
  const { wire: _wire, ...addresses } = saved;
  const result = JSON.stringify({ chainId: config.chain.chainId, ...addresses, deployBlock: Number(saved.deployBlock) }, null, 2);
  const field = "mt-1 w-full rounded-xl border border-line-2 bg-card-2 px-3 py-2 font-mono text-sm outline-none focus:border-brand";
  const priceField = (
    <label className="block text-sm text-ink-2">
      Harga OKB dalam USD
      <input className={field} inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value.replace(/[^0-9.]/g, ""))} />
    </label>
  );

  return (
    <div className="mx-auto max-w-2xl px-5 py-10">
      {picking && <WalletPicker onPick={connect} onClose={() => setPicking(false)} />}
      <h1 className="display text-5xl sm:text-6xl">
        {live ? "Harga" : "Deploy"} <span className="display-i">{live ? "OKB" : "XENOID"}</span>
      </h1>
      <p className="mt-4 text-ink-2">
        {live
          ? "Harga nama dihitung dalam USD lalu dibayar dengan OKB. Harga yang tercatat berlaku 30 hari; setelah itu pendaftaran berhenti sampai harganya diperbarui dari dompet admin."
          : `Enam transaksi di ${config.chain.name} mainnet, dibayar dengan OKB asli. Dompet yang Anda pakai menjadi admin semua kontrak.`}
      </p>

      <div className="card mt-8 space-y-4 p-6">
        {!account ? (
          <button className="btn btn-brand w-full" onClick={() => setPicking(true)}>Hubungkan dompet</button>
        ) : (
          <>
            <p className="break-all font-mono text-sm">
              {account} · {Number(formatEther(balance)).toFixed(4)} OKB
            </p>
            {live ? (
              <>
                {priceField}
                <button className="btn btn-brand w-full" disabled={active !== null} onClick={updatePrice}>
                  {active ? "Menunggu…" : "Perbarui harga"}
                </button>
                {note && <p className="text-sm text-ok">{note}</p>}
              </>
            ) : (
              <>
                {!done && (
                  <>
                    <label className="block text-sm text-ink-2">
                      Dompet tim (menerima semua biaya)
                      <input className={field} value={team} disabled={!!saved.team} onChange={(e) => setTeam(e.target.value)} />
                    </label>
                    {priceField}
                  </>
                )}
                <ol className="space-y-2 text-sm">
                  {STEPS.map(([k, label], i) => (
                    <li key={k} className={saved[k] ? "text-ok" : active === k ? "font-semibold" : "text-ink-3"}>
                      <span className="inline-block w-6 font-mono">{saved[k] ? "✓" : active === k ? "…" : i + 1}</span>
                      {label}
                    </li>
                  ))}
                </ol>
                {done ? (
                  <label className="block text-sm text-ink-2">
                    Selesai. Simpan teks ini: isikan ke lib/deployment.json atau NEXT_PUBLIC_XENOID_CONTRACTS, lalu build ulang situsnya.
                    <textarea id="result" readOnly rows={10} className={field} value={result} onFocus={(e) => e.target.select()} />
                  </label>
                ) : (
                  <button className="btn btn-brand w-full" disabled={active !== null} onClick={deploy}>
                    {active ? "Konfirmasi di dompet…" : "Deploy"}
                  </button>
                )}
              </>
            )}
          </>
        )}
        {error && <p className="rounded-lg bg-bad-soft px-3 py-2 text-sm text-bad">{error}</p>}
      </div>
    </div>
  );
}
