"use client";

// Privy login (wallets + email with an embedded wallet) for the on-chain site.

import { PrivyProvider } from "@privy-io/react-auth";
import { config } from "./config";
import { xlayer } from "./chain";

export function XenoPrivyProvider({ children }: { children: React.ReactNode }) {
  return (
    <PrivyProvider
      appId={config.privyAppId}
      config={{
        loginMethods: ["wallet", "email"],
        appearance: {
          theme: "dark",
          accentColor: "#34b7dd",
          logo: "/brand/xenoid-wordmark-transparent.png",
          landingHeader: "Connect to XENOID",
          loginMessage: "Claim, use and trade .xeno names on X Layer.",
          showWalletLoginFirst: true,
          walletList: ["okx_wallet", "detected_ethereum_wallets", "metamask", "rabby_wallet", "coinbase_wallet", "wallet_connect"],
        },
        // Email users get a wallet made for them; wallet users keep their own.
        embeddedWallets: { ethereum: { createOnLogin: "users-without-wallets" } },
        defaultChain: xlayer,
        supportedChains: [xlayer],
      }}
    >
      {children}
    </PrivyProvider>
  );
}
