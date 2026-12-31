"use client";

// Lets the visitor choose a wallet. Installed wallets announce themselves (EIP-6963); popular ones
// that are missing get a link: their in-app browser on phones, the install page on desktop.

import { useEffect, useRef, useState } from "react";
import type { EIP1193Provider } from "viem";
import { config } from "@/lib/config";
import { errorText } from "@/lib/store";

type Found = { info: { uuid: string; name: string; icon: string; rdns: string }; provider: EIP1193Provider };

const POPULAR = [
  { name: "OKX Wallet", rdns: "com.okex.wallet", install: "https://web3.okx.com/download", open: (url: string) => `https://web3.okx.com/download?deeplink=${encodeURIComponent(`okx://wallet/dapp/url?dappUrl=${encodeURIComponent(url)}`)}` },
  { name: "MetaMask", rdns: "io.metamask", install: "https://metamask.io/download/", open: (url: string) => `https://metamask.app.link/dapp/${url.replace(/^https?:\/\//, "")}` },
  { name: "Rabby Wallet", rdns: "io.rabby", install: "https://rabby.io/" },
  { name: "Coinbase Wallet", rdns: "com.coinbase.wallet", install: "https://www.coinbase.com/wallet/downloads", open: (url: string) => `https://go.cb-w.com/dapp?cb_url=${encodeURIComponent(url)}` },
];

const row = "flex w-full items-center gap-3 rounded-xl border border-line-2 bg-card-2 px-4 py-3 text-left font-medium transition hover:border-brand disabled:opacity-50";

function Icon({ src, name }: { src?: string; name: string }) {
  return src?.startsWith("data:image/") ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" width={32} height={32} className="rounded-lg" />
  ) : (
    <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-soft font-semibold text-brand-ink" aria-hidden="true">{name[0]}</span>
  );
}

export function WalletPicker({
  onPick,
  onClose,
  onDemo,
}: {
  /** Connects with the chosen wallet. A rejection is shown here and the window stays open. */
  onPick: (provider: EIP1193Provider) => Promise<void>;
  onClose: () => void;
  /** Adds a "demo wallet" choice (preview mode only). */
  onDemo?: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [found, setFound] = useState<Found[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    dialog.current?.showModal();
    const add = (e: Event) => {
      const w = (e as CustomEvent<Found>).detail;
      setFound((l) => (l.some((x) => x.info.rdns === w.info.rdns) ? l : [...l, w]));
    };
    window.addEventListener("eip6963:announceProvider", add);
    window.dispatchEvent(new Event("eip6963:requestProvider"));
    return () => window.removeEventListener("eip6963:announceProvider", add);
  }, []);

  // Older wallets don't announce themselves and only set window.ethereum.
  const injected = typeof window !== "undefined" ? window.ethereum : undefined;
  const wallets: Found[] =
    found.length === 0 && injected ? [{ info: { uuid: "injected", name: "Browser wallet", icon: "", rdns: "injected" }, provider: injected }] : found;
  const missing = POPULAR.filter((p) => !found.some((w) => w.info.rdns === p.rdns));
  const phone = typeof navigator !== "undefined" && /android|iphone|ipad/i.test(navigator.userAgent);

  const pick = async (w: Found) => {
    setBusy(w.info.uuid);
    setError(null);
    try {
      await onPick(w.provider);
    } catch (e) {
      setError((e as { code?: number }).code === 4001 ? "You declined the request in your wallet." : errorText(e));
      setBusy(null);
    }
  };

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      onClick={(e) => e.target === dialog.current && dialog.current.close()}
      aria-labelledby="wallet-title"
      className="card m-auto w-[calc(100%-2rem)] max-w-sm p-0 text-ink backdrop:bg-black/40 backdrop:backdrop-blur-sm"
    >
      <div className="p-6">
        <div className="flex items-center justify-between">
          <h2 id="wallet-title" className="display text-3xl">Connect a wallet</h2>
          <button onClick={() => dialog.current?.close()} aria-label="Close" className="rounded-lg p-2 text-ink-2 hover:bg-bg-sunk hover:text-ink">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M5 5l14 14M19 5 5 19" /></svg>
          </button>
        </div>
        <p className="mt-1 text-sm text-ink-2">Choose the wallet to use on {config.chain.name}.</p>

        <div className="mt-5 space-y-2">
          {wallets.map((w) => (
            <button key={w.info.uuid} className={row} disabled={busy !== null} onClick={() => pick(w)}>
              <Icon src={w.info.icon} name={w.info.name} />
              <span className="min-w-0 flex-1 truncate">{w.info.name}</span>
              <span className="text-xs text-ok">{busy === w.info.uuid ? "Check your wallet…" : "Detected"}</span>
            </button>
          ))}
          {missing.map((p) => {
            const open = phone && p.open;
            return (
              <a key={p.rdns} className={row} href={open ? open(window.location.href) : p.install} target="_blank" rel="noreferrer">
                <Icon name={p.name} />
                <span className="min-w-0 flex-1 truncate">{p.name}</span>
                <span className="text-xs text-ink-3">{open ? "Open app" : "Install"} ↗</span>
              </a>
            );
          })}
        </div>
        {onDemo && (
          <button className="mt-4 w-full text-center text-sm text-brand hover:underline" onClick={onDemo}>
            No wallet? Use a demo wallet
          </button>
        )}
        {error && <p role="alert" className="mt-4 rounded-lg bg-bad-soft px-3 py-2 text-sm text-bad">{error}</p>}
      </div>
    </dialog>
  );
}
