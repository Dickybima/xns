# XENOID

`.xeno` names on **X Layer** (chain 196, paid in OKB): claim a name as an NFT, give it a profile, sell it on the
market. Built on the MontraID codebase.

- `/`: the web app (Next.js, Tailwind, viem, Privy)
- `/contracts`: Solidity contracts and tests (Hardhat)

```bash
npm install && npm run dev
cd contracts && npm install && npm test
```

After changing a contract, run `npm run export` in `contracts/` to refresh `lib/artifacts.json`.

## Launch

Until contract addresses are set, the site is a preview on sample data.

1. Host the site and open `/deploy` in a browser with a wallet. It sends six transactions and prints a JSON.
2. Put that JSON in `lib/deployment.json`, or in the `NEXT_PUBLIC_XENOID_CONTRACTS` environment variable, and rebuild.
3. Allow the site's domain in the Privy dashboard, or set `NEXT_PUBLIC_PRIVY_APP_ID` to a separate Privy app.
4. Refresh the OKB price at `/deploy` at least every 30 days: a stale price stops registrations and renewals.

Other settings: `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_XLAYER_RPC`, and `lib/config.ts` (X account, displayed prices).

## Differences from MontraID

- Fees go straight to the team wallet. There is no token, launchpad, buyback or keeper.
- Names and sales are listed by the contracts themselves, because X Layer's public RPC serves logs only 100 blocks at a time.

The contracts are not audited.
