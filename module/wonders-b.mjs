/**
 * The second batch of Wonders (Mental Stage 1 doc): Destruction, Peace, War, Adaptation and Perfection. Creation is in forging.mjs.
 * They register into wonders.mjs (`MODES`, `ACTS`, the provider lists) and mental.mjs calls `adjust` (damage dealt and taken), `onRollBuffs`
 * (Hone, Tranquility, Provoke) and `damageStacks` (Hone) through `registerMental`.
 */
import {
  post, putSpellEffect, spellEffects, changeEffect, setActorFlag, requestDamage, damageOutcome, guardDamage, giveStacks, requestGM, tokenDistance, attackerToken, pickSceneTarget, setGrapple, findDefense
} from "./actions.mjs";
import { applyStacks, poolFormula } from "./rules.mjs";
import { removeEnergy } from "./elemental.mjs";
import * as ab from "./abilities.mjs";
import * as R from "./mental-rules.mjs";
import { askFor, runOnOwner, actorsInPlay } from "./ask.mjs";
import { tierOf } from "./skills.mjs";
import { isDeclined } from "./reactions.mjs";
import { mayHelp, mayHarm } from "./sides.mjs";
import { mental, bold, MODES, ACTS, ACT_PROVIDERS, MISS_PROVIDERS, MISS_AUTO, MISS_MODES, DAMAGE_PROVIDERS, CHOICE_PROVIDERS, COST_PROVIDERS, TURN_START, BEFORE_CLEAR, ON_CRIT, rolled, tenetFor, mantraHook, impulseHook, tryOnce, onceUsed, markOnce, actButtons, negativeConditions } from "./wonders.mjs";
import { notCreature, isLiving } from "./kinds.mjs";
import { esc, DialogV2 } from "./html.mjs";
import { energyHave } from "./consumables-rules.mjs";

const roll = f => new Roll(f).evaluate();
const minOf = (a, k) => ab.statMinOf(a, k);
const tier = (actor, id) => tierOf(actor?.system?.trees ?? {}, id);
const livingTarget = isLiving;                                              // what the Mental doc means by a living target (no Summons, Animations or objects)
const fromU = u => globalThis.fromUuidSync?.(u) ?? null;
const ids = { dest: "mental-destruction-nightmare", peace: "mental-peace-dream", war: "mental-war-nightmare", adapt: "mental-adaptation-dream", perf: "mental-perfection-nightmare" };
const fx = (actor, kind) => (actor ? spellEffects(actor, kind) : []);
const dataOf = e => e.flags.flowstate.spellEffect;
const wonderPowerOf = (actor, wonderId) => { const w = R.wonderById(wonderId); return w ? R.manifestCheck(w, actor.system.derived?.effective?.[R.KINDS[w.kind].stat]?.value ?? 0).power : 1; };
const note = t => `<div class="fs-notes fs-charge-note"><i class="fa-solid fa-yin-yang"></i> ${t}</div>`;
const num = (v, d = 0) => Number.isFinite(Number(v)) ? Number(v) : d;

/**
 * The guard on this Manifest's attack (Brace, Dip, Shatter, parrying weapons, Slip Off: they work against every Melee and Ranged attack, whatever
 * its archetype): Weakened stacks on the damage roll, then the flat reductions off this instance. Returns { stacks, take(n) → { n, note }, items }.
 */
async function guardOf(c) {
  const g = (await c.guardOf?.()) ?? null;
  return {
    stacks: c.stacks - (g?.weaken?.length ?? 0), items: g?.items ?? [],
    done: direct => { if (g) { g.damaged = true; g.direct += direct ?? 0; } },                // what got through to HP, for the Riposte a guard earns
    take: n => {
      const d = guardDamage(g, n);
      if (g && n > 0 && d.amount === 0 && g.reductions.some(r => r.label.startsWith("Dip"))) g.dipZero = true;          // the Dip took it all: its free move
      return { n: d.amount, note: d.notes.length ? ` (${d.notes.join(", ")})` : "" }; }
  };
}

/**
 * Roll damage dice for a Mode (Power times the dice), apply stacks, and deal it. Returns { n, direct, r, line }. `scale(n, stacks)` is how the stacks apply
 * (Parlay, Fortune T2: Strengthened stacks multiply).
 */
export async function strike(c, dice, sides, type, { rend = null, label, pierce = 0, scale = applyStacks } = {}) {
  const count = dice * c.power;
  const r = await roll(`${count}d${sides}`);
  rolled.push(r);
  const g = await guardOf(c);
  const rolledN = Math.max(0, Math.floor(scale(r.total, g.stacks)));
  const { n, note: guardNote } = g.take(rolledN);
  const outcome = await damageOutcome(c.target, n, type, { archetype: "magic", rend, pierce, parryItems: g.items });
  const res = await requestDamage(c.target, n, type, pierce, null, { wantResult: true, silent: true, archetype: "magic", rend, parryItems: g.items, shroudCtx: { source: `type:${type}`, attacker: c.attacker.uuid } });
  // What a Ward, a Premonition or a Wonder took off first is not "damage dealt": effects that go by it shrink with it.
  const cut = Math.min(n, res?.reduced ?? 0), dealt = n - cut, direct = res?.toHp ?? outcome.toHp;
  g.done(direct);
  return { n, dealt, direct, cut, r, line: `${label}: ${count}d${sides} = ${r.total}${g.stacks ? ` → ${rolledN}` : ""}${guardNote} ${type} damage${cut ? ` (reduced by ${cut}: ${dealt} dealt)` : ""} (${direct} direct)` };
}
const setCond = async (actor, data) => { if (actor.isOwner) await actor.update(data); else await requestGM("updateActor", { uuid: actor.uuid, data }); };

/* -------------------------------------------- */
/*  Destruction (Nightmare)                     */
/* -------------------------------------------- */

const DESTRUCTION = {
  async "mental-destruction-nightmare:corrode"(c) {
    const s = await strike(c, 2, 6, "acid", { rend: { stacks: 1 }, label: "Corrode" });
    const kind = c.enhanced ? "solid" : "stain";
    const g = await giveStacks(c.target, kind, s.dealt, { caster: c.attacker });
    return `${s.line} (Strengthened against objects). ${g}`;
  },
  async "mental-destruction-nightmare:immolate"(c) {
    const s = await strike(c, 2, 10, "heat", { label: "Immolate" });
    const g = await giveStacks(c.target, "ignite", s.dealt, { caster: c.attacker });
    return `${s.line}. ${g}${c.enhanced ? " The Ignite can spread to an adjacent target (button below)." : ""}`;
  },
  async "mental-destruction-nightmare:irradiate"(c) {
    const more = bold(c.bs, c.power);
    await putSpellEffect(c.target, { kind: "irradiated", stack: true, caster: c.attacker.uuid, name: `Irradiated (+${more} damage taken)`, extra: more, healDown: c.enhanced ? more : 0, mode: c.mode.id,
      description: `Takes ${more} additional damage from all sources${c.enhanced ? " and healing is reduced by the same" : ""}, until the start of ${c.attacker.name}'s next turn. Stacks.` });
    const s = await strike(c, 2, 8, "radiation", { label: "Irradiate" });
    const stacks = fx(c.target, "irradiated").length;
    return `${s.line}. ${esc(c.target.name)} takes <strong>${more * stacks}</strong> extra damage from every source until your next turn (${stacks} stack${stacks === 1 ? "" : "s"})${c.enhanced ? ", and healing is reduced by the same" : ""}.`;
  },
  async "mental-destruction-nightmare:freeze"(c) {
    const s = await strike(c, 2, 8, "cold", { label: "Freeze" });
    const r = await removeEnergy(c.target, s.direct);
    let tail = `${esc(c.target.name)} loses <strong>${r.removed} Energy</strong> (${r.remaining} left).`;
    if (r.remaining <= 0) {
      await putSpellEffect(c.target, { kind: "freezeBlock", onTargetTurn: true, caster: c.attacker.uuid, name: "Frozen (no free Energy)", enhanced: !!c.enhanced, mode: c.mode.id,
        description: `Doesn't gain their free Energy at the start of their next turn${c.enhanced ? "; damage removes it and is doubly Strengthened" : ""}.` });
      tail += ` Out of Energy: they <strong>don't gain their free Energy</strong> at the start of their next turn${c.enhanced ? " (damage removes it, doubly Strengthened)" : ""}.`;
    }
    return `${s.line}. ${tail}`;
  }
};
const FUSE_ORDER = ["mental-destruction-nightmare:corrode", "mental-destruction-nightmare:freeze", "mental-destruction-nightmare:immolate", "mental-destruction-nightmare:irradiate"];
for (const [id, fn] of Object.entries(DESTRUCTION)) {
  MODES[id] = async c => {
    const fuse = c.choices?.fuse && c.choices.fuse !== "none" && c.choices.fuse !== id && DESTRUCTION[c.choices.fuse] && tier(c.attacker, ids.dest) >= 5 ? c.choices.fuse : null;
    if (!fuse) return fn(c);
    const order = [id, fuse].sort((a, b) => FUSE_ORDER.indexOf(a) - FUSE_ORDER.indexOf(b));       // acid breaks objects first, cold before heat
    const out = [];
    for (const m of order) out.push(await DESTRUCTION[m]({ ...c, mode: R.modeById(m) }));
    return `<em>Fusion:</em> ${out.join("<br>")}`;
  };
}
CHOICE_PROVIDERS.push((actor, modeId) => modeId.startsWith(`${ids.dest}:`) && tier(actor, ids.dest) >= 5
  ? [{ name: "fuse", label: `Fusion (⚡ ${minOf(actor, "snap")}): add another Destruction Mode`, options: { none: "— None —", ...Object.fromEntries(FUSE_ORDER.filter(m => m !== modeId).map(m => [m, R.modeById(m)?.name ?? m])) } }] : []);
COST_PROVIDERS.push((actor, { mode, choices }) => mode.wonder === ids.dest && choices.fuse && choices.fuse !== "none" && tier(actor, ids.dest) >= 5
  ? { energy: minOf(actor, "snap"), notes: [`Fusion: ${R.modeById(choices.fuse)?.name}`] } : null);
ACT_PROVIDERS.push(async c => {
  if (c.mode.id !== "mental-destruction-nightmare:immolate" || !c.enhanced) return [];
  return [{ id: "spreadIgnite", label: "Spread the Ignite", tip: "The target's Ignite stacks spread to an adjacent target of your choice", cost: "free", target: c.target.uuid, caster: c.attacker.uuid, mode: c.mode.id, power: c.power }];
});
ACTS.spreadIgnite = async (x, caster, target) => {
  const tok = target.getActiveTokens?.()[0];
  const pick = await pickSceneTarget(caster, { title: "Immolate: spread the Ignite to", within: 10, anchors: [tok], exclude: [target.uuid, caster.uuid] });
  if (!pick) return false;
  const n = target.system.conditions?.ignite ?? 0;
  const line = await giveStacks(pick, "ignite", n, { caster });
  await post(caster, { title: `${esc(caster.name)} — Immolate`, body: `<div class="fs-result">${n} Ignite spreads from ${esc(target.name)}: ${line}</div>` });
  return true;
};
/** Infuse (Destruction Tenet): when a willing character within 100 ft hits a target, apply one of your Destruction Modes to that attack with Weakened damage. */
const infusedHits = new Set();
export async function anyHit({ attacker, target, result, hitKey = null }) {
  if (!result.hit || !target) return;
  // One hit is offered once: at 3 Alignment Infuse can be used twice a round, but not twice on the same hit.
  if (hitKey) { if (infusedHits.has(hitKey)) return; infusedHits.add(hitKey); if (infusedHits.size > 200) infusedHits.delete(infusedHits.values().next().value); }
  for (const a of actorsInPlay()) {
    const tn = tenetFor(a, "mental-destruction-nightmare:infuse");
    if (!tn || notCreature(a)) continue;
    if (attacker.uuid !== a.uuid && notCreature(attacker)) continue;
    if (a.uuid === target.uuid && attacker.uuid !== a.uuid) continue;          // nobody Infuses an attack that lands on themselves
    if (!mayHelp(a, attacker)) continue;                                        // "a willing character": not across the two sides of the scene
    const ta = attackerToken(a), tb = attackerToken(attacker);
    if (ta && tb && globalThis.canvas?.grid && tokenDistance(ta, tb) > 100) continue;
    const again = onceUsed(a, "infuse");
    if (again && !impulseHook.can(a)) continue;
    const act = { id: "infuse", label: "Infuse", tip: "Apply one of your Destruction Modes to this hit (not Enhanced, no Fusion), its damage Weakened", cost: "once per round", caster: a.uuid, target: target.uuid };
    const ans = await askFor(a, { react: "infuse", title: "Infuse (Tenet)", ok: "Use Infuse", html: `<p><strong>Infuse</strong>: ${esc(act.tip)}.</p><p>${esc(attacker.name)} hit ${esc(target.name)}. Use it now? (If not, it comes up again the next time a willing character within 100 ft hits something this round.)</p>` });
    if (ans && (!again || await impulseHook.use(a, "Infuse"))) await runOnOwner(a, { ...act, ...(again ? { again: true } : {}) });
  }
}
ACTS.infuse = async (x, caster, target) => {
  if (!x.again && !(await tryOnce(caster, "infuse"))) { ui.notifications.info("Infuse: already used this round."); return false; }          // `again`: Impulse paid for a second use
  const w = R.knownWonders(caster.system.trees).find(w => w.id === ids.dest);
  const mode = R.modeById(await mental.pickMode(caster, w?.modes ?? [], "Infuse: which Mode?"));
  if (!mode) return false;
  const power = wonderPowerOf(caster, ids.dest);
  const st = (await mantraHook.offer(caster, 1, "Infuse")) > 1 ? 0 : -1;          // Mantra: the Mode isn't Weakened (its damage is effectively doubled)
  const c = { attacker: caster, target, o: { stacks: st }, result: { hit: true, crit: false, critStacks: 0 }, m: { mode: mode.id, power, enhanced: false, range: "ranged", choices: {}, spread: true }, mode, power, enhanced: false, choices: {}, stacks: st, bs: st, hit: true, crit: false, now: true };
  rolled.length = 0;                                                      // only this Mode's dice go on its card, not the last resolution's
  const out = await MODES[mode.id](c);
  await post(caster, { title: `${esc(caster.name)} — Infuse: ${esc(mode.name)}`, rolls: [...rolled], body: `<div class="fs-result">${out}</div>` });
  return true;
};

/* -------------------------------------------- */
/*  Peace (Dream)                               */
/* -------------------------------------------- */

MODES["mental-peace-dream:pacify"] = async c => {
  for (const e of fx(c.target, "pacify")) if (dataOf(e).caster === c.attacker.uuid) await changeEffect(e, null);       // doesn't stack
  const enh = !!c.enhanced;
  const up = bold(c.bs, c.power), down = bold(c.bs, 2 * c.power);
  await putSpellEffect(c.target, { kind: "pacify", caster: c.attacker.uuid, name: enh ? "Pacify (Enhanced)" : "Pacify", power: c.power, bstacks: c.bs, enhanced: enh, mode: c.mode.id,
    ...(enh ? { dodgeDieUp: up, takenDice: c.power } : { attackDie: down, dealtDice: c.power }),
    description: enh ? `Dodge dice +${up} die size, and incoming damage is reduced by ${c.power}d8, until the start of ${c.attacker.name}'s next turn.` : `Attack rolls −${down} die size, and damage dealt is reduced by ${c.power}d8, until the start of ${c.attacker.name}'s next turn.` });
  return enh ? `${esc(c.target.name)} is Pacified (Enhanced): <strong>+${up} die size</strong> to dodge rolls, and incoming damage is reduced by <strong>${c.power}d8</strong>.`
    : `${esc(c.target.name)} is Pacified: <strong>−${down} die size</strong> on attack rolls, and the damage they deal is reduced by <strong>${c.power}d8</strong>.`;
};
MODES["mental-peace-dream:absolution"] = async c => {
  await putSpellEffect(c.target, { kind: "absolution", caster: c.attacker.uuid, name: "Absolution (2 stacks)", stacks: 2, power: c.power, bstacks: c.bs, enhanced: !!c.enhanced, mode: c.mode.id,
    description: `Each time they deal or take damage, a stack reduces it by ${bold(c.bs, 5 * c.power)}${c.enhanced ? " (the caster chooses when and how many)" : ""}. Until the start of ${c.attacker.name}'s next turn.` });
  return `${esc(c.target.name)} gains <strong>2 Absolution</strong> stacks: each time they deal or take damage, a stack reduces it by <strong>${bold(c.bs, 5 * c.power)}</strong>${c.enhanced ? " (you choose when, and how many)" : ""}.`;
};
MODES["mental-peace-dream:guard"] = async c => {
  await putSpellEffect(c.target, { kind: "guard", stack: true, caster: c.attacker.uuid, name: `Guard${c.enhanced ? " (Enhanced)" : ""}`, power: c.power, bstacks: c.bs, enhanced: !!c.enhanced, mode: c.mode.id,
    description: `When they would take damage, ${c.attacker.name} can redirect up to ${bold(c.bs, 15 * c.power)} of it to themselves${c.enhanced ? " (taken at the start of their next turn)" : ""}. Until the start of ${c.attacker.name}'s next turn.` });
  return `${esc(c.target.name)} gains a <strong>Guard</strong> stack: you can redirect up to <strong>${bold(c.bs, 15 * c.power)}</strong> of the damage they would take to yourself${c.enhanced ? ", taking it at the start of your next turn" : ""}.`;
};
/** Benediction (Peace T4): after a Peace Mode hits, duplicate it onto other targets for free. */
ACT_PROVIDERS.push(async c => {
  if (c.mode.wonder !== ids.peace || tier(c.attacker, ids.peace) < 4 || c.m.spread || !c.m.benediction) return [];
  return [{ id: "benediction", label: "Benediction", tip: "Duplicate this Mode's effects onto other target(s) of the same Range, with no AP/RP and no attack roll (already paid)", cost: "paid", target: c.target.uuid, caster: c.attacker.uuid, mode: c.mode.id, power: c.power, bstacks: c.bs ?? 0, enhanced: !!c.enhanced, range: c.range, choices: c.choices ?? {} }];
});
ACTS.benediction = async (x, caster, target) => {
  const mode = R.modeById(x.mode);
  const n = x.range === "area" ? 2 : 1;
  const picked = [];
  for (let i = 0; i < n; i++) {
    const p = await mental.pickAnother(caster, { title: `Benediction: duplicate ${mode.name} onto (${i + 1}/${n})`, exclude: [target.uuid, ...picked.map(a => a.uuid)] });
    if (!p) break;
    picked.push(p);
  }
  if (!picked.length) return false;
  for (const p of picked) {
    const c = { attacker: caster, target: p, o: { stacks: 0 }, result: { hit: true, crit: false, critStacks: 0 }, m: { mode: mode.id, power: x.power, enhanced: x.enhanced, range: x.range, choices: x.choices, spread: true }, mode, power: x.power, enhanced: x.enhanced, choices: x.choices, stacks: x.bstacks ?? 0, bs: x.bstacks ?? 0, hit: true, crit: false, now: true };
    const out = await MODES[mode.id](c);
    await post(caster, { title: `${esc(caster.name)} — Benediction`, body: `<div class="fs-result">${typeof out === "string" ? out : out.html}</div>` });
  }
  return true;
};
/** Tranquility (Peace T2): a creature under your Peace Mode attacks or is attacked: that attack roll gets a stack of Disadvantage. */
async function serenity({ actor, roll: atk, die, net, targetActor }) {
  const rows = [];
  for (const who of [actor, targetActor]) for (const e of ["pacify", "absolution", "guard"].flatMap(k => fx(who, k))) {
    const d = dataOf(e), caster = fromU(d.caster);
    if (caster && tier(caster, ids.peace) >= 2 && !rows.some(r => r.caster.uuid === caster.uuid)) rows.push({ caster });
  }
  const notes = [];
  for (const { caster } of rows) {
    const ans = await askFor(caster, { react: "serenity", title: `${caster.name}: Tranquility`, ok: `Use (⚡ ${Math.floor(minOf(caster, "pon") / 2)})`, html: `<p>${esc(actor.name)} makes an attack roll${targetActor ? ` against ${esc(targetActor.name)}` : ""} and one of them is under your Peace Mode. Spend <strong>${Math.floor(minOf(caster, "pon") / 2)}</strong> Energy to make that roll with a stack of Disadvantage (it's rerolled)?</p>` });
    if (!ans) continue;
    if (!(await mental.pay(caster, { energy: Math.floor(minOf(caster, "pon") / 2) }, "Tranquility"))) continue;
    const r = await roll(poolFormula(1, die, net - 1));
    const old = atk.total;
    try { atk._total = r.total; } catch (e) { /* read-only */ }
    if (atk.total !== r.total) Object.defineProperty(atk, "total", { value: r.total, configurable: true });
    notes.push(`Tranquility: ${esc(caster.name)} gives the attack roll a stack of Disadvantage: ${old} → <strong>${r.total}</strong>.`);
  }
  return notes;
}

/* -------------------------------------------- */
/*  War (Nightmare)                             */
/* -------------------------------------------- */

MODES["mental-war-nightmare:provoke"] = async c => {
  for (const e of fx(c.target, "provoke")) if (!c.enhanced || dataOf(e).caster === c.attacker.uuid) { if (!c.enhanced) await changeEffect(e, null); }
  await putSpellEffect(c.target, { kind: "provoke", caster: c.attacker.uuid, name: `Provoked${c.enhanced ? " (Enhanced)" : ""}`, attackDieUp: bold(c.bs, 2 * c.power), power: c.power, bstacks: c.bs, enhanced: !!c.enhanced, mode: c.mode.id,
    description: `Their first set of AP on their turn must be spent attacking the nearest target, with +${bold(c.bs, 2 * c.power)} die size on that attack roll${c.enhanced ? "; the caster chooses the attack and/or its target" : ""}. Until the start of ${c.attacker.name}'s next turn.` });
  return `${esc(c.target.name)} is <strong>Provoked</strong>: their first AP on their turn must go on an attack at the nearest target (+${bold(c.bs, 2 * c.power)} die size on the roll)${c.enhanced ? `; <em>you</em> choose the attack or the target` : ""}.`;
};
MODES["mental-war-nightmare:warzone"] = async c => {
  await putSpellEffect(c.target, { kind: "warzone", stack: true, caster: c.attacker.uuid, name: `Warzone${c.enhanced ? " (Enhanced)" : ""}`, power: c.power, bstacks: c.bs, enhanced: !!c.enhanced, mode: c.mode.id,
    description: `When they deal damage, each stack adds ${c.power}d10 of its type${c.enhanced ? " plus the caster's Snappence min" : ""}. Until the start of ${c.attacker.name}'s next turn.` });
  const stacks = fx(c.target, "warzone").length;
  return `${esc(c.target.name)} gains a <strong>Warzone</strong> stack (${stacks}): their damage gets <strong>+${c.power}d10</strong> of its type for each stack${c.enhanced ? ", plus your Snappence min for each Enhanced one" : ""}, until the start of your next turn.`;
};
MODES["mental-war-nightmare:bloodbond"] = async c => {
  await putSpellEffect(c.target, { kind: "bloodbond", stack: true, caster: c.attacker.uuid, name: `Bloodbond${c.enhanced ? " (Enhanced)" : ""}`, power: c.power, bstacks: c.bs, enhanced: !!c.enhanced, range: c.range, mode: c.mode.id,
    description: `When they deal damage, ${c.attacker.name} can duplicate up to ${bold(c.bs, 10 * c.power)} of it onto another target in range. Until the start of the caster's next turn.` });
  return `${esc(c.target.name)} gains a <strong>Bloodbond</strong> stack: you can duplicate up to <strong>${bold(c.bs, 10 * c.power)}</strong> of the damage they deal onto another target (a new attack roll).`;
};
ACTS.warpath = async (x, caster, target) => {
  if (!(await mental.pay(caster, { energy: minOf(caster, "snap") }, "Warpath"))) return false;
  const modes = x.modes.map(id => R.modeById(id)).filter(Boolean);
  if (!modes.length) return false;
  await mental.manifestAt(caster, modes[0], target, { power: x.power, enhanced: false, spread: true, label: "Warpath", extraModes: modes.slice(1).map(m => m.id) });
  return true;
};

/* -------------------------------------------- */
/*  Adaptation (Dream)                          */
/* -------------------------------------------- */

const stacksOf = a => fx(a, "adaptation");
async function gainStack(actor, persistent = false) {
  await putSpellEffect(actor, { kind: "adaptation", stack: true, caster: actor.uuid, name: "Adaptation", ...(persistent ? { persistent: true } : {}), description: "A stack of Adaptation: spend it on Crescendo, Adaptive Skin, Second Wind, Adapt... Lasts until the start of your next turn." });
}
/** Instinct (Adaptation T2): when combat starts, you start with 4 stacks of Adaptation already banked. */
export async function combatStart(actor) {
  if (tier(actor, ids.adapt) < 2) return;
  for (let i = stacksOf(actor).length; i < INSTINCT_STACKS; i++) await gainStack(actor, true);
}
const INSTINCT_STACKS = 4;
/** Use up `n` Adaptation stacks; with Memory (Adaptation T4) each can be kept for your PON min in Energy. Returns how many were really spent. */
async function spendStacks(actor, n) {
  const have = stacksOf(actor);
  n = Math.min(n, have.length);
  if (n <= 0) return 0;
  let keep = 0;
  if (tier(actor, ids.adapt) >= 4 && actor.isOwner && energyHave(actor) >= minOf(actor, "pon")) {
    const cost = minOf(actor, "pon");
    const ans = await askFor(actor, { title: "Memory", ok: "Keep", html: `<p>${n} Adaptation stack${n === 1 ? " is" : "s are"} being used. Keep how many for <strong>⚡ ${cost}</strong> each?</p><div class="fs-field"><label>Keep</label><input type="number" name="keep" value="0" min="0" max="${n}"></div>` });
    keep = Math.max(0, Math.min(n, Math.floor(num(ans?.keep)), Math.floor(energyHave(actor) / cost)));
    if (keep && !(await mental.pay(actor, { energy: cost * keep }, "Memory"))) keep = 0;
  }
  for (const e of have.slice(0, n - keep)) await changeEffect(e, null);
  return n;
}
/** Adaptation modes give a stack once per Manifest, hit or miss. */
export async function gainOncePerAttack(c) {
  if (c.m.spread) return "";
  const uid = c.m.uid ?? "";
  if (uid && c.attacker.getFlag?.("flowstate", "adaptUid") === uid) return "";
  await setActorFlag(c.attacker, "adaptUid", uid);
  await gainStack(c.attacker);
  return ` You gain a stack of <strong>Adaptation</strong> (${stacksOf(c.attacker).length}).`;
}
CHOICE_PROVIDERS.push((actor, modeId) => {
  const out = [];
  if (modeId === "mental-adaptation-dream:crescendo") out.push({ name: "consume", label: "Adaptation stacks to consume (+die size)", number: true }, { name: "dtype", label: "Damage type (Enhanced)", options: { physical: "Physical", heat: "Heat", cold: "Cold", radiation: "Radiation", acid: "Acid" } });
  if (modeId === "mental-adaptation-dream:adaptive-skin") out.push({ name: "dtype", label: "Damage type (Enhanced: it only works against this)", options: { physical: "Physical", heat: "Heat", cold: "Cold", radiation: "Radiation", acid: "Acid", supernatural: "Supernatural" } });
  return out;
});
MODES["mental-adaptation-dream:crescendo"] = async c => {
  const have = stacksOf(c.attacker).length;
  const eat = Math.max(0, Math.min(have, Math.floor(num(c.choices.consume))));
  const n = eat + (c.enhanced ? 1 : 0);
  const inc = 2 * n * n;                                         // +2, then 4 more than that (+6), then +10, ...
  const dtype = c.enhanced && ["physical", "heat", "cold", "radiation", "acid"].includes(c.choices.dtype) ? c.choices.dtype : "physical";
  const s = await strike({ ...c }, 1, 10 + inc, dtype, { label: `Crescendo (d${10 + inc}${n ? `, ${eat} stack${eat === 1 ? "" : "s"} consumed${c.enhanced ? " +1 Enhanced" : ""}` : ""})` });
  if (eat) await spendStacks(c.attacker, eat);
  return `${s.line}.${await gainOncePerAttack(c)}`;
};
MODES["mental-adaptation-dream:adaptive-skin"] = async c => {
  const dtype = c.enhanced ? (c.choices.dtype || "physical") : null;
  await putSpellEffect(c.target, { kind: "skin", stack: true, caster: c.attacker.uuid, name: `Adaptive Skin${dtype ? ` (${dtype})` : ""}`, power: c.power, bstacks: c.bs, dtype, enhanced: !!c.enhanced, mode: c.mode.id,
    description: `All damage they take is reduced by ${bold(c.bs, c.power)}${dtype ? ` (only ${dtype} damage; the first stack of extra reduction is already counted)` : ""}; ${c.attacker.name} can spend Adaptation stacks for more reduction against a damage type. Until the start of ${c.attacker.name}'s next turn.` });
  return `${esc(c.target.name)} gains <strong>Adaptive Skin</strong>: damage they take is reduced by <strong>${bold(c.bs, c.power)}</strong>${dtype ? `, but only ${esc(dtype)} damage (with one Adaptation stack's worth already in)` : ""}.${await gainOncePerAttack(c)}`;
};
MODES["mental-adaptation-dream:second-wind"] = async c => {
  const n = bold(c.bs, 5 * c.power), e = c.target.system.energy;
  const gain = Math.max(0, Math.min(n, (e?.max ?? 0) - (e?.value ?? 0)));
  if (gain) await setCond(c.target, { "system.energy.value": e.value + gain });
  return `${esc(c.target.name)} regains <strong>${gain}</strong> Energy.${await gainOncePerAttack(c)}${stacksOf(c.attacker).length >= 2 ? " You can spend 2 stacks to remove a condition (button below)." : ""}`;
};
ACT_PROVIDERS.push(async c => c.mode.id === "mental-adaptation-dream:second-wind" && stacksOf(c.attacker).length >= 2
  ? [{ id: "cleanse", label: "Second Wind: remove a condition", tip: "Spend 2 Adaptation stacks to remove one negative condition from the target", cost: "2 stacks", target: c.target.uuid, caster: c.attacker.uuid, enhanced: !!c.enhanced }] : []);
ACTS.cleanse = async (x, caster, target) => {
  const list = negativeConditions(target);
  if (!list.length) { ui.notifications.info(`${target.name} has no negative condition to remove.`); return false; }
  const out = await mental.pickChoice?.(caster, "Remove which condition?", list);
  if (!out) return false;
  if ((await spendStacks(caster, 2)) < 2) return false;
  if (out === "status:grappled") await setGrapple(target, null);          // the hold itself, not just its icon
  else if (out.startsWith("status:")) await requestGM("setStatus", { target: target.uuid, status: out.slice(7), active: false });
  else await setCond(target, { [`system.conditions.${out}`]: 0 });
  if (x.enhanced) await putSpellEffect(target, { kind: "wardOff", caster: caster.uuid, name: `Cleansed of ${out.replace("status:", "")}`, blocks: [out.replace("status:", "")], description: `${out.replace("status:", "")} can't be applied to them again until the start of ${caster.name}'s next turn.` });
  await post(caster, { title: `${esc(caster.name)} — Second Wind`, body: `<div class="fs-result">${esc(target.name)} is rid of <strong>${esc(out.replace("status:", ""))}</strong>${x.enhanced ? " (it can't be applied to them again until your next turn)" : ""}.</div>` });
  return true;
};
/** A missed Adaptation Manifest still gives its stack. */
MISS_AUTO.push(async c => (c.mode.wonder === ids.adapt && ["crescendo", "adaptive-skin", "second-wind"].some(k => c.mode.id.endsWith(`:${k}`)) ? await gainOncePerAttack(c) : ""));
/**
 * Instinct (Adaptation T2): up to 4 stacks of Adaptation are kept between turns for free. Memory (T4): any more that would be lost at the start of
 * your turn can be kept for your PON min each.
 */
BEFORE_CLEAR.push(async actor => {
  const all = stacksOf(actor);
  const free = tier(actor, ids.adapt) >= 2 ? INSTINCT_STACKS : 0;
  for (const [i, e] of all.entries()) if (i < free) await changeEffect(e, { "flags.flowstate.spellEffect.persistent": true });
  const have = all.slice(free);
  if (!have.length || tier(actor, ids.adapt) < 4 || !actor.isOwner) {
    return;
  }
  const cost = minOf(actor, "pon");
  const afford = Math.floor(energyHave(actor) / cost);
  if (afford < 1) { for (const e of have) await changeEffect(e, { "flags.flowstate.spellEffect.persistent": false }); return; }
  const ans = await askFor(actor, { title: "Memory", ok: "Keep", html: `<p>${have.length} Adaptation stack${have.length === 1 ? "" : "s"} would be lost. Keep how many for <strong>⚡ ${cost}</strong> each?</p><div class="fs-field"><label>Keep</label><input type="number" name="keep" value="0" min="0" max="${Math.min(have.length, afford)}"></div>` });
  const keep = Math.max(0, Math.min(have.length, afford, Math.floor(num(ans?.keep))));
  if (keep && !(await mental.pay(actor, { energy: cost * keep }, "Memory"))) return;
  for (const [i, e] of have.entries()) await changeEffect(e, { "flags.flowstate.spellEffect.persistent": i < keep });
});

/* -------------------------------------------- */
/*  Perfection (Nightmare)                      */
/* -------------------------------------------- */

for (const id of ["mental-perfection-nightmare:exact", "mental-perfection-nightmare:hone", "mental-perfection-nightmare:masterstroke"]) MISS_MODES.add(id);
MODES["mental-perfection-nightmare:exact"] = async c => {
  const pierce = c.enhanced ? bold((c.bs ?? 0) + (c.hit ? 1 : 0), 5 * c.power) : 0;
  const count = c.power;
  const r = await roll(`${count}d12`);
  rolled.push(r);
  const g = await guardOf(c);
  const { n, note: guardNote } = g.take(c.hit ? Math.floor(applyStacks(r.total, g.stacks + 1)) : Math.max(0, Math.floor(applyStacks(r.total, g.stacks)) - c.margin));
  const outcome = await damageOutcome(c.target, n, "physical", { archetype: "magic", pierce, parryItems: g.items });
  const res = await requestDamage(c.target, n, "physical", pierce, null, { wantResult: true, silent: true, archetype: "magic", parryItems: g.items, shroudCtx: { source: "type:physical", attacker: c.attacker.uuid } });
  g.done(res?.toHp ?? outcome.toHp);
  return `Exact ${c.hit ? "hits" : `misses by ${c.margin}`}: ${count}d12 = ${r.total} → <strong>${n}</strong>${guardNote} physical damage${c.hit ? " (Strengthened)" : ` (reduced by the ${c.margin} it missed by)`}${pierce ? `, Pierce ${pierce}` : ""}${res?.reduced ? ` (reduced by ${res.reduced})` : ""} (${res?.toHp ?? outcome.toHp} direct).`;
};
MODES["mental-perfection-nightmare:hone"] = async c => {
  for (const e of fx(c.target, "hone")) await changeEffect(e, null);                     // doesn't stack
  const bonus = bold((c.bs ?? 0) + (c.hit ? 0 : -1), c.power);
  await putSpellEffect(c.target, { kind: "hone", caster: c.attacker.uuid, name: `Hone (${c.enhanced ? "set to average" : `+${bonus}`})`, honeBonus: bonus, honeStr: !!c.hit, honeSet: !!c.enhanced, mode: c.mode.id,
    description: `${c.enhanced ? `Attack roll results are set to the die's average (rounded down) plus ${bonus}, up to the roll's maximum.` : `Attack roll results get +${bonus}, up to the roll's maximum.`}${c.hit ? " Damage rolls are Strengthened." : ""} Until the start of ${c.attacker.name}'s next turn.` });
  return `${esc(c.target.name)} is <strong>Honed</strong>${c.hit ? "" : " (it missed, so the bonus is Weakened)"}: attack roll results ${c.enhanced ? `are set to the average, +${bonus}` : `+${bonus}`} (up to the roll's maximum)${c.hit ? ", and their damage rolls are Strengthened" : ""}.`;
};
MODES["mental-perfection-nightmare:masterstroke"] = async c => {
  const type = ["physical", "heat", "cold", "radiation", "acid", "electric"].includes(c.choices.dtype) ? c.choices.dtype : "physical";
  const prideUsed = c.enhanced ? Math.min(fx(c.attacker, "pride").length, Math.max(0, Math.floor(num(c.choices.pride)))) : 0;
  const count = c.power * (1 + prideUsed);
  const r = await roll(`${count}d8`);
  rolled.push(r);
  const g = await guardOf(c);
  const { n, note: guardNote } = g.take(c.hit ? Math.floor(applyStacks(r.total, g.stacks)) : Math.max(0, Math.floor(applyStacks(r.total, g.stacks)) - c.margin));
  const outcome = await damageOutcome(c.target, n, type, { archetype: "magic", parryItems: g.items });
  const res = await requestDamage(c.target, n, type, 0, null, { wantResult: true, silent: true, archetype: "magic", parryItems: g.items, shroudCtx: { source: `type:${type}`, attacker: c.attacker.uuid } });
  for (const e of fx(c.attacker, "pride").slice(0, prideUsed)) await changeEffect(e, null);
  const direct = res?.toHp ?? outcome.toHp;
  g.done(direct);
  c.masterDirect = direct;
  return `Masterstroke ${c.hit ? "hits" : `misses by ${c.margin}`}: ${count}d8 = ${r.total} → <strong>${n}</strong>${guardNote} ${esc(type)} damage${c.hit ? "" : ` (reduced by ${c.margin})`}${res?.reduced ? ` (reduced by ${res.reduced})` : ""} (${direct} direct)${prideUsed ? `, ${prideUsed} Pride stack${prideUsed === 1 ? "" : "s"} spent` : ""}.${c.hit && direct > 0 ? " The direct damage reapplies to another target (button below)." : ""}`;
};
ACT_PROVIDERS.push(async c => c.mode.id === "mental-perfection-nightmare:masterstroke" && c.hit && c.masterDirect > 0
  ? [{ id: "masterReapply", label: "Masterstroke: reapply", tip: "The direct damage reapplies on another target within range that you can sense (no attack roll)", cost: "free", amount: c.masterDirect, dtype: ["physical", "heat", "cold", "radiation", "acid", "electric"].includes(c.choices.dtype) ? c.choices.dtype : "physical", target: c.target.uuid, caster: c.attacker.uuid, range: c.range }] : []);
MISS_PROVIDERS.push(async () => []);
ACTS.masterReapply = async (x, caster, target) => {
  const p = await mental.pickAnother(caster, { title: "Masterstroke: reapply the damage to", exclude: [target.uuid, caster.uuid] });
  if (!p) return false;
  await requestDamage(p, x.amount, x.dtype, 0, null, { silent: true, archetype: "magic" });
  await post(caster, { title: `${esc(caster.name)} — Masterstroke`, body: `<div class="fs-result">The direct damage reapplies: ${esc(p.name)} takes <strong>${x.amount}</strong> ${esc(x.dtype)}.</div>` });
  return true;
};
CHOICE_PROVIDERS.push((actor, modeId) => {
  const out = [];
  if (modeId === "mental-perfection-nightmare:masterstroke") out.push({ name: "dtype", label: "Damage type", options: { physical: "Physical", heat: "Heat", cold: "Cold", radiation: "Radiation", acid: "Acid", electric: "Electric" } }, { name: "pride", label: "Pride stacks to spend (Enhanced: +1d8 each)", number: true });
  if (modeId?.startsWith(`${ids.perf}:`) && tier(actor, ids.perf) >= 2) out.push({ name: "hubris", label: `Hubris (⚡ ${Math.floor(minOf(actor, "snap") / 2)}): all on hit, and a hit crits`, options: { no: "No", yes: "Yes" } });
  return out;
});
COST_PROVIDERS.push((actor, { mode, wonder, choices }) => {
  if (wonder.id !== ids.perf) return null;
  const hubris = choices.hubris === "yes" && tier(actor, ids.perf) >= 2;
  const pride = fx(actor, "pride").length;
  return { energy: hubris ? Math.floor(minOf(actor, "snap") / 2) : 0, net: pride, flags: hubris ? { hubris: true } : {}, notes: [...(hubris ? ["Hubris: the whole effect is on hit, and a hit crits (if the attack can crit)"] : []), ...(pride ? [`Pride ×${pride}: Advantage`] : [])] };
});
ON_CRIT.push(async c => {
  if (c.mode.wonder !== ids.perf) return "";
  let out = "";
  if (tier(c.attacker, ids.perf) >= 4 && livingTarget(c.target)) { await putSpellEffect(c.attacker, { kind: "pride", stack: true, caster: c.attacker.uuid, name: "Pride", description: "Each stack gives your Perfection Manifests Advantage on their attack rolls. Until the start of your next turn." }); out += `You gain a stack of <strong>Pride</strong> (${fx(c.attacker, "pride").length}).`; }
  return out;
});
/** Ego (Perfection Tenet): once per round, on a crit, regain 5 Energy. */
ACT_PROVIDERS.push(async c => {
  const tn = tenetFor(c.attacker, "mental-perfection-nightmare:ego");
  return tn && c.crit && !c.m.spread ? [{ tenet: true, id: "ego", label: "Ego", tip: `Once per round, on a crit: regain ${bold(c.bs ?? c.stacks ?? 0, 5 * tn.mult)} Energy`, cost: "once per round", mult: tn.mult, bstacks: c.bs ?? c.stacks ?? 0, caster: c.attacker.uuid, target: c.target.uuid }] : [];
});
ACTS.ego = async (x, caster) => {
  if (!(await tryOnce(caster, "ego"))) { ui.notifications.info("Ego: already used this round."); return false; }
  const e = caster.system.energy, amount = bold(x.bstacks, 5 * (x.mult ?? 1)), n = Math.min(amount, (e?.max ?? 0) - (e?.value ?? 0));
  if (n > 0) await setCond(caster, { "system.energy.value": e.value + n });
  await post(caster, { title: `${esc(caster.name)} — Ego`, body: `<div class="fs-result">${esc(caster.name)} regains <strong>${n}</strong> Energy${n < amount ? ` (${amount} before the maximum)` : ""}.</div>` });
  return true;
};
/** Hone: a creature that was Honed makes Strengthened damage rolls. */
export const damageStacks = attacker => fx(attacker, "hone").some(e => dataOf(e).honeStr) ? 1 : 0;

/* -------------------------------------------- */
/*  Rolls: Hone, Provoke, Tranquility             */
/* -------------------------------------------- */

/** An attack roll was made: Hone changes the result, Provoke is used up (and marks the attack as War-buffed), Tranquility may reroll it with Disadvantage. */
export async function onRollBuffs(ctx) {
  const { actor, type, roll: r, die, max } = ctx;
  const out = { notes: [], rolls: [] };
  if (type === "attack") {
    const hone = fx(actor, "hone")[0];
    if (hone) {
      const d = dataOf(hone), top = max ?? die;
      const was = r.total;
      const to = d.honeSet ? Math.min(top, Math.floor((top + 1) / 2) + d.honeBonus) : Math.min(top, r.total + d.honeBonus);
      try { r._total = to; } catch (e) { /* read-only */ }
      if (r.total !== to) Object.defineProperty(r, "total", { value: to, configurable: true });
      out.notes.push(`Hone: the attack roll ${d.honeSet ? "is set to" : "goes"} ${was} → <strong>${to}</strong>.`);
    }
    const pro = fx(actor, "provoke");
    if (!pro.length && actor.getFlag?.("flowstate", "warBuff")) await setActorFlag(actor, "warBuff", null);          // left by a Provoked attack that missed
    if (pro.length) {
      await setActorFlag(actor, "warBuff", { casters: pro.map(e => ({ caster: dataOf(e).caster, power: dataOf(e).power, bstacks: dataOf(e).bstacks ?? 0, mode: "mental-war-nightmare:provoke" })) });
      for (const e of pro) await changeEffect(e, null);
    }
    out.notes.push(...(await serenity(ctx)));
  }
  return out.notes.length ? out : null;
}

/* -------------------------------------------- */
/*  Damage dealt and taken                      */
/* -------------------------------------------- */

const dealDice = async (count, sides, label, notes, sign = 1, bstacks = 0) => { const r = await roll(`${count}d${sides}`); const total = bold(bstacks, r.total); const v = total * sign; notes.push(`${label}: ${sign > 0 ? "+" : "−"}${total} (${count}d${sides}${bstacks ? ` = ${r.total}` : ""})`); return v; };
const near100 = (a, target) => { const ta = attackerToken(a), tb = target ? attackerToken(target) : null; return !ta || !tb || !globalThis.canvas?.grid || tokenDistance(ta, tb) <= 100; };

/** Use up (or ask about) Absolution stacks on a creature for one instance of damage. Returns the reduction. */
async function absolve(holder, notes) {
  let cut = 0;
  for (const e of fx(holder, "absolution")) {
    const d = dataOf(e), caster = fromU(d.caster);
    const stacks = num(d.stacks);
    if (stacks <= 0) continue;
    let used = 1;
    if (d.enhanced && caster) {
      const ans = await askFor(caster, { react: "absolution", title: `${caster.name}: Absolution on ${holder.name}`, ok: "Consume", html: `<p>${esc(holder.name)} has <strong>${stacks}</strong> Absolution stack${stacks === 1 ? "" : "s"} and is about to deal or take damage. Consume how many (each reduces it by ${bold(d.bstacks, 5 * d.power)})?</p><div class="fs-field"><label>Stacks</label><input type="number" name="n" value="0" min="0" max="${stacks}"></div>` });
      used = Math.max(0, Math.min(stacks, Math.floor(num(ans?.n))));
    }
    if (!used) continue;
    const per = bold(d.bstacks, 5 * d.power);
    cut += per * used;
    notes.push(`Absolution on ${esc(holder.name)}: −${per * used} (${used} stack${used === 1 ? "" : "s"})`);
    if (stacks - used <= 0) await changeEffect(e, null); else await changeEffect(e, { "flags.flowstate.spellEffect.stacks": stacks - used, name: `Absolution (${stacks - used} stack${stacks - used === 1 ? "" : "s"})` });
  }
  return cut;
}

/** Damage dealt by `attacker` (if any) to `target` is changed by Wonder effects. Returns { amount, html }. */
export async function adjust({ attacker, target, amount, type, o = null, crit = false }) {
  if (amount <= 0) return { amount, html: "" };
  let n = amount;
  const notes = [], buffs = [];
  for (const f of DAMAGE_PROVIDERS) n = (await f({ attacker, target, n, type, notes })) ?? n;
  if (attacker) {
    // War: Warzone adds dice automatically; a Provoked attack was buffed too.
    // Every Warzone stack on them adds 1d10 (× Power) of the damage's type, and an Enhanced one adds its caster's Snappence min too; none is used up.
    for (const e of fx(attacker, "warzone")) {
      const d = dataOf(e);
      n += await dealDice(d.power, 10, "Warzone", notes, 1, d.bstacks);
      if (d.enhanced) { const wc = fromU(d.caster); const extra = wc ? minOf(wc, "snap") : 0; if (extra) { n += extra; notes.push(`Warzone (Enhanced): +${extra}`); } }
      buffs.push({ caster: d.caster, power: d.power, bstacks: d.bstacks ?? 0, mode: "mental-war-nightmare:warzone" });
    }
    const wb = attacker.getFlag?.("flowstate", "warBuff");
    if (wb) { buffs.push(...wb.casters); await setActorFlag(attacker, "warBuff", null); }
    // Empower (War Tenet): a War user within 100 ft may add 1d10 (of the damage's type).
    for (const a of actorsInPlay()) {
      const tn = tenetFor(a, "mental-war-nightmare:empower");
      if (!tn || !near100(a, target) || !mayHarm(a, target)) continue;           // a Nightmare: never on an ally's damage
      const again = onceUsed(a, "empower");
      if (!again || impulseHook.can(a)) {
        const ans = await askFor(a, { react: "empower", title: `${a.name}: Empower`, ok: "Empower", html: `<p>${esc(target.name)} is about to take <strong>${n}</strong> ${esc(type)} damage${attacker ? ` from ${esc(attacker.name)}` : ""}. Increase it by <strong>${tn.mult}d10</strong>?</p>` });
        if (ans && (!again || await impulseHook.use(a, "Empower"))) { await markUsed(a, "empower"); n += await dealDice(await mantraHook.offer(a, tn.mult, "Empower"), 10, "Empower", notes); buffs.push({ caster: a.uuid, power: tn.mult, mode: null }); }
      }
    }
    // Warmonger (War T2): buffed damage gets 1d12 more, for Energy.
    const casters = [...new Set(buffs.map(b => b.caster))].map(u => fromU(u)).filter(Boolean);
    for (const caster of casters) {
      if (tier(caster, ids.war) < 2) continue;
      const cost = Math.floor(minOf(caster, "snap") / 2);
      const buff = buffs.find(b => b.caster === caster.uuid);
      const power = buff?.power ?? 1;
      const ans = await askFor(caster, { react: "warmonger", title: `${caster.name}: Warmonger`, ok: `Warmonger (⚡ ${cost})`, html: `<p>${esc(attacker.name)}'s attack, buffed by your War Mode, deals <strong>${n}</strong> ${esc(type)} damage. Spend <strong>${cost}</strong> Energy to add <strong>${power}d12</strong>?</p>` });
      if (ans && (await mental.pay(caster, { energy: cost }, "Warmonger"))) n += await dealDice(power, 12, "Warmonger", notes, 1, buff?.bstacks ?? 0);
    }
    // Pacify (normal) lowers the damage its target deals; Absolution lowers it too.
    for (const e of fx(attacker, "pacify")) { const d = dataOf(e); if (d.dealtDice) n += await dealDice(d.dealtDice, 8, "Pacify", notes, -1, d.bstacks); }
    n -= await absolve(attacker, notes);
  }
  // ---- the one taking the damage
  for (const e of fx(target, "irradiated")) n += dataOf(e).extra;
  if (fx(target, "irradiated").length) notes.push(`Irradiated: +${fx(target, "irradiated").reduce((s, e) => s + dataOf(e).extra, 0)}`);
  for (const e of fx(target, "pacify")) { const d = dataOf(e); if (d.takenDice) n += await dealDice(d.takenDice, 8, "Pacify (Enhanced)", notes, -1, d.bstacks); }
  n -= await absolve(target, notes);
  const boughtBefore = fx(target, "skinType").filter(e => dataOf(e).dtype === type);          // read before this hit's purchases are added
  for (const e of fx(target, "skin")) {
    const d = dataOf(e);
    if (d.dtype && d.dtype !== type) continue;
    let cut = bold(d.bstacks, d.power);
    // Extra reduction: the caster may spend Adaptation stacks (1, then 2, then 3, ... times the Power) against this damage's type.
    const caster = fromU(d.caster);
    const have = caster ? stacksOf(caster).length : 0;
    if (caster && have > 0 && n - cut > 0) {
      const ans = await askFor(caster, { react: "adaptiveSkin", title: `${caster.name}: Adaptive Skin`, ok: "Adapt", html: `<p>${esc(target.name)} is about to take <strong>${n}</strong> ${esc(type)} damage. Spend Adaptation stacks (you have ${have}) for extra damage reduction against ${esc(type)} until your next turn: the first stack gives ${bold(d.bstacks, d.power)}, the next ${bold(d.bstacks, 2 * d.power)}, then ${bold(d.bstacks, 3 * d.power)}...${d.enhanced ? " (one stack's worth is already counted)" : ""}</p><div class="fs-field"><label>Stacks</label><input type="number" name="n" value="0" min="0" max="${have}"></div>` });
      const k = Math.max(0, Math.min(have, Math.floor(num(ans?.n))));
      if (k) {
        const total = bold(d.bstacks, (k + (d.enhanced ? 1 : 0)) * (k + (d.enhanced ? 1 : 0) + 1) / 2 * d.power);
        await spendStacks(caster, k);
        await putSpellEffect(target, { kind: "skinType", stack: true, caster: caster.uuid, name: `Adaptive Skin vs ${type} (−${total})`, dtype: type, dr: total, description: `Reduces ${type} damage by ${total} until the start of ${caster.name}'s next turn.` });
        cut += total; notes.push(`${k} Adaptation stack${k === 1 ? "" : "s"}: −${total} against ${esc(type)}`);
      }
    }
    n -= cut; notes.push(`Adaptive Skin: −${cut}`);
  }
  for (const e of boughtBefore) { const d = dataOf(e); n -= d.dr; notes.push(`Adaptive Skin (${esc(type)}, bought earlier): −${d.dr}`); }
  // Frozen (Enhanced Freeze): damage removes the Energy block and is doubly Strengthened.
  for (const e of fx(target, "freezeBlock")) if (dataOf(e).enhanced) { n = applyStacks(n, 2); notes.push("Frozen (Enhanced): the damage is doubly Strengthened and lifts the Energy block"); await changeEffect(e, null); }
  // Reactions of others: Dampen (Peace Tenet) lowers it, Guard redirects a chunk.
  for (const a of actorsInPlay()) {
    const tn = tenetFor(a, "mental-peace-dream:dampen");
    if (!tn || !near100(a, target) || n <= 0 || !mayHelp(a, target)) continue;       // a Dream: never to a foe's benefit
    const again = onceUsed(a, "dampen");
    if (again && !impulseHook.can(a)) continue;
    const ans = await askFor(a, { react: "dampen", title: `${a.name}: Dampen`, ok: "Dampen", html: `<p>${esc(target.name)} is about to take <strong>${n}</strong> ${esc(type)} damage. Reduce it by <strong>${tn.mult}d10</strong>?</p>` });
    if (ans && (!again || await impulseHook.use(a, "Dampen"))) { await markUsed(a, "dampen"); n += await dealDice(await mantraHook.offer(a, tn.mult, "Dampen"), 10, "Dampen", notes, -1); }
  }
  const guardAsked = new Set(), bondAsked = new Set();          // "consume up to one stack": each caster is asked once per instance of damage
  for (const e of fx(target, "guard")) {
    const d = dataOf(e), caster = fromU(d.caster);
    if (!caster || n <= 0 || caster.uuid === target.uuid || guardAsked.has(caster.uuid)) continue;
    guardAsked.add(caster.uuid);
    const cap = bold(d.bstacks, 15 * d.power);
    const ans = await askFor(caster, { react: "guard", title: `${caster.name}: Guard`, ok: "Redirect", html: `<p>${esc(target.name)} is about to take <strong>${n}</strong> ${esc(type)} damage. Consume a Guard stack to redirect up to <strong>${cap}</strong> of it to yourself${d.enhanced ? " (you take it at the start of your next turn)" : ""}?</p>` });
    if (!ans) continue;
    const moved = Math.min(cap, n);
    n -= moved;
    await changeEffect(e, null);
    if (d.enhanced) await putSpellEffect(caster, { kind: "guardDebt", stack: true, onTargetTurn: true, caster: caster.uuid, name: `Guard debt (${moved})`, amount: moved, dtype: type, description: `Takes ${moved} ${type} damage at the start of their next turn (redirected by Guard).` });
    else await requestDamage(caster, moved, type, 0, null, { silent: true, mentalDone: true });          // redirected damage isn't adjusted a second time
    notes.push(`Guard: ${moved} ${esc(type)} goes to ${esc(caster.name)}${d.enhanced ? " at the start of their next turn" : ""}`);
  }
  // Bloodbond (War T5): the one dealing damage carries a Bloodbond: duplicate part of it onto someone else.
  if (attacker) for (const e of fx(attacker, "bloodbond")) {
    const d = dataOf(e), caster = fromU(d.caster);
    if (!caster || n <= 0 || bondAsked.has(caster.uuid)) continue;
    const cap = bold(d.bstacks, 10 * d.power), take = Math.min(cap, n);
    const reach = d.range === "melee" ? caster.system.derived?.size?.melee ?? 5 : 100;
    const ct = attackerToken(caster);
    const cands = (globalThis.canvas?.tokens?.placeables ?? []).filter(t => t.actor && !notCreature(t.actor) && t.actor.uuid !== target.uuid && t.actor.uuid !== caster.uuid && (!ct || tokenDistance(ct, t) <= reach)).map(t => t.actor);
    if (!cands.length) continue;
    bondAsked.add(caster.uuid);
    const ans = await askFor(caster, { react: "bloodbond", title: `${caster.name}: Bloodbond`, ok: "Duplicate", html: `<p>${esc(attacker.name)} deals <strong>${n}</strong> ${esc(type)} damage while Bloodbonded. Duplicate up to <strong>${take}</strong> of it onto another target (a new attack roll)?</p><div class="fs-field"><label>Onto</label><select name="who">${cands.map(a => `<option value="${a.uuid}">${esc(a.name)}</option>`).join("")}</select></div>` });
    if (!ans?.who) continue;
    const victim = cands.find(a => a.uuid === ans.who);
    if (!victim) continue;
    if (!(d.enhanced && n > cap)) await changeEffect(e, null);
    notes.push(`Bloodbond: ${take} ${esc(type)} is duplicated onto ${esc(victim.name)} (attack roll).`);
    await mental.reflectStrike(caster, victim, take, type, "Bloodbond");
  }
  // Warpath (War T4): after buffed damage, the caster may carry the buffs to a recipient.
  if (attacker && buffs.length) {
    for (const caster of [...new Set(buffs.map(b => b.caster))].map(u => fromU(u)).filter(Boolean)) {
      if (tier(caster, ids.war) < 4 || isDeclined(caster, "warpath")) continue;
      const modes = [...new Set(buffs.filter(b => b.caster === caster.uuid && b.mode).map(b => b.mode))];
      if (!modes.length) continue;
      const power = buffs.find(b => b.caster === caster.uuid)?.power ?? 1;
      const act = { id: "warpath", label: "Warpath", tip: `Attack ${target.name} (no AP/RP): on a hit, apply ${modes.map(m => R.modeById(m)?.name).join(" and ")} to them`, cost: `⚡ ${minOf(caster, "snap")}`, caster: caster.uuid, target: target.uuid, modes, power };
      await post(caster, { title: `${esc(caster.name)} — Warpath`, body: actButtons([act]), flags: { flowstate: { mentalAct: { acts: [act] } } } });
    }
  }
  n = Math.max(0, n);
  return { amount: n, html: notes.length ? notes.map(note).join("") : "" };
}

/** Once-per-round without marking it yet (the prompt may be declined). */
const markUsed = (a, id) => markOnce(a, id);

/** Guard (Enhanced): damage redirected for later lands at the start of the Guard user's turn. */
TURN_START.push(async actor => {
  for (const e of fx(actor, "guardDebt")) {
    const d = dataOf(e);
    await changeEffect(e, null);
    await post(actor, { title: `${esc(actor.name)} — Guard`, body: `<div class="fs-result">${esc(actor.name)} takes the <strong>${d.amount}</strong> ${esc(d.dtype)} damage Guard redirected.</div>` });
    await requestDamage(actor, d.amount, d.dtype, 0, null, { silent: true, mentalDone: true });
  }
});

/** Second Wind (Enhanced): has this condition been warded off this creature until the caster's next turn? */
export const blocked = (actor, key) => fx(actor, "wardOff").some(e => (dataOf(e).blocks ?? []).includes(key));

/** Benediction (Peace T4): chosen in the Manifest dialog (Energy is paid before the roll); a miss refunds it. */
CHOICE_PROVIDERS.push((actor, modeId) => modeId?.startsWith(`${ids.peace}:`) && tier(actor, ids.peace) >= 4
  ? [{ name: "benediction", label: `Benediction (⚡ ${2 * minOf(actor, "pon")}): duplicate it if it hits`, options: { no: "No", yes: "Yes" } }] : []);
COST_PROVIDERS.push((actor, { wonder, choices }) => wonder.id === ids.peace && choices.benediction === "yes" && tier(actor, ids.peace) >= 4
  ? { energy: 2 * minOf(actor, "pon"), flags: { benediction: true }, notes: ["Benediction: it duplicates if it hits"] } : null);
MISS_PROVIDERS.push(async c => {
  if (c.mode.wonder !== ids.peace || !c.m.benediction) return [];
  // One refund per Manifest, and only when it hit nobody: with several targets the last one to be settled gives it, if the others all missed.
  const count = c.attackMessage?.getFlag?.("flowstate", "attack")?.targets?.length ?? 1;
  for (let i = 0; i < count && count > 1; i++) {
    if (i === c.index) continue;
    const d = findDefense(c.attackMessage.id, i)?.getFlag?.("flowstate", "defense");
    if (!d || d.result?.hit) return [];
  }
  const e = c.attacker.system.energy, back = Math.min(2 * minOf(c.attacker, "pon"), (e?.max ?? 0) - (e?.value ?? 0));
  if (back > 0) await setCond(c.attacker, { "system.energy.value": e.value + back });
  await post(c.attacker, { title: `${esc(c.attacker.name)} — Benediction`, body: `<div class="fs-notes">The Mode missed: Benediction's ${back} Energy is refunded.</div>` });
  return [];
});

/** Adapt (Adaptation Tenet): when you would Manifest, spend a stack to make that Manifest Strengthened (once per round). Returns the extra Strengthened stacks. */
export async function offerAdapt(actor) {
  if (!tenetFor(actor, "mental-adaptation-dream:adapt") || !stacksOf(actor).length) return 0;
  const again = onceUsed(actor, "adapt");
  if (again && !impulseHook.can(actor)) return 0;
  const yes = await DialogV2().confirm({ window: { title: "Adapt (Tenet)" }, rejectClose: false, content: `<p><strong>Adapt</strong>: spend one of your ${stacksOf(actor).length} Adaptation stack${stacksOf(actor).length === 1 ? "" : "s"} to make this Manifest Strengthened?</p><p class="hint">If not, it comes up again the next time you Manifest this round.</p>` });
  if (!yes || (again && !(await impulseHook.use(actor, "Adapt")))) return 0;
  await markOnce(actor, "adapt");
  await spendStacks(actor, 1);
  return (await mantraHook.offer(actor, 1, "Adapt")) > 1 ? 2 : 1;          // Mantra: a second Strengthened stack
}
