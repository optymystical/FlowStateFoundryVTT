// Max HP that rises because stats or Skill Points did takes current HP up with it (rules.hpRiseFor, data.mjs's fsHpMax, FlowStateActor._onUpdate).
import assert from "node:assert/strict";
class Field { constructor(o = {}) { Object.assign(this, o); } }
globalThis.Hooks = { on: () => {}, once: () => {}, callAll: () => {} };
const flatten = (o, p = "") => Object.entries(o).reduce((a, [k, v]) => (v && typeof v === "object" && !Array.isArray(v) ? Object.assign(a, flatten(v, p + k + ".")) : (a[p + k] = v, a)), {});
const getProperty = (o, k) => k.split(".").reduce((a, b) => a?.[b], o);
const setProperty = (o, k, v) => { const p = k.split("."); let c = o; for (const x of p.slice(0, -1)) c = c[x] ??= {}; c[p.at(-1)] = v; };
const expand = u => { const o = {}; for (const [k, v] of Object.entries(u)) setProperty(o, k, v); return o; };
globalThis.foundry = { data: { fields: { NumberField: Field, StringField: Field, BooleanField: Field, HTMLField: Field, SchemaField: Field, ObjectField: Field, ArrayField: Field } }, abstract: { TypeDataModel: class {} },
  utils: { debounce: f => f, escapeHTML: s => s, deepClone: o => structuredClone(o), flattenObject: flatten, getProperty, setProperty, hasProperty: (o, k) => getProperty(o, k) !== undefined },
  applications: { api: { ApplicationV2: class {}, HandlebarsApplicationMixin: C => C, DialogV2: {} }, sheets: { ActorSheetV2: class {}, ItemSheetV2: class {} }, apps: { DocumentSheetConfig: { registerSheet() {} } }, instances: new Map() } };
globalThis.canvas = null; globalThis.Combat = class {}; globalThis.Combatant = class {}; globalThis.TokenDocument = class {}; globalThis.CONFIG = { Actor: {}, Item: {}, Combat: {}, Combatant: {}, Token: {} };
globalThis.ui = { notifications: { warn: () => {}, info: () => {} } };
globalThis.game = { combat: { started: true, combatants: [] }, user: { id: "u", isGM: true }, settings: { get: () => false }, actors: [] };
// Foundry's order: the source is updated and the data prepared, then _onUpdate runs on every client.
globalThis.Actor = class {
  _onUpdate() {}
  async update(u, options = {}) {
    for (const [k, v] of Object.entries(u)) setProperty(this, k, v);
    this.system.prepareDerivedData();
    this.updates.push(u);
    this._onUpdate(expand(u), options, this.by ?? "u");
    await new Promise(r => setImmediate(r));          // the actor's own follow-up updates
    return this;
  }
};
const { FlowStateActor } = await import("../../module/flowstate.mjs");
const { FlowStateActorData } = await import("../../module/data.mjs");
const rules = await import("../../module/rules.mjs");

console.log("== hpRiseFor");
assert.equal(rules.hpRiseFor({ system: { stats: { con: 31 } } }, 300, 312), 12, "a stat gain that raised Max HP by 12");
assert.equal(rules.hpRiseFor({ system: { skillPoints: 33 } }, 300, 330), 30, "a Skill Point gain");
assert.equal(rules.hpRiseFor({ system: { hp: { lost: 0 } } }, 300, 330), 0, "Max HP that came back another way (lost Max HP restored) doesn't");
assert.equal(rules.hpRiseFor({ system: { stats: { con: 20 } } }, 330, 300), 0, "a Max HP that fell changes nothing");
assert.equal(rules.hpRiseFor({ system: { stats: { con: 31 }, hp: { value: 5 } } }, 300, 312), 0, "the same change set HP itself");
assert.equal(rules.hpRiseFor({ system: { stats: { con: 31 } } }, undefined, 312), 0, "no Max HP known before");

console.log("== The actor");
function mkActor(name, by = "u") {
  const a = Object.assign(new FlowStateActor(), { name, type: "character", uuid: "Actor." + name, id: name, items: [], effects: [], statuses: new Set(), flags: {}, updates: [], by });
  a.getFlag = (s, k) => getProperty(a.flags, `${s}.${k}`);
  a.setFlag = async () => {}; a.unsetFlag = async () => {}; a.toggleStatusEffect = async () => {};
  a.system = Object.assign(Object.create(FlowStateActorData.prototype), { stats: { str: 10, dex: 10, con: 30, pon: 10, snap: 10, will: 30, reach: 10, grasp: 10, build: 30 }, skillPoints: 30, unspentStats: 0, statCarry: 0,
    creation: true, trees: {}, abc: {}, freeTrees: {}, size: 3, hp: { value: 0, lost: 0 }, energy: { value: 0, bonus: 0 }, ap: { value: 6 }, rp: { value: 6 }, conditions: { ignite: 0, stain: 0, slow: 0, haste: 0 }, lift: 0,
    senses: {} }, { parent: a });
  a.system.prepareDerivedData();
  a.system.hp.value = a.system.hp.max - 100;          // hurt: 100 under the maximum
  a.system.energy.value = a.system.energy.max;
  return a;
}
const hero = mkActor("Hero");
const max0 = hero.system.hp.max, hp0 = hero.system.hp.value;
await hero.update({ "system.stats.con": 31 });
const max1 = hero.system.hp.max;
assert.ok(max1 > max0, `1 Constitution raises Max HP (${max0} → ${max1})`);
assert.equal(hero.system.hp.value, hp0 + (max1 - max0), "current HP rises by the same amount");
assert.equal(hero.system.hp.max - hero.system.hp.value, 100, "still 100 under the maximum");
await hero.update({ "system.skillPoints": 60 });
const max2 = hero.system.hp.max;
assert.ok(max2 > max1 && hero.system.hp.value === hp0 + (max2 - max0), `Skill Points raise the stats, Max HP and HP alike (${max1} → ${max2})`);
// Lost Max HP coming back is not a stat gain: HP stays.
await hero.update({ "system.hp.lost": 40 });
const hurt = hero.system.hp.value;
await hero.update({ "system.hp.lost": 0 });
assert.equal(hero.system.hp.value, hurt, "Max HP restored after being lost doesn't heal");
// ...and that rise isn't kept for a later stat change that raises nothing.
await hero.update({ "system.stats.str": 11 });
assert.equal(hero.system.hp.value, hurt, "a stat that doesn't raise Max HP adds nothing (no stale rise is kept)");
// A lower stat lowers the Max HP only.
await hero.update({ "system.stats.con": 20 });
assert.equal(hero.system.hp.value, hurt, "a Max HP that falls leaves current HP alone");
const low = hero.system.hp.max;
await hero.update({ "system.stats.con": 31 });
assert.equal(hero.system.hp.value, hurt + (hero.system.hp.max - low), "raised again, HP follows the rise from where it was");
// A change that sets HP itself is left alone, and so is one whose caller says it handles HP (an Omen's Unbind).
const before = hero.system.hp.max;
await hero.update({ "system.stats.con": 40, "system.hp.value": 7 });
assert.ok(hero.system.hp.max > before && hero.system.hp.value === 7, "stats and HP set together: HP is what was set");
await hero.update({ "system.stats.con": 50 }, { flowstateHpKept: true });
assert.equal(hero.system.hp.value, 7, "flowstateHpKept: the caller sets HP itself");
// Another client's update: this client changes nothing (the updating client does), and keeps no stale rise.
const other = mkActor("Other", "someone-else");
const o0 = other.system.hp.value;
await other.update({ "system.stats.con": 40 });
assert.equal(other.system.hp.value, o0, "an update made on another client isn't repeated here");
other.by = "u";
await other.update({ "system.stats.str": 12 });
assert.equal(other.system.hp.value, o0, "...and its rise isn't applied late");
// A pile or a shop is not a creature.
const pile = mkActor("Pile"); pile.type = "pile";
const p0 = pile.system.hp.value;
await pile.update({ "system.stats.con": 40 });
assert.equal(pile.system.hp.value, p0, "not for a pile");
console.log("all HP rise checks passed");
