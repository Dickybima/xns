// X Layer mainnet, in the shape wallet_addEthereumChain expects.
export const X_LAYER = {
  chainId: '0xc4', // 196
  chainName: 'X Layer Mainnet',
  nativeCurrency: { name: 'OKB', symbol: 'OKB', decimals: 18 },
  rpcUrls: ['https://rpc.xlayer.tech'],
  blockExplorerUrls: ['https://www.okx.com/web3/explorer/xlayer'],
};

// Connect an injected wallet and make sure it is on X Layer.
export async function connectWallet(provider = globalThis.ethereum) {
  if (!provider) throw new Error('No EVM wallet found');
  const [account] = await provider.request({ method: 'eth_requestAccounts' });
  try {
    await provider.request({
      method: 'wallet_switchEthereumChain',
      params: [{ chainId: X_LAYER.chainId }],
    });
  } catch (err) {
    // 4902: the wallet does not know this chain yet.
    if ((err.data?.originalError?.code ?? err.code) !== 4902) throw err;
    await provider.request({ method: 'wallet_addEthereumChain', params: [X_LAYER] });
  }
  return account;
}
