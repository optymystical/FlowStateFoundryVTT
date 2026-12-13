// The Forge window (catalog-app.mjs): its item type tabs, clicked the way Foundry's ApplicationV2 hands out clicks, in the Forge and in a shop's order.
import { createRequire } from "node:module";
import { readFileSync, readdirSync } from "node:fs";
import { installFoundry } from "./support/foundry.mjs";
const H = createRequire(import.meta.url)("handlebars");
installFoundry({ roll: () => 10, messages: [], uuids: new Map() });
game.user = { isGM: true };

/**
 * ApplicationV2's click handling, as Foundry 14.369 does it (client/applications/api/application.mjs, #onClickAction): `close`, `tab` and
 * `toggleControls` are Foundry's own and never reach an application's `actions`; a `tab` click needs `data-tab` or it does nothing.
 */
const RESERVED = ["close", "tab", "toggleControls"];
class ApplicationV2 {
  constructor() {
    const actions = {};
    const chain = [];
    for (let c = this.constructor; c && c !== Object; c = Object.getPrototypeOf(c)) if (Object.hasOwn(c, "DEFAULT_OPTIONS")) chain.unshift(c.DEFAULT_OPTIONS);
    for (const o of chain) Object.assign(actions, o.actions ?? {});
    this.options = { actions };
  }
  render() { this.renders = (this.renders ?? 0) + 1; }
  close() { this.closed = true; }
  changeTab(tab) { this.changedTab = tab; }
  _onClickTab(event) { const tab = event.target.dataset.tab; if (!tab || event.button !== 0) return; this.changeTab(tab); }
  _onClickAction() { this.unhandled = (this.unhandled ?? 0) + 1; }
  click(target) {
    const event = { target, button: 0, stopPropagation() {}, preventDefault() {} };
    const action = target.dataset.action;
    switch (action) {
      case "close": this.close(); break;
      case "tab": this._onClickTab(event); break;
      case "toggleControls": break;
      default: {
        let handler = this.options.actions[action];
        if (!handler) { this._onClickAction(event, target); break; }
        let buttons = [0];
        if (typeof handler === "object") { buttons = handler.buttons; handler = handler.handler; }
        if (buttons.includes(event.button)) handler?.call(this, event, target);
      }
    }
  }
}
foundry.applications = { api: { HandlebarsApplicationMixin: C => C, ApplicationV2 }, instances: new Map() };

await import("../../module/store-catalog.mjs");
const C = await import("../../module/catalog.mjs");
const { CatalogApp } = await import("../../module/catalog-app.mjs");
let fails = 0; const ok = (c, m) => { console.log(`  ${c ? "PASS" : "FAIL"} ${m}`); if (!c) fails++; };

H.registerHelper("or", (...a) => a.slice(0, -1).some(Boolean));
H.registerHelper("checked", v => (v ? "checked" : ""));
const root = new URL("../../", import.meta.url);
const tpl = H.compile(readFileSync(new URL("templates/catalog.hbs", root), "utf8"));

/** The window as drawn: its tab buttons (as elements with a dataset), the active one, and the keys of the rows listed. */
async function draw(app) {
  const html = tpl(await app._prepareContext({}));
  const nav = html.match(/<nav class="fs-cat-tabs">([\s\S]*?)<\/nav>/)[1];
  const tabs = [...nav.matchAll(/<button type="button" class="([^"]*)" data-action="([^"]*)" data-type="([^"]*)">([^<]*)<\/button>/g)]
    .map(m => ({ active: m[1] === "active", label: m[4], dataset: { action: m[2], type: m[3] } }));
  return { html, tabs, active: tabs.find(t => t.active)?.label, keys: [...html.matchAll(/data-entry-key="([^"]*)"/g)].map(m => m[1]) };
}
const typesOf = keys => [...new Set(keys.map(k => C.ITEM_CATALOG[k]?.type))].join();
/** Click a tab by its label, then draw the window again. */
async function clickTab(app, label) {
  const before = await draw(app), renders = app.renders;
  app.click(before.tabs.find(t => t.label === label));
  return { ...(await draw(app)), rendered: app.renders > renders, before };
}

console.log("== The Forge's item type tabs");
{ const app = CatalogApp.open();
  const first = await draw(app);
  ok(first.tabs.length === Object.keys(C.ITEM_TYPES).length && first.active === C.ITEM_TYPES.weapon.label && typesOf(first.keys) === "weapon",
    `It opens on Weapons, with a tab for each item type (${first.tabs.map(t => t.label).join(", ")})`);
  app.filters.weight = "heavy"; app.filters.material = "iron";
  const armor = await clickTab(app, C.ITEM_TYPES.armor.label);
  ok(armor.rendered && app.filters.type === "armor" && armor.active === C.ITEM_TYPES.armor.label && armor.keys.length > 0 && typesOf(armor.keys) === "armor",
    `Clicking Armor lists armor (${armor.before.keys.length} weapons → ${armor.keys.length} armors) and makes it the active tab`);
  ok(app.filters.weight === "" && app.filters.material === "", "…and drops the weapon filters (weight, material)");
  const foci = await clickTab(app, C.ITEM_TYPES.foci.label);
  ok(foci.rendered && app.filters.type === "foci" && foci.active === C.ITEM_TYPES.foci.label && foci.keys.length === 16 && typesOf(foci.keys) === "foci", "Clicking Foci lists the 16 Foci");
  let all = true;
  for (const [type, t] of Object.entries(C.ITEM_TYPES)) { const v = await clickTab(app, t.label); if (app.filters.type !== type || v.active !== t.label || (v.keys.length && typesOf(v.keys) !== type)) { all = false; console.log("   not", t.label); } }
  ok(all, "Every tab switches to its own type");
  ok(!app.unhandled && !app.changedTab, "No click was left to Foundry (its own tab navigation, or no handler)"); }

console.log("== Ordering from a shop");
{ const allows = e => e.rarity === "common";
  const order = { shop: () => "Hollow Anvil", buyer: () => "Ash", funds: () => "120 gp", types: ["armor", "foci", "gear"], maxGrade: 3, allows, price: () => "80 gp", lot: () => 0, buy: async () => {} };
  const app = CatalogApp.open({ order });
  const first = await draw(app);
  ok(first.tabs.map(t => t.dataset.type).join() === "armor,foci,gear" && first.active === C.ITEM_TYPES.armor.label && typesOf(first.keys) === "armor" && /Ordering from <strong>Hollow Anvil<\/strong>/.test(first.html),
    "Only the types the shop orders have a tab, and it opens on the first of them (Armor)");
  const foci = await clickTab(app, C.ITEM_TYPES.foci.label);
  ok(foci.rendered && app.filters.type === "foci" && foci.active === C.ITEM_TYPES.foci.label && foci.keys.length > 0 && typesOf(foci.keys) === "foci" && foci.keys.every(k => allows(C.ITEM_CATALOG[k])),
    `Clicking Foci lists the Foci the shop can order (${foci.keys.length})`);
  const gear = await clickTab(app, C.ITEM_TYPES.gear.label);
  ok(gear.rendered && app.filters.type === "gear" && gear.active === C.ITEM_TYPES.gear.label && typesOf(gear.keys) === "gear" && (gear.html.match(/data-action="order"/g) ?? []).length === gear.keys.length,
    "Clicking the gear tab lists its gear, each row with an Order button");
  const back = await clickTab(app, C.ITEM_TYPES.armor.label);
  ok(back.active === C.ITEM_TYPES.armor.label && typesOf(back.keys) === "armor" && !app.unhandled && !app.changedTab, "…and back to Armor"); }

console.log("== Action names Foundry keeps for itself");
{ const app = CatalogApp.open();
  const used = [...new Set([...readFileSync(new URL("templates/catalog.hbs", root), "utf8").matchAll(/data-action="([^"]*)"/g)].map(m => m[1]))];
  ok(used.every(a => typeof app.options.actions[a] === "function"), `Every button of the Forge has a handler (${used.join(", ")})`);
  // A custom action named close, tab or toggleControls never fires: Foundry answers those itself. A real tab (data-tab, changeTab) is Foundry's to handle.
  const bad = [];
  const files = [...readdirSync(new URL("templates/", root)).map(f => `templates/${f}`), ...readdirSync(new URL("module/", root)).filter(f => f.endsWith(".mjs")).map(f => `module/${f}`)];
  for (const f of files) {
    const text = readFileSync(new URL(f, root), "utf8");
    for (const m of text.matchAll(/<[^<>]*data-action=\\?"(close|tab|toggleControls)\\?"[^<>]*>/g)) if (!(m[1] === "tab" && /data-tab=/.test(m[0]))) bad.push(`${f}: ${m[0].slice(0, 80)}`);
    for (const m of text.matchAll(/\bactions:\s*\{([^{}]*)\}/g)) for (const r of RESERVED) if (new RegExp(`(^|[,{\\s])${r}\\s*:`).test(m[1])) bad.push(`${f}: actions.${r}`);
  }
  for (const b of bad) console.log("   ", b);
  ok(!bad.length, `No window names an action of its own close, tab or toggleControls (${files.length} files)`);
  const probe = new ApplicationV2(); let fired = 0;
  probe.options.actions.tab = () => fired++; probe.options.actions.itemType = () => fired++;
  probe.click({ dataset: { action: "tab", type: "armor" } });
  const afterTab = fired; probe.click({ dataset: { action: "itemType", type: "armor" } });
  ok(afterTab === 0 && fired === 1, "(the reason: a button with data-action=\"tab\" and no data-tab does nothing, whatever the window's actions say)"); }

console.log(fails ? `\n${fails} FAILED` : "\nAll Forge checks passed");
if (fails) process.exit(1);
