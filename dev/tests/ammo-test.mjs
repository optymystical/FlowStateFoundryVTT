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
game.settings.get = (m, k) => k === "requireAmmo" ? true : false;
let fails = 0; const ok2 = (c, m) => { ok(c, m); if (!c) fails++; };
const mkGear = (actor, id, sys) => { const i = { id, name: id, type: "gear", uuid: `${actor.uuid}.Item.${id}`, parent: actor, system: { quantity: 1, ammoType: "", ...sys } };
  i.update = async u => { for (const [k, v] of Object.entries(u)) set(i, k, v); }; actor.items.push(i); return i; };
const shooter = mkActor("Shooter", {}, { "martial-theory": 1 });
const foe = mkActor("Foe");
const gun = mkWeapon(shooter, "Carbine", { weaponType: "assault", weight: "light", material: "hardwood", grade: 3, rounds: 0, magazine: 3 });
const refill = a => { a.system.ap.value = 6; a.system.rp.value = 6; };
console.log("== Ammunition");
refill(shooter);
await actions.reloadWeapon(shooter, gun);
ok2(gun.system.rounds === 0 && shooter.system.rp.value === 6, "no ammunition: can't reload (no RP spent)");
const box = mkGear(shooter, "Assault Rounds", { ammoType: "assault", quantity: 2 });
mkGear(shooter, "Arrows", { ammoType: "longshot", quantity: 50 });
await actions.reloadWeapon(shooter, gun);
ok2(gun.system.rounds === 2 && box.system.quantity === 0 && shooter.system.rp.value === 5, "reload loads what's left (2 of 3) from matching ammo only");
box.system.quantity = 10; refill(shooter);
await actions.reloadWeapon(shooter, gun);
ok2(gun.system.rounds === 3 && box.system.quantity === 9, "reload any time: a partly loaded weapon only takes what it needs (1 ammo for the missing shot), never past its maximum (3)");
game.user.targets = new Set([{ actor: foe }]); dialog = () => ({ net: 0, stacks: 0, mode: "r1" }); seq = [20];
await actions.rollWeaponAttack(shooter, gun);
ok2(gun.system.rounds === 2 && gun.system.loaded, "each attack uses one loaded shot");
ok2(actions.ammoCount(shooter, "assault") === 9 && actions.ammoCount(shooter, "longshot") === 50, "ammo counted per type");

console.log("== Multi-type attack");
const gb = mkWeapon(shooter, "Gunblade", { weaponType: "bladed", extraTypes: ["assault"], weight: "light", material: "hardwood", grade: 3, rounds: 1, magazine: 1, equipped: true });
gun.system.equipped = false; gun.system.prepareDerivedData();
shooter.system.trees["martial-theory"] = 5; refill(shooter);
let asked = "";
dialog = c => { if (/attack as|Weapon type/.test(c)) { asked = c; return { type: "assault" }; } return { net: 0, stacks: 0, mode: "r1" }; };
seq = [20]; await actions.rollWeaponAttack(shooter, gb);
const o = messages.at(-1).flags.flowstate.attack.opts;
ok2(/Bladed/.test(asked) && /Assault/.test(asked) && o.attackType === "assault" && gb.system.rounds === 0, "Weapon Master: choose the type; Assault fires and uses its loaded shot");
shooter.system.trees["martial-theory"] = 1; refill(shooter); asked = "";
dialog = c => { if (/Weapon type/.test(c)) asked = c; return { net: 0, stacks: 0, mode: "strike" }; };
seq = [20]; await actions.rollWeaponAttack(shooter, gb);
ok2(!asked && messages.at(-1).flags.flowstate.attack.opts.attackType === "bladed", "without T5: main type only, no prompt");
process.exit(fails ? 1 : 0);
