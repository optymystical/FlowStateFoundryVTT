/**
 * Mental (Mental Stage 1 doc): Manifesting Wonder Modes, Alignment, Icons and their Wards, Psion Arts and Willpower Arts.
 * Pure numbers live in mental-rules.mjs. actions.mjs calls in through `registerMental()`:
 *   onResolve   after a Manifest or Ward attack is answered (the Mode's text, or the Ward's effect),
 *   negate      before damage is applied (Nightmare Wards that spend RP to negate damage),
 *   turnStart   Alignment returns to Neutral, Far Sight / Aura Sight lapse.
 * What each Wonder's Modes do (Life, Death, ...) is added Wonder by Wonder: until then a Manifest rolls its attack, pays its costs and the
 * card shows the Mode's numbers worked out for your Wonder Power for the GM to resolve.
 */
import {
  post, requestGM, putSpellEffect, performAttack, spendPoints, spendEnergy, setActorFlag, checkRange, attackerToken, inActiveCombat, helpless, rollCheck, turnKey, registerMental, spellEffects, pickSceneTarget, setGrapple, requestDamage, changeEffect, tokenDistance, attackGuard, guardRows, dodgeNetKnown
} from "./actions.mjs";
import * as self from "./mental.mjs";
import * as bestiary from "./bestiary.mjs";
import * as wonders from "./wonders.mjs";
import * as charges from "./charges.mjs";
import * as wondersB from "./wonders-b.mjs";
import * as wondersC from "./wonders-c.mjs";
import * as wondersD from "./wonders-d.mjs";
import * as wondersE from "./wonders-e.mjs";
import * as wondersF from "./wonders-f.mjs";
import * as wondersG from "./wonders-g.mjs";
import * as esoteric from "./esoteric.mjs";
import * as forging from "./forging.mjs";
import * as ponderance from "./ponderance.mjs";
import * as snappence from "./snappence.mjs";
import * as concentration from "./concentration.mjs";
import * as ab from "./abilities.mjs";
import * as areas from "./areas.mjs";
import * as R from "./mental-rules.mjs";
import { tierOf } from "./skills.mjs";
import { isDeclined } from "./reactions.mjs";
import { damageCategories, WEAPON_TYPES } from "./martial.mjs";
import { poolFormula, resolveAttack, DAMAGE_TYPES, applyStacks } from "./rules.mjs";
import { notCreature } from "./kinds.mjs";
import { esc, DialogV2, formValues, dialogHead } from "./html.mjs";
import { energyHave } from "./consumables-rules.mjs";

const eff = (actor, k) => actor.system.derived?.effective?.[k]?.value ?? 0;
const minOf = (actor, k) => ab.statMinOf(actor, k);
const trees = actor => actor.system.trees ?? {};
const theory = actor => R.theoryTier(trees(actor));
const willTier = actor => tierOf(trees(actor), "mental-willpower-arts");
const psionTier = actor => tierOf(trees(actor), "mental-psion-arts");
const mind = actor => eff(actor, "pon") + eff(actor, "snap") + eff(actor, "will");

/* -------------------------------------------- */
/*  Alignment                                   */
/* -------------------------------------------- */

const alignmentOf = actor => R.alignmentState(actor?.getFlag?.("flowstate", "alignment"));
const setAlignment = (actor, state) => {
  const st = R.alignmentState(state);
  return setActorFlag(actor, "alignment", st.level ? st : null);
};

/** Pay AP / RP / energy together, checking all of it first so nothing is half spent. Returns false (with a warning) if the actor can't afford it. */
export async function pay(actor, { ap = 0, rp = 0, energy = 0 }, what) {
  if (inActiveCombat(actor)) {
    const s = actor.system;
    if (s.ap.value < ap) { ui.notifications.warn(`${actor.name} needs ${ap} AP for ${what} but has ${s.ap.value}.`); return false; }
    if (s.rp.value < rp) { ui.notifications.warn(`${actor.name} needs ${rp} RP for ${what} but has ${s.rp.value}.`); return false; }
    if (energyHave(actor) < energy) { ui.notifications.warn(`${actor.name} needs ${energy} Energy for ${what} but has ${s.energy.value}.`); return false; }
  }
  // Paying for someone else's character (a charge's caster answering on another client): the GM applies it.
  if (!actor.isOwner) {
    if (!inActiveCombat(actor)) return true;
    const s = actor.system;
    await requestGM("updateActor", { uuid: actor.uuid, data: { ...(ap ? { "system.ap.value": s.ap.value - ap } : {}), ...(rp ? { "system.rp.value": s.rp.value - rp } : {}), ...(energy ? { "system.energy.value": s.energy.value - energy } : {}) } });
    return true;
  }
  if (ap && !(await spendPoints(actor, "ap", ap, what))) return false;
  if (rp && !(await spendPoints(actor, "rp", rp, what))) return false;
  if (energy && !(await spendEnergy(actor, energy, what))) return false;
  return true;
}

/**
 * Set your Alignment: a 1 hour activity (so never in combat). Choose Dream or Nightmare and how far to go (1 to 4, each point costs 20% speed),
 * or Neutral. Going further keeps everything before it.
 */
export async function setAlignmentActivity(actor) {
  // Awakened Mind (Smoblin T0): a 10 minute activity instead of an hour. Light Step (Smoblin T2): 10% speed a point instead of 20%.
  const smoblin = actor.system?.abc?.ancestry === "smoblin", lightStep = (Number(actor.system?.trees?.["ancestry-smoblin-tree"]) || 0) >= 2;
  const activity = smoblin ? "10 minute" : "1 hour";
  if (inActiveCombat(actor)) return ui.notifications.warn(`Changing your Alignment takes a ${activity} activity, so it can't be done in combat.`);
  const cur = alignmentOf(actor);
  const maxDepth = R.maxAlignment(theory(actor));
  const out = await DialogV2().prompt({
    window: { title: `Alignment: ${actor.name}` },
    content: `<div class="fs-cast"><p class="hint">A ${activity} activity${smoblin ? " (Awakened Mind)" : ""}. Each point of Alignment lowers your speed by ${lightStep ? R.ALIGN_SPEED_PCT / 2 : R.ALIGN_SPEED_PCT}%${lightStep ? " (Light Step)" : ""}.</p>
      <div class="fs-field"><label>Alignment</label><select name="kind">${Object.entries(R.ALIGNMENTS).map(([k, l]) => `<option value="${k}" ${cur.kind === k ? "selected" : ""}>${l}</option>`).join("")}</select></div>
      <div class="fs-field"><label>How far (1 to ${maxDepth}${maxDepth < R.MAX_ALIGNMENT ? "; Deepening, Mental Tier 3, unlocks 3 and 4" : ""})</label><input type="number" name="level" min="0" max="${maxDepth}" step="1" value="${Math.min(maxDepth, cur.level || 1)}"></div>
      <p class="hint">1: your Form's Ward has Advantage on its attack rolls. 2: its bolded effect is Strengthened. 3 (Deepening): Ward attacks come from half stealth, 1 AP less each turn. 4 (Deepening): the Ward hits regardless of the roll, 2 AP less each turn.</p></div>`,
    ok: { label: "Set", callback: (event, button) => formValues(button.form) }, rejectClose: false });
  if (!out) return;
  const st = R.alignmentState({ kind: out.kind, level: Math.min(maxDepth, Number(out.level)) });
  await setAlignment(actor, st);
  await post(actor, { title: `${esc(actor.name)} — Alignment`, body: `<div class="fs-result">${esc(actor.name)} sets their Alignment to <strong>${esc(R.alignmentLabel(st))}</strong>. ${esc(R.alignmentBlurb(st))}</div>` });
}

/** Fluidity (Mental T4): swap your Alignment between Dream and Nightmare for energy equal to half your Skill Points times your current Alignment number. */
export async function fluidity(actor) {
  if (helpless(actor)) return ui.notifications.warn(`${actor.name} can't act.`);
  if (theory(actor) < 4) return ui.notifications.warn("Fluidity is a Mental Theory Tier 4 ability.");
  const cur = alignmentOf(actor);
  if (cur.level <= 0) return ui.notifications.warn("Fluidity swaps an Alignment you already have; you are Neutral.");
  const cost = R.fluidityCost(cur, actor.system.skillPoints ?? 0);
  const other = cur.kind === "dream" ? "nightmare" : "dream";
  if (!(await pay(actor, { energy: cost }, "Fluidity"))) return;
  await setAlignment(actor, { kind: other, level: cur.level });
  return post(actor, { title: `${esc(actor.name)} — Fluidity`, body: `<div class="fs-result">${esc(actor.name)} swaps to <strong>${esc(R.alignmentLabel({ kind: other, level: cur.level }))}</strong> (${cost} Energy).</div>` });
}

/* -------------------------------------------- */
/*  Manifesting                                 */
/* -------------------------------------------- */

/** What the Manifest dialog needs: known Modes grouped by Wonder, the Icon, Far Sight and Aura Sight. */
export function manifestContext(actor) {
  // A Wonder whose Scaling Stat is under 10 has no Power and can't be Manifested (one a Background gave, say): listed, but not picked.
  const wonders = R.knownWonders(trees(actor)).filter(w => w.modes.length).map(w => ({ ...w, usable: R.wonderPower(eff(actor, R.KINDS[w.kind].stat)) >= 1 }));
  const flags = actor.getFlag?.("flowstate", "psion") ?? {};
  return { actor, wonders, theory: theory(actor), icon: actor.system.icon ?? null, alignment: alignmentOf(actor), farSight: !!flags.farSight, auraSight: !!flags.auraSight, will: willTier(actor),
    patron: actor.getFlag?.("flowstate", "patron") ?? null, wobs: null, reflex: null, ponder: ponderance.ponderTier(actor) };
}

/** Everything about a Manifest worked out from the dialog values (also used for the live preview). */
/** Extra choices a Mode asks for when it's Manifested (and Kinetic Focus for Beyond's attacks). */
export function modeChoices(actor, modeId) {
  const out = [];
  const P = Math.max(1, R.wonderPower(eff(actor, R.KINDS[R.wonderById(R.modeById(modeId)?.wonder)?.kind ?? "dream"].stat)));          // the Wonder's Power: what +1 / −1 is worth
  if (modeId === "mental-below-nightmare:burden") out.push({ name: "dis", label: "Two Disadvantages", options: { attack: "Both on their attack rolls", dodge: "Both on their dodge rolls", split: "One on each" } });
  if (["mental-order-dream:decree", "mental-order-dream:mandate"].includes(modeId)) out.push({ name: "sign", label: "Plus or minus", options: { plus: `+${P} (plus)`, minus: `−${P} (minus)` } });
  if (["mental-chaos-nightmare:fracture", "mental-chaos-nightmare:larceny"].includes(modeId)) out.push({ name: "size", label: "Die size", options: { up: "Increased", down: "Decreased" } });
  if (["mental-beyond-dream:herald", "mental-beyond-dream:ascend"].includes(modeId) && tierOf(trees(actor), "mental-beyond-dream") >= 4)
    out.push({ name: "kinetic", label: `Kinetic Focus (⚡ ${Math.floor(minOf(actor, "pon") / 2)} each: +1 Advantage)`, number: true });
  for (const f of wonders.CHOICE_PROVIDERS) out.push(...(f(actor, modeId) ?? []));
  return out;
}
const choiceValues = v => Object.fromEntries(Object.entries(v ?? {}).filter(([k]) => k.startsWith("choice:")).map(([k, val]) => [k.slice(7), val]));
/** A choice's label "Name (cost): what it does" as the name with its description under it. */
const choiceLabel = text => {
  const m = String(text).match(/^([^:]{1,60}):\s+(.+)$/);
  return m ? `${esc(m[1])}<small>${esc(m[2])}</small>` : esc(text);
};
const choicesHTML = (actor, modeId, v) => {
  const list = modeChoices(actor, modeId);
  if (!list.length) return "";
  const mode = R.modeById(modeId);
  return dialogHead(`${mode?.name ?? "Mode"} choices`) + list.map(c => c.number
    ? `<div class="fs-field"><label>${choiceLabel(c.label)}</label><input type="number" name="choice:${c.name}" value="${Number(v[`choice:${c.name}`]) || 0}" min="0" step="1"></div>`
    : `<div class="fs-field"><label>${choiceLabel(c.label)}</label><select name="choice:${c.name}">${Object.entries(c.options).map(([k, l]) => `<option value="${k}" ${v[`choice:${c.name}`] === k ? "selected" : ""}>${esc(l)}</option>`).join("")}</select></div>`).join("");
};;

function manifestPlan(actor, ctx, v, { free = false } = {}) {
  const wobs = ctx.wobs ?? null;
  const mode = R.modeById(v.mode);
  const wonder = mode ? R.wonderById(mode.wonder) : null;
  if (!mode || !wonder || !ctx.wonders.some(w => w.modes.some(m => m.id === mode.id))) return { ok: false, errors: ["Pick a Mode you know."] };
  const kind = R.KINDS[wonder.kind];
  const stat = eff(actor, kind.stat);
  const check = R.manifestCheck(wonder, stat);
  const range = R.RANGES[v.range] ? v.range : "ranged";
  const enhanceCost = minOf(actor, kind.stat);
  // Will of Body and Spirit: the Range must cost what the attack did; an RP attack needs Burst. Patron: its Wonder's Enhance and Burst energy is free.
  const patronFree = ctx.theory >= 5 && ctx.patron === wonder.id;
  const burst = ctx.reflex ? false : wobs ? !!wobs.rp : !!v.burst && ctx.theory >= 1;
  // Trance on yourself with a hostile Mode: that Mode is Enhanced for free while the Trance lasts (Burst still costs).
  const selfTrance = spellEffects(actor, "trance").some(e => e.flags.flowstate.spellEffect.selfFree && e.flags.flowstate.spellEffect.mode === mode.id);
  const cost = R.manifestCost({ range, enhance: !!v.enhance, burst, enhanceCost, free, waive: { ap: !!wobs?.ap, rp: !!wobs?.rp, energy: patronFree }, freeEnhance: selfTrance });
  // Reflex (Snappence Arts T1): RP equal to the Range's AP cost and half the Scaling Stat min in Energy (Afterimage waives both); the Manifest is Weakened unless against your Fixation.
  const rf = ctx.reflex;
  if (rf) {
    cost.ap = 0; cost.burst = false;
    cost.rp = rf.afterimage ? 0 : R.RANGES[range].ap;
    cost.energy = (v.enhance && !selfTrance && !patronFree ? enhanceCost : 0) + (rf.afterimage ? 0 : Math.floor(enhanceCost / 2));
  }
  const choices = choiceValues(v);
  // Premeditate (Ponderance Arts T1): store the Wonder instead of applying it, for your Scaling Stat min in Energy.
  const premeditate = !!v.premeditate && ctx.ponder >= 1 && !free;
  const kinetic = Math.max(0, Math.floor(Number(choices.kinetic) || 0));
  if (kinetic && !free) cost.energy += kinetic * Math.floor(minOf(actor, "pon") / 2);
  if (premeditate) cost.energy += enhanceCost;
  const align = ctx.alignment;
  // Wonder-specific costs and bonuses (Fusion, Hubris, Pride, Adapt, ...).
  const extras = wonders.COST_PROVIDERS.map(f => f(actor, { mode, wonder, choices, free })).filter(Boolean);
  for (const x of extras) if (!free) cost.energy += x.energy ?? 0;
  const extraNet = extras.reduce((n, x) => n + (x.net ?? 0), 0), extraStacks = extras.reduce((n, x) => n + (x.stacks ?? 0), 0);
  const net = kinetic + extraNet;          // (Melee no longer gives the attack roll Disadvantage: the doc's update)
  const power = check.power;
  const text = R.scaleMentalText(v.enhance ? `${mode.base} Enhanced: ${mode.enhanced || "(no extra effect)"}` : mode.base, power, mode.name);
  const errors = check.ok ? [] : [check.reason];
  if (v.burst && ctx.theory < 1) errors.push("Burst needs Mental Theory Tier 1.");
  if (wobs && R.RANGES[range].ap !== (wobs.ap || wobs.rp)) errors.push(`Will of Body and Spirit: the Range has to cost ${wobs.ap || wobs.rp} ${wobs.ap ? "AP" : "RP"}, like your attack.`);
  return { ok: errors.length === 0, errors, mode, wonder, kind: wonder.kind, power, stat, enhanceCost, cost, range, enhance: !!v.enhance, burst, net, choices, kinetic,
    alignStacks: rf?.weak ? -1 : 0, reflex: rf, text, alignment: align, patronFree, wobs, premeditate,
    extraStacks, extraNotes: [...(selfTrance && v.enhance ? [`Trance: ${mode.name} is Enhanced for free`] : []), ...extras.flatMap(x => x.notes ?? [])], extraAfter: extras.map(x => x.after).filter(Boolean), extraFlags: Object.assign({}, ...extras.map(x => x.flags ?? {})) };
}

const costText = c => [c.ap ? `${c.ap} AP` : "", c.rp ? `${c.rp} RP` : "", c.energy ? `${c.energy} Energy` : ""].filter(Boolean).join(" + ") || "free";

function previewHTML(plan) {
  if (!plan.ok) return `<p class="fs-warn">${plan.errors.map(esc).join(" ")}</p>`;
  return `<div class="fs-cast-sum"><div><strong>${esc(plan.mode.name)}</strong> <small>(${esc(plan.wonder.name)}, ${R.KINDS[plan.kind].label})</small>: ${esc(plan.text)}</div>
    <div><strong>${costText(plan.cost)}</strong> · Wonder Power ×${plan.power} <small>(${R.KINDS[plan.kind].statLabel} ${plan.stat})</small>${plan.patronFree ? " · Patron: Enhance and Burst energy is free" : ""}${plan.wobs ? " · Will of Body and Spirit: no AP/RP of its own" : ""}</div></div>`;
}

function dialogHTML(ctx, v, plan) {
  const modes = ctx.wonders.map(w => `<optgroup label="${esc(w.name)} (${R.KINDS[w.kind].label})${w.usable === false ? ` — needs ${R.KINDS[w.kind].statLabel} 10` : ""}">${w.modes.map(m => `<option value="${esc(m.id)}" ${v.mode === m.id ? "selected" : ""} ${w.usable === false ? "disabled" : ""}>${esc(m.name)}</option>`).join("")}</optgroup>`).join("");
  const ranges = Object.entries(R.RANGES).filter(([, r]) => !ctx.wobs || r.ap === (ctx.wobs.ap || ctx.wobs.rp)).map(([k, r]) => `<option value="${k}" ${v.range === k ? "selected" : ""}>${r.label} (${r.ap} AP): ${esc(r.text)}</option>`).join("");
  return `<div class="fs-cast">
    ${dialogHead("Mode")}
    <div class="fs-field"><label>Mode</label><select name="mode">${modes}</select></div>
    <div class="fs-field"><label>Range</label><select name="range">${ranges}</select></div>
    ${dialogHead("Options")}
    <label class="fs-cast-mod"><input type="checkbox" name="enhance" ${v.enhance ? "checked" : ""}> <strong>Enhance</strong> <small>${v.mode && plan?.enhanceCost !== undefined ? `${plan.enhanceCost} Energy (the Wonder's Scaling Stat min)` : "costs the Wonder's Scaling Stat min in Energy"}</small></label>
    ${ctx.ponder >= 1 && !ctx.wobs ? `<label class="fs-cast-mod"><input type="checkbox" name="premeditate" ${v.premeditate ? "checked" : ""}> <strong>Premeditate</strong> <small>store it on a hit (Strengthened, Concentration) for the Wonder's Scaling Stat min in Energy, to take hold on a preset action</small></label>` : ""}
    ${ctx.theory >= 1 && !ctx.wobs && !ctx.reflex ? `<label class="fs-cast-mod"><input type="checkbox" name="burst" ${v.burst ? "checked" : ""}> <strong>Burst</strong> <small>use RP instead of AP, and pay the Enhance cost in Energy</small></label>` : ""}
    <div class="fs-mode-choices">${choicesHTML(ctx.actor, v.mode, v)}</div>
    ${dialogHead("What it does")}
    <div class="fs-cast-preview">${previewHTML(plan)}</div>
  </div>`;
}

async function manifestDialog(actor, ctx) {
  const firstRange = Object.entries(R.RANGES).find(([k, r]) => !ctx.wobs || r.ap === (ctx.wobs.ap || ctx.wobs.rp))?.[0] ?? "ranged";
  let v = { mode: (ctx.wonders.find(w => w.usable !== false) ?? ctx.wonders[0])?.modes[0]?.id, range: firstRange, enhance: false, burst: false };
  const plan0 = manifestPlan(actor, ctx, v);
  return DialogV2().prompt({
    window: { title: `Manifest: ${actor.name}` },
    position: { width: 560 },
    content: dialogHTML(ctx, v, plan0),
    render: (event, dlg) => {
      const el = dlg?.element ?? dlg;
      const form = el?.querySelector?.("form");
      if (!form) return;
      const refresh = () => {
        v = formValues(form);
        const plan = manifestPlan(actor, ctx, v);
        form.querySelector(".fs-cast-preview").innerHTML = previewHTML(plan);
        const hint = form.querySelector('[name="enhance"] ~ small');
        if (hint && plan.enhanceCost !== undefined) hint.textContent = `${plan.enhanceCost} Energy (the Wonder's Scaling Stat min)`;
        const ok = el.querySelector('button[data-action="ok"]');
        if (ok) ok.disabled = !plan.ok;
      };
      form.addEventListener("change", e => {
        if (e.target?.name === "mode") form.querySelector(".fs-mode-choices").innerHTML = choicesHTML(actor, e.target.value, formValues(form));
        refresh();
      });
      refresh();
    },
    ok: { label: "Manifest", icon: "fa-solid fa-eye", callback: (event, button) => formValues(button.form) },
    rejectClose: false
  });
}

const NO_ATTACK = new Set(["mental-beyond-dream:redirect", "mental-light-dream:dispersion"]);

/**
 * Pick one of a list of [value, label] pairs. It is `actor`'s choice, so it is asked of that character's player on their own client: a Mode resolves
 * on whoever answered the attack (the defender), and Enhanced Providence's result, Calamity's and the like are still the Mental user's to pick.
 */
export async function pickChoice(actor, title, pairs) {
  const html = `<div class="fs-field"><label>${esc(title)}</label><select name="v">${pairs.map(([k, l]) => `<option value="${esc(k)}">${esc(l)}</option>`).join("")}</select></div>`;
  const out = await charges.askFor(actor, { title, ok: "Pick", html });
  return out?.v || null;
}
/** Pick one of a few creatures / Modes with a small dialog. Null if cancelled. */
export async function pickOne(actor, actors, title) {
  const list = actors.filter(Boolean);
  const out = await DialogV2().prompt({ window: { title }, content: `<div class="fs-field"><label>Who</label><select name="who">${list.map(a => `<option value="${a.uuid}">${esc(a.name)}</option>`).join("")}</select></div>`,
    ok: { label: "Pick", callback: (event, button) => button.form.elements.who.value }, rejectClose: false });
  return list.find(a => a.uuid === out) ?? null;
}
export const pickAnother = (actor, opts) => pickSceneTarget(actor, { within: 100, anchors: [attackerToken(actor)], ...opts });
export async function pickMode(actor, modes, title) {
  const out = await DialogV2().prompt({ window: { title }, content: `<div class="fs-field"><label>Mode</label><select name="m">${modes.map(m => `<option value="${esc(m.id)}">${esc(m.name)}</option>`).join("")}</select></div>`,
    ok: { label: "Manifest", callback: (event, button) => button.form.elements.m.value }, rejectClose: false });
  return out || null;
}

/** Manifest a known Mode at one specific target for free (an ability spreading it: Pollinate). */
export async function manifestAt(actor, mode, target, { power, enhanced, range = "ranged", melee = false, choices = {}, spread = false, label = null, extraModes = [] } = {}) {
  const wonder = R.wonderById(mode.wonder);
  const text = R.scaleMentalText(enhanced ? `${mode.base} Enhanced: ${mode.enhanced || ""}` : mode.base, power, mode.name);
  const mental = { mode: mode.id, wonder: wonder.id, kind: wonder.kind, power, enhanced: !!enhanced, burst: false, range, alignStacks: 0, text, caster: actor.uuid, choices, spread, extraModes };
  return performAttack(actor, { ...baseAttack, label: `${label ?? mode.name} (${mode.name})`, net: 0, stacks: 0, melee, area: false,
    notes: [`${label ?? "Free"}: ${mode.name} spreads to ${target.name}; its effect applies immediately`], mental, targetActors: [target] });
}

/** An attack roll from `caster` at `target` that does something special on a hit (Dispersion, Corona, Nightfall): `flag` goes on the Manifest data for `onResolve`. */
export async function specialAttack(caster, target, { label, net = 0, stacks = 0, notes = [], flag, dodgeNet = 0 }) {
  return performAttack(caster, { ...baseAttack, label, net, stacks, melee: false, area: false, notes, dodgeNet, mental: { ...flag, caster: caster.uuid }, targetActors: [target] });
}

/** An attack roll from `caster` at `target` that deals `amount` of `type` on a hit (Bloodbond, Masterstroke): no AP/RP. */
export async function reflectStrike(caster, target, amount, type, label, { melee = false, net = 0 } = {}) {
  return performAttack(caster, { ...baseAttack, label, net, melee, area: false, notes: [`${amount} ${type} damage on a hit`], mental: { reflect: { amount, type }, caster: caster.uuid }, targetActors: [target] });
}

/** Quicksand (Below T4): an attack roll at a creature that just broke free; on a hit the escape fails and the effect is back on them. */
export async function quicksand(caster, target, x) {
  return performAttack(caster, { ...baseAttack, label: "Quicksand", net: 0, melee: false, notes: [`Quicksand: ${target.name}'s escape may fail`], mental: { quicksand: { held: x.held }, caster: caster.uuid }, targetActors: [target] });
}

/** The base attack options for a Mental attack (a Manifest or a Ward): no damage of its own, effects come from the hook. */
const baseAttack = { stealth: "none", push: false, damage: "", type: "arcane", stacks: 0, physical: false, shots: 1, critStacks: 0, pierce: 0, bash: 0, knockback: 0, followups: [] };

/**
 * Manifest a Mode: choose it, its Range, Enhance and Burst, pay, and make the attack roll. `preset` skips the dialog (values as the form would give).
 * `free` is for Manifests that cost nothing (Patron, Innate, Will of Body and Spirit).
 */
export async function manifest(actor, preset = null, { free = false, wobs = null, reflex = null } = {}) {
  if (helpless(actor)) return ui.notifications.warn(`${actor.name} can't act.`);
  const ctx = manifestContext(actor);
  ctx.wobs = wobs;
  ctx.reflex = reflex;
  if (!ctx.wonders.length) return ui.notifications.warn(`${actor.name} doesn't know any Wonder Modes yet.`);
  const v = preset ?? await manifestDialog(actor, ctx);
  if (!v) return null;
  const plan = manifestPlan(actor, ctx, v, { free });
  if (!plan.ok) { ui.notifications.warn(plan.errors.join(" ")); return null; }
  // Targets: Melee needs one close by, Ranged within 100 ft (500 with Far Sight), Area is placed on the scene.
  const farSight = ctx.farSight;
  const reach = actor.system.derived?.size?.melee ?? 5;
  const forced = reflex?.target ? await fromUuid(reflex.target) : null;          // Reflex: the attacker or defender picked in the popup, whatever you have targeted
  const forcedTokens = forced ? [attackerToken(forced)].filter(Boolean) : null;
  let targets = forced ? [forced] : [...(game.user?.targets ?? [])].map(t => t.actor).filter(a => a && !notCreature(a));
  let area = null;
  // Melee and Ranged have one target; several are an Area's. Enhanced Riptide names a second creature (the user's ruling, 27 Nov 2026).
  const most = plan.enhance && plan.mode.id.endsWith(":riptide") ? 2 : 1;
  if (plan.range !== "area" && targets.length > most) {
    ui.notifications.info(`${plan.mode.name} (${plan.range === "melee" ? "Melee" : "Ranged"}) has ${most === 1 ? "a single target" : "two targets"}: using ${targets.slice(0, most).map(a => a.name).join(" and ")}.`);
    targets = targets.slice(0, most);
  }
  // Channel (Esoteric Arts T2): the Manifest is made from your Omen's position.
  const from = plan.choices?.channel ? esoteric.channelFrom(actor, plan.choices.channel) : null;
  if (plan.range === "melee" && targets.length && !checkRange(actor, reach, `${plan.mode.name} (Melee)`, forcedTokens, from)) return null;
  if (plan.range === "ranged" && targets.length && !checkRange(actor, farSight ? 500 : 100, `${plan.mode.name} (Ranged)`, forcedTokens, from)) return null;
  if (plan.range === "area") {
    area = await areas.placeArea(actor, { title: `Manifest ${plan.mode.name}`, scale: ctx.auraSight ? 2 : 1, aim: forcedTokens?.[0] ?? [...(game.user?.targets ?? [])][0], origin: from });
    if (area === null) return null;                                     // cancelled: nothing is spent
    if (area) targets = area.actors;
  }
  if (!(await pay(actor, plan.cost, `Manifesting ${plan.mode.name}`))) return null;
  if (inActiveCombat(actor)) await wondersG.actionSpent(actor, { type: "mental", points: (plan.cost.ap ?? 0) + (plan.cost.rp ?? 0) });          // Mire (Stagnation)
  await esoteric.manifested(actor, plan.wonder.id);          // an Omen's Bond count, and an Omen at your side angered by its paired Wonder
  if (reflex?.afterimage) await snappence.useAfterimage(actor);
  const notes = [
    `${plan.mode.name} (${plan.wonder.name}, ${R.KINDS[plan.kind].label}) · Wonder Power ×${plan.power}`,
    plan.enhance ? "Enhanced" : "", plan.burst ? "Burst (RP)" : "",
    plan.net > 0 ? `${R.alignmentLabel(plan.alignment)}: Advantage` : plan.net < 0 ? `${R.alignmentLabel(plan.alignment)}: Disadvantage` : "",
    plan.alignStacks > 0 ? `${R.alignmentLabel(plan.alignment)}: Strengthened` : plan.alignStacks < 0 ? `${plan.reflex ? "Reflex" : R.alignmentLabel(plan.alignment)}: Weakened` : "", plan.range === "area" ? "Area: Weakened if it hits more than two targets" : "", ...plan.extraNotes
  ].filter(Boolean);
  for (const f of plan.extraAfter) await f();
  const mental = { mode: plan.mode.id, wonder: plan.wonder.id, kind: plan.kind, power: plan.power, enhanced: plan.enhance, burst: plan.burst, range: plan.range, alignStacks: plan.alignStacks,
    text: plan.text, caster: actor.uuid, choices: plan.choices, uid: foundry.utils.randomID?.() ?? String(Math.random()), targets: targets.map(a => a.uuid), ...(plan.premeditate ? { premeditate: true } : {}), ...(plan.reflex ? { reflex: true } : {}), ...plan.extraFlags };
  // Creation: the attack roll is made against yourself; the creature(s) you targeted (or the Area) are who it's created for.
  let attackTargets = targets;
  if (forging.CREATION_MODES.has(plan.mode.id)) {
    mental.recipients = (targets.length ? targets : [actor]).map(a => a.uuid);
    attackTargets = (targets.length ? targets : [actor]).map(() => actor);
  }
  const adaptStack = await wondersB.offerAdapt(actor);           // Adapt (Adaptation Tenet): a stack for Strengthened
  if (adaptStack) notes.push("Adapt: an Adaptation stack makes this Manifest Strengthened");
  // Some Modes need no attack roll (Redirect stores a charge on you).
  if (NO_ATTACK.has(plan.mode.id)) {
    const out = await wonders.resolveMode({ attacker: actor, target: actor, o: { stacks: 0 }, result: { hit: true }, m: mental, bs: plan.alignStacks + plan.extraStacks + adaptStack, mode: plan.mode, power: plan.power, enhanced: plan.enhance, choices: plan.choices, range: plan.range, stacks: 0, hit: true, crit: false, text: plan.text });
    await post(actor, { title: `${esc(actor.name)} — ${esc(plan.mode.name)}`, rolls: out.rolls, body: `<div class="fs-result">${out.html}</div>` });
    return true;
  }
  return performAttack(actor, { ...baseAttack, label: `${plan.mode.name} (Manifest)`, net: plan.net, melee: plan.range === "melee", area: plan.range === "area", singleRoll: plan.range === "area",
    stacks: plan.alignStacks - (plan.range === "area" && targets.length > 2 ? 1 : 0) + plan.extraStacks + adaptStack, notes, mental, ...(attackTargets.length ? { targetActors: attackTargets } : {}) });
}

/* -------------------------------------------- */
/*  Icons: attuning and Wards                   */
/* -------------------------------------------- */

/** Attune an Icon (6 AP; Willpower Arts T1: 2 AP, or 2 RP once per turn) and pick its Tenet. Free outside combat. */
export async function attuneIcon(actor, item = null) {
  if (helpless(actor)) return ui.notifications.warn(`${actor.name} can't act.`);
  const icons = actor.items.filter(i => i.type === "icon" && i.system.profile?.valid);
  if (!icons.length) return ui.notifications.info(`${actor.name} has no Icon.`);
  // With several Icons the one to attune is picked first: the Tenets on offer and Bane's choice depend on which Icon it is.
  let icon = item ?? (icons.length === 1 ? icons[0] : null);
  if (!icon) {
    const id = await pickChoice(actor, "Attune which Icon?", icons.map(i => [i.id, i.name]));
    icon = icons.find(i => i.id === id) ?? null;
    if (!icon) return;
  }
  const profile = icon?.system.profile;
  const choices = icon ? R.tenetChoices(profile.align, trees(actor)) : [];
  const key = turnKey();
  const rpFree = willTier(actor) >= 1 && !!key && actor.getFlag("flowstate", "attuneRP") !== key;
  const cost = willTier(actor) >= 1 ? { ap: 2 } : { ap: 6 };
  const out = await DialogV2().prompt({
    window: { title: `Attune: ${actor.name}` },
    content: `<div class="fs-cast">
      ${icon ? "" : `<div class="fs-field"><label>Icon</label><select name="icon">${icons.map(i => `<option value="${i.id}">${esc(i.name)}</option>`).join("")}</select></div>`}
      <div class="fs-field"><label>Tenet</label><select name="tenet"><option value="">— No Tenet —</option>${(icon ? choices : R.tenetChoices(icons[0].system.profile.align, trees(actor))).map(w => `<option value="${esc(w.tenet.id)}" ${icon?.system.tenet === w.tenet.id ? "selected" : ""}>${esc(w.tenet.name)} (${esc(w.name)})</option>`).join("")}</select></div>
      ${icon?.system.form === "bane" || (!icon && icons.some(i => i.system.form === "bane")) ? `<div class="fs-field"><label>Bane: chosen damage</label><select name="chosen"><option value="physical">Physical</option><option value="elemental">Elemental</option><option value="magical">Magical</option></select></div>` : ""}
      <div class="fs-field"><label>Pay with</label><select name="pay"><option value="ap">${cost.ap} AP</option>${rpFree ? `<option value="rp">2 RP (once per turn)</option>` : ""}</select></div>
      <p class="hint">Attuning takes ${cost.ap} AP in combat (free outside it). Only one Icon can be attuned; attuning again changes the Tenet.</p></div>`,
    ok: { label: "Attune", callback: (event, button) => formValues(button.form) }, rejectClose: false
  });
  if (!out) return;
  const target = icon ?? actor.items.get(out.icon);
  if (!target) return;
  const rp = out.pay === "rp";
  if (!(await pay(actor, rp ? { rp: 2 } : { ap: cost.ap }, `attuning ${target.name}`))) return;
  if (rp) await setActorFlag(actor, "attuneRP", key);
  await target.update({ "system.attuned": true, "system.tenet": out.tenet ?? "", ...(out.chosen ? { "system.chosen": out.chosen } : {}) }, { flowstateAttune: true });
  const tenet = out.tenet ? R.wonderById(out.tenet.split(":")[0])?.tenet?.name : null;
  await post(actor, { title: `${esc(actor.name)} — Attune`, body: `<div class="fs-result">${esc(actor.name)} attunes to <strong>${esc(target.name)}</strong>${tenet ? ` with the Tenet <strong>${esc(tenet)}</strong>` : ""}.</div>` });
}

const mark = (actor, key) => { const k = turnKey(); return !!k && actor.getFlag?.("flowstate", key) === k; };

/** Where attacks can come from, for Premonition's declared source (the same kinds a Colored Diamond Shroud declares). */
const sourceChoices = () => ({
  ...Object.fromEntries(Object.entries(WEAPON_TYPES).map(([k, w]) => [`weapon:${k}`, `${w.label} weapons`])),
  ...Object.fromEntries(Object.entries(DAMAGE_TYPES).map(([k, l]) => [`type:${k}`, `${l} damage`]))
});

/** Activate your Icon's Ward (shielding and charges): a self attack roll (Neutral gives it Advantage), or Projected at an ally (Mental T2). */
export async function activateWard(actor) {
  if (helpless(actor)) return ui.notifications.warn(`${actor.name} can't act.`);
  const icon = actor.system.icon;
  const p = icon?.system.profile;
  if (!p?.valid) return ui.notifications.warn(`${actor.name} has no attuned Icon.`);
  if (p.kind === "negate") return ui.notifications.info(`${p.name} works on its own: when you would take damage you're asked whether to spend 1 RP to negate it.`);
  const form = R.FORMS[p.form];
  const align = alignmentOf(actor);
  if (form.needs === "dream" && !(R.alignedTo(align, "dream") && align.level >= 2)) return ui.notifications.warn(`${p.name} can only be activated while you are at least 2 in the Dream Alignment.`);
  const th = theory(actor), wt = willTier(actor);
  const innate = wt >= 3 && !mark(actor, "innateTurn") && inActiveCombat(actor);
  const enhanceCost = minOf(actor, "will");
  const wardFx = R.alignmentWard(align, p.align);          // Alignment: 1 Advantage, 2 Strengthened, 3 half stealth (dodging has Disadvantage), 4 hits regardless
  const ally = th >= 2 ? [...(game.user?.targets ?? [])].map(t => t.actor).find(a => a && a.uuid !== actor.uuid && !notCreature(a)) : null;
  const out = await DialogV2().prompt({
    window: { title: `${p.name} Ward: ${actor.name}` },
    content: `<div class="fs-cast">
      ${dialogHead(`${p.name} Ward`)}
      <p>${esc(R.scaleFormText(R.FORMS[p.form].ward, p.wardMult, wardFx.stacks))}</p>
      ${dialogHead("Options")}
      ${innate ? `<p class="hint"><strong>Innate:</strong> your first Ward each turn costs no AP/RP and is automatically Enhanced.</p>` : `
      ${th >= 1 ? `<label class="fs-cast-mod"><input type="checkbox" name="enhance"> <strong>Enhance</strong> <small>${enhanceCost} Energy: ${esc(R.scaleFormText(R.FORMS[p.form].enhance, p.wardMult, wardFx.stacks))}</small></label>` : ""}`}
      ${wt >= 2 ? `<label class="fs-cast-mod"><input type="checkbox" name="clear"> <strong>Make Clear</strong> <small>${enhanceCost} Energy: Advantage on the activation roll, and one reroll if it misses</small></label>` : ""}
      ${ally && wt >= 4 ? `<label class="fs-cast-mod"><input type="checkbox" name="recur"> <strong>Recur</strong> <small>${Math.floor(enhanceCost / 2)} Energy: it chains to you as well on a hit</small></label>` : ""}
      ${th >= 4 ? `<label class="fs-cast-mod"><input type="checkbox" name="expand"> <strong>Expansion</strong> <small>${2 * enhanceCost} Energy: an Area attack (10 ft radius, 20 ft cone or 30×5 ft line) instead</small></label>` : ""}
      ${ally ? `<p class="hint">Projected at ${esc(ally.name)} (Ranged, 100 ft).</p>` : ""}
      ${form.kind === "shield" && form.typed ? `<div class="fs-field"><label>Shields against</label><select name="types"><option value="physical">Physical</option><option value="elemental">Elemental</option><option value="magical">Magical</option></select></div>
        <div class="fs-field"><label>Second type (when Enhanced)</label><select name="types2"><option value="">— None —</option><option value="physical">Physical</option><option value="elemental">Elemental</option><option value="magical">Magical</option></select></div>` : ""}
      ${form.kind === "charge" ? `<div class="fs-field"><label>Declared source (when Enhanced)</label><select name="declared"><option value="">— None —</option>${Object.entries(sourceChoices()).map(([k, l]) => `<option value="${k}">${esc(l)}</option>`).join("")}</select></div>` : ""}
    </div>`,
    ok: { label: "Ward", callback: (event, button) => formValues(button.form) }, rejectClose: false
  });
  if (!out) return;
  const enhanced = innate || !!out.enhance;
  // A Dream Form's Ward costs AP: it can't be Burst (paid in RP instead).
  let energy = (out.enhance && !innate ? enhanceCost : 0) + (out.clear ? enhanceCost : 0) + (out.recur ? Math.floor(enhanceCost / 2) : 0) + (out.expand ? 2 * enhanceCost : 0);
  const costs = innate ? { ap: 0, rp: 0, energy } : { ap: form.ap ?? 1, rp: 0, energy };
  // Expansion places the area first, so cancelling it spends nothing.
  let area = null;
  if (out.expand) {
    area = await areas.placeArea(actor, { title: `${p.name} Ward (Expansion)`, scale: psion(actor).auraSight ? 2 : 1 });
    if (!area) { if (area === undefined) ui.notifications.warn("Expansion needs a scene to place the area on."); return; }
  }
  if (!(await pay(actor, costs, `${p.name}'s Ward`))) return;
  if (innate) await setActorFlag(actor, "innateTurn", turnKey());
  const targets = area ? area.actors : [ally ?? actor];
  const areaWeak = area && targets.length > 2 ? -1 : 0;          // an Area Ward that hits more than two targets is Weakened, like any Area Manifest
  const adv = wardFx.net + (out.clear ? 1 : 0);
  // Vigil, Enhanced: the recovery attack automatically succeeds (a recovery: every target already has your Vigil, whatever is left of it).
  const holdsVigil = t => vigilOn(t, actor, p.form).length > 0 || vigilGiven(actor, icon.uuid, t);          // standing, or used up since it was last whole
  const sureRecovery = !!form.recover && enhanced && targets.length > 0 && targets.every(holdsVigil);
  const mental = { ward: { form: p.form, enhanced, types: out.types ? [out.types, ...(enhanced && out.types2 && out.types2 !== out.types ? [out.types2] : [])] : null, recur: !!out.recur, clear: !!out.clear, caster: actor.uuid, icon: icon.uuid,
    declared: enhanced && out.declared ? out.declared : "", amount: enhanced ? p.enhancedAmount : p.amount, recover: p.recover ?? 0, alignStacks: wardFx.stacks + areaWeak, autoHit: wardFx.autoHit || sureRecovery } };
  const notes = [`${p.name} Ward`, enhanced ? "Enhanced" : "", innate ? "Innate (free)" : "", wardFx.net > 0 ? `${R.alignmentLabel(align)}: ${[ "Advantage", wardFx.stacks ? "Strengthened" : "", wardFx.dodgeNet < 0 ? "half stealth (Disadvantage dodging)" : "", wardFx.autoHit ? "hits regardless (the roll decides a crit)" : ""].filter(Boolean).join(", ")}` : "", out.clear ? "Make Clear: Advantage" : "", out.expand ? "Expansion (Area)" : "",
    wt >= 5 && innate ? "Innate Mastery: the target has Disadvantage on their roll against it" : "", sureRecovery ? "Enhanced: the recovery succeeds on its own" : ""].filter(Boolean);
  return performAttack(actor, { ...baseAttack, label: `${p.name} Ward`, net: adv, melee: false, area: !!area, singleRoll: !!area, notes, mental, targetActors: targets, dodgeNet: (wt >= 5 && innate ? -1 : 0) + wardFx.dodgeNet,
    stacks: wardFx.stacks + areaWeak });
}
const psion = actor => actor.getFlag?.("flowstate", "psion") ?? {};

/* ---- Vigil: a Form whose shielding is passive ---- */

/** This caster's Vigil shields (of a Form) on a creature. */
const vigilOn = (who, caster, form) => spellEffects(who, "shield").filter(e => e.flags.flowstate.spellEffect.ward === form && e.flags.flowstate.spellEffect.caster === caster.uuid);
/** Who has had an Icon's whole Vigil since it was last made whole: pairs [Icon uuid, creature uuid] in its wearer's `vigilGiven` flag (a list: it is written whole). */
const vigilPairs = caster => caster?.getFlag?.("flowstate", "vigilGiven") ?? [];
const vigilGiven = (caster, iconUuid, who) => vigilPairs(caster).some(([i, w]) => i === iconUuid && w === who.uuid);
const vigilRecord = async (caster, iconUuid, who) => { if (!vigilGiven(caster, iconUuid, who)) await setActorFlag(caster, "vigilGiven", [...vigilPairs(caster), [iconUuid, who.uuid]]); };
/** A Vigil shield of `hp` out of `max`: it stays until it is used up, through the end of a fight too (`lasting`). */
const vigilShield = (caster, formKey, hp, max) => ({ kind: "shield", stack: true, caster: caster.uuid, name: `${R.FORMS[formKey].name} (${hp} shielding)`, hp, max, ward: formKey, order: "default", ritualOf: null,
  types: null, persistent: true, lasting: true, description: `Absorbs the next ${hp} damage. Does not decay or naturally regenerate.` });
const isVigil = icon => R.FORMS[icon?.system?.form]?.kind === "persistent";
/** Make the wearer's own Vigil whole. False if the Icon isn't an attuned Vigil. */
async function vigilFill(actor, icon) {
  const p = icon?.system?.profile;
  if (!isVigil(icon) || !icon.system.attuned || !p?.valid) return false;
  const full = Math.floor(p.amount), mine = vigilOn(actor, actor, p.form);
  if (!(full > 0)) return false;
  if (mine.length) {
    // Whole is the Form's own amount; one a critical activation made bigger keeps what it has above that.
    const d = mine[0].flags.flowstate.spellEffect, hp = Math.max(Number(d.hp) || 0, full), max = Math.max(Number(d.max) || 0, full);
    if (hp !== (Number(d.hp) || 0) || max !== (Number(d.max) || 0)) await changeEffect(mine[0], { "flags.flowstate.spellEffect.hp": hp, "flags.flowstate.spellEffect.max": max, name: `${p.name} (${hp} shielding)` });
  } else await putSpellEffect(actor, vigilShield(actor, p.form, full, full));
  return true;
}
/**
 * Vigil (Equipment doc: "a passive 40 shielding that does not decay or naturally regenerate"; the user's ruling: attuning to it and a rest give the
 * whole shielding back, nothing else does: an activation recovers its 8, from nothing too).
 * A rest: every Vigil is whole again, the wearer's own at once.
 */
export async function vigilRest(actor) {
  const icon = actor?.system?.icon, filled = await vigilFill(actor, icon);
  if (filled || vigilPairs(actor).length) await setActorFlag(actor, "vigilGiven", filled ? [[icon.uuid, actor.uuid]] : []);
  return filled;
}
/**
 * An Icon was attuned: a Vigil's shielding comes with it. In a fight that is only so the first time since it was last whole: an Icon put down and
 * attuned again mid-fight is as it was left (or swapping Icons would be the whole shielding for an attune's 2 RP, turn after turn).
 */
export async function vigilAttuned(actor, icon) {
  if (!isVigil(icon) || (inActiveCombat(actor) && vigilGiven(actor, icon.uuid, actor))) return false;
  if (!(await vigilFill(actor, icon))) return false;
  await setActorFlag(actor, "vigilGiven", [...vigilPairs(actor).filter(([i]) => i !== icon.uuid), [icon.uuid, actor.uuid]]);
  const p = icon.system.profile;
  await post(actor, { title: `${esc(actor.name)} — ${esc(p.name)}`, body: `<div class="fs-result"><i class="fa-solid fa-shield-halved"></i> ${esc(actor.name)} has <strong>${Math.floor(p.amount)} shielding</strong> from ${esc(icon.name)}. It doesn't decay or come back by itself: the Ward (1 AP) recovers ${Math.floor(p.recover)} of it, and a rest or attuning outside a fight makes it whole.</div>` });
  return true;
}
/** An Icon is no longer attuned (or is gone): its Vigil shielding goes with it, wherever it stands. */
export async function vigilEnded(actor, icon) {
  if (!isVigil(icon)) return;
  for (const a of charges.everyActor()) for (const e of vigilOn(a, actor, icon.system.form)) await changeEffect(e, null);
}

/** A hit Ward: put its effect on the target. */
async function applyWard({ attacker, target, ward }) {
  const form = R.FORMS[ward.form];
  const st = (ward.alignStacks ?? 0) + (ward.critStacks ?? 0);          // Alignment, an Area, and a crit on the activation roll all scale the Ward's bolded numbers
  const caster = attacker;
  const lines = [];
  const place = async (who, amount) => {
    if (form.kind === "shield" || form.kind === "persistent") {
      let amt = amount;
      const mine = spellEffects(who, "shield").filter(e => e.flags.flowstate.spellEffect.ward === ward.form && e.flags.flowstate.spellEffect.caster === caster.uuid);
      // Vigil, used up since it was last whole (attuning or a rest makes it whole): an activation recovers part of it, it doesn't rebuild it.
      if (form.recover && !mine.length && ward.icon && vigilGiven(caster, ward.icon, who)) {
        const whole = Math.floor(ward.amount), add = Math.min(whole, Math.floor(applyStacks(ward.recover ?? 0, st)));          // up to the Form's own amount
        if (add > 0) await putSpellEffect(who, vigilShield(caster, ward.form, add, whole));
        lines.push(`${esc(who.name)}'s ${esc(form.name)} had been used up: it recovers <strong>${add} shielding</strong> (${add} of ${whole}).`);
        return;
      }
      // Vigil: once the persistent shield stands, each further activation only recovers part of it (up to what it started with).
      if (form.recover && mine.length) {
        const e = mine[0], d = e.flags.flowstate.spellEffect;
        const add = Math.min(Math.max(0, (Number(d.max) || 0) - (Number(d.hp) || 0)), Math.floor(applyStacks(ward.recover ?? 0, st)));
        if (add <= 0) { lines.push(`${esc(who.name)}'s ${form.name} shielding is already full.`); return; }
        await changeEffect(e, { "flags.flowstate.spellEffect.hp": (Number(d.hp) || 0) + add, name: `${form.name} (${(Number(d.hp) || 0) + add} shielding)` });
        lines.push(`${esc(who.name)}'s ${esc(form.name)} recovers <strong>${add} shielding</strong> (${(Number(d.hp) || 0) + add} of ${d.max}).`);
        return;
      }
      if (form.cap) amt = Math.max(0, Math.min(amt, Math.floor(applyStacks(form.cap * R.iconScale(eff(caster, "will"), (ward.grade ?? 1)), st)) - mine.reduce((n, e) => n + (Number(e.flags.flowstate.spellEffect.hp) || 0), 0)));
      if (form.cap && amt <= 0) { lines.push(`${esc(who.name)} already has the most ${form.name} shielding.`); return; }
      await putSpellEffect(who, { kind: "shield", stack: true, caster: caster.uuid, name: `${form.name} (${amt} shielding)`, hp: amt, max: amt, ward: ward.form, order: "default", ritualOf: null,
        types: ward.types ?? null, turnsLeft: form.extraTurn && ward.enhanced ? 2 : undefined, persistent: form.kind === "persistent", lasting: form.kind === "persistent",
        anchor: !!form.anchor, reverie: ward.form === "reverie", reverieEnhanced: ward.form === "reverie" && !!ward.enhanced,
        description: `Absorbs the next ${amt} damage${ward.types ? ` of ${ward.types.join("/")}` : ""}. ${form.kind === "persistent" ? "Does not decay or naturally regenerate." : "Until the start of the caster's next turn."}${form.anchor ? " Damage dealt to it is Weakened while the caster has not moved since the start of their turn." : ""}` });
      lines.push(`${esc(who.name)} gets <strong>${amt} shielding</strong> from ${esc(form.name)}${form.kind === "persistent" ? " (it stays until it is used up)" : ""}${ward.types ? ` against ${ward.types.map(esc).join(" and ")} damage` : ""}.`);
      if (form.recover && ward.icon) await vigilRecord(caster, ward.icon, who);          // from here on an activation on them only recovers
      if (form.anchor && ward.enhanced) {
        await putSpellEffect(who, { kind: "anchorWeak", caster: caster.uuid, name: "Anchor (all damage Weakened)", ritualOf: null,
          description: "Damage you would take is Weakened until the start of the caster's next turn, as long as the caster has not moved since the start of their turn. Doesn't stack." });
        lines.push(`Enhanced Anchor: <em>all</em> damage ${esc(who.name)} takes is Weakened until your next turn, as long as you don't move.`);
      }
    } else if (form.kind === "charge") {
      // Charges (Rules doc): several Premonition charges can be stored at once; each lasts until the start of the caster's next turn.
      await putSpellEffect(who, { kind: "premonition", stack: true, caster: caster.uuid, name: `Premonition (negates ${amount})`, charge: amount, ward: ward.form, ritualOf: null, declared: ward.declared || "",
        description: `One charge: when damage would be dealt, negate up to ${amount} of it. Until the start of the caster's next turn.${ward.declared ? ` Declared source: ${sourceChoices()[ward.declared] ?? ward.declared}: damage from it gets a stack of Weakened first.` : ""}` });
      lines.push(`${esc(who.name)} stores a <strong>Premonition</strong> charge (negates up to ${amount})${ward.declared ? `, declaring ${esc(sourceChoices()[ward.declared] ?? ward.declared)} as the source` : ""}.`);
    }
  };
  // 4 Alignment: the Ward's bolded effect is Strengthened.
  const amount = Math.floor(applyStacks(ward.amount, st));
  await place(target, amount);
  if (ward.recur && target.uuid !== caster.uuid) { await place(caster, amount); lines.push("Recur: it chains to the caster too."); }
  return lines.join("<br>");
}

/** Enhanced Reverie at 4 Dream Alignment: whenever a Dream Manifest of yours hits, each Enhanced Reverie shield you hold grows by 4 (× the Icon's scaling), up to the cap in all. */
async function growReverie(attacker, grade) {
  const mine = [];
  for (const a of new Set([...(globalThis.game?.actors ?? []), ...(globalThis.canvas?.tokens?.placeables ?? []).map(t => t.actor).filter(Boolean)])) {
    for (const e of spellEffects(a, "shield")) { const d = e.flags.flowstate.spellEffect; if (d.reverie && d.caster === attacker.uuid && d.reverieEnhanced) mine.push(e); }
  }
  if (!mine.length) return "";
  const mult = R.iconScale(eff(attacker, "will"), grade ?? 1);
  const st = R.alignmentWard(alignmentOf(attacker), "dream").stacks;          // 2+ Dream Alignment: the bolded cap and growth are Strengthened
  const cap = Math.floor(applyStacks(R.FORMS.reverie.cap * mult, st));
  let total = 0;
  for (const a of new Set(mine.map(e => e.parent))) for (const e of spellEffects(a, "shield")) { const d = e.flags.flowstate.spellEffect; if (d.reverie && d.caster === attacker.uuid) total += Number(d.hp) || 0; }
  let added = 0;
  for (const e of mine) {
    const room = cap - total - added;
    const n = Math.min(Math.floor(applyStacks(4 * mult, st)), room);
    if (n <= 0) break;
    const d = e.flags.flowstate.spellEffect;
    await changeEffect(e, { "flags.flowstate.spellEffect.hp": (Number(d.hp) || 0) + n, "flags.flowstate.spellEffect.max": (Number(d.max) || 0) + n, name: `Reverie (${(Number(d.hp) || 0) + n} shielding)` });
    added += n;
  }
  return added ? `Reverie grows by <strong>${added}</strong> shielding.` : "";
}

/* -------------------------------------------- */
/*  Resolving the attack: Manifests and Wards   */
/* -------------------------------------------- */

/** A Manifest's Mode lands (the first time, or after a Chant reroll): apply it and build the card. */
export async function landManifest({ attacker, target, o, m, mode, result, stacksBase, hit = true, margin = 0, index = 0, attackMessage = null, shattered = false }) {
  const c = { attacker, target, o, result, m, mode, power: m.power, enhanced: m.enhanced, choices: m.choices ?? {}, range: m.range, text: m.text, hit, margin, crit: hit && !!result.crit, index,
    stacks: stacksBase + (hit ? (result.critStacks ?? 0) : 0), now: !!m.spread };
  // Premeditate: a hit is stored on the target instead of taking hold.
  if (m.premeditate && hit) {
    const html = await ponderance.storePremeditated({ attacker, target, m, mode, stacks: c.stacks });
    return { html: `<div class="fs-result"><i class="fa-solid fa-hourglass-half"></i> ${html}</div>`, push: null, rolls: [], riposte: null };
  }
  c.bs = c.stacks;                                    // every Strengthened/Weakened stack on the Manifest (a crit, an Area, Alignment, Adapt...) scales its bolded effects
  // Brace, Dip, Shatter and parrying weapons guard against this attack like any other Melee or Ranged one: a damaging Mode asks for the guard (once).
  let guardP = null;
  c.guardOf = () => (m.selfHit ? Promise.resolve(null) : (guardP ??= attackGuard(attacker, target, o, attackMessage, index, { hit, shattered })));          // a Fortune self hit isn't an attack on you: nothing guards it
  const out = await wonders.resolveMode(c);
  // Fusion-style riders and Warpath: more Modes applied with the same hit.
  for (const id of m.extraModes ?? []) { const em = R.modeById(id); if (em) { const x = await wonders.resolveMode({ ...c, mode: em }); out.html += `<br>${x.html}`; out.rolls.push(...x.rolls); } }
  let riposte = null;
  if (guardP) {
    const g = await guardP;
    out.html += g.html; out.rolls.push(...g.rolls);
    // A guard that took all of it earns a Riposte (and Dip's move, Redirect), as on a weapon's damage card.
    if (g.any && g.damaged && (g.direct === 0 || g.dipZero)) riposte = { items: g.riposteItems ?? [], noDamage: g.direct === 0, dipZero: !!g.dipZero };
  }
  const tenet = "";
  const grow = hit && R.wonderById(m.wonder)?.kind === "dream" && R.alignedTo(alignmentOf(attacker), "dream") && alignmentOf(attacker).level >= 4 ? await growReverie(attacker, attacker.system.icon?.system.grade) : "";
  let crits = "";
  if (c.crit) for (const f of wonders.ON_CRIT) crits += (await f(c)) ?? "";
  // Tenets pop up once the card is out (and again next time if they aren't used).
  if (hit && out.tenets?.length) { if (m.forethought) await wonders.forethoughtTenets(c, out.tenets); else setTimeout(() => wonders.offerTenets(c, out.tenets), 0); }
  const html = `<div class="fs-result"><i class="fa-solid fa-eye"></i> ${out.html}${result.crit ? " <em>(critical)</em>" : ""}${m.alignStacks ? ` <em>(Alignment: ${m.alignStacks > 0 ? "Strengthened" : "Weakened"})</em>` : ""}${tenet ? `<br>${tenet}` : ""}${grow ? `<br>${grow}` : ""}${crits ? `<br>${crits}` : ""}</div>`;
  if (out.acts.length && !isDeclined(attacker, "wonderAbilities")) await post(attacker, { title: `${esc(attacker.name)} — ${esc(mode.name)}: abilities`, body: wonders.actButtons(out.acts), flags: { flowstate: { mentalAct: { acts: out.acts } } } });
  return { html, push: out.push, rolls: out.rolls, riposte };
}

async function onResolve({ attacker, target, o, result, entry, dodgeRoll, index = 0, attackMessage = null }) {
  const m = o.mental;
  if (!m) return null;
  const reroll = { net: entry?.net ?? 0, die: entry?.die ?? attacker.system.derived.attackDie, dodge: dodgeRoll?.total ?? null };
  if (m.reflect) {
    if (!result.hit) return { html: `<div class="fs-notes">The reflected attack misses ${esc(target.name)}.</div>` };
    await requestDamage(target, m.reflect.amount, m.reflect.type, 0, null, { silent: true });
    return { html: `<div class="fs-result"><i class="fa-solid fa-reply"></i> The negated damage is dealt back: <strong>${m.reflect.amount}</strong> ${esc(DAMAGE_TYPES[m.reflect.type] ?? m.reflect.type)} to ${esc(target.name)}.</div>` };
  }
  if (m.disperse) return wondersC.disperseResolve({ attacker, target, result, m });
  if (m.expand) return wondersC.expandResolve({ attacker, target, result, m });
  if (m.ejecta) return wondersD.ejectaResolve({ attacker, target, result, m });
  if (m.omenBond) return esoteric.bondResolve({ attacker, target, result, m });
  if (m.omenRend) return esoteric.rendResolve({ attacker, target, result, m });
  if (m.escape) return wondersD.escapeResolve({ attacker, target, result, m });
  if (m.rig) return wondersE.rigResolve({ attacker, target, result, m });
  if (m.doom) return wondersF.doomResolve({ attacker, target, result, m });
  if (m.dismiss) {
    if (!result.hit) return { html: `<div class="fs-notes">The dismissal misses: ${esc(target.name)} keeps their effects.</div>` };
    let n = 0;
    for (const u of m.dismiss.effects) { const e = await fromUuid(u); if (e) { await changeEffect(e, null); n++; } }
    return { html: `<div class="fs-result"><i class="fa-solid fa-ban"></i> Dismissed ${n} Wonder effect${n === 1 ? "" : "s"} on ${esc(target.name)}.</div>` };
  }
  if (m.ward) {
    const w = { ...m.ward, grade: attacker.system.icon?.system.grade ?? 1 };
    if (!result.hit) {
      let extra = "";
      if (m.ward.clear && !o.area && reroll.dodge !== null) {
        const act = { id: "makeClear", label: "Make Clear: reroll", tip: "Reroll the Ward's activation roll once (not keeping any Advantage/Disadvantage)", cost: "free", caster: attacker.uuid, target: target.uuid, re: { ...reroll, keepNet: false }, ward: w };
        await post(attacker, { title: `${esc(attacker.name)} — Make Clear`, body: wonders.actButtons([act]), flags: { flowstate: { mentalAct: { acts: [act] } } } });
        extra = " Make Clear can reroll it.";
      }
      return { html: `<div class="fs-notes">${esc(R.FORMS[m.ward.form].name)}: the Ward doesn't take hold on ${esc(target.name)}.${extra}</div>` };
    }
    const html = await applyWard({ attacker, target, ward: { ...w, critStacks: result.critStacks ?? (result.crit ? 2 : 0) } });
    return { html: `<div class="fs-result"><i class="fa-solid fa-hands-praying"></i> ${html}${result.crit ? "<br>Critical hit: the Ward's crit bonus applies." : ""}</div>` };
  }
  const mode = R.modeById(m.mode);
  if (m.quicksand) {
    if (!result.hit) return { html: `<div class="fs-notes">Quicksand misses: ${esc(target.name)} stays free.</div>` };
    const h = m.quicksand.held;
    const { name, description, also = [], ...data } = h;
    if (h.kind === "hold") await setGrapple(target, attacker.uuid);
    await putSpellEffect(target, { ...data, name, description, stack: h.kind === "burden" });
    for (const b of also) await putSpellEffect(target, { ...b, stack: true });          // every Burden the escape threw off
    return { html: `<div class="fs-result"><i class="fa-solid fa-hill-rockslide"></i> Quicksand: ${esc(target.name)} fails the escape check after all and is held again by <strong>${esc(name)}</strong>.</div>` };
  }
  if (m.hubris && result.hit && !result.noCrit) result = { ...result, crit: true, critStacks: 2, outcome: "Critical Hit (Hubris)" };
  // Fortune: no crits; where the roll lands picks a band (a self hit under one half, Strengthened stacks above it).
  // Ruin: no crits either; a hit stores the Mode as a Jinx (the Mode does that).
  if (wondersF.isRuin(m)) { const f = await wondersF.ruinResolve({ attacker, target, o, result, m, mode, index, attackMessage }); if (f) return f; }
  if (wondersE.isFortune(m) && !m.selfHit) { const f = await wondersE.fortuneResolve({ attacker, target, o, result, entry, m, mode, index, attackMessage, reroll }); if (f) return f; }
  if (!result.hit && wonders.MISS_MODES.has(m.mode) && !m.hubris) {
    // Perfection Modes apply even on a miss: what they do is worked out from how far it missed.
    return landManifest({ attacker, target, o, m, mode, result, stacksBase: o.stacks ?? 0, hit: false, margin: Math.max(0, (reroll.dodge ?? 0) - (entry?.total ?? 0)), index, attackMessage });
  }
  if (!result.hit) {
    // Mode-specific follow-ups on a miss (Instinct)
    const missActs = await wonders.missActs({ attacker, target, m, mode, power: m.power, enhanced: m.enhanced, range: m.range, hit: false, attackMessage, index });
    if (missActs.length && !isDeclined(attacker, "wonderAbilities")) await post(attacker, { title: `${esc(attacker.name)} — ${esc(mode.name)}`, body: wonders.actButtons(missActs), flags: { flowstate: { mentalAct: { acts: missActs } } } });
    const missAuto = await wonders.missAuto({ attacker, target, m, mode });
    // Chant (Mental T3): once per Manifest, reroll a missed attack roll for the Enhance cost (keeping its Advantage/Disadvantage).
    let extra = "";
    if (chantable(attacker, o, m, reroll) && !isDeclined(attacker, "chant")) {
      const cost = minOf(attacker, R.KINDS[R.wonderById(m.wonder).kind].stat);
      const act = { id: "chant", label: "Chant: reroll", tip: "Reroll the missed attack roll once (keeps its Advantage/Disadvantage; this does not Enhance it)", cost: `⚡ ${cost}`, caster: attacker.uuid, target: target.uuid, mode: m.mode, re: { ...reroll, keepNet: true, stacks: o.stacks ?? 0, melee: !!o.melee, msg: attackMessage, index }, m, range: m.range };
      await post(attacker, { title: `${esc(attacker.name)} — Chant`, body: wonders.actButtons([act]), flags: { flowstate: { mentalAct: { acts: [act] } } } });
      extra = " Chant can reroll it.";
    }
    return { html: `<div class="fs-notes">${esc(mode?.name ?? "The Mode")} misses ${esc(target.name)}.${extra}${missAuto}</div>` };
  }
  return landManifest({ attacker, target, o, m, mode, result, stacksBase: o.stacks ?? 0, index, attackMessage });
}

/** Can Chant (Mental T3) reroll this missed Manifest? (Once per Manifest; not an Area one, a spread one, or one with no dodge to roll against.) */
const chantable = (attacker, o, m, reroll) => theory(attacker) >= 3 && !o.area && !m.chanted && !m.spread && reroll?.dodge !== null && reroll?.dodge !== undefined;

/**
 * Chant before Fortune's self hit: a Fortune Manifest that missed under one half would hit its caster, so they're asked first whether to Chant (pay the Enhance
 * cost, reroll keeping its Advantage/Disadvantage). Returns { total, result } of the reroll, or null (not offered, declined, or not affordable).
 */
export async function chantFortune({ attacker, o, m, entry, reroll }) {
  if (!chantable(attacker, o, m, reroll)) return null;
  const cost = minOf(attacker, R.KINDS[R.wonderById(m.wonder)?.kind ?? "dream"].stat);
  if (inActiveCombat(attacker) && energyHave(attacker) < cost) return null;
  const name = R.modeById(m.mode)?.name ?? "The Manifest";
  const ans = await charges.askFor(attacker, { react: "chant", title: "Chant", ok: "Reroll", html: `<p><strong>${esc(name)}</strong> missed with ${entry?.total ?? "?"} on a d${reroll.die}: under one half, so it would hit you.</p>
    <p><strong>Chant</strong> (⚡ ${cost}): reroll the attack roll (keeping its Advantage/Disadvantage). If the reroll misses, the self hit applies after all.</p>` });
  if (!ans || !(await pay(attacker, { energy: cost }, "Chant"))) return null;
  const r = await new Roll(poolFormula(1, reroll.die, reroll.net ?? 0)).evaluate();
  const result = resolveAttack(r.total, reroll.dodge);
  // Fortune can't crit: its band decides what a hit does, so the reroll is only a hit or a miss.
  await post(attacker, { title: `${esc(attacker.name)} — Chant`, rolls: [r], body: `<div class="fs-notes">Chant: new attack roll <strong>${r.total}</strong> against a dodge of ${reroll.dodge}: <strong>${result.hit ? "Hit" : "Miss"}</strong> (Fortune's Bands decide the rest).</div>` });
  return { total: r.total, result };
}

/** Chant and Make Clear: reroll the missed attack roll against the same dodge. */
export async function rerollAct(x) {
  const caster = await fromUuid(x.caster), target = await fromUuid(x.target);
  if (!caster || !target) return false;
  const chant = x.id === "chant";
  if (chant) {
    const cost = minOf(caster, R.KINDS[R.wonderById(x.m.wonder).kind].stat);
    if (!(await pay(caster, { energy: cost }, "Chant"))) return false;
  }
  const r = await new Roll(poolFormula(1, x.re.die, x.re.keepNet ? x.re.net : 0)).evaluate();
  const result = resolveAttack(r.total, x.re.dodge);
  const label = chant ? "Chant" : "Make Clear";
  let riposteFlags = {};
  const outcome = chant && wondersE.isFortune(x.m) ? (result.hit ? "Hit (Fortune's Bands decide the rest)" : "Miss") : result.outcome;          // Fortune can't crit
  let html = `<div class="fs-notes">${label}: new attack roll <strong>${r.total}</strong> against a dodge of ${x.re.dodge}${x.re.keepNet ? "" : " (no Advantage/Disadvantage kept)"}: <strong>${outcome}</strong>.</div>`;
  if (chant && wondersE.isFortune(x.m)) {
    // Fortune can't crit: the reroll lands by its band (under one half hits you instead, whether or not it hit).
    const o = { stacks: x.re.stacks ?? 0, area: false, melee: !!x.re.melee };
    const f = await wondersE.fortuneResolve({ attacker: caster, target, o, result, entry: { total: r.total, die: x.re.die }, m: { ...x.m, chanted: true }, mode: R.modeById(x.m.mode), index: x.re.index ?? 0, attackMessage: x.re.msg ?? null });
    html += f?.html ?? `<div class="fs-notes">Still a miss.</div>`;
  } else if (result.hit) {
    if (chant) {
      const o = { stacks: x.re.stacks ?? 0, area: false, melee: !!x.re.melee };
      // The first roll was a miss: a melee miss already met Shatter, so the reroll doesn't strike the attack a second time.
      const landed = await landManifest({ attacker: caster, target, o, m: { ...x.m, chanted: true }, mode: R.modeById(x.m.mode), result, stacksBase: o.stacks, attackMessage: x.re.msg ?? null, index: x.re.index ?? 0, shattered: !!x.re.melee });
      html += landed.html;
      await wondersB.anyHit({ attacker: caster, target, result });          // Infuse (Destruction Tenet) also sees a Chant reroll that hits
      // A guard that took all the damage of the rerolled hit earns the same Riposte (and Dip's move, Redirect) the first card would have.
      if (landed.riposte) { const g = await guardRows(target, landed.riposte, o); html += g.html; if (g.riposte) riposteFlags = { guardRiposte: { defender: target.uuid, attacker: caster.uuid } }; }
    } else {
      html += `<div class="fs-result"><i class="fa-solid fa-hands-praying"></i> ${await applyWard({ attacker: caster, target, ward: { ...x.ward, critStacks: result.critStacks ?? (result.crit ? 2 : 0) } })}${result.crit ? "<br>Critical hit: the Ward's crit bonus applies." : ""}</div>`;
    }
  } else html += `<div class="fs-notes">Still a miss.</div>`;
  await post(caster, { title: `${esc(caster.name)} — ${label}`, rolls: [r], body: html, flags: { flowstate: { ...riposteFlags } } });
  return true;
}

/* -------------------------------------------- */
/*  Nightmare Wards: negate damage              */
/* -------------------------------------------- */

/**
 * Before damage lands: a Nightmare Ward may spend 1 RP to negate part of it, as many times as the owner likes ("Can be used multiple times per damage
 * instance"). Returns { amount, html }. A Premonition charge can negate a chunk too. Only the owner is asked; Echo, once it fully negates an
 * attack, keeps negating for free until the start of the owner's next turn.
 */
async function negate(actor, amount, type, { source = null, attacker = null, magic = false } = {}) {
  if (!actor || notCreature(actor) || amount <= 0 || !actor.isOwner) return { amount, html: "" };
  const icon = actor.system.icon;
  const p = icon?.system.profile;
  const notes = [];
  let left = amount;
  // Premonition (Dream): one stored charge negates a lump of damage (at most one charge per damage instance: Charges, Rules doc). Enhanced, it declared
  // a source: damage from it is Weakened first.
  for (const e of spellEffects(actor, "premonition")) {
    if (left <= 0) break;
    const d = e.flags.flowstate.spellEffect;
    const declared = !!d.declared && source === d.declared, weak = declared ? Math.floor(left / 2) : left;
    const yes = !!(await charges.askFor(actor, { react: "premonition", title: "Premonition", ok: "Consume", html: `<p>Consume a Premonition charge to negate up to <strong>${d.charge}</strong> of the ${weak} ${esc(type)} damage${declared ? ` (${left}, Weakened: it comes from the source you declared)` : ""}?</p>` }));
    if (!yes) continue;
    if (declared) {
      notes.push(`Premonition: the declared source (${sourceChoices()[d.declared] ?? d.declared}) gets a stack of Weakened, so ${left} becomes ${weak}`);
      left = weak; amount = left;
    }
    const n = Math.min(d.charge, left);
    left -= n;
    notes.push(`Premonition negates ${n}`);
    await e.delete();
    break;
  }
  if (!p?.valid || p.kind !== "negate" || left <= 0) return { amount: left, html: notes.length ? `<div class="fs-notes">${notes.join(" · ")}</div>` : "" };
  const startLeft = left;
  const form = R.FORMS[p.form];
  const align = alignmentOf(actor);
  const cats = damageCategories(type, magic);             // spell damage is Magical as well as its own type
  const th = theory(actor);
  const willMin = minOf(actor, "will");
  const per = (uses, enhanced, near, extra = 0) => {
    let n = enhanced ? p.enhancedAmount : p.amount;
    if (form.chooses) n = cats.includes(icon.system.chosen) ? p.amount : p.other;
    // Zealot: full negation at 2 or more Nightmare Alignment.
    if (form.needs === "deepNightmare") n = (R.alignedTo(align, "nightmare") && align.level >= 2) ? p.amount : p.other;
    if (form.near) n = near ? p.amount : p.other;
    if (form.grows) n += p.grows * (uses + (enhanced ? 1 : 0));
    return Math.floor(applyStacks(n, R.alignmentWard(align, p.align).stacks + extra));        // 2 Alignment: the bolded effect is Strengthened (and a crit on the activation roll)
  };
  // Echo: once it has fully negated an attack, it keeps working for free until your next turn.
  const echo = actor.getFlag("flowstate", "echoWard");
  let uses = 0, near = !!source?.near, enhancedUsed = false, weakened = false;
  const fight = inActiveCombat(actor) ? game.combat?.id ?? null : null;
  if (form.echo && echo && fight && echo.combat === fight && echo.n > 0) {
    const n = Math.min(left, echo.n * per(0, false, false));          // the free negation is Strengthened at 4 Alignment too
    left -= n;
    notes.push(`Echo negates ${n} for free (×${echo.n})`);
  }
  for (;;) {
    // Innate (Willpower Arts T3): your first Ward each turn costs no RP and is Enhanced for free; Innate Mastery (T5) gives your own roll against it Disadvantage.
    const innate = willTier(actor) >= 3 && inActiveCombat(actor) && !mark(actor, "innateTurn");
    if (left <= 0 || (!innate && (actor.system.rp?.value ?? 0) < 1 && inActiveCombat(actor))) break;
    const n = Math.min(left, per(uses, innate, near));
    const ask = await charges.askFor(actor, {
      react: "ward", title: `${p.name} Ward`,
      html: `<p><strong>${left}</strong> ${esc(type)} damage is coming. ${innate ? "<strong>Innate:</strong> this Ward costs no RP and is Enhanced. Negate" : "Spend 1 RP to negate"} up to <strong>${n}</strong> of it with ${esc(p.name)}?</p>
        ${form.near ? `<label class="fs-cast-mod"><input type="checkbox" name="near" ${near ? "checked" : ""}> The source is within my melee range (${Math.floor(applyStacks(p.amount, R.alignmentWard(align, p.align).stacks))} instead of ${Math.floor(applyStacks(p.other, R.alignmentWard(align, p.align).stacks))})</label>` : ""}
        ${th >= 1 && !innate ? `<label class="fs-cast-mod"><input type="checkbox" name="enhance"> <strong>Enhance</strong> <small>${willMin} Energy: ${esc(p.enhance)}</small></label>` : ""}
        ${willTier(actor) >= 2 ? `<label class="fs-cast-mod"><input type="checkbox" name="clear"> <strong>Make Clear</strong> <small>${willMin} Energy: Advantage on the activation roll, and one reroll if it misses</small></label>` : ""}
        <p class="hint">A Ward is used with a self attack roll: your attack roll against your own dodge roll. A miss still costs the RP and negates nothing.</p>
        ${uses ? `<small>Used ${uses} time${uses === 1 ? "" : "s"} already on this damage.</small>` : ""}`,
      ok: innate ? "Negate (Innate: free)" : "Negate (1 RP)"
    });                                          // asked of the Ward owner's player, whichever client is applying the damage
    if (!ask) break;
    near = form.near ? !!ask.near : near;
    const enh = innate || (!!ask.enhance && th >= 1);
    let nn = Math.min(left, per(uses, enh, near));
    const clear = !!ask.clear && willTier(actor) >= 2;
    if (!(await pay(actor, { rp: innate ? 0 : 1, energy: (enh && !innate ? willMin : 0) + (clear ? willMin : 0) }, `${p.name}'s Ward`))) break;
    if (innate) await setActorFlag(actor, "innateTurn", turnKey());
    const paidText = innate ? "Innate: free and Enhanced" : `1 RP${enh ? `, Enhanced for ${willMin} Energy` : ""}`;
    // Wards need an attack roll (Rules: "a self attack"): your attack roll against your own dodge roll. A miss spends the RP and negates nothing.
    const wfx = R.alignmentWard(align, p.align), pole = bestiary.wardNet(actor);          // Follow the Pole (Bestiary, Wonderborn T3): Advantage
    const dNet = wfx.dodgeNet + dodgeNetKnown(actor) - (innate && willTier(actor) >= 5 ? 1 : 0);          // Innate Mastery
    const dd = await new Roll(poolFormula(2, actor.system.derived.dodgeDie, dNet)).evaluate();
    let atk = await new Roll(poolFormula(1, actor.system.derived.attackDie, wfx.net + pole.net + (clear ? 1 : 0))).evaluate();
    if (pole.net) notes.push(pole.note);
    let res = resolveAttack(atk.total, dd.total);
    const rolls = [atk, dd];
    if (!res.hit && clear) { atk = await new Roll(poolFormula(1, actor.system.derived.attackDie, 0)).evaluate(); res = resolveAttack(atk.total, dd.total); rolls.push(atk); }
    if (wfx.autoHit && !res.hit) res = { ...res, hit: true, outcome: "Hit" };       // Alignment 4: it hits regardless; the roll only decides a crit
    await post(actor, { title: `${esc(actor.name)} — ${esc(p.name)} Ward`, rolls, body: `<div class="fs-notes">Attack roll <strong>${atk.total}</strong> against a dodge of <strong>${dd.total}</strong>${clear ? " (Make Clear)" : ""}: <strong>${res.hit ? "hit" : "miss"}</strong>.</div>` });
    if (!res.hit) { notes.push(`${p.name} misses (${paidText}; nothing negated)`); continue; }
    if (res.crit) nn = Math.min(left, per(uses, enh, near, res.critStacks ?? 2));          // a crit on the activation roll is doubly Strengthened
    left -= nn; uses++;
    if (enh) enhancedUsed = true;
    // Zealot, Enhanced at 4 Nightmare Alignment: the damage is Weakened when the activation roll crits (once per damage instance).
    if (enh && form.needs === "deepNightmare" && res.crit && R.alignedTo(align, "nightmare") && align.level >= 4 && !weakened) { weakened = true; const before = left; left = Math.floor(applyStacks(left, -1)); notes.push(`Zealot (critical, 4 Nightmare): the rest is Weakened, ${before} → ${left}`); }
    // Bane, Enhanced: incoming damage of the chosen type gets a stack of Weakened when the Ward hits (once per damage instance).
    if (enh && form.chooses && cats.includes(icon.system.chosen) && !weakened) { weakened = true; const before = left; left = Math.floor(applyStacks(left, -1)); notes.push(`Bane: the ${esc(type)} damage is Weakened, ${before} → ${left}`); }
    notes.push(`${p.name} negates ${nn} (${paidText})`);
  }
  if (form.echo && left <= 0 && amount > 0) {
    const cur = actor.getFlag("flowstate", "echoWard");
    if (fight) await setActorFlag(actor, "echoWard", { combat: fight, n: (cur?.combat === fight ? cur.n : 0) + 1 });          // cleared at the start of your turn (turnStart)
    notes.push("Echo: it now negates every instance of damage for free until your next turn, and stacks");
  }
  // Warden and Riposte (Enhanced): once the damage resolves, one attack at its source; on a hit the negated damage is dealt to them.
  const negated = startLeft - Math.max(0, left);
  let reflect = null;
  if (negated > 0 && form.reflect && icon.system && enhancedUsed && attacker) reflect = { kind: form.reflect, amount: negated, type, attacker };
  return { amount: Math.max(0, left), html: notes.length ? `<div class="fs-notes">${notes.map(esc).join(" · ")}</div>` : "", reflect, after: reflect ? () => reflectNow(actor, reflect) : null };
}

/** Run a Warden / Riposte reflect that `negate` handed back (it can travel as data: the damage may be applied on another client). */
const reflectNow = (actor, r) => reflectAttack(actor, r.kind, r.amount, r.type, r.attacker);

/** Warden (Ranged, within 100 ft) / Riposte (Melee with Advantage, within melee range): an attack roll at the damage's source for the damage that was negated. */
async function reflectAttack(actor, kind, amount, type, attackerUuid) {
  const src = await fromUuid(attackerUuid);
  if (!src || src.uuid === actor.uuid || notCreature(src)) return;
  const melee = kind === "melee";
  const reach = melee ? actor.system.derived?.size?.melee ?? 5 : 100;
  const a = attackerToken(actor), b = src.getActiveTokens?.()[0];
  if (a && b && globalThis.canvas?.grid) {
    if (tokenDistance(a, b) > reach) return post(actor, { title: `${esc(actor.name)} — ${melee ? "Riposte" : "Warden"}`, body: `<div class="fs-notes">${esc(src.name)} isn't within ${reach} ft: no attack is made.</div>` });
  }
  // Alignment shapes the Ward's attack roll (Advantage, half stealth at 3, hits regardless at 4): the reflect roll is the Ward's attack too.
  const wfx = R.alignmentWard(alignmentOf(actor), actor.system.icon?.system?.profile?.align), pole = bestiary.wardNet(actor);
  await performAttack(actor, { ...baseAttack, label: melee ? "Riposte (Ward)" : "Warden (Ward)", net: (melee ? 1 : 0) + wfx.net + pole.net, melee, area: false, dodgeNet: wfx.dodgeNet,
    notes: [`The ${amount} negated ${type} damage goes to ${src.name} on a hit`, ...(pole.net ? [pole.note] : []), ...(wfx.net > 0 ? [`${R.alignmentLabel(alignmentOf(actor))}: Advantage`] : []), ...(wfx.dodgeNet < 0 ? ["Half stealth: the target has Disadvantage on their dodge"] : []), ...(wfx.autoHit ? ["Alignment 4: hits regardless (the roll decides a crit)"] : [])],
    mental: { reflect: { amount, type }, caster: actor.uuid, autoHit: wfx.autoHit }, targetActors: [src] });
}

/* -------------------------------------------- */
/*  Psion Arts                                  */
/* -------------------------------------------- */

/** Sixth Sense: a Spot check for mental energies through any surface within 100 ft (1000 ft with Far Sight). */
export async function psionSense(actor) {
  const t = psionTier(actor);
  if (t < 1) return;
  const far = !!actor.getFlag("flowstate", "psion")?.farSight;
  const range = far ? 1000 : 100;
  await rollCheck(actor, "Psion Sense");
  const detail = t >= 5 ? "the individual mental stats and mental abilities (of stages you've reached) of those you detect, with direction and total Mind"
    : t >= 3 ? "the direction of a chosen mental energy and its total Mind" : "only how many mental energies are around you, not where";
  await post(actor, { title: `${esc(actor.name)} — Psion Sense`, body: `<div class="fs-notes">${t >= 3 ? "Primary" : "Secondary"} Psion within <strong>${range} ft</strong>${far ? " (Far Sight)" : ""}: on a success you learn ${detail}.</div>` });
}

/** Far Sight (Psion T2): 2 AP and energy equal to your total Mind. Psion Sense reaches 1000 ft and Ranged Manifestations 500 ft until your next turn. */
export async function farSight(actor) {
  if (psionTier(actor) < 2) return;
  const cost = { ap: 2, energy: mind(actor) };
  if (!(await pay(actor, cost, "Far Sight"))) return;
  const cur = actor.getFlag("flowstate", "psion") ?? {};
  await setActorFlag(actor, "psion", { ...cur, farSight: true });
  await post(actor, { title: `${esc(actor.name)} — Far Sight`, body: `<div class="fs-result">Psion Sense reaches <strong>1000 ft</strong> and Ranged Manifestations <strong>500 ft</strong> until the start of ${esc(actor.name)}'s next turn (pay ${cost.energy} Energy again then to keep it).</div>` });
}

/** Aura Sight (Psion T4): 2 AP and half your total Mind: a Spot check on everyone in Psion range, and Area Manifestations are doubled until your next turn. */
export async function auraSight(actor) {
  if (psionTier(actor) < 4) return;
  const cost = { ap: 2, energy: Math.floor(mind(actor) / 2) };
  if (!(await pay(actor, cost, "Aura Sight"))) return;
  const cur = actor.getFlag("flowstate", "psion") ?? {};
  await setActorFlag(actor, "psion", { ...cur, auraSight: true });
  await rollCheck(actor, "Aura Sight (Spot)");
  await post(actor, { title: `${esc(actor.name)} — Aura Sight`, body: `<div class="fs-result">A Spot check against everything within Psion range. Area Manifestations are <strong>doubled</strong> until the start of ${esc(actor.name)}'s next turn.</div>` });
}

/* -------------------------------------------- */
/*  Turn start                                  */
/* -------------------------------------------- */

/** Where this creature's token stands (for Anchor's "have not moved since the start of your turn"). */
const posOf = actor => { const t = actor?.getActiveTokens?.()[0]; return t ? { x: t.document?.x ?? t.x, y: t.document?.y ?? t.y } : null; };
const hasForm = (actor, form) => actor?.system?.icon?.system?.attuned && actor.system.icon.system.form === form;

/** Anchor: has the Ward's caster stayed put since their turn began? (Also true when we can't tell.) */
function anchorStill(casterUuid) {
  const c = fromUuidSync?.(casterUuid);
  const at = c?.getFlag?.("flowstate", "turnPos");
  const now = c ? posOf(c) : null;
  return !at || !now || (at.x === now.x && at.y === now.y);
}
/** Enhanced Anchor: does an Anchor effect on this creature still apply? */
function anchorWeak(actor) {
  return spellEffects(actor, "anchorWeak").some(e => anchorStill(e.flags.flowstate.spellEffect.caster));
}

/** Start of the Mental user's turn: Far Sight and Aura Sight lapse (Far Sight can be paid again). */
export async function turnStart(actor) {
  await wonders.pendingTurnStart(actor);
  if (actor.getFlag("flowstate", "stolenRoll")) await setActorFlag(actor, "stolenRoll", null);      // Larceny: a stolen roll lasts until your next turn
  if (actor.getFlag("flowstate", "echoWard")) await setActorFlag(actor, "echoWard", null);          // Echo's free negation lasts until now
  if (hasForm(actor, "anchor")) { const pos = posOf(actor); await setActorFlag(actor, "turnPos", pos); }
  const psion = actor.getFlag("flowstate", "psion");
  if (!psion) return;
  let next = { ...psion, auraSight: false };
  if (psion.farSight) {
    const cost = mind(actor);
    // Turn start runs on the client that advanced the combat (usually the GM's): ask the character's own player, not whoever is running this.
    const keep = psionTier(actor) >= 2 && energyHave(actor) >= cost
      ? !!(await charges.askFor(actor, { title: "Far Sight", ok: "Pay", html: `<p>${esc(actor.name)}: pay <strong>${cost}</strong> Energy to keep Far Sight for another turn?</p>` })) : false;
    if (keep && (await pay(actor, { energy: cost }, "Far Sight"))) next.farSight = true; else next.farSight = false;
  }
  await setActorFlag(actor, "psion", next.farSight || next.auraSight ? next : null);
}

/** Every creature we can see on the scene or in the world (actors and unlinked tokens). */
const everyActor = () => charges.everyActor();

/** Just before this creature's effects on others end (its turn has started): Perennial offers to reapply expiring Life effects; Reverie may be kept. */
async function beforeClear(actor) {
  for (const f of wonders.BEFORE_CLEAR) await f(actor);
  const acts = wonders.perennialActs(actor);
  if (acts.length && !isDeclined(actor, "perennial")) await post(actor, { title: `${esc(actor.name)} — Perennial`, body: wonders.actButtons(acts), flags: { flowstate: { mentalAct: { acts } } } });
  // Reverie: the shielding holds between turns as long as you are still at least 2 in a Dream Alignment as your turn starts (it is kept, so there is nothing to pay).
  const rev = [];
  for (const a of everyActor()) for (const e of spellEffects(a, "shield")) { const d = e.flags.flowstate.spellEffect; if (d.reverie && d.caster === actor.uuid) rev.push(e); }
  if (!rev.length) return;
  const al = alignmentOf(actor);
  const keep = al.kind === "dream" && al.level >= 2;
  for (const e of rev) await changeEffect(e, { "flags.flowstate.spellEffect.persistent": keep });
}

/* -------------------------------------------- */
/*  Mental Theory: Patron, Dismissing, Will of Body and Spirit */
/* -------------------------------------------- */

/** Patron (Mental T5): when you rest, pick a Wonder. Aligned to it, its Manifests can Enhance or Burst without the energy cost. */
export async function choosePatron(actor) {
  if (theory(actor) < 5) return;
  const known = R.knownWonders(trees(actor)).filter(w => w.modes.length);
  if (!known.length) return;
  const cur = actor.getFlag("flowstate", "patron");
  const out = await DialogV2().prompt({ window: { title: `Patron Wonder: ${actor.name}` }, rejectClose: false,
    content: `<div class="fs-field"><label>Patron Wonder</label><select name="w"><option value="">— None —</option>${known.map(w => `<option value="${esc(w.id)}" ${cur === w.id ? "selected" : ""}>${esc(w.name)} (${R.KINDS[w.kind].label})</option>`).join("")}</select></div>
      <p class="hint">While you're aligned to it (${known.map(w => R.KINDS[w.kind].label).filter((v, i, a) => a.indexOf(v) === i).join(" / ")}), you can Enhance or Burst it without paying the energy.</p>`,
    ok: { label: "Choose", callback: (event, button) => button.form.elements.w.value } });
  if (out === null || out === undefined) return;
  await setActorFlag(actor, "patron", out || null);
  const w = R.wonderById(out);
  await post(actor, { title: `${esc(actor.name)} — Patron`, body: `<div class="fs-result">${esc(actor.name)}'s Patron Wonder is ${w ? `<strong>${esc(w.name)}</strong>` : "none"}.</div>` });
}

/** After a rest: Patron (Mental T5) and Preordained. */
async function afterRest(actor) {
  await wonders.afterRest(actor);
  if (actor.isOwner !== false) await vigilRest(actor);          // a rest makes a Vigil whole
  if (theory(actor) >= 5 && actor.isOwner) await choosePatron(actor);
}

/** Dismissing Wonders: an attack roll at a creature carrying your Wonder effects (Range AP applies; they may dodge), or free on yourself. */
export async function dismiss(actor) {
  if (helpless(actor)) return ui.notifications.warn(`${actor.name} can't act.`);
  const mine = [];
  for (const a of everyActor()) for (const e of a.effects ?? []) {
    const d = e.flags?.flowstate?.spellEffect;
    if (!d || d.caster !== actor.uuid || e.flags.flowstate.ritualOf) continue;
    if (String(d.mode ?? "").startsWith("mental-") || d.ward || ["charge", "accretion", "undertow", "drowning", "adamant", "burden", "pending", "waste", "redirect", "anchorWeak", "premonition", "premeditated"].includes(d.kind) || d.below || d.mode === "verdant-soul") mine.push({ e, a, d });
  }
  if (!mine.length) return ui.notifications.info(`${actor.name} has no Wonder effects to dismiss.`);
  const out = await DialogV2().prompt({ window: { title: `Dismiss: ${actor.name}` }, rejectClose: false,
    content: `<div class="fs-field"><label>Dismiss</label><select name="e">${mine.map((x, i) => `<option value="${i}">${esc(x.e.name)} — on ${esc(x.a.name)}</option>`).join("")}</select></div>
      <div class="fs-field"><label>Range of the attack <small>(on someone else)</small></label><select name="range">${Object.entries(R.RANGES).filter(([k]) => k !== "area").map(([k, r]) => `<option value="${k}" ${k === "ranged" ? "selected" : ""}>${r.label} (${r.ap} AP)</option>`).join("")}</select></div>
      <p class="hint">Yours dismiss freely; on a creature you make an attack roll and they may dodge it.</p>`,
    ok: { label: "Dismiss", callback: (event, button) => formValues(button.form) } });
  if (!out) return;
  const pick = mine[Number(out.e)];
  if (!pick) return;
  // A Concentration's effects go freely, whoever carries them (and the Concentration ends with them).
  const cid = pick.e.flags?.flowstate?.spellEffect?.concentration;
  if (cid && concentration.list(actor).some(c => c.id === cid)) {
    await concentration.end(actor, cid, "dismissed");
    return post(actor, { title: `${esc(actor.name)} — Dismiss`, body: `<div class="fs-result">${esc(actor.name)} dismisses the Concentration on <strong>${esc(pick.e.name)}</strong>.</div>` });
  }
  if (pick.a.uuid === actor.uuid) {
    await changeEffect(pick.e, null);
    return post(actor, { title: `${esc(actor.name)} — Dismiss`, body: `<div class="fs-result">${esc(actor.name)} dismisses <strong>${esc(pick.e.name)}</strong>.</div>` });
  }
  const range = R.RANGES[out.range] ? out.range : "ranged";
  if (!(await pay(actor, { ap: R.RANGES[range].ap }, "dismissing a Wonder"))) return;
  return performAttack(actor, { ...baseAttack, label: `Dismiss ${pick.e.name}`, net: 0, melee: range === "melee", area: false,
    notes: [`Dismissing ${pick.e.name} on ${pick.a.name} (${R.RANGES[range].label})`], mental: { dismiss: { effects: [pick.e.uuid] }, caster: actor.uuid }, targetActors: [pick.a] });
}

/** Will of Body and Spirit (Mental T5): after a Martial or Magic attack, a Manifest whose Range costs the same AP is free (RP attacks need Burst). */
async function attackCost(actor, cost) {
  if (theory(actor) < 5 || !actor.isOwner || isDeclined(actor, "wobs")) return;
  if (!R.knownWonders(trees(actor)).some(w => w.modes.length)) return;
  const n = cost.ap > 0 ? cost.ap : cost.rp;
  if (![1, 2, 3].includes(n)) return;
  const act = { id: "wobs", label: "Manifest (Will of Body and Spirit)", tip: `Manifest a Wonder whose Range costs ${n} ${cost.ap > 0 ? "AP" : "RP"}, with no AP/RP of its own${cost.ap > 0 ? "" : " (Burst: its Enhance energy still applies)"}`, cost: "free",
    caster: actor.uuid, ap: cost.ap > 0 ? n : 0, rp: cost.ap > 0 ? 0 : n };
  await post(actor, { title: `${esc(actor.name)} — Will of Body and Spirit`, body: wonders.actButtons([act]), flags: { flowstate: { mentalAct: { acts: [act] } } } });
}

/** Chant, Make Clear and Will of Body and Spirit buttons (wonders.runAct hands them over). */
export async function theoryAct(x) {
  if (x.id === "wobs") {
    const caster = await fromUuid(x.caster);
    const res = await manifest(caster, null, { wobs: { ap: x.ap, rp: x.rp } });
    return !!res;
  }
  return rerollAct(x);
}

/** A button on one of our follow-up cards: run that ability. Marks it used with a card of its own. */
async function act(message, i) {
  const x = message.getFlag("flowstate", "mentalAct")?.acts?.[Number(i)];
  if (!x) return;
  if (game.messages.find(m => { const f = m.getFlag("flowstate", "mentalActDone"); return f?.card === message.id && f.i === Number(i); })) return ui.notifications.info("Already used.");
  const done = x.id === "perennial" ? await wonders.runPerennial(x) : await wonders.runAct(x);
  if (done) await post(await fromUuid(x.caster), { title: "Used", body: `<div class="fs-notes">${esc(x.label)}: used.</div>`, flags: { flowstate: { mentalActDone: { card: message.id, i: Number(i) } } } });
}
wonders.setMental(self);
/** Two die-size changes against one attack roll (Illuminate's and Wane's) add up. */
function dieAgainst(actor, target, opts) {
  const parts = [wondersC.attackDieAgainst(actor, target), wondersG.waneDie(actor, opts)].filter(x => x?.pen);
  return parts.length ? { pen: parts.reduce((n, x) => n + x.pen, 0), note: parts.map(x => x.note).join(" · ") } : null;
}
registerMental({ attackStart: async (actor, opts, targets) => esoteric.attackStart(actor, await wondersG.attackStart(actor, (await wondersC.attackStart(actor, opts, targets)) ?? opts), targets), attackDieAgainst: dieAgainst, dodgeDieAgainst: wondersC.dodgeDieAgainst, reflex: snappence.offerReflex, concentrate: concentration.damageCheck, combatStart: wondersB.combatStart, askFor: charges.askFor, momentumOffer: wonders.momentumOffer, onResolve, negate, reflect: reflectNow, turnStart, beforeClear, act, dodgeWaste: wonders.dodgeWaste, useWaste: wonders.useWaste, burdenNet: wonders.burdenNet, checkExecute: wonders.checkExecute, afterBreakFree: wonders.afterBreakFree, rest: afterRest, attackCost, anchorStill, anchorWeak,
  rollCharges: async ctx => { const a = await wondersB.onRollBuffs(ctx); const b = await charges.onRoll(ctx); return a && b ? { notes: [...a.notes, ...b.notes], rolls: [...a.rolls, ...b.rolls] } : a ?? b; },
  adjust: wondersB.adjust, blocked: wondersB.blocked, alterStacks: forging.alterStacks, damageStacks: wondersB.damageStacks, anyHit: async x => { await wondersB.anyHit(x); await wondersG.anyHit(x); await esoteric.anyHit(x); },
  pointsSpent: wondersG.pointsSpent, energyCost: wondersG.energyCost, growthDamage: wondersG.growthDamage, feed: wondersG.feed, graft: wondersG.graft, actionSpent: wondersG.actionSpent,
  resolveCharges: charges.afterResolve, damageCharges: charges.onDamage,
  encasements: wondersD.encasements, accretionAsk: wondersD.accretionAsk, accretionWorn: wondersD.accretionWorn, forcedMove: wondersD.forcedMove, voluntaryMove: wondersD.voluntaryMove, standUp: wondersD.standUp,
  attackNetBefore: wondersF.attackNetBefore, attackRolled: wondersF.attackRolled, dodgeNext: wondersF.dodgeNext, energySpent: wondersF.energySpent });
