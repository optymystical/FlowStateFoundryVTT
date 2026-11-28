import { mergedFlag } from "./support/flags.mjs";
// Mental Wonders: Life, Death, Order, Chaos, Beyond and Below (their Modes, Tenets and abilities, through the real attack exchange).
import { installFoundry } from "./support/foundry.mjs";
let seq = []; const messages = []; const uuids = new Map();
let dialog = () => ({ net: 0 }); let confirmAnswer = true; let waitAnswer = "ap";
const { combat } = installFoundry({ roll: () => (seq.length ? seq.shift() : 10), dialog: c => dialog(c), confirm: () => confirmAnswer, wait: () => waitAnswer, messages, uuids });

const { FlowStateActorData, FlowStateWeaponData, FlowStateShroudData, FlowStateFociData, FlowStateIconData } = await import("../../module/data.mjs");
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
let fails = 0; const ok2 = (c, m) => { console.log(`  ${c ? "PASS" : "FAIL"} ${m}`); if (!c) fails++; };
globalThis.CONFIG = {};
const T = await import("../../module/terrain.mjs");
const R = await import("../../module/rules.mjs");
actions.GM_ACTIONS.createTerrain = T.gmCreate;

console.log("== Terrain levels and movement cost");
ok2(T.terrainLevel([]) === 0 && T.terrainLevel(["rough"]) === 1 && T.terrainLevel(["rough", "difficult"]) === 2, "Rough +1, difficult +2, the worst wins");
ok2(T.terrainLevel(["difficult", "clear"]) === 0, "Cleared terrain cancels difficult terrain");
ok2(T.squareSideFt(6) === 5 && T.squareSideFt(25) === 5 && T.squareSideFt(30) === 10 && T.squareSideFt(100) === 10 && T.squareSideFt(0) === 5, "A square footprint from the Body (square root, up to whole 5 ft squares)");
ok2(R.movementCost({ terrain: 2 }).ap === 3 && R.movementCost({ terrain: 1 }).ap === 2 && R.movementCost({ crouch: true, terrain: 1 }).ap === 2 && R.movementCost({ crouch: true, terrain: 2 }).ap === 3 && R.movementCost({ prone: true, terrain: 1 }).ap === 3, "Terrain costs AP and doesn't stack with posture (the worst applies)");
const d = T.terrainRegionData("difficult", { cx: 250, cy: 250, sidePx: 200, flags: { terrainOf: "Actor.X" } });
ok2(d.shapes[0].x === 150 && d.shapes[0].width === 200 && d.flags.flowstate.terrain === "difficult" && d.flags.flowstate.terrainOf === "Actor.X", "Region data: a square around the point, flagged with its terrain");
ok2(d.visibility === T.GM_ONLY && T.GM_ONLY === 1, "Terrain regions are visible to the GM only (Region visibility: Gamemaster)");

console.log("== Keeping creatures in step with the terrain they stand in");
const hero = { name: "Hero", uuid: "Actor.Hero", type: "character", flags: {}, getFlag(s, k) { return foundry.utils.getProperty(this.flags, `${s}.${k}`); }, async setFlag(s, k, v) { foundry.utils.setProperty(this.flags, `${s}.${k}`, v); }, async unsetFlag(s, k) { foundry.utils.setProperty(this.flags, `${s}.${k}`, undefined); } };
const mud = { id: "R1", flags: { flowstate: { terrain: "difficult", terrainOf: "Actor.Hero" } } };
const rough = { id: "R2", flags: { flowstate: { terrain: "rough" } } };
const other = { id: "R3", flags: {} };
const regions = new Set([other, rough]);
const token = { actor: hero, regions };
const scene = { id: "S1", tokens: [token], regions: [mud, rough, other], grid: { size: 100, distance: 5 }, createEmbeddedDocuments: async (t, docs) => docs.map((x, i) => ({ id: `N${i}`, ...x })), deleteEmbeddedDocuments: async (t, ids) => { for (const id of ids) { const i = scene.regions.findIndex(r => r.id === id); if (i >= 0) scene.regions.splice(i, 1); } } };
globalThis.game.user.isActiveGM = true; game.user.isGM = true; game.scenes = [scene];
await T.syncTerrain(scene);
ok2(hero.getFlag("flowstate", "terrainLevel") === 1, "Standing in a rough terrain region (and a plain one): level 1");
regions.add(mud); await T.syncTerrain(scene);
ok2(hero.getFlag("flowstate", "terrainLevel") === 2, "Walking into difficult terrain: level 2");
regions.clear(); await T.syncTerrain(scene);
ok2(!hero.getFlag("flowstate", "terrainLevel"), "Leaving the terrain clears it");

console.log("== The creature's movement cost");
const a = { name: "Walker", uuid: "Actor.Walker", isOwner: true, items: [], statuses: new Set(), flags: {}, effects: [], getFlag(s, k) { return foundry.utils.getProperty(this.flags, `${s}.${k}`); } };
a.system = Object.assign(Object.create(FlowStateActorData.prototype), { stats: { str: 10, dex: 10, con: 10, pon: 10, snap: 10, will: 10, reach: 10, grasp: 10, build: 10 }, skillPoints: 30, unspentStats: 0, statCarry: 0, trees: {}, size: 3, hp: { value: 432, lost: 0 }, energy: { value: 100 }, ap: { value: 6 }, rp: { value: 6 }, conditions: { ignite: 0, stain: 0, slow: 0, haste: 0 }, lift: 0, daysWithoutRest: 0 }, { parent: a });
a.system.prepareDerivedData(); const flat = a.system.movement.ap;
foundry.utils.setProperty(a.flags, "flowstate.terrainLevel", 2); a.system.prepareDerivedData();
ok2(a.system.movement.ap === flat + 2, `Moving through difficult terrain costs +2 AP (${flat} → ${a.system.movement.ap})`);

console.log("== Spell terrain (Muddy / Harden)");
const tok = { center: { x: 300, y: 300 }, x: 250, y: 250, name: "Orc" };
const caster = { name: "Mage", uuid: "Actor.Mage", getActiveTokens: () => [{ center: { x: 100, y: 100 }, x: 50, y: 50 }] };
const orcActor = { name: "Orc", uuid: "Actor.Orc", getActiveTokens: () => [tok] };
globalThis.canvas = { scene };
game.scenes = [scene]; game.scenes.get = id => (id === "S1" ? scene : null);
let created = [];
scene.createEmbeddedDocuments = async (t, docs) => { created.push(...docs); scene.regions.push(...docs.map((x, i) => ({ id: `C${created.length}${i}`, ...x }))); return docs; };
const line = await T.placeSpellTerrain({ actor: caster, kind: "difficult", body: 30, target: orcActor, label: "Muddy ground" });
ok2(created.length === 1 && created[0].flags.flowstate.terrain === "difficult" && created[0].shapes[0].width === 200 && /10 ft square around Orc/.test(line), `Muddy puts a 10 ft difficult-terrain square around the target (${line})`);
ok2(created[0].shapes[0].x === 200, "…centred on their token");
ok2(created[0].visibility === T.GM_ONLY, "…and only the GM sees it");
await T.gmCreate({ sceneId: "S1", data: { ...created[0], visibility: 2 } });
ok2(created.at(-1).visibility === T.GM_ONLY, "A relayed request can't make terrain visible to players");
created.pop(); scene.regions.pop();
const old = { id: "OLD", visibility: 2, flags: { flowstate: { terrain: "rough" } } }; scene.regions.push(old);
const updates = []; scene.updateEmbeddedDocuments = async (t, docs) => { updates.push(...docs); };
await T.migrateVisibility();
ok2(updates.some(u => u._id === "OLD") && updates.every(u => u.visibility === T.GM_ONLY && u._id !== "R3"), "Terrain placed before this was shown to players is hidden by the one-time migration (other regions untouched)");
scene.regions.splice(scene.regions.indexOf(old), 1);
await T.placeSpellTerrain({ actor: caster, kind: "clear", body: 6, label: "Hardened ground", ritualOf: "Effect.R" });
ok2(created[1].flags.flowstate.terrain === "clear" && created[1].flags.flowstate.ritualOf === "Effect.R" && created[1].shapes[0].width === 100, "Harden puts cleared terrain around the caster when nothing is targeted, tied to the Ritual");
await T.clearTerrain(caster);
ok2(scene.regions.some(r => r.flags?.flowstate?.ritualOf === "Effect.R") && !scene.regions.some(r => r.flags?.flowstate?.terrainOf === "Actor.Mage" && !r.flags.flowstate.ritualOf), "At the start of the caster's next turn their terrain ends, Ritual terrain stays");
await T.endRitual("Effect.R");
ok2(!scene.regions.some(r => r.flags?.flowstate?.ritualOf === "Effect.R"), "…and Ritual terrain ends with the Ritual");

// The scene-control buttons: one click drops one region even if Foundry reports the click twice.
const before = created.length;
await Promise.all([T.dropTerrain("rough"), T.dropTerrain("rough")]);
ok2(created.length === before + 1 && created.at(-1).flags.flowstate.terrain === "rough" && created.at(-1).flags.flowstate.placed, "A button click drops a single region (a repeat within a moment is ignored)");
await new Promise(r => setTimeout(r, 750));
await T.dropTerrain("rough");
ok2(created.length === before + 2, "…and a later click drops another");
await new Promise(r => setTimeout(r, 750));
await T.dropTerrain("difficult");
ok2(created.length === before + 3 && created.at(-1).flags.flowstate.terrain === "difficult", "…and a different button isn't held up by the last one");

console.log(fails ? `${fails} FAILED` : "all passed");
process.exit(fails ? 1 : 0);
