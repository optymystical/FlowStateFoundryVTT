/**
 * Flow State core rules math.
 * Pure functions only (no Foundry globals) so they can be unit-tested outside Foundry.
 * Source of truth: "Flow State - Rules" (Ch3, Ch7, Ch8, Ch9, Ch10).
 */

export const STATS = {
  str:   { label: "Strength",     abbr: "Str",   group: "Body" },
  dex:   { label: "Dexterity",    abbr: "Dex",   group: "Body" },
  con:   { label: "Constitution", abbr: "Con",   group: "Body" },
  pon:   { label: "Ponderance",   abbr: "Pon",   group: "Mind" },
  snap:  { label: "Snappence",    abbr: "Snap",  group: "Mind" },
  will:  { label: "Willpower",    abbr: "Will",  group: "Mind" },
  reach: { label: "Reach",        abbr: "Reach", group: "Spirit" },
  grasp: { label: "Grasp",        abbr: "Grasp", group: "Spirit" },
  build: { label: "Build",        abbr: "Build", group: "Spirit" }
};

/** Ch7 Size Categories + Ch10 Terminal Velocity. physical = Strengthened(+)/Weakened(-) stacks on physical attacks. */
export const SIZES = {
  1: { maxMove: 10,  rations: 0.25, physical: -2, melee: 1,  space: "< 1 ft³",   height: 1,  terminal: 1, noFallDamage: true },
  2: { maxMove: 25,  rations: 0.5,  physical: -1, melee: 3,  space: "1–3 ft³",   height: 3,  terminal: 1 },
  3: { maxMove: 50,  rations: 1,    physical: 0,  melee: 5,  space: "3–5 ft³",   height: 5,  terminal: 2 },
  4: { maxMove: 100, rations: 2,    physical: 1,  melee: 10, space: "5–10 ft³",  height: 10, terminal: 3 },
  5: { maxMove: 200, rations: 4,    physical: 2,  melee: 20, space: "10–20 ft³", height: 20, terminal: 4 }
};
/** A creature's height in feet: the top of its Size's space (the user's ruling; the world data can change it per Size). */
export const heightFt = size => SIZES[Math.min(5, Math.max(1, Math.round(size || 3)))]?.height ?? 5;
/** Ch10: downward Force of at least the creature's height in feet knocks it prone, as well as the damage. */
export const downwardProne = (feet, size) => Math.floor(Number(feet) || 0) >= heightFt(size);

export const DAMAGE_TYPES = {
  physical: "Physical",
  heat: "Heat",
  cold: "Cold",
  acid: "Acid",
  radiation: "Radiation",
  arcane: "Arcane",
  supernatural: "Supernatural"
};

export const SENSE_LEVELS = { none: "None", secondary: "Secondary", primary: "Primary", heightened: "Heightened" };

const clampSize = size => Math.min(5, Math.max(1, Math.round(size || 3)));
/** A Size's row: past Size 5 (rare, the Bestiary's) everything stays Size 5's, but each Size above 5 adds one more Strengthen to unarmed and natural attacks. */
export const sizeRow = size => {
  const n = Math.round(size || 3);
  return n > 5 ? { ...SIZES[5], physical: SIZES[5].physical + (n - 5) } : SIZES[clampSize(n)];
};

/**
 * Equipment Size (Equipment doc; Carrying, Athletics Tier 0): an item has a Size like a creature's (0 for things made for Size 1 creatures). Weapons,
 * armor, Foci and Shrouds are generally one Size below their user, which is what an item with no Size of its own counts as; gear, two below (0 Load).
 * Size 2 is neutral: each Size above it is a Strengthened stack on the item's values (damage, Durability, Limit, a Foci's spells), each below a Weakened one.
 */
export const equipSize = (size, userSize = 3, below = 1) => (size === null || size === undefined || size === "" || Number.isNaN(Number(size))
  ? Math.max(0, clampSize(userSize) - below) : Math.max(0, Math.min(5, Math.round(Number(size)))));
export const equipStacks = size => size - 2;
/** Load (Carrying): two or more Sizes smaller than you 0, one smaller 1, your Size 6; larger can't be lifted, only dragged (null). */
export function loadFor(itemSize, carrierSize) {
  const d = clampSize(carrierSize) - itemSize;
  return d >= 2 ? 0 : d === 1 ? 1 : d === 0 ? 6 : null;
}
/**
 * Encumbrance (Athletics Tier 0): over 6 Load (8 with Strong Back, Athletics T4) you're Encumbered (+1 AP a move, no jumping); over 12 (16) you can't
 * move, unless Pack Mule (Hauling T4) makes you Overburdened instead (+2 AP a move, no movement abilities) up to 18 (24).
 */
export function encumbrance(load, { strongBack = false, packMule = false } = {}) {
  const enc = strongBack ? 8 : 6, stop = strongBack ? 16 : 12, mule = strongBack ? 24 : 18;
  if (load > stop && !(packMule && load <= mule)) return { state: "immobile", moveAP: 0, label: "Can't move", limit: stop };
  if (load > stop) return { state: "overburdened", moveAP: 2, label: "Overburdened", limit: mule };
  if (load > enc) return { state: "encumbered", moveAP: 1, label: "Encumbered", limit: stop };
  return { state: "free", moveAP: 0, label: "", limit: enc };
}

/** Ch3 Stat Bonus: +1 to every stat per 5 skill points. */
export const statBonus = sp => Math.floor(Math.max(0, sp) / 5);

/** Ch3/Ch7 Stat Minimum: 1/3 of the stat, rounded down. */
export const statMin = value => Math.floor(value / 3);

/** Ch7 Stat Checks: die size = 2 × stat. */
export const checkDie = value => Math.max(1, value * 2);

/** Ch8 Attacking: attack die size = total skill points. */
export const attackDie = sp => Math.max(1, sp);

/** Ch8 Dodging: two dice, each half total skill points (rounded down). */
export const dodgeDie = sp => Math.max(1, Math.floor(sp / 2));

/** Ch8 Health Points: (Con + Will + Build) × (Size × 3). */
export const maxHP = (con, will, build, size) => (con + will + build) * (clampSize(size) * 3);

/** Ch8 Pain Threshold: 1/4 of max HP, rounded down. */
export const painThreshold = (max, divisor = 2) => Math.floor(max / (Number(divisor) > 0 ? Number(divisor) : 2));          // half of max HP (Rules: Pain Threshold); the divisor is a hidden setting for testing

/** Ch8 HP regen per 8 hr rest: Con, Will, and Build minimums combined. */
export const restHeal = (con, will, build) => statMin(con) + statMin(will) + statMin(build);

/** Ch8 Energy: max = 5 × skill points; 1 AP recovers 1/10 max (rounded down). */
export const maxEnergy = sp => sp * 5;
export const energyRecover = max => Math.floor(max / 10);

/**
 * Ch8 Movement. Base speed is the Size's maximum. Speed penalties are percentages that add together (two 20%s are 40%), speed moves in
 * 5 ft increments (rounded down) and never drops below 5 ft.
 */
export function moveSpeed(size, penaltyPct = 0) {
  return speedFt(SIZES[clampSize(size)].maxMove, penaltyPct);
}

/** A speed (ft) less a percentage penalty: whole 5 ft increments rounding down (Rules doc), at least 5 ft after all reductions. */
export function speedFt(base, penaltyPct = 0) {
  const pct = Math.min(100, Math.max(0, Number(penaltyPct) || 0));
  return Math.max(5, Math.floor(base * (1 - pct / 100) / 5 + 1e-9) * 5);
}

/**
 * Dice pool formula with Advantage/Disadvantage stacks (Ch7).
 * Each stack adds one extra die; keep the best (adv) or worst (dis) `keep` dice.
 * net > 0 = advantage stacks, net < 0 = disadvantage stacks.
 */
/** Overwrite a roll's total (the dice stay as rolled; the card notes say what changed). A Foundry Roll's `total` is a getter, so a plain assignment throws. */
export function setRollTotal(r, n) {
  try { r._total = n; } catch (err) { /* read-only */ }
  if (r.total !== n) Object.defineProperty(r, "total", { value: n, configurable: true });
  return r;
}

export function poolFormula(keep, size, net = 0) {
  const extra = Math.abs(Math.trunc(net));
  if (!extra) return `${keep}d${size}`;
  return `${keep + extra}d${size}${net > 0 ? "kh" : "kl"}${keep}`;
}

/**
 * A character's stat points left to spend: their total is 3 per Skill Point (plus the carried remainder of granted points, `statCarry`), less what's in their
 * stats. The GM lowering a stat frees those points, raising one uses them, and nothing appears from nowhere; the total changes with Skill Points (or Grant
 * Points). Never below 0.
 */
export const statPointsLeft = ({ stats = {}, skillPoints = 0, statCarry = 0 } = {}) =>
  Math.max(0, 3 * (Number(skillPoints) || 0) + (Number(statCarry) || 0) - Object.keys(STATS).reduce((n, k) => n + (Number(stats?.[k]) || 0), 0));

/** Ch8 Strengthened/Weakened multiplier from net stacks. Str is additive +50%, Weak is multiplicative ×0.5. */
export const stackMultiplier = net => (net >= 0 ? 1 + 0.5 * net : Math.pow(0.5, -net));

/** Apply net Strengthened/Weakened stacks to a value, rounding down with no minimum. */
export const applyStacks = (value, net) => Math.floor(value * stackMultiplier(net));

/**
 * Ch8 Attack vs Dodge.
 * Hit if attack ≥ dodge. Crit if attack ≥ 2 × dodge (2 Strengthened stacks).
 */
export function resolveAttack(attack, dodge) {
  const hit = attack >= dodge;
  const crit = hit && attack >= dodge * 2;
  return { hit, crit, doubleCrit: false, critStacks: crit ? 2 : 0, outcome: crit ? "Critical Hit" : hit ? "Hit" : "Miss" };
}

/**
 * Ch8 Sneak Attack from full stealth: no dodge; auto hit.
 * Crit if attack ≥ target's dodge die size; double crit (4 stacks) if ≥ 2× that.
 */
export function resolveFullStealth(attack, targetDodgeDie) {
  const doubleCrit = attack >= targetDodgeDie * 2;
  const crit = attack >= targetDodgeDie;
  const critStacks = doubleCrit ? 4 : crit ? 2 : 0;
  return { hit: true, crit, doubleCrit, critStacks, outcome: doubleCrit ? "Double Crit" : crit ? "Critical Hit" : "Hit" };
}

/**
 * Ch10 Force resolution. Returns feet pushed.
 * 1) subtract Lift; 2) subtract half Max HP unless falling via Gravity; 3) divide by 10, rounded down.
 */
export function resolveForce(force, { lift = 0, maxHp = 0, falling = false } = {}) {
  let remaining = force - Math.max(0, lift);
  if (remaining <= 0) return 0;
  if (!falling) remaining -= Math.floor(maxHp / 2);
  if (remaining <= 0) return 0;
  return Math.floor(remaining / 10);
}

/** Ch10 Force Damage: 3 × untraveled feet (partial feet are dropped, so it rounds down). */
/** Non-Archetypal object materials (Rules, Ch10): Durability and Limit are the Body times these, rounded down. */
export const OBJECT_DENSITY = {
  powder: { label: "Powder / Liquid", durability: 1, limit: 1 }, soft: { label: "Soft", durability: 2, limit: 0.25 }, hard: { label: "Hard", durability: 4, limit: 0.5 },
  dense: { label: "Dense", durability: 8, limit: 1 }, superdense: { label: "Super Dense", durability: 16, limit: 2 }
};
export const objectStats = (body, density = "soft") => {
  const d = OBJECT_DENSITY[density] ?? OBJECT_DENSITY.soft, b = Math.max(0, Math.floor(body) || 0);
  return { body: b, durability: Math.floor(b * d.durability), limit: Math.floor(b * d.limit) };
};
/** Attacking an object: it always hits; the attack roll only decides a crit, at or above its Body (Grade × 10 with no Body). */
export const objectCrit = (roll, body, grade = 1) => roll >= (body > 0 ? body : Math.max(1, grade) * 10);
/** Terminal Velocity: how many rounds of falling it takes a creature of this Size to stop accelerating (Size 1 also takes no fall damage). */
export const TERMINAL_ROUNDS = { 1: 1, 2: 1, 3: 2, 4: 3, 5: 4 };
/** The downward Gravity Force after `rounds` of falling: Max HP × the world's gravity (G) for each round, up to Terminal Velocity. */
export const gravityForce = ({ gravity = 1, maxHp = 0, rounds = 1, size = 3 }) => Math.floor(Math.max(0, gravity) * Math.max(0, maxHp) * Math.min(Math.max(1, rounds), TERMINAL_ROUNDS[size] ?? 2));
/** Feet fallen from a Gravity Force: Lift comes off first, then it's divided by 10 (no half-Max-HP step when falling via Gravity). */
export const fallFeet = (force, lift = 0) => Math.max(0, Math.floor((force - Math.max(0, lift)) / 10));
/** What a creature's Lift does against its current Gravity Force: "full" (no gravity while stabilized), "slow" (10 ft a round, no fall damage), or "none". */
export const liftBand = (lift, gForce) => (lift >= gForce && gForce > 0 ? "full" : lift * 2 >= gForce && lift > 0 ? "slow" : "none");
export const forceDamage = untraveledFeet => 3 * Math.floor(Math.max(0, untraveledFeet));

/** Ch8 Pushing: force = 5 × Strength. */
/** Pushing: Force = 5 × Strength (Shove, Strength T1: 10 ×). */
export const pushForce = (str, shove = false) => (shove ? 10 : 5) * str;

/**
 * Ch9 Slow/Haste tempo. Stacks cancel each other; ≥ ½ Pain Threshold = ±1 AP, ≥ Pain Threshold = ±2 AP.
 * Returns the AP change to movement cost (+ slower, − faster).
 */
export function tempoModifier(slow, haste, pain) {
  const net = slow - haste;
  const stacks = Math.abs(net);
  if (stacks === 0) return 0;
  const steps = stacks >= pain ? 2 : stacks >= pain / 2 ? 1 : 0;
  return net > 0 ? steps : -steps;
}

/**
 * Movement cost in AP (Ch8 Movement/Terrain, Ch9 Crouch/Prone/Stealth/Slow/Haste).
 * Posture/stealth terrain penalties act as rough (+1) or difficult (+2) and don't stack with each other, nor with the terrain the creature stands in
 * (`terrain`: 0, 1 or 2 from terrain regions): the worst one applies.
 * If haste pushes the cost below 1 AP, you instead move multiple increments for 1 AP.
 */
export function movementCost({ prone = false, crouch = false, stealth = false, tempo = 0, base = 1, terrain: ground = 0 } = {}) {
  const terrain = Math.max(prone ? 2 : crouch || stealth ? 1 : 0, ground);
  const cost = base + terrain + tempo;
  if (cost >= 1) return { ap: cost, multiplier: 1 };
  return { ap: 1, multiplier: 1 + (1 - cost) };
}

/** Everything derivable from base stats, skill points, and size. */
/**
 * Max HP that rose because stats or Skill Points did takes current HP up with it: how much to add. 0 when the change touched neither, when the
 * Max HP didn't rise (it fell, or it wasn't known before), or when the same change set current HP itself.
 */
export function hpRiseFor(changed, was, now) {
  const s = changed?.system ?? {};
  if (!s.stats && s.skillPoints === undefined) return 0;
  if (s.hp?.value !== undefined) return 0;
  return Number.isFinite(was) && Number.isFinite(now) && now > was ? now - was : 0;
}

export function deriveCharacter({ stats, skillPoints, size, hpLost = 0, omen = false, painDivisor = 2 }) {
  // An Omen's (Esoteric Arts) skill points only set its dice: no stat bonus from them, and its Energy is 5 × its skill points.
  const bonus = omen ? 0 : statBonus(skillPoints);
  const effective = {};
  let total = 0;
  for (const key of Object.keys(STATS)) {
    const value = (stats[key] ?? 0) + bonus;
    effective[key] = { base: stats[key] ?? 0, value, die: checkDie(value), min: statMin(value) };
    total += value;
  }
  const e = k => effective[k].value;
  const hpFull = maxHP(e("con"), e("will"), e("build"), size);
  const hpMax = hpFull - Math.max(0, hpLost);
  return {
    bonus,
    effective,
    totalStats: total,
    hpMax,
    pain: painThreshold(hpFull, painDivisor),          // Max HP loss doesn't lower the Pain Threshold
    restHeal: restHeal(e("con"), e("will"), e("build")),
    energyMax: omen ? 5 * (Number(skillPoints) || 0) : maxEnergy(skillPoints),
    energyRecover: energyRecover(omen ? 5 * (Number(skillPoints) || 0) : maxEnergy(skillPoints)),
    attackDie: attackDie(skillPoints),
    dodgeDie: dodgeDie(skillPoints),
    move: moveSpeed(size),
    size: sizeRow(size)
  };
}

/* -------------------------------------------- */
/*  Ignite and the Stain variants               */
/* -------------------------------------------- */

/** Stain variants: normal, Solid (6 AP to remove, separately), Searing (Ignite + Stain), Frozen (6 AP, drains Energy), Electric (can't be removed). */
export const STAIN_VARIANTS = {
  stain: { label: "Stain", ap: 3 }, solid: { label: "Solid Stain", ap: 6 }, searing: { label: "Searing Stain", ap: 3 },
  frozen: { label: "Frozen Stain", ap: 6 }, electric: { label: "Electric Stain", ap: null }
};
const SPECIAL_STAINS = ["searing", "frozen", "electric"];
/** Ignite counts Searing Stains too ("both Ignite and Stain stacks for all purposes"). */
export const igniteTotal = c => (c?.ignite ?? 0) + (c?.searing ?? 0);
/** Every kind of Stain stack. */
export const stainTotal = c => Object.keys(STAIN_VARIANTS).reduce((n, k) => n + (c?.[k] ?? 0), 0);
/** Melt (Acid): how many of a holder's Stain stacks came from a Spell with Melt (`melted`, kept beside the stacks; never more than the Stains there are). */
export const meltedTotal = c => Math.max(0, Math.min(Math.floor(c?.melted ?? 0), stainTotal(c)));
/** The Melted ones among `n` of a holder's Stain stacks: every kind of Stain has the same share. */
export function meltedPart(c, n) {
  const all = stainTotal(c);
  return all > 0 && n > 0 ? Math.min(n, Math.round(n * meltedTotal(c) / all)) : 0;
}

/**
 * The conditions after adding stacks (a flat { key: value } update). Searing, Frozen and Electric Stains override the other Stain types.
 * `c` = current { ignite, stain, solid, searing, frozen, electric, melted }. `melted`: how many of the new Stain stacks came from a Spell with Melt
 * (the result then carries the holder's new `melted` count, as it does when an override takes Melted stacks away).
 */
export function addStacks(c, kind, n, { melted = 0 } = {}) {
  const out = {};
  const amount = Math.max(0, Math.floor(n));
  if (!amount) return out;
  if (kind === "ignite") return { ignite: (c?.ignite ?? 0) + amount };
  let melt = meltedTotal(c);
  if (SPECIAL_STAINS.includes(kind)) {
    melt = meltedPart(c, c?.[kind] ?? 0);          // the other kinds are overridden, and their Melted stacks go with them
    for (const k of Object.keys(STAIN_VARIANTS)) out[k] = k === kind ? (c?.[k] ?? 0) + amount : 0;
  } else out[kind] = (c?.[kind] ?? 0) + amount;
  melt += Math.min(amount, Math.max(0, Math.floor(Number(melted) || 0)));
  if (melt !== (c?.melted ?? 0)) out.melted = melt;
  return out;
}

/** The conditions after every stack of one kind is removed (a flat update): its Melted stacks go with it. */
export function dropStacks(c, kind) {
  const out = { [kind]: 0 };
  if (kind !== "ignite" && (c?.melted ?? 0) > 0) out.melted = meltedTotal(c) - meltedPart(c, c?.[kind] ?? 0);
  return out;
}

/** Freeze every Stain the creature has into Frozen Stains (Cold + Acid), adding `extra` new stacks. */
export function freezeStains(c, extra = 0) {
  const total = stainTotal(c) + Math.max(0, Math.floor(extra));
  return Object.fromEntries(Object.keys(STAIN_VARIANTS).map(k => [k, k === "frozen" ? total : 0]));
}

/** Damage and Energy loss from a set of conditions at the end of the creature's turn. `melted`: how much of each comes from Melted Stains (Melt: Strengthened against objects). */
export function tickAmounts(c) {
  const acid = (c?.stain ?? 0) + (c?.solid ?? 0) + (c?.searing ?? 0) + (c?.frozen ?? 0);
  return {
    heat: (c?.ignite ?? 0) + (c?.searing ?? 0),
    acid,
    radiation: c?.electric ?? 0,
    energy: c?.frozen ?? 0,
    melted: { heat: meltedPart(c, c?.searing ?? 0), acid: meltedPart(c, acid), radiation: meltedPart(c, c?.electric ?? 0) }
  };
}
