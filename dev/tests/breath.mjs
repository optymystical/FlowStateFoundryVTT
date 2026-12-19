import { mergedFlag } from "./support/flags.mjs";
// Drakenblood breath (Elemental Gland): an Unarmed attack made with the breath instead of the body. It runs through rollWeaponAttack, so the Brawling
// Methods and follow-ups work on it; it is ranged (15 ft), deals the gland's element, is a natural attack, needs no fist and can't grapple.
import { installFoundry } from "./support/foundry.mjs";
let seq = []; const messages = []; const uuids = new Map();
let dialog = () => ({ net: 0 });
const { combat } = installFoundry({ roll: () => (seq.length ? seq.shift() : 10), dialog: c => dialog(c), messages, uuids });
globalThis.Hooks = { on: () => {}, once: () => {}, callAll: () => {} };
globalThis.CONFIG = {};
const warns = [];
ui.notifications.warn = m => { warns.push(m); console.log("  WARN", m); };
game.settings.get = (s, k) => k === "enforceRange";

const { FlowStateActorData, FlowStateWeaponData } = await import("../../module/data.mjs");
const actions = await import("../../module/actions.mjs");
const anc = await import("../../module/ancestry.mjs");
actions.registerAncestry(anc.hooks);
const set = (o, k, v) => foundry.utils.setProperty(o, k, v);
function mkActor(name, trees = {}, abc = {}, stats = {}) {
  const a = { name, uuid: "Actor." + name, isOwner: true, items: [], statuses: new Set(), flags: {}, effects: [] };
  a.items.get = id => a.items.find(i => i.id === id);
  a.update = async u => { for (const [k, v] of Object.entries(u)) set(a, k, v); };
  a.setFlag = async (s, k, v) => set(a.flags, `${s}.${k}`, mergedFlag(a.flags, `${s}.${k}`, v));
  a.getFlag = (s, k) => foundry.utils.getProperty(a.flags, `${s}.${k}`);
  a.unsetFlag = async (s, k) => set(a.flags, `${s}.${k}`, undefined);
  a.toggleStatusEffect = async (id, { active }) => { active ? a.statuses.add(id) : a.statuses.delete(id); };
  a.getActiveTokens = () => [];
  a.system = Object.assign(Object.create(FlowStateActorData.prototype), { stats: { str: 30, dex: 30, con: 30, pon: 10, snap: 10, will: 10, reach: 10, grasp: 10, build: 10, ...stats }, skillPoints: 30, unspentStats: 0, statCarry: 0,
    trees, abc, freeTrees: {}, size: 3, hp: { value: 432, lost: 0 }, energy: { value: 200, bonus: 0 }, ap: { value: 6 }, rp: { value: 6 }, conditions: { ignite: 0, stain: 0, slow: 0, haste: 0 }, lift: 0, daysWithoutRest: 0,
    senses: { sight: "primary", hearing: "primary", smell: "secondary" } }, { parent: a });
  a.system.prepareDerivedData(); uuids.set(a.uuid, a); game.actors.push(a);
  combat.combatants.push({ actor: a });
  return a;
}
function mkWeapon(actor, id, sys) {
  const i = { id, name: id, type: "weapon", uuid: `${actor.uuid}.Item.${id}`, parent: actor, actor };
  i.system = Object.assign(Object.create(FlowStateWeaponData.prototype), { weaponType: "bladed", weight: "light", material: "hardwood", grade: 1, twoHanded: false, equipped: true, secondHand: false, loaded: true, rounds: 1, magazine: 1, wear: 0, ...sys }, { parent: i });
  i.update = async u => { for (const [k, v] of Object.entries(u)) set(i, k, v); i.system.prepareDerivedData(); };
  i.system.prepareDerivedData(); actor.items.push(i); uuids.set(i.uuid, i); return i;
}
globalThis.canvas = { grid: { size: 100, distance: 5, isGridless: false,
  measurePath: ([p, q]) => ({ distance: Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y)) / 20 }), getCenterPoint: o => o },
  dimensions: { size: 100, distance: 5, sceneX: 0, sceneY: 0, sceneWidth: 10000, sceneHeight: 10000 }, tokens: { controlled: [], placeables: [] }, scene: {} };
function place(actor, gx, gy) {
  const doc = { x: gx * 100, y: gy * 100, width: 1, height: 1, isOwner: true, uuid: actor.uuid + ".Token", update: async u => { Object.assign(doc, u); } };
  const tok = { id: actor.name, name: actor.name, actor, document: doc, get center() { return { x: doc.x + 50, y: doc.y + 50 }; } };
  actor.getActiveTokens = () => [tok]; canvas.tokens.placeables.push(tok); return tok;
}
let fails = 0; const ok = (c, m) => { console.log(`  ${c ? "PASS" : "FAIL"} ${m}`); if (!c) fails++; };
const text = m => m.content.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const atks = () => messages.filter(m => m.flags?.flowstate?.attack);
const lastAtk = () => atks().at(-1);
const O = m => m.flags.flowstate.attack.opts;
const refill = a => { a.system.ap.value = 6; a.system.rp.value = 6; a.system.energy.value = 300; };

const drake = mkActor("Drake", { "martial-theory": 1, "martial-brawling-methods": 5, "ancestry-draken-elements": 1 }, { ancestry: "drakenblood", element: "cold" }, { str: 40 });
const orc = mkActor("Orc");
const fists = mkWeapon(drake, "Unarmed", { weaponType: "unarmed", weight: "light", material: "", equipped: true, secondHand: true });
const drakeTok = place(drake, 0, 0), orcTok = place(orc, 4, 0);          // 15 ft between their borders
combat.combatant = { actor: drake };
const aim = () => { game.user.targets = new Set([orcTok]); };
const eff = drake.system.derived.effective;
ok(Math.round(actions.tokenDistance(drakeTok, orcTok)) === 15, `the Orc stands 15 ft away (${actions.tokenDistance(drakeTok, orcTok)})`);

console.log("== The Breath rows open the Unarmed attack, with the breath");
aim(); refill(drake); seq = [20];
await actions.withAutoAnswers("", {}, () => anc.run(drake, "breath:light"));
let a = lastAtk();
ok(a && O(a).breath === "cold" && O(a).type === "cold" && O(a).natural === true, "Breath: Light is a natural attack of the gland's element (Cold)");
ok(O(a).unarmedWeight === "light" && O(a).attackType === "unarmed" && O(a).melee === false && !O(a).itemUuid, "…a Light Unarmed attack, ranged");
ok(drake.system.ap.value === 4 && /Breath \(Cold, Light\)/.test(text(a)), `…for 2 AP (AP ${drake.system.ap.value}), named Breath (Cold, Light)`);
ok(O(a).scaling === undefined && /made with your breath/.test(text(a)), "…its Scaling Stat is the Unarmed one (Dexterity), and the card says how it was made");
const fl = m => m.flags.flowstate.followups?.list ?? [];
ok(fl(a).some(f => f.kind === "fast" && f.breath === "cold" && /a fist or breath/.test(f.label)), `…and it opens a Fast follow-up, with a fist or the breath (${fl(a).map(f => f.label).join(" | ")})`);
refill(drake); seq = [20];
await actions.withAutoAnswers("", {}, () => anc.run(drake, "breath:heavy"));
a = lastAtk();
ok(O(a).unarmedWeight === "heavy" && O(a).breath === "cold" && drake.system.ap.value === 3, `Breath: Heavy is a Heavy Unarmed attack for 3 AP (AP ${drake.system.ap.value})`);
ok(fl(a).some(f => f.kind === "solitary" && f.breath === "cold" && f.weight === "heavy") && !fl(a).some(f => f.kind === "fast"), "…with a Solitary follow-up (the breath again), no Fast one");
const heavyBreath = a;

console.log("== Range: 15 ft for the breath, melee reach for the body");
refill(drake); let n = atks().length; warns.length = 0;
dialog = () => ({ weight: "light", breath: "", mode: "strike", net: 0, stacks: 0 });
await actions.rollWeaponAttack(drake, fists);
ok(atks().length === n && /Out of range for a melee strike/.test(warns.join()), "a punch can't reach 15 ft");
orcTok.document.x = 500; warns.length = 0;
dialog = () => ({ weight: "light", breath: "cold", mode: "strike", net: 0, stacks: 0 });
await actions.rollWeaponAttack(drake, fists);
ok(atks().length === n && /Out of range for your breath \(15 ft\)/.test(warns.join()), "the breath can't reach 20 ft");
orcTok.document.x = 400;

console.log("== The Brawling Methods work on a breath");
let seen = "";
refill(drake); seq = [20]; const e0 = drake.system.energy.value;
dialog = c => { seen = c; return { weight: "light", breath: "cold", mode: "strike", net: 0, stacks: 0, twinFang: "adv" }; };
await actions.rollWeaponAttack(drake, fists);
a = lastAtk();
ok(/name="breath"/.test(seen) && /Your breath: Cold/.test(seen) && /Twin Fang/.test(seen) && /Dragon Lash/.test(seen), "the Unarmed dialog offers the breath beside the Brawling Methods");
ok(O(a).breath === "cold" && /Twin Fang \(Advantage\)/.test(text(a)) && drake.system.energy.value === e0 - eff.dex.min, `Twin Fang on a Light breath: Advantage, ${eff.dex.min} Energy`);
ok(fl(a).some(f => f.kind === "fast" && f.twinFang), "…and its Fast follow-up carries Twin Fang");
const lightBreath = a;
refill(drake); seq = [20];
dialog = () => ({ weight: "heavy", breath: "cold", mode: "strike", net: 0, stacks: 0, heavyTech: "dragon" });
await actions.rollWeaponAttack(drake, fists);
a = lastAtk();
ok(O(a).breath === "cold" && O(a).dragonLash === true && O(a).knockback > 0, `Dragon Lash on a Heavy breath (Knockback ${O(a).knockback})`);
refill(drake); seq = [20];
dialog = () => ({ weight: "heavy", breath: "cold", mode: "strike", net: 0, stacks: 0, heavyTech: "kick" });
await actions.rollWeaponAttack(drake, fists);
ok(O(lastAtk()).kickOut === true && O(lastAtk()).breath === "cold", "Kick Out on a Heavy breath");

console.log("== Follow-ups");
const fast = m => ({ ...fl(m).find(f => f.kind === "fast"), source: m.id, targetActors: [orc] });
refill(drake); n = atks().length; warns.length = 0;
seq = [20]; dialog = () => ({ breath: "cold", mode: "strike", net: 0, stacks: 0, twinFangPick: "adv" });
await actions.rollWeaponAttack(drake, fists, fast(lightBreath));
a = lastAtk();
ok(atks().length === n + 1 && O(a).breath === "cold" && O(a).melee === false && drake.system.ap.value === 6 && !warns.length, "a breath's Fast follow-up can be the breath again (15 ft, no AP)");
orcTok.document.x = 100;          // next to the Orc: the fist can reach
n = atks().length;
seq = [20]; dialog = c => { seen = c; return { breath: "", mode: "strike", net: 0, stacks: 0, twinFangPick: "str" }; };
await actions.rollWeaponAttack(drake, fists, fast(lightBreath));
a = lastAtk();
ok(atks().length === n + 1 && !O(a).breath && O(a).type !== "cold" && O(a).melee === true && drake.system.ap.value === 6, "…or a fist (melee, Physical), for no AP");
ok(/name="breath"/.test(seen), "…the follow-up's dialog still offers the choice");
orcTok.document.x = 400;
// A fist first, with only one fist free: the Fast follow-up is the breath.
fists.system.secondHand = false; fists.system.prepareDerivedData();
orcTok.document.x = 100; refill(drake); seq = [20];
dialog = () => ({ weight: "light", breath: "", mode: "strike", net: 0, stacks: 0 });
await actions.rollWeaponAttack(drake, fists);
const punch = lastAtk();
ok(fl(punch).some(f => f.kind === "fast" && f.breath === "" && /breath/.test(f.label)), `one fist free: a punch still opens a Fast follow-up, with the breath (${fl(punch).map(f => f.label).join(" | ")})`);
n = atks().length; warns.length = 0;
dialog = () => ({ breath: "", mode: "strike", net: 0, stacks: 0 });
await actions.rollWeaponAttack(drake, fists, fast(punch));
ok(atks().length === n && /other fist isn't free/.test(warns.join()), "…not with the same fist");
seq = [20]; dialog = () => ({ breath: "cold", mode: "strike", net: 0, stacks: 0 });
await actions.rollWeaponAttack(drake, fists, fast(punch));
ok(atks().length === n + 1 && O(lastAtk()).breath === "cold" && /Breath — Fast follow-up/.test(text(lastAtk())), "…with the breath");
orcTok.document.x = 400; fists.system.secondHand = true; fists.system.prepareDerivedData();
// Solitary: the same weapon again, so a Heavy breath's is a breath (no choice in its dialog).
refill(drake); seq = [20];
const sol = { ...fl(heavyBreath).find(f => f.kind === "solitary"), source: heavyBreath.id, targetActors: [orc] };
dialog = c => { seen = c; return { mode: "strike", net: 0, stacks: 0, jab: true }; };
await actions.rollWeaponAttack(drake, fists, sol);
a = lastAtk();
ok(!/name="breath"/.test(seen) && O(a).breath === "cold" && O(a).unarmedWeight === "heavy" && /Jab/.test(text(a)), "a Heavy breath's Solitary follow-up is the breath again, and takes Jab");

console.log("== Combo and Flow Like Water after a breath and a fist");
{
  orc.isOwner = true; orcTok.document.x = 100; refill(drake); orc.system.hp.value = 432;
  const land = async m => { dialog = () => ({ net: 0 }); seq = [2]; await actions.defend(m, 0, "dodge"); dialog = () => ({ extra: 0 }); seq = [3]; await actions.rollExchangeDamage(messages.at(-1)); };
  seq = [20]; dialog = () => ({ weight: "light", breath: "cold", mode: "strike", net: 0, stacks: 0 });
  await actions.rollWeaponAttack(drake, fists);
  const first = lastAtk(); await land(first);
  seq = [20]; dialog = () => ({ breath: "", mode: "strike", net: 0, stacks: 0 });
  await actions.rollWeaponAttack(drake, fists, fast(first));
  const second = lastAtk(); await land(second);
  await actions.postReadyFollowups(second);
  const card = messages.find(m => m.flags?.flowstate?.brawlingCard?.set === second.id);
  ok(!!card && card.content.includes("Combo") && card.content.includes("Flow Like Water"), "a Light breath and a Fast fist that both hit open Combo and Flow Like Water");
  seq = [20]; dialog = () => ({ breath: "cold", mode: "strike", net: 0, stacks: 0 });
  await actions.rollWeaponAttack(drake, fists, { kind: "combo", weight: "light", net: 1, label: "Combo", source: second.id, targetActors: [orc] });
  ok(O(lastAtk()).breath === "cold" && O(lastAtk()).unarmedWeight === "light" && /Combo/.test(text(lastAtk())), "…and the Combo attack can be a breath");
  orcTok.document.x = 400;
}

console.log("== No fist needed; no grapple");
fists.system.equipped = false; fists.system.secondHand = false; fists.system.prepareDerivedData();
refill(drake); n = atks().length; warns.length = 0;
dialog = () => ({ weight: "light", breath: "", mode: "strike", net: 0, stacks: 0 });
await actions.rollWeaponAttack(drake, fists);
ok(atks().length === n && /Your breath needs no hand/.test(warns.join()), "both hands full: no punch");
seq = [20]; dialog = () => ({ weight: "light", breath: "cold", mode: "strike", net: 0, stacks: 0 });
await actions.rollWeaponAttack(drake, fists);
ok(atks().length === n + 1 && O(lastAtk()).breath === "cold", "…but the breath works");
ok(fl(lastAtk()).some(f => f.kind === "fast" && /Fast follow-up: breath/.test(f.label)), `…and its Fast follow-up is the breath again (${fl(lastAtk()).map(f => f.label).join(" | ")})`);
ok(anc.actionRows(drake).some(r => r.label === "Breath: Light"), "…and the Breath rows are still on the Action List");
fists.system.equipped = true; fists.system.secondHand = true; fists.system.prepareDerivedData();
refill(drake); n = atks().length; warns.length = 0;
dialog = () => ({ weight: "light", breath: "cold", mode: "strike", net: 0, stacks: 0, grapple: true });
await actions.rollWeaponAttack(drake, fists);
ok(atks().length === n && /can't grapple/.test(warns.join()), "a breath can't grapple");

console.log("== The hit: the gland's element");
refill(drake); seq = [20];
dialog = () => ({ weight: "heavy", breath: "cold", mode: "strike", net: 0, stacks: 0 });
await actions.rollWeaponAttack(drake, fists);
a = lastAtk();
orc.isOwner = true; dialog = () => ({ net: 0 }); seq = [2]; await actions.defend(a, 0, "dodge");
const hp0 = orc.system.hp.value;
dialog = () => ({ extra: 0 }); seq = [9, 9, 9, 9]; await actions.rollExchangeDamage(messages.at(-1));
const dmg = messages.at(-1);
ok(orc.system.hp.value < hp0 && /Cold/.test(text(dmg)), `the breath's damage is Cold (${hp0 - orc.system.hp.value}): ${text(dmg).slice(0, 110)}`);

console.log("== Someone with no gland");
const hero = mkActor("Hero", { "martial-theory": 1 }); place(hero, 1, 1);
const fistsH = mkWeapon(hero, "Unarmed", { weaponType: "unarmed", weight: "light", material: "", equipped: true, secondHand: true });
combat.combatant = { actor: hero }; orcTok.document.x = 200; orcTok.document.y = 100; aim(); seq = [20];
dialog = c => { seen = c; return { weight: "light", breath: "cold", mode: "strike", net: 0, stacks: 0 }; };
await actions.rollWeaponAttack(hero, fistsH);
a = lastAtk();
ok(!/name="breath"/.test(seen) && !O(a).breath && O(a).melee === true && fl(a).some(f => /other fist/.test(f.label) && f.breath === undefined), "no breath choice, and an Unarmed attack is what it always was");

if (fails) { console.log(`${fails} FAILED`); process.exit(1); }
console.log("breath tests passed");
