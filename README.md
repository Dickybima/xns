# XENOID

`.xeno` names on X Layer (chain 196): register, use as a profile, send OKB to, and sell.

- `contracts/XenoidRegistry.sol`: ERC-721 registry, profiles and market. Not audited.
- `src/`: the site (Vite, viem, no framework).

```bash
npm install
npm test          # contract tests on a local chain
npm run dev
npm run build     # static site in dist/
```

After editing the contract, run `npm run compile` to refresh `src/registry.json`.

## Launch

1. Host the site (any static host; build command `npm run build`, output `dist`).
2. Open `/#/deploy` and deploy from the wallet that should own the contract. Prices come from `src/config.js`.
3. Set `VITE_REGISTRY` to the contract address and rebuild.

The owner can call `withdraw()` to collect fees and `setYearlyPrice()` to change prices.
Registration has no commit-reveal step, so a pending claim could in principle be front-run.
