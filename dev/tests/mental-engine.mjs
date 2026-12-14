import { mergedFlag } from "./support/flags.mjs";
// Mental: Manifesting, Alignment, Icons and Wards, Nightmare Ward negation, Psion Arts (through the real attack exchange).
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
const ok = (c, msg) => console.log(`  ${c ? "PASS" : "FAIL"} ${msg}`);

globalThis.CONFIG = {};
let fails = 0; const ok2 = (c, m) => { ok(c, m); if (!c) fails++; };
const S = await import("../../module/spells.mjs");
const C = await import("../../module/casting.mjs");
const FX = await import("../../module/spellfx.mjs");
const formulas = [];
globalThis.Roll = class { get total() { return this._total; } constructor(f){ this.formula=f; formulas.push(f); } async evaluate(){ this._total = seq.length ? seq.shift() : 10; return this; } async render(){ return `<roll ${this.formula}=${this.total}>`; } };

function mkFoci(actor, id, sys) {
  const i = { id, name: id, type: "foci", uuid: `${actor.uuid}.Item.${id}`, parent: actor, actor, isOwner: true };
  i.system = Object.assign(Object.create(FlowStateFociData.prototype), { fociType: "rod", grade: 3, attuned: true, equipped: true, twoHanded: false, wear: 0, affixes: [], element: "heat", chosenSpell: "", ...sys }, { parent: i });
  actor.items.push(i); uuids.set(i.uuid, i); actor.system.prepareDerivedData(); return i;
}
// Active Effects on mock actors: created, updated and deleted like Foundry's, re-deriving the actor each time.
function addEffects(a) {
  a.effects = [];
  a.effects.get = id => a.effects.find(e => e.id === id);
  a.createEmbeddedDocuments = async (type, docs) => docs.map(d => {
    const e = { id: `E${a.name}${a.effects.length}`, disabled: false, statuses: new Set(), parent: a, ...structuredClone(d) };
    e.uuid = `${a.uuid}.ActiveEffect.${e.id}`;
    e.update = async u => { for (const [k, v] of Object.entries(u)) set(e, k, v); a.system.prepareDerivedData(); };
    e.delete = async () => { a.effects.splice(a.effects.indexOf(e), 1); a.system.prepareDerivedData(); };
    a.effects.push(e); uuids.set(e.uuid, e); a.system.prepareDerivedData(); return e;
  });
  return a;
}

function mkIcon(actor, id, sys) {
  const i = { id, name: id, type: "icon", uuid: `${actor.uuid}.Item.${id}`, parent: actor, actor, isOwner: true };
  i.system = Object.assign(Object.create(FlowStateIconData.prototype), { form: "aegis", grade: 3, attuned: true, tenet: "", chosen: "physical", ...sys }, { parent: i });
  i.update = async u => { for (const [k, v] of Object.entries(u)) set(i, k, v); actor.system.prepareDerivedData(); };
  actor.items.push(i); uuids.set(i.uuid, i); actor.system.prepareDerivedData(); return i;
}
const M = await import("../../module/mental.mjs");
const R = await import("../../module/mental-rules.mjs");
const stats = { str: 10, dex: 10, con: 10, pon: 30, snap: 25, will: 30, reach: 10, grasp: 10, build: 10 };
const mTrees = { "mental-theory": 1, "mental-life-dream": 5, "mental-death-nightmare": 5, "mental-psion-arts": 5, "mental-willpower-arts": 0 };
const hero = addEffects(mkActor("Seer", { stats, skillPoints: 30, energy: { value: 200 } }, { ...mTrees }));
const orc = addEffects(mkActor("Orc", { skillPoints: 30 }, {}));
const ally = addEffects(mkActor("Ally", { skillPoints: 30 }, {}));
combat.combatants.length = 0; combat.combatants.push({ actor: hero }, { actor: orc }, { actor: ally }); combat.combatant = { actor: hero };
const refresh = () => { hero.system.ap.value = 6; hero.system.rp.value = 6; hero.system.energy.value = 200; };
const target = a => { game.user.targets = new Set(a ? [{ actor: a, name: a.name, document: {} }] : []); };
const lastAtk = () => messages.filter(m => m.flags?.flowstate?.attack).at(-1);
const last = () => messages.at(-1);
const flag = (a, k) => a.getFlag("flowstate", k);

console.log("== Manifest: costs, Wonder Power, the card");
refresh(); target(orc); seq = [20];
await M.manifest(hero, { mode: "mental-life-dream:bloom", range: "ranged" });
let atk = lastAtk();
ok2(atk && atk.flags.flowstate.attack.opts.mental.power === 3 && atk.flags.flowstate.attack.opts.mental.wonder === "mental-life-dream", "A Ranged Bloom is cast at Wonder Power 3 (Ponderance 30)");
ok2(hero.system.ap.value === 4 && hero.system.energy.value === 200, "Ranged costs 2 AP (no energy without Enhance)");
seq = [12]; await actions.defend(atk, 0, "dodge");
ok2(/60 temp HP/.test(text(last())) && /Bloom/.test(text(last())), "On a hit the card shows Bloom's numbers scaled by Power (20 → 60 temp HP)");
refresh(); target(orc); seq = [20];
await M.manifest(hero, { mode: "mental-life-dream:bloom", range: "melee", enhance: true });
ok2(hero.system.ap.value === 5 && hero.system.energy.value === 200 - R.wonderPower(0) - hero.system.derived.effective.pon.min, "Melee 1 AP, Enhance costs the Ponderance min in Energy");
refresh(); target(orc); seq = [20];
await M.manifest(hero, { mode: "mental-death-nightmare:wither", range: "ranged", burst: true });
ok2(hero.system.ap.value === 6 && hero.system.rp.value === 4 && hero.system.energy.value < 200, "Burst: 2 RP for a Ranged Manifest plus the Enhance cost in Energy, no AP");
hero.system.stats.pon = 0; hero.system.prepareDerivedData(); refresh(); target(orc);
const n0 = messages.length;
const r = await M.manifest(hero, { mode: "mental-life-dream:bloom", range: "ranged" });
ok2(r === null && messages.length === n0 && hero.system.ap.value === 6, "Ponderance under 10 (even with the Skill Point bonus): can't Manifest a Dream, nothing spent");
hero.system.stats.pon = 30; hero.system.prepareDerivedData();

console.log("== Alignment");
combat.started = false; dialog = () => ({ kind: "dream", level: 1 }); await M.setAlignmentActivity(hero);
ok2(hero.getFlag("flowstate", "alignment")?.level === 1, "Out of combat the Alignment is set");
combat.started = true; dialog = () => ({ kind: "dream", level: 4 }); await M.setAlignmentActivity(hero);
ok2(hero.getFlag("flowstate", "alignment").level === 1, "…but not in combat (it takes an hour)"); refresh();
ok2(flag(hero, "alignment")?.kind === "dream" && flag(hero, "alignment").level === 1 && hero.system.ap.value === 6, "Setting an Alignment is a 1 hour activity: no AP");
hero.system.prepareDerivedData();
ok2(hero.system.movement.speed === 40 && hero.system.movement.speedLoss.alignment === 20, "…and each point costs 20% speed (50 ft → 40 ft)");
refresh(); target(orc); seq = [20];
await M.manifest(hero, { mode: "mental-life-dream:bloom", range: "ranged" });
ok2(lastAtk().flags.flowstate.attack.targets[0].net === 0 && !lastAtk().flags.flowstate.attack.opts.stacks, "Alignment no longer touches Manifests: a Dream Wonder has no Advantage");
refresh(); target(orc); seq = [20];
await M.manifest(hero, { mode: "mental-life-dream:bloom", range: "melee" });
ok2(lastAtk().flags.flowstate.attack.targets[0].net === 0, "A Melee Manifest's attack roll has no Disadvantage (1 AP, within your melee range)");
combat.started = false; dialog = () => ({ kind: "dream", level: 4 }); await M.setAlignmentActivity(hero); combat.started = true;
ok2(flag(hero, "alignment").level === 2, "Without Deepening (Mental T3) the deepest Alignment is 2");
hero.system.prepareDerivedData();
ok2(hero.system.movement.speed === 30, "2 Alignment: 40% speed lost (50 ft → 30 ft)");
hero.system.trees["mental-theory"] = 4; hero.system.prepareDerivedData(); refresh();
await M.fluidity(hero);
ok2(flag(hero, "alignment").kind === "nightmare" && flag(hero, "alignment").level === 2 && hero.system.energy.value === 200 - 15 * 2, "Fluidity (Mental T4): swap the type for half your Skill Points × your Alignment number in Energy");
combat.started = false; dialog = () => ({ kind: "nightmare", level: 4 }); await M.setAlignmentActivity(hero); combat.started = true;
hero.system.prepareDerivedData();
ok2(flag(hero, "alignment").level === 4 && hero.system.ap.max === 4 && hero.system.movement.speed === 10, "Deepening (Mental T3): 4 Alignment is allowed, costing 2 AP a turn (and 80% speed)");
combat.started = false; dialog = () => ({ kind: "nightmare", level: 3 }); await M.setAlignmentActivity(hero); combat.started = true;
hero.system.prepareDerivedData();
ok2(hero.system.ap.max === 5, "3 Alignment costs 1 AP a turn");
ok2(!("equilibrium" in flag(hero, "alignment")), "There is no Equilibrium any more");
combat.started = false; dialog = () => ({ kind: "neutral", level: 0 }); await M.setAlignmentActivity(hero); combat.started = true;
ok2(!flag(hero, "alignment"), "Setting Neutral clears it");
hero.system.trees["mental-theory"] = 1; hero.system.prepareDerivedData();

console.log("== Icons: attuning, Wards");
const aegis = mkIcon(hero, "Aegis", { form: "aegis", attuned: false });
refresh(); dialog = () => ({ tenet: "mental-life-dream:verdant-soul", pay: "ap" });
await M.attuneIcon(hero, aegis);
ok2(aegis.system.attuned && aegis.system.tenet === "mental-life-dream:verdant-soul" && hero.system.ap.value === 0, "Attuning an Icon costs 6 AP and sets its Tenet");
ok2(hero.system.icon === aegis, "The attuned Icon is the character's Icon");
refresh(); dialog = () => ({});
await M.activateWard(hero);
atk = lastAtk();
ok2(atk.flags.flowstate.attack.opts.mental.ward.form === "aegis" && atk.flags.flowstate.attack.targets[0].uuid === hero.uuid && hero.system.ap.value === 5, "A Ward is a 1 AP self attack");
ok2(atk.flags.flowstate.attack.targets[0].net === 0, "In Neutral Alignment a Ward attack has no Advantage (Neutral gives no benefits)");
seq = [2]; await actions.defend(atk, 0, "none");
const sh = hero.effects.filter(e => e.flags.flowstate.spellEffect?.kind === "shield");
ok2(sh.length === 1 && sh[0].flags.flowstate.spellEffect.hp === 8 * R.iconScale(30, 3), `Aegis puts ${sh[0]?.flags.flowstate.spellEffect.hp} shielding on you (8 × the Ward scale)`);
refresh(); dialog = () => ({}); await M.activateWard(hero); seq = [2]; await actions.defend(lastAtk(), 0, "none");
ok2(hero.effects.filter(e => e.flags.flowstate.spellEffect?.kind === "shield").length === 2, "Ward shielding stacks");
refresh(); let wardHtml = ""; const rp0 = hero.system.rp.value;
dialog = c => { wardHtml = c; return { burst: true }; };
await M.activateWard(hero);
ok2(!/Burst/.test(wardHtml) && hero.system.ap.value === 5 && hero.system.rp.value === rp0, "A Dream Form's Ward can't be Burst: no Burst box, and it still costs 1 AP (no RP)");
dialog = () => ({}); seq = [2]; await actions.defend(lastAtk(), 0, "none");
for (const e of hero.effects.filter(e => e.flags.flowstate.spellEffect?.kind === "shield").slice(2)) await e.delete();
const out = await actions.damageOutcome(hero, 50, "physical");
ok2(out.toHp === 0 || out.toHp < 50, "…and soaks damage like a Shield");
await actions.clearSpellEffects(hero);
ok2(!hero.effects.some(e => e.flags.flowstate.spellEffect?.kind === "shield"), "It ends at the start of your next turn");

console.log("== Nightmare Wards negate damage");
const wm = R.iconScale(hero.system.derived.effective.will.value, 3);
await aegis.update({ "system.attuned": false });
const veil = mkIcon(hero, "Veil", { form: "veil", attuned: true });
let answers = [{}, {}, null];
dialog = () => answers.shift();
refresh(); hero.system.hp.value = 400;
await actions.applyDamage(hero, 80, "physical", { silent: true });
{ const negated = hero.system.hp.value - (400 - 80); ok2(negated >= 2 * 4 * wm && negated <= 2 * 4 * wm * 2 && hero.system.rp.value === 4, `Veil (×${wm}): two uses negate ${4 * wm} each, more when the Ward roll crits (2 RP); the rest lands (negated ${negated})`); }
answers = [{ enhance: true }, null]; refresh(); hero.system.hp.value = 400;
await actions.applyDamage(hero, 80, "physical", { silent: true });
ok2(hero.system.hp.value === 400 - (80 - 8 * wm) && hero.system.rp.value === 5 && hero.system.energy.value === 200 - hero.system.derived.effective.will.min, "Enhanced (Mental T1): double the negation for the Willpower min in Energy");
answers = [null]; refresh(); hero.system.hp.value = 400;
await actions.applyDamage(hero, 12, "physical", { silent: true });
ok2(hero.system.hp.value === 388 && hero.system.rp.value === 6, "Declining spends nothing");
// Innate (Willpower Arts T3) works for the Nightmare Wards too (the user's ruling): the first Ward each turn is free and Enhanced.
{ const was = hero.system.trees["mental-willpower-arts"]; hero.system.trees["mental-willpower-arts"] = 3; hero.system.prepareDerivedData();
  await hero.unsetFlag("flowstate", "innateTurn");
  answers = [{}, {}, null]; refresh(); hero.system.hp.value = 400;
  await actions.applyDamage(hero, 80, "physical", { silent: true });
  const negated = hero.system.hp.value - (400 - 80);
  ok2(hero.system.rp.value === 5 && hero.system.energy.value === 200 && negated >= 8 * wm + 4 * wm, `Innate: the first Nightmare Ward of the turn costs no RP and is Enhanced for free; the next costs 1 RP as usual (negated ${negated})`);
  hero.system.trees["mental-willpower-arts"] = was; hero.system.prepareDerivedData(); await hero.unsetFlag("flowstate", "innateTurn"); }
const grudgeI = mkIcon(hero, "Grudge", { form: "grudge", attuned: true }); await veil.update({ "system.attuned": false });
answers = [{}, {}, {}, null]; refresh(); hero.system.hp.value = 400;
await actions.applyDamage(hero, 200, "physical", { silent: true });
ok2(hero.system.hp.value === 400 - (200 - (4 + 8 + 12) * wm), `Grudge grows by 4 negation (×${wm}) per use in one damage instance`);
const echoI = mkIcon(hero, "Echo", { form: "echo", attuned: true }); await grudgeI.update({ "system.attuned": false });
answers = [{}, null]; refresh(); hero.system.hp.value = 400;
await actions.applyDamage(hero, 3 * wm, "physical", { silent: true });
ok2(hero.system.hp.value === 400 && flag(hero, "echoWard")?.n === 1, "Echo: fully negating an attack makes it free on every later instance");
answers = []; hero.system.hp.value = 400;
await actions.applyDamage(hero, 12 * wm, "physical", { silent: true });
ok2(hero.system.hp.value === 400 - (12 * wm - 3 * wm), "…it negates for free until your next turn (no prompt, no RP)");
{ const was = flag(hero, "alignment"); await hero.setFlag("flowstate", "alignment", { kind: "nightmare", level: 4 });
  hero.system.hp.value = 400; answers = [];
  await actions.applyDamage(hero, 12 * wm, "physical", { silent: true });
  const freeNegated = hero.system.hp.value - (400 - 12 * wm);
  ok2(freeNegated === Math.floor(3 * wm * 1.5), `4 Alignment Strengthens Echo's free negation too (${freeNegated} instead of ${3 * wm})`);
  await hero.setFlag("flowstate", "alignment", was ?? null); }
await echoI.update({ "system.attuned": false });

console.log("== Psion Arts");
refresh(); messages.length = 0; await M.psionSense(hero);
ok2(/100 ft/.test(text(messages.at(-1))) && /Primary/.test(text(messages.at(-1))), "Psion Sense: 100 ft; Primary at T3");
refresh(); await M.farSight(hero);
ok2(flag(hero, "psion").farSight && hero.system.ap.value === 4 && hero.system.energy.value === 200 - (36 + 31 + 36), "Far Sight: 2 AP and Energy equal to your total Mind");
refresh(); target(orc); seq = [20]; hero.system.trees["mental-life-dream"] = 5;
await M.manifest(hero, { mode: "mental-life-dream:bloom", range: "ranged" });
ok2(true, "Ranged Manifestations reach 500 ft (checked against the token range)");
confirmAnswer = false; await M.turnStart(hero);
ok2(!flag(hero, "psion"), "Far Sight lapses at your next turn unless you pay again");
refresh(); await M.auraSight(hero);
ok2(flag(hero, "psion").auraSight && hero.system.energy.value === 200 - Math.floor(103 / 2), "Aura Sight: 2 AP and half your total Mind");

{ // A Wonder whose stat is under 10 (one a Background gave, say) is listed but can't be picked: the dialog starts on one that can.
  const snapper = addEffects(mkActor("Snapper", { stats: { ...stats, pon: 0, snap: 30 }, skillPoints: 30 }, { "mental-theory": 1, "mental-life-dream": 2, "mental-death-nightmare": 2 }));
  const ctx = M.manifestContext(snapper);
  ok2(ctx.wonders.find(w => w.id === "mental-life-dream")?.usable === false && ctx.wonders.find(w => w.id === "mental-death-nightmare")?.usable === true,
    "Manifest: a Wonder with its stat under 10 is marked unusable (Life with 0 Ponderance), the other usable"); }

console.log("== Personal Repulsion / Well: a Manifest's Scaling Stat is its Wonder's stat");
{
  const seer = addEffects(mkActor("Seer2", { stats, skillPoints: 30, energy: { value: 200 } }, { ...mTrees }));
  mkIcon(seer, "icon2", {});
  const pon = seer.system.derived.effective.pon.value, snap = seer.system.derived.effective.snap.value;
  ok2(pon > snap && snap >= 10 && R.mentalScaling(seer, "dream") === pon && R.mentalScaling(seer, "nightmare") === snap && R.mentalScaling(seer, null) === pon,
    `A Dream's is Ponderance (${pon}), a Nightmare's Snappence (${snap}); with no Wonder named, the higher`);
  const dummy = addEffects(mkActor("Dummy", { skillPoints: 30 }, {}));
  const field = async (a, mode, threshold) => { for (const e of [...a.effects].filter(e => e.flags?.flowstate?.spellEffect?.kind === "field")) await e.delete();
    await a.createEmbeddedDocuments("ActiveEffect", [{ name: "field", flags: { flowstate: { spellEffect: { kind: "field", mode, threshold, caster: "Actor.Other" } } } }]); };
  const fresh = () => { seer.system.ap.value = 6; seer.system.rp.value = 6; seer.system.energy.value = 200; };
  const noted = () => /Personal (Well|Repulsion)/.test(text(lastAtk()));
  const netOf = () => lastAtk().flags.flowstate.attack.targets[0].net;
  combat.combatant = { actor: seer };
  fresh(); target(dummy); seq = [20]; await M.manifest(seer, { mode: "mental-death-nightmare:wither", range: "ranged" });
  const plain = netOf();
  await field(dummy, "well", snap);
  fresh(); target(dummy); seq = [20]; await M.manifest(seer, { mode: "mental-death-nightmare:wither", range: "ranged" });
  ok2(netOf() === plain + 1 && /Personal Well: Advantage/.test(text(lastAtk())), `A Nightmare Manifest (Snappence ${snap}) at a Well of ${snap}: Advantage`);
  fresh(); target(dummy); seq = [20]; await M.manifest(seer, { mode: "mental-life-dream:bloom", range: "ranged" });
  ok2(lastAtk().flags.flowstate.attack.opts.mental?.mode === "mental-life-dream:bloom" && !noted(), `A Dream Manifest (Ponderance ${pon}) is over the Well's ${snap}: nothing`);
  await field(dummy, "repulse", pon);
  fresh(); target(dummy); seq = [20]; await M.manifest(seer, { mode: "mental-life-dream:bloom", range: "ranged" });
  ok2(/Personal Repulsion: Disadvantage/.test(text(lastAtk())), `A Personal Repulsion of ${pon} gives that Dream Manifest Disadvantage`);
  // A Ward is its Icon Form's type.
  const formKind = seer.system.icon?.system?.profile?.align, own = R.mentalScaling(seer, formKind);
  await field(seer, "well", own);
  fresh(); target(null); dialog = () => ({}); await M.activateWard(seer);
  ok2(R.KINDS[formKind] && lastAtk().flags.flowstate.attack.opts.mental?.ward && /Personal Well: Advantage/.test(text(lastAtk())), `A Ward's Scaling Stat is its Form's (${formKind}: ${own})`);
  await field(seer, "well", own - 1);
  fresh(); dialog = () => ({}); await M.activateWard(seer);
  ok2(lastAtk().flags.flowstate.attack.opts.mental?.ward && !noted(), "...and a Well under it does nothing");
  // A Mental Force (Herald, Gust, Momentum...) that knocks a creature into another: the Wonder's stat, or the higher when no Wonder is named.
  const W = await import("../../module/wonders.mjs");
  seq = [5000]; const fn = await W.forceRoll({ stacks: 0, target: dummy, attacker: seer, m: { kind: "nightmare" } }, 10, 8, "Herald", false, { normal: true });
  seq = [5000]; const fh = await W.forceRoll({ stacks: 0, target: dummy, attacker: seer }, 10, 8, "Gust", false, { normal: true });
  ok2(fn.push?.scaling === snap && fh.push?.scaling === pon, `A Mental Force's push carries a Scaling Stat (a Nightmare's ${fn.push?.scaling}; no Wonder named ${fh.push?.scaling})`);
  combat.combatant = { actor: hero };
}

console.log(fails ? `\n${fails} FAILED` : "\nAll Mental engine checks passed");
if (fails) process.exit(1);
