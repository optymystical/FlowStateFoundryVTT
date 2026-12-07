// Shops: prices (catalog, rarity, the flat per-Grade amount, markup and sell rate), paying in linked currencies, random stock, and buying and selling.
import { installFoundry } from "./support/foundry.mjs";
const messages = [], uuids = new Map();
installFoundry({ roll: () => 10, dialog: () => ({}), messages, uuids });
await import("../../module/store-catalog.mjs");
const R = await import("../../module/shop-rules.mjs");
const C = await import("../../module/catalog.mjs");
let fails = 0; const ok = (c, m) => { console.log(`  ${c ? "PASS" : "FAIL"} ${m}`); if (!c) fails++; };

const DEFS = [
  { id: "c0", name: "Gold", mergeInto: "", mergeAmount: 0 }, { id: "c1", name: "Silver", mergeInto: "c0", mergeAmount: 100 },
  { id: "c2", name: "Copper", mergeInto: "c1", mergeAmount: 100 }, { id: "c3", name: "Gems", mergeInto: "", mergeAmount: 0 }
];
const P = R.sanitizePricing({ rarity: { common: 10, uncommon: 50, rare: 250, veryRare: 1000 }, perGrade: 10 });

console.log("== Prices");
const sword = { type: "weapon", system: { weaponType: "bladed", grade: 3, rarity: "uncommon", price: null } };
ok(R.unitPrice(sword, P) === 50 + 20, "No price of its own: its rarity's (Uncommon 50), plus 10 for each Grade above 1 (Grade 3: 70)");
ok(R.unitPrice({ ...sword, system: { ...sword.system, price: 15, grade: 1 } }, P) === 15, "Its catalog price wins; Grade 1 adds nothing");
ok(R.unitPrice({ type: "gear", system: { rarity: "common", price: 2, grade: 5 } }, P) === 2 && R.unitPrice({ type: "weapon", system: { weaponType: "unarmed", grade: 9, rarity: "common" } }, P) === 10, "Misc items and Unarmed have no Grade to add");
ok(R.buyPrice(sword, { markup: 125 }, P) === 88 && R.sellPrice(sword, { sellRate: 50 }, P) === 35, "A shop sells at its markup (125%: 88, rounded up) and buys at its rate (50%: 35, rounded down)");
ok(R.buyPrice({ ...sword, flags: { flowstate: { shop: { price: 5 } } } }, { markup: 300 }, P) === 5, "A stock row's own price wins over everything");
ok(R.stockOf({ type: "gear", system: { quantity: 40 } }) === 40 && R.stockOf({ type: "weapon", system: {} }) === 1 && R.stockOf({ type: "armor", flags: { flowstate: { shop: { count: 3 } } } }) === 3 && R.stockOf({ type: "armor", flags: { flowstate: { shop: { infinite: true } } } }) === Infinity, "Stock: a Misc item's quantity, a count, or unlimited");

console.log("== Paying in linked currencies");
ok(R.lowestOf(DEFS, "c0") === "c2" && R.priceCurrency(DEFS, P) === "c2" && R.priceCurrency(DEFS, { currency: "c1" }) === "c1", "Prices are in the smallest currency of the first's chain (Copper), unless the world picks another");
ok(JSON.stringify(R.worths(DEFS, "c2")) === JSON.stringify({ c2: 1, c1: 100, c0: 10000 }), "Silver is worth 100 Copper, Gold 10,000; Gems aren't linked");
let r = R.pay(DEFS, { c0: 1, c1: 0, c2: 30, c3: 5 }, 250, "c2");
ok(r.ok && r.amounts.c0 === 0 && r.amounts.c1 === 97 && r.amounts.c2 === 80 && r.amounts.c3 === 5, "1 Gold 30 Copper pays 250 Copper: 97 Silver 80 Copper change, the Gems untouched");
r = R.pay(DEFS, { c1: 2, c2: 10 }, 250, "c2");
ok(!r.ok && r.short === 40, "Short by 40 Copper: no sale");
{ const e = R.earn(DEFS, { c2: 90, c3: 1 }, 15, "c2"); ok(e.c0 === 0 && e.c1 === 1 && e.c2 === 5 && e.c3 === 1, "Getting paid merges up (90 + 15 Copper = 1 Silver 5 Copper)"); }
ok(R.formatPrice(DEFS, 10250, "c2") === "1 Gold, 2 Silver, 50 Copper" && R.formatPrice(DEFS, 0, "c2") === "0 Copper", "Prices read as coins");

console.log("== Random stock");
let seed = 1; const rng = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const all = C.listEntries({ hidden: true }).map(e => ({ ...e }));
all.find(e => e.key === "weapon.bladed.light.hardwood").hidden = true;
const picks = R.pickStock(all, { count: 30, types: ["weapon", "gear"], rarities: ["common"], gradeMin: 2, gradeMax: 4, quantity: 3 }, rng);
const keys = picks.map(p => p.key), entry = k => C.ITEM_CATALOG[k];
ok(picks.length === 30 && new Set(keys).size === 30, "30 different entries");
ok(keys.every(k => ["weapon", "gear"].includes(entry(k).type) && entry(k).rarity === "common") && !keys.includes("weapon.unarmed") && !keys.includes("weapon.bladed.light.hardwood"), "Only the chosen kinds and rarities; never Unarmed or a hidden entry");
ok(picks.every(p => (entry(p.key).type === "gear" ? p.grade === 1 : p.grade >= 2 && p.grade <= 4) && p.quantity === 3), "Grades in the range (Misc items have none), and 3 of each");
ok(R.pickStock(all, { count: 5, search: "Steel", types: ["weapon"], rarities: ["uncommon"] }, rng).every(p => /Steel/.test(entry(p.key).name)), "A word in the name narrows it (Steel)");

console.log("== Buying and selling (the GM's side)");
const player = { id: "p1", isGM: false, active: true };
game.users.push(player); game.users.get = id => game.users.find(u => u.id === id);
game.user = { id: "gm", isGM: true, targets: new Set() };
game.settings.get = (ns, k) => (k === "currencies" ? DEFS.map(d => ({ ...d, img: "" })) : k === "shopPricing" ? P : false);
let nid = 0;
// (Object.assign would copy a getter's value, not the getter: `size` and `contents` are defined as real getters.)
const mkItems = owner => { const list = []; list.get = id => list.find(i => i.id === id);
  return Object.defineProperties(list, { contents: { get: () => [...list] }, size: { get: () => list.length } }); };
const mkItem = (owner, data) => {
  const i = { id: `i${++nid}`, ...structuredClone(data), parent: owner, actor: owner };
  i.flags ??= {};
  i.toObject = () => structuredClone({ name: i.name, type: i.type, img: i.img, system: i.system, flags: i.flags });
  i.update = async u => { for (const [k, v] of Object.entries(u)) foundry.utils.setProperty(i, k, v); };
  i.delete = async () => { owner.items.splice(owner.items.indexOf(i), 1); };
  return i;
};
const mkActor = (name, type, system, perm = () => true) => {
  const a = { name, type, uuid: `Actor.${name}`, system, items: null, flags: {}, testUserPermission: perm };
  a.items = mkItems(a);
  a.update = async u => { for (const [k, v] of Object.entries(u)) foundry.utils.setProperty(a, k, v); };
  a.createEmbeddedDocuments = async (t, list) => list.map(d => { const i = mkItem(a, d); a.items.push(i); return i; });
  a.deleteEmbeddedDocuments = async (t, ids) => { for (const id of ids) a.items.splice(a.items.findIndex(i => i.id === id), 1); };
  uuids.set(a.uuid, a);
  return a;
};
const shop = mkActor("Smithy", "shop", { open: true, markup: 100, buys: true, sellRate: 50, random: {} }, (u, lvl) => lvl === "OBSERVER");
const hero = mkActor("Hero", "character", { currency: { c0: 0, c1: 2, c2: 0, c3: 0 } }, u => u.id === "p1");
const villain = mkActor("Villain", "character", { currency: { c0: 9 } }, () => false);
const { GM_ACTIONS } = await import("../../module/actions.mjs");
await import("../../module/shop.mjs");
const steel = C.itemData("weapon.swift.light.steel", { grade: 2 });
const stocked = mkItem(shop, { ...steel, system: { ...steel.system, rarity: "uncommon", price: null }, flags: { flowstate: { shop: { count: 2 } } } }); shop.items.push(stocked);
const arrows = mkItem(shop, { ...C.itemData("ammo.rapid"), system: { ...C.itemData("ammo.rapid").system, quantity: 150, rarity: "common", price: 1 } }); shop.items.push(arrows);
await GM_ACTIONS.shopBuy({ target: shop.uuid, buyer: hero.uuid, item: stocked.id, quantity: 1 }, "p1");
ok(hero.items.length === 1 && hero.items[0].system.grade === 2 && !hero.items[0].flags?.flowstate?.shop && hero.system.currency.c1 === 1 && hero.system.currency.c2 === 40, "Hero buys the Grade 2 Light Swift (Steel) for 60 Copper (Uncommon 50 + 10): 1 Silver 40 Copper left");
ok(R.stockOf(stocked) === 1 && /buys/.test(messages.at(-1).content) && messages.at(-1).whisper.includes("p1"), "…the shop has one left, and the receipt is whispered to the player and the GM");
await GM_ACTIONS.shopBuy({ target: shop.uuid, buyer: hero.uuid, item: arrows.id, quantity: 30 }, "p1");
ok(hero.items.find(i => i.type === "gear")?.system.quantity === 30 && arrows.system.quantity === 120 && hero.system.currency.c1 === 1 && hero.system.currency.c2 === 10, "30 arrows at 1 Copper each: they stack, the shop keeps 120");
stocked.flags.flowstate.shop.price = 500;
await GM_ACTIONS.shopBuy({ target: shop.uuid, buyer: hero.uuid, item: stocked.id, quantity: 1 }, "p1");
ok(hero.items.filter(i => i.type === "weapon").length === 1 && /can't afford/.test(messages.at(-1).content) && hero.system.currency.c2 === 10 && R.stockOf(stocked) === 1, "Priced at 500 Copper with 110 to spend: nothing changes hands");
delete stocked.flags.flowstate.shop.price;
await GM_ACTIONS.shopBuy({ target: shop.uuid, buyer: villain.uuid, item: arrows.id, quantity: 1 }, "p1");
ok(!villain.items.length && villain.system.currency.c0 === 9, "A player can't buy for (or spend the money of) a character they don't own");
const sold = hero.items.find(i => i.type === "weapon");
sold.system.equipped = true;
await GM_ACTIONS.shopSell({ target: shop.uuid, seller: hero.uuid, item: sold.id, quantity: 1 }, "p1");
ok(hero.items.includes(sold) && /in use/.test(messages.at(-1).content), "Something held can't be sold");
sold.system.equipped = false;
await GM_ACTIONS.shopSell({ target: shop.uuid, seller: hero.uuid, item: sold.id, quantity: 1 }, "p1");
ok(!hero.items.includes(sold) && hero.system.currency.c2 === 40 && R.stockOf(stocked) === 2, "Selling it back pays 30 Copper (half of 60) and it rejoins the shop's stock");
shop.system.buys = false;
const quiver = hero.items.find(i => i.type === "gear");
await GM_ACTIONS.shopSell({ target: shop.uuid, seller: hero.uuid, item: quiver.id, quantity: 5 }, "p1");
ok(quiver.system.quantity === 30 && /isn't buying/.test(messages.at(-1).content), "A shop that doesn't buy turns sales down");
shop.system.open = false;
await GM_ACTIONS.shopBuy({ target: shop.uuid, buyer: hero.uuid, item: arrows.id, quantity: 1 }, "p1");
ok(/closed/.test(messages.at(-1).content) && arrows.system.quantity === 120, "A closed shop sells nothing");
const { relayAllowed } = await import("../../module/relay-guard.mjs");
ok(relayAllowed("shopBuy", { target: "a", buyer: "b", item: "c", quantity: 2 }, GM_ACTIONS) && !relayAllowed("shopBuy", { target: "a", buyer: "b", item: "c", quantity: 1e9 }, GM_ACTIONS)
  && !relayAllowed("shopSell", { target: "a", seller: { x: 1 }, item: "c", quantity: 1 }, GM_ACTIONS), "The relay only takes shop requests made of ids and a sane quantity");

console.log("== Regrading");
{ const sword = { type: "weapon", system: { weaponType: "bladed", grade: 2, rarity: "uncommon" } };
  ok(R.regradeBlock(sword, {}) && /kind of item/.test(R.regradeBlock(sword, {})), "By default a shop regrades nothing");
  const rules = { types: ["weapon"], rarities: ["common", "uncommon"], surcharge: 25, maxGrade: 5 };
  ok(R.regradeBlock(sword, rules) === null && /rarity/.test(R.regradeBlock({ ...sword, system: { ...sword.system, rarity: "rare" } }, rules)) && /kind/.test(R.regradeBlock({ type: "armor", system: { grade: 1, rarity: "common" } }, rules)), "It works on the kinds and rarities the GM ticks");
  ok(/up to Grade 5/.test(R.regradeBlock({ ...sword, system: { ...sword.system, grade: 5 } }, rules)) && R.regradeBlock({ type: "affix", system: { rarity: "common" } }, { ...rules, types: ["weapon", "affix"] }) === "it has no Grade", "…up to its highest Grade; things without a Grade never");
  ok(R.regradeCost(sword, 4, rules, P) === 25 && R.regradeCost(sword, 3, { ...rules, surcharge: 0 }, P) === 10, "Grade 2 → 4: 2 × 10 per Grade + 25% = 25 (no surcharge, one Grade: 10)");
  shop.system.open = true;
  shop.system.regrade = rules;
  hero.system.currency = { c0: 0, c1: 0, c2: 30 };
  const blade = mkItem(hero, { ...C.itemData("weapon.bladed.light.steel", { grade: 2 }) }); blade.system.rarity = "uncommon"; hero.items.push(blade);
  await GM_ACTIONS.shopRegrade({ target: shop.uuid, owner: hero.uuid, item: blade.id, grade: 4 }, "p1");
  ok(blade.system.grade === 4 && hero.system.currency.c2 === 5 && /Grade 2 to <strong>Grade 4/.test(messages.at(-1).content), "Hero pays 25 Copper and the blade is now Grade 4 (receipt whispered)");
  await GM_ACTIONS.shopRegrade({ target: shop.uuid, owner: hero.uuid, item: blade.id, grade: 9 }, "p1");
  ok(blade.system.grade === 4 && /can't afford/.test(messages.at(-1).content), "Asking past the shop's top Grade asks for Grade 5 only, and without the money nothing changes");
  hero.system.currency.c1 = 1;
  await GM_ACTIONS.shopRegrade({ target: shop.uuid, owner: hero.uuid, item: blade.id, grade: 9 }, "p1");
  ok(blade.system.grade === 5, "With the money, it stops at the shop's Grade 5");
  await GM_ACTIONS.shopRegrade({ target: shop.uuid, owner: villain.uuid, item: blade.id, grade: 6 }, "p1");
  ok(blade.system.grade === 5, "Nobody regrades through a character they don't own");
  ok(relayAllowed("shopRegrade", { target: "a", owner: "b", item: "c", grade: 3 }, GM_ACTIONS) && !relayAllowed("shopRegrade", { target: "a", owner: "b", item: "c", grade: "3" }, GM_ACTIONS), "The relay only takes regrade requests of ids and a whole Grade"); }

console.log("== The Market formula");
{ const M = R.sanitizePricing({ mode: "market" });
  const w = (weight, material, grade, rarity = "common", extra = {}) => ({ type: "weapon", system: { weaponType: "bladed", weight, material, grade, rarity, price: null, ...extra } });
  const a = (weight, material, grade, rarity = "common") => ({ type: "armor", system: { weight, material, grade, rarity, price: null } });
  ok(R.unitPrice(w("light", "hardwood", 1), M) === 80 && R.unitPrice(w("light", "hardwood", 4), M) === 200, "A Light Common weapon of ordinary work: 40 + 40 × Grade (Grade 1: 80, Grade 4: 200)");
  ok(R.unitPrice(w("heavy", "copper", 2), M) === 90, "Heavy ×1.5 and Copper's half work ×½: (40 + 80) × 1.5 × ½ = 90");
  ok(R.unitPrice(w("light", "glass", 1, "uncommon"), M) === 640, "Glass (four times the work) and Uncommon ×2: 80 × 4 × 2 = 640");
  ok(R.unitPrice(w("heavy", "stone", 1), M) === 240, "Stone (twice the work), Heavy: 80 × 1.5 × 2 = 240");
  ok(R.unitPrice(a("medium", "hide", 1), M) === 80 && R.unitPrice(a("heavy", "titanium", 3), M) === 240 && R.unitPrice(a("light", "cloth", 1), M) === 40, "Armor: Medium ×2, Heavy ×3, Light ×1 (Hide, Titanium and Cloth are half work)");
  ok(JSON.stringify(R.marketFactors(a("titanic", "copper", 1, "rare"), M)) === JSON.stringify({ type: 4, work: 0.5, rarity: 4, total: 8 }), "Titanic armor counts ×4 (our guess; the GM can change it), Rare ×4");
  ok(R.unitPrice({ type: "foci", system: { fociType: "shard", grade: 2, rarity: "veryRare", price: null } }, M) === 960, "A Foci has no weight or material: (40 + 80) × Very Rare 8 = 960");
  ok(R.unitPrice({ type: "affix", system: { rarity: "common" } }, M) === 200 && R.unitPrice({ type: "affix", system: { rarity: "uncommon" } }, M) === 400
    && R.unitPrice({ type: "affix", system: { rarity: "rare" } }, M) === 800 && R.unitPrice({ type: "affix", system: { rarity: "veryRare" } }, M) === 1600, "Affixes: 40 × 5 / 10 / 20 / 40");
  const ammo = (rarity = "common") => ({ type: "gear", system: { ammoType: "rapid", rarity, price: null } });
  ok(R.unitPrice(ammo(), M) === 1 && R.unitPrice(ammo("rare"), M) === 4 && R.lotOf(ammo(), M) === 20 && R.lotOf(ammo(), P) === 1 && R.lotOf(w("light", "hardwood", 1), M) === 1, "Ammunition: 1 a round (× rarity), sold 20 at a time under the formula only");
  ok(R.unitPrice({ type: "gear", system: { rarity: "uncommon", price: null } }, M) === 50 && R.unitPrice({ type: "gear", system: { rarity: "common", price: 7 } }, M) === 7, "Misc items keep the rarity price, or their own");
  ok(R.unitPrice(w("light", "hardwood", 3, "common", { price: 100 }), M) === 180, "A catalog price is the Grade 1 price; each Grade above adds the formula's step (100 + 2 × 40)");
  ok(R.gradeStep(w("heavy", "copper", 1), M) === 30 && R.gradeStep(w("heavy", "copper", 1), P) === 10 && R.regradeCost(w("light", "hardwood", 2), 4, { types: ["weapon"], rarities: ["common"], surcharge: 25, maxGrade: 9 }, M) === 100,
    "Regrading charges the formula's per-Grade step (Heavy Copper: 40 × 1.5 × ½ = 30; two Grades of a Light Hardwood + 25%: 100)");
  ok(R.buyPrice(w("heavy", "hardwood", 1), { markup: 110 }, M) === 132 && R.sellPrice(w("heavy", "copper", 2), { sellRate: 50 }, M) === 45, "Markup and sell rate apply to the result (120 at 110%: exactly 132; 90 at 50%: 45)");
  const own = R.sanitizePricing({ mode: "market", market: { base: 10, perGrade: 5, type: { heavy: 2 }, rarity: { uncommon: 3 }, ammoLot: 0, ammo: "x" } });
  ok(R.unitPrice(w("heavy", "hardwood", 2, "uncommon"), own) === 120 && own.market.ammoLot === 1 && own.market.ammo === 1 && own.market.type.mediumArmor === 2, "Every number is the GM's to change; nonsense falls back to the default");
  ok(R.sanitizePricing({}).mode === "rarity" && R.unitPrice(w("heavy", "copper", 2), P) === 20, "By rarity stays the default, and is unchanged");
  const { materialWork } = await import("../../module/martial.mjs");
  ok(materialWork({ effect: "" }) === 1 && materialWork({ effect: "x", work: 3 }) === 3 && materialWork(undefined) === 1, "A material's work comes from its text, or a world's own `work`"); }

console.log("== Can be bought");
{ ok(R.canBeBought({ system: {} }) && !R.canBeBought({ system: { buyable: false } }) && R.canBeBought({ system: { buyable: false }, flags: { flowstate: { buyable: true } } }) && !R.canBeBought({ system: {}, flags: { flowstate: { buyable: false } } }),
    "The entry's flag reaches its copies; an item's own flag wins");
  const pool = [{ key: "a", type: "weapon", rarity: "common", name: "A" }, { key: "b", type: "weapon", rarity: "common", name: "B", buyable: false }];
  ok(R.pickStock(pool, { count: 5, types: ["weapon"], rarities: ["common"] }).map(p => p.key).join() === "a", "Random stock never picks what can't be bought");
  ok(C.identityFor("weapon", "weapon.bladed.light.hardwood", []).buyable === true, "Catalog entries can be bought unless the GM says otherwise");
  shop.system.open = true;
  stocked.flags.flowstate.buyable = false;
  hero.system.currency = { c0: 1, c1: 0, c2: 0 };
  const before = hero.items.length;
  await GM_ACTIONS.shopBuy({ target: shop.uuid, buyer: hero.uuid, item: stocked.id, quantity: 1 }, "p1");
  ok(hero.items.length === before && hero.system.currency.c0 === 1 && /on show only/.test(messages.at(-1).content), "A stock row marked not for sale is on show only: nothing is bought");
  delete stocked.flags.flowstate.buyable; }

console.log("== Lots, repairs and orders (the GM's side, Market formula)");
{ const M = R.sanitizePricing({ mode: "market" });
  const settings = game.settings.get;
  game.settings.get = (ns, k) => (k === "shopPricing" ? M : settings(ns, k));
  hero.system.currency = { c0: 1, c1: 0, c2: 0 };                     // 10,000 Copper
  const quiver = hero.items.find(i => i.type === "gear"), had = quiver.system.quantity;
  arrows.system.price = null;
  await GM_ACTIONS.shopBuy({ target: shop.uuid, buyer: hero.uuid, item: arrows.id, quantity: 1 }, "p1");
  ok(quiver.system.quantity === had + 20 && hero.system.currency.c1 === 99 && hero.system.currency.c2 === 80, "Asking for 1 arrow buys a lot of 20, for 20 Copper");
  await GM_ACTIONS.shopBuy({ target: shop.uuid, buyer: hero.uuid, item: arrows.id, quantity: 1000 }, "p1");
  ok(quiver.system.quantity === 100, "…and never more than they can carry (100): the rest isn't charged for");
  // Repairs
  const blade = hero.items.find(i => i.type === "weapon");
  Object.assign(blade.system, { weight: "light", material: "hardwood", grade: 1, rarity: "common", price: null, wear: 15, durability: { max: 30, value: 15 } });
  ok(/kind of item/.test(R.repairBlock(blade, {})) && R.repairCost(blade, {}, M) === 10, "By default a shop repairs nothing; half the Durability of an 80 item: a quarter × ½ = 10");
  const rep = { types: ["weapon"], rarities: ["common"], rate: 25 };
  ok(R.repairBlock(blade, rep) === null && R.repairBlock({ ...blade, system: { ...blade.system, wear: 0 } }, rep) === "it isn't damaged" && /rarity/.test(R.repairBlock({ ...blade, system: { ...blade.system, rarity: "rare" } }, rep))
    && /isn't something/.test(R.repairBlock({ ...blade, flags: { flowstate: { made: {} } } }, rep)) && /isn't something/.test(R.repairBlock({ ...blade, system: { ...blade.system, natural: true } }, rep))
    && /isn't something/.test(R.repairBlock({ type: "shroud", system: { rarity: "common", wear: 2, durability: { max: 3 }, profile: { fixedDur: true } } }, { ...rep, types: ["shroud"] })),
    "It repairs damaged items of the ticked kinds and rarities: not natural or conjured ones, nor a Shroud that restores itself");
  ok(R.repairCost({ ...blade, system: { ...blade.system, wear: 30 } }, rep, M) === 20 && R.repairCost({ ...blade, system: { ...blade.system, wear: 1 } }, rep, M) === 1 && R.repairCost(blade, { ...rep, rate: 50 }, M) === 20,
    "A wrecked one costs the full quarter (20), a scratch rounds up to 1, and the rate is the shop's");
  shop.system.repair = rep;
  const purse = () => hero.system.currency.c0 * 10000 + hero.system.currency.c1 * 100 + hero.system.currency.c2;
  let money = purse();
  await GM_ACTIONS.shopRepair({ target: shop.uuid, owner: hero.uuid, item: blade.id }, "p1");
  ok(blade.system.wear === 0 && purse() === money - 10 && /repaired \(15 of its 30 Durability restored\)/.test(messages.at(-1).content), "Hero pays 10 and the blade's wear is gone (receipt whispered)");
  blade.system.wear = 15;
  await GM_ACTIONS.shopRepair({ target: shop.uuid, owner: villain.uuid, item: blade.id }, "p1");
  ok(blade.system.wear === 15, "Nobody repairs through a character they don't own");
  blade.system.wear = 0;
  // Orders
  const e = k => ({ key: k, ...C.ITEM_CATALOG[k] });
  const ord = { types: ["weapon", "gear"], rarities: ["common"], maxGrade: 2 };
  ok(!R.takesOrders({}) && R.takesOrders(ord) && R.orderBlock(e("weapon.bladed.light.hardwood"), ord) === null && /rarity/.test(R.orderBlock(e("weapon.bladed.light.steel"), ord))
    && /kind/.test(R.orderBlock(e("armor.light.cloth"), ord)) && /can't be bought/.test(R.orderBlock({ ...e("weapon.bladed.light.hardwood"), buyable: false }, ord))
    && /catalog/.test(R.orderBlock({ ...e("weapon.bladed.light.hardwood"), hidden: true }, ord)) && /catalog/.test(R.orderBlock(e("weapon.unarmed"), { ...ord, rarities: ["common", "uncommon", "rare", "veryRare"] })),
    "By default a shop orders nothing; it orders the ticked kinds and rarities, never hidden, unbuyable or Unarmed entries");
  money = purse();
  await GM_ACTIONS.shopOrder({ target: shop.uuid, buyer: hero.uuid, key: "weapon.bladed.light.hardwood", grade: 5, quantity: 1 }, "p1");
  ok(/doesn't take orders/.test(messages.at(-1).content) && purse() === money, "A shop with no order rules turns orders down");
  shop.system.orders = ord;
  const count = hero.items.length;
  await GM_ACTIONS.shopOrder({ target: shop.uuid, buyer: hero.uuid, key: "weapon.bladed.light.hardwood", grade: 5, quantity: 1 }, "p1");
  const got = hero.items.at(-1);
  ok(hero.items.length === count + 1 && got.system.base === "weapon.bladed.light.hardwood" && got.system.grade === 2 && purse() === money - 120 && /orders/.test(messages.at(-1).content),
    "An order for Grade 5 at a shop that orders to Grade 2 gets a Grade 2 copy, for (40 + 80) = 120");
  await GM_ACTIONS.shopOrder({ target: shop.uuid, buyer: hero.uuid, key: "weapon.bladed.light.steel", grade: 1, quantity: 1 }, "p1");
  ok(hero.items.length === count + 1 && /can't be ordered here/.test(messages.at(-1).content) && purse() === money - 120, "Uncommon Steel can't be ordered from a shop that orders Common");
  await GM_ACTIONS.shopOrder({ target: shop.uuid, buyer: hero.uuid, key: "ammo.assault", grade: 1, quantity: 1 }, "p1");
  ok(hero.items.find(i => i.system.base === "ammo.assault")?.system.quantity === 20 && purse() === money - 140, "Ordered ammunition comes in lots too (20 for 20)");
  await GM_ACTIONS.shopOrder({ target: shop.uuid, buyer: villain.uuid, key: "weapon.bladed.light.hardwood", grade: 1, quantity: 1 }, "p1");
  ok(!villain.items.length, "Nobody orders for a character they don't own");
  ok(relayAllowed("shopOrder", { target: "a", buyer: "b", key: "weapon.x", grade: 1, quantity: 1 }, GM_ACTIONS) && !relayAllowed("shopOrder", { target: "a", buyer: "b", key: "", grade: 1, quantity: 1 }, GM_ACTIONS)
    && !relayAllowed("shopOrder", { target: "a", buyer: "b", key: "k", grade: 0, quantity: 1 }, GM_ACTIONS) && relayAllowed("shopRepair", { target: "a", owner: "b", item: "c" }, GM_ACTIONS)
    && !relayAllowed("shopRepair", { target: "a", owner: "b" }, GM_ACTIONS), "The relay only takes order and repair requests made of ids, a whole Grade and a sane quantity");
  const { relaySecondKey } = await import("../../module/relay-guard.mjs");
  ok(relaySecondKey("shopOrder", { buyer: "Actor.hero" }) === "Actor.hero" && relaySecondKey("shopRepair", { owner: "Actor.hero" }) === "Actor.hero", "…and they queue behind their customer, like any trade");

  console.log("== Stock from a roll table, and the module API");
  const S = await import("../../module/shop.mjs");
  ok(JSON.stringify(R.parseStockText("Sword (Iron) Grade 1-3 x2")) === JSON.stringify({ ref: "Sword (Iron)", gradeMin: 1, gradeMax: 3, quantity: 2, price: null })
    && R.parseStockText("<p>weapon.bladed.light.steel grade 2, price 300</p>").price === 300 && R.parseStockText("ammo.rapid ×40").quantity === 40 && R.parseStockText("Wax").ref === "Wax",
    "A table's text names an entry, with an optional Grade (or range), count and price");
  const entries = C.listEntries({ hidden: true }), name = C.ITEM_CATALOG["weapon.bladed.light.hardwood"].name;
  ok(R.findEntry(entries, name.toUpperCase())?.key === "weapon.bladed.light.hardwood" && R.findEntry(entries, "ammo.rapid")?.key === "ammo.rapid" && R.findEntry(entries, "no such thing") === null, "…by its key or its name (any case)");
  ok(R.stockRoll({ type: "weapon", system: {} }, { gradeMin: 2, gradeMax: 4 }, () => 0.99).grade === 4 && R.stockRoll({ type: "gear", system: {} }, { gradeMin: 2, gradeMax: 4, quantity: 6 }).grade === 1, "A Grade range picks one; things without a Grade stay Grade 1");
  const relic = mkItem({ items: [] }, { name: "Relic Blade", type: "weapon", img: "x.png", system: { ...C.itemData("weapon.bladed.light.steel", { grade: 3 }).system, equipped: true } });
  relic.documentName = "Item"; uuids.set("Compendium.x.Item.relic", relic);
  const rolls = [
    [{ type: "text", name: `${name} Grade 2 x3` }], [{ type: "text", name: `${name} Grade 2` }],
    [{ type: "text", name: "", description: "<p>ammo.rapid x30 price 2</p>" }], [{ type: "document", name: "Relic Blade", documentUuid: "Compendium.x.Item.relic" }],
    [{ type: "text", name: "A dragon's tooth" }], [{ type: "text", name: "anything", flags: { flowstate: { shop: { key: "weapon.swift.light.steel", grade: 4, quantity: 2, infinite: true } } } }]
  ];
  let at = 0;
  const table = { documentName: "RollTable", name: "Market", uuid: "RollTable.market", roll: async () => ({ results: rolls[at++ % rolls.length] }) };
  uuids.set(table.uuid, table);
  const drawn = await S.tableStock(table, 6);
  const row = k => drawn.items.find(i => i.system.base === k);
  ok(drawn.items.length === 4 && row("weapon.bladed.light.hardwood").flags.flowstate.shop.count === 4 && row("weapon.bladed.light.hardwood").system.grade === 2, "Six rolls: the same Grade 2 sword twice is one row of 4");
  ok(row("ammo.rapid").system.quantity === 40 && row("ammo.rapid").flags.flowstate.shop.price === 2, "Text in a result's description works too; 30 rounds are stocked as two lots of 20, at the row's own price");
  const copy = drawn.items.find(i => i.name === "Relic Blade");
  ok(copy && copy.system.grade === 3 && copy.system.equipped === false && copy.flags.flowstate.shop.count === 1, "An Item result is copied as it is (not held)");
  ok(row("weapon.swift.light.steel").system.grade === 4 && row("weapon.swift.light.steel").flags.flowstate.shop.infinite && drawn.unknown.join() === "A dragon's tooth", "A result's own flags name the row; what matches nothing is reported");
  const stall = mkActor("Stall", "shop", { open: true, markup: 100, buys: false, sellRate: 50, random: {}, table: table.uuid, tableRolls: 6 }, () => true);
  at = 0;
  ok(await S.restock(stall, { replace: true }) === 4 && stall.items.length === 4, "Restock rolls the linked table (the default when one is linked)");
  ok(await S.restock(stall, { replace: true, source: "random" }) > 0 && stall.items.every(i => i.system.base), "…or the random rules when asked");
  stall.system.table = "";
  ok(await S.restock(stall, { replace: true, source: "table" }) === undefined, "With no table linked, a table restock does nothing (and says so)");
  // The API
  const api = S.shopApi;
  ok(api.price("weapon.bladed.light.hardwood", { grade: 2 }) === 120 && api.price("weapon.bladed.light.hardwood", { grade: 2, shop: { ...stall, system: { ...stall.system, markup: 150 } } }) === 180 && api.price("nope") === null,
    "shops.price: a catalog key at a Grade, at a shop's markup when given");
  const n = await api.stock(stall, [{ key: "weapon.bladed.light.hardwood", grade: 2, quantity: 3, price: 99 }, { key: "ammo.rapid", quantity: 5, infinite: true }, { key: "armor.light.cloth", buyable: false },
    { uuid: "Compendium.x.Item.relic", quantity: 2 }, { key: "no.such.entry" }], { replace: true });
  const s = k => stall.items.find(i => i.system.base === k);
  ok(n === 4 && stall.items.length === 4 && s("weapon.bladed.light.hardwood").flags.flowstate.shop.price === 99 && s("weapon.bladed.light.hardwood").flags.flowstate.shop.count === 3
    && s("ammo.rapid").system.quantity === 20 && s("ammo.rapid").flags.flowstate.shop.infinite && s("armor.light.cloth").flags.flowstate.buyable === false
    && stall.items.find(i => i.name === "Relic Blade").flags.flowstate.shop.count === 2, "shops.stock: rows by catalog key or Item uuid, with a count, own price, unlimited and on-show flags");
  await api.configure(stall, { name: "Market Stall", markup: 120, orders: { types: ["weapon"], rarities: ["common"], maxGrade: 3 }, repair: { types: ["weapon", "nonsense"], rarities: ["common"], rate: 30 }, table });
  ok(stall.name === "Market Stall" && stall.system.markup === 120 && stall.system.orders.maxGrade === 3 && stall.system.repair.types.join() === "weapon" && stall.system.table === "RollTable.market" && stall.system.open === true,
    "shops.configure: sets what is given (rules made safe, a table by document), and leaves the rest");
  game.user.isGM = false;
  let refused = false; try { await api.configure(stall, { markup: 1 }); } catch (err) { refused = true; }
  game.user.isGM = true;
  ok(refused && stall.system.markup === 120, "…and only for a GM");
  let notShop = false; try { await api.stock(hero, []); } catch (err) { notShop = true; }
  ok(notShop, "…and only on a shop");
  game.settings.get = settings; }

console.log(fails ? `\n${fails} FAILED` : "\nAll shop checks passed");
if (fails) process.exit(1);
