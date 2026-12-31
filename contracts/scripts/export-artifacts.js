// Copies the ABI + bytecode the /deploy page needs into lib/artifacts.json. Run with `npm run export`.
const fs = require("fs");
const path = require("path");

const want = { XenoRegistrar: "XenoRegistrar", XenoResolver: "XenoResolver", ManualPriceSource: "PriceSource", XenoController: "XenoController", NameMarket: "NameMarket" };
const out = {};
for (const [name, file] of Object.entries(want)) {
  const a = require(path.join(__dirname, "..", "artifacts", "src", `${file}.sol`, `${name}.json`));
  out[name] = { abi: a.abi, bytecode: a.bytecode };
}
fs.writeFileSync(path.join(__dirname, "..", "..", "lib", "artifacts.json"), JSON.stringify(out));
