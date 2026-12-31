import { subtask, type HardhatUserConfig } from "hardhat/config";
import { TASK_COMPILE_SOLIDITY_GET_SOLC_BUILD } from "hardhat/builtin-tasks/task-names";
import "@nomicfoundation/hardhat-toolbox";

// Use the compiler from the `solc` npm package, so building needs no separate download.
subtask(TASK_COMPILE_SOLIDITY_GET_SOLC_BUILD, async () => ({
  version: "0.8.26",
  longVersion: "0.8.26+commit.8a97fa7a",
  compilerPath: require.resolve("solc/soljson.js"),
  isSolcJs: true,
}));

const config: HardhatUserConfig = {
  solidity: {
    version: "0.8.26",
    settings: { optimizer: { enabled: true, runs: 500 }, evmVersion: "cancun", viaIR: true },
  },
  paths: { sources: "./src" },
  networks: { hardhat: { chainId: 196 } }, // same id as X Layer, so the site can run against `hardhat node`
};

export default config;
