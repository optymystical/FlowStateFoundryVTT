class Field { constructor(o={}){ Object.assign(this,o); } }
globalThis.Hooks = { on() {} };
globalThis.foundry = { data: { fields: { NumberField: Field, StringField: Field, BooleanField: Field, HTMLField: Field, SchemaField: Field } }, abstract: { TypeDataModel: class {} },
  applications: { api: { HandlebarsApplicationMixin: C => C }, sheets: { ActorSheetV2: class {}, ItemSheetV2: class {} } } };
const { FlowStateActorData } = await import("../../module/data.mjs");
const { buildActionList } = await import("../../module/sheets.mjs");
const actor = { items: [], statuses: new Set() };
actor.system = Object.assign(Object.create(FlowStateActorData.prototype), { stats:{str:10,dex:10,con:10,pon:10,snap:10,will:10,reach:10,grasp:10,build:10}, skillPoints:30, size:3, hp:{value:400,lost:0}, energy:{value:150}, ap:{value:6}, rp:{value:6}, conditions:{ignite:4,stain:0,slow:0,haste:0}, lift:0, daysWithoutRest:0 }, { parent: actor });
actor.system.prepareDerivedData();
const weapons = [
  { id: "u", name: "Unarmed", unarmed: true, system: { held: true }, profile: { valid: true, ap: 2 }, formula: "1d8 / 1d12", damageType: "Physical" },
  { id: "b", name: "Crossbow", system: { held: true }, profile: { valid: true, reloadRP: 2 }, needsReload: true },
  { id: "s", name: "Sword (stowed)", system: { held: false }, profile: { valid: true, ap: 2 } }
];
for (const g of buildActionList(actor, weapons)) {
  console.log(`[${g.name}]`);
  for (const a of g.actions) console.log(`  ${(a.action ? "▶" : "·")} ${a.label.padEnd(22)} ${String(a.detail).padEnd(30)} ${a.cost}${a.disabled ? "  (greyed out)" : ""}`);
}
// What the list must hold (the printout above is for reading; these fail the run).
import assert from "node:assert/strict";
const groups = buildActionList(actor, weapons);
const rowsOf = name => groups.find(g => g.name === name)?.actions ?? [];
const row = (group, label) => rowsOf(group).find(a => a.label === label);
assert.deepEqual(groups.map(g => g.name).slice(0, 3), ["Combat", "Generic", "Checks"], "the groups, in order");
assert.equal(row("Combat", "Attack: Unarmed")?.cost, "2 / 3 AP", "Unarmed attacks: Light 2 AP, Heavy 3 AP");
assert.equal(row("Combat", "Reload Crossbow")?.cost, "2 RP", "an unloaded crossbow offers its reload, not an attack");
assert.ok(!rowsOf("Combat").some(a => a.label.includes("Crossbow") && a.label.startsWith("Attack")), "no Attack row for a weapon that must be reloaded first");
assert.ok(!rowsOf("Combat").some(a => a.label.includes("Sword")), "a stowed weapon has no row");
assert.equal(row("Combat", "Recover Energy")?.disabled, true, "Recover Energy is greyed out at full Energy");
assert.ok(row("Combat", "Crouch") && row("Combat", "Go Prone"), "the postures you aren't in are offered");
assert.equal(row("Checks", "Dodge roll")?.cost, "2d15", "the dodge roll shows the dodge dice");
assert.ok(groups.every(g => g.actions.every(a => a.action)), "every row is a button");
console.log("actionlist: ok");
