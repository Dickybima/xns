// Compiles the registry to src/registry.json (ABI + bytecode). Run after editing the contract.
import { readFileSync, writeFileSync } from 'node:fs';
import solc from 'solc';

const root = new URL('../', import.meta.url);
const file = 'contracts/XenoidRegistry.sol';
const input = {
  language: 'Solidity',
  sources: { [file]: { content: readFileSync(new URL(file, root), 'utf8') } },
  settings: {
    evmVersion: 'paris',
    optimizer: { enabled: true, runs: 200 },
    viaIR: true,
    outputSelection: { '*': { '*': ['abi', 'evm.bytecode.object'] } },
  },
};
const out = JSON.parse(solc.compile(JSON.stringify(input), {
  import: (path) => ({ contents: readFileSync(new URL(`node_modules/${path}`, root), 'utf8') }),
}));
const errors = (out.errors ?? []).filter((e) => e.severity === 'error');
if (errors.length) {
  console.error(errors.map((e) => e.formattedMessage).join('\n'));
  process.exit(1);
}
const c = out.contracts[file].XenoidRegistry;
writeFileSync(new URL('src/registry.json', root), JSON.stringify({ abi: c.abi, bytecode: `0x${c.evm.bytecode.object}` }));
console.log(`src/registry.json: ${c.evm.bytecode.object.length / 2} bytes`);
