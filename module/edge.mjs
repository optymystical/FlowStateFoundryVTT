/**
 * What is armed for a creature's next roll of a kind (a Festival Token's use, consumables.mjs): flag `edge`, a list of the kinds armed
 * (consumables-rules.mjs `TOKEN_KINDS`: perception, athletics, deception, persuasion, stealth, initiative, fear, con, str, attack: Advantage on
 * that roll; damage: a Strengthened stack on the next damage roll; protection: a Weakened stack on the next damage taken).
 * The rolls that take it call `takeEdge` (actions.mjs, checks.mjs, generic.mjs); it has no imports, so anything can use it without a cycle.
 */

/** Is this kind armed for the creature (a look, nothing used up)? */
export function hasEdge(actor, kind) {
  const list = actor?.getFlag?.("flowstate", "edge") ?? [];
  return Array.isArray(list) && list.includes(kind);
}
/** The `edge` list without one use of this kind (null if it wasn't armed): for a client that writes the flag through the GM. */
export function withoutEdge(actor, kind) {
  const list = actor?.getFlag?.("flowstate", "edge") ?? [];
  const i = Array.isArray(list) ? list.indexOf(kind) : -1;
  return i < 0 ? null : [...list.slice(0, i), ...list.slice(i + 1)];
}

/** Use the armed Advantage for this roll: 1 (one stack of Advantage) if it was armed, else 0. Only the creature's owner can use it up. */
export async function takeEdge(actor, kind) {
  const list = actor?.getFlag?.("flowstate", "edge") ?? [];
  if (!Array.isArray(list) || !list.includes(kind) || !actor.isOwner) return 0;
  const i = list.indexOf(kind);
  await actor.setFlag("flowstate", "edge", [...list.slice(0, i), ...list.slice(i + 1)]);
  return 1;
}
