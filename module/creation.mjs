/**
 * Character creation rules: budgets, validation, and the actor data the GM creates.
 * Pure functions (no Foundry globals) so both the player's wizard and the GM's validation use the same logic.
 */
import { STATS, deriveCharacter } from "./rules.mjs";
import {
  WEAPON_TYPES, WEIGHTS, WEAPON_MATERIALS, ARMOR_WEIGHTS, ARMOR_MATERIALS, RARITIES, rarityKey, rarityRank, weaponProfile, armorProfile
} from "./martial.mjs";
import * as skills from "./skills.mjs";
import { parseEnergyCost, stripEnergyCost } from "./energy.mjs";

/**
 * A skill tree entry in a few words for the creation wizards: its first sentence or two (at most about `max` characters, cut at a word), with the Energy cost
 * pulled out as `cost` ("half of your PON min, rounded down"), its sub-points (`sub`: Fortune's and Ruin's Bands) kept as a list, and the whole text kept as
 * `full` for a tooltip.
 */
export function entryBlurb(entry, max = 170) {
  const raw = String(entry?.text ?? "").trim();
  const cost = parseEnergyCost(raw) ? (/Cost:\s*Energy equal to ([^.]*)\./i.exec(raw)?.[1] ?? "").trim() : "";
  const body = stripEnergyCost(raw);
  const sentences = body.match(/[^.!?]+[.!?]+(\s|$)|[^.!?]+$/g) ?? [body];
  let out = "";
  for (const s of sentences) {
    if (out && (out + s).length > max) break;
    out += s;
  }
  out = out.trim();
  if (out.length > max) out = `${out.slice(0, max).replace(/\s+\S*$/, "")}…`;
  else if (out.length < body.length) out = `${out} …`;
  const sub = Array.isArray(entry?.sub) ? entry.sub : [];
  return { name: entry?.name ?? "", text: out, cost, full: [raw, ...sub].join(" · "), sub };
}
import { FOCI_TYPES, SHROUD_TYPES, AFFIXES, AFFIX_RARITIES, AFFIX_SIDES } from "./magic.mjs";
import { FORMS } from "./mental-rules.mjs";
import { ITEM_CATALOG, isGenerated, itemData } from "./catalog.mjs";
import { POTIONS, lesserPotions, potionKey } from "./consumables-rules.mjs";
import { freeTreesFor, cultureErrors, ancestrySize, GLAND_ELEMENTS, ANCESTRIES } from "./abc-rules.mjs";

// 45 stat points (15 Skill Points) plus the Background's 15 free points of trees (Flow State - ABCs).
export const DEFAULT_RULES = { statPoints: 45, items: 4, maxRarity: "uncommon", grade: 10 };
/** The Notes step's roleplay details (all optional), kept in `system.details`. */
export const DETAIL_FIELDS = { age: "Age", pronouns: "Pronouns", height: "Height", weight: "Weight", appearance: "Appearance", personality: "Personality", goals: "Goals", backstory: "Backstory" };
/** A choice's ABC part made safe: only known keys, as strings (picks and alloc as maps). */
export function cleanAbc(abc = {}) {
  const str = v => String(v ?? "").slice(0, 80);
  const picks = Object.fromEntries(Object.entries(abc.picks ?? {}).map(([k, v]) => [str(k), str(v)]));
  const alloc = Object.fromEntries(Object.entries(abc.alloc ?? {}).map(([k, v]) => [str(k), Math.max(0, Math.min(5, Math.trunc(Number(v) || 0)))]).filter(([, v]) => v > 0));
  return { ancestry: str(abc.ancestry), wasteling: !!abc.wasteling, background: str(abc.background), focus: str(abc.focus), picks, alloc, homeland: str(abc.homeland), circle: str(abc.circle),
    element: GLAND_ELEMENTS[abc.element] ? abc.element : "", element2: GLAND_ELEMENTS[abc.element2] ? abc.element2 : "" };
}
export const cleanDetails = (details = {}) => Object.fromEntries(Object.keys(DETAIL_FIELDS).map(k => [k, String(details?.[k] ?? "").slice(0, 4000)]).filter(([, v]) => v.trim()));
/** Ammunition given with each starting ranged weapon (per weapon, by its ammo type; at most 100 per type). */
export const STARTING_AMMO = 20;
export const DEFAULT_IMG = "icons/svg/mystery-man.svg";

export const emptyStats = () => Object.fromEntries(Object.keys(STATS).map(k => [k, 0]));
export const statTotal = stats => Object.keys(STATS).reduce((n, k) => n + (Number(stats[k]) || 0), 0);
const skillPointsFor = statPoints => Math.floor(statPoints / 3);

const rarityOk = (rarity, max) => rarityRank(rarity) <= rarityRank(max);
/** Something a world still offers: it exists and the GM hasn't hidden it (World data). */
const offered = e => !!e && !e.hidden;

/** Materials a starting item may use: valid for the weight and within the rarity cap. */
export function allowedMaterials(kind, weight, maxRarity) {
  const table = kind === "armor" ? ARMOR_MATERIALS : WEAPON_MATERIALS;
  return Object.fromEntries(Object.entries(table)
    .filter(([, m]) => !m.hidden && m.weights[weight] && rarityOk(m.rarity, maxRarity))
    .map(([k, m]) => [k, `${m.label} (${RARITIES[m.rarity]})`]));
}

/** The GM's named catalog items a starting character may pick (within the rarity cap, not hidden). Misc items aren't equipment picks. */
export function allowedNamed(maxRarity) {
  return Object.fromEntries(Object.entries(ITEM_CATALOG).filter(([k, e]) => !isGenerated(k) && !e.hidden && e.type !== "gear" && rarityOk(e.rarity ?? "common", maxRarity))
    .sort(([, a], [, b]) => a.name.localeCompare(b.name)).map(([k, e]) => [k, `${e.name} (${RARITIES[e.rarity] ?? e.rarity})`]));
}
/**
 * What kinds of starting item a character can use, from its effective stats (with the Stat Bonus): a weapon needs 10 Strength or Dexterity (it rolls a
 * die per full 10 of its stat), armor 10 Constitution, a Foci 10 Reach or Grasp, a Shroud 10 Build, an Icon 10 Ponderance, Snappence or Willpower, and
 * an Affix a Foci or Shroud to work through. The wizard hides the others' Add buttons and a slot of one is refused. Potions are for anyone.
 */
export const USABLE_AT = 10;
export function usableKinds(effective = {}) {
  const v = k => Number(effective?.[k]?.value ?? effective?.[k]) || 0, at = (...ks) => ks.some(k => v(k) >= USABLE_AT);
  const k = { weapon: at("str", "dex"), armor: at("con"), foci: at("reach", "grasp"), shroud: at("build"), icon: at("pon", "snap", "will"), potion: true };
  k.affix = k.foci || k.shroud;
  return k;
}
/** Why a kind of item can't be used yet, for the wizard's note. */
export const UNUSABLE_WHY = { weapon: "a weapon needs 10 Strength or Dexterity", armor: "armor needs 10 Constitution", foci: "a Foci needs 10 Reach or Grasp",
  shroud: "a Shroud needs 10 Build", icon: "an Icon needs 10 Ponderance, Snappence or Willpower", affix: "an Affix needs a Foci or Shroud you can use (10 Reach, Grasp or Build)" };
/** The kind a slot counts as for usableKinds (a named item by its type). */
export const slotKind = s => (s?.kind === "named" ? ITEM_CATALOG[s.key]?.type ?? "named" : s?.kind);

/** Is this slot (or catalog entry) armor? A named entry counts as what it is. */
export const slotIsArmor = s => s?.kind === "armor" || (s?.kind === "named" && ITEM_CATALOG[s.key]?.type === "armor");

/** A fresh equipment slot, already pointing at valid choices. */
export function newSlot(kind, maxRarity) {
  if (kind === "named") return { kind, key: Object.keys(allowedNamed(maxRarity))[0] ?? "" };
  if (kind === "potion") return { kind, potion: Object.keys(lesserPotions())[0] ?? "" };
  if (kind === "foci") return { kind, fociType: "rod" };
  if (kind === "shroud") return { kind, shroudType: "bastion" };
  if (kind === "icon") return { kind, iconForm: firstForm(maxRarity) };
  if (kind === "affix") return { kind, affix: Object.keys(allowedAffixes(maxRarity))[0] ?? "", side: "offensive" };
  const slot = kind === "armor" ? { kind, weight: "light" } : { kind, type: "bladed", weight: "light" };
  slot.material = Object.keys(allowedMaterials(kind, slot.weight, maxRarity))[0] ?? "";
  return slot;
}

/** Icon Forms a starting character may pick (within the rarity cap, not hidden). */
export function allowedForms(maxRarity) {
  return Object.fromEntries(Object.entries(FORMS).filter(([, f]) => !f.hidden && rarityOk(f.rarity, maxRarity))
    .map(([k, f]) => [k, `${f.name} (${RARITIES[rarityKey(f.rarity)] ?? f.rarity})`]));
}
const firstForm = maxRarity => { const ok = allowedForms(maxRarity); return ok.aegis ? "aegis" : Object.keys(ok)[0] ?? ""; };

/** Affixes a starting character may pick (within the rarity cap). */
export function allowedAffixes(maxRarity) {
  return Object.fromEntries(Object.entries(AFFIXES).filter(([, a]) => !a.hidden && rarityOk(a.rarity, maxRarity))
    .map(([k, a]) => [k, `${a.label} (${AFFIX_RARITIES[a.rarity]})`]));
}

/** Keep a slot valid after a change (e.g. weight changed so the material no longer fits). */
export function normalizeSlot(slot, maxRarity) {
  const s = { ...slot };
  if (s.kind === "named") { const ok = allowedNamed(maxRarity); if (!ok[s.key]) s.key = Object.keys(ok)[0] ?? ""; return s; }
  if (s.kind === "potion") { const ok = lesserPotions(); if (!ok[s.potion]) s.potion = Object.keys(ok)[0] ?? ""; return s; }
  if (s.kind === "foci") { if (!FOCI_TYPES[s.fociType]) s.fociType = "rod"; return s; }
  if (s.kind === "shroud") { if (!SHROUD_TYPES[s.shroudType]) s.shroudType = "bastion"; return s; }
  if (s.kind === "icon") { if (!allowedForms(maxRarity)[s.iconForm]) s.iconForm = firstForm(maxRarity); return s; }
  if (s.kind === "affix") {
    const allowed = allowedAffixes(maxRarity);
    if (!allowed[s.affix]) s.affix = Object.keys(allowed)[0] ?? "";
    if (!AFFIX_SIDES[s.side]) s.side = "offensive";
    return s;
  }
  if (s.kind === "weapon") {
    if (!WEAPON_TYPES[s.type] || s.type === "unarmed" || s.type === "improvised") s.type = "bladed";
    if (!WEIGHTS[s.weight]) s.weight = "light";
    // Multi-type starting weapons: checkboxes arrive as { extra: { type: bool } }.
    if (s.extra && typeof s.extra === "object") { s.extraTypes = Object.entries(s.extra).filter(([, v]) => v).map(([k]) => k); delete s.extra; }
    s.extraTypes = [...new Set((s.extraTypes ?? []).filter(k => WEAPON_TYPES[k] && k !== s.type && k !== "unarmed" && k !== "improvised"))];
  } else if (!ARMOR_WEIGHTS[s.weight]) s.weight = "light";
  const allowed = allowedMaterials(s.kind, s.weight, maxRarity);
  if (!allowed[s.material]) s.material = Object.keys(allowed)[0] ?? "";
  return s;
}

/** Display name for a starting item, e.g. "Light Bladed (Iron)". */
export function slotName(slot) {
  if (slot.kind === "named") return ITEM_CATALOG[slot.key]?.name ?? "Named item";
  if (slot.kind === "potion") return POTIONS[slot.potion]?.label ?? "Lesser potion";
  if (slot.kind === "foci") return `${FOCI_TYPES[slot.fociType]?.label ?? "Foci"} (Foci)`;
  if (slot.kind === "shroud") return `${SHROUD_TYPES[slot.shroudType]?.label ?? "Shroud"} (Shroud)`;
  if (slot.kind === "icon") return `${FORMS[slot.iconForm]?.name ?? "Icon"} (Icon)`;
  if (slot.kind === "affix") return `${AFFIXES[slot.affix]?.label ?? "Affix"} (${slot.side === "defensive" ? "Defensive " : ""}Affix)`;
  const mat = (slot.kind === "armor" ? ARMOR_MATERIALS : WEAPON_MATERIALS)[slot.material]?.label ?? "";
  if (slot.kind === "armor") return `${ARMOR_WEIGHTS[slot.weight]?.label ?? ""} Armor (${mat})`;
  const types = [slot.type, ...(slot.extraTypes ?? [])].map(k => WEAPON_TYPES[k]?.label ?? "").filter(Boolean).join("/");
  return `${WEIGHTS[slot.weight]?.label ?? ""} ${types} (${mat})`;
}

/** Derived numbers to preview while building. */
export function preview(choice, rules = DEFAULT_RULES) {
  const sp = skillPointsFor(rules.statPoints);
  const d = deriveCharacter({ stats: { ...emptyStats(), ...choice.stats }, skillPoints: sp, size: 3 });
  return { skillPoints: sp, hp: d.hpMax, pain: d.pain, energy: d.energyMax, move: d.move, attackDie: d.attackDie, dodgeDie: d.dodgeDie, effective: d.effective };
}

/** All problems with a creation choice. Empty array = OK to create. */
export function validate(choice, rules = DEFAULT_RULES) {
  const errors = [];
  if (!String(choice.name ?? "").trim()) errors.push("Give your character a name.");
  for (const k of Object.keys(STATS)) {
    const v = choice.stats?.[k];
    if (!Number.isInteger(v) || v < 0) errors.push(`${STATS[k].label} must be a whole number of 0 or more.`);
  }
  const spent = statTotal(choice.stats ?? {});
  if (spent > rules.statPoints) errors.push(`You've spent ${spent} stat points, but only ${rules.statPoints} are available.`);
  // Ancestry, Background and Culture (the free trees are worked out again from the choices, never taken from the client).
  const abc = cleanAbc(choice.abc);
  const free = freeTreesFor(abc);
  errors.push(...free.errors, ...cultureErrors(abc));
  if (ANCESTRIES[abc.ancestry]?.hidden) errors.push(`${ANCESTRIES[abc.ancestry].name} isn't an Ancestry this world offers.`);
  const items = choice.items ?? [];
  if (items.length > rules.items) errors.push(`You can pick at most ${rules.items} starting items.`);
  if (items.filter(slotIsArmor).length > 1) errors.push("You can start with at most one armor.");
  // What the character can use (its stats with the Stat Bonus): the wizard only offers those, and the GM's check refuses the rest.
  const usable = usableKinds(preview(choice, rules).effective);
  for (const [n, slot] of items.entries()) {
    const label = `Item ${n + 1}`;
    const kind = slotKind(slot);
    if (usable[kind] === false) errors.push(`${label}: ${slotName(slot)} can't be used yet (${UNUSABLE_WHY[kind]}).`);
    if (slot.kind === "potion") { if (!lesserPotions()[slot.potion]) errors.push(`${label}: pick a Lesser potion.`); continue; }
    if (slot.kind === "named") {
      const e = ITEM_CATALOG[slot.key];
      if (!e || isGenerated(slot.key) || e.hidden || e.type === "gear") { errors.push(`${label}: pick a named item.`); continue; }
      if (!rarityOk(e.rarity ?? "common", rules.maxRarity)) errors.push(`${label}: ${e.name} is above the ${RARITIES[rules.maxRarity]} limit.`);
      continue;
    }
    if (slot.kind === "foci") { if (!offered(FOCI_TYPES[slot.fociType])) errors.push(`${label}: pick a Foci type.`); continue; }
    if (slot.kind === "shroud") { if (!offered(SHROUD_TYPES[slot.shroudType])) errors.push(`${label}: pick a Shroud type.`); continue; }
    if (slot.kind === "icon") {
      const f = FORMS[slot.iconForm];
      if (!offered(f)) errors.push(`${label}: pick a Form.`);
      else if (!rarityOk(f.rarity, rules.maxRarity)) errors.push(`${label}: ${f.name} is above the ${RARITIES[rules.maxRarity]} limit.`);
      continue;
    }
    if (slot.kind === "affix") {
      const a = AFFIXES[slot.affix];
      if (!offered(a)) { errors.push(`${label}: pick an Affix.`); continue; }
      if (!rarityOk(a.rarity, rules.maxRarity)) errors.push(`${label}: ${a.label} is above the ${RARITIES[rules.maxRarity]} limit.`);
      if (!AFFIX_SIDES[slot.side]) errors.push(`${label}: pick the form ${a.label} is attuned to (Offensive or Defensive).`);
      continue;
    }
    const table = slot.kind === "armor" ? ARMOR_MATERIALS : WEAPON_MATERIALS;
    const mat = table[slot.material];
    if (!offered(mat)) { errors.push(`${label}: pick a material.`); continue; }
    if (slot.kind === "weapon" && (slot.type === "improvised" || !offered(WEAPON_TYPES[slot.type]))) { errors.push(`${label}: pick a weapon type.`); continue; }
    if (!rarityOk(mat.rarity, rules.maxRarity)) errors.push(`${label}: ${mat.label} is above the ${RARITIES[rules.maxRarity]} limit.`);
    const p = slot.kind === "armor"
      ? armorProfile({ weight: slot.weight, material: slot.material, grade: rules.grade }, 10)
      : weaponProfile({ type: slot.type, weight: slot.weight, material: slot.material, grade: rules.grade }, { str: 10, dex: 10 });
    if (!p.valid) errors.push(`${label}: ${p.error}`);
    if (slot.kind === "weapon" && slot.type === "unarmed") errors.push(`${label}: Unarmed comes free; pick a different weapon.`);
    if (slot.kind === "weapon" && slot.extraTypes?.length && !rules.multiType) errors.push(`${label}: starting weapons can't have extra types in this world.`);
  }
  errors.push(...validateTrees(choice.trees, skillPointsFor(rules.statPoints), { free: free.trees, ancestry: abc.ancestry, wasteling: !!abc.wasteling }));
  return errors;
}

/** Skill tree tiers picked at creation, keeping only real trees and whole tiers 0–5. */
export function cleanTrees(trees = {}) {
  const out = {};
  for (const [id, t] of Object.entries(trees ?? {})) {
    const tier = Math.trunc(Number(t) || 0);
    if (skills.treeById(id) && tier > 0) out[id] = Math.min(skills.MAX_TIER, tier);
  }
  return out;
}

/** The starting trees: the Background's free tiers, raised by what the player bought. */
export const withFree = (trees, free = {}) => {
  const out = cleanTrees(trees);
  for (const [id, t] of Object.entries(free ?? {})) out[id] = Math.max(out[id] ?? 0, t);
  return out;
};
/** Problems with the starting skill trees: budget (free tiers cost nothing) and requirements (an ancestry tree needs the character's Ancestry). */
export function validateTrees(trees, skillPoints, { free = {}, ancestry = null, wasteling = false } = {}) {
  const errors = [];
  const t = withFree(trees, free);
  const spent = skills.spentPoints(t, free);
  if (spent > skillPoints) errors.push(`Your skill trees cost ${spent} Skill Points, but you only have ${skillPoints}.`);
  for (const id of Object.keys(t)) {
    const tree = skills.treeById(id);
    if (!skills.isAvailable(t, tree, { ancestry, wasteling })) errors.push(`${tree.name} needs ${skills.requirementText(tree)}.`);
  }
  return errors;
}

/** Actor creation data for a validated choice, owned by `userId`. The sheet is locked (no creation mode). */
export function buildActorData(choice, rules, userId) {
  const img = String(choice.img || DEFAULT_IMG);
  const name = String(choice.name).trim();
  const spent = statTotal(choice.stats);
  const abc = cleanAbc(choice.abc);
  const free = freeTreesFor(abc).trees;
  const size = abc.ancestry ? ancestrySize(abc.ancestry) : 3;
  return {
    name, img, type: "character",
    ownership: { default: 0, [userId]: 3 },
    prototypeToken: { name, actorLink: true, disposition: 1, texture: { src: img } },
    system: {
      stats: { ...emptyStats(), ...choice.stats },
      skillPoints: skillPointsFor(rules.statPoints),
      unspentStats: rules.statPoints - spent,
      statCarry: rules.statPoints - 3 * skillPointsFor(rules.statPoints),          // so 3 × Skill Points + carry is the full total
      creation: false,
      size,
      trees: withFree(choice.trees, free),
      abc, freeTrees: free,
      details: cleanDetails(choice.details),
      currency: { ...(rules.currency ?? {}) }                       // the starting purse (each currency's starting amount)
    },
    items: startingItems(choice.items ?? [], rules),
    flags: { flowstate: { createdBy: userId } }
  };
}

/**
 * The items a new character starts with: Unarmed, the picked weapons/armor/Foci/Shrouds/Icons/Affixes, and 20 ammunition per starting ranged weapon
 * (one stack per ammo type, at most 100). The first Foci, Shroud and Icon start attuned, and so does every Affix (to the form picked).
 */
export function startingItems(slots, rules) {
  const out = [{
    name: "Unarmed", type: "weapon", img: "icons/skills/melee/unarmed-punch-fist.webp",
    system: { weaponType: "unarmed", weight: "light", material: "", equipped: true, secondHand: true }
  }];
  const ammo = {};
  let fociAttuned = false, shroudAttuned = false, iconAttuned = false;
  // Lesser potions (a starting item slot each): one stack per potion.
  const potions = {};
  for (const slot of slots) if (slot.kind === "potion" && POTIONS[slot.potion]) potions[slot.potion] = (potions[slot.potion] ?? 0) + 1;
  for (const [k, n] of Object.entries(potions)) if (ITEM_CATALOG[potionKey(k)]) out.push(itemData(potionKey(k), { system: { quantity: n } }));
  for (const slot of slots) {
    if (slot.kind === "potion") continue;
    // A named catalog item: a copy of it at the starting Grade (the first Foci, Shroud and Icon attuned, an Affix to its Offensive form).
    if (slot.kind === "named") {
      const e = ITEM_CATALOG[slot.key];
      if (!e || e.type === "gear") continue;
      const state = e.type === "affix" ? { side: "offensive", attuned: true } : e.type === "foci" ? { attuned: !fociAttuned, equipped: false }
        : e.type === "shroud" ? { attuned: !shroudAttuned } : e.type === "icon" ? { attuned: !iconAttuned } : { equipped: false };
      if (e.type === "foci") fociAttuned = true;
      if (e.type === "shroud") shroudAttuned = true;
      if (e.type === "icon") iconAttuned = true;
      out.push(itemData(slot.key, { grade: rules.grade, system: state }));
      const ammoType = e.type === "weapon" ? [e.system.weaponType, ...(e.system.extraTypes ?? [])].find(k => WEAPON_TYPES[k]?.ranged) : null;
      if (ammoType) ammo[ammoType] = Math.min(100, (ammo[ammoType] ?? 0) + STARTING_AMMO);
      continue;
    }
    if (slot.kind === "affix") {
      if (AFFIXES[slot.affix]) out.push({ name: AFFIXES[slot.affix].label, type: "affix", img: "icons/commodities/gems/gem-faceted-diamond-blue.webp",
        system: { affix: slot.affix, side: slot.side === "defensive" ? "defensive" : "offensive", attuned: true } });
      continue;
    }
    if (slot.kind === "foci") {
      out.push({ name: slotName(slot), type: "foci", img: "icons/weapons/wands/wand-gem-purple.webp",
        system: { fociType: slot.fociType, grade: rules.grade, attuned: !fociAttuned, equipped: false } });
      fociAttuned = true;
      continue;
    }
    if (slot.kind === "shroud") {
      out.push({ name: slotName(slot), type: "shroud", img: "icons/magic/defensive/shield-barrier-glowing-blue.webp",
        system: { shroudType: slot.shroudType, grade: rules.grade, attuned: !shroudAttuned } });
      shroudAttuned = true;
      continue;
    }
    if (slot.kind === "icon") {
      out.push({ name: slotName(slot), type: "icon", img: "icons/magic/holy/yin-yang-balance-symbol.webp",
        system: { form: slot.iconForm, grade: rules.grade, attuned: !iconAttuned } });
      iconAttuned = true;
      continue;
    }
    if (slot.kind === "armor") {
      out.push({ name: slotName(slot), type: "armor", system: { weight: slot.weight, material: slot.material, grade: rules.grade, equipped: false } });
      continue;
    }
    const extraTypes = rules.multiType ? slot.extraTypes ?? [] : [];
    out.push({ name: slotName(slot), type: "weapon",
      system: { weaponType: slot.type, weight: slot.weight, material: slot.material, grade: rules.grade, equipped: false, extraTypes } });
    const ammoType = [slot.type, ...extraTypes].find(k => WEAPON_TYPES[k]?.ranged);
    if (ammoType) ammo[ammoType] = Math.min(100, (ammo[ammoType] ?? 0) + STARTING_AMMO);
  }
  for (const [type, quantity] of Object.entries(ammo)) {
    out.push({ name: `${WEAPON_TYPES[type].label} Ammunition`, type: "gear", img: "icons/weapons/ammunition/arrows-bodkin-yellow-red.webp",
      system: { quantity, ammoType: type } });
  }
  return out;
}
