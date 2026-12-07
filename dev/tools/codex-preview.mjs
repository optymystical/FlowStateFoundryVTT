// Renders the Codex window to static HTML pages (no Foundry needed), for design work on its layout and styles:
//   cd dev && node tools/codex-preview.mjs <folder> [page id ...]
// then open the files in a browser (or serve the folder). It uses the real template, the real stylesheet and the real pages; Foundry's own
// styles are stood in for by a few lines here, so colours and fonts are only close.
import { createRequire } from "node:module"; const require = createRequire(import.meta.url);
const H = require("handlebars"), fs = require("fs");
const out = process.argv[2];
if (!out) { console.error("usage: node tools/codex-preview.mjs <folder> [page id ...]"); process.exit(1); }
fs.mkdirSync(out, { recursive: true });
await import("../../module/store-catalog.mjs");
const C = await import("../../module/codex.mjs");
C.setStatuses(["dead", "unconscious", "prone", "fear", "grappled"].map(id => ({ id, name: id[0].toUpperCase() + id.slice(1), img: "" })));
globalThis.foundry = { applications: { api: { HandlebarsApplicationMixin: K => K, ApplicationV2: class { render() {} } }, instances: new Map() } };
globalThis.game = { user: { isGM: true } };
globalThis.ui = { notifications: { info() {} } };
const A = await import("../../module/codex-app.mjs");
H.registerHelper("eq", (a, b) => a === b);
const tpl = H.compile(fs.readFileSync(new URL("../../templates/codex.hbs", import.meta.url), "utf8"));
const css = fs.readFileSync(new URL("../../styles/flowstate.css", import.meta.url), "utf8");
const app = A.openCodex(); foundry.applications.instances.set("flowstate-codex", app);
const extra = Object.fromEntries(process.argv.slice(3).map(id => [id.replace(/[^a-z0-9]+/gi, "-"), id]));
const pages = { ...extra, contents: null, attack: "quick:attack", turn: "quick:turn", partone: "doc:rules/part-one-making-your-character", ch11: "doc:rules/ch11-combat-rules", grappling: "doc:rules/ch11-combat-rules/grappling", martial: "archetype:martial", cultures: "book:cultures", appendix: "appendix:materials", conditions: "quick:conditions" };
for (const [k, id] of Object.entries(pages)) {
  if (id) A.openCodex(id);
  const html = tpl(await app._prepareContext());
  fs.writeFileSync(`${out}/${k}.html`, `<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/css/all.min.css"><style>body{margin:0;font-family:Signika,Segoe UI,sans-serif;font-size:14px;background:#2b2a27;color:#e8e4d8}a{color:#e8a87c;text-decoration:none}.app{width:960px;height:760px;margin:10px auto;border:1px solid #555;background:#1e1d1b;display:flex}.window-content{flex:1;overflow:hidden}h2,h3,h4{font-family:inherit}button,input{background:#333;color:#eee;border:1px solid #666;border-radius:3px;height:28px}.fs-sub{opacity:.65;font-size:.85em}.hint{opacity:.7;font-style:italic}${css}</style><div class="app flowstate fs-codex"><div class="window-content">${html}</div></div>`);
}
console.log("written", Object.keys(pages).join(" "));
