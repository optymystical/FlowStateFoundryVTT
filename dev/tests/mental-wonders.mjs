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
const W = await import("../../module/wonders.mjs");
const R = await import("../../module/mental-rules.mjs");
const stats = { str: 10, dex: 10, con: 10, pon: 30, snap: 25, will: 30, reach: 10, grasp: 10, build: 10 };
const mTrees = { "mental-theory": 2, "mental-life-dream": 5, "mental-death-nightmare": 5, "mental-order-dream": 5, "mental-chaos-nightmare": 5, "mental-beyond-dream": 5, "mental-below-nightmare": 5 };
const hero = addEffects(mkActor("Seer", { stats, skillPoints: 30, energy: { value: 200 } }, { ...mTrees }));
const orc = addEffects(mkActor("Orc", { skillPoints: 30 }, {}));
const ally = addEffects(mkActor("Ally", { skillPoints: 30 }, {}));
combat.combatants.length = 0; combat.combatants.push({ actor: hero }, { actor: orc }, { actor: ally }); combat.combatant = { actor: hero };
const refresh = () => { hero.system.ap.value = 6; hero.system.rp.value = 6; hero.system.energy.value = 200; };
const target = a => { game.user.targets = new Set(a ? [{ actor: a, name: a.name, document: {} }] : []); };
const lastAtk = () => messages.filter(m => m.flags?.flowstate?.attack).at(-1);
const last = () => messages.at(-1);
const flag = (a, k) => a.getFlag("flowstate", k);


const effs = (a, k) => a.effects.filter(e => e.flags.flowstate.spellEffect?.kind === k);
const clearAll = a => { a.effects.splice(0, a.effects.length); a.system.prepareDerivedData(); };
/** Manifest at the Orc, it fails to dodge: returns the defense card. */
let dodgeRoll = 12;   // a hit but not a crit (a crit is double the dodge result)
async function hit(mode, extra = {}, atk = 20) {
  refresh(); target(orc); seq = [atk];
  await M.manifest(hero, { mode, range: "ranged", ...extra });
  seq = [dodgeRoll]; await actions.defend(lastAtk(), 0, "dodge");
  return messages.filter(m => m.flags?.flowstate?.defense).at(-1);
}
const reset = () => { clearAll(orc); clearAll(hero); orc.system.hp.value = 432; orc.system.hp.lost = 0; orc.system.conditions = { ignite: 0, stain: 0, slow: 0, haste: 0, solid: 0, searing: 0, frozen: 0, electric: 0 }; for (const k of Object.keys(orc.flags)) delete orc.flags[k]; orc.system.lift = 0; orc.system.prepareDerivedData?.(); };

console.log("== Life (Dream): Bloom, Flourish, Renewal");
reset();
let card = await hit("mental-life-dream:bloom");
let pend = effs(orc, "pending");
ok2(pend.length === 1 && pend[0].flags.flowstate.spellEffect.then.n === 60, "Bloom: 20 temp HP × Power 3 waits for the target's next turn (pending)");
ok2(/60 temp HP/.test(text(card)), "…and the card says so");
await W.pendingTurnStart(orc);
ok2(effs(orc, "pending").length === 0 && effs(orc, "tempHP")[0]?.flags.flowstate.spellEffect.hp === 60, "At the start of their turn it becomes 60 temp HP");
let dmg = await actions.damageOutcome(orc, 200, "physical");
ok2(dmg.toHp === 140 && dmg.tempHp.length === 1 && dmg.tempHp[0].used === 60, "Temp HP soaks what would reach HP (60 of 200)");
orc.system.hp.value = 432;
await actions.applyDamage(orc, 200, "physical", { silent: true });
ok2(orc.system.hp.value === 432 - 140 && effs(orc, "tempHP").length === 0, "…and is used up");
reset();
await hit("mental-life-dream:bloom", { enhance: true }); await hit("mental-life-dream:bloom", { enhance: true });
ok2(effs(orc, "tempHP").length === 2, "Bloom can stack with itself");
reset();
await hit("mental-life-dream:bloom", { enhance: true });
ok2(effs(orc, "tempHP")[0]?.flags.flowstate.spellEffect.hp === 60 && !effs(orc, "pending").length, "Enhanced Bloom gives the temp HP immediately");
reset();
const dd0 = orc.system.derived.dodgeDie;
hero.system.trees["mental-life-dream"] = 5;
await hit("mental-life-dream:flourish");
await W.pendingTurnStart(orc);
ok2(orc.system.derived.dodgeDie === dd0 + R.wonderPower(hero.system.derived.effective.pon.value), "Flourish: dodge dice +1 size × Power from the start of their next turn");
reset();
orc.system.hp.value = 400; orc.flags.flowstate = { lossLog: [{ at: 1000, n: 32 }] }; hero.flags.flowstate = { ...(hero.flags.flowstate ?? {}), turnStartedAt: 0 };
await hit("mental-life-dream:renewal", { enhance: true });
ok2(orc.system.hp.value === 412, "Renewal (Enhanced, immediate): 4 × Power 3 = 12 health, only what was lost recently");
// Restore's window: what was already given back counts against it, and on the caster's own turn it reaches back to their previous turn.
reset();
orc.system.hp.value = 380; orc.flags.flowstate = { lossLog: [{ at: 1000, n: 32 }] };
for (let i = 0; i < 3; i++) await hit("mental-life-dream:renewal", { enhance: true });
ok2(orc.system.hp.value === 412, `…three Renewals give back 12, 12, then only the last 8 of the 32 lost (HP ${orc.system.hp.value})`);
reset();
orc.system.hp.value = 400; orc.flags.flowstate = { lossLog: [{ at: Date.now() - 1000, n: 32 }] };
hero.flags.flowstate = { ...(hero.flags.flowstate ?? {}), turnStartedAt: Date.now(), prevTurnStartedAt: Date.now() - 5000 };
await hit("mental-life-dream:renewal", { enhance: true });
ok2(orc.system.hp.value === 412, "…on your own turn the window starts at your previous turn");
combat.combatant = { actor: orc };
reset();
orc.system.hp.value = 400; orc.flags.flowstate = { lossLog: [{ at: Date.now() - 1000, n: 32 }] };
hero.flags.flowstate = { ...(hero.flags.flowstate ?? {}), turnStartedAt: Date.now(), prevTurnStartedAt: Date.now() - 5000 };
const hp0 = orc.system.hp.value;
await W.heal(orc, hero, 12);
ok2(orc.system.hp.value === hp0, "…between your turns it starts at your latest turn");
combat.combatant = { actor: hero };
hero.flags.flowstate = { ...(hero.flags.flowstate ?? {}), turnStartedAt: 0, prevTurnStartedAt: 0 };
reset(); messages.length = 0;
card = await hit("mental-life-dream:bloom");
const acts = messages.find(m => m.flags?.flowstate?.mentalAct)?.flags.flowstate.mentalAct.acts ?? [];
ok2(acts.some(a => a.id === "pollinate"), "Life T2: Pollinate is offered after a hit");

console.log("== Any Strengthened stack scales bolded effects (a crit is doubly Strengthened)");
reset(); dodgeRoll = 2;
await hit("mental-life-dream:bloom");
ok2(effs(orc, "pending")[0]?.flags.flowstate.spellEffect.then.n === 120, "A critical Bloom: 60 temp HP doubly Strengthened → 120");
reset(); await hit("mental-below-nightmare:sink");
ok2(effs(orc, "hold")[0]?.flags.flowstate.spellEffect.holdMin === 12, "…a critical Sink: the escape check 6 → 12");
dodgeRoll = 12;

console.log("== Alignment shapes the Ward, not Modes");
const setAlign = (kind, level) => { hero.flags.flowstate = { ...(hero.flags.flowstate ?? {}), alignment: kind ? { kind, level } : null }; };
reset(); setAlign("dream", 2);
await hit("mental-life-dream:bloom");
ok2(effs(orc, "pending")[0]?.flags.flowstate.spellEffect.then.n === 60, "2 Dream Alignment: a Dream Mode's bolded effect is not scaled (Bloom still 60 temp HP)");
reset(); setAlign("dream", 2);
await hit("mental-below-nightmare:sink");
{ const hold = effs(orc, "hold")[0]; ok2(hold?.flags.flowstate.spellEffect.holdMin === 6, "…nor is a Nightmare Mode weakened (Sink's escape check stays 6)"); }
setAlign(null);
reset();

console.log("== Ignite and Stain ticks don't ignore temp HP");
reset(); orc.system.conditions.ignite = 20; orc.system.conditions.stain = 5;
await W.putSpellEffect?.(orc, { kind: "tempHP", caster: hero.uuid, name: "Temp", hp: 30, max: 30 }) ?? await actions.putSpellEffect(orc, { kind: "tempHP", caster: hero.uuid, name: "Temp", hp: 30, max: 30 });
const hpTick = orc.system.hp.value;
await actions.endOfTurn(orc);
ok2(orc.system.hp.value === hpTick - 0 && effs(orc, "tempHP")[0]?.flags.flowstate.spellEffect.hp === 5, `20 heat then 5 acid come off the 30 temp HP first (HP ${orc.system.hp.value}, temp HP left ${effs(orc, "tempHP")[0]?.flags.flowstate.spellEffect.hp})`);
reset();

console.log("== Stored stacks follow delayed and copied effects; Momentum is offered on a collision");
reset(); hero.system.energy.value = 200;
await W.runAct({ id: "fester", label: "Fester", mode: "mental-death-nightmare:waste", power: 3, enhanced: false, range: "ranged", choices: {}, bstacks: 2, caster: hero.uuid, target: orc.uuid });
ok2(effs(orc, "pending")[0]?.flags.flowstate.spellEffect.then.stacks === 2, "Fester remembers the Manifest's stacks (a crit's two)");
await W.pendingTurnStart(orc);
ok2(effs(orc, "waste")[0]?.flags.flowstate.spellEffect.bstacks === 2 && W.dodgeWaste(orc)?.pen === 12, "…and the re-applied Waste is doubly Strengthened (6 → 12 die sizes)");
reset();
const beyond0 = hero.system.trees["mental-beyond-dream"];
hero.system.trees["mental-beyond-dream"] = 2; hero.system.prepareDerivedData(); messages.length = 0;
await W.momentumOffer(hero, orc);
ok2(messages.some(m => m.flags?.flowstate?.mentalAct?.acts?.some(a => a.id === "momentumNow" && a.target === orc.uuid)), "A creature moved by a Beyond Mode that collided: Momentum is offered to the caster on a card");
hero.system.trees["mental-beyond-dream"] = 0; hero.system.prepareDerivedData(); messages.length = 0;
await W.momentumOffer(hero, orc);
ok2(!messages.length, "…not without Beyond Tier 2");
hero.system.trees["mental-beyond-dream"] = beyond0; hero.system.prepareDerivedData();
reset();

console.log("== Life: Verdant Soul (Tenet) and Perennial");
const icon = mkIcon(hero, "Aegis", { form: "aegis", attuned: true, tenet: "mental-life-dream:verdant-soul" });
reset(); messages.length = 0;
const prompts = []; let take = false;
dialog = html => { prompts.push(html); return /Use it now/.test(html) ? (take ? {} : null) : /Who/.test(html) ? orc.uuid : { net: 0 }; };
await hit("mental-life-dream:bloom");
await new Promise(r => setTimeout(r, 30));
ok2(prompts.some(h => /Verdant Soul/.test(h) && /Use it now/.test(h)), "With the Verdant Soul Tenet attuned, a hit pops it up");
ok2(!effs(orc, "tempHP").length && !messages.some(m => m.flags?.flowstate?.mentalAct?.acts?.some(a => a.id === "verdantSoul")), "…declined, nothing happens and it isn't a button");
prompts.length = 0; take = true;
await hit("mental-life-dream:bloom");
await new Promise(r => setTimeout(r, 30));
ok2(prompts.some(h => /Verdant Soul/.test(h) && /Use it now/.test(h)), "Not used, so it pops up again on the next hit that round");
ok2(effs(orc, "tempHP").some(e => e.flags.flowstate.spellEffect.hp === 10 * R.wonderPower(hero.system.derived.effective.pon.value)), "Accepted: Verdant Soul gives temp HP");
for (const e of effs(orc, "tempHP")) await e.delete?.();
orc.effects.splice(0, orc.effects.length); dodgeRoll = 2; prompts.length = 0; hero.flags.flowstate.mentalOnce = undefined;
await hit("mental-life-dream:bloom");
await new Promise(r => setTimeout(r, 30));
ok2(effs(orc, "tempHP").some(e => e.flags.flowstate.spellEffect.hp === 20 * R.wonderPower(hero.system.derived.effective.pon.value)), "A critical hit doubles the Tenet's number (Verdant Soul 10 → 20 × scale)");
dodgeRoll = 12;
prompts.length = 0;
await hit("mental-life-dream:bloom");
await new Promise(r => setTimeout(r, 30));
ok2(!prompts.some(h => /Verdant Soul/.test(h)), "…and once used, it stops popping up this round");
dialog = () => ({ net: 0 });
reset(); await hit("mental-life-dream:bloom", { enhance: true });
const pe = W.perennialActs(hero);
ok2(pe.length >= 1 && pe[0].id === "perennial", "Perennial offers to reapply a Life effect that is about to expire");

console.log("== Infuse (Destruction Tenet) sees the caster's own Manifest hits");
{ const was = icon.system.tenet; icon.system.tenet = "mental-destruction-nightmare:infuse"; hero.system.trees["mental-destruction-nightmare"] = 1; hero.system.prepareDerivedData();
  reset(); prompts.length = 0; take = false; hero.flags.flowstate.mentalOnce = undefined;
  dialog = html => { prompts.push(html); return /Use it now/.test(html) ? (take ? {} : null) : { net: 0 }; };
  await hit("mental-life-dream:bloom");
  await new Promise(r => setTimeout(r, 30));
  ok2(prompts.some(h => /Infuse/.test(h) && /Use it now/.test(h)), "A successful Manifest of the caster's own pops Infuse up");
  prompts.length = 0; await hit("mental-life-dream:bloom", {}, 4);
  // An Icon set to a Tenet the holder hasn't learned (no Destruction) does nothing.
  hero.system.trees["mental-destruction-nightmare"] = 0; hero.system.prepareDerivedData(); hero.flags.flowstate.mentalOnce = undefined; prompts.length = 0;
  await hit("mental-life-dream:bloom"); await new Promise(r => setTimeout(r, 30));
  ok2(!prompts.some(h => /Infuse/.test(h)), "A Tenet whose Wonder the holder hasn't learned isn't offered");
  hero.system.trees["mental-destruction-nightmare"] = 1; hero.system.prepareDerivedData();
  // The holder of Infuse is the one being hit: it isn't offered an attack that lands on itself.
  const WB = await import("../../module/wonders-b.mjs");
  hero.flags.flowstate.mentalOnce = undefined; prompts.length = 0;
  await WB.anyHit({ attacker: orc, target: hero, result: { hit: true } });
  ok2(!prompts.some(h => /Infuse/.test(h)), "A creature holding Infuse isn't offered an enemy's hit on itself");
  icon.system.tenet = was; hero.system.trees["mental-destruction-nightmare"] = 0; hero.system.prepareDerivedData(); }

console.log("== Death (Nightmare): Wither, Waste, Execute");
reset();
seq = [12]; target(orc); refresh();
await M.manifest(hero, { mode: "mental-death-nightmare:wither", range: "ranged" });
seq = [2, 55]; await actions.defend(lastAtk(), 0, "dodge");
ok2(orc.system.hp.value === 432 - 110 && /Wither deals 110 Supernatural damage/.test(text(messages.filter(m => m.flags?.flowstate?.defense).at(-1))), "Wither deals 1d12 × Power Supernatural damage (doubled by the critical)");
reset();
await actions.putSpellEffect(orc, { kind: "tempHP", caster: hero.uuid, name: "Temp HP", hp: 50, max: 50 });
seq = [12]; target(orc); refresh();
await M.manifest(hero, { mode: "mental-death-nightmare:wither", range: "ranged" });
seq = [2, 55]; await actions.defend(lastAtk(), 0, "dodge");
ok2(orc.system.hp.value === 432 - 60 && /blocked/.test(text(messages.filter(m => m.flags?.flowstate?.defense).at(-1))), "Wither is reduced by Temp HP (110 − 50 = 60 gets through)");
reset(); orc.system.magical = true;
seq = [20]; await M.manifest(hero, { mode: "mental-death-nightmare:wither", range: "ranged" }); seq = [2, 55]; await actions.defend(lastAtk(), 0, "dodge");
ok2(orc.system.hp.value === 432, "Wither needs a living target");
orc.system.magical = false; reset();
await hit("mental-death-nightmare:waste");
ok2(effs(orc, "waste").length === 1, "Waste puts a charge on the target");
const formulas0 = []; const origRoll = globalThis.Roll;
globalThis.Roll = class extends origRoll { constructor(f) { super(f); formulas0.push(f); } };
seq = [20]; target(null); refresh();
hero.system.trees["mental-theory"] = 2;
// the Orc attacks the Seer; the Orc's own dodge is what Waste shrinks, so make the Seer attack the Orc
refresh(); target(orc); seq = [20]; await M.manifest(hero, { mode: "mental-life-dream:bloom", range: "ranged" });
seq = [8]; await actions.defend(lastAtk(), 0, "dodge");
ok2(formulas0.some(f => new RegExp(`^2d${orc.system.derived.dodgeDie - 2 * R.wonderPower(hero.system.derived.effective.snap.value)}`).test(f)) && effs(orc, "waste").length === 0, "Waste: the next dodge roll is 2 × Power die sizes smaller, and the charge is used");
globalThis.Roll = origRoll;
reset();
orc.system.hp.value = 432;
await hit("mental-death-nightmare:execute", { enhance: true });
const ex = effs(orc, "execute")[0];
ok2(ex && ex.flags.flowstate.spellEffect.painUp > 0 && orc.system.hp.pain > 0, "Execute raises the target's Pain Threshold");
orc.system.hp.value = Math.floor(orc.system.hp.pain / 2) + 20;
await actions.applyDamage(orc, 40, "physical", { silent: true });
ok2(orc.system.hp.value === 0, "Enhanced Execute: dropping below half the raised Pain Threshold kills");

console.log("== Beyond (Dream): Herald, Ascend, Redirect, Gust");
reset();
seq = [12]; target(orc); refresh();
await M.manifest(hero, { mode: "mental-beyond-dream:herald", range: "ranged" });
seq = [2, 900]; await actions.defend(lastAtk(), 0, "dodge");
card = messages.filter(m => m.flags?.flowstate?.defense).at(-1);
ok2(/Herald: 30d8 = 900/.test(text(card)) && card.flags.flowstate.knockback?.feet === Math.floor((1800 - (orc.system.lift ?? 0) - Math.floor(orc.system.hp.value / 4)) / 10), "Herald: 10d8 × Power Force less a quarter of the target's current HP (not the half-max threshold), with a Push button");
reset();
await hit("mental-beyond-dream:ascend");
orc.system.lift = 0; orc.system.prepareDerivedData();
ok2((orc.system.lift ?? 0) >= 180, "Ascend: 60 × Power Lift");
reset(); refresh(); seq = [];
const prevAtk = lastAtk();
await M.manifest(hero, { mode: "mental-beyond-dream:redirect", range: "ranged" });
ok2(effs(hero, "redirect").length === 1 && lastAtk() === prevAtk, "Redirect needs no attack roll: a charge goes on the caster");
refresh(); messages.length = 0; dialog = () => ({ c: "0", beat: "5" }); seq = [30];
await W.useRedirect(hero);
ok2(effs(hero, "redirect").length === 0 && /20/.test(text(messages.at(-1)).replace(/\s/g, "")) === true || /less damage/.test(text(messages.at(-1))), "Using Redirect spends the charge and cuts the damage");
reset(); refresh();
const bTree = hero.system.trees["mental-beyond-dream"]; hero.system.trees["mental-beyond-dream"] = 4;
const mc = M.modeChoices(hero, "mental-beyond-dream:herald");
ok2(mc.some(c => c.name === "kinetic"), "Beyond T4: Kinetic Focus is offered for Herald");
refresh(); target(orc); seq = [20];
await M.manifest(hero, { mode: "mental-beyond-dream:herald", range: "ranged", "choice:kinetic": 2 });
ok2(hero.system.energy.value === 200 - 2 * Math.floor(hero.system.derived.effective.pon.min / 2) && lastAtk().flags.flowstate.attack.targets[0].net === 2, "Kinetic Focus: ⚡ half PON min each for +1 Advantage");
hero.system.trees["mental-beyond-dream"] = bTree;

console.log("== Below (Nightmare): Sink, Burden, Entomb, Vice");
reset();
await hit("mental-below-nightmare:sink");
const hold = effs(orc, "hold")[0];
ok2(hold && hold.flags.flowstate.spellEffect.holdMin === 2 * R.wonderPower(hero.system.derived.effective.snap.value) && orc.statuses.has("grappled"), "Sink: the ground grapples them, escape needs 2 × Power or higher");
const abMod = await import("../../module/abilities.mjs");
ok2(abMod.handGrapples(hero).length === 0, "A magical grapple (Sink) doesn't take up a hand");
const G = actions.grappleHold(orc);
ok2(G.static, "…they can't move at all while sunk");
reset();
await hit("mental-below-nightmare:burden", { "choice:dis": "dodge" });
await hit("mental-below-nightmare:burden", { "choice:dis": "attack" });
ok2(effs(orc, "burden").length === 2 && actions.mentalHookTest?.() !== false, "Burden applications stack (two on dodge, two on attack)");
orc.system.hp.value = 432;
reset(); await hit("mental-below-nightmare:burden", { "choice:dis": "attack" }); await hit("mental-below-nightmare:sink");
messages.length = 0;
await hit("mental-below-nightmare:entomb");
ok2(!effs(orc, "hold").some(e => e.flags.flowstate.spellEffect.entomb), "Entomb refuses 2 Burden stacks (one application)");
reset(); await hit("mental-below-nightmare:burden", { "choice:dis": "split" }); await hit("mental-below-nightmare:burden", { "choice:dis": "dodge" });
ok2(effs(orc, "burden").reduce((n, e) => n + e.flags.flowstate.spellEffect.attackDis + e.flags.flowstate.spellEffect.dodgeDis, 0) === 4, "Each Burden is two stacks: split or both on one roll type");
await hit("mental-below-nightmare:sink");
messages.length = 0;
await hit("mental-below-nightmare:entomb");
ok2(effs(orc, "hold").some(e => e.flags.flowstate.spellEffect.entomb) && effs(orc, "burden").length === 0 && !effs(orc, "hold").some(e => e.flags.flowstate.spellEffect.sink), "Entomb: with Sink and 4 Burden stacks (two applications) it clears them and entombs the target");
orc.system.hp.value = 432; messages.length = 0; seq = [22];
await W.pendingTurnStart(orc);
ok2(orc.system.hp.value === 432 - 22 && /Entombed/.test(text(messages[0])), "…and each of their turns they take 3d10 × Power physical damage");
reset();
await hit("mental-below-nightmare:entomb");
ok2(effs(orc, "hold").length === 0, "Entomb refuses a target without Sink and Burden");
reset(); orc.system.trees = {}; messages.length = 0;
await hit("mental-below-nightmare:sink");
orc.system.ap = { value: 6, max: 6 };
seq = [1]; messages.length = 0;
await actions.breakFree(orc);
ok2(/Still held/.test(text(messages.at(-1))) || messages.some(m => m.flags?.flowstate?.mentalAct), "A failed break free from Sink stays held, and offers Vice to the caster");
const viceCard = messages.find(m => m.flags?.flowstate?.mentalAct);
const vice = viceCard?.flags.flowstate.mentalAct.acts.find(a => a.id === "vice");
ok2(!!vice, "Below T2: Vice is offered on a failed break free");
hero.system.hp.value = 432; orc.system.hp.value = 432; seq = [7]; refresh();
await W.runAct(vice);
ok2(orc.system.hp.value === 425, "Vice deals Power × 1d12 physical damage");

console.log("== Order and Chaos: charges");
reset();
card = await hit("mental-order-dream:decree", { "choice:sign": "plus" });
let ch = W.chargesOf(hero);
ok2(ch.length === 1 && ch[0].kind === "decree" && ch[0].data.persistent === true, "Decree puts a charge on the target; Permanence (Order T2) makes the first one last until used");
await hit("mental-order-dream:mandate", { "choice:sign": "minus" });
ok2(W.chargesOf(hero).length === 2 && W.chargesOf(hero)[1].data.persistent === false, "Only one Order charge per target is permanent");
messages.length = 0; dialog = () => ({ type: "attack", max: "0" });
await W.consumeCharge(hero, W.chargesOf(hero)[0].effect);
ok2(/static result/.test(text(messages.at(-1))) && /<strong>/.test(messages.at(-1).content) && W.chargesOf(hero).length === 1, "Spending Decree works out the static result (half the roll's max ± 1) and uses the charge up");
messages.length = 0; dialog = () => ({ result: "9", n: "2" });
await W.consumeCharge(hero, W.chargesOf(hero)[0].effect);
ok2(/becomes 3/.test(text(messages.at(-1))), "Mandate (minus, two charges) takes 1 × Power off the result per charge: 9 → 3 at Power 3");
reset();
await hit("mental-chaos-nightmare:fracture", { "choice:size": "up" });
messages.length = 0; dialog = () => ({ type: "dodge", max: "0" }); seq = [11];
await W.consumeCharge(hero, W.chargesOf(hero)[0].effect);
ok2(/rerolls with the die size \+5/.test(text(messages.at(-1))), "Fracture on a dodge roll: die size +3 × Power (9), halved for dodge dice and shown as +5");
reset();
hero.flags.flowstate = { preordained: { n: 3 } };
await hit("mental-order-dream:decree", { "choice:sign": "plus" });
hero.system.trees["mental-order-dream"] = 5;
messages.length = 0; dialog = () => ({ type: "attack", pre: true });
await W.consumeCharge(hero, W.chargesOf(hero)[0].effect);
ok2(/Preordained/.test(text(messages.at(-1))), "Preordained (Order T4) adds its number to a charge");
messages.length = 0; seq = [5]; await W.afterRest(hero);
ok2(hero.getFlag("flowstate", "preordained")?.n === 5, "Preordained: a rest rolls one of your dodge dice for your Preordained Number");

console.log(fails ? `\n${fails} FAILED` : "\nAll Mental Wonders checks passed");
if (fails) process.exit(1);
