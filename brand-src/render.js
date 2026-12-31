// Renders public/brand/*.png from og.html and public/icon.svg. Needs Playwright: node brand-src/render.js
const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");

(async () => {
  const out = (f) => path.join(__dirname, "..", "public", "brand", f);
  const mark = fs.readFileSync(path.join(__dirname, "..", "public", "icon.svg"), "utf8");
  const og = fs.readFileSync(path.join(__dirname, "og.html"), "utf8").replace("<!--MARK-->", mark);
  const css = og.slice(og.indexOf("<style>") + 7, og.indexOf("* { box-sizing"));
  const tmp = path.join(__dirname, ".render.html"); // next to og.html, so its font paths resolve
  const b = await chromium.launch();
  const shot = async (html, file, width, height, deviceScaleFactor = 1) => {
    fs.writeFileSync(tmp, html);
    const p = await b.newPage({ viewport: { width, height }, deviceScaleFactor });
    await p.goto("file://" + tmp);
    await p.evaluate(() => document.fonts.ready);
    await p.screenshot({ path: out(file), omitBackground: true });
    await p.close();
  };
  await shot(og, "xenoid-og.png", 1200, 630);
  await shot(`<style>*{margin:0}svg{display:block;width:180px}</style>${mark}`, "xenoid-avatar.png", 180, 180);
  await shot(
    `<style>${css} body{margin:0;display:flex;align-items:center;gap:14px;height:80px;color:#fff;font:400 60px/1 IS}svg{width:64px}i{color:#6fcde8}</style><body>${mark}<span>XENO<i>ID</i></span></body>`,
    "xenoid-wordmark-transparent.png", 300, 80, 2,
  );
  fs.unlinkSync(tmp);
  await b.close();
})();
