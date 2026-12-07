/**
 * Shops (Foundry side; shop-rules.mjs has the math): the Shop actor's sheet, buying and selling (always carried out by the GM's client, so a
 * player can never edit a shop or anyone's money directly), random stock, and the world's prices.
 *  - A shop's stock is its items: catalog copies at a Grade. The GM fills it from the Forge (drag entries onto the shop, or its + opens the Forge
 *    for it), by dragging items in, or with **Restock** from the shop's random rules. Each row can have its own price, a count, or unlimited stock.
 *  - Players browse a shop they can see (Observer or more), pick which of their characters is buying, and **Buy**; if the shop buys, they can
 *    **Sell** what they carry (not what's held, worn or attuned, natural or conjured) at its sell rate. What they sell joins its stock.
 *  - A shop can **regrade**: raise the Grade of an item a character owns, if the GM lets that shop work on its kind and rarity (nothing, by
 *    default), up to the shop's highest Grade, for the per-Grade price of each Grade gained plus the shop's surcharge.
 *  - A shop can **repair**: restore an item's lost Durability for the shop's rate (a quarter, by default) of the item's price × the fraction lost,
 *    and take **orders**: sell a copy of any catalog entry of the kinds and rarities the GM allows, at the shop's price, without stocking it.
 *  - **Restock** fills the shelves from the shop's random rules, or by rolling a linked RollTable (results: Items, or text naming catalog entries).
 *  - `game.flowstate.shops` (`shopApi`) lets a module create and configure shops.
 */
import { requestGM, GM_ACTIONS, AMMO_MAX, ammoCount, ammoLabel, isImprovised, theoryTier } from "./actions.mjs";
import { notCreature } from "./kinds.mjs";
import { getCurrencies } from "./currency.mjs";
import * as R from "./shop-rules.mjs";
import { DEFAULT_PRICING, DEFAULT_MARKET, sanitizePricing, buyPrice, sellPrice, unitPrice, stockOf, hasGrade, pay, earn, wealth, formatPrice, priceCurrency, pickStock, sanitizeRandom, DEFAULT_RANDOM,
  sanitizeRegrade, regradeBlock, regradeCost, gradeStep, REGRADE_TYPES, lotOf, canBeBought, entryItem, sanitizeRepair, repairBlock, repairCost, repairable, damageOf, REPAIR_TYPES,
  sanitizeOrders, takesOrders, orderBlock, parseStockText, findEntry, stockRoll } from "./shop-rules.mjs";
import { ITEM_TYPES, ITEM_CATALOG, itemData, listEntries } from "./catalog.mjs";
import { RARITIES } from "./martial.mjs";
import { CatalogApp, dropEntry } from "./catalog-app.mjs";
import { codexId, findPage } from "./codex.mjs";
import { esc, DialogV2, dialogHead } from "./html.mjs";

export const getPricing = () => { try { return sanitizePricing(game.settings.get("flowstate", "shopPricing")); } catch (err) { return sanitizePricing(DEFAULT_PRICING); } };
const money = () => { const defs = getCurrencies(); return { defs, unit: priceCurrency(defs, getPricing()) }; };

/** Can this user trade with this shop (see it), and buy or sell for this character (own it)? */
const canSee = (shop, user) => user.isGM || shop.testUserPermission(user, "OBSERVER");
const owns = (actor, user) => user.isGM || actor.testUserPermission(user, "OWNER");
/** What a character can't sell: what's in use, natural, conjured or Unarmed. */
export const unsellable = item => (item.system?.equipped || item.system?.attuned || item.system?.secondHand) ? "in use (unequip or unattune it first)"
  : item.system?.natural ? "natural" : item.flags?.flowstate?.made ? "conjured" : item.system?.weaponType === "unarmed" ? "Unarmed" : null;

/** Tell a user something about their trade (whispered to them and the GM). */
async function tell(user, shop, html) {
  const gms = game.users.filter(u => u.isGM).map(u => u.id);
  await ChatMessage.create({ whisper: [...new Set([user.id, ...gms])], speaker: ChatMessage.getSpeaker({ actor: shop }),
    content: `<div class="flowstate-card"><header class="fs-card-title">${esc(shop.name)}</header>${html}</div>` });
}

/** Strip a stock row's shop data off a copy going to a character. */
function forCharacter(stock, quantity) {
  const data = stock.toObject();
  delete data._id;
  if (data.flags?.flowstate) delete data.flags.flowstate.shop;
  for (const k of ["equipped", "attuned", "secondHand"]) if (k in (data.system ?? {})) data.system[k] = false;
  if (data.type === "gear") data.system.quantity = quantity;
  return data;
}
/** A stack of the same thing (same entry, Grade and per-copy changes, and no price of its own) to add to. */
const sameAs = (a, b) => a.type === b.type && (a.system?.base ?? "") === (b.system?.base ?? "") && (a.system?.grade ?? 0) === (b.system?.grade ?? 0)
  && JSON.stringify(a.system?.overrides ?? []) === JSON.stringify(b.system?.overrides ?? []) && a.name === b.name;

/* ---- The GM's side of a trade ---- */

GM_ACTIONS.shopBuy = async function ({ target, buyer, item, quantity = 1 }, senderId = null) {
  const user = (senderId && game.users.get(senderId)) || game.user;
  const shop = await fromUuid(target), who = await fromUuid(buyer);
  if (shop?.type !== "shop" || !who || notCreature(who) || !canSee(shop, user) || !owns(who, user)) return;
  if (!shop.system.open) return tell(user, shop, `<p>${esc(shop.name)} is closed.</p>`);
  const stock = shop.items.get(item);
  if (!stock) return tell(user, shop, "<p>That isn't for sale any more.</p>");
  if (!canBeBought(stock)) return tell(user, shop, `<p>${esc(stock.name)} is on show only: it isn't for sale.</p>`);
  const have = stockOf(stock), lot = lotOf(stock, getPricing());
  // Ammunition goes in lots under the Market formula (a short shelf, or a quiver nearly full, still sells what there is or what fits).
  let n = Math.max(1, Math.min(Math.ceil((Math.floor(quantity) || 1) / lot) * lot, have, stock.type === "gear" ? 1000 : 20));
  if (!(have >= 1)) return tell(user, shop, `<p>${esc(stock.name)} is sold out.</p>`);
  // What the buyer couldn't take is never charged for: ammunition past what they can carry, an improvised weapon with Improvise.
  if (stock.type === "gear" && stock.system.ammoType) {
    const room = AMMO_MAX - ammoCount(who, stock.system.ammoType);
    if (room < 1) return tell(user, shop, `<p>${esc(who.name)} can't carry any more ${esc(ammoLabel(stock.system.ammoType))} (${AMMO_MAX} at most).</p>`);
    n = Math.min(n, room);
  }
  if (isImprovised(stock) && theoryTier(who) >= 4) return tell(user, shop, `<p>${esc(who.name)} has Improvise (Martial Theory Tier 4): improvised weapons count as normal ones, so they don't carry one.</p>`);
  const { defs, unit } = money(), pricing = getPricing();
  const cost = buyPrice(stock, shop.system, pricing) * n;
  const paid = pay(defs, who.system.currency ?? {}, cost, unit);
  if (!paid.ok) return tell(user, shop, `<p>${esc(who.name)} can't afford ${n > 1 ? `${n} × ` : ""}${esc(stock.name)}: it costs ${esc(formatPrice(defs, cost, unit))}, and ${esc(formatPrice(defs, cost - paid.short, unit))} is all they have.</p>`);
  await who.update({ "system.currency": paid.amounts }, { flowstateSystem: true });
  if (stock.type === "gear") {
    const data = forCharacter(stock, n), stack = who.items.find(i => sameAs(i, data));
    if (stack) await stack.update({ "system.quantity": (stack.system.quantity ?? 0) + n }, { flowstateSystem: true });
    else await who.createEmbeddedDocuments("Item", [data], { flowstateSystem: true });
  } else await who.createEmbeddedDocuments("Item", Array.from({ length: n }, () => forCharacter(stock, 1)), { flowstateSystem: true });
  if (have !== Infinity) {
    const left = have - n;
    if (left <= 0) await stock.delete();
    else await stock.update(stock.type === "gear" ? { "system.quantity": left } : { "flags.flowstate.shop.count": left });
  }
  return tell(user, shop, `<p><strong>${esc(who.name)}</strong> buys ${n > 1 ? `${n} × ` : ""}<strong>${esc(stock.name)}</strong> for ${esc(formatPrice(defs, cost, unit))}.</p>`);
};

GM_ACTIONS.shopSell = async function ({ target, seller, item, quantity = 1 }, senderId = null) {
  const user = (senderId && game.users.get(senderId)) || game.user;
  const shop = await fromUuid(target), who = await fromUuid(seller);
  if (shop?.type !== "shop" || !who || notCreature(who) || !canSee(shop, user) || !owns(who, user)) return;
  if (!shop.system.open || !shop.system.buys) return tell(user, shop, `<p>${esc(shop.name)} isn't buying.</p>`);
  const it = who.items.get(item);
  if (!it || !ITEM_TYPES[it.type]) return;
  const why = unsellable(it);
  if (why) return tell(user, shop, `<p>${esc(it.name)} can't be sold: ${esc(why)}.</p>`);
  if (it.type === "gear" && (it.system.quantity ?? 1) < 1) return tell(user, shop, `<p>There is none of ${esc(it.name)} left to sell.</p>`);
  const n = it.type === "gear" ? Math.max(1, Math.min(Math.floor(quantity) || 1, it.system.quantity ?? 1)) : 1;
  const { defs, unit } = money(), pricing = getPricing();
  const value = sellPrice(it, shop.system, pricing) * n;
  const data = forCharacter(it, n);
  await who.update({ "system.currency": earn(defs, who.system.currency ?? {}, value, unit) }, { flowstateSystem: true });
  if (it.type === "gear" && (it.system.quantity ?? 1) > n) await it.update({ "system.quantity": it.system.quantity - n }, { flowstateSystem: true });
  else await it.delete({ flowstateSystem: true });
  const stack = shop.items.find(i => sameAs(i, data) && i.flags?.flowstate?.shop?.price == null && !i.flags?.flowstate?.shop?.infinite);
  if (stack) await stack.update(stack.type === "gear" ? { "system.quantity": (stack.system.quantity ?? 0) + n } : { "flags.flowstate.shop.count": stockOf(stack) + 1 });
  else await shop.createEmbeddedDocuments("Item", [{ ...data, flags: { ...(data.flags ?? {}), flowstate: { ...(data.flags?.flowstate ?? {}), shop: { count: 1 } } } }]);
  return tell(user, shop, `<p><strong>${esc(who.name)}</strong> sells ${n > 1 ? `${n} × ` : ""}<strong>${esc(it.name)}</strong> for ${esc(formatPrice(defs, value, unit))}.</p>`);
};

GM_ACTIONS.shopRegrade = async function ({ target, owner, item, grade }, senderId = null) {
  const user = (senderId && game.users.get(senderId)) || game.user;
  const shop = await fromUuid(target), who = await fromUuid(owner);
  if (shop?.type !== "shop" || !who || notCreature(who) || !canSee(shop, user) || !owns(who, user)) return;
  if (!shop.system.open) return tell(user, shop, `<p>${esc(shop.name)} is closed.</p>`);
  const it = who.items.get(item), rules = sanitizeRegrade(shop.system.regrade);
  if (!it) return;
  const why = regradeBlock(it, rules);
  if (why) return tell(user, shop, `<p>${esc(it.name)} can't be regraded here: ${esc(why)}.</p>`);
  const from = it.system.grade ?? 1, to = Math.min(rules.maxGrade, Math.max(from + 1, Math.floor(Number(grade)) || from + 1));
  const { defs, unit } = money();
  const cost = regradeCost(it, to, rules, getPricing());
  const paid = pay(defs, who.system.currency ?? {}, cost, unit);
  if (!paid.ok) return tell(user, shop, `<p>${esc(who.name)} can't afford to take ${esc(it.name)} to Grade ${to}: it costs ${esc(formatPrice(defs, cost, unit))}, and ${esc(formatPrice(defs, cost - paid.short, unit))} is all they have.</p>`);
  await who.update({ "system.currency": paid.amounts }, { flowstateSystem: true });
  await it.update({ "system.grade": to }, { flowstateSystem: true });
  return tell(user, shop, `<p><strong>${esc(who.name)}</strong>'s <strong>${esc(it.name)}</strong> goes from Grade ${from} to <strong>Grade ${to}</strong> for ${esc(formatPrice(defs, cost, unit))}.</p>`);
};

/** Repair: all the Durability an item has lost, for the shop's rate of its price × the fraction lost. */
GM_ACTIONS.shopRepair = async function ({ target, owner, item }, senderId = null) {
  const user = (senderId && game.users.get(senderId)) || game.user;
  const shop = await fromUuid(target), who = await fromUuid(owner);
  if (shop?.type !== "shop" || !who || notCreature(who) || !canSee(shop, user) || !owns(who, user)) return;
  if (!shop.system.open) return tell(user, shop, `<p>${esc(shop.name)} is closed.</p>`);
  const it = who.items.get(item), rules = sanitizeRepair(shop.system.repair);
  if (!it) return;
  const why = repairBlock(it, rules);
  if (why) return tell(user, shop, `<p>${esc(it.name)} can't be repaired here: ${esc(why)}.</p>`);
  const { defs, unit } = money(), { lost, max } = damageOf(it);
  const cost = repairCost(it, rules, getPricing());
  const paid = pay(defs, who.system.currency ?? {}, cost, unit);
  if (!paid.ok) return tell(user, shop, `<p>${esc(who.name)} can't afford to have ${esc(it.name)} repaired: it costs ${esc(formatPrice(defs, cost, unit))}, and ${esc(formatPrice(defs, cost - paid.short, unit))} is all they have.</p>`);
  await who.update({ "system.currency": paid.amounts }, { flowstateSystem: true });
  await it.update({ "system.wear": 0 }, { flowstateSystem: true });
  return tell(user, shop, `<p><strong>${esc(who.name)}</strong>'s <strong>${esc(it.name)}</strong> is repaired (${lost} of its ${max} Durability restored) for ${esc(formatPrice(defs, cost, unit))}.</p>`);
};

/** An order: a copy of a catalog entry the shop doesn't stock, if the GM lets it order that kind and rarity, at the shop's price. */
GM_ACTIONS.shopOrder = async function ({ target, buyer, key, grade = 1, quantity = 1 }, senderId = null) {
  const user = (senderId && game.users.get(senderId)) || game.user;
  const shop = await fromUuid(target), who = await fromUuid(buyer);
  if (shop?.type !== "shop" || !who || notCreature(who) || !canSee(shop, user) || !owns(who, user)) return;
  if (!shop.system.open) return tell(user, shop, `<p>${esc(shop.name)} is closed.</p>`);
  const rules = sanitizeOrders(shop.system.orders), e = ITEM_CATALOG[key], entry = e ? { key, ...e } : null;
  const why = !takesOrders(rules) ? "this shop doesn't take orders" : orderBlock(entry, rules);
  if (why) return tell(user, shop, `<p>${esc(entry?.name ?? "That")} can't be ordered here: ${esc(why)}.</p>`);
  const g = hasGrade(entryItem(entry)) ? Math.min(rules.maxGrade, Math.max(1, Math.floor(Number(grade)) || 1)) : 1;
  const priced = entryItem(entry, g), pricing = getPricing(), lot = lotOf(priced, pricing);
  let n = Math.max(1, Math.min(Math.ceil((Math.floor(quantity) || 1) / lot) * lot, entry.type === "gear" ? 1000 : 20));
  if (entry.type === "gear" && entry.system?.ammoType) {
    const room = AMMO_MAX - ammoCount(who, entry.system.ammoType);
    if (room < 1) return tell(user, shop, `<p>${esc(who.name)} can't carry any more ${esc(ammoLabel(entry.system.ammoType))} (${AMMO_MAX} at most).</p>`);
    n = Math.min(n, room);
  }
  if (isImprovised(priced) && theoryTier(who) >= 4) return tell(user, shop, `<p>${esc(who.name)} has Improvise (Martial Theory Tier 4): improvised weapons count as normal ones, so they don't carry one.</p>`);
  const { defs, unit } = money();
  const cost = buyPrice(priced, shop.system, pricing) * n;
  const paid = pay(defs, who.system.currency ?? {}, cost, unit);
  const label = `${n > 1 ? `${n} × ` : ""}${esc(entry.name)}${hasGrade(priced) ? ` (Grade ${g})` : ""}`;
  if (!paid.ok) return tell(user, shop, `<p>${esc(who.name)} can't afford to order ${label}: it costs ${esc(formatPrice(defs, cost, unit))}, and ${esc(formatPrice(defs, cost - paid.short, unit))} is all they have.</p>`);
  await who.update({ "system.currency": paid.amounts }, { flowstateSystem: true });
  if (entry.type === "gear") {
    const data = itemData(key, { grade: g });
    data.system.quantity = n;
    const stack = who.items.find(i => sameAs(i, data));
    if (stack) await stack.update({ "system.quantity": (stack.system.quantity ?? 0) + n }, { flowstateSystem: true });
    else await who.createEmbeddedDocuments("Item", [data], { flowstateSystem: true });
  } else await who.createEmbeddedDocuments("Item", Array.from({ length: n }, () => itemData(key, { grade: g })), { flowstateSystem: true });
  return tell(user, shop, `<p><strong>${esc(who.name)}</strong> orders <strong>${label}</strong> for ${esc(formatPrice(defs, cost, unit))}.</p>`);
};

/** A stock row's item data from a catalog key: { grade, quantity, price (the row's own), infinite, buyable (false: on show only) }. Null if the key isn't in the catalog. */
export function stockData(key, { grade = 1, quantity = 1, price = null, infinite = false, buyable = null } = {}) {
  const d = itemData(key, { grade });
  if (!d) return null;
  const n = Math.max(1, Math.floor(Number(quantity) || 1));
  // Ammunition is stocked in whole lots under the Market formula.
  const lot = lotOf(d, getPricing()), count = Math.ceil(n / lot) * lot;
  if (d.type === "gear") d.system.quantity = count;
  const row = d.type === "gear" ? {} : { count };
  if (price !== null && price !== undefined && price !== "" && Number.isFinite(Number(price))) row.price = Math.max(0, Math.floor(Number(price)));
  if (infinite) row.infinite = true;
  d.flags = { flowstate: { shop: row, ...(typeof buyable === "boolean" ? { buyable } : {}) } };
  return d;
}
/** A copy of an Item document (a table result, a module's stock list) as a stock row. */
function stockCopy(doc, { quantity = null, price = null, infinite = false } = {}) {
  const d = doc.toObject();
  delete d._id; delete d.folder; delete d.sort; delete d.ownership;
  for (const k of ["equipped", "attuned", "secondHand"]) if (k in (d.system ?? {})) d.system[k] = false;
  const n = Math.max(1, Math.floor(Number(quantity ?? (d.type === "gear" ? d.system?.quantity : 1)) || 1));
  if (d.type === "gear") d.system.quantity = n;
  const row = d.type === "gear" ? {} : { count: n };
  if (price !== null && price !== undefined && price !== "" && Number.isFinite(Number(price))) row.price = Math.max(0, Math.floor(Number(price)));
  if (infinite) row.infinite = true;
  d.flags = { ...(d.flags ?? {}), flowstate: { ...(d.flags?.flowstate ?? {}), shop: row } };
  return d;
}
/** The same thing rolled twice is one row with both counts (rows with a price of their own, or that never run out, stay as they are). */
function mergeRows(rows) {
  const out = [];
  for (const d of rows) {
    const f = d.flags?.flowstate?.shop ?? {};
    const twin = f.price == null && !f.infinite ? out.find(o => sameAs(o, d) && o.flags?.flowstate?.shop?.price == null && !o.flags?.flowstate?.shop?.infinite) : null;
    if (!twin) { out.push(d); continue; }
    if (twin.type === "gear") twin.system.quantity = (twin.system.quantity ?? 0) + (d.system.quantity ?? 0);
    else twin.flags.flowstate.shop.count = (twin.flags.flowstate.shop.count ?? 1) + (f.count ?? 1);
  }
  return out;
}

/**
 * Roll a table for stock: `rolls` rolls, each result one row. A result that is an Item (from the world or a compendium) is copied as it is; a
 * text result names a catalog entry by key or name, with an optional Grade, count and price (shop-rules.mjs `parseStockText`); a result's
 * `flags.flowstate.shop` ({ key, grade, gradeMin, gradeMax, quantity, price, infinite }) says the same and wins. Inner tables are rolled too.
 * Nothing is marked as drawn and nothing goes to chat. Returns { items, unknown } (the texts no entry matched).
 */
export async function tableStock(table, rolls = 1) {
  const entries = listEntries({ hidden: true }), items = [], unknown = [];
  const text = h => String(h ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  for (let i = 0; i < Math.max(1, Math.min(200, Math.floor(Number(rolls) || 1))); i++) {
    const { results = [] } = (await table.roll()) ?? {};
    for (const r of results) {
      const want = r.flags?.flowstate?.shop ?? {};
      const doc = r.documentUuid ? await fromUuid(r.documentUuid) : null;
      if (doc?.documentName === "Item" && ITEM_TYPES[doc.type] && !want.key) {
        const d = stockCopy(doc, want);
        if (want.grade && "grade" in (d.system ?? {})) d.system.grade = Math.max(1, Math.floor(Number(want.grade)) || 1);
        items.push(d);
        continue;
      }
      // Text: the result's name, or failing that its description.
      const tries = [doc?.name, text(r.name), text(r.description)].filter(Boolean);
      let made = null;
      for (const t of want.key ? [String(want.key)] : tries) {
        const p = parseStockText(t), e = findEntry(entries, p.ref);
        if (!e) continue;
        const g = want.grade ? { gradeMin: want.grade, gradeMax: want.grade } : { gradeMin: want.gradeMin ?? p.gradeMin, gradeMax: want.gradeMax ?? p.gradeMax };
        const row = stockRoll(e, { ...g, quantity: want.quantity ?? p.quantity });
        made = stockData(e.key, { ...row, price: want.price ?? p.price, infinite: !!want.infinite });
        break;
      }
      if (made) items.push(made); else unknown.push(tries[0] ?? "(an empty result)");
    }
  }
  return { items: mergeRows(items), unknown };
}

/**
 * GM: fill a shop (replacing its stock, or adding to it) from its random rules, or by rolling its linked RollTable. `source`: "random", "table",
 * or (null) the table if one is linked.
 */
export async function restock(shop, { replace = true, source = null } = {}) {
  if (!game.user.isGM) return;
  const useTable = source ? source === "table" : !!shop.system.table;
  let items = [];
  if (useTable) {
    const table = shop.system.table ? await fromUuid(shop.system.table) : null;
    if (table?.documentName !== "RollTable") return ui.notifications.warn(`${shop.name} has no roll table linked (or it is gone): drag one onto the shop's sheet.`);
    const got = await tableStock(table, shop.system.tableRolls ?? 8);
    items = got.items;
    if (got.unknown.length) ui.notifications.warn(`${table.name}: no catalog entry for ${[...new Set(got.unknown)].slice(0, 5).map(t => `"${t}"`).join(", ")}${new Set(got.unknown).size > 5 ? "…" : ""}.`);
    if (!items.length) return ui.notifications.warn(`${table.name} gave nothing to stock.`);
  } else {
    const picks = pickStock(listEntries({}), shop.system.random ?? {});
    if (!picks.length) return ui.notifications.warn("Nothing in the catalog matches the shop's random stock rules.");
    items = picks.map(p => stockData(p.key, p)).filter(Boolean);
  }
  if (replace && shop.items.size) await shop.deleteEmbeddedDocuments("Item", shop.items.map(i => i.id));
  await shop.createEmbeddedDocuments("Item", items);
  ui.notifications.info(`${shop.name}: ${items.length} item${items.length === 1 ? "" : "s"} ${replace ? "stocked" : "added"}${useTable ? " from its table" : ""}.`);
  return items.length;
}

/* ---- For modules: game.flowstate.shops ---- */

const SHOP_FIELDS = ["description", "open", "markup", "buys", "sellRate", "tableRolls"];
/** A shop's `system` data from a plain config (only what is given; rules are made safe; `table` may be a RollTable, its uuid, id or name). */
function shopSystem(config = {}) {
  const sys = {};
  for (const k of SHOP_FIELDS) if (config[k] !== undefined) sys[k] = config[k];
  if (config.random !== undefined) sys.random = sanitizeRandom({ ...DEFAULT_RANDOM, ...config.random });
  if (config.regrade !== undefined) sys.regrade = sanitizeRegrade(config.regrade);
  if (config.repair !== undefined) sys.repair = sanitizeRepair(config.repair);
  if (config.orders !== undefined) sys.orders = sanitizeOrders(config.orders);
  if (config.table !== undefined) {
    const t = config.table;
    sys.table = !t ? "" : typeof t === "string" ? (t.includes(".") ? t : (game.tables?.get(t) ?? game.tables?.getName(t))?.uuid ?? t) : t.uuid ?? "";
  }
  return sys;
}
/** A shop from the actor, its uuid, id or name. */
function shopOf(shop) {
  const a = typeof shop === "string" ? (shop.includes(".") ? fromUuidSync(shop) : game.actors.get(shop) ?? game.actors.getName(shop)) : shop;
  if (a?.type !== "shop") throw new Error(`flowstate | not a shop: ${typeof shop === "string" ? shop : shop?.name}`);
  return a;
}
const gmOnly = () => { if (!game.user.isGM) throw new Error("flowstate | only a GM can change a shop"); };

/**
 * The shop API (`game.flowstate.shops`; docs/SCHEMA.md has the fields). Everything that changes a shop needs a GM's client.
 *  - `create({ name, img, folder, ownership, stock, ...config })` → the new Shop actor. `config`: description, open, markup, buys, sellRate,
 *    random, regrade, repair, orders, table, tableRolls.
 *  - `configure(shop, config)`: change any of those (and `name`, `img`) on a shop; rules objects are replaced whole.
 *  - `stock(shop, rows, { replace })`: put rows on its shelves: `{ key, grade, quantity, price, infinite, buyable }` (a catalog key) or
 *    `{ uuid, quantity, price, infinite }` (an Item to copy). Returns how many rows were made.
 *  - `restock(shop, { replace, source })`: roll its table (`source: "table"`, the default when one is linked) or its random rules (`"random"`).
 *  - `price(what, { grade, shop })`: the price of an item or a catalog key (at a shop's markup when `shop` is given), in the price currency.
 *  - `rules`: the pure pricing functions (shop-rules.mjs).
 */
export const shopApi = {
  rules: R,
  async create({ name = "Shop", img = null, folder = null, ownership = null, stock = null, ...config } = {}) {
    gmOnly();
    const actor = await Actor.create({ name, type: "shop", ...(img ? { img } : {}), ...(folder ? { folder: folder.id ?? folder } : {}), ...(ownership ? { ownership } : {}), system: shopSystem(config) });
    if (actor && stock?.length) await shopApi.stock(actor, stock, { replace: true });
    return actor;
  },
  async configure(shop, { name, img, ...config } = {}) {
    gmOnly();
    const a = shopOf(shop), sys = shopSystem(config);
    // An object field merges on update, so a rules object given here is written key by key over the old one: lists are replaced, nothing is left behind.
    await a.update({ ...(name !== undefined ? { name } : {}), ...(img !== undefined ? { img } : {}), ...Object.fromEntries(Object.entries(sys).map(([k, v]) => [`system.${k}`, v])) });
    return a;
  },
  async stock(shop, rows = [], { replace = false } = {}) {
    gmOnly();
    const a = shopOf(shop), items = [];
    for (const r of rows ?? []) {
      if (r?.uuid) {
        const doc = await fromUuid(r.uuid);
        if (doc?.documentName === "Item" && ITEM_TYPES[doc.type]) { const d = stockCopy(doc, r); if (typeof r.buyable === "boolean") d.flags.flowstate.buyable = r.buyable; items.push(d); }
        else console.warn(`flowstate | shop stock: no item at ${r.uuid}`);
      } else {
        const d = r?.key ? stockData(r.key, r) : null;
        if (d) items.push(d); else console.warn(`flowstate | shop stock: no catalog entry "${r?.key}"`);
      }
    }
    if (replace && a.items.size) await a.deleteEmbeddedDocuments("Item", a.items.map(i => i.id));
    if (items.length) await a.createEmbeddedDocuments("Item", items);
    return items.length;
  },
  restock(shop, options = {}) { gmOnly(); return restock(shopOf(shop), options); },
  price(what, { grade = 1, shop = null } = {}) {
    const e = typeof what === "string" ? ITEM_CATALOG[what] : null;
    const item = typeof what === "string" ? (e ? entryItem(e, grade) : null) : what;
    if (!item) return null;
    return shop ? buyPrice(item, shopOf(shop).system, getPricing()) : Math.ceil(unitPrice(item, getPricing()));
  }
};

/* ---- The world's prices ---- */

async function editPricing() {
  const p = getPricing(), defs = getCurrencies(), unit = priceCurrency(defs, p);
  const row = (label, name, v, step = "1") => `<div class="form-group"><label>${esc(label)}</label><div class="form-fields"><input type="number" name="${name}" value="${v}" min="0" step="${step}"></div></div>`;
  const m = p.market, TYPE = { light: "Light (a weapon or armor)", heavy: "Heavy weapon", mediumArmor: "Medium armor", heavyArmor: "Heavy armor", titanicArmor: "Titanic armor" };
  const content = `<div class="flowstate-dialog fs-shop-pricing">
    <div class="form-group"><label>Prices are worked out</label><div class="form-fields"><select name="mode">
      <option value="rarity" ${p.mode === "rarity" ? "selected" : ""}>By rarity (a flat price, plus an amount per Grade)</option>
      <option value="market" ${p.mode === "market" ? "selected" : ""}>By the Market formula</option></select></div>
      <p class="hint">Either way an item with a catalog price of its own costs that, and a shop's markup and sell rate are percentages of the result.</p></div>
    <div class="form-group"><label>Prices are in</label><div class="form-fields"><select name="currency">${defs.map(c => `<option value="${c.id}" ${c.id === unit ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select></div>
      <p class="hint">Any currency that merges into it (or that it merges into) pays at its worth.</p></div>
    ${dialogHead("By rarity")}
    <p class="hint">An item costs the price for its rarity, plus the per-Grade amount for each Grade above 1. (Under the Market formula this still prices Misc items.)</p>
    ${Object.entries(RARITIES).map(([k, l]) => row(`${l}`, `r-${k}`, p.rarity[k] ?? 0)).join("")}
    ${row("Each Grade above 1 adds", "perGrade", p.perGrade)}
    ${dialogHead("The Market formula")}
    <p class="hint">Weapons, armor, Foci, Shrouds and Icons: (base + per Grade × Grade) × item type × material work × rarity. A material's work comes from its text (half ×½, twice ×2, four times ×4).</p>
    ${row("Base", "m-base", m.base, "any")}
    ${row("Per Grade", "m-perGrade", m.perGrade, "any")}
    ${Object.entries(TYPE).map(([k, l]) => row(`Item type: ${l} ×`, `mt-${k}`, m.type[k], "any")).join("")}
    ${Object.entries(RARITIES).map(([k, l]) => row(`Rarity: ${l} ×`, `mr-${k}`, m.rarity[k], "any")).join("")}
    ${row("An Affix costs this ×", "m-affix", m.affix, "any")}
    ${Object.entries(RARITIES).map(([k, l]) => row(`Affix: ${l} ×`, `ma-${k}`, m.affixRarity[k], "any")).join("")}
    ${row("Ammunition, a round (× rarity)", "m-ammo", m.ammo, "any")}
    ${row("Ammunition is sold in lots of", "m-ammoLot", m.ammoLot)}
  </div>`;
  const v = await DialogV2().prompt({ window: { title: "Shop prices" }, position: { width: 520 }, content, rejectClose: false,
    ok: { label: "Save", icon: "fa-solid fa-floppy-disk", callback: (e, b) => Object.fromEntries([...b.form.elements].filter(el => el.name).map(el => [el.name, el.value])) } });
  if (!v) return;
  const pick = (prefix, def) => Object.fromEntries(Object.keys(def).map(k => [k, v[`${prefix}-${k}`]]));
  await game.settings.set("flowstate", "shopPricing", sanitizePricing({ mode: v.mode, rarity: pick("r", RARITIES), perGrade: v.perGrade, currency: v.currency,
    market: { base: v["m-base"], perGrade: v["m-perGrade"], type: pick("mt", DEFAULT_MARKET.type), rarity: pick("mr", RARITIES), affix: v["m-affix"], affixRarity: pick("ma", RARITIES),
      ammo: v["m-ammo"], ammoLot: v["m-ammoLot"] } }));
  ui.notifications.info("Shop prices saved.");
  for (const app of foundry.applications.instances.values()) if (app.document?.type === "shop" && app.rendered) app.render();
}

/* ---- The sheet ---- */

function makeShopSheet() {
  const { HandlebarsApplicationMixin } = foundry.applications.api;
  const { ActorSheetV2 } = foundry.applications.sheets;
  class ShopSheet extends HandlebarsApplicationMixin(ActorSheetV2) {
    static DEFAULT_OPTIONS = {
      classes: ["flowstate", "sheet", "actor", "fs-shop"],
      position: { width: 720, height: 760 },
      window: { resizable: true },
      form: { submitOnChange: true },
      actions: { buy: ShopSheet.onBuy, sell: ShopSheet.onSell, restock: ShopSheet.onRestock, addRandom: ShopSheet.onAddRandom, openForge: ShopSheet.onForge,
        removeStock: ShopSheet.onRemove, editStock: ShopSheet.onEditStock, pricing: () => editPricing(), toggleInfinite: ShopSheet.onInfinite, regrade: ShopSheet.onRegrade,
        repair: ShopSheet.onRepair, order: ShopSheet.onOrder, toggleBuyable: ShopSheet.onBuyable, restockTable: ShopSheet.onRestockTable, addTable: ShopSheet.onAddTable,
        clearTable: ShopSheet.onClearTable, openTable: ShopSheet.onOpenTable }
    };
    static PARTS = { sheet: { template: "systems/flowstate/templates/shop-sheet.hbs", scrollable: [".fs-shop-scroll"] } };

    buyerUuid = null;

    /** A player looks at a shop as an Observer, and Foundry disables every control of a sheet its user can't edit: trading stays on (the GM-only fields aren't drawn for them). */
    _toggleDisabled(disabled) {
      super._toggleDisabled?.(disabled);
      if (!disabled) return;
      for (const el of this.element?.querySelectorAll?.('[data-buyer], [data-qty], [data-regrade-to], [data-action="buy"], [data-action="sell"], [data-action="regrade"], [data-action="repair"], [data-action="order"]') ?? []) el.disabled = false;
    }

    /** Characters this user may trade for: theirs (the GM: any character or NPC, the selected token's first). */
    buyers() {
      const list = game.actors.filter(a => !notCreature(a) && (game.user.isGM ? a.hasPlayerOwner || a.type === "character" : a.isOwner));
      const sel = canvas?.tokens?.controlled?.map(t => t.actor).filter(a => a && !notCreature(a) && (game.user.isGM || a.isOwner)) ?? [];
      return [...new Set([...sel, game.user.character, ...list].filter(Boolean))];
    }

    async _prepareContext(options) {
      const context = await super._prepareContext(options);
      const shop = this.document, sys = shop.system, gm = game.user.isGM, pricing = getPricing();
      const { defs, unit } = money();
      const buyers = this.buyers();
      const buyer = buyers.find(a => a.uuid === this.buyerUuid) ?? buyers[0] ?? null;
      this.buyerUuid = buyer?.uuid ?? null;
      const funds = buyer ? wealth(defs, buyer.system.currency ?? {}, unit) : 0;
      const stock = shop.items.contents.sort((a, b) => a.name.localeCompare(b.name)).map(i => {
        const left = stockOf(i), f = i.flags?.flowstate?.shop ?? {}, forSale = canBeBought(i);
        // Ammunition goes in lots under the Market formula: the row's price is a lot's (or what is left of one).
        const lot = Math.min(lotOf(i, pricing), Math.max(1, left)), price = buyPrice(i, sys, pricing) * lot;
        return { id: i.id, name: i.name, img: i.img, grade: hasGrade(i) ? i.system.grade : "", rarity: RARITIES[i.system.rarity] ?? "", gear: i.type === "gear",
          stock: left === Infinity ? "∞" : left, count: i.type === "gear" ? i.system.quantity : (f.count ?? 1), infinite: !!f.infinite, ownPrice: f.price ?? "",
          price: formatPrice(defs, price, unit), lot: lot > 1 ? lot : 0, qty: lot, forSale, affordable: funds >= price, canBuy: sys.open && !!buyer && left >= 1 && forSale,
          codex: i.system.base && findPage(codexId.item(i.system.base)) ? codexId.item(i.system.base) : null };
      });
      const sell = sys.buys && buyer ? buyer.items.contents.filter(i => ITEM_TYPES[i.type]).sort((a, b) => a.name.localeCompare(b.name)).map(i => {
        const why = unsellable(i);
        return { id: i.id, name: i.name, img: i.img, grade: hasGrade(i) ? i.system.grade : "", gear: i.type === "gear", quantity: i.system.quantity ?? 1,
          price: formatPrice(defs, sellPrice(i, sys, pricing), unit), why };
      }) : [];
      const random = sanitizeRandom(sys.random ?? DEFAULT_RANDOM);
      // Regrading: the buyer's items of a kind this shop works on, each with the cost of one Grade (the number box picks how many).
      const rg = sanitizeRegrade(sys.regrade);
      const regrade = rg.types.length && rg.rarities.length && buyer ? buyer.items.contents.filter(i => rg.types.includes(i.type) && hasGrade(i))
        .sort((a, b) => a.name.localeCompare(b.name)).map(i => {
          const why = regradeBlock(i, rg), g = i.system.grade ?? 1;
          return { id: i.id, name: i.name, img: i.img, grade: g, why, next: g + 1, max: rg.maxGrade, perGrade: gradeStep(i, pricing) * (100 + rg.surcharge) / 100,
            cost: why ? "" : formatPrice(defs, regradeCost(i, g + 1, rg, pricing), unit) };
        }) : [];
      // Repairs: the buyer's damaged items of a kind this shop works on.
      const rp = sanitizeRepair(sys.repair), repairOn = !!(rp.types.length && rp.rarities.length);
      const repair = repairOn && buyer ? buyer.items.contents.filter(i => rp.types.includes(i.type) && repairable(i) && damageOf(i).lost > 0)
        .sort((a, b) => a.name.localeCompare(b.name)).map(i => {
          const why = repairBlock(i, rp), { lost, max } = damageOf(i), cost = why ? 0 : repairCost(i, rp, pricing);
          return { id: i.id, name: i.name, img: i.img, durability: `${max - lost} / ${max}`, why, cost: why ? "" : formatPrice(defs, cost, unit), affordable: funds >= cost };
        }) : [];
      // Orders: what this shop can get from the catalog.
      const od = sanitizeOrders(sys.orders), ordersOn = takesOrders(od);
      const orderText = ordersOn ? `${od.rarities.map(k => RARITIES[k] ?? k).join(" or ")} ${od.types.map(k => ITEM_TYPES[k]?.label ?? k).join(", ")}${od.maxGrade > 1 ? `, up to Grade ${od.maxGrade}` : ""}` : "";
      const table = sys.table ? fromUuidSync(sys.table) : null;
      return Object.assign(context, {
        repair, repairOn, rp, ordersOn, od, orderText,
        repairKinds: REPAIR_TYPES.map(k => ({ key: k, label: ITEM_TYPES[k]?.label ?? k, on: rp.types.includes(k) })),
        repairRarities: Object.entries(RARITIES).map(([k, l]) => ({ key: k, label: l, on: rp.rarities.includes(k) })),
        orderKinds: Object.entries(ITEM_TYPES).map(([k, t]) => ({ key: k, label: t.label, on: od.types.includes(k) })),
        orderRarities: Object.entries(RARITIES).map(([k, l]) => ({ key: k, label: l, on: od.rarities.includes(k) })),
        table: sys.table ? { name: table?.name ?? "", missing: !table } : null, market: pricing.mode === "market",
        regrade, regradeOn: !!(rg.types.length && rg.rarities.length), rg,
        regradeKinds: REGRADE_TYPES.map(k => ({ key: k, label: ITEM_TYPES[k]?.label ?? k, on: rg.types.includes(k) })),
        regradeRarities: Object.entries(RARITIES).map(([k, l]) => ({ key: k, label: l, on: rg.rarities.includes(k) })),
        shop, sys, gm, stock, sell, buyer: buyer ? { uuid: buyer.uuid, name: buyer.name, funds: formatPrice(defs, funds, unit) } : null,
        buyers: buyers.map(a => ({ uuid: a.uuid, name: a.name, selected: a.uuid === this.buyerUuid })),
        random, kinds: Object.entries(ITEM_TYPES).map(([k, t]) => ({ key: k, label: t.label, on: random.types.includes(k) })),
        rarities: Object.entries(RARITIES).map(([k, l]) => ({ key: k, label: l, on: random.rarities.includes(k) })),
        unitName: defs.find(c => c.id === unit)?.name ?? ""
      });
    }

    _onRender(context, options) {
      super._onRender?.(context, options);
      const root = this.element;
      root.querySelector("[data-buyer]")?.addEventListener("change", ev => { this.buyerUuid = ev.currentTarget.value; this.render(); });
      // Regrade: the cost follows the Grade picked (the GM's side works it out again when it's paid).
      const { defs, unit } = money();
      for (const input of root.querySelectorAll("[data-regrade-to]")) {
        input.addEventListener("change", ev => ev.stopPropagation());
        input.addEventListener("input", () => {
          const row = input.closest("[data-item-id]"), from = Number(row.dataset.grade) || 1, to = Math.max(from + 1, Math.min(Number(input.max) || from + 1, Math.floor(Number(input.value)) || from + 1));
          const cost = Math.ceil(Number(row.dataset.perGrade) * (to - from));
          const out = row.querySelector("[data-regrade-cost]");
          if (out) out.textContent = formatPrice(defs, cost, unit);
        });
      }
      if (!game.user.isGM) return;
      // A stock row's own price and count.
      for (const input of root.querySelectorAll("[data-stock-field]")) {
        input.addEventListener("change", async ev => {
          ev.stopPropagation();
          const item = this.document.items.get(input.closest("[data-item-id]")?.dataset.itemId);
          if (!item) return;
          const v = input.value === "" ? null : Math.max(0, Math.floor(Number(input.value) || 0));
          if (input.dataset.stockField === "price") await item.update({ "flags.flowstate.shop.price": v });
          else if (item.type === "gear") await item.update({ "system.quantity": v ?? 0 });
          else await item.update({ "flags.flowstate.shop.count": Math.max(1, v ?? 1) });
        });
      }
      // The regrade rules' checkboxes (kinds, rarities) are kept as lists too.
      for (const box of root.querySelectorAll("[data-regrade-list]")) {
        box.addEventListener("change", ev => {
          ev.stopPropagation();
          const list = box.dataset.regradeList, on = [...root.querySelectorAll(`[data-regrade-list="${list}"]`)].filter(b => b.checked).map(b => b.value);
          return this.document.update({ [`system.regrade.${list}`]: on });
        });
      }
      // The repair and order rules' checkboxes too (`data-rule-list="repair.types"`).
      for (const box of root.querySelectorAll("[data-rule-list]")) {
        box.addEventListener("change", ev => {
          ev.stopPropagation();
          const list = box.dataset.ruleList, on = [...root.querySelectorAll(`[data-rule-list="${list}"]`)].filter(b => b.checked).map(b => b.value);
          return this.document.update({ [`system.${list}`]: on });
        });
      }
      // The random rules' checkboxes (kinds, rarities) are kept as lists.
      for (const box of root.querySelectorAll("[data-random-list]")) {
        box.addEventListener("change", ev => {
          ev.stopPropagation();
          const list = box.dataset.randomList, on = [...root.querySelectorAll(`[data-random-list="${list}"]`)].filter(b => b.checked).map(b => b.value);
          return this.document.update({ [`system.random.${list}`]: on });
        });
      }
    }

    /** Items dragged from the Forge (or another sheet) join the stock. */
    async _onDrop(event) {
      let data = null;
      try { data = JSON.parse(event.dataTransfer?.getData("text/plain") || "null"); } catch (err) { data = null; }
      if (data?.type === "FlowStateCatalog") { event.preventDefault?.(); return game.user.isGM ? dropEntry(this.document, data) : false; }
      if (!game.user.isGM) return false;
      // A RollTable dragged onto the shop is linked: Restock from the table rolls it.
      if (data?.type === "RollTable" && data.uuid) { event.preventDefault?.(); await this.document.update({ "system.table": data.uuid }); return true; }
      return super._onDrop(event);
    }

    #row(target) { return target.closest("[data-item-id]")?.dataset.itemId; }
    #qty(target) { return Math.max(1, Math.floor(Number(target.closest("[data-item-id]")?.querySelector("[data-qty]")?.value) || 1)); }

    static onBuy(event, target) {
      if (!this.buyerUuid) return ui.notifications.warn("Pick who is buying first.");
      return requestGM("shopBuy", { target: this.document.uuid, buyer: this.buyerUuid, item: this.#row(target), quantity: this.#qty(target) });
    }
    static onSell(event, target) {
      if (!this.buyerUuid) return ui.notifications.warn("Pick who is selling first.");
      return requestGM("shopSell", { target: this.document.uuid, seller: this.buyerUuid, item: this.#row(target), quantity: this.#qty(target) });
    }
    static onRegrade(event, target) {
      if (!this.buyerUuid) return ui.notifications.warn("Pick whose item it is first.");
      const row = target.closest("[data-item-id]");
      const grade = Math.floor(Number(row?.querySelector("[data-regrade-to]")?.value) || 0);
      return requestGM("shopRegrade", { target: this.document.uuid, owner: this.buyerUuid, item: this.#row(target), grade });
    }
    static onRepair(event, target) {
      if (!this.buyerUuid) return ui.notifications.warn("Pick whose item it is first.");
      return requestGM("shopRepair", { target: this.document.uuid, owner: this.buyerUuid, item: this.#row(target) });
    }
    /** Order from the catalog: the Forge opens on what this shop can order, at its prices. */
    static onOrder() {
      if (!this.buyerUuid) return ui.notifications.warn("Pick who is buying first.");
      const shop = this.document, sheet = this, rules = () => sanitizeOrders(shop.system.orders);
      if (!takesOrders(rules())) return ui.notifications.warn(`${shop.name} doesn't take orders.`);
      const who = () => fromUuidSync(sheet.buyerUuid);
      return CatalogApp.open({ type: rules().types[0], order: {
        get types() { return rules().types; }, get maxGrade() { return rules().maxGrade; },
        shop: () => shop.name, buyer: () => who()?.name ?? "",
        funds: () => { const { defs, unit } = money(); return formatPrice(defs, wealth(defs, who()?.system.currency ?? {}, unit), unit); },
        allows: e => !orderBlock(e, rules()),
        lot: e => lotOf(entryItem(e), getPricing()),
        price: (e, grade) => {
          const { defs, unit } = money(), pricing = getPricing(), it = entryItem(e, grade), lot = lotOf(it, pricing);
          return `${formatPrice(defs, buyPrice(it, shop.system, pricing) * lot, unit)}${lot > 1 ? ` for ${lot}` : ""}`;
        },
        buy: (key, grade, quantity) => requestGM("shopOrder", { target: shop.uuid, buyer: sheet.buyerUuid, key, grade, quantity })
      } });
    }
    static onBuyable(event, target) {
      const item = this.document.items.get(this.#row(target));
      return item?.update({ "flags.flowstate.buyable": !canBeBought(item) });
    }
    static onRestock() { return restock(this.document, { replace: true, source: "random" }); }
    static onAddRandom() { return restock(this.document, { replace: false, source: "random" }); }
    static onRestockTable() { return restock(this.document, { replace: true, source: "table" }); }
    static onAddTable() { return restock(this.document, { replace: false, source: "table" }); }
    static onClearTable() { return this.document.update({ "system.table": "" }); }
    static async onOpenTable() { return (await fromUuid(this.document.system.table))?.sheet?.render(true); }
    static onForge() { return CatalogApp.open({ actor: this.document }); }
    static onEditStock(event, target) { return this.document.items.get(this.#row(target))?.sheet.render(true); }
    static onRemove(event, target) { return this.document.items.get(this.#row(target))?.delete(); }
    static onInfinite(event, target) {
      const item = this.document.items.get(this.#row(target));
      return item?.update({ "flags.flowstate.shop.infinite": !item.flags?.flowstate?.shop?.infinite });
    }
  }
  return ShopSheet;
}

function makePricingMenu() {
  const { ApplicationV2 } = foundry.applications.api;
  return class PricingMenu extends ApplicationV2 {
    async render() { await editPricing(); return this; }
  };
}

export function registerShopSettings() {
  game.settings.register("flowstate", "shopPricing", { scope: "world", config: false, type: Object, default: DEFAULT_PRICING });
  game.settings.registerMenu("flowstate", "shopPricingMenu", {
    name: "Shop prices", label: "Set prices", icon: "fa-solid fa-scale-balanced", type: makePricingMenu(), restricted: true,
    hint: "What shops charge for an item with no price of its own (by rarity), how much each Grade above 1 adds, and which currency prices are in."
  });
}

export function registerShops() {
  foundry.applications.apps.DocumentSheetConfig.registerSheet(Actor, "flowstate", makeShopSheet(), { types: ["shop"], makeDefault: true, label: "Shop" });
  // A new shop: one shared stock for all its tokens, a market stall picture, and every player can look at it (the GM can change that).
  Hooks.on("preCreateActor", (actor, data) => {
    if (actor.type !== "shop") return;
    const upd = { "prototypeToken.actorLink": true };
    if (!data.img || data.img === "icons/svg/mystery-man.svg") upd.img = "icons/svg/chest.svg";
    if (data.ownership?.default === undefined) upd["ownership.default"] = CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER;
    actor.updateSource(upd);
  });
  // Money changes redraw any open shop (so funds stay current).
  Hooks.on("updateActor", (actor, changes) => {
    if (!foundry.utils.hasProperty(changes, "system.currency")) return;
    for (const app of foundry.applications.instances.values()) if (app.document?.type === "shop" && app.rendered) app.render();
    CatalogApp.refreshOrder();
  });
}

