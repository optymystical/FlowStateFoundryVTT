import { weaponProfile } from "../../module/martial.mjs";
for (const [grade, str, weight] of [[3, 30, "heavy"], [3, 12, "heavy"], [1, 60, "light"], [5, 60, "light"]]) {
  const p = weaponProfile({ type: "improvised", weight, material: "", grade }, { str, dex: str });
  console.log(`G${grade} stat ${str} ${weight}:`, p.valid, p.formula, "| AP", p.ap, "| tags", JSON.stringify(p.tags), "| throw", p.throwType, "| limit", p.limit, "| dur", p.durability, "| improvised", p.improvised);
}
const two = weaponProfile({ type: "improvised", weight: "heavy", grade: 2, twoHanded: true }, { str: 40, dex: 0 });
console.log("2H G2 str40:", two.formula);
import assert from "node:assert/strict";
// An Improvised weapon: one d6 per full 10 of the stat, capped by its Grade; no material, so no Limit or Durability of its own.
const imp = (grade, str, weight, extra = {}) => weaponProfile({ type: "improvised", weight, material: "", grade, ...extra }, { str, dex: str });
assert.equal(imp(3, 30, "heavy").formula, "3d6");
assert.equal(imp(3, 12, "heavy").formula, "1d6", "one die per full 10 of the stat");
assert.equal(imp(1, 60, "light").formula, "1d6", "the Grade caps the dice");
assert.equal(imp(5, 60, "light").formula, "5d6");
assert.equal(imp(3, 30, "heavy").ap, 3); assert.equal(imp(1, 60, "light").ap, 2);
for (const p of [imp(3, 30, "heavy"), imp(5, 60, "light")]) { assert.equal(p.valid, true); assert.equal(p.improvised, true); assert.equal(p.limit, 0); assert.equal(p.durability, 0); assert.deepEqual(p.tags, {}); }
assert.equal(two.formula, "2d6", "two-handed: still capped by the Grade");
console.log("improvised: ok");
