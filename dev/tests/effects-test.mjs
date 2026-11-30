globalThis.Hooks = { on: () => {}, once: () => {} };
globalThis.foundry = { applications: { api: { HandlebarsApplicationMixin: C => C }, sheets: { ActorSheetV2: class {}, ItemSheetV2: class {} } },
  data: { fields: {} }, abstract: { TypeDataModel: class {} }, utils: {} };
globalThis.CONFIG = { statusEffects: [{ id: "psychedUp", name: "Psyched Up", img: "up.svg" }, { id: "grappled", name: "Grappled", img: "net.svg" }] };
const orc = { name: "Orc", uuid: "Actor.Orc" };
globalThis.fromUuidSync = u => (u === "Actor.Orc" ? orc : null);
const hero = { name: "Hero", uuid: "Actor.Hero", flags: { flowstate: { grappledBy: "Actor.Orc" } },
  getFlag: (s, k) => hero.flags[s][k],
  effects: [{ id: "e1", statuses: new Set(["psychedUp"]), name: "Psyched Up" }, { id: "e2", statuses: new Set(["grappled"]), name: "Grappled" },
    { id: "e3", statuses: new Set(), name: "Blessed", img: "b.svg" }, { id: "e4", statuses: new Set(), name: "Off", disabled: true }] };
orc.getFlag = () => undefined;
globalThis.game = { actors: [hero, orc] };
const { activeEffectRows } = await import("../../module/sheets.mjs");
for (const r of activeEffectRows(hero)) console.log(" ", r.name, "|", r.status, r.effectId, "|", r.detail);
orc.getFlag = () => undefined; orc.effects = [];
console.log(" orc rows:", activeEffectRows(orc).map(r => r.name + " → release " + r.release));
import assert from "node:assert/strict";
const rows = activeEffectRows(hero);
assert.deepEqual(rows.map(r => r.name), ["Psyched Up", "Grappled", "Blessed"], "active effects are listed; a disabled one isn't");
assert.equal(rows[0].status, "psychedUp");
assert.ok(rows[1].detail.startsWith("By Orc."), "a grapple names the grappler");
assert.equal(rows[2].status ?? "", "", "an effect that isn't a status has no status id");
const orcRows = activeEffectRows(orc);
assert.equal(orcRows.length, 1);
assert.equal(orcRows[0].name, "Grappling Hero");
assert.equal(orcRows[0].release, "Actor.Hero", "the grappler gets a row that lets go of its victim");
// A Ritual says who it is affecting, and what it holds on them says whose Ritual it is.
const rit = { id: "r1", uuid: "Actor.Hero.ActiveEffect.r1", statuses: new Set(), name: "Ritual: Force", description: "Max Energy -6 while the ritual lasts.", flags: { flowstate: { ritual: { cores: ["magic-gravity:force"] } } } };
hero.effects.push(rit);
assert.ok(activeEffectRows(hero).find(r => r.effectId === "r1").detail.endsWith("Affecting nobody right now."), "a Ritual holding nothing says so");
orc.effects = [{ id: "t1", statuses: new Set(), name: "Haste 120 (Ritual)", description: "120 Haste stacks that last until the Ritual ends.", flags: { flowstate: { ritualOf: rit.uuid, spellEffect: { kind: "tempo", haste: 120, caster: "Actor.Hero" } } } }];
hero.effects.push({ id: "f1", statuses: new Set(), name: "Personal Repulsion (≤ 60)", description: "", flags: { flowstate: { ritualOf: rit.uuid, spellEffect: { kind: "field", caster: "Actor.Hero" } } } });
const wolf = { name: "Wolf", uuid: "Actor.Wolf", effects: [], items: [{ name: "Natural Bite", flags: { flowstate: { made: { ritualOf: rit.uuid } } } }], getFlag: (s, k) => (k === "summon" ? { ritualOf: rit.uuid, kind: "summon" } : undefined) };
game.actors.push(wolf);
const realFrom = globalThis.fromUuidSync;
globalThis.fromUuidSync = u => (u === "Actor.Hero" ? hero : realFrom(u));
const ritRow = activeEffectRows(hero).find(r => r.effectId === "r1");
assert.ok(/Affecting: yourself \(Personal Repulsion \(≤ 60\)\); Orc \(Haste 120\); Wolf \(a Summon\)\.$/.test(ritRow.detail), `a Ritual lists who it is on: ${ritRow.detail}`);
assert.ok(!/Natural Bite/.test(ritRow.detail), "a Summon's own natural weapons aren't listed apart from it");
assert.ok(activeEffectRows(orc).find(r => r.effectId === "t1").detail.endsWith("From Hero's Ritual."), "what a Ritual holds on someone names the caster");
assert.ok(!/From Hero/.test(activeEffectRows(hero).find(r => r.effectId === "f1").detail), "not on the caster's own sheet");
console.log("effects: ok");
