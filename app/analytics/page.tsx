"use client";

import { config, isPreview } from "@/lib/config";
import { useStore } from "@/lib/store";
import { formatNative } from "@/lib/names";

const LENGTHS = [
  { name: "3 characters", test: (n: number) => n === 3 },
  { name: "4 characters", test: (n: number) => n === 4 },
  { name: "5 characters", test: (n: number) => n === 5 },
  { name: "6 or more", test: (n: number) => n >= 6 },
];

export default function Analytics() {
  const { names, loading, error, salesCount, volume } = useStore();
  const owners = new Set(names.map((n) => n.owner.toLowerCase())).size;
  const cards: [string, string | number][] = [
    ["Active names", names.length],
    ["Owners", owners],
    ["For sale", names.filter((n) => n.listing).length],
    ["Sales", salesCount],
    ["Sales volume", volume === 0 ? `0 ${config.chain.nativeSymbol}` : formatNative(volume)],
  ];

  return (
    <div className="mx-auto max-w-5xl px-5 py-10">
      <p className="font-mono text-xs uppercase tracking-wider text-brand">Analytics</p>
      <h1 className="display mt-2 text-5xl sm:text-6xl">
        XENOID <span className="display-i">in numbers</span>
      </h1>
      <p className="mt-4 max-w-2xl text-ink-2">
        {isPreview ? "Sample figures. Live numbers appear once the contracts are deployed." : `Read live from the contracts on ${config.chain.name}.`}
      </p>

      <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {cards.map(([k, v]) => (
          <div key={k} className="card p-5">
            <p className="text-xs text-ink-3">{k}</p>
            <p className="mt-1 text-2xl font-bold">{loading ? "…" : v}</p>
          </div>
        ))}
      </div>
      {error && <p className="mt-6 rounded-lg bg-bad-soft px-3 py-2 text-sm text-bad">{error}</p>}

      <div className="card mt-6 p-5">
        <h2 className="font-semibold">Names by length</h2>
        <dl className="mt-4 space-y-3 text-sm">
          {LENGTHS.map(({ name, test }) => {
            const count = names.filter((n) => test(n.label.length)).length;
            return (
              <div key={name} className="grid grid-cols-[7rem_1fr_2.5rem] items-center gap-3">
                <dt className="text-ink-2">{name}</dt>
                <dd className="h-2 overflow-hidden rounded-full bg-bg-sunk">
                  <div className="h-full rounded-full bg-brand" style={{ width: `${names.length ? (count / names.length) * 100 : 0}%` }} />
                </dd>
                <dd className="text-right font-mono">{count}</dd>
              </div>
            );
          })}
        </dl>
      </div>
    </div>
  );
}
