// Address of the deployed XenoidRegistry on X Layer.
// Empty until launch: the site then shows its pre-launch state and enables #/deploy.
export const REGISTRY = import.meta.env.VITE_REGISTRY ?? '';

export const TLD = '.xeno';

// Yearly prices in OKB (3, 4, 5, 6+ characters) used at deployment and shown before launch.
// Afterwards the site always reads the live prices from the contract.
export const LAUNCH_PRICES = ['0.05', '0.03', '0.01', '0.002'];
