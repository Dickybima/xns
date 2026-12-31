// Draws the creature that belongs to a name. Same label, same creature, always.
const COATS = [
  ['#f0441c', '#15181b'], ['#2f5d50', '#f3c9b5'], ['#15181b', '#f0441c'],
  ['#e8a317', '#15181b'], ['#5a6fd6', '#f6e7c8'], ['#b8456b', '#d9dfe0'],
];

function random(label) {
  let h = 2166136261;
  for (const c of label) h = Math.imul(h ^ c.codePointAt(0), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const f = (n) => n.toFixed(1);

function closedCurve(pts) {
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const start = mid(pts.at(-1), pts[0]);
  return `M${start.map(f)}` + pts.map((p, i) => {
    const m = mid(p, pts[(i + 1) % pts.length]);
    return `Q${p.map(f)} ${m.map(f)}`;
  }).join('') + 'Z';
}

export function creature(label) {
  const r = random(label);
  const [coat, mark] = COATS[Math.floor(r() * COATS.length)];

  // Right half of the outline, then mirrored.
  const n = 7;
  const half = Array.from({ length: n }, (_, i) => {
    const a = -Math.PI / 2 + (Math.PI * (i + 0.5)) / n;
    const d = 38 + r() * 34;
    return [Math.cos(a) * d, Math.sin(a) * d];
  });
  const body = closedCurve([...half, ...half.map(([x, y]) => [-x, y]).reverse()]);

  // Four limbs on the diagonals, so every creature stands as an X.
  const w = 9 + r() * 9;
  const limb = (sy) => {
    const reach = 74 + r() * 16;
    const bend = 30 + r() * 40;
    const foot = 5 + r() * 9;
    return [1, -1].map((sx) =>
      `<path d="M${f(sx * 22)} ${f(sy * 22)}Q${f(sx * bend)} ${f(sy * 78)} ${f(sx * reach)} ${f(sy * reach)}" stroke-width="${f(w)}"/>` +
      `<circle cx="${f(sx * reach)}" cy="${f(sy * reach)}" r="${f(foot)}" fill="${coat}" stroke="none"/>`).join('');
  };
  const limbs = limb(-1) + limb(1);

  const eyes = 1 + Math.floor(r() * 4);
  const size = eyes === 1 ? 17 : 13 - eyes * 1.4;
  const y = -14 + r() * 12;
  const look = (r() - 0.5) * size * 0.7;
  const eye = Array.from({ length: eyes }, (_, i) => {
    const x = (i - (eyes - 1) / 2) * size * 2.35;
    return `<circle cx="${f(x)}" cy="${f(y)}" r="${f(size)}" fill="#fff"/>` +
      `<circle cx="${f(x + look)}" cy="${f(y + size * 0.15)}" r="${f(size * 0.48)}" fill="#15181b"/>`;
  }).join('');

  const spots = Array.from({ length: 1 + Math.floor(r() * 3) }, (_, i) => {
    const size = 2 + r() * 2;
    return [1, -1].map((s) => `<circle cx="${f(s * (6 + i * 9))}" cy="${f(26 + (i % 2) * 8)}" r="${f(size)}" fill="${mark}"/>`).join('');
  }).join('');

  return `<svg class="creature" viewBox="-108 -108 216 216" aria-hidden="true"><g fill="none" stroke="${coat}" stroke-linecap="round">${limbs}</g><path d="${body}" fill="${coat}"/>${spots}${eye}</svg>`;
}
