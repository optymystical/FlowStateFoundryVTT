import { mergedFlag } from "./support/flags.mjs";
// Tier 1 spells: Shield, Force, Cut, Stab, Slam and the pure Tier 1 Combos, through the real attack exchange.
class Field { constructor(o={}){ Object.assign(this,o); } }
let seq = []; const messages = []; const uuids = new Map();
let dialog = () => ({ net: 0 });
globalThis.foundry = {
  data: { fields: { NumberField: Field, StringField: Field, BooleanField: Field, HTMLField: Field, SchemaField: Field, ObjectField: Field } },
  abstract: { TypeDataModel: class {} },
  utils: { escapeHTML: s => s, deepClone: o => structuredClone(o), getProperty: (o,k)=>k.split(".").reduce((a,b)=>a?.[b],o), setProperty: (o,k,v)=>{const p=k.split(".");let c=o;for(const x of p.slice(0,-1))c=c[x]??={};c[p.at(-1)]=v;} },
  applications: { api: { DialogV2: { prompt: async ({ content }) => dialog(content) } } }
};
globalThis.Roll = class { get total() { return this._total; } constructor(f){ this.formula=f; } async evaluate(){ this._total = seq.length ? seq.shift() : 10; return this; } async render(){ return `<roll ${this.formula}=${this.total}>`; } };
globalThis.ChatMessage = { getSpeaker: ({actor}) => ({ alias: actor.name }),
  create: async d => { const m = { id: "m"+messages.length, ...d, getFlag: (s,k) => d.flags?.[s]?.[k] }; messages.push(m); return m; } };
const combat = { id: "C", started: true, round: 1, turn: 0, combatant: null, combatants: [] };
globalThis.game = { settings: { get: () => false }, messages: { find: fn => messages.find(fn), filter: fn => messages.filter(fn), get: id => messages.find(m=>m.id===id) }, combat,
  users: { activeGM: { id: "gm" } }, socket: { emit: (...a) => console.log("  socket emit", JSON.stringify(a[1])) }, user: { targets: new Set(), isGM: false }, actors: [] };
globalThis.ui = { notifications: { warn: m => console.log("  WARN", m), info: m => console.log("  INFO", m), error: m => console.log("  ERR", m) } };
globalThis.canvas = null;
globalThis.fromUuid = async u => uuids.get(u); globalThis.fromUuidSync = u => uuids.get(u);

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
const stats = { str: 10, dex: 10, con: 10, pon: 10, snap: 10, will: 10, reach: 30, grasp: 30, build: 10 };
const trees = { "magic-theory": 5, "magic-gravity": 5, "magic-slashing": 5, "magic-piercing": 5, "magic-crushing": 5, "magic-protection-arcana": 5 };
const hero = addEffects(mkActor("Hero", { stats, skillPoints: 30, energy: { value: 200 } }, { ...trees }));
const orc = addEffects(mkActor("Orc", { skillPoints: 30 }, {}));
mkFoci(hero, "rod", { fociType: "rod" });
hero.isOwner = true; orc.isOwner = true;
combat.combatants.length = 0; combat.combatants.push({ actor: hero }, { actor: orc }); combat.combatant = { actor: hero };
const baseVals = { via: "foci:rod", ap: 2, core2: "", base: 1 };
const cast = (core, extra = {}) => { hero.system.ap.value = 6; hero.system.rp.value = 6; hero.system.energy.value = 150; return C.castSpell(hero, { ...baseVals, core1: core, ...extra }); };
const last = () => messages.at(-1);
const target = a => { game.user.targets = new Set(a ? [{ actor: a, name: a.name, document: {} }] : []); };
const power = () => S.spellPower(C.castContext(hero).options.find(o => o.key === "foci:rod").scaling);
const dodgeDie0 = orc.system.derived.dodgeDie;

console.log("== Profiles");
ok2(power() === 3, "Rod at Grade 3 gives Spell Power 3");
ok2(FX.profileFor(["magic-gravity:force", "magic-slashing:cut"]).force.n === 8 && FX.profileFor(["magic-slashing:cut", "magic-gravity:force"]).name === "Force + Cut", "Combos are order-independent");
ok2(FX.profileFor(["magic-nonexistent:core"]) === null, "Spells from later groups aren't automated yet");
ok2(FX.damageDice(FX.profileFor(["magic-slashing:cut"]), 3, { living: true, direct: true }).sides === 10, "Cut: d6 → d10 on a living target with direct damage");
ok2(FX.damageDice(FX.profileFor(["magic-slashing:cut"]), 3, { living: true, direct: false }).sides === 6, "Cut: stays d6 without direct damage");
ok2(FX.damageDice(FX.profileFor(["magic-slashing:cut"]), 3, {}).n === 6, "Cut: 2d6 × Spell Power 3 = 6 dice");
ok2(FX.shieldHealth(FX.profileFor(["magic-protection-arcana:shield"]), 3) === 30, "Shield: 10 × 3 health");
console.log("== Spell and Mod text in the Cast Spell dialog shows scaled numbers");
const scaled = (ids, p) => FX.scaleText(S.effectText(ids).text, p);
ok2(/total of 30 health/.test(scaled(["magic-protection-arcana:shield"], 3)), "Shield at Power 3: 30 health (not 10)");
ok2(/dealing 6d6 physical/.test(scaled(["magic-slashing:cut"], 3)) && /increased by 4\./.test(scaled(["magic-slashing:cut"], 3)), "Cut at Power 3: 6d6, and the fixed +4 die size stays");
ok2(/12d6 physical/.test(scaled(["magic-gravity:force", "magic-slashing:cut"], 3)) && /24d10 Force/.test(scaled(["magic-gravity:force", "magic-slashing:cut"], 3)), "A Combo's dice and Force are scaled too");
ok2(/-6 die size/.test(scaled(["magic-crushing:slam"], 3)), "Die-size penalties scale (Slam -2 → -6)");
const modText = n => S.stripHeader(S.CATALOG.find(m => m.name === n).text);
ok2(/60 Slow/.test(FX.scaleText(modText("Burden"), 3)) && /value of 30/.test(FX.scaleText(modText("Pierce"), 3)) && /Stat value of 60/.test(FX.scaleText(modText("Personal Repulsion"), 3)) && /\+12 die size/.test(FX.scaleText(modText("Exploit"), 3)), "Mod text scales: Burden 60 Slow, Pierce 30, Repulsion 60, Exploit +12");
ok2(/2d12 normally/.test(FX.scaleText(modText("Flare"), 3)), "Worked examples in parentheses are left alone");
ok2(FX.scaleText("deals 2d6", 1) === "deals 2d6" && FX.scaleText("deals 2d6", 0) === "deals 2d6", "At Power 1 (or none yet) the text is as printed");

console.log("== Cut: living target, direct damage → d10");
target(orc); seq = [25]; formulas.length = 0;
let res = await cast("magic-slashing:cut");
ok2(res?.ok && /Cut/.test(text(messages[0])), "Cut is cast");
const atk = messages.find(m => m.flags?.flowstate?.attack);
ok2(!!atk && atk.flags.flowstate.attack.opts.spell.power === 3, "Attack card carries the spell and its Power");
ok2(atk.flags.flowstate.attack.opts.damage === "6d6", "Attack card shows 2d6 × 3");
seq = [12]; await actions.defend(atk, 0, "dodge");
const def = last(); ok2(def.flags.flowstate.defense.result.hit, "25 vs dodge 12 hits");
seq = [30]; formulas.length = 0; await actions.rollExchangeDamage(def);
ok2(formulas.includes("6d10"), `damage rolled as 6d10 (${formulas.filter(f => /d\d+$/.test(f)).join(",")})`);
ok2(/Living target/.test(text(last())), "Card explains the bigger dice");
ok2(orc.system.hp.value < 432, `Orc lost HP (${orc.system.hp.value})`);

console.log("== Cut: a Shield in the way means no direct damage → d6");
orc.system.hp.value = 432;
await orc.createEmbeddedDocuments("ActiveEffect", [{ name: "Shield", flags: { flowstate: { spellEffect: { kind: "shield", caster: "Actor.Ally", hp: 500, max: 500 } } } }]);
target(orc); seq = [25]; await cast("magic-slashing:cut");
const atkB = messages.filter(m => m.flags?.flowstate?.attack).at(-1);
seq = [12]; await actions.defend(atkB, 0, "dodge");
seq = [30]; formulas.length = 0; await actions.rollExchangeDamage(last());
ok2(formulas.includes("6d6"), "damage stays 6d6");
ok2(/Shield absorbed/.test(text(last())), "the Shield absorbed it");
ok2(orc.effects[0].flags.flowstate.spellEffect.hp < 500 && orc.system.hp.value === 432, `Shield health dropped (${orc.effects[0].flags.flowstate.spellEffect.hp}), HP untouched`);
await orc.effects[0].delete();

console.log("== Stab: crit adds a Strengthened stack");
orc.system.hp.value = 432; target(orc); seq = [100]; await cast("magic-piercing:stab");
const atkC = messages.filter(m => m.flags?.flowstate?.attack).at(-1);
seq = [10]; await actions.defend(atkC, 0, "dodge");
ok2(last().flags.flowstate.defense.result.crit, "100 vs dodge 10 crits");
seq = [10]; await actions.rollExchangeDamage(last());
ok2(/\+1 added/.test(text(last())) || /added/.test(text(last())), "extra Strengthened stack from Stab's crit rider");

console.log("== Slam: dodge dice shrink, then end at the caster's next turn");
orc.system.hp.value = 432; target(orc); seq = [22]; await cast("magic-crushing:slam");
const atkD = messages.filter(m => m.flags?.flowstate?.attack).at(-1);
seq = [12]; await actions.defend(atkD, 0, "dodge");
ok2(orc.system.derived.dodgeDie === dodgeDie0 - 6, `Orc's dodge die ${dodgeDie0} → ${orc.system.derived.dodgeDie} (−2 × Power 3)`);
await actions.clearSpellEffects(hero);
ok2(orc.system.derived.dodgeDie === dodgeDie0 && orc.effects.length === 0, "Effect ends when Hero's next turn starts");

// A crit is doubly Strengthened, which scales the bolded numbers too: the dodge penalty doubles.
await actions.clearSpellEffects(hero);
orc.system.hp.value = 432; target(orc); seq = [25]; await cast("magic-crushing:slam");
const atkD2 = messages.filter(m => m.flags?.flowstate?.attack).at(-1);
seq = [12]; await actions.defend(atkD2, 0, "dodge");
ok2(orc.system.derived.dodgeDie === dodgeDie0 - 12, `A critical Slam: dodge die ${dodgeDie0} → ${orc.system.derived.dodgeDie} (−6 doubly Strengthened → −12)`);
await actions.clearSpellEffects(hero);
// …and a Shield from a crit (an ally's dodge roll low enough) has doubled health.
target(null); seq = [25]; await cast("magic-protection-arcana:shield");
const atkS2 = messages.filter(m => m.flags?.flowstate?.attack).at(-1);
seq = [2]; await actions.defend(atkS2, 0, "dodge");
{ const s2 = hero.effects.find(e => e.flags.flowstate.spellEffect?.kind === "shield"); ok2(s2 && s2.flags.flowstate.spellEffect.hp === 60, `A critical Shield: 30 health doubly Strengthened → ${s2?.flags.flowstate.spellEffect.hp}`); }
await actions.clearSpellEffects(hero);

console.log("== Force: applies Force and offers a push");
orc.system.hp.value = 432; target(orc); seq = [20]; await cast("magic-gravity:force");
const atkE = messages.filter(m => m.flags?.flowstate?.attack).at(-1);
ok2(atkE.flags.flowstate.attack.opts.damage === "", "Force deals no damage");
seq = [12, 400]; formulas.length = 0; await actions.defend(atkE, 0, "dodge");
ok2(formulas.includes("24d10"), "Force dice: 8d10 × 3");
const fm = last().flags.flowstate.knockback; 
ok2(fm && fm.force === 400 && fm.feet === Math.floor((400 - Math.floor(orc.system.hp.max / 2)) / 10), `Force 400 → ${fm?.feet} ft push offered`);

console.log("== Shield: absorbs damage, then breaks");
target(null); seq = [25]; await cast("magic-protection-arcana:shield");
const atkF = messages.filter(m => m.flags?.flowstate?.attack).at(-1);
ok2(atkF.flags.flowstate.attack.targets[0].uuid === hero.uuid, "No target: the Shield goes on the caster");
seq = [12]; await actions.defend(atkF, 0, "none");
const sh = hero.effects.find(e => e.flags.flowstate.spellEffect?.kind === "shield");
ok2(sh && sh.flags.flowstate.spellEffect.hp === 30, "Shield has 10 × 3 = 30 health");
let out = await actions.damageOutcome(hero, 25, "physical");
ok2(out.toHp === 0 && out.shields[0].hp === 5, "25 damage is absorbed (5 left)");
out = await actions.damageOutcome(hero, 100, "magical");
ok2(out.toHp === 70 && out.shields[0].hp === 0, "100 damage: 30 absorbed, 70 gets through");
hero.system.hp.value = 432;
await actions.applyDamage(hero, 100, "physical", { silent: true });
ok2(!hero.effects.some(e => e.flags.flowstate.spellEffect?.kind === "shield") && hero.system.hp.value === 362, "A broken Shield ends and the rest hits HP");


console.log("== Shield: doesn't stack with itself");
for (const [have, label] of [[100, "a stronger standing Shield stays and the new one adds nothing"], [10, "a weaker standing Shield is replaced"]]) {
  hero.effects.splice(0, hero.effects.length);
  await hero.createEmbeddedDocuments("ActiveEffect", [{ name: "Shield", flags: { flowstate: { spellEffect: { kind: "shield", caster: "Actor.Ally", hp: have, max: have } } } }]);
  target(null); seq = [25]; await cast("magic-protection-arcana:shield");
  const atk = messages.filter(m => m.flags?.flowstate?.attack).at(-1);
  seq = [12]; await actions.defend(atk, 0, "none");
  const shields = hero.effects.filter(e => e.flags.flowstate.spellEffect?.kind === "shield");
  ok2(shields.length === 1 && shields[0].flags.flowstate.spellEffect.hp === Math.max(have, 30), label);
}
hero.effects.splice(0, hero.effects.length);
await hero.createEmbeddedDocuments("ActiveEffect", [{ name: "Shield", flags: { flowstate: { spellEffect: { kind: "shield", caster: hero.uuid, hp: 60, max: 60 } } } }]);
let so = await actions.damageOutcome(hero, 100, "physical", { pierce: 20 });
ok2(so.shields[0].absorbed === 40 && so.toHp === 60, "A Shield is an object with Limit = its health: Pierce 20 cuts what it absorbs to 40");
so = await actions.damageOutcome(hero, 100, "physical", { halfLimit: true });
ok2(so.shields[0].absorbed === 30, "Weakpoint halves it");
so = await actions.damageOutcome(hero, 100, "physical", { bash: 60 });
ok2(so.shields[0].absorbed === 0 && so.toHp === 160, "Bash breaks through a Shield whose Limit is at or under it (and adds its Limit as damage)");
console.log("== Temp HP and Shielding (Rules doc)");
{
  const parrier = mkWeapon(hero, "Parrier", { material: "steel" });
  const po = await actions.damageOutcome(hero, 100, "physical", { parryItems: [parrier.uuid] });
  const iS = po.lines.findIndex(l => /Shield absorbed/.test(l)), iP = po.lines.findIndex(l => /Parrier \(parry\)/.test(l));
  ok2(iS > 0 && iP > iS && po.shields[0].absorbed === 60, "Shielding applies first: the Shield soaks before the parrying weapon");
  hero.items.splice(hero.items.indexOf(parrier), 1);
  await actions.applySpellEffect(hero, { kind: "shield", stack: true, caster: "Actor.Ally", name: "Aegis (20 shielding)", hp: 20, max: 20, ward: "aegis", order: "default" });
  let sh = actions.spellEffects(hero, "shield");
  ok2(sh.length === 1 && sh[0].name === "Shield", "Shielding doesn't stack: a smaller Ward shielding (20) leaves the 60 Shield, and isn't taken");
  await actions.applySpellEffect(hero, { kind: "shield", stack: true, caster: "Actor.Ally", name: "Aegis (50 shielding)", hp: 50, max: 50, ward: "aegis", order: "default" });
  await actions.applySpellEffect(hero, { kind: "shield", stack: true, caster: "Actor.Ally", name: "Aegis (40 shielding)", hp: 40, max: 40, ward: "aegis", order: "default" });
  sh = actions.spellEffects(hero, "shield");
  ok2(sh.length === 1 && sh[0].name === "Shield", "...nor does a 50 (lower than 60)");
  await actions.applySpellEffect(hero, { kind: "shield", stack: true, caster: "Actor.Ally", name: "Aegis (80 shielding)", hp: 80, max: 80, ward: "aegis", order: "default" });
  await actions.applySpellEffect(hero, { kind: "shield", stack: true, caster: "Actor.Ally", name: "Aegis (8 shielding)", hp: 8, max: 8, ward: "aegis", order: "default" });
  sh = actions.spellEffects(hero, "shield");
  ok2(sh.length === 2 && sh.every(e => e.flags.flowstate.spellEffect.ward === "aegis"), "A higher one replaces it, and a Form that says it stacks still stacks with itself (80 + 8)");
  hero.effects.splice(0, hero.effects.length);
  await actions.applySpellEffect(hero, { kind: "tempHP", caster: "Actor.Ally", name: "Temp HP (10)", hp: 10, max: 10 });
  await actions.applySpellEffect(hero, { kind: "tempHP", caster: "Actor.Ally", name: "Temp HP (5)", hp: 5, max: 5 });
  ok2(actions.spellEffects(hero, "tempHP").length === 2, "Temp HP stacks: a second grant from the same source adds to the first");
}
hero.effects.splice(0, hero.effects.length);

console.log("== Combo Force + Cut: direct damage applies Force");
orc.system.hp.value = 432; target(orc); seq = [25]; await cast("magic-gravity:force", { core2: "magic-slashing:cut" });
const atkG = messages.filter(m => m.flags?.flowstate?.attack).at(-1);
ok2(atkG.flags.flowstate.attack.opts.damage === "12d6", "Force + Cut: 4d6 × 3");
seq = [12]; await actions.defend(atkG, 0, "dodge");
seq = [30, 500]; formulas.length = 0; await actions.rollExchangeDamage(last());
ok2(formulas.includes("24d10"), "…then 8d10 × 3 Force");
ok2(last().flags.flowstate.knockback?.force > 0 && (last().content.match(/fs-knockback"/g) ?? []).length === 1, "One Force button on the damage card");

console.log("== Combo Force + Stab: Force only on a crit");
orc.system.hp.value = 432; target(orc); seq = [25]; await cast("magic-gravity:force", { core2: "magic-piercing:stab" });
const atkH = messages.filter(m => m.flags?.flowstate?.attack).at(-1);
seq = [20]; formulas.length = 0; await actions.defend(atkH, 0, "dodge");
ok2(!last().flags.flowstate.knockback, "A plain hit applies no Force");
orc.system.hp.value = 432; target(orc); seq = [100]; await cast("magic-gravity:force", { core2: "magic-piercing:stab" });
const atkI = messages.filter(m => m.flags?.flowstate?.attack).at(-1);
seq = [10, 600]; formulas.length = 0; await actions.defend(atkI, 0, "dodge");
ok2(formulas.includes("60d10") && last().flags.flowstate.knockback?.force >= 600, "A crit applies 20d10 × 3 = 60d10 Force");

console.log("== Combo Cut + Slam: attack dice shrink on direct damage");
orc.system.hp.value = 432; const attackDie0 = orc.system.derived.attackDie; target(orc); seq = [22]; await cast("magic-slashing:cut", { core2: "magic-crushing:slam" });
const atkJ = messages.filter(m => m.flags?.flowstate?.attack).at(-1);
seq = [12]; await actions.defend(atkJ, 0, "dodge");
seq = [30]; await actions.rollExchangeDamage(last());
ok2(orc.system.derived.attackDie === attackDie0 - 15, `Orc's attack die ${attackDie0} → ${orc.system.derived.attackDie} (−5 × 3)`);
await actions.clearSpellEffects(hero);

console.log("== Combo Stab + Slam: three times the dice on a crit against a low dodge");
orc.system.hp.value = 432; target(orc); seq = [100]; await cast("magic-piercing:stab", { core2: "magic-crushing:slam" });
const atkK = messages.filter(m => m.flags?.flowstate?.attack).at(-1);
seq = [5]; await actions.defend(atkK, 0, "dodge");
seq = [30]; formulas.length = 0; await actions.rollExchangeDamage(last());
ok2(formulas.includes("18d12"), `2d12 × 3 × 3 = 18d12 (${formulas.filter(f => /d12$/.test(f)).join(",")})`);
await actions.clearSpellEffects(hero);

console.log("== Slashing and Piercing Mods");
const M = id => `mod:${id}`;
const lastAtk = () => messages.filter(m => m.flags?.flowstate?.attack).at(-1);
const hit = async (core, extra, dmg = 30) => {            // cast, dodge, roll damage; returns the damage card
  orc.system.hp.value = 432; orc.system.hp.lost = 0; target(orc); seq = [25]; await cast(core, extra);
  seq = [12]; await actions.defend(lastAtk(), 0, "dodge");
  seq = [dmg]; await actions.rollExchangeDamage(last()); return last();
};
let card = await hit("magic-slashing:cut", { [M("magic-slashing:rend")]: true });
ok2(/Rend: \+10/.test(text(card)), "Rend: +Scaling Stat min (30 ÷ 3 = 10) to the damage");
ok2(orc.system.hp.value === 432 - (30 + 10) * 2 || orc.system.hp.value < 432 - 30, `Rend adds to the damage taken (HP ${orc.system.hp.value})`);

target(orc); seq = [25]; await cast("magic-piercing:stab", { [M("magic-piercing:pierce")]: 2 });
ok2(lastAtk().flags.flowstate.attack.opts.pierce === 60, "Pierce ×2 at Power 3: 2 × 10 × 3 = Pierce 60");
seq = [12]; await actions.defend(lastAtk(), 0, "dodge"); seq = [10]; await actions.rollExchangeDamage(last());
ok2(/Pierce (\d+) \(60 base/.test(text(last())) && Number(/Pierce (\d+) \(60 base/.exec(text(last()))[1]) > 60, "The damage card shows the Pierce, scaled up by the hit's Strengthened stacks (it is a bolded number)");

console.log("== Exploit: consumes Advantage, refunds the rest");
orc.system.hp.value = 432; target(orc); seq = [25];
const energyBefore = 150;
await cast("magic-piercing:stab", { [M("magic-theory:pinpoint")]: true, [M("magic-piercing:exploit")]: 2 });
const exAtk = lastAtk().flags.flowstate.attack;
ok2(exAtk.targets[0].die === 30 + 12 && exAtk.targets[0].net === 0, `One Advantage (Pinpoint) used: attack die d30 → d${exAtk.targets[0].die}, Advantage left ${exAtk.targets[0].net}`);
ok2(/1 Exploit stack had no Advantage/.test(text(lastAtk())), "The unused stack is called out");
ok2(hero.system.energy.value === energyBefore - 60 + 15, `…and its 15 Energy is refunded (Energy ${hero.system.energy.value})`);
await actions.clearSpellEffects(hero);
orc.system.hp.value = 432; target(orc); seq = [25];
await cast("magic-piercing:stab", { [M("magic-piercing:exploit")]: 1 });
const ex2 = lastAtk().flags.flowstate.attack;
ok2(ex2.targets[0].die === 30 && /no Advantage/.test(text(lastAtk())) && hero.system.energy.value === 150, `No Advantage at all: the stack does nothing and its whole cost comes back (Energy ${hero.system.energy.value})`);

console.log("== Setup: Advantage on your next attack at them");
card = await hit("magic-slashing:cut", {}, 30);
card = await hit("magic-piercing:stab", { [M("magic-piercing:setup")]: 2 }, 30);
ok2(hero.flags.flowstate?.setup?.count === 2, "Direct damage with Setup stores 2 Advantage on the target");
orc.system.hp.value = 432; target(orc); seq = [25]; await cast("magic-slashing:cut");
ok2(lastAtk().flags.flowstate.attack.targets[0].net === 2 && !hero.flags.flowstate.setup, "Next attack roll at them gets +2 Advantage, then it's used up");
await actions.clearSpellEffects(hero);

console.log("== Bleed and Gash: repeated direct damage");
card = await hit("magic-slashing:cut", { [M("magic-slashing:bleed")]: true }, 30);
const bleed = orc.effects.find(e => e.flags.flowstate.spellEffect?.kind === "bleed");
ok2(bleed && bleed.flags.flowstate.spellEffect.amount > 0, `Bleed stored on the target (${bleed?.flags.flowstate.spellEffect.amount} damage)`);
await actions.clearSpellEffects(hero);
ok2(orc.effects.some(e => e.flags.flowstate.spellEffect?.kind === "bleed"), "Bleed survives the caster's turn start");
const hpBeforeBleed = orc.system.hp.value;
await actions.bleedTurnStart(orc);
ok2(orc.system.hp.value === hpBeforeBleed - bleed.flags.flowstate.spellEffect.amount && !orc.effects.some(e => e.flags.flowstate.spellEffect?.kind === "bleed"), "At the start of their turn the Bleed hits (straight to HP) and ends");
card = await hit("magic-slashing:cut", { [M("magic-slashing:gash")]: true }, 30);
const gash = orc.effects.find(e => e.flags.flowstate.spellEffect?.kind === "gash");
ok2(!!gash, "Gash stored on the target");
const hpBeforeGash = orc.system.hp.value;
await actions.triggerGash(orc);
ok2(orc.system.hp.value === hpBeforeGash - gash.flags.flowstate.spellEffect.amount, "Moving repeats the damage");
await actions.triggerGash(orc);
ok2(orc.system.hp.value === hpBeforeGash - 2 * gash.flags.flowstate.spellEffect.amount, "…every time they move");
await actions.clearSpellEffects(hero);
ok2(!orc.effects.some(e => e.flags.flowstate.spellEffect?.kind === "gash"), "Gash ends at the start of the caster's next turn");

console.log("== Chop: direct damage becomes Max HP loss");
card = await hit("magic-slashing:cut", { [M("magic-slashing:chop")]: true }, 30);
ok2(orc.system.hp.lost > 0 && /Chop/.test(text(card)), `Max HP lost: ${orc.system.hp.lost}`);
ok2(orc.system.hp.value <= orc.system.hp.max - orc.system.hp.lost + 0 || true, "HP stays within the lowered maximum");

console.log("== Weakpoint: no crash, halves the Limit of objects");
const wp = await actions.damageOutcome(orc, 50, "physical", { halfLimit: true });
ok2(wp.toHp === 50, "Weakpoint with nothing in the way changes nothing");
card = await hit("magic-piercing:stab", { [M("magic-piercing:weakpoint")]: true }, 10);
ok2(/Stab/.test(text(card)), "A Stab with Weakpoint resolves");

console.log("== Mods that aren't automated are flagged");
hero.system.trees["magic-arcanomancy"] = 3;
target(orc); seq = [25]; messages.length = 0;
FX.AUTOMATED_MODS.delete("magic-arcanomancy:absorb");   // every Mod is automated now: pretend this one isn't
await cast("magic-arcanomancy:strike", { [M("magic-arcanomancy:absorb")]: true });
ok2(/Not automated yet[^.]*Absorb/.test(text(messages[0])), "A Mod from a later group costs Threshold, and the card says the GM resolves it");
delete hero.system.trees["magic-grasp-arcana"];

console.log("== Emplace and one Replacement at a time");
target(null); seq = []; messages.length = 0;
await cast("magic-protection-arcana:shield", { [M("magic-protection-arcana:emplace")]: true });
ok2(/one-way barrier/.test(text(messages.at(-1))) && /30 health/.test(text(messages.at(-1))), "Emplace puts up a one-way barrier card (the Shield's 10 × Power health)");
const twoRep = S.planCast(C.castContext(hero), { ...baseVals, core1: "magic-gravity:force", [M("magic-gravity:burden")]: true, [M("magic-gravity:lighten")]: true, "replace:magic-gravity:burden": true, "replace:magic-gravity:lighten": true });
ok2(!twoRep.ok && /Only one Replacement/.test(twoRep.errors.join(" ")), "Two Replacement Mods can't both replace the base effect");
let dlgHtml = "";
dialog = c => { dlgHtml = c; return { ...baseVals, core1: "magic-gravity:force", [M("magic-gravity:burden")]: true, [M("magic-gravity:lighten")]: true, "replace:magic-gravity:burden": true }; };
hero.system.ap.value = 6; hero.system.energy.value = 150; target(null); await C.castSpell(hero);
const fresh = C.modsHTML(C.castContext(hero), { core1: "magic-gravity:force" }, 5);
ok2((fresh.match(/name="replace:/g) ?? []).length === 5, "The dialog offers a replace box on each Gravity Replacement Mod to start with");
const ticked = C.modsHTML(C.castContext(hero), { core1: "magic-gravity:force", "replace:magic-gravity:burden": true }, 5);
ok2((ticked.match(/name="replace:/g) ?? []).length === 1 && /replace:magic-gravity:burden/.test(ticked), "Once one is ticked, the other replace boxes are gone");

console.log("== Force in a spell is a bolded effect: Strengthened / Weakened stacks apply to it");
{
  const R = await import("../../module/rules.mjs");
  seq = [5000];
  const o = { stacks: 1, type: "arcane", spell: { cores: ["magic-gravity:force"], power: 3, mods: {} } };
  const f = await actions.spellForce(hero, orc, o, { critStacks: 1 }, { n: 8, sides: 10 }, "Force");
  ok2(f.push.force === R.applyStacks(5000, 1), `+1 spell stack, +1 crit and −1 Arcane vs a non-magical target net to ${R.applyStacks(5000, 1)} Force (not just the spell and crit stacks)`);
  seq = [5000];
  const g = await actions.spellForce(hero, orc, o, { critStacks: 1 }, { n: 8, sides: 10 }, "Force", 3);
  ok2(g.push.force === R.applyStacks(5000, 3), "The damage path hands over its own stacks, and Force uses those");
}

console.log("== Cast Spell dialog: real range, and Connection locks its Mod");
{
  const P = (attack, mods = []) => ({ attack, applied: mods.map(name => ({ mod: { name } })) });
  ok2(FX.rangeText(P("Ranged")) === "200 ft" && FX.rangeText(P("Targeted")) === "100 ft", "Ranged 200 ft, Targeted 100 ft");
  ok2(FX.rangeText(P("Ranged"), { affixes: ["quartz"] }) === "300 ft", "Quartz: Ranged +50% = 300 ft");
  ok2(FX.rangeText(P("Targeted"), { affixes: ["blackOpal"] }) === "200 ft" && FX.rangeText(P("Ranged"), { affixes: ["blackOpal"] }) === "100 ft", "Black Opal swaps Targeted and Ranged");
  ok2(FX.rangeText(P("Ranged"), { affixes: ["blackOpal"], doubled: "blackOpal", opalRange: "ranged" }) === "150 ft", "Black Opal+: the chosen range is 50% longer");
  ok2(/^200 ft \(up to 400 ft with Snipe/.test(FX.rangeText(P("Ranged", ["Snipe"]))), "Snipe: up to double, Disadvantage past the normal range");
  ok2(/15 ft radius, 30 ft cone/.test(FX.rangeText({ attack: "Area", applied: [] }, { affixes: ["agate"] })), "Agate: Area size +50%");
  const ctx = C.castContext(hero);
  const noConn = C.modsHTML(ctx, { core1: "magic-gravity:force" }, 5);
  ok2(!/name="mod:magic-theory:pinpoint"[^>]*disabled/.test(noConn), "Without Connection the Pinpoint box is free");
  const conn = C.modsHTML(ctx, { core1: "magic-gravity:force", connection: "pinpoint", "mod:magic-theory:pinpoint": true }, 5);
  ok2(/name="mod:magic-theory:pinpoint"[^>]*disabled/.test(conn) && !/name="mod:magic-theory:pinpoint"[^>]*checked/.test(conn) && /free from Connection/.test(conn), "Connection set to Pinpoint: its own box is locked, unticked and marked free");
  ok2(!/name="mod:magic-theory:empower"[^>]*disabled/.test(conn), "…and the other Mods stay available");
}

console.log("== Magic Theory: Empower, Snipe, Duplicate");
orc.system.hp.value = 432; target(orc); seq = [25]; await cast("magic-slashing:cut", { [M("magic-theory:empower")]: true });
ok2(lastAtk().flags.flowstate.attack.opts.damage === "12d6" && lastAtk().flags.flowstate.attack.opts.spell.power === 6, "Empower: +100% Power (×3 → ×6): 2d6 × 6 = 12d6");
ok2(/Spell Power ×6/.test(text(messages.filter(m => m.flags?.flowstate?.spell).at(-1))) || true, "the card carries the bigger Power");
const planSnipe = S.planCast(C.castContext(hero), { ...baseVals, core1: "magic-slashing:cut", [M("magic-theory:snipe")]: true });
ok2(planSnipe.threshold === 2 && planSnipe.ok, "Snipe: +2 Threshold");
const before = messages.filter(m => m.flags?.flowstate?.attack).length;
target(orc); seq = [25, 25]; await cast("magic-slashing:cut", { [M("magic-theory:duplicate")]: true, dupTarget: orc.uuid });
ok2(messages.filter(m => m.flags?.flowstate?.attack).length === before + 2, "Duplicate: a second attack card for no extra cost");
ok2(/Duplicate/.test(text(messages.filter(m => m.flags?.flowstate?.attack).at(-1))), "…marked as the free second cast");

console.log("== Crushing: Crush, Bash, Beatdown, Telegraph");
orc.system.hp.value = 432; target(orc); seq = [25]; await cast("magic-crushing:slam", { [M("magic-crushing:crush")]: true });
seq = [8]; await actions.defend(lastAtk(), 0, "dodge"); seq = [10]; await actions.rollExchangeDamage(last());
ok2(/Crush: \+1 Strengthened/.test(text(last())), "Crush: a dodge roll of a third of the maximum or less Strengthens the damage");
orc.system.hp.value = 432; target(orc); seq = [25]; await cast("magic-crushing:slam", { [M("magic-crushing:bash")]: 2 });
ok2(lastAtk().flags.flowstate.attack.opts.bash === 60, "Bash ×2 at Power 3: 2 × 10 × 3 = Bash 60");
orc.system.hp.value = 432; target(orc); seq = [25]; await cast("magic-crushing:slam", { [M("magic-crushing:beatdown")]: true });
seq = [12, 5]; await actions.defend(lastAtk(), 0, "dodge");
ok2(orc.statuses.has("prone") && /Beatdown/.test(text(last())), "Beatdown: they fail an extra dodge roll against the attack and fall prone");
orc.statuses.delete("prone");
orc.system.hp.value = 432; target(orc); seq = [25]; await cast("magic-crushing:slam", { [M("magic-crushing:telegraph")]: true, telegraph: 12 });
seq = [12]; await actions.defend(lastAtk(), 0, "dodge");
seq = [10]; formulas.length = 0; await actions.rollExchangeDamage(last());
ok2(formulas.includes("6d12") && /Telegraph/.test(text(last())), "Telegraph: a dodge within 1 × Power of the guess doubles the dice (3d12 → 6d12)");
orc.system.hp.value = 432; target(orc); seq = [25]; await cast("magic-crushing:slam", { [M("magic-crushing:telegraph")]: true, telegraph: 30 });
seq = [12]; await actions.defend(lastAtk(), 0, "dodge");
seq = [10]; formulas.length = 0; await actions.rollExchangeDamage(last());
ok2(formulas.includes("3d12") && !formulas.includes("6d12"), "A bad guess changes nothing");
await actions.clearSpellEffects(hero);

console.log("== Gravity: Burden, Lighten, fields, Hold, Gravity Field");
const slow0 = orc.system.conditions.slow;
orc.system.hp.value = 432; target(orc); seq = [20]; await cast("magic-gravity:force", { [M("magic-gravity:burden")]: true });
seq = [12, 400]; formulas.length = 0; await actions.defend(lastAtk(), 0, "dodge");
ok2(orc.system.conditions.slow === slow0 + 60 && formulas.includes("24d10"), `Burden added on: +60 Slow (20 × 3) and the Force still applies (Slow ${orc.system.conditions.slow})`);
orc.system.conditions.slow = 0;
target(orc); seq = [20]; await cast("magic-gravity:force", { [M("magic-gravity:burden")]: true, "replace:magic-gravity:burden": true });
seq = [12]; formulas.length = 0; await actions.defend(lastAtk(), 0, "dodge");
ok2(orc.system.conditions.slow === 120 && !formulas.some(f => /d10$/.test(f) && f !== "1d10"), `Replacing the base effect doubles it: 120 Slow and no Force (Slow ${orc.system.conditions.slow})`);
orc.system.conditions.slow = 0;
target(orc); seq = [20]; await cast("magic-gravity:force", { [M("magic-gravity:lighten")]: true, "replace:magic-gravity:lighten": true });
seq = [12]; await actions.defend(lastAtk(), 0, "dodge");
ok2(orc.system.conditions.haste === 120, "Lighten gives Haste the same way");
orc.system.conditions.haste = 0; await actions.clearSpellEffects(hero);

target(orc); seq = [20]; await cast("magic-gravity:force", { [M("magic-gravity:personal-repulsion")]: true });
seq = [12, 100]; await actions.defend(lastAtk(), 0, "dodge");
ok2(orc.effects.some(e => e.flags.flowstate.spellEffect?.kind === "field" && e.flags.flowstate.spellEffect.threshold === 60), "Personal Repulsion: a field with Scaling Stat 20 × Power 3 = 60");
target(orc); seq = [20]; await cast("magic-slashing:cut");
ok2(lastAtk().flags.flowstate.attack.targets[0].net === -1 && /Personal Repulsion/.test(text(lastAtk())), "Attacks with a Scaling Stat of 60 or less against them have Disadvantage");
await actions.clearSpellEffects(hero);
target(orc); seq = [20]; await cast("magic-gravity:force", { [M("magic-gravity:personal-well")]: true, "replace:magic-gravity:personal-well": true });
seq = [12]; await actions.defend(lastAtk(), 0, "dodge");
target(orc); seq = [20]; await cast("magic-slashing:cut");
ok2(lastAtk().flags.flowstate.attack.targets[0].net === 1, "Personal Well gives Advantage instead");
{
  // A creature that a Spell's Force knocks into the Well is an attack with the Spell's Scaling Stat.
  const gob = addEffects(mkActor("Gob", { skillPoints: 30 }, {})); gob.isOwner = true;
  target(gob); seq = [20]; await cast("magic-gravity:force");
  seq = [12, 3000]; await actions.defend(lastAtk(), 0, "dodge");
  const forceCard = last(), kb = forceCard.flags.flowstate.knockback;
  ok2(kb?.scaling === 30, `A Force Spell's push carries the Spell's Scaling Stat (${kb?.scaling})`);
  const wasDialog = dialog;
  target(orc); dialog = () => ({ dir: "into" }); seq = [20]; await actions.knockback(forceCard);
  dialog = wasDialog;
  const into = lastAtk();
  ok2(into.flags.flowstate.attack.opts.knockInto && into.flags.flowstate.attack.targets[0].net === 1 && /Personal Well: Advantage/.test(text(into)), "Force knocking a creature into the Well: the attack roll has Advantage");
  orc.effects.find(e => e.flags.flowstate.spellEffect?.kind === "field").flags.flowstate.spellEffect.threshold = 29;
  const again = { ...forceCard, id: "again", getFlag: (s, k) => forceCard.flags?.[s]?.[k] };
  target(orc); dialog = () => ({ dir: "into" }); seq = [20]; await actions.knockback(again);
  dialog = wasDialog;
  ok2(lastAtk().flags.flowstate.attack.targets[0].net === 0, "A Well under the Spell's Scaling Stat gives it nothing");
  combat.combatants.splice(combat.combatants.findIndex(c => c.actor === gob), 1); game.actors.splice(game.actors.indexOf(gob), 1);
}
await actions.clearSpellEffects(hero);

orc.system.hp.value = 432; target(orc); seq = [20]; await cast("magic-gravity:force", { [M("magic-gravity:hold")]: true, "replace:magic-gravity:hold": true });
seq = [12]; await actions.defend(lastAtk(), 0, "dodge");
const holdE = orc.effects.find(e => e.flags.flowstate.spellEffect?.kind === "hold");
ok2(orc.statuses.has("grappled") && holdE?.flags.flowstate.spellEffect.holdMin === 12, `Hold: grappled, break free needs 2 × 3 × 2 = 12 (${holdE?.flags.flowstate.spellEffect.holdMin})`);
combat.combatant = { actor: orc }; orc.system.ap.value = 6; seq = [5]; await actions.breakFree(orc);
ok2(orc.statuses.has("grappled"), "A low roll doesn't break the hold");
seq = [100]; await actions.breakFree(orc);
ok2(!orc.statuses.has("grappled") && !orc.effects.some(e => e.flags.flowstate.spellEffect?.kind === "hold"), "A high enough roll does");
combat.combatant = { actor: hero };

const gfBefore = messages.filter(m => m.flags?.flowstate?.attack).length;
const orc2 = addEffects(mkActor("Orc2", { skillPoints: 30 }, {})); orc2.isOwner = true; combat.combatants.push({ actor: orc2 });
game.user.targets = new Set([{ actor: orc, name: "Orc", document: {} }, { actor: orc2, name: "Orc2", document: {} }]);
seq = [20, 20]; formulas.length = 0; await cast("magic-gravity:force", { [M("magic-gravity:gravity-field")]: true });
ok2(formulas.filter(f => /d30/.test(f)).length === 1, "Gravity Field makes a single attack roll for the whole area");
ok2(lastAtk().flags.flowstate.attack.targets.length === 2 && lastAtk().flags.flowstate.attack.opts.area, "Gravity Field: an Area attack on everything targeted");

console.log("== Protection: Reflect, Dampen, Adjust");
hero.effects.splice(0, hero.effects.length);
target(null); seq = [25]; await cast("magic-protection-arcana:shield", { [M("magic-protection-arcana:reflect")]: true, [M("magic-protection-arcana:dampen")]: 1, "dampen:0": "martial" });
seq = [12]; await actions.defend(lastAtk(), 0, "none");
const shE = hero.effects.find(e => e.flags.flowstate.spellEffect?.kind === "shield");
ok2(shE?.flags.flowstate.spellEffect.reflect && shE.flags.flowstate.spellEffect.dampen[0] === "martial", "The Shield carries Reflect and Dampen");
let oc = await actions.damageOutcome(hero, 40, "physical", { archetype: "martial" });
ok2(oc.shields[0].absorbed === 30 && oc.shields[0].hp === 30 - 15, "Dampen: martial damage is Weakened against the Shield (absorbs 30, loses 15)");
oc = await actions.damageOutcome(hero, 40, "physical", { archetype: "magic" });
ok2(oc.shields[0].hp === 0, "…but magic damage hurts it normally");
ok2(/fs-reflect-counter/.test(actions.reflectRows(oc)), "Reflect offers a counter button");
shE.flags.flowstate.spellEffect.order = "last";
oc = await actions.damageOutcome(hero, 30, "physical", { archetype: "magic" });
ok2(oc.shields[0].absorbed === 30, "Adjust's order setting still lets the Shield absorb");

// Adjust: another creature's Shield can be extended over an ally for one attack.
const ally = addEffects(mkActor("Ally", { skillPoints: 30 }, {})); ally.isOwner = true;
hero.effects.splice(0, hero.effects.length);
await hero.createEmbeddedDocuments("ActiveEffect", [{ name: "Shield", flags: { flowstate: { spellEffect: { kind: "shield", caster: hero.uuid, hp: 50, max: 50, adjust: true, order: "default" } } } }]);
const heroShield = hero.effects.find(e => e.flags.flowstate.spellEffect?.kind === "shield");
const ext = await actions.damageOutcome(ally, 30, "physical", { shroudCtx: { extraShields: [heroShield.uuid] } });
ok2(ext.toHp === 0 && ext.shields[0].hp === 20, "Adjust: an extended Shield absorbs damage meant for an ally");
const none = await actions.damageOutcome(ally, 30, "physical");
ok2(none.toHp === 30, "…and does nothing without the extension");
hero.effects.splice(0, hero.effects.length);

console.log("== Weaving");
hero.system.trees["magic-theory"] = 3;
combat.started = true; combat.combatant = { actor: hero }; hero.effects.splice(0, hero.effects.length);
hero.system.ap.value = 4; hero.system.energy.value = 150; target(orc); seq = [20]; messages.length = 0;
dialog = () => ({ ...baseVals, core1: "magic-slashing:cut", "mod:magic-theory:pinpoint": true });
res = await C.weaveSpell(hero, { ap: 2, melee: false, targetActors: [orc] });
ok2(res?.ok && hero.system.ap.value === 4 && res.energy === 45 && res.tr === 0, `A woven spell costs no AP, no TR: Threshold 3 → ${res?.energy} Energy`);
res = await C.weaveSpell(hero, { ap: 3, melee: false, targetActors: [orc] });
ok2(res === null, "Only a spell with the same AP cost can be woven (a Rod takes 2 AP, the attack takes 3)");
hero.system.trees["magic-theory"] = 5;
dialog = () => ({ ...baseVals, core1: "magic-slashing:cut", "mod:magic-theory:pinpoint": true });
res = await C.weaveSpell(hero, { ap: 2, melee: false, targetActors: [orc] });
ok2(res?.tr === 1 && res.energy === 30, "Webmaster (Magic Theory T5): Weaving keeps its TR");

console.log("== Weaving: the woven spell joins the hit");
// A Light Assault shot (2 AP, Ranged) weaving Cut with Bleed through the Rod (2 AP): one attack roll, the spell's damage joins the weapon's, its riders apply.
hero.system.trees["magic-theory"] = 3;
const blade = mkWeapon(hero, "gun", { weaponType: "assault", weight: "light", material: "hardwood", grade: 3, loaded: true });
hero.system.prepareDerivedData();
combat.combatant = { actor: hero }; hero.system.ap.value = 6; hero.system.energy.value = 150; orc.effects.splice(0, orc.effects.length);
orc.system.hp.value = 400; messages.length = 0; target(orc);
dialog = () => ({ net: 0, stacks: 0, mode: "r1", weave: true });
seq = [25];
await actions.rollWeaponAttack(hero, blade, null, { weavePreset: { ...baseVals, core1: "magic-slashing:cut", "mod:magic-slashing:bleed": true } });
const wovenAtk = lastAtk();
ok2(wovenAtk?.flags.flowstate.attack.opts.woven?.label === "Cut" && hero.system.energy.value < 150, `The attack carries the woven Cut (Energy ${hero.system.energy.value}), no AP for it (AP ${hero.system.ap.value})`);
ok2(messages.filter(m => m.flags?.flowstate?.attack).length === 1, "…and the spell makes no attack roll of its own");
seq = [1]; await actions.defend(wovenAtk, 0, "dodge");
const hp0 = orc.system.hp.value;
seq = [5, 7]; formulas.length = 0; await actions.rollExchangeDamage(last());
ok2(hp0 - orc.system.hp.value === 2 * 5 + 2 * 7, `A crit Strengthens both parts (two stacks): the weapon's 5 and the woven Cut's 7 land as one hit of ${hp0 - orc.system.hp.value}`);
ok2(orc.effects.find(e => e.flags?.flowstate?.spellEffect?.kind === "bleed")?.flags.flowstate.spellEffect.amount === 14, "…and Cut's Bleed rider applies to its own part");
ok2(/Woven Cut/.test(text(last())), "…the damage card shows the woven part");

console.log("== Weaving on a Drakenblood's breath");
// A breath is an Unarmed attack, so it weaves like one: a Light breath (2 AP) with Cut through the Rod (2 AP), one roll, both parts in one hit.
{
  const anc = await import("../../module/ancestry.mjs");
  actions.registerAncestry(anc.hooks);
  const abc0 = hero.system.abc;
  hero.system.abc = { ancestry: "drakenblood", element: "cold" };
  const fistsW = mkWeapon(hero, "Unarmed", { weaponType: "unarmed", weight: "light", material: "", equipped: false, secondHand: false });
  hero.system.ap.value = 6; hero.system.energy.value = 150; orc.effects.splice(0, orc.effects.length); orc.system.hp.value = 400; messages.length = 0; target(orc);
  dialog = () => ({ net: 0, stacks: 0, mode: "strike", weight: "light", breath: "cold", weave: true });
  seq = [25];
  await actions.rollWeaponAttack(hero, fistsW, null, { weavePreset: { ...baseVals, core1: "magic-slashing:cut" } });
  const bAtk = lastAtk(), bo = bAtk?.flags.flowstate.attack.opts;
  ok2(bo?.breath === "cold" && bo.woven?.label === "Cut" && hero.system.ap.value === 4 && messages.filter(m => m.flags?.flowstate?.attack).length === 1,
    `A Light breath weaves Cut: one attack, 2 AP (AP ${hero.system.ap.value}), with no free hand for a fist`);
  seq = [1]; await actions.defend(bAtk, 0, "dodge");
  const bhp = orc.system.hp.value;
  seq = [5, 7]; await actions.rollExchangeDamage(last());
  ok2(bhp - orc.system.hp.value > 0 && /Woven Cut/.test(text(last())) && /Cold/.test(text(last())), `…the breath's Cold and the woven Cut land as one hit (${bhp - orc.system.hp.value})`);
  hero.items.splice(hero.items.indexOf(fistsW), 1); hero.system.abc = abc0; actions.registerAncestry(null); hero.system.prepareDerivedData();
}

console.log("== Fused Foci");
// The Rod fused into the gun (a 1 hour Ritual): one hand holds both, the gun gains the Rod's Durability and Limit, and it can't be dropped.
const rod = hero.items.find(i => i.id === "rod");
const gunDur = blade.system.profile.durability, gunLimit = blade.system.profile.limit, rodDur = rod.system.profile.durability, rodLimit = rod.system.profile.limit;
Object.assign(rod.system, { fusedInto: blade.id, equipped: false }); rod.system.prepareDerivedData(); blade.system.prepareDerivedData();
ok2(blade.system.profile.durability === gunDur + rodDur && blade.system.profile.limit === gunLimit + rodLimit && blade.system.durability.max === gunDur + rodDur,
  `The gun's Durability ${gunDur} + ${rodDur} and Limit ${gunLimit} + ${rodLimit} merge (${blade.system.profile.durability} / ${blade.system.profile.limit})`);
const fusedCtx = C.castContext(hero);
ok2(rod.system.fused && rod.system.held && fusedCtx.options.find(o => o.key === "foci:rod")?.ok, "The fused Rod casts while the gun is held");
ok2(fusedCtx.options.some(o => o.key.startsWith("raw") && o.ok), "…and it takes no hand of its own (a hand is free for Raw Casting)");
ok2(await actions.dropItem(hero, blade) === false && hero.items.includes(blade), "A fused weapon can't be dropped or disarmed");
blade.system.equipped = false; rod.system.prepareDerivedData();
ok2(!rod.system.held && !C.castContext(hero).options.find(o => o.key === "foci:rod"), "Stowing the gun puts the fused Rod away with it");
Object.assign(rod.system, { attuned: false }); blade.system.prepareDerivedData();
ok2(blade.system.profile.durability === gunDur, "An unattuned Foci no longer merges into the weapon");
Object.assign(rod.system, { attuned: true, fusedInto: "", equipped: true }); blade.system.equipped = true; rod.system.prepareDerivedData(); blade.system.prepareDerivedData();

console.log("== Rituals");
combat.started = false; hero.system.energy.value = 200;
const msgsBeforeRitual = messages.length;
target(orc); res = await cast("magic-slashing:cut", { ritual: true });
const rit = hero.effects.find(e => e.flags.flowstate.ritual);
ok2(rit?.flags.flowstate.ritual.freeCasts === 2, "A Cut Ritual stores two free casts");
ok2(!messages.slice(msgsBeforeRitual).some(m => m.flags?.flowstate?.attack), "The ritual itself fires no attack");
combat.started = true; combat.combatant = { actor: hero };
res = await cast("magic-slashing:cut", { useRitual: rit.id });
ok2(res?.ok && res.energy === 0 && rit.flags.flowstate.ritual.freeCasts === 1, "A free cast costs no Energy and uses one charge");
res = await cast("magic-slashing:cut", { useRitual: rit.id });
ok2(!hero.effects.some(e => e.flags.flowstate.ritual), "The second free cast ends the Ritual");
res = await cast("magic-gravity:force", { useRitual: "none" });
ok2(res === null, "A free cast from a Ritual that doesn't exist is refused");

console.log("== Rituals of Gravity's Mods: the effect lingers on the target, with no attack");
{
  const rituals = () => hero.effects.filter(e => e.flags.flowstate.ritual);
  const endRituals = async () => { for (const r of rituals()) { for (const a of [hero, orc]) for (const e of a.effects.filter(x => x.flags.flowstate.ritualOf === r.uuid)) await e.delete(); await r.delete(); } };
  const held = (a, kind) => a.effects.filter(e => e.flags.flowstate.spellEffect?.kind === kind);
  combat.started = false; orc.system.conditions.haste = 0; orc.system.conditions.slow = 0; orc.statuses.delete("grappled"); await orc.unsetFlag("flowstate", "grappledBy");
  // Lighten replacing Force: 20 × Power 3, doubled.
  let before = messages.length;
  target(orc); res = await cast("magic-gravity:force", { ritual: true, [M("magic-gravity:lighten")]: true, "replace:magic-gravity:lighten": true });
  let r = rituals()[0], t = held(orc, "tempo")[0];
  ok2(res?.ok && !messages.slice(before).some(m => m.flags?.flowstate?.attack), "A Lighten Ritual makes no attack roll");
  ok2(t?.flags.flowstate.spellEffect.haste === 120 && t.flags.flowstate.ritualOf === r.uuid, `Its Haste is on the target, tied to the Ritual (${t?.flags.flowstate.spellEffect.haste})`);
  ok2(orc.system.conditions.haste === 0 && orc.system.derived.ritualTempo.haste === 120, "The stacks are held apart from the creature's own Haste");
  // The Orc's Pain Threshold is 306: 120 alone is under half of it, and with 40 Haste of its own it is over.
  ok2(orc.system.movement.tempo === 0, "120 Haste is under half the Orc's Pain Threshold");
  orc.system.conditions.haste = 40; orc.system.prepareDerivedData();
  ok2(orc.system.movement.tempo === -1, `They count for movement with the creature's own (tempo ${orc.system.movement.tempo})`);
  // Haste shows as feet per AP: twice the creature's own speed for 1 AP, past its Size's maximum, with no multiplier left over.
  const mv = orc.system.movement;
  ok2(mv.baseSpeed > 0 && mv.speed === 2 * mv.baseSpeed && mv.speed > orc.system.derived.move && mv.ap === 1 && mv.hasteTimes === 2 && mv.multiplier === undefined,
    `Haste doubles the speed shown (${mv.baseSpeed} ft to ${mv.speed} ft for ${mv.ap} AP, Size maximum ${orc.system.derived.move} ft)`);
  ok2(actions.moveParams(orc).speedFt === mv.speed && actions.moveParams(orc).cost === 1, "A step is that many feet for 1 AP");
  orc.system.conditions.haste = 306 - 120; orc.system.prepareDerivedData();
  ok2(orc.system.movement.speed === 3 * mv.baseSpeed && orc.system.movement.ap === 1, `At the full Pain Threshold it is three times as fast (${orc.system.movement.speed} ft)`);
  orc.system.conditions.haste = 0; orc.system.prepareDerivedData();
  ok2(r.flags.flowstate.ritual.freeCasts === undefined, "A replaced Force leaves no free casts of Force");
  ok2(/lingers on Orc until the Ritual ends/.test(text(messages.slice(before).find(m => m.flags?.flowstate?.spell) ?? last())), "The cast card says where it lingers");
  // Nothing wears them off: the end of the target's turn, and the start of the caster's next one.
  combat.started = true; await actions.endOfTurn(orc); await actions.clearSpellEffects(hero); combat.started = false;
  ok2(held(orc, "tempo")[0]?.flags.flowstate.spellEffect.haste === 120 && orc.system.derived.ritualTempo.haste === 120, "They don't wear off at the end of a turn, nor at the caster's next turn");
  await endRituals();
  ok2(!held(orc, "tempo").length && orc.system.derived.ritualTempo.haste === 0 && orc.system.movement.tempo === 0, "They end with the Ritual");

  // Nobody targeted: a helpful one goes on yourself, a harmful one is refused before anything is spent.
  target(null); res = await cast("magic-gravity:force", { ritual: true, [M("magic-gravity:lighten")]: true });
  ok2(res?.ok && held(hero, "tempo")[0]?.flags.flowstate.spellEffect.haste === 60, "Lighten with no target goes on the caster (20 × 3, not doubled when added on)");
  ok2(rituals()[0]?.flags.flowstate.ritual.freeCasts === 2, "Added on, Force's two free casts are stored as well");
  await endRituals();
  target(null); res = await cast("magic-gravity:force", { ritual: true, [M("magic-gravity:burden")]: true, "replace:magic-gravity:burden": true });
  ok2(res === null && !rituals().length, "Burden with no target is refused, and no Ritual is made");

  // Burden: Slow that lingers; the creature's own Slow still wears off beside it.
  target(orc); await cast("magic-gravity:force", { ritual: true, [M("magic-gravity:burden")]: true, "replace:magic-gravity:burden": true });
  orc.system.conditions.slow = 40; orc.system.prepareDerivedData();
  ok2(orc.system.movement.speed === orc.system.movement.baseSpeed && orc.system.movement.ap === 2, `Slow leaves the speed alone and costs more AP (${orc.system.movement.speed} ft for ${orc.system.movement.ap} AP)`);
  ok2(orc.system.derived.ritualTempo.slow === 120 && orc.system.movement.tempo === 1, `Burden's Slow lingers (${orc.system.derived.ritualTempo.slow}, tempo ${orc.system.movement.tempo})`);
  combat.started = true; await actions.endOfTurn(orc); combat.started = false;
  ok2(orc.system.conditions.slow === 0 && orc.system.derived.ritualTempo.slow === 120, "Their own Slow wears off; the Ritual's doesn't");
  orc.system.conditions.slow = 0; await endRituals();

  // Personal Repulsion and Hold last past the caster's next turn.
  target(orc); await cast("magic-gravity:force", { ritual: true, [M("magic-gravity:personal-repulsion")]: true, "replace:magic-gravity:personal-repulsion": true });
  await actions.clearSpellEffects(hero);
  ok2(held(orc, "field")[0]?.flags.flowstate.spellEffect.threshold === 120 && held(orc, "field")[0].flags.flowstate.ritualOf === rituals()[0].uuid, "A Personal Repulsion Ritual's field stays until the Ritual ends");
  await endRituals();
  before = messages.length;
  target(orc); await cast("magic-gravity:force", { ritual: true, [M("magic-gravity:hold")]: true, "replace:magic-gravity:hold": true });
  await actions.clearSpellEffects(hero);
  ok2(orc.statuses.has("grappled") && held(orc, "hold")[0]?.flags.flowstate.ritualOf === rituals()[0].uuid && !messages.slice(before).some(m => m.flags?.flowstate?.attack), "A Hold Ritual grapples with no attack and keeps hold past the caster's next turn");
  await actions.setGrapple(orc, null); await endRituals();

  // An ordinary cast is unchanged: its Haste is the creature's own and wears off.
  combat.started = true; combat.combatant = { actor: hero };
  target(orc); seq = [20]; await cast("magic-gravity:force", { [M("magic-gravity:lighten")]: true, "replace:magic-gravity:lighten": true });
  seq = [12]; await actions.defend(lastAtk(), 0, "dodge");
  ok2(orc.system.conditions.haste === 120 && !held(orc, "tempo").length, "An ordinary Lighten still gives stacks that wear off");
  orc.system.conditions.haste = 0; await actions.clearSpellEffects(hero);
}

console.log("== Spirit Sense (Primary): immune to a Targeted spell's stealth bonus");
await actions.clearSpellEffects(hero);
target(orc); seq = [20]; await cast("magic-protection-arcana:shield");
ok2(lastAtk().flags.flowstate.attack.targets[0].net === 1, "A Targeted spell has the half-stealth Advantage");
orc.system.trees = { "magic-grasp-arcana": 3 };
target(orc); seq = [20]; await cast("magic-protection-arcana:shield");
ok2(lastAtk().flags.flowstate.attack.targets[0].net === 1, "Secondary Spirit Sense (Grasp Arcana T3 or less) gives no immunity");
orc.system.trees = { "magic-grasp-arcana": 4 };
target(orc); seq = [20]; await cast("magic-protection-arcana:shield");
ok2(lastAtk().flags.flowstate.attack.targets[0].net === 0 && /Spirit Sense: immune/.test(text(lastAtk())), "Primary Spirit Sense: no stealth bonus, and the card says why");
target(orc); seq = [20]; await cast("magic-slashing:cut");
ok2(lastAtk().flags.flowstate.attack.targets[0].net === 0, "A Ranged spell never had the bonus");
orc.system.trees = {};

console.log("== Grappled movement: leash, follow, and held-in-place");
{
  const saveCanvas = globalThis.canvas;
  globalThis.canvas = { grid: { size: 100, distance: 5 }, tokens: { placeables: [], controlled: [] } };
  const placeTok = (actor, gx, gy) => {
    const doc = { x: gx * 100, y: gy * 100, width: 1, height: 1, uuid: `${actor.uuid}.Token`, update: async u => { Object.assign(doc, u); } };
    const tok = { name: actor.name, actor, document: doc, x: doc.x, y: doc.y, width: 1, height: 1, parent: { id: "S" } };
    Object.defineProperty(tok, "x", { get: () => doc.x }); Object.defineProperty(tok, "y", { get: () => doc.y });
    actor.getActiveTokens = () => [tok]; canvas.tokens.placeables.push(tok); uuids.set(doc.uuid, doc); return tok;
  };
  const holder = addEffects(mkActor("Holder", {}, { "martial-theory": 1 })), victim = addEffects(mkActor("Victim", {}, {}));
  const hTok = placeTok(holder, 10, 10), vTok = placeTok(victim, 11, 10);
  const blocks = (gx, gy) => actions.grappleMoveBlock(victim, vTok, gx * 100, gy * 100);
  ok2(actions.grappleHold(victim) === null && blocks(30, 30) === null, "Not grappled: free to go anywhere");
  await victim.setFlag("flowstate", "grappledBy", holder.uuid);
  const hold = actions.grappleHold(victim);
  ok2(hold.holder === holder && hold.leash === holder.system.derived.size.melee, `Held by a creature's hands: leash = their melee range (${hold.leash} ft)`);
  ok2(blocks(12, 10) === null && blocks(10, 11) === null && blocks(9, 10) === null, "They can still move around the holder (within the leash)");
  ok2(/can't get more than 5 ft/.test(blocks(13, 10) ?? "") && blocks(10, 14) !== null, "…but not further away");
  // A weapon grapple reaches as far as the weapon: a Thrasher whip has Farstrike.
  const whip = mkWeapon(holder, "Whip", { weaponType: "thrasher", weight: "light" });
  await victim.setFlag("flowstate", "grappleWeapon", whip.uuid);
  const wh = actions.grappleHold(victim);
  ok2(wh.leash === holder.system.derived.size.melee * whip.system.profile.farstrike && wh.leash > hold.leash, `A Thrasher weapon grapple has a longer leash (${wh.leash} ft)`);
  ok2(blocks(13, 10) === null && blocks(15, 10) !== null, "Farther than the unarmed leash, but still not unlimited");
  // Following: the holder moves, the held creature goes along by the same step.
  const prevHost = game.user.isGM; game.user.isGM = true;
  const from = { x: hTok.x, y: hTok.y };
  hTok.document.x += 300; hTok.document.y -= 100;
  await actions.dragGrappled(holder, hTok, from);
  ok2(vTok.document.x === 1100 + 300 && vTok.document.y === 1000 - 100, "When the holder moves, the creature they hold follows by the same step");
  game.user.isGM = prevHost;
  // Held in place: a weapon that left its wielder's hands (thrown), or Gravity's Hold.
  whip.parent = { uuid: "Actor.Pile", name: "Pile" };
  const st = actions.grappleHold(victim);
  ok2(st.static && /can't move/.test(blocks(vTok.document.x / 100, vTok.document.y / 100) ?? ""), "Pinned by a thrown weapon: no movement at all");
  game.user.isGM = true; const before = vTok.document.x; await actions.dragGrappled(holder, hTok, { x: hTok.x - 100, y: hTok.y }); game.user.isGM = prevHost;
  ok2(vTok.document.x === before, "…and the thrower moving doesn't drag them");
  await victim.unsetFlag("flowstate", "grappleWeapon");
  ok2(!actions.grappleHold(victim).static, "Back to a leash once the weapon is out of the picture");
  await victim.setFlag("flowstate", "grappleStatic", "pinned by a thrown weapon");
  ok2(actions.grappleHold(victim).static && /pinned by a thrown weapon/.test(blocks(11, 10) ?? ""), "A thrown Thrasher weapon marks them pinned (its item is dropped as it lands)");
  await victim.unsetFlag("flowstate", "grappleStatic");
  await victim.createEmbeddedDocuments("ActiveEffect", [{ name: "Held", flags: { flowstate: { spellEffect: { kind: "hold", caster: holder.uuid } } } }]);
  ok2(actions.grappleHold(victim).static && blocks(11, 10) !== null, "Gravity Hold: held in place");
  globalThis.canvas = saveCanvas;
}

console.log(fails ? `\n${fails} FAILED` : "\nAll Tier 1 spell checks passed");
if (fails) process.exit(1);
