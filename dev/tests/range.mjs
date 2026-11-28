// Range checks (checkRange): every targeted token must be within the attack's range, measured between token borders (touching = 0 ft).
import assert from "node:assert/strict";
class Field { constructor(o = {}) { Object.assign(this, o); } }
globalThis.foundry = { data: { fields: { NumberField: Field, StringField: Field, BooleanField: Field, HTMLField: Field, SchemaField: Field } }, abstract: { TypeDataModel: class {} }, utils: { escapeHTML: s => s } };
const warns = []; globalThis.ui = { notifications: { warn: m => warns.push(m) } };
// 5 ft squares of 100 px; a token takes size × size squares from (col, row).
const tok = (name, col, row, size = 1) => ({ name, actor: { type: "npc", uuid: `A.${name}` }, document: { x: col * 100, y: row * 100, width: size, height: size } });
globalThis.canvas = { tokens: { controlled: [] }, grid: { size: 100, distance: 5 } };
let enforce = true;
globalThis.game = { settings: { get: (s, k) => (k === "enforceRange" ? enforce : false) }, user: { targets: new Set() } };
const actions = await import("../../module/actions.mjs");
const heroTok = tok("Hero", 0, 0);
const hero = { uuid: "A.h", getActiveTokens: () => [heroTok] };
const check = (targets, range, label) => { game.user.targets = new Set(targets); warns.length = 0; return actions.checkRange(hero, range, label); };

assert.equal(actions.tokenDistance(heroTok, tok("Orc", 1, 0)), 0, "touching tokens are 0 ft apart");
assert.equal(actions.tokenDistance(heroTok, tok("Orc", 2, 0)), 5, "one empty square between them is 5 ft");
assert.equal(actions.tokenDistance(heroTok, tok("Ogre", 3, 0, 2)), 10, "a big creature is measured from its near edge");

assert.equal(check([tok("Orc", 1, 0)], 5, "melee"), true, "melee reaches an adjacent creature");
assert.equal(check([tok("Orc", 2, 0)], 5, "melee"), true, "5 ft of reach covers one empty square");
assert.equal(check([tok("Orc", 3, 0)], 5, "melee"), false, "two empty squares (10 ft) is out of a 5 ft reach");
assert.match(warns[0], /Out of range for melee \(5 ft\): Orc is 10 ft away/);
assert.equal(check([tok("Orc", 3, 0)], 10, "Farstrike"), true, "Farstrike's 10 ft reaches it");
assert.equal(check([tok("Ogre", 2, 0, 2)], 5, "melee"), true, "a big creature one square off is in reach");
assert.equal(check([tok("Ogre", 3, 1, 2)], 5, "melee"), false, "a big creature two squares off is not");
assert.equal(check([tok("Orc", 1, 1)], 5, "melee"), true, "a diagonal neighbour is adjacent");
// Several targets: one out of range refuses the attack, and the warning names only that one.
assert.equal(check([tok("Archer", 30, 0), tok("Orc", 1, 0)], 100, "a shot"), false, "one target at 145 ft refuses a 100 ft attack");
assert.ok(warns[0].includes("Archer is 145 ft away") && !warns[0].includes("Orc"), "only the target out of range is named");
assert.equal(check([tok("Archer", 21, 0)], 100, "a shot"), true, "exactly 100 ft is in range");
// Things that aren't creatures (a pile of dropped items) are never out of range, and nothing targeted is fine.
assert.equal(check([{ ...tok("Pile", 50, 0), actor: { type: "pile" } }], 5, "melee"), true, "a pile isn't a target to measure");
assert.equal(check([], 5, "melee"), true, "no target, nothing to check");
// The GM's setting turns the check off.
enforce = false;
assert.equal(check([tok("Orc", 30, 0)], 5, "melee"), true, "range isn't enforced when the setting is off");
console.log("range: ok");
