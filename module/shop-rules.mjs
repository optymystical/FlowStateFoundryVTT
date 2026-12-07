/**
 * Shops (pure, no Foundry globals): what an item costs, paying for it in the world's currencies, picking a random stock, and a shop's services
 * (regrading, repairs, orders from the catalog).
 *
 * Prices are whole amounts of one currency (the world's **price currency**: by default the smallest one, the bottom of the chain the first
 * currency is in). The world picks one of two ways to price (`mode`):
 *  - **rarity** (the default): an item's price is its catalog entry's price, or, if it has none, the world's price for its rarity; each Grade
 *    above 1 adds a flat amount (the world's per-Grade price).
 *  - **market** (the Market formula): equipment with a Grade costs (base + per Grade × Grade) × item type × material work × rarity; an Affix costs
 *    its base × its rarity's multiplier; ammunition costs a set amount a round (× its rarity) and is sold in lots; anything else is priced the
 *    rarity way. A catalog price still wins (it is the Grade 1 price; each Grade above 1 adds the formula's per-Grade step).
 * A shop sells at its markup and buys at its sell rate, both percentages of that price. Paying takes every currency linked to the price currency
 * by merge rules (silver = 100 copper...) at its worth, and gives change by the same rules.
 */
import { WEAPON_MATERIALS, ARMOR_MATERIALS, materialWork } from "./martial.mjs";

/** The Market formula's numbers (all the GM's to change in Shop prices). `type`: Light anything 1, a Heavy weapon 1.5, Medium armor 2, Heavy armor 3 (Titanic armor 4: our guess, the formula doesn't name it). */
export const DEFAULT_MARKET = { base: 40, perGrade: 40, type: { light: 1, heavy: 1.5, mediumArmor: 2, heavyArmor: 3, titanicArmor: 4 },
  rarity: { common: 1, uncommon: 2, rare: 4, veryRare: 8 }, affix: 40, affixRarity: { common: 5, uncommon: 10, rare: 20, veryRare: 40 }, ammo: 1, ammoLot: 20 };
export const DEFAULT_PRICING = { mode: "rarity", rarity: { common: 10, uncommon: 50, rare: 250, veryRare: 1000 }, perGrade: 10, currency: "", market: DEFAULT_MARKET };
const whole = (v, d = 0) => (Number.isFinite(Number(v)) ? Math.max(0, Math.floor(Number(v))) : d);
const amount = (v, d = 0) => (v !== null && v !== "" && Number.isFinite(Number(v)) && Number(v) >= 0 ? Number(v) : d);

/** The world's pricing, made safe. */
export function sanitizePricing(raw = {}) {
  const r = raw && typeof raw === "object" ? raw : {}, m = r.market && typeof r.market === "object" ? r.market : {};
  const table = (src, def, fix) => Object.fromEntries(Object.entries(def).map(([k, v]) => [k, fix(src?.[k], v)]));
  const market = { base: amount(m.base, DEFAULT_MARKET.base), perGrade: amount(m.perGrade, DEFAULT_MARKET.perGrade), type: table(m.type, DEFAULT_MARKET.type, amount),
    rarity: table(m.rarity, DEFAULT_MARKET.rarity, amount), affix: amount(m.affix, DEFAULT_MARKET.affix), affixRarity: table(m.affixRarity, DEFAULT_MARKET.affixRarity, amount),
    ammo: amount(m.ammo, DEFAULT_MARKET.ammo), ammoLot: Math.max(1, whole(m.ammoLot, DEFAULT_MARKET.ammoLot)) };
  return { mode: r.mode === "market" ? "market" : "rarity", rarity: table(r.rarity, DEFAULT_PRICING.rarity, whole), perGrade: whole(r.perGrade, DEFAULT_PRICING.perGrade),
    currency: typeof r.currency === "string" ? r.currency : "", market };
}

/** Does Grade change this item's price? (Misc items, Affixes, Unarmed and natural items have no Grade.) */
export const hasGrade = item => !!item && !["gear", "affix"].includes(item.type) && item.system?.weaponType !== "unarmed" && !item.system?.natural;
/** Ammunition: a Misc item that names the weapon type it is for. */
export const isAmmo = item => item?.type === "gear" && !!item.system?.ammoType;
const ownPrice = s => (s?.price !== null && s?.price !== undefined && s?.price !== "" && Number.isFinite(Number(s.price)) ? Math.max(0, Number(s.price)) : null);

/**
 * The Market formula's multipliers for an item: its item type (a weapon's or armor's weight), its material's work and its rarity. Anything without
 * a weight or a material (Foci, Shrouds, Icons, ammunition) counts 1 for those.
 */
export function marketFactors(item, pricing = DEFAULT_PRICING) {
  const m = sanitizePricing(pricing).market, s = item?.system ?? {};
  const type = item?.type === "armor" ? (s.weight === "medium" ? m.type.mediumArmor : s.weight === "heavy" ? m.type.heavyArmor : s.weight === "titanic" ? m.type.titanicArmor : m.type.light)
    : item?.type === "weapon" ? (s.weight === "heavy" ? m.type.heavy : m.type.light) : 1;
  const work = item?.type === "weapon" ? materialWork(WEAPON_MATERIALS[s.material]) : item?.type === "armor" ? materialWork(ARMOR_MATERIALS[s.material]) : 1;
  const rarity = m.rarity[s.rarity] ?? m.rarity.common;
  return { type, work, rarity, total: type * work * rarity };
}

/** What one more Grade is worth: the world's flat per-Grade price, or (Market formula) its per-Grade amount × the item's multipliers. Regrading charges this. */
export function gradeStep(item, pricing = DEFAULT_PRICING) {
  const p = sanitizePricing(pricing);
  return p.mode === "market" ? p.market.perGrade * marketFactors(item, p).total : p.perGrade;
}

/** How many of this a shop sells at a time: ammunition goes in lots under the Market formula (20 by default), everything else singly. */
export const lotOf = (item, pricing = DEFAULT_PRICING) => { const p = sanitizePricing(pricing); return p.mode === "market" && isAmmo(item) ? p.market.ammoLot : 1; };

/** An item's price before a shop's markup, by the world's way of pricing (see the top of this file). Not rounded: `buyPrice` and `sellPrice` do that. */
export function unitPrice(item, pricing = DEFAULT_PRICING) {
  const p = sanitizePricing(pricing), s = item?.system ?? {};
  const own = ownPrice(s), graded = hasGrade(item), grade = graded ? Math.max(1, whole(s.grade, 1)) : 1;
  if (p.mode === "market") {
    const m = p.market, f = marketFactors(item, p);
    if (own !== null) return own + (graded ? m.perGrade * f.total * (grade - 1) : 0);
    if (item?.type === "affix") return m.affix * (m.affixRarity[s.rarity] ?? m.affixRarity.common);
    if (isAmmo(item)) return m.ammo * f.total;
    if (graded) return (m.base + m.perGrade * grade) * f.total;
  }
  return (own ?? p.rarity[s.rarity] ?? p.rarity.common) + (graded ? p.perGrade * (grade - 1) : 0);
}

/** What a shop charges for one: the stock row's own price if the GM set one, else the price at the shop's markup (rounded up). */
export function buyPrice(item, shop = {}, pricing = DEFAULT_PRICING) {
  const own = item?.flags?.flowstate?.shop?.price;
  if (own !== null && own !== undefined && own !== "" && Number.isFinite(Number(own))) return whole(own);
  return Math.ceil(round6(unitPrice(item, pricing) * whole(shop.markup ?? 100, 100) / 100));
}
const round6 = n => Math.round(n * 1e6) / 1e6;          // 80 × 1.5 × 110% and the like: no stray 132.00000000000003 to round up from

/** What a shop pays for one: the price at its sell rate (rounded down). */
export const sellPrice = (item, shop = {}, pricing = DEFAULT_PRICING) => Math.floor(round6(unitPrice(item, pricing) * whole(shop.sellRate ?? 50, 50) / 100));

/**
 * Can this be bought? The GM's flag: on a catalog entry (`buyable: false`, which its copies read as `system.buyable`), or on one item
 * (`flags.flowstate.buyable`, which wins). Shops never order or randomly stock what can't be bought, and a stock row of it is only on show.
 */
export function canBeBought(item) {
  const own = item?.flags?.flowstate?.buyable;
  return typeof own === "boolean" ? own : item?.system?.buyable !== false;
}
/** A catalog entry as the item it would be at a Grade, for pricing it before a copy exists. */
export const entryItem = (entry, grade = 1) => ({ type: entry?.type, system: { ...(entry?.system ?? {}), rarity: entry?.rarity ?? "common", price: entry?.price ?? null,
  grade: Math.max(1, whole(grade, 1)), buyable: entry?.buyable !== false } });

/** How many a stock row has (Misc items: their quantity; anything else: its count), or Infinity. */
export function stockOf(item) {
  const f = item?.flags?.flowstate?.shop ?? {};
  if (f.infinite) return Infinity;
  return item?.type === "gear" ? whole(item.system?.quantity, 0) : whole(f.count ?? 1, 1);
}

/* ---- Currency ---- */

/** The smallest currency of the chain `id` is in (follow whatever merges into it, down to the bottom). */
export function lowestOf(defs, id) {
  let at = defs.find(c => c.id === id) ?? defs[0];
  const seen = new Set();
  for (;;) {
    if (!at || seen.has(at.id)) return at?.id ?? null;
    seen.add(at.id);
    const below = defs.find(c => c.mergeInto === at.id && c.mergeAmount >= 2);
    if (!below) return at.id;
    at = below;
  }
}

/** The currency prices are in: the world's choice, or the smallest one in the first currency's chain. */
export const priceCurrency = (defs, pricing = DEFAULT_PRICING) => (defs.some(c => c.id === pricing?.currency) ? pricing.currency : lowestOf(defs, defs[0]?.id));

/** What each currency linked to `unit` is worth in it (unit = 1, the one it merges into = its merge amount, and so on up). Others aren't listed. */
export function worths(defs, unit) {
  const out = { [unit]: 1 };
  let at = defs.find(c => c.id === unit), worth = 1;
  const seen = new Set([unit]);
  while (at?.mergeInto && at.mergeAmount >= 2 && !seen.has(at.mergeInto)) {
    worth *= at.mergeAmount;
    out[at.mergeInto] = worth;
    seen.add(at.mergeInto);
    at = defs.find(c => c.id === at.mergeInto);
  }
  return out;
}

/** What someone holding `amounts` has, counted in `unit`. */
export function wealth(defs, amounts, unit) {
  const w = worths(defs, unit);
  return Object.entries(w).reduce((n, [id, x]) => n + whole(amounts?.[id]) * x, 0);
}

/** Their money laid out again in the fewest coins (all of it in the unit, then merged up by the rules). Currencies not linked are untouched. */
function lay(defs, amounts, unit, total) {
  const w = worths(defs, unit);
  const out = { ...amounts };
  for (const id of Object.keys(w)) out[id] = 0;
  let left = Math.max(0, total);
  for (const id of Object.keys(w).sort((a, b) => w[b] - w[a])) { out[id] = Math.floor(left / w[id]); left -= out[id] * w[id]; }
  return out;
}

/** Pay `price` (in `unit`) out of `amounts`. Returns { ok, amounts } (the amounts after paying, with change), or ok false if they can't. */
export function pay(defs, amounts, price, unit) {
  const have = wealth(defs, amounts, unit), cost = whole(price);
  if (have < cost) return { ok: false, amounts, short: cost - have };
  return { ok: true, amounts: lay(defs, amounts, unit, have - cost) };
}
/** Receive `value` (in `unit`). */
export const earn = (defs, amounts, value, unit) => lay(defs, amounts, unit, wealth(defs, amounts, unit) + whole(value));

/** An amount in `unit` as coins: "1 Gold, 2 Silver, 50 Copper" ("0 Copper" for nothing). */
export function formatPrice(defs, value, unit) {
  const w = worths(defs, unit);
  const coins = lay(defs, {}, unit, whole(value));
  const parts = Object.keys(w).sort((a, b) => w[b] - w[a]).filter(id => coins[id] > 0).map(id => `${coins[id]} ${defs.find(c => c.id === id)?.name ?? id}`);
  return parts.length ? parts.join(", ") : `0 ${defs.find(c => c.id === unit)?.name ?? ""}`.trim();
}

/* ---- Random stock ---- */

export const DEFAULT_RANDOM = { count: 8, types: ["weapon", "armor", "foci", "shroud", "icon", "affix", "gear"], rarities: ["common", "uncommon"], named: false, search: "", gradeMin: 1, gradeMax: 3, quantity: 1 };

/** Random stock rules, made safe. */
export function sanitizeRandom(raw = {}) {
  const r = { ...DEFAULT_RANDOM, ...(raw && typeof raw === "object" ? raw : {}) };
  const g1 = Math.max(1, whole(r.gradeMin, 1)), g2 = Math.max(g1, whole(r.gradeMax, g1));
  return { count: Math.min(200, whole(r.count, 8)), types: Array.isArray(r.types) ? r.types.map(String) : DEFAULT_RANDOM.types,
    rarities: Array.isArray(r.rarities) ? r.rarities.map(String) : DEFAULT_RANDOM.rarities, named: !!r.named, search: String(r.search ?? "").trim(),
    gradeMin: g1, gradeMax: g2, quantity: Math.max(1, whole(r.quantity, 1)) };
}

/**
 * Pick a random stock from catalog entries ([{ key, type, rarity, name, named, hidden, system }]) by the rules: kinds, rarities, named only, a word in
 * the name, how many, a Grade range and how many of each. No entry twice; hidden entries, ones that can't be bought and Unarmed are never picked. `rng()` returns [0, 1).
 * Returns [{ key, grade, quantity }].
 */
export function pickStock(entries, rawRules = {}, rng = Math.random) {
  const r = sanitizeRandom(rawRules), q = r.search.toLowerCase();
  const pool = entries.filter(e => !e.hidden && e.buyable !== false && e.key !== "weapon.unarmed" && r.types.includes(e.type) && r.rarities.includes(e.rarity ?? "common")
    && (!r.named || e.named) && (!q || String(e.name).toLowerCase().includes(q)));
  const out = [];
  while (out.length < r.count && pool.length) {
    const [e] = pool.splice(Math.floor(rng() * pool.length), 1);
    const grade = hasGrade(e) ? r.gradeMin + Math.floor(rng() * (r.gradeMax - r.gradeMin + 1)) : 1;
    out.push({ key: e.key, grade, quantity: r.quantity });
  }
  return out;
}

/* ---- Regrading ---- */

/** The kinds of item that have a Grade a shop can raise. */
export const REGRADE_TYPES = ["weapon", "armor", "foci", "shroud", "icon"];
/** A shop's regrade rules: nothing by default; the GM picks the kinds and rarities, a surcharge (% on top of the Grade price) and the highest Grade it works to. */
export const DEFAULT_REGRADE = { types: [], rarities: [], surcharge: 25, maxGrade: 10 };

export function sanitizeRegrade(raw = {}) {
  const r = { ...DEFAULT_REGRADE, ...(raw && typeof raw === "object" ? raw : {}) };
  return { types: (Array.isArray(r.types) ? r.types : []).map(String).filter(t => REGRADE_TYPES.includes(t)),
    rarities: (Array.isArray(r.rarities) ? r.rarities : []).map(String), surcharge: whole(r.surcharge, 25), maxGrade: Math.max(1, whole(r.maxGrade, 10)) };
}

/** Why this shop can't regrade this item (null if it can). */
export function regradeBlock(item, rules = DEFAULT_REGRADE) {
  const r = sanitizeRegrade(rules), s = item?.system ?? {};
  if (!hasGrade(item) || !REGRADE_TYPES.includes(item?.type)) return "it has no Grade";
  if (!r.types.includes(item.type)) return "this shop doesn't work on that kind of item";
  if (!r.rarities.includes(s.rarity ?? "common")) return "this shop doesn't work on that rarity";
  if (whole(s.grade, 1) >= r.maxGrade) return `this shop works up to Grade ${r.maxGrade}`;
  return null;
}

/** What raising an item from its Grade to `to` costs: the per-Grade price (`gradeStep`) for each Grade it gains, plus the shop's surcharge (rounded up). */
export function regradeCost(item, to, rules = DEFAULT_REGRADE, pricing = DEFAULT_PRICING) {
  const steps = Math.max(0, whole(to) - whole(item?.system?.grade, 1));
  return Math.ceil(round6(gradeStep(item, pricing) * steps * (100 + sanitizeRegrade(rules).surcharge) / 100));
}

/* ---- Repairs ---- */

/** The kinds of item with Durability a shop can restore. */
export const REPAIR_TYPES = ["weapon", "armor", "foci", "shroud"];
/** A shop's repair rules: nothing by default; the GM picks the kinds and rarities, and the rate (the % of an item's price a full repair costs). */
export const DEFAULT_REPAIR = { types: [], rarities: [], rate: 25 };

export function sanitizeRepair(raw = {}) {
  const r = { ...DEFAULT_REPAIR, ...(raw && typeof raw === "object" ? raw : {}) };
  return { types: (Array.isArray(r.types) ? r.types : []).map(String).filter(t => REPAIR_TYPES.includes(t)),
    rarities: (Array.isArray(r.rarities) ? r.rarities : []).map(String), rate: whole(r.rate, 25) };
}
/** The Durability an item has lost and its full Durability ({ lost, max }); nothing lost for what has none. */
export function damageOf(item) {
  const max = whole(item?.system?.durability?.max), lost = Math.min(max, whole(item?.system?.wear));
  return { lost, max };
}
/** Is this something any shop could repair? Not Unarmed, natural or conjured things, nor a Shroud whose Durability restores itself (Bulwark, Lattice). */
export const repairable = item => REPAIR_TYPES.includes(item?.type) && item.system?.weaponType !== "unarmed" && !item.system?.natural && !item.system?.profile?.fixedDur
  && !item.flags?.flowstate?.made;
/** Why this shop can't repair this item (null if it can). */
export function repairBlock(item, rules = DEFAULT_REPAIR) {
  const r = sanitizeRepair(rules), s = item?.system ?? {};
  if (!repairable(item)) return "it isn't something a shop repairs";
  if (!r.types.includes(item.type)) return "this shop doesn't work on that kind of item";
  if (!r.rarities.includes(s.rarity ?? "common")) return "this shop doesn't work on that rarity";
  if (!(damageOf(item).lost > 0)) return "it isn't damaged";
  return null;
}
/** What a repair costs: the shop's rate (a quarter by default) of the item's price × the fraction of its Durability it has lost (rounded up). */
export function repairCost(item, rules = DEFAULT_REPAIR, pricing = DEFAULT_PRICING) {
  const { lost, max } = damageOf(item);
  if (!(lost > 0) || !(max > 0)) return 0;
  return Math.ceil(round6(unitPrice(item, pricing) * sanitizeRepair(rules).rate / 100 * lost / max));
}

/* ---- Orders ---- */

/** A shop's order rules: what it can get from the catalog without having it in stock. Nothing by default; the GM picks the kinds, rarities and the highest Grade. */
export const DEFAULT_ORDERS = { types: [], rarities: [], maxGrade: 1 };

export function sanitizeOrders(raw = {}) {
  const r = { ...DEFAULT_ORDERS, ...(raw && typeof raw === "object" ? raw : {}) };
  return { types: (Array.isArray(r.types) ? r.types : []).map(String), rarities: (Array.isArray(r.rarities) ? r.rarities : []).map(String), maxGrade: Math.max(1, whole(r.maxGrade, 1)) };
}
/** Does this shop take orders at all? */
export const takesOrders = rules => { const r = sanitizeOrders(rules); return r.types.length > 0 && r.rarities.length > 0; };
/** Why this shop can't order this catalog entry ({ key, type, rarity, hidden, buyable }; null if it can). */
export function orderBlock(entry, rules = DEFAULT_ORDERS) {
  const r = sanitizeOrders(rules);
  if (!entry || entry.hidden || entry.key === "weapon.unarmed") return "it isn't in the catalog";
  if (entry.buyable === false) return "it can't be bought";
  if (!r.types.includes(entry.type)) return "this shop doesn't order that kind of item";
  if (!r.rarities.includes(entry.rarity ?? "common")) return "this shop doesn't order that rarity";
  return null;
}

/* ---- Stock from a roll table ---- */

/**
 * A roll table's text result as a stock row: a catalog key or an entry's name, then (optional, any order) `Grade 2` or `Grade 1-3` (one picked at
 * random), `x20` (how many) and `price 150` (this row's own price). "Sword (Iron) Grade 1-3", "ammo.rapid x40", "weapon.bladed.light.steel Grade 2 price 300".
 * Returns { ref, gradeMin, gradeMax, quantity, price } (the numbers null when not given).
 */
export function parseStockText(text) {
  let s = String(text ?? "").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ");
  const out = { ref: "", gradeMin: null, gradeMax: null, quantity: null, price: null };
  s = s.replace(/\bgrades?\s*(\d+)(?:\s*(?:-|–|to)\s*(\d+))?/i, (m, a, b) => { out.gradeMin = Math.max(1, Number(a)); out.gradeMax = Math.max(out.gradeMin, Number(b ?? a)); return " "; });
  s = s.replace(/\bprice\s*:?\s*(\d+)/i, (m, n) => { out.price = Number(n); return " "; });
  s = s.replace(/(?:^|\s)[x×]\s*(\d+)(?=\s|$)/i, (m, n) => { out.quantity = Math.max(1, Number(n)); return " "; });
  out.ref = s.replace(/[\s,;|]+$/g, "").replace(/\s+/g, " ").trim();
  return out;
}
/** The catalog entry a reference names: its key, or its name (any case). Null if nothing does. */
export function findEntry(entries, ref) {
  const q = String(ref ?? "").trim().toLowerCase();
  if (!q) return null;
  return entries.find(e => String(e.key).toLowerCase() === q) ?? entries.find(e => String(e.name).toLowerCase() === q) ?? null;
}
/** A stock row's Grade and count from what a table result asked for ({ gradeMin, gradeMax, quantity }), for an entry of this kind. */
export function stockRoll(entry, want = {}, rng = Math.random) {
  const g1 = Math.max(1, whole(want.gradeMin, 1)), g2 = Math.max(g1, whole(want.gradeMax, g1));
  return { grade: hasGrade(entry) ? g1 + Math.floor(rng() * (g2 - g1 + 1)) : 1, quantity: Math.max(1, whole(want.quantity, 1)) };
}
