/**
 * Tier 2 spell effects (Heat, Cold, Radiation, Acid and their Combos): Ignite/Stain stacks, Energy removal, extra damage, chains,
 * Brand, Freeze, held melee spells, per-turn counters. The rules data is in spellfx.mjs; this file applies it.
 * actions.mjs calls in through `registerElemental()` (afterDamage / onHit / beforeApply).
 */
import * as fx from "./spellfx.mjs";
import {
  giveStacks, requestGM, requestDamage, damageOutcome, putSpellEffect, setActorFlag, pickSceneTarget, performAttack, attackerToken, spellEffects, spellForce, turnKey, registerElemental
} from "./actions.mjs";
import { applyStacks, igniteTotal, stainTotal, freezeStains, dropStacks, meltedPart } from "./rules.mjs";
import { DAMAGE_TYPES } from "./rules.mjs";
import { esc } from "./html.mjs";

const roll = async formula => new Roll(formula).evaluate();

/* -------------------------------------------- */
/*  Small helpers                               */
/* -------------------------------------------- */

/**
 * Per-turn counters on the caster: { key, list: [[uuid, n]] }, reset when the turn changes. A list, not an object keyed by uuid: Foundry reads the dots
 * of a uuid in a flag's key as nesting (so the count was never found again), and merges an object into last turn's (so old counts came back).
 */
const counter = (actor, name) => {
  const c = actor.getFlag?.("flowstate", name);
  return c && c.key === turnKey() ? Object.fromEntries(c.list ?? []) : {};
};
export const countFor = (actor, name, targetUuid) => counter(actor, name)[targetUuid] ?? 0;
async function bump(actor, name, targetUuid) {
  const t = counter(actor, name);
  t[targetUuid] = (t[targetUuid] ?? 0) + 1;
  await setActorFlag(actor, name, { key: turnKey(), list: Object.entries(t) });
}

/** Remove Energy from a creature. Returns { removed, remaining }. */
export async function removeEnergy(target, amount) {
  const have = target.system.energy?.value ?? 0;
  const removed = Math.min(have, Math.max(0, Math.floor(amount)));
  const data = { "system.energy.value": have - removed };
  if (removed) { if (target.isOwner) await target.update(data); else await requestGM("updateActor", { uuid: target.uuid, data }); }
  return { removed, remaining: have - removed };
}

/** Deal `amount` of a damage type through armor (an attack's damage), optionally ignoring armor. Returns the card lines. */
async function dealDamage(target, amount, type, { bypass = false, brandBy = false, opts = {} } = {}) {
  if (amount <= 0) return "";
  const outcome = await damageOutcome(target, amount, type, { bypass, ...opts });
  await requestDamage(target, amount, type, 0, null, { silent: true, bypass, brandBy, ...opts });
  return `<div class="fs-result fs-damage-taken">${esc(target.name)} takes ${amount} ${DAMAGE_TYPES[type] ?? type}</div><ul class="fs-list">${outcome.lines.map(l => `<li>${l}</li>`).join("")}</ul>`;
}

/* -------------------------------------------- */
/*  After a hit (spells with no damage)         */
/* -------------------------------------------- */

/**
 * Frostbite (Cold Mod): "this Spell removes an additional 1d12 Energy" (× Power per stack, scaled by the stacks). A Frost's own Energy removal takes it into its amount;
 * any other spell with the Mod (a held or no-damage one, Slam + Frost, a Stab + Frost that didn't crit...) removes it on its own here. Chill follows it as usual.
 */
async function frostbiteAlone({ attacker, target, m, power, stacks, html, rolls, chillDmgOpts }) {
  const r = await roll(`${m.frostbite * power}d12`); rolls.push(r);
  const fb = applyStacks(r.total, stacks);
  const rm = await removeEnergy(target, fb);
  html.push(`<div class="fs-result">Frostbite: ${esc(target.name)} loses <strong>${rm.removed} Energy</strong> (${m.frostbite * power}d12 = ${r.total}; ${rm.remaining} left).</div>`);
  if (m.chill) html.push(await dealDamage(target, applyStacks(fb, 1), "cold", { opts: chillDmgOpts }));
  return fb;
}

/** Freeze (Cold T4): the next time they'd restore Energy they restore less and take that much cold damage. */
async function freezeOn(caster, target, power, stacks) {
  const amount = applyStacks(3 * power, stacks);
  await putSpellEffect(target, { kind: "freeze", caster: caster.uuid, name: `Freeze (${amount})`, amount,
    description: `The next time they would restore Energy they restore ${amount} less and take that much cold damage.`, stack: true });
  return `<div class="fs-notes">Freeze: the next time ${esc(target.name)} restores Energy, ${amount} less and ${amount} cold damage.</div>`;
}

/**
 * A Hex Combo procs (afflictions.mjs, fireHex): the Ignite, Stains or Energy loss the other Core adds to the Hex, with that Core's Mods on them as on
 * a Spell that applies them itself: Ignition; Solidify, Melt, Catalyst; Frostbite, Chill, Freeze. `extra` is the Hex's ({ ignite | stain | energy:
 * [dice, sides] }), `mods` the Mods it carries, `stacks` the Strengthened/Weakened stacks it was cast with, `outcome` where its damage landed (the
 * stacks go on whatever was damaged). Damage dealt here comes from the Hex (it doesn't set off a Harm Hex).
 */
export async function hexExtras({ caster, target, extra = {}, mods: m = {}, power = 1, stacks = 0, outcome = null }) {
  const html = [], rolls = [], opts = { fromHex: true };
  const rolled = async ([n, sides]) => { const r = await roll(`${n}d${sides}`); rolls.push(r); return applyStacks(r.total, stacks); };
  const give = async (kind, amount, o = {}) => { const line = await giveStacks(target, kind, amount, { outcome, caster, ...o }); if (line) html.push(`<div class="fs-result">${line}</div>`); };
  if (extra.ignite) {
    const before = igniteTotal(target.system.conditions ?? {});          // Ignition goes by what they had as the Hex procs
    let amount = await rolled(extra.ignite);
    if (m.ignition && !before) amount *= fx.ignitionPlan(0).mult;
    await give("ignite", amount);
    if (m.ignition && !before) html.push(`<div class="fs-notes">Ignition: three times the Ignite on a target with none.</div>`);
    if (m.ignition && before > 0) html.push(...await igniteTrigger(target, opts));
  }
  if (extra.stain) {
    const amount = await rolled(extra.stain);
    await give(fx.stainKindFor("stain", m), amount, { melt: !!m.melt });
    if (caster) await trackStain(target, caster, amount);
    if (m.catalyst && caster) {
      const mine = Math.min(stainsFrom(target)[caster.uuid] ?? 0, stainTotal(target.system.conditions));
      const melt = mine > 0 ? (m.melt ? 1 : meltedPart(target.system.conditions, mine) / mine) : 0;
      if (mine > 0) { html.push(`<div class="fs-notes">Catalyst: ${mine} of your Stain stacks go off.</div>`); html.push(await dealDamage(target, mine, "acid", { opts: { ...opts, ...(melt ? { rend: { stacks: melt, label: "Melt" } } : {}) } })); }
    }
  }
  if (extra.energy) {
    const amount = await rolled(extra.energy);
    const rm = await removeEnergy(target, amount);
    html.push(`<div class="fs-result">${esc(target.name)} loses <strong>${rm.removed} Energy</strong> (${rm.remaining} left).</div>`);
    if (m.chill) html.push(await dealDamage(target, applyStacks(amount, 1), "cold", { opts }));          // Chill: that much cold damage, Strengthened, even with no Energy left
    if (m.frostbite) await frostbiteAlone({ attacker: caster, target, m, power, stacks, html, rolls, chillDmgOpts: opts });
    if (m.freeze && caster) html.push(await freezeOn(caster, target, power, stacks));
  }
  return { html, rolls };
}

/** Effects that fire on a hit: no-damage spells (Heat + Cold, Crushing + Acid, ...), Freeze, Heat + Crackle. */
export async function onHit(ctx) {
  const { attacker, target, o, entry, profile } = ctx;
  const sp = o.spell, m = sp.mods ?? {}, power = sp.power;
  const html = [], rolls = [];
  const stackBonus = (o.stacks ?? 0) + (ctx.result?.critStacks ?? 0);          // every Strengthened/Weakened stack scales the bolded numbers
  const dealt = sp.hold ? sp.holdRoll ?? 0 : 0;
  let stackAmount = 0, chain = null;
  const ignitedAtHit = igniteTotal(target.system.conditions ?? {});          // Ignition goes by what they had as the Spell hits
  let igniteGiven = 0;
  for (const e of profile.effects ?? []) {
    if (e.at !== "hit" && !sp.hold) continue;       // a held spell applies its usual effects with no damage dealt
    if (e.stack) {
      let amount;
      if (e.stack.crushAcid) amount = applyStacks(power, stackBonus) + 2 * Math.max(0, (entry?.total ?? 0) - (ctx.dodgeTotal ?? 0));          // only the bolded 1 Stain (× Power) scales, not the roll difference
      else {
        if (e.stack.dice) { const r = await roll(`${e.stack.dice[0] * power}d${e.stack.dice[1]}`); rolls.push(r); amount = r.total; }
        else amount = fx.amountSpec(e.stack, dealt, power);
        amount = applyStacks(amount, stackBonus);
      }
      if (e.stack.kind === "ignite" && m.ignition && !ignitedAtHit) amount *= fx.ignitionPlan(0).mult;          // Ignition: three times as many on a target with none
      const kind = fx.stainKindFor(e.stack.kind, m);
      if (kind === "ignite") igniteGiven += amount;
      stackAmount = amount;
      const line = await giveStacks(target, kind, amount, { first: e.stack.where === "first" || !!sp.hold, caster: attacker, melt: !!m.melt });
      if (line) html.push(`<div class="fs-result">${line}</div>`);
      if (kind === "stain" || kind === "solid") await trackStain(target, attacker, amount);
    }
    if (e.energy && sp.hold && !e.energy.sameAsStacks) {
      const r = await removeEnergy(target, applyStacks(fx.amountSpec(e.energy, dealt, power), stackBonus));
      html.push(`<div class="fs-result">${esc(target.name)} loses <strong>${r.removed} Energy</strong> (${r.remaining} left).</div>`);
    }
    if (e.chain && !profile.damage && !sp.hold) chain = { adv: e.chain.adv, force: !!e.chain.force };
    if (e.energy?.sameAsStacks) {
      const r = await removeEnergy(target, stackAmount);
      html.push(`<div class="fs-result">${esc(target.name)} loses <strong>${r.removed} Energy</strong>${r.remaining ? "" : " (none left)"}.</div>`);
    }
    if (e.freezeAll) {
      const c = target.system.conditions ?? {};
      const up = freezeStains(c, stackAmount);                 // the new Stains were just added; freeze every kind they had
      const total = stainTotal(c);
      const data = Object.fromEntries(Object.entries(up).map(([k, v]) => [`system.conditions.${k}`, k === "frozen" ? total : 0]));
      if (target.isOwner) await target.update(data); else await requestGM("updateActor", { uuid: target.uuid, data });
      html.push(`<div class="fs-result">${esc(target.name)}'s Stains freeze: <strong>${total} Frozen Stains</strong> (6 AP to remove, they drain Energy).</div>`);
    }
    if (e.heatRad) {
      const r = await roll(`${e.heatRad.dice[0] * power}d${e.heatRad.dice[1]}`);
      rolls.push(r);
      const st = applyStacks(r.total, stackBonus);
      await putSpellEffect(target, { kind: "heatRad", caster: attacker.uuid, name: `Static (${st} Ignite)`, amount: st,
        description: `Gets ${st} Ignite stacks whenever another target takes heat or radiation damage from ${attacker.name}'s spells, until the start of their next turn.` });
      html.push(`<div class="fs-result">${esc(target.name)} is charged: <strong>${st} Ignite</strong> whenever another target takes heat or radiation damage from your spells (until your next turn).</div>`);
    }
  }
  // Frostbite on a spell that deals no damage here (held, or a Combo with no damage): its extra Energy removal still happens.
  const hexCarries = profile.afflict?.kind === "hex";          // a Hex Combo: the Hex applies the other Core's Mods each time it procs (hexExtras)
  if (m.frostbite && !hexCarries && (sp.hold || !profile.damage)) await frostbiteAlone({ attacker, target, m, power, stacks: stackBonus, html, rolls, chillDmgOpts: undefined });
  // Freeze (Cold T4): the next time they'd restore Energy they restore less and take that much cold damage.
  if (m.freeze && !hexCarries) html.push(await freezeOn(attacker, target, power, stackBonus));
  // Ignition on a target that was already burning, for a Spell whose Ignite lands here (a held Flame, Flame + Frost): the stacks trigger, then burn out.
  if (m.ignition && ignitedAtHit > 0 && igniteGiven > 0 && (sp.hold || !profile.damage)) html.push(...await igniteTrigger(target));
  if (chain) html.push(chainRow(attacker, chain, sp.chain?.depth ?? 0));
  return { html: html.join(""), rolls, chain };
}

/**
 * A spell aimed straight at a worn or held object: its Ignite / Stain stacks go on that object (phase "hit": the ones a spell with no damage applies when
 * it lands; phase "damage": the ones that follow its damage, worked out from the damage the object took).
 */
export async function objectStacks({ o, attacker, target, item, dealt = 0, profile, phase = "damage", entryTotal = 0, dodgeTotal = 0, critStacks = 0 }) {
  const sp = o.spell, m = sp.mods ?? {}, power = sp.power;
  const html = [], rolls = [];
  for (const e of profile.effects ?? []) {
    if (!e.stack || (phase === "hit") !== (e.at === "hit")) continue;
    let amount;
    const st = (o.stacks ?? 0) + critStacks;
    if (e.stack.crushAcid) amount = applyStacks(power, st) + 2 * Math.max(0, entryTotal - dodgeTotal);
    else if (e.stack.dice) { const r = await roll(`${e.stack.dice[0] * power}d${e.stack.dice[1]}`); rolls.push(r); amount = applyStacks(r.total, st); }
    else amount = e.stack.per !== undefined ? fx.amountSpec(e.stack, dealt, power) : applyStacks(fx.amountSpec(e.stack, dealt, power), st);          // "that many" stacks go by damage already dealt (stacks included)
    const line = await giveStacks(target, fx.stainKindFor(e.stack.kind, m), amount, { item, caster: attacker, melt: !!m.melt });
    if (line) html.push(`<div class="fs-result">${line}</div>`);
  }
  return { html: html.join(""), rolls };
}

/* -------------------------------------------- */
/*  Before the damage is applied                */
/* -------------------------------------------- */

/** Brand (Heat T3): mark the target before the damage lands, so this spell's own heat damage triggers it. */
export async function beforeApply(ctx) {
  const { attacker, target, o, baseTotal } = ctx;
  const sp = o.spell, m = sp.mods ?? {};
  if (!m.brand) return "";
  await putSpellEffect(target, { kind: "brand", caster: attacker.uuid, name: `Brand (${baseTotal})`, amount: baseTotal,
    description: `Whenever they take heat damage that isn't from the Brand, they take ${baseTotal} more heat damage, until the start of the caster's next turn.` });
  return `<div class="fs-notes">Brand: ${esc(target.name)} is branded: heat damage that isn't from the Brand deals ${baseTotal} more heat until your next turn.</div>`;
}

/**
 * Heat damage on a creature carrying a Brand (any source but the Brand itself) adds the Brand's damage. Called from applyDamage.
 * Returns the extra amount (the caller applies it).
 */
export function brandExtra(actor, type, brandBy) {
  if (type !== "heat" || brandBy) return 0;
  return spellEffects(actor, "brand").reduce((n, e) => n + (Number(e.flags.flowstate.spellEffect.amount) || 0), 0);
}

/* -------------------------------------------- */
/*  After the damage                            */
/* -------------------------------------------- */

/** Stain stacks you applied (for Catalyst): [[casterUuid, n]] on the target (a list: a uuid can't be a flag's key, see `counter`). */
const stainsFrom = target => { const f = target.getFlag?.("flowstate", "stainFrom"); return Object.fromEntries(Array.isArray(f) ? f : []); };
async function trackStain(target, caster, amount) {
  const cur = stainsFrom(target);
  cur[caster.uuid] = (cur[caster.uuid] ?? 0) + amount;
  await setActorFlag(target, "stainFrom", Object.entries(cur));
}

/** Ignition on a burning target: every Ignite stack triggers as heat damage, then they are gone (Searing Stain counts as Ignite, so it goes too). */
async function igniteTrigger(target, opts = {}) {
  const total = igniteTotal(target.system.conditions);
  if (!(total > 0)) return [];
  const out = [`<div class="fs-notes">Ignition: ${total} Ignite stacks trigger, then burn out.</div>`, await dealDamage(target, total, "heat", { opts })];
  const gone = (target.system.conditions?.searing ?? 0) > 0 ? dropStacks(target.system.conditions, "searing") : {};          // Searing Stains burn out too, the Melted ones with them
  const clear = { "system.conditions.ignite": 0, ...Object.fromEntries(Object.entries(gone).map(([k, v]) => [`system.conditions.${k}`, v])) };
  if (target.isOwner) await target.update(clear); else await requestGM("updateActor", { uuid: target.uuid, data: clear });
  return out;
}

/**
 * Everything a Tier 2 spell does once its damage has landed.
 * ctx: { o, attacker, target, defense, outcome, dealt, type, profile, facts, baseTotal, setOutcomes }
 * Returns { html, rolls, kb, chain }.
 */
export async function afterDamage(ctx) {
  const { o, attacker, target, outcome, dealt, type, profile, facts } = ctx;
  const sp = o.spell, m = sp.mods ?? {}, power = sp.power;
  const html = [], rolls = [];
  const st = ctx.stacks ?? 0;                                                  // the damage's Strengthened/Weakened stacks scale the bolded numbers
  let kb = null, chain = null, frostbiteDone = false;
  const c0 = target.system.conditions ?? {};
  const ignitedBefore = igniteTotal(c0);
  const energyBefore = target.system.energy?.value ?? 0;
  const f = {
    ...facts, heatBefore: countFor(attacker, "heatDealt", target.uuid) > 0, energyZeroBefore: energyBefore <= 0,
    stainMore: false, energyZeroAfter: false
  };
  const ig = fx.ignitionPlan(ignitedBefore);
  const effects = profile.effects ?? [];
  let igniteGiven = 0;

  // How many stacks the spell itself would apply (Force + Glob compares against this).
  const stainEffect = effects.find(e => e.stack && (e.stack.kind === "stain"));
  const stainWould = stainEffect ? fx.amountSpec(stainEffect.stack, dealt, power) : 0;
  f.stainMore = stainTotal(c0) > stainWould;

  for (const e of effects) {
    if (e.at === "hit" || !fx.whenMet(e.when, f)) continue;
    if (e.stack) {
      let amount = fx.amountSpec(e.stack, dealt, power);
      if (e.stack.kind === "ignite" && m.ignition && ig.mult > 1) amount *= ig.mult;
      if (amount > 0) {
        const kind = fx.stainKindFor(e.stack.kind, m);
        if (kind === "ignite") igniteGiven += amount;
        const line = await giveStacks(target, kind, amount, { outcome: e.stack.where === "target" ? { toHp: 1, armorLoss: 0 } : outcome, caster: attacker, melt: !!m.melt });
        if (line) html.push(`<div class="fs-result">${line}</div>`);
        if (kind === "stain" || kind === "solid") await trackStain(target, attacker, amount);
      }
    }
    if (e.energy) {
      let amount = fx.amountSpec(e.energy, dealt, power);
      if (m.frostbite) { frostbiteDone = true; const r = await roll(`${m.frostbite * power}d12`); rolls.push(r); const fb = applyStacks(r.total, st); amount += fb; html.push(`<div class="fs-notes">Frostbite: +${fb} Energy removed (${m.frostbite * power}d12 = ${r.total})</div>`); }
      const r = await removeEnergy(target, amount);
      f.energyZeroAfter = r.remaining <= 0;
      html.push(`<div class="fs-result">${esc(target.name)} loses <strong>${r.removed} Energy</strong> (${r.remaining} left).</div>`);
      // Chill (Cold T3): anytime the spell would remove Energy (even with none left) they take that much cold damage, Strengthened.
      if (m.chill) html.push(await dealDamage(target, applyStacks(amount, 1), "cold", { opts: { shroudCtx: ctx.dmgOpts?.shroudCtx } }));
    }
    if (e.extra) {
      const amount = Math.floor(e.extra.per * dealt);
      html.push(`<div class="fs-notes">${esc(DAMAGE_TYPES[e.extra.type] ?? e.extra.type)} damage on top: ${amount}${e.extra.bypass ? " (ignores armor)" : ""}</div>`);
      html.push(await dealDamage(target, amount, e.extra.type, { bypass: !!e.extra.bypass }));
    }
    if (e.force) {
      const fr = await spellForce(attacker, target, o, ctx.defense.result, { n: e.force.n * power, sides: e.force.sides }, "Force", st);
      html.push(fr.html); rolls.push(...fr.rolls); kb = fr.push ?? kb;
    }
    if (e.dodgeDis) {
      await putSpellEffect(target, { kind: "dodgeDis", caster: attacker.uuid, name: "Dodge Disadvantage", description: "Disadvantage on their dodge rolls until the start of the caster's next turn." });
      html.push(`<div class="fs-notes">${esc(target.name)} has Disadvantage on their dodge rolls until the start of your next turn.</div>`);
    }
    if (e.scorch) {
      await putSpellEffect(target, { kind: "scorch", caster: attacker.uuid, name: `Scorch (${dealt})`, amount: dealt, stack: true,
        description: `Takes ${dealt} heat damage every time they fail a dodge roll, until the start of the caster's next turn.` });
      html.push(`<div class="fs-notes">Scorch: ${esc(target.name)} takes ${dealt} heat damage again every time they fail a dodge roll until your next turn.</div>`);
    }
    if (e.chain && !(e.chain.needsEnergyZero && !f.energyZeroAfter && !f.energyZeroBefore)) chain = { adv: e.chain.adv, force: !!e.chain.force };
  }

  // Frostbite on a damaging spell whose own effects removed no Energy (Slam + Frost, a Stab + Frost that didn't crit): it removes its extra Energy by itself.
  if (m.frostbite && !frostbiteDone && !sp.hold) await frostbiteAlone({ attacker, target, m, power, stacks: st, html, rolls, chillDmgOpts: { shroudCtx: ctx.dmgOpts?.shroudCtx } });

  // Ignition (Heat T2) on a target with no Ignite, when this cast applied none of its own (a Slam + Flame, a Stab + Flame that didn't crit): it applies
  // Ignite equal to double the damage dealt instead.
  if (m.ignition && !ig.trigger && !igniteGiven && dealt > 0 && !effects.some(e => e.at === "hit" && e.stack?.kind === "ignite")) {
    const line = await giveStacks(target, "ignite", 2 * dealt, { outcome, caster: attacker });
    if (line) html.push(`<div class="fs-result">Ignition (the Spell applies no Ignite of its own: double the damage dealt): ${line}</div>`);
  }
  // Ignition on a target that already had Ignite: it is triggered once everything else is done, then they lose all of their Ignite stacks.
  if (m.ignition && ig.trigger) html.push(...await igniteTrigger(target));
  // Catalyst (Acid T5): the Stains you applied to them deal their damage now.
  if (m.catalyst) {
    const mine = Math.min(stainsFrom(target)[attacker.uuid] ?? 0, stainTotal(target.system.conditions));
    // Melt: the Stains' damage to objects is Strengthened: all of it when this Spell has Melt, else the Melted share of those Stains.
    const melt = mine > 0 ? (m.melt ? 1 : meltedPart(target.system.conditions, mine) / mine) : 0;
    if (mine > 0) { html.push(`<div class="fs-notes">Catalyst: ${mine} of your Stain stacks go off.</div>`); html.push(await dealDamage(target, mine, "acid", { opts: melt ? { rend: { stacks: melt, label: "Melt" } } : {} })); }
  }
  // Lightning Rod (Radiation T3): the primary target takes 1d10 radiation whenever another target takes damage from this spell.
  if (m["lightning rod"] && sp.chain?.primary && sp.chain.primary !== target.uuid) {
    const primary = await fromUuid(sp.chain.primary);
    if (primary) { const r = await roll(`${power}d10`); rolls.push(r); const lr = applyStacks(r.total, st); html.push(`<div class="fs-notes">Lightning Rod: ${esc(primary.name)} takes ${lr} radiation.</div>`); html.push(await dealDamage(primary, lr, "radiation")); }
  }
  // Per-turn counters (Cook, Electrify) and Heat + Crackle's static.
  if (type === "heat") await bump(attacker, "heatDealt", target.uuid);
  // Electrify counts only damage that Crackle (or a Combo with it) does.
  if (sp.cores.includes("magic-radiation:crackle")) await bump(attacker, "crackleHit", target.uuid);
  if (type === "heat" || type === "radiation") await staticOthers(attacker, target, html);
  return { html: html.join(""), rolls, kb, chain };
}

/** Heat + Crackle: any other target carrying the static gets Ignite when this target takes heat or radiation damage from your spells. */
async function staticOthers(attacker, damaged, html) {
  const seen = new Set();
  const actors = [...(globalThis.game?.actors ?? [])];
  for (const t of globalThis.canvas?.tokens?.placeables ?? []) if (!t.document.actorLink && t.actor) actors.push(t.actor);
  for (const a of actors) {
    if (a.uuid === damaged.uuid || seen.has(a.uuid)) continue;
    seen.add(a.uuid);
    for (const e of spellEffects(a, "heatRad")) {
      if (e.flags.flowstate.spellEffect.caster !== attacker.uuid) continue;
      const line = await giveStacks(a, "ignite", e.flags.flowstate.spellEffect.amount, { first: true, caster: attacker });
      if (line) html.push(`<div class="fs-notes">Static: ${line}</div>`);
    }
  }
}

/* -------------------------------------------- */
/*  Chains (Crackle and friends)                */
/* -------------------------------------------- */

/** The chain button's row for a damage card. `chain` = { adv, force }, `depth` = how many jumps so far. */
export function chainRow(attacker, chain, depth) {
  if (!chain) return "";
  const label = chain.adv < 0 ? `Chain (${depth + 1} Disadvantage)` : chain.adv > 0 ? "Chain (Advantage)" : "Chain";
  return `<div class="fs-brawl-row fs-chain-row" data-role="attacker" data-owner="${attacker.uuid}">
    <button type="button" class="fs-chain" data-tooltip="Chain to another target in range that this chain hasn't touched yet"><i class="fa-solid fa-bolt"></i> ${label}</button></div>`;
}

/**
 * Jump the spell to a new target: the same spell, a new attack roll with the chain's Advantage/Disadvantage, nobody twice.
 * `message` is the damage card that offered the chain.
 */
export async function chainNext(message, preset = null) {
  const dm = message.getFlag("flowstate", "damage"), df = message.getFlag("flowstate", "defense"), ch = message.getFlag("flowstate", "chain");
  if (!(dm || df) || !ch) return;
  const key = `${message.id}:chain`;
  if (globalThis.game.messages.find(m => m.getFlag("flowstate", "attack")?.opts?.shroudCounterOf === key)) return ui.notifications.info("Already chained.");
  const attackerUuid = dm?.attacker ?? df.attacker, targetUuid = dm?.target ?? df.target;
  const attackMessageId = df ? df.attackMessage : globalThis.game.messages.get(dm.defenseMessage)?.getFlag("flowstate", "defense")?.attackMessage;
  const attacker = await fromUuid(attackerUuid);
  if (!attacker?.isOwner) return ui.notifications.warn("Only the caster can chain it.");
  const o = globalThis.game.messages.get(attackMessageId)?.getFlag("flowstate", "attack")?.opts;
  if (!o) return;
  const picked = await pickSceneTarget(attacker, { title: "Chain to", within: 200, anchors: [attackerToken(attacker)], exclude: [...(ch.affected ?? []), attacker.uuid], preset });
  if (!picked) return;
  const depth = (ch.depth ?? 0) + 1;
  const net = ch.adv < 0 ? -depth : ch.adv > 0 ? 1 : 0;
  const sp = { ...o.spell, exploit: null, telegraph: null, ritualOf: null, chain: { affected: [...(ch.affected ?? []), picked.uuid], depth, primary: ch.primary ?? targetUuid, adv: ch.adv, force: ch.force } };
  return performAttack(attacker, { ...o, net, notes: [ch.adv < 0 ? `Chain: ${depth} Disadvantage` : ch.adv > 0 ? "Chain: Advantage" : "Chain"], targetActors: [picked], spell: sp, shroudCounterOf: key, followups: [] });
}

/* -------------------------------------------- */
/*  Wiring                                      */
/* -------------------------------------------- */

registerElemental({ onHit, afterDamage, beforeApply, objectStacks, brandExtra, chainRow, countFor, removeEnergy, chainNext });
