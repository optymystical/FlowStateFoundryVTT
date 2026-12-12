import { mergedFlag } from "./support/flags.mjs";
// Ignite and the Stain variants: stacking rules, end-of-turn ticks, armor-held stacks, removal.
import { installFoundry } from "./support/foundry.mjs";
let seq = []; const messages = []; const uuids = new Map();
let dialog = () => ({ net: 0 });
const { combat } = installFoundry({ roll: () => (seq.length ? seq.shift() : 10), dialog: c => dialog(c), messages, uuids });

const { FlowStateActorData, FlowStateWeaponData, FlowStateShroudData, FlowStateFociData } = await import("../../module/data.mjs");
const actions = await import("../../module/actions.mjs");
const set = (o, k, v) => foundry.utils.setProperty(o, k, v);
function mkActor(name, extra={}, trees={}) {
  const a = { name, uuid: "Actor."+name, isOwner: true, items: [], statuses: new Set(), flags: {} };
  a.items.get = id => a.items.find(i => i.id === id);
  a.update = async u => { for (const [k,v] of Object.entries(u)) set(a, k, v); };
  a.setFlag = async (s,k,v) => set(a.flags, `${s}.${k}`, mergedFlag(a.flags, `${s}.${k}`, v));
  a.getFlag = (s,k) => foundry.utils.getProperty(a.flags, `${s}.${k}`);
  a.unsetFlag = async (s,k) => set(a.flags, `${s}.${k}`, undefined);
  a.toggleStatusEffect = async (id, { active }) => { active ? a.statuses.add(id) : a.statuses.delete(id); };
  a.getActiveTokens = () => [];
  a.system = Object.assign(Object.create(FlowStateActorData.prototype), { stats:{str:30,dex:30,con:30,pon:10,snap:10,will:10,reach:10,grasp:10,build:10}, skillPoints:30, unspentStats:0, statCarry:0, trees, size:3, hp:{value:432,lost:0}, energy:{value:50}, ap:{value:6}, rp:{value:6}, conditions:{ignite:0,stain:0,slow:0,haste:0}, lift:0, daysWithoutRest:0, ...extra }, { parent: a });
  a.system.prepareDerivedData(); uuids.set(a.uuid, a); game.actors.push(a);
  combat.combatants.push({ actor: a });
  return a;
}
function mkWeapon(actor, id, sys) {
  const i = { id, name: id, type: "weapon", uuid: `${actor.uuid}.Item.${id}`, parent: actor, actor };
  i.system = Object.assign(Object.create(FlowStateWeaponData.prototype), { weaponType: "bladed", weight: "light", material: "hardwood", grade: 1, twoHanded: false, equipped: true, secondHand: false, loaded: true, rounds: 1, magazine: 1, wear: 0, ...sys }, { parent: i });
  i.update = async u => { for (const [k,v] of Object.entries(u)) set(i, k, v); i.system.prepareDerivedData(); };
  i.system.prepareDerivedData(); actor.items.push(i); uuids.set(i.uuid, i); return i;
}
const text = m => m.content.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const ok = (c, msg) => console.log(`  ${c ? "PASS" : "FAIL"} ${msg}`);

globalThis.CONFIG = {};
let fails = 0; const ok2 = (c, m) => { ok(c, m); if (!c) fails++; };
const R = await import("../../module/rules.mjs");

console.log("== Stack rules");
const c0 = { ignite: 5, stain: 4, solid: 3, searing: 0, frozen: 0, electric: 0 };
ok2(R.addStacks(c0, "stain", 2).stain === 6 && R.addStacks(c0, "ignite", 3).ignite === 8, "Normal stacks add");
const s1 = R.addStacks(c0, "searing", 7);
ok2(s1.searing === 7 && s1.stain === 0 && s1.solid === 0 && s1.frozen === 0 && s1.electric === 0, "Searing overrides the other Stain types");
ok2(R.addStacks({ ...c0, frozen: 2 }, "electric", 4).frozen === 0 && R.addStacks({ ...c0, frozen: 2 }, "electric", 4).electric === 4, "Electric overrides Frozen");
ok2(R.igniteTotal({ ignite: 5, searing: 3 }) === 8 && R.stainTotal({ stain: 1, solid: 2, searing: 3, frozen: 4, electric: 5 }) === 15, "Searing counts as both Ignite and Stain");
const fz = R.freezeStains({ stain: 3, solid: 2, searing: 0, frozen: 1, electric: 0 }, 4);
ok2(fz.frozen === 10 && fz.stain === 0 && fz.solid === 0, "Freezing converts every Stain (plus the new ones) to Frozen");
const t = R.tickAmounts({ ignite: 4, stain: 3, solid: 2, searing: 5, frozen: 6, electric: 7 });
ok2(t.heat === 9 && t.acid === 3 + 2 + 5 + 6 && t.radiation === 7 && t.energy === 6, "Per-turn ticks: Searing is 1 heat + 1 acid per stack, Frozen also drains Energy");

console.log("== End of turn");
const A = mkActor("Victim", { energy: { value: 50 }, conditions: { ignite: 10, stain: 0, slow: 0, haste: 0, solid: 0, searing: 4, frozen: 6, electric: 5 } });
A.getFlag = (s, k) => k === "electricBy" ? "Actor.Caster" : undefined;
const hp0 = A.system.hp.value;
messages.length = 0;
await actions.endOfTurn(A);
ok2(A.system.hp.value === hp0 - (10 + 4) - (4 + 6) - 5, `Heat 14, Acid 10, Radiation 5 (HP ${hp0} → ${A.system.hp.value})`);
ok2(A.system.energy.value === 44, "Frozen Stains drain 6 Energy");
ok2(A.system.conditions.electric === 0, "Electric Stains are used up");
ok2(messages.some(m => /Pass them on/.test(m.content)), "The caster is offered a chance to pass them on");
ok2(A.system.conditions.searing === 4 && A.system.conditions.ignite === 10, "Searing and Ignite stay until removed");

console.log("== Stacks on whatever is damaged");
const B = mkActor("Wearer");
const armor = { id: "ar", name: "Plate", type: "armor", uuid: "Actor.Wearer.Item.ar", isOwner: true, system: { profile: { valid: true, limit: 10 }, broken: false, durability: { value: 50, max: 50 }, wear: 0, conditions: { ignite: 0, stain: 0, solid: 0, searing: 0, frozen: 0, electric: 0 } } };
armor.update = async u => { for (const [k, v] of Object.entries(u)) set(armor, k, v); };
B.system.armor = armor;
let line = await actions.giveStacks(B, "ignite", 12, { outcome: { toHp: 0, armorLoss: 5 } });
ok2(armor.system.conditions.ignite === 12 && /Plate/.test(line), "Damage the armor absorbed: the Ignite goes on the armor");
line = await actions.giveStacks(B, "stain", 7, { outcome: { toHp: 3, armorLoss: 5 } });
ok2(B.system.conditions.stain === 7, "Damage that reached HP: the Stain goes on the creature");
line = await actions.giveStacks(B, "searing", 4, { first: true });
ok2(armor.system.conditions.searing === 4, "With no damage the armor is hit first");
armor.system.wear = 0; messages.length = 0;
B.system.conditions.slow = 0; B.system.conditions.haste = 0;
await actions.endOfTurn(B);
ok2(armor.system.wear >= 12 + 4 * 2, `The armor's own stacks wear it down (wear ${armor.system.wear})`);

console.log("== Removal");
B.system.ap.value = 6; B.system.conditions.solid = 3; armor.system.conditions.solid = 2;
combat.combatant = { actor: B };
await actions.clearCondition(B, "solid");
ok2(B.system.ap.value === 0 && B.system.conditions.solid === 0 && armor.system.conditions.solid === 0, "Solid Stains take 6 AP to remove (creature and armor)");
B.system.conditions.electric = 3; B.system.ap.value = 6;
await actions.clearCondition(B, "electric");
ok2(B.system.conditions.electric === 3 && B.system.ap.value === 6, "Electric Stains can't be removed");

console.log("== Melt: Melted Stains (Acid)");
const mc = R.addStacks({ stain: 4 }, "stain", 6, { melted: 6 });
ok2(mc.stain === 10 && mc.melted === 6, "Stains from a Spell with Melt are counted as Melted");
ok2(!("melted" in R.addStacks(c0, "stain", 2)) && !("melted" in R.addStacks(c0, "searing", 2)), "With no Melt nothing is counted");
ok2(R.meltedTotal({ stain: 3, melted: 9 }) === 3 && R.meltedPart({ stain: 6, solid: 4, melted: 5 }, 6) === 3, "Never more Melted than there are Stains; each kind has the same share");
const mo = R.addStacks({ stain: 10, melted: 10 }, "searing", 4);
ok2(mo.stain === 0 && mo.searing === 4 && mo.melted === 0, "Stains that are overridden take their Melted count with them");
const md = R.dropStacks({ stain: 6, solid: 4, melted: 5 }, "stain");
ok2(md.stain === 0 && md.melted === 2, "Removing one kind removes its share of the Melted ones");
const mt = R.tickAmounts({ ignite: 4, stain: 6, searing: 4, electric: 0, melted: 5 });
ok2(mt.melted.acid === 5 && mt.melted.heat === 2 && mt.heat === 8 && mt.acid === 10, "Half the Stains Melted: half of each tick they deal");

const mockArmor = (owner, conditions = {}) => {
  const a = { id: "ar", name: "Plate", type: "armor", uuid: `${owner.uuid}.Item.ar`, isOwner: true, system: { profile: { valid: true, limit: 10 }, broken: false, durability: { value: 500, max: 500 }, wear: 0, conditions: { ignite: 0, stain: 0, solid: 0, searing: 0, frozen: 0, electric: 0, ...conditions } } };
  a.update = async u => { for (const [k, v] of Object.entries(u)) { set(a, k, v); if (k === "system.wear") a.system.durability.value = 500 - v; } };
  owner.system.armor = a; uuids.set(a.uuid, a);
  return a;
};
// A Stain on the creature: its tick is ordinary damage, and the armor that soaks it loses half as much again when the Stain is Melted.
const tick = async (name, conditions) => {
  const a = mkActor(name, { conditions: { ignite: 0, stain: 0, slow: 0, haste: 0, solid: 0, searing: 0, frozen: 0, electric: 0, ...conditions } });
  const ar = mockArmor(a), hp = a.system.hp.value;
  messages.length = 0;
  await actions.endOfTurn(a);
  return { wear: ar.system.wear, lost: hp - a.system.hp.value, card: text(messages.at(-1)) };
};
const plain = await tick("Plain", { stain: 30 }), melted = await tick("Melted", { stain: 30, melted: 30 }), half = await tick("Half", { stain: 30, melted: 15 });
ok2(plain.wear > 0 && melted.wear === Math.floor(plain.wear * 1.5) && melted.lost === plain.lost, `A Melted Stain's tick: the armor loses half as much again (${plain.wear} → ${melted.wear}), the creature the same (${melted.lost})`);
ok2(half.wear === Math.floor(plain.wear * 1.25), `Half of them Melted: half as Strengthened (${half.wear})`);
ok2(/Melted: Strengthened against objects/.test(melted.card) && /15 of it Melted/.test(half.card) && !/Melt/.test(plain.card), "The End of Turn card says so");
// Stains on an object itself (armor that soaked the hit, an item aimed at).
const W = mkActor("Wearer2");
const wa = mockArmor(W, { stain: 8, melted: 8 });
await actions.endOfTurn(W);
ok2(wa.system.wear === 12, `Armor with 8 Melted Stains of its own takes 12 (${wa.system.wear})`);
wa.system.wear = 0; wa.system.conditions.melted = 4; messages.length = 0;
await actions.endOfTurn(W);
ok2(wa.system.wear === 10 && /Plate takes 10 from its own Ignite\/Stain \(Melt: \+2\)/.test(text(messages.at(-1))), `…and 10 with 4 of the 8 Melted (${wa.system.wear})`);
// An NPC that is an object takes the Strengthened tick itself.
const crate = mkActor("Crate", { conditions: { ignite: 0, stain: 10, slow: 0, haste: 0, solid: 0, searing: 0, frozen: 0, electric: 0, melted: 10 } });
crate.type = "npc"; crate.flags.flowstate = { object: true };
let chp = crate.system.hp.value;
await actions.endOfTurn(crate);
ok2(chp - crate.system.hp.value === 15, `An object NPC with 10 Melted Stains takes 15 (${chp - crate.system.hp.value})`);
crate.flags.flowstate.object = false; chp = crate.system.hp.value;
await actions.endOfTurn(crate);
ok2(chp - crate.system.hp.value === 10, `…and 10 when it's a creature (${chp - crate.system.hp.value})`);
// Giving, removing and passing on.
const G = mkActor("Stained");
line = await actions.giveStacks(G, "stain", 5, { outcome: { toHp: 3, armorLoss: 0 }, melt: true });
ok2(G.system.conditions.stain === 5 && G.system.conditions.melted === 5 && /\(Melted\)/.test(line), "giveStacks: Stains from a Melt Spell are marked Melted");
await actions.giveStacks(G, "stain", 5, { outcome: { toHp: 3, armorLoss: 0 } });
await actions.giveStacks(G, "ignite", 5, { outcome: { toHp: 3, armorLoss: 0 }, melt: true });
ok2(G.system.conditions.stain === 10 && G.system.conditions.melted === 5, "…other Stains and Ignite are not");
G.system.ap.value = 6; combat.combatant = { actor: G };
await actions.clearCondition(G, "stain");
ok2(G.system.conditions.stain === 0 && G.system.conditions.melted === 0, "Removing the Stains removes their Melted count");
const E = mkActor("Charged", { conditions: { ignite: 0, stain: 0, slow: 0, haste: 0, solid: 0, searing: 0, frozen: 0, electric: 6, melted: 6 } });
E.flags.flowstate = { electricBy: "Actor.Caster" };
messages.length = 0;
await actions.endOfTurn(E);
ok2(E.system.conditions.electric === 0 && E.system.conditions.melted === 0 && messages.at(-1).flags.flowstate.electric.melted === 6, "Electric Stains that go off carry their Melted count to whoever they're passed to");

console.log(fails ? `\n${fails} FAILED` : "\nAll stain checks passed");
if (fails) process.exit(1);
