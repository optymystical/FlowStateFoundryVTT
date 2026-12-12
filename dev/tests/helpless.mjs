import { mergedFlag } from "./support/flags.mjs";
// Martial Theory automation: parry, riposte, grapple, break free, throw grappled, stances.
import { installFoundry } from "./support/foundry.mjs";
let seq = []; const messages = []; const uuids = new Map();
let dialog = () => ({ net: 0 });
const { combat } = installFoundry({ roll: () => (seq.length ? seq.shift() : 10), dialog: c => dialog(c), messages, uuids });

const { FlowStateActorData, FlowStateWeaponData } = await import("../../module/data.mjs");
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
const hero = mkActor("Hero", {}, { "martial-theory": 3 });
const orc = mkActor("Orc");
const sword = mkWeapon(hero, "Sword", {});
const axe = mkWeapon(orc, "Axe", {});
combat.combatant = { actor: hero };
console.log("== Unconscious can't act");
orc.statuses.add("unconscious"); orc.statuses.add("prone");
game.user.targets = new Set([{ actor: hero }]);
const n = messages.length;
await actions.rollWeaponAttack(orc, axe); await actions.useStance(orc, "psych"); await actions.recoverEnergy(orc);
ok(messages.length === n, "no attack/stance/recover while unconscious");
console.log("== Attacks on an unconscious target: full stealth automatically");
game.user.targets = new Set([{ actor: orc }]);
let seen = "";
dialog = c => { seen = c; return { mode: "strike", net: 0, stacks: 0 }; };
seq = [20]; await actions.rollWeaponAttack(hero, sword);
ok(!seen.includes('name="stealth"'), "no Stealth dropdown in the attack dialog");
const atk = messages.at(-2), def = messages.at(-1);
ok(!atk.content.includes("fs-defend") && atk.content.includes("attacked as if from full stealth"), "no Dodge/Parry buttons, explained");
const r = def.flags.flowstate.defense.result;
ok(r.hit && def.content.includes("Unconscious"), `resolved automatically: ${r.outcome}`);
ok(/Advantage \(Orc prone/.test(text(atk)), "prone gives the melee attack Advantage");

console.log("== Objects: no Pain Threshold, never Unconscious or Prone");
{
  const kinds = await import("../../module/kinds.mjs");
  const arcana = await import("../../module/arcana.mjs");
  const crate = mkActor("Crate"); crate.type = "npc";
  ok(!kinds.isObject(crate) && kinds.isLiving(crate), "an ordinary NPC is a living creature, not an object");
  // The world option: off, a fixed dodge alone changes nothing; on, it makes the NPC an object.
  crate.flags.flowstate = { fixedDodge: { on: true, value: 12 } };
  ok(!kinds.isObject(crate), "a fixed dodge alone is not an object while the world option is off");
  kinds.objectRule.fixedDodge = true;
  ok(kinds.isObject(crate) && kinds.noPainThreshold(crate), "with the world option on, a fixed-dodge NPC is an object");
  crate.flags.flowstate.fixedDodge.on = false;
  ok(!kinds.isObject(crate), "…and not once its fixed dodge is off");
  kinds.objectRule.fixedDodge = false;
  // The NPC's own Object tick works either way.
  crate.flags.flowstate.object = true;
  ok(kinds.isObject(crate) && !kinds.isLiving(crate), "the Object tick makes it an object (not a living target)");
  await actions.setStatus(crate, "prone", true); await actions.setStatus(crate, "unconscious", true);
  ok(!crate.statuses.has("prone") && !crate.statuses.has("unconscious"), "it can't be knocked Prone or made Unconscious");
  await actions.setStatus(crate, "grappled", true);
  ok(crate.statuses.has("grappled"), "other statuses still apply");
  crate.statuses.delete("grappled");
  crate.system.hp.value = 1;
  ok(crate.system.hp.value < crate.system.hp.pain, `its HP (1) is under what would be its Pain Threshold (${crate.system.hp.pain})`);
  await arcana.reevaluate(crate);
  ok(!crate.statuses.has("unconscious"), "below it, an object stays up");
  // Cleave is damage to objects, and this NPC is one: it lands on it (after whatever object is in the way).
  let cl = await actions.damageOutcome(crate, 30, "physical", { cleave: 15 });
  ok(cl.toHp === 45 && cl.lines.some(l => /Cleave: 15 hits/.test(l)) && !cl.lines.some(l => /no object in the way/.test(l)), `Cleave lands on an object: 30 + Cleave 15 = 45 (${cl.toHp})`);
  cl = await actions.damageOutcome(crate, 0, "physical", { cleave: 15 });
  ok(cl.toHp === 15, `Cleave alone still damages it (${cl.toHp})`);
  // Rend and Melt Strengthen damage to objects: the damage to this NPC, its Cleave included.
  cl = await actions.damageOutcome(crate, 30, "physical", { rend: { stacks: 1 } });
  ok(cl.toHp === 45 && cl.lines.some(l => /^Rend: .*30 → 45/.test(l)), `Rend: 30 to an object is Strengthened to 45 (${cl.toHp})`);
  cl = await actions.damageOutcome(crate, 30, "physical", { rend: { stacks: 2 }, cleave: 10 });
  ok(cl.toHp === 80, `Rend ×2 (Shred) with Cleave 10: (30 + 10) × 2 = 80 (${cl.toHp})`);
  cl = await actions.damageOutcome(crate, 20, "acid", { rend: { stacks: 1 }, archetype: "magic" });
  ok(cl.toHp === 30 && cl.lines.some(l => /^Melt: .*20 → 30/.test(l)), `Melt: a spell's 20 to an object is Strengthened to 30 (${cl.toHp})`);
  crate.flags.flowstate.object = false;
  cl = await actions.damageOutcome(crate, 30, "physical", { rend: { stacks: 1 } });
  ok(cl.toHp === 30, `the same NPC without the tick: Rend does nothing to it (${cl.toHp})`);
  crate.flags.flowstate.object = true;
  crate.flags.flowstate.object = false;
  cl = await actions.damageOutcome(crate, 30, "physical", { cleave: 15 });
  ok(cl.toHp === 30 && cl.lines.some(l => /no object in the way/.test(l)), `the same NPC without the tick takes no Cleave (${cl.toHp})`);
  kinds.objectRule.fixedDodge = true; crate.flags.flowstate.fixedDodge = { on: true, value: 0 };
  cl = await actions.damageOutcome(crate, 30, "physical", { cleave: 15 });
  ok(cl.toHp === 45, `an object by the world option takes Cleave too (${cl.toHp})`);
  kinds.objectRule.fixedDodge = false; crate.flags.flowstate.object = true;
  crate.flags.flowstate.object = false;
  const wasGM = game.user.isGM; game.user.isGM = true;          // reevaluate asks the GM's client
  await arcana.reevaluate(crate);
  game.user.isGM = wasGM;
  ok(crate.statuses.has("unconscious"), "the same NPC without the tick falls unconscious");
  ok(!kinds.isObject({ type: "pile", flags: { flowstate: { object: true } } }), "a pile or shop is never one (they aren't creatures at all)");
}
