// Custom Advantage setting: field hidden by default; plain rolls skip the dialog.
let custom = false, dialogs = 0;
globalThis.foundry = { applications: { api: { DialogV2: { prompt: async ({ content }) => { dialogs++; return { net: content.includes('name="net"') ? 2 : 0 }; } } } },
  utils: { escapeHTML: s => s } };
globalThis.game = { settings: { get: (s, k) => (k === "customAdvantage" ? custom : false) }, combat: null, user: { targets: new Set() } };
const rolls = [];
globalThis.Roll = class { get total() { return this._total; } constructor(f) { this.formula = f; } async evaluate() { this._total = 7; rolls.push(this.formula); return this; } async render() { return ""; } };
globalThis.ChatMessage = { getSpeaker: () => ({}), create: async d => d };
const actions = await import("../../module/actions.mjs");
const actor = { name: "A", uuid: "A", statuses: new Set(), system: { exhausted: false, derived: { dodgeDie: 15, attackDie: 30 } } };
await actions.rollDodge(actor); await actions.rollAttackCheck(actor);
console.log("off: dialogs", dialogs, "rolls", rolls.splice(0));
custom = true; dialogs = 0;
await actions.rollDodge(actor); await actions.rollAttackCheck(actor);
console.log("on:  dialogs", dialogs, "rolls", rolls.splice(0));
// (the same runs again, checked)
const assert = (await import("node:assert/strict")).default;
custom = false; dialogs = 0; rolls.length = 0;
await actions.rollDodge(actor); await actions.rollAttackCheck(actor);
assert.equal(dialogs, 0, "with the setting off a plain roll opens no dialog");
assert.deepEqual(rolls.splice(0), ["2d15", "1d30"], "and rolls the plain dice");
custom = true;
await actions.rollDodge(actor); await actions.rollAttackCheck(actor);
assert.equal(dialogs, 2, "with the setting on each roll asks for the Advantage");
assert.deepEqual(rolls.splice(0), ["4d15kh2", "3d30kh1"], "two stacks of Advantage: two extra dice, keep the best");
console.log("netfield: ok");
