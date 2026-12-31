import '@fontsource-variable/bricolage-grotesque';
import '@fontsource/dm-mono/400.css';
import './style.css';
import { isAddress, parseEther, zeroAddress } from 'viem';
import { creature } from './creature.js';
import { TLD, REGISTRY, LAUNCH_PRICES } from './config.js';
import { X_LAYER } from './chain.js';
import * as reg from './registry.js';

const main = document.querySelector('main');
const walletBtn = document.querySelector('#wallet');
const toast = document.querySelector('#toast');

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const short = (a) => `${a.slice(0, 6)}…${a.slice(-4)}`;
const day = (s) => new Date(Number(s) * 1000).toLocaleDateString('en', { year: 'numeric', month: 'short', day: 'numeric' });
const explorer = (a) => `<a class="mono" href="${X_LAYER.blockExplorerUrls[0]}/address/${a}" target="_blank" rel="noopener">${short(a)}</a>`;
const full = (label) => `<span class="name">${esc(label)}<i>${TLD}</i></span>`;
const clean = (s) => s.trim().toLowerCase().replace(new RegExp(`\\${TLD}$`), '');
const same = (a, b) => !!a && !!b && a.toLowerCase() === b.toLowerCase();
const PRELAUNCH = `<p class="notice">The registry is not on X Layer yet, so names cannot be claimed or traded for now.</p>`;

let toastTimer;
function say(text) {
  toast.textContent = text;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.hidden = true; }, 6000);
}

// Runs a wallet action from a button, with progress and errors shown to the user.
async function act(button, done, fn) {
  const label = button.textContent;
  button.disabled = true;
  button.textContent = 'Waiting for wallet…';
  try {
    const result = await fn();
    say(done);
    return result ?? true;
  } catch (err) {
    say(reg.explain(err));
  } finally {
    button.disabled = false;
    button.textContent = label;
  }
}

const tile = (n) => `
  <a class="tile" href="#/name/${n.label}">
    ${creature(n.label)}
    ${full(n.label)}
    <span class="mono">${n.price && reg.active(n) ? reg.okb(n.price) : reg.active(n) ? `until ${day(n.expires)}` : 'expired'}</span>
  </a>`;
const tiles = (list, empty) => (list.length ? `<div class="tiles">${list.map(tile).join('')}</div>` : `<p class="empty">${empty}</p>`);

// ---- pages ----

async function home(el) {
  el.innerHTML = `
  <section class="hero">
    <div class="crowd" aria-hidden="true">${['moth', 'lantern', 'comet', 'nebula', 'tide', 'fig'].map((l) => `<span>${creature(l)}</span>`).join('')}</div>
    <figure id="specimen"></figure>
    <h1>Every wallet has a creature. Name yours.</h1>
    <p class="lead">A ${TLD} name replaces your address on X Layer. Type one and meet what lives in it.</p>
    <form id="find">
      <label for="q">Name or wallet address</label>
      <div class="field"><input id="q" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="48" placeholder="orbit"><b>${TLD}</b><button class="primary">Look up</button></div>
      <p id="status" role="status">Letters, digits and hyphens, 3 to 32 characters.</p>
    </form>
  </section>

  <section class="feature">
    <div><h2>Send to a word</h2><p>Open any name and send OKB to whoever holds it. The address is looked up on X Layer at that moment, so it follows the name when it changes hands.</p></div>
    <div class="demo pay"><span class="mono">0x71c4e09b…</span>${full('comet')}${creature('comet')}</div>
  </section>
  <section class="feature">
    <div><h2>Say who you are</h2><p>Add a short bio and a link, then choose one name as your primary. Apps can read all of it straight from the contract.</p></div>
    <div class="demo card">${creature('lantern')}<div>${full('lantern')}<p>Night-shift engineer. Keeps the lights on.</p></div></div>
  </section>
  <section class="feature">
    <div><h2>Sell it whole</h2><p>Set a price and keep the name in your wallet until a buyer turns up. Payment and name swap together, and you receive 97.5% of the price.</p><a href="#/market">See names for sale</a></div>
    <div class="demo card">${creature('moth')}<div>${full('moth')}<p>Example: sold for 4 OKB, seller receives 3.9 OKB.</p></div></div>
  </section>

  <section class="steps">
    <h2>From word to wallet</h2>
    <ol>
      <li><h3>Look it up</h3><p>Type a word. You see its creature at once, and whether anyone holds it.</p></li>
      <li><h3>Pay for the years</h3><p>Pick 1 to 10 years and confirm in your wallet. The name arrives as an NFT.</p></li>
      <li><h3>Put it to work</h3><p>Fill in the profile, get paid through it, or set a price and let it go.</p></li>
    </ol>
  </section>

  <section class="split">
    <h2>What a name costs</h2>
    <div>
      <table>
        <thead><tr><th>Length</th><th>Example</th><th>Per year</th></tr></thead>
        <tbody id="prices"></tbody>
      </table>
      <p>Register for 1 to 10 years, paid in OKB. After expiry the holder has 30 days to renew before anyone else can take the name.</p>
    </div>
  </section>

  <section class="split" id="faq">
    <h2>Before you claim</h2>
    <div>
      <details><summary>Do I really own the name?</summary><p>You hold it as an ERC-721 token until it expires. You can transfer it, sell it or renew it. The XENOID team cannot move it out of your wallet.</p></details>
      <details><summary>What can the team change?</summary><p>The yearly prices for new registrations and renewals. The 2.5% market fee is fixed in the contract. Both kinds of fee go to the contract owner.</p></details>
      <details><summary>What happens to my profile when I sell?</summary><p>The bio, link and listing are erased in the same transaction, so the buyer starts clean. The creature stays, because it is drawn from the name itself.</p></details>
      <details><summary>Which wallet do I need?</summary><p>Any browser wallet that supports EVM networks, such as OKX Wallet or MetaMask. The site adds X Layer for you. You need a little OKB for the price and the network fee.</p></details>
    </div>
  </section>`;

  const q = el.querySelector('#q');
  const status = el.querySelector('#status');
  const specimen = el.querySelector('#specimen');
  const show = (label) => {
    specimen.innerHTML = `${creature(label)}<figcaption>${full(label)}</figcaption>`;
  };
  show('orbit');

  let timer;
  let turn = 0;
  q.addEventListener('input', () => {
    const label = clean(q.value);
    const mine = ++turn;
    clearTimeout(timer);
    if (isAddress(q.value.trim())) { status.textContent = 'Look up the names this wallet holds.'; return; }
    if (label) show(label.slice(0, 32));
    if (!reg.isValid(label)) { status.textContent = 'Letters, digits and hyphens, 3 to 32 characters.'; return; }
    if (!reg.live) { status.textContent = 'Valid name. Claiming opens once the registry is on X Layer.'; return; }
    status.textContent = 'Checking…';
    timer = setTimeout(async () => {
      const text = await reg.read('available', label)
        .then((ok) => (ok ? `${label}${TLD} is free to claim.` : `${label}${TLD} is taken.`))
        .catch(() => 'X Layer did not answer. Try again in a moment.');
      if (mine === turn) status.textContent = text;
    }, 300);
  });
  el.querySelector('#find').addEventListener('submit', (e) => {
    e.preventDefault();
    const raw = q.value.trim();
    const label = clean(raw);
    if (isAddress(raw)) location.hash = `#/wallet/${raw}`;
    else if (reg.isValid(label)) location.hash = `#/name/${label}`;
    else status.textContent = 'That is not a valid name. Use 3 to 32 letters, digits or hyphens.';
  });

  const rows = [['3 characters', 'orb'], ['4 characters', 'moth'], ['5 characters', 'comet'], ['6 or more', 'lantern']];
  const p = await reg.prices();
  el.querySelector('#prices').innerHTML = rows.map(([len, ex], i) =>
    `<tr><td>${len}</td><td>${full(ex)}</td><td class="mono">${reg.okb(p[i])}</td></tr>`).join('');
}

async function explore(el) {
  el.innerHTML = '<h1>All names</h1><div id="list"></div>';
  const list = el.querySelector('#list');
  if (!reg.live) { list.innerHTML = PRELAUNCH; return; }
  list.innerHTML = '<p>Loading…</p>';
  const names = (await reg.allNames()).reverse();
  el.querySelector('h1').insertAdjacentHTML('afterend', '<label class="filter">Filter <input type="search" id="filter"></label>');
  const draw = (s) => { list.innerHTML = tiles(names.filter((n) => n.label.includes(s)), s ? 'No name contains that.' : 'Nobody has claimed a name yet.'); };
  draw('');
  el.querySelector('#filter').addEventListener('input', (e) => draw(clean(e.target.value)));
}

async function market(el) {
  el.innerHTML = '<h1>For sale</h1><div id="list"></div>';
  const list = el.querySelector('#list');
  if (!reg.live) { list.innerHTML = PRELAUNCH; return; }
  list.innerHTML = '<p>Loading…</p>';
  const names = (await reg.allNames()).filter((n) => n.price && reg.active(n)).sort((a, b) => (a.price < b.price ? -1 : 1));
  list.innerHTML = tiles(names, 'No names are for sale. To sell one, open it from My names and set a price.');
}

async function stats(el) {
  el.innerHTML = '<h1>Numbers</h1><div id="list"></div>';
  const list = el.querySelector('#list');
  if (!reg.live) { list.innerHTML = PRELAUNCH; return; }
  list.innerHTML = '<p>Loading…</p>';
  const [names, sales, volume] = await Promise.all([reg.allNames(), reg.read('salesCount'), reg.read('salesVolume')]);
  const holders = new Set(names.map((n) => n.owner)).size;
  const rows = [
    ['Names registered', names.length], ['Holders', holders],
    ['For sale now', names.filter((n) => n.price && reg.active(n)).length], ['Sales', sales], ['Sales volume', reg.okb(volume)],
  ];
  list.innerHTML = `<table class="stats"><tbody>${rows.map(([k, v]) => `<tr><th>${k}</th><td class="mono">${v}</td></tr>`).join('')}</tbody></table>
    <p>Read live from ${explorer(REGISTRY)}.</p>`;
}

async function wallet(el, address) {
  const who = address ?? reg.getAccount();
  if (who && !isAddress(who)) return missing(el);
  el.innerHTML = `<h1>${address ? `Names of ${short(address)}` : 'My names'}</h1><div id="list"></div>`;
  const list = el.querySelector('#list');
  if (!reg.live) { list.innerHTML = PRELAUNCH; return; }
  if (!who) { list.innerHTML = '<p class="empty">Connect your wallet to see the names it holds.</p>'; return; }
  list.innerHTML = '<p>Loading…</p>';
  const [names, primary] = await Promise.all([reg.read('namesOf', who), reg.read('primaryOf', who)]);
  list.innerHTML = (primary ? `<p>Primary name: ${full(primary)}</p>` : '') + tiles(names, 'This wallet holds no names yet.');
}

const yearsField = '<label>Years <input name="years" type="number" min="1" max="10" value="1" required></label>';

async function name(el, raw) {
  const label = clean(raw ?? '');
  if (!reg.isValid(label)) return missing(el);
  el.innerHTML = `<section class="profile"><figure>${creature(label)}</figure><div><h1>${full(label)}</h1><div id="body"><p>Loading…</p></div></div></section>`;
  const body = el.querySelector('#body');
  const perYear = (await reg.prices())[reg.tier(label)];
  if (!reg.live) { body.innerHTML = `<p>${reg.okb(perYear)} per year at launch.</p>${PRELAUNCH}`; return; }

  const id = await reg.read('idOf', label);
  const [n, free] = await Promise.all([reg.read('nameById', id), reg.read('available', label)]);
  const reload = () => route();
  const on = (sel, done, fn) => body.querySelector(sel)?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = new FormData(e.target);
    if (await act(e.submitter, done, () => fn(data))) reload();
  });
  const total = (form) => {
    const input = form.elements.years;
    const out = form.querySelector('output');
    const draw = () => { out.textContent = reg.okb(perYear * BigInt(Math.max(1, Math.trunc(+input.value) || 1))); };
    input.addEventListener('input', draw);
    draw();
  };

  if (free) {
    body.innerHTML = `<p>Nobody holds this name.</p>
      <form id="claim">${yearsField}
        <label class="check"><input type="checkbox" name="primary" checked> Make it my primary name</label>
        <p>Total <output class="mono"></output></p><button class="primary">Claim name</button></form>`;
    total(body.querySelector('#claim'));
    on('#claim', `${label}${TLD} is yours.`, (d) => {
      const years = BigInt(d.get('years'));
      return reg.write('register', [label, years, d.has('primary')], perYear * years);
    });
    return;
  }

  const mine = same(n.owner, reg.getAccount());
  const ok = reg.active(n);
  const link = /^https:\/\//i.test(n.link) ? `<a href="${esc(n.link)}" target="_blank" rel="noopener nofollow">${esc(n.link.slice(8))}</a>` : '';
  body.innerHTML = `
    ${n.bio ? `<p class="lead">${esc(n.bio)}</p>` : ''}${link ? `<p>${link}</p>` : ''}
    <dl><dt>Holder</dt><dd>${explorer(n.owner)}</dd><dt>${ok ? 'Expires' : 'Expired'}</dt><dd>${day(n.expires)}</dd>
    ${n.price && ok ? `<dt>Price</dt><dd class="mono">${reg.okb(n.price)}</dd>` : ''}</dl>
    ${!mine && ok && n.price ? `<form id="buy"><button class="primary">Buy for ${reg.okb(n.price)}</button></form>` : ''}
    ${!mine && ok ? `<form id="send"><h2>Send OKB</h2><label>Amount <input name="amount" inputmode="decimal" required placeholder="0.1"></label><button>Send to ${esc(label)}</button></form>` : ''}
    ${mine ? `
      <form id="list"><h2>${n.price ? 'Change the price' : 'Sell this name'}</h2><label>Price in OKB <input name="price" inputmode="decimal" required></label><button>${n.price ? 'Update price' : 'List for sale'}</button></form>
      ${n.price ? '<form id="unlist"><button>Take off the market</button></form>' : ''}
      <form id="edit"><h2>Profile</h2><label>Bio <textarea name="bio" maxlength="280" rows="3">${esc(n.bio)}</textarea></label>
        <label>Link <input name="link" type="url" maxlength="120" pattern="https://.*" placeholder="https://" value="${esc(n.link)}"></label><button>Save profile</button></form>
      <form id="primary"><button>Use as primary name</button></form>` : ''}
    <form id="renew"><h2>Renew</h2>${yearsField}<p>Total <output class="mono"></output></p><button>Renew name</button></form>`;
  total(body.querySelector('#renew'));

  const amount = (text) => {
    const v = String(text).trim().replace(',', '.');
    if (!/^\d+(\.\d{1,18})?$/.test(v) || parseEther(v) === 0n) throw new Error('Enter an amount above zero.');
    return parseEther(v);
  };
  on('#buy', `${label}${TLD} is yours.`, () => reg.write('buy', [id], n.price));
  on('#send', 'Sent.', async (d) => {
    const value = amount(d.get('amount'));
    const to = await reg.read('resolve', label); // the holder right now, not at page load
    if (to === zeroAddress) throw new Error('This name has expired.');
    if (!same(to, n.owner)) throw new Error('This name just changed hands. Reload before sending.');
    return reg.sendOkb(to, value);
  });
  on('#list', 'Listed for sale.', (d) => reg.write('list', [id, amount(d.get('price'))]));
  on('#unlist', 'No longer for sale.', () => reg.write('list', [id, 0n]));
  on('#edit', 'Profile saved.', (d) => reg.write('setProfile', [id, d.get('bio'), d.get('link')]));
  on('#primary', 'Primary name set.', () => reg.write('setPrimary', [id]));
  on('#renew', 'Renewed.', (d) => {
    const years = BigInt(d.get('years'));
    return reg.write('renew', [id, years], perYear * years);
  });
}

function deployPage(el) {
  if (reg.live) return missing(el);
  el.innerHTML = `<h1>Launch the registry</h1>
    <p>This publishes the XENOID contract to X Layer mainnet from your wallet and costs real OKB in network fees. The wallet you use becomes the owner: it receives the fees and can change yearly prices.</p>
    <p>Starting prices per year: ${LAUNCH_PRICES.map((p, i) => `${i + 3}${i === 3 ? '+' : ''} characters ${p} OKB`).join(', ')}.</p>
    <button class="primary" id="go">Deploy to X Layer</button><div id="out"></div>`;
  el.querySelector('#go').addEventListener('click', async (e) => {
    const address = await act(e.target, 'Contract deployed.', reg.deploy);
    if (address) el.querySelector('#out').innerHTML = `<p>Contract address, save it now:</p><p class="mono address">${address}</p><p>Set it as <code>VITE_REGISTRY</code> in your hosting settings and redeploy the site.</p>`;
  });
}

function missing(el) {
  el.innerHTML = '<h1>Nothing lives here</h1><p>That page or name does not exist. <a href="#/">Look up a name</a></p>';
}

// ---- shell ----

const pages = { '': home, explore, market, stats, wallet, name, deploy: deployPage };

async function route(scroll = false) {
  const [page = '', arg] = location.hash.replace(/^#\/?/, '').split('/');
  document.querySelectorAll('nav a').forEach((a) => a.toggleAttribute('aria-current', a.hash === `#/${page}`));
  // A fresh element per visit: a slow page that finishes late writes to a detached node.
  const el = document.createElement('div');
  el.className = 'page';
  main.replaceChildren(el);
  if (scroll) scrollTo(0, 0);
  try {
    await (pages[page] ?? missing)(el, arg);
  } catch (err) {
    console.error(err);
    el.insertAdjacentHTML('beforeend', '<p class="notice">X Layer did not answer. Check your connection and reload the page.</p>');
  }
}

walletBtn.addEventListener('click', () => {
  if (reg.getAccount()) location.hash = '#/wallet';
  else reg.connect().catch((err) => say(reg.explain(err)));
});
reg.onAccount((a) => {
  walletBtn.textContent = a ? short(a) : 'Connect wallet';
  if (/^#\/(wallet|name)/.test(location.hash)) route();
});
document.querySelector('#theme').addEventListener('click', () => {
  const root = document.documentElement;
  root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
  localStorage.setItem('theme', root.dataset.theme);
});
// Ctrl/Cmd K goes to the name search from any page.
function search() {
  if (!document.querySelector('#q')) {
    history.pushState(null, '', '#/');
    route(true);
  }
  document.querySelector('#q').focus();
}
document.querySelector('#search').addEventListener('click', search);
addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); search(); }
});
addEventListener('hashchange', () => route(true));
route();
reg.restore();
