import { DialogV2 } from "./html.mjs";
import { getCurrencies } from "./currency.mjs";
import { currencyRows } from "./currency-rules.mjs";
import { STATS, SIZES, SENSE_LEVELS, DAMAGE_TYPES, STAIN_VARIANTS, OBJECT_DENSITY, meltedTotal } from "./rules.mjs";
import * as generic from "./generic.mjs";
import { ANCESTRIES, BACKGROUNDS, HOMELANDS, CIRCLES, GLAND_ELEMENTS } from "./abc-rules.mjs";
import { DETAIL_FIELDS } from "./creation.mjs";
import { notCreature, isObject } from "./kinds.mjs";
import { canBeBought } from "./shop-rules.mjs";
import { allActors } from "./ask.mjs";

/** The Notes tab's Ancestry, Background and Culture, and the wizard's roleplay details (editable by the owner). */
function abcView(actor) {
  const sys = actor.system, abc = sys.abc ?? {}, a = ANCESTRIES[abc.ancestry];
  const name = id => skills.treeById(id)?.name ?? id;
  return {
    canChange: game.user.isGM, ancestryId: abc.ancestry, ancestry: a ? `${abc.wasteling ? "Wasteling " : ""}${a.name}` : "", languages: a?.languages ?? "",
    backgroundId: abc.background, background: BACKGROUNDS[abc.background]?.name ?? "", focus: abc.focus ?? "",
    homeland: HOMELANDS.find(h => h.id === abc.homeland)?.name ?? "", circle: CIRCLES.find(c => c.id === abc.circle)?.name ?? "",
    element: [GLAND_ELEMENTS[abc.element], GLAND_ELEMENTS[abc.element2]].filter(Boolean).join(" / "),
    free: Object.entries(sys.freeTrees ?? {}).map(([id, t]) => `${name(id)} ${t}`).join(", "),
    details: actor.type === "character" ? Object.entries(DETAIL_FIELDS).map(([k, label]) => ({ k, label, value: sys.details?.[k] ?? "", long: ["appearance", "personality", "goals", "backstory"].includes(k) })) : []
  };
}
import * as consumables from "./consumables.mjs";
import * as ancestry from "./ancestry.mjs";
import {
  WEAPON_TYPES, WEIGHTS, WEAPON_MATERIALS, ARMOR_WEIGHTS, ARMOR_MATERIALS, THROW, RARITIES, materialsFor, describeTags, weaponProfile
} from "./martial.mjs";
import * as reactionRules from "./reactions.mjs";
import * as automationRules from "./automation-rules.mjs";
import * as actions from "./actions.mjs";
import * as casting from "./casting.mjs";
import * as fociEngine from "./foci.mjs";
import * as conjureEngine from "./conjure.mjs";

/** Does this actor have a Summon with Sense Swap? */
const conjureHasSenseSwap = actor => (globalThis.game?.actors ?? []).some(a => a.flags?.flowstate?.summon?.owner === actor.uuid && a.flags.flowstate.summon.senseSwap);
import * as spells from "./spells.mjs";
import { FOCI_TYPES, SHROUD_TYPES, CASTING_FORMS, AFFIXES, AFFIX_RARITIES, AFFIX_SIDES, ELEMENTS, sourceTypeChoices } from "./magic.mjs";
import * as skills from "./skills.mjs";
import { askImage } from "./pictures.mjs";
import * as ab from "./abilities.mjs";
import * as mentalRules from "./mental-rules.mjs";
import * as bestiaryRules from "./bestiary-rules.mjs";
import { treePower, scaleEntry } from "./tree-scale.mjs";
import * as mental from "./mental.mjs";
import * as wonders from "./wonders.mjs";
import * as chargesMod from "./charges.mjs";
import * as forgingMod from "./forging.mjs";
import * as ponderanceMod from "./ponderance.mjs";
import * as snappenceMod from "./snappence.mjs";
import * as wondersC from "./wonders-c.mjs";
import * as wondersD from "./wonders-d.mjs";
import * as wondersE from "./wonders-e.mjs";
import * as wondersF from "./wonders-f.mjs";
import * as wondersG from "./wonders-g.mjs";
import * as esotericMod from "./esoteric.mjs";
import * as concentration from "./concentration.mjs";
import * as gravityMod from "./gravity.mjs";
import { parseEnergyCost, stripEnergyCost, energyFor, energySummary } from "./energy.mjs";
import { CatalogApp, dropEntry } from "./catalog-app.mjs";
import { carried } from "./catalog.mjs";
import { codexId, idForName, findPage } from "./codex.mjs";
import { openCodex, readable } from "./codex-app.mjs";

/** What an actor's Energy costs are computed from: stats, Skill Points, and held weapons. */
function energyContext(actor) {
  const sys = actor.system;
  const weapons = actor.items.filter(i => i.type === "weapon" && i.system.held && i.system.profile?.valid && !i.system.broken)
    .map(i => ({ name: i.name, capped: i.system.profile.capped, unarmed: !!i.system.profile.unarmed }));
  return { effective: sys.derived.effective, skillPoints: sys.skills?.total ?? sys.skillPoints ?? 0, weapons };
}

/**
 * A tree's cost context. In a Mental tree "Scaling Stat" is a stat, not a weapon's: a Wonder's own (Life: PON, Death: SNA), or in the Arts and Mental Theory
 * the Wonder you use them with, so both are shown (Reflex: "Dream (PON): 3 · Nightmare (SNA): 4").
 */
function treeEnergyContext(ectx, tree) {
  if (tree?.archetype !== "mental") return ectx;
  const kind = /\((Dream|Nightmare)\)\s*$/i.exec(tree.name ?? "")?.[1]?.toLowerCase();
  const both = [{ label: "Dream (PON)", stat: "pon" }, { label: "Nightmare (SNA)", stat: "snap" }];
  return { ...ectx, scalingStats: kind === "dream" ? [both[0]] : kind === "nightmare" ? [both[1]] : both };
}

/** Extra detail for system statuses on the Misc tab's Active Effects list. */
const STATUS_DETAIL = {
  psychedUp: "Advantage on your attack rolls; attacks against you have Advantage. Ends at the start of your next turn.",
  calmedDown: "Advantage on your dodge rolls; your attack rolls have Disadvantage. Ends at the start of your next turn.",
  prone: "Dodge rolls have Disadvantage; melee attacks against you have Advantage.",
  grappled: "Can only move within the grappler's reach (held in place by an effect: not at all). Break Free (2 AP) from the Action List.",
  unconscious: "HP below the Pain Threshold (set automatically from HP).",
  limber: "Your next attack, dodge, or parry roll has Advantage (until your next turn).",
  carefulSteps: "No stealth penalty from Medium armor; 2 AP at the start of each of your turns in combat (lapses for the turn if you can't pay). Toggle any time.",
  berserk: "Light Striker attacks get Fast, Heavy Striker attacks get Solitary. Until the start of your next turn (can be maintained).",
  seeingRed: "Berserk upgraded to Fast+ / Solitary+; Disadvantage on all non-attack rolls.",
  unstoppable: "Advantage on rolls to block negative conditions and effects; stats count as twice as high to resist them. Until the start of your next turn.",
  properStance: "Assault weapon attacks have Solitary+ until the start of your next turn. Swapping weapons ends it.",
  fishy: "Moves as if in rough terrain (+1 AP) until the shooter's next turn (Like Shooting Fish).",
  taunted: "Compelled to attack the taunter until the start of their next turn. Repeat the check at the end of your turn or for 2 AP/RP.",
  quickened: "Movement speed doubled until the start of your next turn. Ends if you put armor on.",
  smashing: "Strengthened on your Weighted attacks also adds to their Knockback (half the base per stack) until the start of your next turn.",
  dead: "HP at 0 or below (set automatically from HP)."
};

/**
 * Who and what a Ritual is holding, as a list of phrases: the creatures its effects are on (with the effects), the Summons and Animations it keeps,
 * and the items it made. `self` is the Ritual's caster (named "yourself").
 */
export function ritualHolds(ritual, self = null) {
  const out = [];
  for (const a of allActors()) {
    const who = self && a.uuid === self.uuid ? "yourself" : a.name;
    const sm = a.getFlag?.("flowstate", "summon");
    const mine = sm?.ritualOf === ritual.uuid;
    if (mine) out.push(`${a.name} (${sm.kind === "animation" ? "an Animation" : "a Summon"})`);
    const fx = Array.from(a.effects ?? []).filter(e => !e.disabled && e.flags?.flowstate?.ritualOf === ritual.uuid).map(e => String(e.name ?? "").replace(/ \(Ritual\)$/, ""));
    if (fx.length) out.push(`${who} (${fx.join(", ")})`);
    // What a Summon is made with is part of it; anything else the Ritual made is listed with whoever holds it.
    const made = mine ? [] : Array.from(a.items ?? []).filter(i => i.flags?.flowstate?.made?.ritualOf === ritual.uuid).map(i => i.name);
    if (made.length) out.push(`${who} (holding ${made.join(", ")})`);
  }
  return out;
}

/** Everything currently affecting the actor: statuses, other Active Effects, and creatures it is grappling. */
export function activeEffectRows(actor) {
  const rows = [];
  const seen = new Set();
  for (const effect of actor.effects ?? []) {
    if (effect.disabled) continue;
    const statuses = [...(effect.statuses ?? [])];
    const id = statuses[0] ?? null;
    if (id && seen.has(id)) continue;
    if (id) seen.add(id);
    const cfg = id ? globalThis.CONFIG?.statusEffects?.find(e => e.id === id) : null;
    let detail = STATUS_DETAIL[id] ?? "";
    if (id === "grappled") {
      const by = actor.getFlag?.("flowstate", "grappledBy");
      const name = by ? globalThis.fromUuidSync?.(by)?.name : null;
      detail = `${name ? `By ${name}. ` : ""}${STATUS_DETAIL.grappled}`;
    }
    if (!id && (effect.flags?.flowstate?.spellEffect || effect.flags?.flowstate?.ritual)) detail = String(effect.description ?? "").replace(/<[^>]+>/g, "");
    // A Ritual says who it is affecting; an effect a Ritual holds says whose Ritual it is.
    if (!id && effect.flags?.flowstate?.ritual) {
      const holds = ritualHolds(effect, actor);
      detail = `${detail} ${holds.length ? `Affecting: ${holds.join("; ")}.` : "Affecting nobody right now."}`.trim();
    } else if (!id && effect.flags?.flowstate?.ritualOf) {
      const by = globalThis.fromUuidSync?.(effect.flags.flowstate.spellEffect?.caster ?? "")?.name;
      if (by && by !== actor.name) detail = `${detail} From ${by}'s Ritual.`.trim();
    }
    rows.push({
      key: id ?? effect.id, status: id ?? "", effectId: effect.id, codex: id && findPage(codexId.status(id)) ? codexId.status(id) : null,
      name: globalThis.game?.i18n?.localize?.(cfg?.name ?? effect.name) ?? cfg?.name ?? effect.name, img: cfg?.img ?? effect.img, detail
    });
  }
  const mark = actor.getFlag?.("flowstate", "markedBy");
  if (mark) rows.push({ key: "marked", name: `Marked by ${mark.name}`, img: "icons/svg/target.svg",
    detail: "Attacking, acting, or moving lets them shoot you first.", markedBy: true });
  // Active Parries (Martial Theory T1, Dip/Shatter, Brace): until the start of the actor's next turn.
  for (const [key, e] of Object.entries(actor.getFlag?.("flowstate", "parrying") ?? {})) {
    if (!e) continue;
    const item = e.item ? globalThis.fromUuidSync?.(e.item) : null;
    const name = e.style === "parry" ? `Parrying with ${item?.name ?? "a weapon"}` : e.style === "dip" ? "Dip" : e.style === "shatter" ? "Shatter" : `Brace${e.harden ? " (Hardened)" : ""}`;
    rows.push({ key: `parry-${key}`, name, img: "icons/svg/shield.svg", detail: "Until the start of your next turn.", parryKey: key });
  }
  const placed = actor.getFlag?.("flowstate", "shroudOn");
  const placedShroud = placed ? globalThis.fromUuidSync?.(placed) : null;
  if (placedShroud?.system?.placedOn === actor.uuid) {
    rows.push({ key: "shroudOn", name: `${placedShroud.parent?.name ?? "Someone"}'s ${placedShroud.system.shroudType === "mantle" ? "Mantle" : "Bond"}: ${placedShroud.name}`,
      img: "icons/svg/aura.svg", detail: `Soaks your damage too (${placedShroud.system.durability.value}/${placedShroud.system.durability.max} Durability).`, shroudOn: true });
  }
  for (const victim of actions.grappledBy(actor)) {
    rows.push({ key: `grappling-${victim.uuid}`, name: `Grappling ${victim.name}`, img: "icons/svg/net.svg",
      detail: "Release (free) or Throw (2 AP) from the Action List.", release: victim.uuid });
  }
  return rows;
}

/**
 * A Wonder's table (Fortune Table, Ruin Table) for the Skills tab: its rows from the doc, and how its bolded values scale for this character (Wonder Power
 * for the Modes that roll it, the Tenet multiplier for its Tenet).
 */
export function wonderTable(tree, actor = null, tp = null) {
  const t = tree?.table;
  if (!t?.rows?.length) return null;
  const tn = actor ? wonders.tenetOf(actor) : null;
  const mult = tn && tn.wonder === tree.id ? tn.mult : null;
  const power = tp?.power ?? 1;
  const by = { "mental-fortune-dream": ["Providence", "Rig"], "mental-ruin-nightmare": ["Calamity", "Doom"] }[tree.id] ?? ["its Modes", "its Tenet"];
  const note = [power > 1 ? `Values are worked out for your Wonder Power (${power}), as ${by[0]} rolls it.` : `Values are as printed (Wonder Power 1), as ${by[0]} rolls it.`,
    mult && mult !== power ? `${by[1]} uses your Tenet multiplier (${mult}) instead.` : "", "The stacks a roll carries (a band, a crit) scale it further."].filter(Boolean).join(" ");
  return { title: t.title, rows: t.rows.map(([roll, effect, spans]) => ({ roll, effect: mentalRules.scaleSpans(effect, spans, power) })), note };
}

/** Weapon trees: which weapons their abilities work with (Weapon Master adds a multi-type weapon's other types). */
function weaponTreeNote(tree, state) {
  const type = skills.weaponTypeOfTree(tree?.id);
  if (!type) return "";
  const label = WEAPON_TYPES[type]?.label ?? type;
  return skills.tierOf(state, "martial-theory") >= 5
    ? `These abilities work with weapons that have the ${label} type, including multi-type weapons (Weapon Master).`
    : `These abilities work with ${label} weapons (a multi-type weapon's main type). Martial Theory Tier 5 (Weapon Master) adds its other types.`;
}

/** A tree entry with its Energy cost pulled out into a badge (formula + this actor's value). */
function withEnergy(entry, ctx) {
  const cost = parseEnergyCost(entry.text);
  if (!cost) return entry;
  return { ...entry, text: stripEnergyCost(entry.text),
    energy: { formula: cost.short, value: energySummary(energyFor(cost, ctx)), tip: `Energy equal to ${cost.phrase}. Free outside combat.` } };
}

const { HandlebarsApplicationMixin } = foundry.applications.api;
const { ActorSheetV2, ItemSheetV2 } = foundry.applications.sheets;

/** Tiers whose rules are automated, with where to find them (shown as a badge in the Skills tab). */
const AUTOMATED = {
  "martial-constitution-methods": {
    1: "One With Body is information for you and the GM (nothing to roll).",
    2: "Taunt is in the Action List (Constitution Methods); the Taunted creature repeats the check at the end of its turn automatically.",
    3: "Pure Body: a Martial (Body) stat check has a resisting checkbox: the stat counts twice as high (Constitution stands in if higher), and a target under half of it is an automatic success.",
    4: "Pull Aggro is in the Action List (Constitution Methods).",
    5: "Imposing Presence: already-Weakened attacks from within your personal melee range are Weakened again (automatic)."
  },
  "martial-curved-weapons": {
    1: "Disarm is an option in a Curved weapon's attack dialog (one target holding something).",
    2: "Perfect Parry appears on attack cards while a Curved weapon is Parrying (roll with Advantage; a miss means it doesn't apply).",
    3: "Momentum buttons appear on the defense card after a Curved hit; it's applied to later Curved attacks automatically.",
    4: "Sheath Weapon is in the Action List (Curved Weapons) at the end of your turn.",
    5: "Omnislash is an option when a target has 4+ Momentum."
  },
  "martial-longshot-weapons": {
    1: "Prepared Shot is an option in a Longshot weapon's attack dialog.",
    2: "Like Shooting Fish is an option in the attack dialog.",
    3: "Snipe Hunt is an option in the attack dialog.",
    4: "In a Barrel: Advantage against targets with a movement penalty (automatic).",
    5: "Headshot is a Prepared Shot choice."
  },
  "martial-titanic-armor": {
    1: "Giga Brace is in the Action List (Parry) while you wear Titanic armor (−2× CON).",
    2: "Bodyslam is in the Action List (Titanic Armor), with Disadvantage.",
    3: "Giga Harden is offered when you turn Giga Brace on.",
    4: "Trudge is in the Action List (Titanic Armor).",
    5: "Chunky: Pierce against your Titanic armor is halved (automatic)."
  },
  "martial-grappling-methods": {
    1: "Lock Down is in the Action List (Grappling Methods) while you're grappling someone.",
    2: "Disrupt is in the Action List: the grappled creature's next roll has Disadvantage.",
    3: "Big Hands: grapple up to one size larger, with Advantage (automatic).",
    4: "Stunlock: Disrupt is free on a Locked Down creature and covers all their rolls (automatic).",
    5: "Living Weapon is in the Action List while you're grappling someone."
  },
  "martial-thrasher-weapons": {
    1: "Grapple is an option in a Thrasher weapon's attack dialog.",
    2: "Windup is an option in the attack dialog (as many as you like).",
    3: "Overshield Strike is an option in the attack dialog.",
    4: "Whirlygig: every two Windups add a Strengthened (automatic).",
    5: "Get Over Here! is an option in the attack dialog."
  },
  "martial-unarmored": {
    1: "Dash is in the Action List (Unarmored), and appears on attack cards against you as a reaction.",
    2: "Leap is in the Action List (Unarmored).",
    3: "Speedy: Dash costs no Energy, so its reaction is automatic: attacks against you are rolled with Disadvantage, and you can move for 1 RP after.",
    4: "Quicken is in the Action List (Unarmored).",
    5: "Unfettered: Advantage on dodges and no movement slows while unarmored (automatic)."
  },
  "martial-dexterity-methods": {
    1: "Quick Change: swapping weapons costs 1 RP instead of 1 AP (automatic).",
    2: "Shank is an option in the attack dialog of Light attacks (pick three).",
    3: "Quick Draw: the first Quick Change each turn costs nothing (automatic).",
    4: "Spot Weakness is in the Action List (Dexterity Methods).",
    5: "Pinpoint Accuracy is an option on Light attacks with Pepper and on Fast/Solitary follow-ups with Disadvantage."
  },
  "martial-reach-weapons": {
    1: "Palisade: a Riposte card appears when a creature moves into your Reach weapon's range.",
    2: "Thrust is an option in a Reach weapon's attack dialog.",
    3: "Wall appears next to Palisade on its card.",
    4: "Twist appears on the damage card after direct damage with a Reach weapon.",
    5: "Impale appears next to Twist."
  },
  "martial-circular-weapons": {
    1: "What Goes Around is an option when throwing a Circular weapon; the return attack appears with the follow-ups.",
    2: "Pierce Through (Light) and Cut Through (Heavy) are options in the attack dialog.",
    3: "Let it Rip! is an option in the attack dialog.",
    4: "Shadow Wings: while stealthing, a Thrown Pierce/Cut Through gets both effects (automatic).",
    5: "Vector Assault: the return attack is made from half stealth (automatic)."
  },
  "martial-blast-weapons": {
    1: "Point Blank: dodges against your Blast attacks from within your personal melee range have Disadvantage (automatic).",
    2: "Cone Shot is an option on Area Blast attacks.",
    3: "Rip and Tear: dealing damage with a Blast weapon reloads it (automatic).",
    4: "Punch is an option in a Blast weapon's attack dialog.",
    5: "Execute is an option when every target is prone."
  },
  "martial-light-armor": {
    1: "Shift appears on incoming attack cards while you wear Light armor.",
    2: "Dash is in the Action List (Light Armor).",
    3: "Leap is in the Action List (Light Armor).",
    4: "Evade: Shift can be used twice against one attack (automatic).",
    5: "Breathing Room: the first Shift, Dash, and Leap each round are free (automatic)."
  },
  "martial-strength-methods": {
    1: "Shove: a Push imparts 10 × your Strength as Force instead of 5 × (automatic).",
    2: "Heave! is an option in the attack dialog of any Heavy attack.",
    3: "Crunch Time is an option when you Knockback, Push, Launch, or throw a grappled creature: the Force is matched against current HP.",
    4: "Ho! is an option when throwing a Heavy weapon that isn't a Good throw.",
    5: "Unstoppable is in the Action List (Strength Methods). While Unstoppable, a Martial (Body) stat check has a resisting checkbox: Advantage and the stat counts twice as high."
  },
  "martial-striker-weapons": {
    1: "Rend is an option in a Striker weapon's attack dialog: object damage (after their Limit) is Strengthened.",
    2: "Berserk is in the Action List (Striker Weapons); a card at the start of your turn lets you maintain it.",
    3: "Shred: Rend is Strengthened twice against a single target (automatic).",
    4: "Seeing Red is in the Action List while Berserk; it applies Disadvantage to your non-attack rolls automatically.",
    5: "Blood and Iron: Striker Cleave left over after the objects' Limits also hits the creature (automatic)."
  },
  "martial-defender-weapons": {
    1: "Block: your held Defender weapons always Parry for free; allies within reach get a Block for them button on their attack cards.",
    2: "Shield Toss is an option in a Defender weapon's attack dialog (Throw mode).",
    3: "Sword and Board is an option when attacking with another weapon while holding a Defender weapon.",
    4: "Bounce appears on the defense card after a Shield Toss hits.",
    5: "Perfect Block appears on attack cards: roll against the attack to negate it (a miss means the shield doesn't apply)."
  },
  "martial-weighted-weapons": {
    1: "Controlled Swing (Light) and Wild Swing (Heavy) are options in a Weighted weapon's attack dialog.",
    2: "Spin is an option in a Weighted weapon's attack dialog.",
    3: "Wide Arc: tick Strafing in the attack dialog to get Farstrike.",
    4: "Smash is an option in the attack dialog (+5 × Scaling Stat Knockback Force).",
    5: "Crunch: against a prone target, Controlled and Wild Swing give both effects automatically."
  },
  "martial-assault-weapons": {
    1: "Quickload is offered when you attack with an empty Assault weapon.",
    2: "Take Aim is an option in an Assault weapon's attack dialog.",
    3: "Distracting Fire appears on Area attack cards against you while you hold an Assault weapon with the attacker in range.",
    4: "Cool Breath: Take Aim is free if you haven't moved this turn (you then can't move for the rest of it).",
    5: "Proper Stance is in the Action List (Assault Weapons); swapping weapons ends it."
  },
  "martial-heavy-armor": {
    1: "Brace is in the Action List (Parry) while you wear Heavy armor.",
    2: "Trudge is in the Action List (Heavy Armor): your next move ignores the armor's movement penalty.",
    3: "Bodyslam is in the Action List (Heavy Armor).",
    4: "Harden is offered when you turn Brace on (extra Energy; incoming attacks are also Weakened).",
    5: "Launch is an option in the Bodyslam dialog."
  },
  "martial-brawling-methods": {
    1: "Twin Fang (Light) is an option in the Unarmed attack dialog; Jab (Heavy) is an option on the Heavy Solitary follow-up.",
    2: "Dip and Shatter are in the Action List (Parry) while a fist is raised: turned on during your turn, active until your next turn (one hand at a time).",
    3: "Dragon Lash is a Heavy technique in the Unarmed attack dialog. Combo appears on a Brawling card after both hits of a Fast Unarmed set land.",
    4: "Kick Out is a Heavy technique in the Unarmed attack dialog. Redirect appears after you dodge a melee attack, or on the damage card when a Parry took all of it.",
    5: "Flow Like Water appears on the Brawling card after every hit of a Fast or Solitary Unarmed set lands."
  },
  "martial-medium-armor": {
    1: "Limber appears on the defense card after your attack hits or your dodge/parry succeeds (in Medium armor, in combat).",
    2: "Brace is in the Action List (Parry) while you wear Medium armor: active until your next turn.",
    3: "Careful Steps is a toggle in the Action List (Medium Armor), toggled any time.",
    4: "Shift appears on incoming attack cards while you wear Medium armor.",
    5: "Versatility is in the Action List (Medium Armor): a standing pick, changed once per turn in combat."
  },
  "martial-rapid-weapons": {
    1: "Quickload is offered when you attack with an empty Rapid weapon.",
    2: "Spin Down is an option in a Rapid weapon's attack dialog when you use Pepper.",
    3: "Mark is in the Action List (Rapid Weapons); a Mark card appears when the Marked creature acts or moves.",
    4: "Lead Blindness applies automatically to reactions against your Rapid attacks and to actions that trigger your Mark.",
    5: "Speedloader is offered next to Quickload."
  },
  "martial-swift-weapons": {
    1: "Cut Back (a Riposte, no Energy) appears on the defense card after you dodge while holding a Swift weapon.",
    2: "Quick Strike is an option in the attack dialog of a Swift weapon (carries to a Swift Fast follow-up).",
    3: "Blade Flurry appears on its own card when both attacks of a Fast Swift set land on the same target.",
    4: "Eviscerate is in the Action List (Swift Weapons) during your turn once your Swift attacks have dealt damage.",
    5: "Delta: at the end of your turn, 12+ landed Swift attacks restore 6 RP automatically."
  },
  "martial-balanced-weapons": {
    1: "Slip Off: a Parry with a Balanced weapon also Weakens incoming attacks (automatic).",
    2: "Spin Cycle is an option in the attack dialog of a Balanced weapon.",
    3: "Slice (Light) and Slam (Heavy) are options in the attack dialog of a Balanced weapon. Knockback gets a push button on the damage card; Bash breaks through armor or a parrying weapon.",
    4: "Deflect appears on the damage card when a parrying Balanced weapon took all of the damage.",
    5: "One with your Weapon adds a \"Both\" choice to Slice and Slam (double Energy)."
  },
  "martial-bladed-weapons": {
    1: "Whirlwind is an option in the attack dialog (Light Bladed weapons with Fast). Remise is an option on Solitary follow-ups (Heavy).",
    2: "Close Quarters appears as a button on melee attack cards against you.",
    3: "Blender: Light Bladed weapons count as Fast+, and Whirlwind gets a Blender option (2× Energy, Cleave).",
    4: "Titan Weapon: two-handed Heavy Bladed attacks offer a Solitary follow-up with Disadvantage.",
    5: "Perfect Riposte appears next to Riposte with a Bladed weapon."
  },
  "martial-theory": {
    0: "Attack, Grapple (Unarmed attack option), Break Free, Release, and Throw (weapons and grappled creatures) are automated. See the Action List.",
    1: "Parry is in the Action List (Parry): turned on during your turn for a held weapon, active until your next turn. Riposte appears on the damage card when a Parry left you with no direct damage.",
    2: "Psych Up is in the Action List (Martial Theory).",
    3: "Calm Down is in the Action List (Martial Theory).",
    4: "Automated: any Improvised weapons are removed when you reach this tier, and you can't pick new ones up. You use normal weapons instead.",
    5: "Automated: weapon tree abilities you've unlocked work with any weapon (e.g. Swift abilities with a Striker weapon). This applies to each weapon tree's abilities as they're automated."
  }
};

/** Sections collapsed the first time a sheet is opened (Checks is long, so it starts closed). */
const DEFAULT_COLLAPSED = ["act-checks"];
function collapsedFor(uuid) {
  if (!collapsedSections.has(uuid)) collapsedSections.set(uuid, new Set(DEFAULT_COLLAPSED));
  return collapsedSections.get(uuid);
}

/** Weapon rows for the sheet (and the Action List / Token Action HUD), with hands and display info. */
export function weaponRows(actor) {
  const d = actor.system.derived;
  // Hands: Unarmed uses one per raised fist; picking up a weapon lowers fists automatically.
  const isFist = i => i.system.weaponType === "unarmed";
  const handsOf = i => (isFist(i) ? 0 : i.system.twoHanded ? 2 : 1);
  const heldHands = i => (isFist(i) ? (i.system.equipped ? 1 : 0) + (i.system.secondHand ? 1 : 0) : i.system.equipped ? handsOf(i) : 0);
  const weaponItems = actor.items.filter(i => i.type === "weapon");
  // Held Foci take hands too.
  const fociHands = actor.items.filter(i => i.type === "foci" && i.system.equipped).reduce((n, i) => n + (i.system.twoHanded ? 2 : 1), 0);
  const totalHands = weaponItems.reduce((n, i) => n + heldHands(i), 0) + fociHands;
  const weaponHands = weaponItems.reduce((n, i) => n + (isFist(i) ? 0 : heldHands(i)), 0) + fociHands; // excludes fists
  const stats = { str: d.effective.str.value, dex: d.effective.dex.value };

  return weaponItems.map(i => {
    const p = i.system.profile;
    const fist = isFist(i);
    const row = {
      id: i.id, name: i.name, img: i.img, system: i.system, profile: p, unarmed: fist,
      damageType: p.valid ? DAMAGE_TYPES[p.damageType] : "",
      needsReload: p.valid && p.ranged && !i.system.loaded,
      canReload: p.valid && p.ranged,
      roundsText: p.valid && p.ranged ? `${i.system.rounds ?? 0}/${i.system.magazine ?? 1} loaded` : "",
      typesText: (i.system.types?.length ?? 0) > 1 ? i.system.types.map(k => WEAPON_TYPES[k]?.label ?? k).join("/") : "",
      canTwoHand: p.valid && !fist
    };
    if (fist) {
      const light = weaponProfile({ type: "unarmed", weight: "light" }, stats);
      const heavy = weaponProfile({ type: "unarmed", weight: "heavy" }, stats);
      const free = 2 - totalHands;
      Object.assign(row, {
        formula: `${light.formula} / ${heavy.display}`,
        ap: "2 / 3",
        tagGroups: [{ label: "L", tags: describeTags(light.tags) }, { label: "H", tags: describeTags(heavy.tags) }],
        fist1Blocked: !i.system.equipped && free < 1,
        fist2Blocked: !i.system.secondHand && free < 1,
        grappling: (() => {
          const held = ab.handGrapples(actor);
          if (!held.length) return "";
          return `${ab.freeFists(actor) ? "a fist is" : "no free fist:"} holding ${held.map(a => a.name).join(", ")} in a grapple`;
        })()
      });
    } else {
      const otherWeaponHands = weaponHands - heldHands(i);
      Object.assign(row, {
        formula: p.valid ? p.display : "",
        ap: p.ap,
        tagGroups: p.valid ? [{ label: "", tags: describeTags(p.tags) }] : [],
        equipBlocked: false,
        equipTip: i.system.equipped ? "Held (click to stow: 1 AP in combat, or drop it for free)"
          : otherWeaponHands + handsOf(i) > 2 ? "Swap to this weapon (1 AP in combat)" : "Draw into an empty hand (1 RP in combat)",
        twoHandBlocked: i.system.equipped && !i.system.twoHanded && otherWeaponHands > 0
      });
    }
    return row;
  });
}

// Shielding soaks first (Rules doc, Temp HP and Shielding); Adjust lets its holder put held and worn items before it. ("first" is the old name of "default".)
const SHIELD_ORDERS = [
  { key: "default", label: "before everything (Shielding first)" }, { key: "afterParry", label: "after parrying weapons, before the Shroud" },
  { key: "afterShroud", label: "after the Shroud, before armor" }, { key: "last", label: "after armor (last)" }
];
const orderKey = e => (e.flags.flowstate.spellEffect.order === "first" ? "default" : e.flags.flowstate.spellEffect.order ?? "default");
const shieldOrderRows = actor => actions.spellEffects(actor, "shield").filter(e => e.flags.flowstate.spellEffect.adjust)
  .map(e => ({ id: e.id, name: e.name, label: SHIELD_ORDERS.find(o => o.key === orderKey(e))?.label }));

/** { coreId: name } for a select: the Core Spells this character knows (all of them when there is no owner). */
function coreChoices(trees) {
  const cores = trees ? spells.knownSpells(trees).cores : spells.CATALOG.filter(s => s.kind === "core");
  return { "": "— none —", ...Object.fromEntries(cores.map(c => [c.id, c.name])) };
}

/** Collapsed sections per actor (by UUID), kept for the session so re-renders don't reopen them. */
const collapsedSections = new Map();

/** Everything the character can do right now, grouped, with costs. Each entry reuses a sheet action. */
/** The Codex page an Action List row is about (an ability, spell or Mode by its name), or null. */
function codexFor(label) {
  try { const id = idForName(label); return id && readable(id) ? id : null; } catch (err) { return null; }
}

export function buildActionList(actor, weapons, stats) {
  // Only things that can be clicked to activate belong here: passives, reactions, and info rows are left out.
  return actionGroups(actor, weapons, stats)
    .map(g => ({ ...g, actions: g.actions.filter(a => a.action).map(a => ({ ...a, codex: a.codex ?? codexFor(a.label) })) }))
    .filter(g => g.actions.length);
}

function actionGroups(actor, weapons, stats) {
  const sys = actor.system;
  const d = sys.derived;
  const combat = [];
  for (const w of weapons) {
    if (!w.system.held || !w.profile.valid) continue;
    if (w.needsReload) {
      combat.push({ label: `Reload ${w.name}`, detail: `Must reload before attacking · loads ${w.system.magazine ?? 1}${actions.ammoRequired() ? ` · ${actions.ammoCount(actor, w.system.ammoType)} ${actions.ammoLabel(w.system.ammoType)} left` : ""}`,
        cost: `${w.profile.reloadRP} RP`, action: "reload", itemId: w.id, icon: "fa-solid fa-rotate" });
      continue;
    }
    combat.push({
      label: `Attack: ${w.name}`, itemId: w.id, action: "weaponAttack", icon: "fa-solid fa-khanda",
      detail: `${w.formula} ${w.damageType}${w.unarmed ? " (Light / Heavy) · Grapple is an option in the attack dialog" : ""}`,
      cost: w.unarmed ? "2 / 3 AP" : `${w.profile.ap} AP`
    });
    if (w.canReload) combat.push({ label: `Reload ${w.name}`, detail: `Tops up to ${w.system.magazine ?? 1} (${w.system.rounds ?? 0} loaded)${actions.ammoRequired() ? ` · ${actions.ammoCount(actor, w.system.ammoType)} ${actions.ammoLabel(w.system.ammoType)} left` : ""}`,
      cost: `${w.profile.reloadRP} RP`, action: "reload", itemId: w.id, icon: "fa-solid fa-rotate" });
  }

  // Posture (Ch9): crouch is free on your turn, going prone or standing up from prone costs 1 AP.
  const st = actor.statuses ?? new Set();
  const isProne = st.has("prone"), isCrouch = st.has("crouch");
  // Only offer the postures you aren't already in.
  if (!isCrouch && !isProne) combat.push({ label: "Crouch", detail: "Half size behind cover; rough terrain", cost: "Free",
    action: "posture", op: "crouch", icon: "fa-solid fa-person-praying" });
  // Take off / Land: the Flying status. A winged creature (Strigid) moves at full speed in the air and half on the ground.
  if (actor.system.derived?.wings || (actor.system.lift ?? 0) > 0 || st.has("flying")) {
    const up = st.has("flying"), w = actor.system.derived?.wings, no = up ? "" : gravityMod.cantFly(actor);
    combat.push({ label: up ? "Land" : "Take off", detail: no || (w ? (up ? `On the ground your speed is halved (${w.ground} ft/AP at most)` : `Fly at your full speed (${w.fly} ft/AP at most)`) : up ? "Stop flying" : "Fly at your ground speed"),
      cost: "Free", action: "toggleFlying", icon: "fa-solid fa-dove", disabled: !!no });
  }
  if (gravityMod.isFalling(actor) || (actor.system.lift ?? 0) > 0) combat.push({ label: "Stabilize", detail: gravityMod.isFalling(actor) ? "Stop falling" : "Hold your flight steady after a hit or a push", cost: "3 RP", action: "stabilize", icon: "fa-solid fa-feather" });
  if (!isProne) combat.push({ label: "Go Prone", detail: "Quarter size behind cover; melee attackers get Advantage", cost: "1 AP",
    action: "posture", op: "prone", icon: "fa-solid fa-person-falling" });
  if (isProne || isCrouch) combat.push({ label: "Get Up", detail: isProne ? "Stand up from prone" : "Stand up from a crouch", cost: isProne ? "1 AP" : "Free",
    action: "posture", op: "stand", icon: "fa-solid fa-person" });

  // Recover Energy is a combat action (Ignite, Stain, and Rest live on the Misc tab).
  combat.push({ label: "Recover Energy", detail: `+${d.energyRecover} (${sys.energy.value}/${sys.energy.max})`, cost: "1 AP", action: "recoverEnergy", icon: "fa-solid fa-bolt",
    disabled: sys.energy.value >= sys.energy.max });


  // Generic Groups: Stealthing, Delay, Glimpse... and every other active Generic ability (generic.mjs).
  const genericRows = generic.actionRows(actor);
  // Potions and Festival Tokens (consumables.mjs).
  const itemRows = consumables.actionRows(actor);
  // Ancestry abilities (ancestry.mjs).
  const ancestryRows = ancestry.actionRows(actor);

  const checks = [
    { label: "Attack roll", detail: "Just the attack die", cost: `d${d.attackDie}`, action: "attack", icon: "fa-solid fa-hand-back-fist" },
    { label: "Dodge roll", detail: "Just the dodge dice", cost: `2d${d.dodgeDie}`, action: "dodge", icon: "fa-solid fa-person-running" },
    // Non Stat Checks: the plain attack die (total Skill Points). Spot is Perception against a targeted creature's Stealth, for 1 AP in combat.
    ...[["Spot", "Perception against a targeted creature's Stealth", actions.inActiveCombat(actor) ? "1 AP" : ""], ["Perception", "", ""], ["Stealth", "", ""], ["Persuasion", "Persuade: target the creature to contest it", ""],
      ["Deception", "Deceive: target the creature to contest it", ""], ["Counter check", "Resisting persuasion, deception or intimidation", ""], ["Athletics", "Climbing, swimming and other physical feats", ""]].map(([label, detail, ap]) => ({
      label, detail, cost: `d${sys.skillPoints}${ap ? ` · ${ap}` : ""}`, action: "rollD100", rollLabel: label, icon: label === "Spot" ? "fa-solid fa-eye" : "fa-solid fa-dice-d20"
    }))
  ];

  // Martial Theory (automated tiers).
  const martial = [];
  const mt = actions.theoryTier(actor);
  const statuses = actor.statuses ?? new Set();
  if (statuses.has("grappled")) martial.push({ label: "Break Free", detail: "Attack roll vs the grappler's dodge", cost: "2 AP",
    action: "martial", op: "breakFree", icon: "fa-solid fa-link-slash" });
  const victims = actions.grappledBy(actor);
  if (victims.length) {
    martial.push(
      { label: "Release grapple", detail: victims.map(v => v.name).join(", "), cost: "Free", action: "martial", op: "release", icon: "fa-solid fa-hand" },
      { label: "Throw grappled creature", detail: `Force ${actions.grappleThrowForce(actor)} (10 × Str) · target who to hit`, cost: "2 AP",
        action: "martial", op: "throwGrappled", icon: "fa-solid fa-person-falling-burst" });
  }
  for (const [key, st] of Object.entries(actions.STANCES)) {
    if (mt < st.tier) continue;
    const active = statuses.has(st.status);
    const blocked = actions.stanceBlocked(actor, key);
    martial.push({ label: `${st.label}${active ? " (active)" : ""}`, detail: `${st.text} · until your next turn`, cost: "Your turn",
      energy: `${actions.stanceCost(actor)} Energy`, energyTip: "½ × Skill Points",
      action: "martial", op: key, icon: key === "psych" ? "fa-solid fa-fire" : "fa-solid fa-wind", disabled: !!blocked, tooltip: blocked });
  }

  // Parry (Martial Theory T1) and its variants: turned on during your turn, active until your next turn.
  const parryRows = [];
  const parrying = actor.getFlag?.("flowstate", "parrying") ?? {};
  const inCombatNow = actions.inActiveCombat(actor);
  const myTurnNow = inCombatNow && globalThis.game?.combat?.combatant?.actor?.uuid === actor.uuid;
  const turnBlock = inCombatNow && !myTurnNow ? "Only during your turn." : "";
  if (mt >= 1) {
    for (const w of actions.parryWeapons(actor)) {
      if (ab.defender(actor, w, 1)) continue;   // Defender weapons always Block
      const on = !!parrying[w.id];
      parryRows.push({ label: `Parry: ${w.name}${on ? " (active)" : ""}`, detail: `Its Limit ${w.system.profile.limit} and Durability apply to incoming melee/ranged attacks · until your next turn`,
        cost: "Your turn", energy: `${ab.parryCost(w)} Energy`, energyTip: "Scaling Stat (capped by Grade)", action: "martial", op: "parry", itemId: w.id,
        icon: "fa-solid fa-shield", disabled: on || !!turnBlock, tooltip: turnBlock });
    }
  }
  if (ab.brawl(actor, 2) && ab.fists(actor)) {
    for (const k of ["dip", "shatter"]) {
      const on = !!parrying[k];
      parryRows.push({ label: `${k === "dip" ? "Dip" : "Shatter"} (free hand)${on ? " (active)" : ""}`,
        detail: k === "dip" ? `Incoming melee/ranged damage −${ab.statValue(actor, "dex")} (DEX); at 0, move for 1 RP · one hand at a time` : "Each incoming hit takes your Heavy Unarmed damage first (×2 Solitary) · one hand at a time",
        cost: "Your turn", energy: `${ab.handParryCost(actor, k)} Energy`, energyTip: k === "dip" ? "DEX stat" : "STR stat", action: "martial", op: k,
        icon: k === "dip" ? "fa-solid fa-person-walking-arrow-right" : "fa-solid fa-hand-fist", disabled: on || !!turnBlock, tooltip: turnBlock });
    }
  }
  const braceI = ab.braceInfo(actor);
  if (braceI) {
    const on = !!parrying.brace;
    parryRows.push({ label: `${braceI.name}${on ? ` (active${parrying.brace.harden ? ", Hardened" : ""})` : ""}`, detail: `Incoming damage −${braceI.reduce} (CON${braceI.reduce > ab.statValue(actor, "con") ? " ×2" : ""})${braceI.harden !== null ? ` · Harden +${braceI.harden} Energy: also Weakened` : ""}`,
      cost: "Your turn", energy: braceI.cost ? `${braceI.cost} Energy` : "Free (Versatility)", energyTip: "CON (capped by armor Grade)", action: "martial", op: "brace",
      icon: "fa-solid fa-shield-heart", disabled: on || !!turnBlock, tooltip: turnBlock });
  }

  // Swift Weapons T4: Eviscerate (end of your turn).
  const swiftRows = [];
  if (ab.treeTier(actor, ab.SWIFT) >= 4 && ab.swiftHeld(actor, 4).length) {
    const blocked = actions.eviscerateBlocked(actor);
    const best = ab.swiftHeld(actor, 4).sort((a, b) => ab.scalingMin(b) - ab.scalingMin(a))[0];
    const dealt = actions.swiftDamageThisTurn(actor).reduce((n, h) => n + h.toHp, 0);
    swiftRows.push({ label: "Eviscerate", detail: `Repeat this turn's Swift damage (${dealt}), bypassing armor · end of your turn`, cost: "Once per turn",
      action: "martial", op: "eviscerate", icon: "fa-solid fa-droplet", disabled: !!blocked, tooltip: blocked,
      energy: best ? `${ab.SWIFT_COST.eviscerate(best)} Energy` : "hold a Swift weapon", energyTip: "2 × Scaling Stat min" });
  }

  // Medium Armor T3/T5 and Rapid Weapons T3.
  const mediumRows = [];
  const inFight = actions.inActiveCombat(actor) && !globalThis.game?.user?.isGM;
  const myTurn = inFight && globalThis.game?.combat?.combatant?.actor?.uuid === actor.uuid;
  // Medium Armor abilities only show while Medium armor is worn; weapon abilities only while a fitting weapon is held.
  const medWorn = ab.wearingMedium(actor);
  if (medWorn && ab.treeTier(actor, ab.MEDIUM) >= 3) {
    const on = st.has("carefulSteps");
    const lapsed = on && actor.getFlag?.("flowstate", "carefulLapsed");
    mediumRows.push({ label: `Careful Steps${on ? (lapsed ? " (lapsed)" : " (on)") : ""}`,
      detail: on ? `${lapsed ? "Resumes at the start of your next turn" : "No Medium armor stealth penalty"} · 2 AP at the start of each of your turns in combat · click to stop`
        : "Remove your Medium armor's stealth penalty · 2 AP at the start of each of your turns in combat",
      cost: on ? "Stop" : myTurn ? "2 AP" : "Start", action: "martial", op: "careful", icon: "fa-solid fa-shoe-prints" });
  }
  if (medWorn && ab.treeTier(actor, ab.MEDIUM) >= 5) {
    const v = actor.getFlag?.("flowstate", "versatility");
    const used = inFight && actor.getFlag?.("flowstate", "versatilityTurn") === actions.turnKey();
    const blocked = inFight && (!myTurn || used);
    mediumRows.push({ label: `Versatility${v ? ` (${v[0].toUpperCase() + v.slice(1)})` : " (not set)"}`,
      detail: `${v ? "Costs no Energy while wearing Medium armor" : "Pick Shift, Brace, or Limber to cost no Energy while wearing Medium armor"} · in combat, change once per turn on your turn`,
      cost: !inFight ? (v ? "Change" : "Set") : used ? "Changed" : myTurn ? "Once/turn" : "Your turn",
      action: "martial", op: "versatility", icon: "fa-solid fa-shuffle", disabled: blocked });
  }
  const rapidRows = [];
  const rapidW = ab.rapidHeld(actor, 3);
  if (ab.treeTier(actor, ab.RAPID) >= 3 && rapidW.length) {
    rapidRows.push({ label: "Mark", detail: "Target a creature in range: when it attacks, acts, or moves, shoot it (RP = attack AP)", cost: "Any time",
      action: "martial", op: "mark", icon: "fa-solid fa-crosshairs",
      energy: `${Math.min(...rapidW.map(ab.RAPID_COST.mark))} Energy`, energyTip: "Scaling Stat min" });
  }

  // T2 trees: Strength Methods, Striker, Assault, Heavy / Titanic Armor.
  const strengthRows = [];
  if (ab.strength(actor, 5)) {
    const on = st.has("unstoppable");
    strengthRows.push({ label: `Unstoppable${on ? " (active)" : ""}`, detail: "Advantage to block negative conditions; stats count double to resist them · until your next turn",
      cost: "Any time", energy: `${ab.STRENGTH_COST.unstoppable(actor)} Energy`, energyTip: "2 × STR min", action: "martial", op: "unstoppable",
      icon: "fa-solid fa-person-rays", disabled: on });
  }
  const strikerRows = [];
  const strikerW = ab.strikerHeld(actor, 2);
  if (ab.treeTier(actor, ab.STRIKER) >= 2 && strikerW.length) {
    const best = strikerW.sort((a, b) => ab.scalingMin(b) - ab.scalingMin(a))[0];
    const on = st.has("berserk");
    const blocked = actions.berserkBlocked(actor);
    strikerRows.push({ label: `Berserk${on ? " (active)" : ""}`, detail: "Light Striker attacks get Fast, Heavy get Solitary · until your next turn (can be maintained)",
      cost: "Start of turn", energy: `${ab.STRIKER_COST.berserk(best)} Energy`, energyTip: "Scaling Stat min", action: "martial", op: "berserk",
      icon: "fa-solid fa-fire", disabled: !!blocked, tooltip: blocked });
    if (ab.treeTier(actor, ab.STRIKER) >= 4) {
      const red = st.has("seeingRed");
      strikerRows.push({ label: `Seeing Red${red ? " (active)" : ""}`, detail: "While Berserk: Fast+ and Solitary+, but Disadvantage on non-attack rolls",
        cost: "While Berserk", energy: `${ab.STRIKER_COST.seeingRed(best)} Energy`, energyTip: "Scaling Stat min", action: "martial", op: "seeingRed",
        icon: "fa-solid fa-eye", disabled: !on || red, tooltip: !on ? "Only while Berserk." : "" });
    }
  }
  const assaultRows = [];
  const assaultW = ab.assaultHeld(actor, 5);
  if (ab.treeTier(actor, ab.ASSAULT) >= 5 && assaultW.length) {
    const blocked = actions.properStanceBlocked(actor);
    const best = assaultW.sort((a, b) => ab.scalingMin(b) - ab.scalingMin(a))[0];
    assaultRows.push({ label: `Proper Stance${st.has("properStance") ? " (active)" : ""}`, detail: "Assault attacks have Solitary+ until your next turn; swapping weapons ends it",
      cost: "Start of turn", energy: `${ab.ASSAULT_COST.properStance(best)} Energy`, energyTip: "2 × Scaling Stat min", action: "martial", op: "properStance",
      icon: "fa-solid fa-person-rifle", disabled: !!blocked, tooltip: blocked });
  }
  const weightedRows = [];
  const weightedW = ab.weightedHeld(actor, 4);
  if (ab.treeTier(actor, "martial-weighted-weapons") >= 4 && weightedW.length) {
    const blocked = actions.smashingBlocked(actor);
    const best = weightedW.sort((a, b) => ab.scalingMin(b) - ab.scalingMin(a))[0];
    weightedRows.push({ label: `Smashing${st.has("smashing") ? " (active)" : ""}`, detail: "Strengthened adds to your Weighted attacks' Knockback until your next turn",
      cost: "Start of turn", energy: `${ab.WEIGHTED_COST.smashing(best)} Energy`, energyTip: "2 × Scaling Stat min", action: "martial", op: "smashing",
      icon: "fa-solid fa-hammer", disabled: !!blocked, tooltip: blocked });
  }
  const armorRows = [];
  const trudge = ab.trudgeCost(actor);
  if (trudge !== null) {
    const ready = actor.getFlag?.("flowstate", "trudge");
    armorRows.push({ label: `Trudge${ready ? " (ready)" : ""}`, detail: "Your next move ignores your armor's movement penalty (1 AP base)",
      cost: "Before moving", energy: `${trudge} Energy`, energyTip: ab.wornWeight(actor) === "heavy" ? "¼ × CON min" : "½ × CON min", action: "martial", op: "trudge",
      icon: "fa-solid fa-person-walking", disabled: !!ready });
  }
  const slam = ab.bodyslamInfo(actor);
  if (slam) {
    const dmg = (actor.system.armor?.system.profile?.limit ?? 0) + ab.statMinOf(actor, "con");
    armorRows.push({ label: "Bodyslam", detail: `Attack a target in personal melee range${slam.net ? " (Disadvantage)" : ""} · ${dmg} Physical${slam.launch ? " or Launch (Force ×10)" : ""}`,
      cost: "3 AP", energy: `${slam.cost} Energy`, energyTip: "CON min", action: "martial", op: "bodyslam", icon: "fa-solid fa-person-falling-burst" });
  }
  const armorName = ab.wornWeight(actor) === "titanic" ? "Titanic Armor" : "Heavy Armor";
  // T3+: Dexterity Methods, Light Armor / Unarmored.
  const dexRows = [];
  if (ab.dexterity(actor, 4)) dexRows.push({ label: "Spot Weakness", detail: "Target a creature you sense: reveals its armor and stats to you", cost: "1 AP",
    energy: `${ab.DEXTERITY_COST.spotWeakness(actor)} Energy`, energyTip: "½ × DEX min", action: "martial", op: "spotWeakness", icon: "fa-solid fa-magnifying-glass" });
  const moveRows = [];
  const dashI = ab.dashInfo(actor), leapI = ab.leapInfo(actor);
  const slowed = Math.max(1, 1 + Math.max(0, sys.movement?.tempo ?? 0));
  if (dashI) moveRows.push({ label: "Dash", detail: `Move up to ${sys.movement?.speed ?? 0} ft right away, even off-turn`, cost: `${slowed} RP`,
    energy: dashI.cost ? `${dashI.cost} Energy` : "", energyTip: dashI.tree === "Light Armor" ? "½ × CON min" : "¼ × CON min", action: "martial", op: "dash", icon: "fa-solid fa-person-running" });
  if (leapI) moveRows.push({ label: "Leap", detail: `Jump: ${Math.floor((sys.movement?.speed ?? 0) / 5)} ft up, ${sys.movement?.speed ?? 0} ft across`, cost: `${slowed} AP`,
    energy: `${leapI.cost} Energy`, energyTip: leapI.tree === "Light Armor" ? "½ × CON min" : "¼ × CON min", action: "martial", op: "leap", icon: "fa-solid fa-person-skating" });
  const moveName = dashI?.tree ?? leapI?.tree ?? "Movement";
  if (ab.unarmoredT(actor, 4)) moveRows.push({ label: `Quicken${st.has("quickened") ? " (active)" : ""}`, detail: "Double your movement speed until your next turn", cost: "Start of turn",
    energy: `${ab.UNARMORED_COST.quicken(actor)} Energy`, energyTip: "CON min", action: "martial", op: "quicken", icon: "fa-solid fa-forward-fast", disabled: st.has("quickened") });
  // Constitution Methods / Grappling Methods / Curved Weapons.
  const conRows = [];
  if (ab.constitution(actor, 2)) conRows.push({ label: "Taunt", detail: "Contested Persuasion/Deception vs a creature within 100 ft: they must attack you until your next turn", cost: "2 RP",
    energy: `${ab.CONSTITUTION_COST.taunt(actor)} Energy`, energyTip: "CON min", action: "martial", op: "taunt", icon: "fa-solid fa-bullhorn" });
  if (ab.constitution(actor, 4)) conRows.push({ label: "Pull Aggro", detail: "Taunt every targeted creature within 30 ft", cost: "2 RP",
    energy: `${ab.CONSTITUTION_COST.pullAggro(actor)} Energy`, energyTip: "CON stat", action: "martial", op: "pullAggro", icon: "fa-solid fa-users-viewfinder" });
  const taunted = actor.getFlag?.("flowstate", "tauntedBy");
  if (taunted) conRows.push({ label: "Shake off Taunt", detail: `Repeat the check against ${taunted.name} (they get another Disadvantage)`, cost: "2 AP / RP",
    action: "martial", op: "shakeTaunt", icon: "fa-solid fa-hand" });
  const grappleRows = [];
  const held = actions.grappledBy(actor);
  if (ab.grappling(actor, 1) && held.length) grappleRows.push({ label: "Lock Down", detail: "A grappled creature is forced prone and can't move; escaping takes two tries", cost: "Any time",
    energy: `${ab.GRAPPLING_COST.lockDown(held[0])} Energy`, energyTip: "grappled target's STR stat", action: "martial", op: "lockDown", icon: "fa-solid fa-lock" });
  if (ab.grappling(actor, 2) && held.length) grappleRows.push({ label: "Disrupt", detail: "Your grappled creature's next roll has Disadvantage (every roll while Locked Down, with Stunlock)", cost: "Any time",
    energy: `${ab.GRAPPLING_COST.disrupt(held[0])} Energy`, energyTip: "grappled target's STR min", action: "martial", op: "disrupt", icon: "fa-solid fa-hand-back-fist" });
  if (ab.grappling(actor, 5) && held.length) grappleRows.push({ label: "Living Weapon", detail: `Swing a grappled creature at a target: Force ${10 * (sys.derived.effective.str.value ?? 0)} at 0 ft`, cost: "2 / 3 AP",
    action: "martial", op: "slam", icon: "fa-solid fa-person-falling-burst" });
  const curvedRows = [];
  if (ab.treeTier(actor, ab.CURVED) >= 4 && ab.curvedHeld(actor, 4).length) {
    const blocked = actions.sheathBlocked(actor);
    const best = ab.curvedHeld(actor, 4).sort((a, b) => ab.scalingMin(b) - ab.scalingMin(a))[0];
    const dealt = actions.curvedDamageThisTurn(actor).reduce((n, h) => n + h.toHp, 0);
    curvedRows.push({ label: "Sheath Weapon", detail: `Repeat this turn's direct Curved damage (${dealt}) doubled, through armor · end of your turn`, cost: "Once per turn",
      energy: `${ab.CURVED_COST.sheath(best)} Energy`, energyTip: "2 × Scaling Stat min", action: "martial", op: "sheath", icon: "fa-solid fa-khanda", disabled: !!blocked, tooltip: blocked });
  }

  // Magic Shroud actions (melded Shroud only).
  const shroudRows = [];
  const shr = sys.shroud;
  if (shr?.system.profile?.placed) {
    const ward = shr.system.shroudType === "mantle";
    const on = shr.system.placedOn ? globalThis.fromUuidSync?.(shr.system.placedOn)?.name : null;
    shroudRows.push({ label: `${ward ? "Mantle" : "Bond"}: ${shr.name}${on ? ` (on ${on})` : ""}`, detail: ward
      ? "Place it on your target within 100 ft (or yourself with no target) until your next turn; restores its Durability"
      : "Also protect your target within 100 ft; restores its Durability", cost: ward ? "2 RP" : "3 RP", action: "martial", op: "placeShroud", icon: "fa-solid fa-ghost" });
  }
  if (shr?.system.profile?.affixes?.includes("hematite") && shr.system.wear > 0) {
    shroudRows.push({ label: `Hematite: refill ${shr.name}`, detail: `Restore its Durability to ${shr.system.durability.max}`, cost: `${Math.floor(sys.skillPoints / 2)} HP`,
      action: "martial", op: "hematite", icon: "fa-solid fa-droplet" });
  }

  // Magic: casting a spell (the dialog picks the Core Spell(s), Mods, and how to cast).
  const magicRows = [];
  for (const e of Array.from(actor.effects ?? []).filter(x => !x.disabled && x.flags?.flowstate?.spellEffect?.kind === "held")) {
    const h = e.flags.flowstate.spellEffect;
    const myTurn = !actions.inActiveCombat(actor) || globalThis.game?.combat?.combatant?.actor?.uuid === actor.uuid;
    magicRows.push({ label: `Use ${e.name.toLowerCase()}`, detail: "Melee, no damage, AP only · until your next turn", cost: `${h.ap} AP`, action: "useHeld", itemId: e.id, icon: "fa-solid fa-hand-holding-fire", disabled: !myTurn, tooltip: myTurn ? "" : "Only on your turn" });
  }
  // Summoning: Sense Swap; Build Arcana: Reactive on/off.
  if (conjureHasSenseSwap(actor)) magicRows.push({ label: actor.getFlag?.("flowstate", "senseSwap") ? "Sense Swap: swap back" : "Sense Swap", detail: "Swap senses with your Summon: spells are cast from its position", cost: "2 RP", action: "senseSwap", icon: "fa-solid fa-eye" });
  if (ab.treeTier(actor, "magic-build-arcana") >= 2) magicRows.push({ label: actor.getFlag?.("flowstate", "reactiveOff") ? "Reactive: turn on" : "Reactive: turn off", detail: "Spend 1 RP to Weaken each damage instance that hits your Spells (automatic while on)", cost: "Free", action: "toggleReactive", icon: "fa-solid fa-shield-halved" });
  // Deck Foci (Chime, Cards): draw a card, or mulligan your hand.
  if (fociEngine.deckFoci(actor)) {
    const hand = fociEngine.handOf(actor).map(id => spells.spellById(id)?.name ?? id);
    const tenth = Math.floor((actor.system.energy?.max ?? 0) / 10);
    magicRows.push({ label: "Deck: draw a card", detail: `Hand: ${hand.join(", ") || "(empty)"}`, cost: `⚡ ${tenth}`, action: "deckDraw", icon: "fa-solid fa-clone" });
    magicRows.push({ label: "Deck: mulligan", detail: "Discard your whole hand and draw that many cards", cost: `⚡ ${2 * tenth}`, action: "deckMulligan", icon: "fa-solid fa-shuffle", disabled: !hand.length });
  }
  // Delayed spells (Restoration Arcana T4) waiting for their trigger.
  for (const e of actions.spellEffects(actor, "delayed")) magicRows.push({ label: `Trigger: ${e.name.replace(/^Delayed /, "")}`, detail: `Waiting for: ${e.flags.flowstate.spellEffect.trigger}`, cost: "Free (already paid)", action: "fireDelayed", itemId: e.id, icon: "fa-solid fa-hourglass-end" });
  // Grasp Arcana: Spirit Sense (T2) and Foci Master (T4).
  const grasp = ab.treeTier(actor, "magic-grasp-arcana");
  if (grasp >= 2) magicRows.push({ label: "Spirit Sense", detail: `Spot check for magical energy within ${grasp >= 4 ? 100 : 10} ft`, cost: "Check", action: "spiritSense", icon: "fa-solid fa-eye" });
  if (grasp >= 4 && actor.items.some(i => i.type === "foci" && !i.system.attuned)) magicRows.push({ label: "Foci Master: swap Foci", detail: "Attune to another Foci you carry (no hour needed)", cost: "2 AP", action: "swapFoci", icon: "fa-solid fa-arrows-rotate" });
  if (ab.treeTier(actor, "magic-build-arcana") >= 4 && actor.items.some(i => i.type === "shroud" && !i.system.attuned)) magicRows.push({ label: "Shroud Master: swap Shroud", detail: "Attune to another Shroud you carry (no hour needed)", cost: "2 AP", action: "swapShroud", icon: "fa-solid fa-arrows-rotate" });
  const cs = casting.castSummary(actor);
  if (cs.any) {
    const why = cs.usable ? "" : cs.ctx.options.map(o => `${o.label}: ${o.reason}`).join(" · ");
    magicRows.push({ label: "Cast Spell", detail: cs.usable ? `${cs.known.cores.map(c => c.name).join(", ")}` : why,
      cost: "AP/RP + Energy", action: "cast", icon: "fa-solid fa-wand-sparkles", disabled: !cs.usable, tooltip: why });
  }

  // Mental: Manifesting Wonder Modes, Alignment, Icons and Wards, Psion Arts.
  const mentalRows = [];
  const mctx = mental.manifestContext(actor);
  const mTheory = mentalRules.theoryTier(sys.trees), willT = skills.tierOf(sys.trees, "mental-willpower-arts"), psionT = skills.tierOf(sys.trees, "mental-psion-arts");
  if (mctx.wonders.length) {
    mentalRows.push({ label: "Manifest", detail: `${mctx.wonders.map(w => w.name).join(", ")} · ${mentalRules.alignmentLabel(mctx.alignment)} Alignment · Range sets the AP (Melee 1, Ranged 2, Area 3)`, cost: "1–3 AP", action: "manifest", icon: "fa-solid fa-eye" });
  }
  // Alignment is set with a 1 hour activity (any Mental user); Fluidity (T4) swaps its type in the moment.
  if (mTheory >= 1 || mctx.wonders.length) {
    const cur = mctx.alignment;
    mentalRows.push({ label: "Set Alignment", detail: `Now ${mentalRules.alignmentLabel(cur)}. ${mentalRules.alignmentBlurb(cur)} Set Dream or Nightmare, 1 to ${mentalRules.maxAlignment(mTheory)} points (20% speed each${mTheory >= 3 ? ", 1 AP a turn past 2" : ""}), as a 1 hour activity.`, cost: "1 hour (not in combat)", action: "alignSet", icon: "fa-solid fa-circle-half-stroke" });
    if (mTheory >= 4 && cur.level > 0) {
      const fc = mentalRules.fluidityCost(cur, sys.skillPoints ?? 0);
      mentalRows.push({ label: "Fluidity", detail: `Swap ${cur.kind === "dream" ? "Dream to Nightmare" : "Nightmare to Dream"}`, cost: `⚡ ${fc}`, action: "fluidity", icon: "fa-solid fa-shuffle" });
    }
  }
  const icons = actor.items.filter(i => i.type === "icon" && i.system.profile?.valid);
  if (icons.length) mentalRows.push({ label: "Attune Icon", detail: icons.map(i => `${i.name}${i.system.attuned ? " (attuned)" : ""}`).join(", ") + " · pick the Tenet", cost: willT >= 1 ? "2 AP (or 2 RP once a turn)" : "6 AP", action: "attuneIcon", icon: "fa-solid fa-hands-praying" });
  const wardIcon = actor.system.icon;
  if (wardIcon && wardIcon.system.profile.kind !== "negate") mentalRows.push({ label: `Ward: ${wardIcon.system.profile.name}`, detail: mentalRules.scaleFormText(mentalRules.FORMS[wardIcon.system.profile.form].ward, wardIcon.system.profile.wardMult, mentalRules.alignmentWard(mctx.alignment, wardIcon.system.profile.align).stacks), cost: willT >= 3 ? "1 AP (the first each turn is free)" : "1 AP", action: "activateWard", icon: "fa-solid fa-shield-halved" });
  for (const ch of wonders.chargesOf(actor)) mentalRows.push({ label: `Spend ${wonders.CHARGES[ch.kind]?.label ?? "charge"} on ${ch.holder.name} (manual)`, detail: "Normally offered automatically when they roll; this is for a roll the system did not see. " + (ch.data.description ?? ""), cost: "Free (already paid)", action: "spendCharge", itemId: ch.effect.uuid, icon: "fa-solid fa-bolt" });
  const rite = forgingMod.riteOf(actor);
  if (rite) mentalRows.push({ label: rite.ready ? `Finish Rite: ${rite.name}` : `Rite: ${rite.name} (${rite.hoursLeft.toFixed(1)} h left)`, detail: "A Rite is heavy activity at zero Energy; finish it when the hours have passed, or cancel it and lose the progress", cost: "Hours", action: "finishRite", icon: "fa-solid fa-hourglass-half" });
  const stolen = chargesMod.stolenActionOf(actor);
  if (stolen) mentalRows.push({ label: `Stolen action: ${stolen.label}`, detail: `Larceny (Enhanced): a copy of ${stolen.fromName}'s attack, rolled with their dice, for up to a minute`, cost: `${stolen.cost} RP`, action: "useStolenAction", icon: "fa-solid fa-masks-theater" });
  if (skills.tierOf(sys.trees, "mental-beyond-dream") >= 2) mentalRows.push({ label: "Momentum", codex: "entry:mental-beyond-dream:momentum", detail: `A creature or object you moved with a Beyond Mode collided: ${5 * Math.max(1, mentalRules.wonderPower(actor.system.derived?.effective?.pon?.value ?? 0))}d8 Force again in a new direction (can chain)`, cost: `⚡ ${ab.statMinOf(actor, "pon")}`, action: "momentum", icon: "fa-solid fa-arrows-spin" });
  if (actions.spellEffects(actor, "redirect").length) mentalRows.push({ label: "Redirect", codex: "entry:mental-beyond-dream:redirect", detail: "Use a stored charge against an attack that hit within its range", cost: "Free (already paid)", action: "useRedirect", icon: "fa-solid fa-reply" });
  if (mTheory >= 1 && mctx.wonders.length) mentalRows.push({ label: "Dismiss a Wonder", detail: "Your own effects go freely; on someone else it's an attack roll (Range AP) they may dodge", cost: "Range AP", action: "dismissWonder", icon: "fa-solid fa-ban" });
  if (mTheory >= 5) mentalRows.push({ label: "Patron Wonder", detail: `Chosen when you rest${actor.getFlag("flowstate", "patron") ? ` (now: ${mentalRules.wonderById(actor.getFlag("flowstate", "patron"))?.name ?? "none"})` : ""}: aligned to it, its Manifests Enhance/Burst without the energy cost`, cost: "On a rest", action: "choosePatron", icon: "fa-solid fa-star" });
  // Concentration, Trance and the Ponderance Arts.
  const ponderT = skills.tierOf(sys.trees, "mental-ponderance-arts"), snapT = skills.tierOf(sys.trees, "mental-snappence-arts");
  const concs = concentration.list(actor);
  if (mTheory >= 1 && (concs.length || mTheory >= 2)) mentalRows.push({ label: `Concentration: ${concs.length} of ${concentration.cap(actor)}`, detail: concs.length ? concs.map(c => c.label).join("; ") + ". Direct damage costs 1 RP and a Willpower check or it breaks. Stop one here." : "Nothing yet. Direct damage costs 1 RP and a Willpower check or it breaks.", cost: "Free", action: "endConcentration", icon: "fa-solid fa-brain", disabled: !concs.length });
  if (mTheory >= 2 && mctx.wonders.length) mentalRows.push({ label: "Trance", detail: "8 hours with a willing target to make a Mode permanent on them, for as long as you concentrate on it (target them first)", cost: "8 hours (not in combat)", action: "trance", icon: "fa-solid fa-moon" });
  for (const e of ponderanceMod.premeditatedBy(actor)) mentalRows.push({ label: `Trigger ${e.name} on ${e.parent?.name ?? "?"}`, detail: `Takes hold when they ${e.flags.flowstate.spellEffect.trigger}. Ends at the start of your next turn if unused.`, cost: "Free", action: "triggerPremeditated", itemId: e.uuid, icon: "fa-solid fa-hourglass-half" });
  for (const e of ponderanceMod.tranceAbilities(actor)) mentalRows.push({ label: `Trance: ${e.name.replace(/^Trance: /, "")}`, detail: `${e.description ?? ""} Enhanced for free if you want; Burst uses your own Energy. Target a creature first.`, cost: "Range AP (or RP with Burst)", action: "useTrance", itemId: e.uuid, icon: "fa-solid fa-hand-sparkles" });
  if (snapT >= 1 && mctx.wonders.length) mentalRows.push({ label: "Reflex", detail: `When a character you can sense begins an action, Manifest a Wonder first (target the one acting). Its effects are Weakened${snapT >= 3 ? " unless it's your Fixation" : ""}. Attacks offer this automatically.`, cost: snapT >= 5 && snappenceMod.afterimageReady(actor) ? "Free (Afterimage)" : `RP = Range AP + ⚡ ${Math.floor(ab.statMinOf(actor, "pon") / 2)} (Dream) / ${Math.floor(ab.statMinOf(actor, "snap") / 2)} (Nightmare)`, action: "reflex", icon: "fa-solid fa-bolt" });
  for (const [which, id, label, apply] of [["light", "mental-light-dream", "Corona", "Illuminate"], ["dark", "mental-dark-nightmare", "Nightfall", "Eclipse"]]) if (skills.tierOf(sys.trees, id) >= 5) mentalRows.push({ label, detail: `An attack roll at a creature within 100 ft already under your ${apply}: on a hit that ${apply} spreads to everyone within 10 ft of it`, cost: "1 AP", action: "expand", op: which, icon: "fa-solid fa-sun" });
  if (skills.tierOf(sys.trees, wondersD.EARTH) >= 3) {
    const accs = wondersD.accretionsOf(actor);
    mentalRows.push({ label: "Ejecta", detail: accs.length ? `Throw one of your Accretions (${accs.map(x => `on ${x.holder.name}`).join(", ")}) at a creature within 100 ft of it: an attack roll, ${skills.tierOf(sys.trees, wondersD.EARTH) >= 4 ? "damage" : "physical damage"} equal to a fifth of its remaining Durability` : "You have no Accretion to throw",
      cost: "Free", action: "ejecta", icon: "fa-solid fa-meteor", disabled: !accs.length });
  }
  // Growth stacks (anyone can carry them): arm options for the next action instead of the popup.
  const growthN = wondersG.growthCount(actor), armed = actor.getFlag?.("flowstate", "growthSpent");
  if (growthN || armed?.armed) mentalRows.push({ label: `Growth: ${growthN} stack${growthN === 1 ? "" : "s"}${armed?.armed ? " (armed)" : ""}`, detail: armed?.armed ? `Ready for your next action: ${Object.keys(armed.opts ?? {}).map(k => wondersG.OPTIONS[k]?.label ?? k).join(", ")}` : "Pick the options your next action spends them on (or answer the popup as it pays its AP/RP)",
    cost: "Free", action: "growth", icon: "fa-solid fa-seedling", disabled: !growthN, codex: "entry:mental-growth-dream:cultivate" });
  if (wonders.tenetFor(actor, `${wondersE.FORTUNE}:rig`)) mentalRows.push({ label: "Rig", detail: `Any time, once per round: roll the Fortune Table, then an attack roll at a creature within 100 ft applies it on a hit (its numbers × your Tenet's multiplier, ${wonders.tenetFor(actor, `${wondersE.FORTUNE}:rig`)?.mult ?? 1})`, cost: "Free (once per round)", action: "rig", icon: "fa-solid fa-dice" });
  if (wonders.tenetFor(actor, `${wondersF.RUIN}:doom`)) mentalRows.push({ label: "Doom", detail: `Any time, once per round: roll the Ruin Table, then an attack roll at a creature within 100 ft applies it on a hit (its numbers × your Tenet's multiplier, ${wonders.tenetFor(actor, `${wondersF.RUIN}:doom`)?.mult ?? 1})`, cost: "Free (once per round)", action: "doom", icon: "fa-solid fa-skull" });
  mentalRows.push(...esotericMod.actionRows(actor));          // Esoteric Arts: Seed, Rebind, Unbind, Rend (and the GM's "Turn hostile" on an Omen)
  if (ponderT >= 5 && concs.length > 1) mentalRows.push({ label: "Daydreaming", detail: "Choose which Concentration can't be broken", cost: "Free", action: "daydream", icon: "fa-solid fa-cloud" });
  if (psionT >= 1) mentalRows.push({ label: "Psion Sense", detail: `Spot check for mental energies within ${mctx.farSight ? 1000 : 100} ft`, cost: "Check", action: "psionSense", icon: "fa-solid fa-brain" });
  if (psionT >= 2) mentalRows.push({ label: "Far Sight", detail: "Psion Sense 1000 ft, Ranged Manifestations 500 ft, until your next turn", cost: "2 AP + ⚡ total Mind", action: "farSight", icon: "fa-solid fa-binoculars" });
  if (psionT >= 4) mentalRows.push({ label: "Aura Sight", detail: "Spot everything in Psion range; doubles Area Manifestations until your next turn", cost: "2 AP + ⚡ half total Mind", action: "auraSight", icon: "fa-solid fa-eye" });

  return [
    { key: "act-combat", name: "Combat", actions: combat },
    ...(mentalRows.length ? [{ key: "act-mental", name: "Mental", actions: mentalRows }] : []),
    ...(magicRows.length ? [{ key: "act-magic", name: "Magic", actions: magicRows }] : []),
    ...(shroudRows.length ? [{ key: "act-shroud", name: "Shroud", actions: shroudRows }] : []),
    ...(parryRows.length ? [{ key: "act-parry", name: "Parry", actions: parryRows }] : []),
    ...(armorRows.length ? [{ key: "act-heavy", name: armorName, actions: armorRows }] : []),
    ...(moveRows.length ? [{ key: "act-move", name: moveName, actions: moveRows }] : []),
    ...(dexRows.length ? [{ key: "act-dex", name: "Dexterity Methods", actions: dexRows }] : []),
    ...(conRows.length ? [{ key: "act-con", name: "Constitution Methods", actions: conRows }] : []),
    ...(grappleRows.length ? [{ key: "act-grappling", name: "Grappling Methods", actions: grappleRows }] : []),
    ...(curvedRows.length ? [{ key: "act-curved", name: "Curved Weapons", actions: curvedRows }] : []),
    ...(strengthRows.length ? [{ key: "act-strength", name: "Strength Methods", actions: strengthRows }] : []),
    ...(strikerRows.length ? [{ key: "act-striker", name: "Striker Weapons", actions: strikerRows }] : []),
    ...(assaultRows.length ? [{ key: "act-assault", name: "Assault Weapons", actions: assaultRows }] : []),
    ...(weightedRows.length ? [{ key: "act-weighted", name: "Weighted Weapons", actions: weightedRows }] : []),
    ...(mediumRows.length ? [{ key: "act-medium", name: "Medium Armor", actions: mediumRows }] : []),
    ...(rapidRows.length ? [{ key: "act-rapid", name: "Rapid Weapons", actions: rapidRows }] : []),
    ...(swiftRows.length ? [{ key: "act-swift", name: "Swift Weapons", actions: swiftRows }] : []),
    ...(martial.length ? [{ key: "act-martial", name: "Martial Theory", actions: martial }] : []),
    ...(genericRows.length ? [{ key: "act-generic", name: "Generic", actions: genericRows }] : []),
    ...(ancestryRows.length ? [{ key: "act-ancestry", name: "Ancestry", actions: ancestryRows }] : []),
    ...(itemRows.length ? [{ key: "act-items", name: "Items", actions: itemRows }] : []),
    { key: "act-checks", name: "Checks", actions: checks }
  ];
}

/**
 * The Reaction List tab: every popup this character can be asked (usually in someone else's turn) and every offer card the system posts for them, each with a
 * switch. Off, a popup counts as "no" and an offer card isn't posted. Same row shape as the Action List (the Token Action HUD shows it too).
 */
export function buildReactionList(actor) {
  const sys = actor.system;
  const list = reactionRules.reactionRows(actor, { tenet: wonders.tenetOf(actor)?.id?.split(":")[1] ?? "", tenets: wonders.tenetsOf(actor).map(t => t.id?.split(":")[1] ?? ""), iconKind: sys.icon?.system.profile?.kind ?? "",
    hasPremonition: actions.spellEffects(actor, "premonition").length > 0, hasUmbral: actions.spellEffects(actor, "umbralCharge").length > 0, hasGrowth: wondersG.growthCount(actor) > 0,
    ponderance: skills.tierOf(sys.trees, "mental-ponderance-arts"), snappence: skills.tierOf(sys.trees, "mental-snappence-arts"), tier: w => skills.tierOf(sys.trees, w), ancestry: sys.abc?.ancestry ?? "",
    theory: mentalRules.theoryTier(sys.trees), anyWonder: mental.manifestContext(actor).wonders.length > 0 });
  const row = r => ({ label: `${r.label}: ${r.off ? (r.card ? "hidden" : "skipped") : (r.card ? "shown" : "asked")}`,
    detail: `${r.tip} ${r.off ? (r.card ? "The card isn't posted." : "You are not asked: it counts as no.") : (r.card ? "The card is posted when it comes up." : "A popup asks you when it comes up.")}`,
    cost: r.off ? "Off: click to turn on" : "On: click to turn off", action: "martial", op: `reaction:${r.key}`, icon: r.off ? "fa-solid fa-bell-slash" : "fa-solid fa-bell", off: r.off });
  const popups = list.filter(r => !r.card).map(row), cards = list.filter(r => r.card).map(row);
  return [...automationRows(actor), ...(popups.length ? [{ key: "react-popups", name: "Popups", actions: popups }] : []), ...(cards.length ? [{ key: "react-cards", name: "Offer cards", actions: cards }] : [])];
}

/** The Reaction List's Automation group: Auto-Dodge (with its setup), Auto-Limber, and keeping start-of-turn abilities up. */
function automationRows(actor) {
  const a = automationRules.automationOf(actor);
  const tier = id => skills.tierOf(actor.system.trees, id);
  const onOff = on => ({ cost: on ? "On: click to turn off" : "Off: click to turn on", icon: on ? "fa-solid fa-toggle-on" : "fa-solid fa-toggle-off", off: !on });
  const tries = automationRules.dodgeTries(a).map(k => automationRules.DODGE_TRIES.find(t => t.key === k).label);
  const rows = [{ label: `Auto-Dodge: ${a.dodge.on ? "on" : "off"}`, action: "martial", op: "auto:dodge", ...onOff(a.dodge.on),
    detail: `Dodge every attack on your own${a.dodge.on && tries.length ? `, trying ${tries.join(", ")} first when they're offered and affordable` : ""}. Turning it on asks which reactions to try.` }];
  if (tier("martial-medium-armor") >= 1) rows.push({ label: `Auto-Limber: ${a.limber ? "on" : "off"}`, action: "martial", op: "auto:limber", ...onOff(a.limber), detail: "Take Limber whenever it's offered and the Energy is there." });
  const can = { berserk: tier("martial-striker-weapons") >= 2, properStance: tier("martial-assault-weapons") >= 5, quicken: tier("martial-unarmored") >= 4, smashing: tier("martial-weighted-weapons") >= 4 };
  for (const k of automationRules.KEEP_UP) {
    if (!can[k.key]) continue;
    rows.push({ label: `Keep up ${k.label}: ${a.keep[k.key] ? "on" : "off"}`, action: "martial", op: `auto:keep:${k.key}`, ...onOff(a.keep[k.key]),
      detail: `${k.tip} Paid at the start of each turn while the Energy is there; the start-of-turn card says when it couldn't be.` });
  }
  return [{ key: "react-auto", name: "Automation", actions: rows }];
}

/**
 * Run an Action List row without a sheet (Token Action HUD): the row's data-* values are passed to the same handler
 * the sheet button uses.
 */
export function runActionRow(actor, row) {
  const handler = FlowStateActorSheet.DEFAULT_OPTIONS.actions[row.action];
  if (!handler || row.disabled) return;
  const dataset = {};
  if (row.op) dataset.op = row.op;
  if (row.stat) dataset.stat = row.stat;
  if (row.rollLabel) dataset.label = row.rollLabel;
  if (row.condition) dataset.condition = row.condition;
  if (row.grapple) dataset.grapple = "true";
  if (row.itemId) dataset.itemId = row.itemId;
  const target = { dataset, closest: sel => (sel === "[data-item-id]" && row.itemId ? { dataset: { itemId: row.itemId } } : null) };
  return handler.call({ document: actor, actor }, new Event("click"), target);
}

/**
 * The Size picker of an item sheet (Equipment doc): empty is the usual Size for its user (one below; gear two below), which it then follows if the
 * item changes hands. Natural items and Unarmed/Improvised strikes have none (the creature's Size applies).
 */
function itemSizeContext(item) {
  const s = item.system;
  if (!["weapon", "armor", "foci", "shroud", "gear"].includes(item.type) || s?.natural || (item.type === "weapon" && ["unarmed", "improvised"].includes(s?.weaponType))) return {};
  const userSize = item.actor?.system?.size ?? 3;
  const usual = Math.max(0, Math.round(userSize) - (item.type === "gear" ? 2 : 1));
  return { sizeChoices: [{ value: "", label: `Usual (Size ${usual})` }, ...[0, 1, 2, 3, 4, 5].map(n => ({ value: String(n), label: `Size ${n}${n === 2 ? " (neutral)" : n > 2 ? ` (Strengthened ×${n - 2})` : ` (Weakened ×${2 - n})`}` }))],
    sizeSelected: s.size === null || s.size === undefined ? "" : String(s.size), sizeCodex: "entry:generic-athletics:carrying" };
}

/** Change a sheet's picture (owners only; see `askImage`: players browse through a connected GM). */
async function pickImage(event, target) {
  const doc = this.document;
  if (!this.isEditable) return;
  const field = target?.dataset?.edit || "img";
  const current = foundry.utils.getProperty(doc, field) ?? "";
  const url = await askImage(`Picture: ${doc.name}`, current);
  if (!url || url === current) return;
  const update = { [field]: url };
  // An actor's token art follows its portrait, unless the token was given its own picture.
  if (doc.documentName === "Actor" && field === "img") {
    const tex = doc.prototypeToken?.texture?.src;
    if (!tex || tex === current || tex === "icons/svg/mystery-man.svg") update["prototypeToken.texture.src"] = url;
  }
  await doc.update(update);
}

/** The tree each character's Skills tab last showed (kept while the world is open). */
const lastTree = new Map();

export class FlowStateActorSheet extends HandlebarsApplicationMixin(ActorSheetV2) {
  static DEFAULT_OPTIONS = {
    classes: ["flowstate", "sheet", "actor"],
    position: { width: 900, height: 860 },          // wide enough for the stat rows with their + buttons
    form: { submitOnChange: true },
    window: { resizable: true, controls: [{ icon: "fa-solid fa-book-open", label: "Codex", action: "openCodex" },
      { icon: "fa-solid fa-graduation-cap", label: "Sheet tutorial", action: "sheetTour" }] },
    actions: {
      editImage: pickImage,
      sheetTour: function () { return import("./sheet-tour.mjs").then(m => m.startSheetTour(this.document)); },
      openCodex: () => openCodex(),
      rollStat: FlowStateActorSheet.onRollStat,
      rollD100: FlowStateActorSheet.onRollD100,
      attack: FlowStateActorSheet.onAttack,
      dodge: FlowStateActorSheet.onDodge,
      recoverEnergy: FlowStateActorSheet.onRecoverEnergy,
      cast: FlowStateActorSheet.onCast,
      spiritSense: FlowStateActorSheet.onSpiritSense,
      manifest: function () { return mental.manifest(this.document); },
      alignSet: function () { return mental.setAlignmentActivity(this.document); },
      fluidity: function () { return mental.fluidity(this.document); },
      endConcentration: function () { return concentration.endDialog(this.document); },
      trance: function () { return ponderanceMod.trance(this.document); },
      reflex: function () { return snappenceMod.reflexManual(this.document); },
      expand: function (event, target) { return wondersC.expand(this.document, target.dataset?.op ?? target.closest?.("[data-op]")?.dataset.op); },
      ejecta: function () { return wondersD.ejecta(this.document); },
      growth: function () { return wondersG.armGrowth(this.document); },
      omenSeed: function () { return esotericMod.seed(this.document); },
      omenRebind: function (event, target) { return esotericMod.rebind(this.document, target.closest("[data-item-id]")?.dataset.itemId ?? null); },
      omenUnbind: function (event, target) { return esotericMod.unbind(this.document, target.closest("[data-item-id]")?.dataset.itemId ?? null); },
      omenRend: function () { return esotericMod.rend(this.document); },
      omenHostile: function () { return esotericMod.turnHostile(this.document); },
      rig: function () { return wondersE.rig(this.document); },
      doom: function () { return wondersF.doom(this.document); },
      daydream: function () { return concentration.chooseDaydream(this.document); },
      triggerPremeditated: async function (event, target) { const e = await fromUuid(target.closest("[data-item-id]")?.dataset.itemId); return e ? ponderanceMod.triggerPremeditated(this.document, e) : null; },
      useTrance: async function (event, target) { const e = await fromUuid(target.closest("[data-item-id]")?.dataset.itemId); return e ? ponderanceMod.useTrance(this.document, e) : null; },
      dismissWonder: function () { return mental.dismiss(this.document); },
      choosePatron: function () { return mental.choosePatron(this.document); },
      attuneIcon: function (event, target) { const item = target?.closest?.("[data-item-id]") ? this.document.items.get(target.closest("[data-item-id]").dataset.itemId) : null; return mental.attuneIcon(this.document, item); },
      activateWard: function () { return mental.activateWard(this.document); },
      psionSense: function () { return mental.psionSense(this.document); },
      momentum: function () { return wonders.momentum(this.document); },
      useStolenAction: function () { return chargesMod.useStolenAction(this.document); },
      finishRite: function () { return forgingMod.finishRite(this.document); },
      stabilize: function () { return gravityMod.stabilize(this.document); },
      toggleFlying: function () { return gravityMod.setFlying(this.document, !this.document.statuses?.has?.("flying")); },
      spendCharge: async function (event, target) { const e = await fromUuid(target.closest("[data-item-id]")?.dataset.itemId); return e ? wonders.consumeCharge(this.document, e) : null; },
      useRedirect: function () { return wonders.useRedirect(this.document); },
      farSight: function () { return mental.farSight(this.document); },
      auraSight: function () { return mental.auraSight(this.document); },
      swapFoci: FlowStateActorSheet.onSwapFoci,
      swapShroud: FlowStateActorSheet.onSwapShroud,
      fireDelayed: FlowStateActorSheet.onFireDelayed,
      deckDraw: FlowStateActorSheet.onDeckDraw,
      senseSwap: FlowStateActorSheet.onSenseSwap,
      toggleReactive: FlowStateActorSheet.onToggleReactive,
      deckMulligan: FlowStateActorSheet.onDeckMulligan,
      useHeld: FlowStateActorSheet.onUseHeld,
      cycleShieldOrder: FlowStateActorSheet.onCycleShieldOrder,
      posture: FlowStateActorSheet.onPosture,
      rest: FlowStateActorSheet.onRest,
      clearCondition: FlowStateActorSheet.onClearCondition,
      createItem: FlowStateActorSheet.onCreateItem,
      editItem: FlowStateActorSheet.onEditItem,
      deleteItem: FlowStateActorSheet.onDeleteItem,
      weaponAttack: FlowStateActorSheet.onWeaponAttack,
      reload: FlowStateActorSheet.onReload,
      toggleField: FlowStateActorSheet.onToggleField,
      repair: FlowStateActorSheet.onRepair,
      spendStat: FlowStateActorSheet.onSpendStat,
      unlockTier: FlowStateActorSheet.onUnlockTier,
      selectTree: FlowStateActorSheet.onSelectTree,
      pinTree: FlowStateActorSheet.onPinTree,
      lowerTier: FlowStateActorSheet.onLowerTier,
      martial: FlowStateActorSheet.onMartial,
      generic: function (event, target) { return generic.run(this.document, target.dataset.op); },
      ancestry: function (event, target) { return ancestry.run(this.document, target.dataset.op); },
      consumable: function (event, target) { return consumables.run(this.document, target.dataset.op, target.dataset.itemId ?? target.closest?.("[data-item-id]")?.dataset?.itemId); },
      endEffect: FlowStateActorSheet.onEndEffect,
      changeAbc: function () { if (game.user.isGM) return import("./wizard.mjs").then(w => w.CharacterWizard.openFor(this.document)); }
    }
  };

  static PARTS = {
    header: { template: "systems/flowstate/templates/actor-header.hbs" },
    tabs: { template: "templates/generic/tab-navigation.hbs" },
    main: { template: "systems/flowstate/templates/actor-main.hbs", scrollable: [""] },
    skills: { template: "systems/flowstate/templates/actor-skills.hbs", scrollable: [".fs-skill-nav", ".fs-skill-main"] },          // the list and the tree scroll on their own
    actions: { template: "systems/flowstate/templates/actor-actions.hbs", scrollable: [""] },
    reactions: { template: "systems/flowstate/templates/actor-reactions.hbs", scrollable: [""] },
    equipment: { template: "systems/flowstate/templates/actor-equipment.hbs", scrollable: [""] },
    misc: { template: "systems/flowstate/templates/actor-misc.hbs", scrollable: [""] },
    notes: { template: "systems/flowstate/templates/actor-notes.hbs", scrollable: [""] }
  };

  /** Top-level tabs. More tabs can be added here (and as PARTS) later. */
  static TABS = {
    primary: {
      tabs: [
        { id: "main", label: "Main", icon: "fa-solid fa-user" },
        { id: "skills", label: "Skills", icon: "fa-solid fa-sitemap" },
        { id: "actions", label: "Action List", icon: "fa-solid fa-list-check" },
        { id: "reactions", label: "Reaction List", icon: "fa-solid fa-bell" },
        { id: "equipment", label: "Equipment", icon: "fa-solid fa-shield-halved" },
        { id: "misc", label: "Misc", icon: "fa-solid fa-sliders" },
        { id: "notes", label: "Notes", icon: "fa-solid fa-feather" }
      ],
      initial: "main"
    }
  };

  /** The Sheet tutorial is for characters, and only their owners. */
  _getHeaderControls() {
    const controls = super._getHeaderControls();
    return this.document.type === "character" && this.document.isOwner ? controls : controls.filter(c => c.action !== "sheetTour");
  }

  /** Each tab part gets its own tab state as `tab`. */
  async _preparePartContext(partId, context, options) {
    context = await super._preparePartContext(partId, context, options);
    if (context.tabs?.[partId]) context.tab = context.tabs[partId];
    return context;
  }

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    context.tabs = this._prepareTabs("primary");
    const actor = this.document;
    const sys = actor.system;
    context.abcView = notCreature(actor) ? null : abcView(actor);
    context.isOwner = actor.isOwner;
    const d = sys.derived;

    const groups = {};
    for (const [key, meta] of Object.entries(STATS)) {
      (groups[meta.group] ??= { name: meta.group, stats: [] }).stats.push({ key, ...meta, ...d.effective[key] });
    }

    const hold = actor.statuses?.has("grappled") ? actions.grappleHold(actor) : null;
    const moveNote = hold?.static ? `Grappled — ${hold.why}, can't move`
      : hold ? `Grappled — only within ${hold.leash} ft of ${hold.holder.name}`
      : `${actions.moveParams(actor).cost} AP per move${actions.dragging(actor) ? " (dragging a grappled creature)" : ""}`;
    const lost = sys.movement.speedLoss;
    const speedNote = (lost?.total ? `Speed -${Math.min(100, lost.total)}% of ${d.move} ft (${[lost.armor && `armor ${lost.armor}%`, lost.affix && `Affixes ${lost.affix}%`, lost.alignment && `Alignment ${lost.alignment}%`].filter(Boolean).join(", ")}; 5 ft minimum)` : `Speed ${d.move} ft (your Size's maximum)`)
      + (d.wings && !d.wings.flying ? `. On the ground your wings halve it${d.wings.grounded ? " (you can't fly with your hands this full)" : ": take off to move at full speed"}` : "")
      + (sys.movement.hasteTimes > 1 ? `. Haste: ${sys.movement.hasteTimes} times as fast, ${sys.movement.speed} ft (past your Size's maximum)` : "");

    const stats = { str: d.effective.str.value, dex: d.effective.dex.value };
    const weapons = weaponRows(actor);
    const totalHands = actor.items.filter(i => i.type === "weapon" || i.type === "foci").reduce((n, i) => n + (i.system.weaponType === "unarmed"
      ? (i.system.equipped ? 1 : 0) + (i.system.secondHand ? 1 : 0) : i.system.equipped ? (i.system.twoHanded ? 2 : 1) : 0), 0);
    const armor = actor.items.filter(i => i.type === "armor").map(i => ({
      id: i.id, name: i.name, img: i.img, system: i.system, profile: i.system.profile, stealthAuto: i.system.profile?.stealthDis === Infinity
    }));
    const affixNames = p => (p.affixes ?? []).map(k => AFFIXES[k]?.label).filter(Boolean).join(", ");
    const foci = actor.items.filter(i => i.type === "foci").map(i => {
      const p = i.system.profile;
      const handsFree = 2 - totalHands + (i.system.equipped ? (i.system.twoHanded ? 2 : 1) : 0);
      return { id: i.id, name: i.name, img: i.img, system: i.system, profile: p, affixText: p.valid ? affixNames(p) : "",
        statLabel: p.valid ? STATS[p.scalingStat]?.abbr ?? "" : "", trText: p.valid ? (p.tr ?? "1–3") : "",
        holdTip: i.system.equipped ? "Held (click to put away)" : "Hold it (a held item: uses a hand)",
        twoHandBlocked: !i.system.twoHanded && i.system.equipped && handsFree < 2 };
    });
    const shrouds = actor.items.filter(i => i.type === "shroud").map(i => {
      const p = i.system.profile;
      return { id: i.id, name: i.name, img: i.img, system: i.system, profile: p, affixText: p.valid ? affixNames(p) : "" };
    });

    const affixes = actor.items.filter(i => i.type === "affix").map(i => ({ id: i.id, name: i.name, img: i.img, system: i.system, profile: i.system.profile }));
    const affixCost = lost => lost?.affix ? `Attuned Affixes cost ${lost.affix}% speed` : "Free Affixes cover every attuned Affix";
    const icons = actor.items.filter(i => i.type === "icon").map(i => {
      const p = i.system.profile;
      const tn = iconTenet(i.system);
      return { id: i.id, name: i.name, img: i.img, system: i.system, profile: p, tenetName: tn?.name ?? "", tenetText: tn?.text ?? "", tenetMult: tn?.mult ?? 1 };
    });
    const collapsed = collapsedFor(actor.uuid);
    const actionGroups = buildActionList(actor, weapons, stats).map(g => ({ ...g, open: !collapsed.has(g.key) }));
    const reactionGroups = buildReactionList(actor).map(g => ({ ...g, open: !collapsed.has(g.key) }));
    const open = Object.fromEntries(["weapons", "armor", "foci", "shrouds", "affixes", "icons", "currency", "misc"].map(k => [k, !collapsed.has(k)]));

    return Object.assign(context, {
      actor,
      system: sys,
      d,
      actionGroups, reactionGroups,
      icons, affixes, affixCostNote: affixCost(sys.movement?.speedLoss),
      open,
      editable: this.isEditable,
      isGM: game.user.isGM,
      shieldRows: shieldOrderRows(actor),
      // Ignite / Stain stacks on armor and on the other held or worn objects that were aimed at, by name.
      armorConditions: [sys.armor, ...actions.aimableItems(actor).filter(x => x.type !== "armor")].filter(Boolean).map(x => {
        const cond = x.system.conditions ?? {}, melted = meltedTotal(cond);
        const txt = Object.entries(cond).filter(([k, v]) => v > 0 && k !== "melted").map(([k, v]) => `${v} ${k === "ignite" ? "Ignite" : STAIN_VARIANTS[k]?.label ?? k}`).join(", ") + (melted ? ` (${melted} Melted)` : "");
        return txt ? `${x.name}: ${txt}` : "";
      }).filter(Boolean).join(" · "),
      showFocus: skills.tierOf(sys.trees, "magic-theory") >= 2,
      focusChoices: coreChoices(sys.trees),
      focusEditable: this.isEditable && !actions.inActiveCombat(actor),
      inCombat: actions.inActiveCombat(actor),
      creation: sys.creation,
      buildOpen: this.isEditable && (game.user.isGM || sys.creation),
      carried: (() => { const c = carried(actor.items); return c.any ? `${c.pounds} lb · ${c.volume} ft³` : ""; })(),
      // Characters are always Size 3 until Ancestry exists; the GM can set NPC sizes.
      sizeEditable: this.isEditable && game.user.isGM && actor.type === "npc",
      // NPCs: a fixed dodge (on/off and its value) that attacks are compared with instead of a dodge roll; the default value is the 2d roll's average.
      fixedDodge: actor.type === "npc" ? (f => ({ on: !!f?.on, value: Number.isFinite(Number(f?.value)) && f?.value !== "" && f?.value != null ? Number(f.value) : sys.derived.dodgeDie + 1, editable: this.isEditable }))(actor.getFlag("flowstate", "fixedDodge")) : null,
      // NPCs: an object (a projectile, a dummy, a door) has no Pain Threshold and is never Unconscious or Prone; the world option makes every fixed-dodge NPC one.
      objectTick: actor.type === "npc" ? { on: !!actor.getFlag("flowstate", "object"), forced: isObject(actor) && !actor.getFlag("flowstate", "object"), editable: this.isEditable && game.user.isGM } : null,
      isObject: isObject(actor),
      canSpendStats: this.isEditable && !sys.creation && sys.unspentStats > 0,
      statPointsLabel: `${sys.unspentStats} stat point${sys.unspentStats === 1 ? "" : "s"}`,
      skillView: this.#skillContext(),
      statGroups: Object.values(groups),
      sizeChoices: Object.fromEntries([...Object.keys(SIZES), ...(actor?.type === "npc" ? ["6", "7"] : [])].map(k => [k, `Size ${k}${Number(k) > 5 ? " (rare)" : ""}`])),
      senseChoices: SENSE_LEVELS,
      // Lift, the senses and Fully Magical are edited as stored: abilities raise them in play, and saving the sheet must not write the raised value back.
      stored: (src => ({ lift: src.lift ?? 0, magical: !!src.magical, senses: src.senses ?? sys.senses,
        liftNow: (sys.lift ?? 0) !== (src.lift ?? 0) ? sys.lift : null, magicalNow: !!sys.magical !== !!src.magical,
        sensesNow: Object.fromEntries(["sight", "hearing", "smell"].map(k => [k, sys.senses?.[k] !== (src.senses ?? sys.senses)?.[k] ? SENSE_LEVELS[sys.senses?.[k]] ?? "" : ""])) }))(actor._source?.system ?? sys),
      // The poles (Wonders) it serves, for the Bestiary (Recognition, Bounty, Follow the Pole, Pack Hunter, Pole-Bound): its own, its Patron, and the GM's mark.
      poles: {
        auto: [...new Set([bestiaryRules.wonderOf(actor), actor.getFlag?.("flowstate", "patron")].filter(Boolean))].map(w => mentalRules.wonderById(w)?.name).filter(Boolean).join(", "),
        choices: { "": "— None —", ...Object.fromEntries(mentalRules.WONDERS.map(w => [w.id, w.name])) },
        marked: actor.getFlag?.("flowstate", "servesPole") ?? ""
      },
      moveNote, speedNote,
      // Take off / Land in the header, for anything that can fly (wings or Lift).
      flight: d.wings || (sys.lift ?? 0) > 0 || actor.statuses?.has("flying") ? (() => {
        const up = !!actor.statuses?.has("flying"), no = up ? "" : gravityMod.cantFly(actor);
        return { flying: up && !d.wings?.grounded, blocked: !!no, label: up && !d.wings?.grounded ? "Flying" : "On the ground",
          tip: no || (up ? "Flying. Click to land" : "On the ground. Click to take off") + (d.wings ? ` (${d.wings.fly} ft/AP at most flying, ${d.wings.ground} on the ground)` : "") };
      })() : null,
      showOptional: game.settings.get("flowstate", "showOptionalFields"),
      hpState: sys.hp.destroyed ? "Body destroyed" : sys.hp.value <= 0 ? (isObject(actor) ? "Destroyed" : "Dead") : sys.hp.value < sys.hp.pain && !isObject(actor) ? "Unconscious" : "",
      weapons,
      handsLabel: `${Math.max(0, 2 - totalHands)} of 2 hands free`,
      armor,
      foci,
      shrouds,
      wornArmor: sys.armor,
      moveLeft: actions.moveLeft(actor), moveStatus: actions.moveStatus(actor),
      currencies: currencyRows(getCurrencies(), sys.currency),
      gear: actor.items.filter(i => i.type === "gear").map(i => ({ id: i.id, name: i.name, img: i.img, system: i.system, token: consumables.tokenInfo(i),
        ammoNote: i.system.ammoType ? `${WEAPON_TYPES[i.system.ammoType]?.label ?? i.system.ammoType} ammunition (max ${actions.AMMO_MAX})` : "" })),
      activeEffects: activeEffectRows(actor)
    });
  }

  /** Which tree the Skills tab is showing, and the list's filter (per open sheet; the tree is remembered per character). */
  skillSelection = { tree: null, filter: "" };

  #skillContext() {
    const sys = this.document.system;
    const state = sys.trees ?? {};
    const sel = this.skillSelection;
    const inCombat = actions.inActiveCombat(this.document);
    const pinned = this.document.getFlag("flowstate", "pinnedTrees") ?? [];
    const senses = sys.senses, ancestry = sys.abc?.ancestry || null, wasteling = !!sys.abc?.wasteling;
    const free = sys.freeTrees ?? {};
    const nav = skills.treeNav(state, { pinned, unspent: sys.skills.unspent, inCombat, filter: sel.filter, senses, ancestry, wasteling, ancestryName: ANCESTRIES[ancestry]?.name ?? "" });
    sel.tree ??= lastTree.get(this.document.uuid) ?? null;
    if (!skills.treeById(sel.tree)) sel.tree = nav.first ?? skills.theoryFor("martial")?.id ?? null;
    lastTree.set(this.document.uuid, sel.tree);
    const tree = skills.treeById(sel.tree);
    const current = tree ? skills.tierOf(state, tree.id) : 0;
    const next = tree ? skills.nextTier(state, tree, sys.skills.unspent, { inCombat, senses, ancestry, wasteling }) : null;
    const freeTier = tree ? skills.tierOf(free, tree.id) : 0;
    const ectx = energyContext(this.document);
    const tp = treePower(this.document, tree);
    // A Wonder's Tenet scales with the Tenet multiplier of the Icon that carries it (its Wonder's stat ÷ 10, capped by the Icon's Grade), not Wonder Power;
    // a Tenet you don't have active is shown as printed.
    const tenet = tree ? mentalRules.wonderById(tree.id)?.tenet ?? null : null;
    const tenetName = tenet?.name ?? null;
    const tenetMult = tenet ? wonders.tenetFor(this.document, tenet.id)?.mult ?? null : null;
    const tenetTp = tenetMult ? { kind: "Tenet", power: tenetMult } : null;
    const mark = r => ({ ...r, selected: r.id === sel.tree });
    // The list's groups collapse (remembered per character, like the sheet's other sections). A search shows every group open.
    const collapsed = collapsedFor(this.document.uuid);
    const group = (key, label, icon, rows) => ({ key, label, icon, rows: rows.map(mark), open: !!sel.filter || !collapsed.has(key) });
    const groups = [
      ...(nav.pinned.length ? [group("skills:pinned", "Pinned", "fa-solid fa-thumbtack", nav.pinned)] : []),
      ...(nav.yours.length ? [group("skills:yours", "Your trees", "fa-solid fa-star", nav.yours)] : []),
      ...nav.unlock.map(g => group(`skills:start:${g.id}`, `${g.label}: can start`, "fa-solid fa-lock-open", g.rows))
    ];
    return {
      nav: { groups, pinned: nav.pinned.map(mark), yours: nav.yours.map(mark), unlock: nav.unlock.map(g => ({ ...g, rows: g.rows.map(mark) })),
        filter: sel.filter, canPin: this.isEditable,
        empty: !nav.pinned.length && !nav.yours.length && !nav.unlock.length },
      weaponNote: weaponTreeNote(tree, state),
      scaleNote: [tp?.power > 1 ? `Numbers are worked out for your ${tp.kind} Power ${tp.power}.` : "", tenetName ? (tenetMult ? `${tenetName} uses your Icon's Tenet multiplier (×${tenetMult}).` : `${tenetName} is shown as printed (it isn't your active Tenet).`) : ""].filter(Boolean).join(" "),
      lockedNote: tree && !skills.isAvailable(state, tree, { senses, ancestry, wasteling }) ? `Opens at ${skills.requirementText(tree, { senses })}.` : "",
      freeNote: freeTier ? `Tiers 1–${freeTier} come free with your Background (they aren't Skill Points).` : "",
      tree: tree && {
        id: tree.id, name: tree.name, current, max: skills.MAX_TIER, codex: codexId.tree(tree.id), pinned: pinned.includes(tree.id),
        archLabel: tree.group ? `${skills.coreFor(tree)?.name ?? ""} (Generic)` : tree.archetype === "ancestry" ? `${ANCESTRIES[ancestry]?.name ?? ""} (Ancestry)` : skills.ARCHETYPES.find(a => a.id === tree.archetype)?.label ?? "",
        tiers: tree.tiers.map(t => {
          const owned = t.tier <= current;
          const isNext = t.tier === current + 1;
          return {
            ...t, entries: t.entries.map(e => ({ ...scaleEntry(withEnergy(e, treeEnergyContext(ectx, tree)), e.name && e.name === tenetName ? tenetTp : tp), codex: codexId.entry(tree.id, e.name) })), owned, isNext, locked: !owned && !isNext,
            free: t.tier === 0, background: t.tier > 0 && t.tier <= freeTier,
            cost: t.tier, canUnlock: isNext && next?.ok && this.isEditable,
            reason: isNext ? next.reason : `Unlock Tier ${t.tier - 1} first.`,
            canLower: game.user.isGM && owned && t.tier === current && t.tier > 0 && t.tier > freeTier,
            automated: AUTOMATED[tree.id]?.[t.tier] ?? "",
            automatedLabel: AUTOMATED[tree.id]?.[t.tier]?.startsWith("Passive") ? "Passive" : "Automated"
          };
        })
      },
      table: wonderTable(tree, this.document, tp),
      points: sys.skills,
      gmPoints: game.user.isGM && this.isEditable
    };
  }

  /** Track section collapse state; keep header buttons (e.g. +) from toggling the section. */
  _onRender(context, options) {
    super._onRender?.(context, options);
    // The Skills tab's tree filter: view state only (not saved to the actor).
    const filter = this.element.querySelector(".fs-skill-filter");
    filter?.addEventListener("change", event => event.stopPropagation());
    filter?.addEventListener("input", event => {
      event.stopPropagation();
      this.skillSelection.filter = event.target.value;
      clearTimeout(this._skillFilterT);
      this._skillFilterT = setTimeout(async () => {
        await this.render();
        const f = this.element.querySelector(".fs-skill-filter");
        f?.focus(); f?.setSelectionRange?.(f.value.length, f.value.length);
      }, 200);
    });
    const uuid = this.document.uuid;
    for (const details of this.element.querySelectorAll("details.fs-collapse[data-section]")) {
      details.addEventListener("toggle", () => {
        // A skill search opens every group to show its matches: that isn't the player opening them, so what they had folded stays folded afterwards.
        if (this.skillSelection?.filter && details.classList.contains("fs-skill-group")) return;
        const set = collapsedFor(uuid);
        if (details.open) set.delete(details.dataset.section);
        else set.add(details.dataset.section);
        collapsedSections.set(uuid, set);
      });
      for (const btn of details.querySelectorAll("summary button")) {
        btn.addEventListener("click", event => event.preventDefault());
      }
    }
  }

  static onRollStat(event, target) { return actions.rollStatCheck(this.document, target.dataset.stat); }
  static onRollD100(event, target) {
    const label = target.dataset.label;
    return actions.rollCheck(this.document, label, { apCost: label === "Spot" && actions.inActiveCombat(this.document) ? 1 : 0 });
  }
  static onAttack() { return actions.rollAttackCheck(this.document); }
  static onDodge() { return actions.rollDodge(this.document); }
  static onRecoverEnergy() { return actions.recoverEnergy(this.document); }
  static onCast() { return casting.castSpell(this.document); }
  static onSpiritSense() { return casting.spiritSense(this.document); }
  static onSwapFoci() { return casting.swapFoci(this.document); }
  static onSenseSwap() { return conjureEngine.toggleSenseSwap(this.document); }
  static async onToggleReactive() { const a = this.document; return a.getFlag("flowstate", "reactiveOff") ? a.unsetFlag("flowstate", "reactiveOff") : a.setFlag("flowstate", "reactiveOff", true); }
  static onDeckDraw() { return fociEngine.drawCard(this.document); }
  static onDeckMulligan() { return fociEngine.mulligan(this.document); }
  static onSwapShroud() { return casting.swapShroud(this.document); }
  static onFireDelayed(event, target) { return casting.fireDelayed(this.document, target.dataset.itemId ?? target.closest?.("[data-item-id]")?.dataset.itemId); }
  static onUseHeld(event, target) { return casting.useHeldSpell(this.document, target.dataset.itemId ?? target.closest?.("[data-item-id]")?.dataset.itemId); }
  /** Adjust (Protection Arcana T3): the holder chooses where their Shield sits in the order damage is absorbed. */
  static async onCycleShieldOrder(event, target) {
    const e = this.document.effects.get(target.dataset.effectId);
    if (!e) return;
    const i = SHIELD_ORDERS.findIndex(o => o.key === orderKey(e));
    await e.update({ "flags.flowstate.spellEffect.order": SHIELD_ORDERS[(i + 1) % SHIELD_ORDERS.length].key });
  }
  static onPosture(event, target) { return actions.setPosture(this.document, target.dataset.op); }
  static onRest() { return actions.rest(this.document); }
  static onClearCondition(event, target) { return actions.clearCondition(this.document, target.dataset.condition); }

  /** Skills tab: show a tree. */
  static onSelectTree(event, target) {
    this.skillSelection.tree = target.dataset.tree;
    this.render();
  }
  /** Skills tab: pin a tree to the top of the list, or unpin it (the character's own list). */
  static async onPinTree(event, target) {
    event.stopPropagation();
    const id = target.dataset.tree, pins = this.document.getFlag("flowstate", "pinnedTrees") ?? [];
    await this.document.setFlag("flowstate", "pinnedTrees", pins.includes(id) ? pins.filter(x => x !== id) : [...pins, id]);
  }

  static #item(sheet, target) {
    return sheet.document.items.get(target.closest("[data-item-id]")?.dataset.itemId);
  }

  /** An item dragged from the Forge (the catalog) is given at the Grade set there; anything else drops as usual. */
  async _onDrop(event) {
    let data = null;
    try { data = JSON.parse(event.dataTransfer?.getData("text/plain") || "null"); } catch (err) { data = null; }
    if (data?.type === "FlowStateCatalog") { event.preventDefault?.(); return dropEntry(this.document, data); }
    return super._onDrop(event);
  }

  /** The + buttons: open the Forge (the item catalog) to give this character an item of that kind. */
  static onCreateItem(event, target) {
    return CatalogApp.open({ actor: this.document, type: target.dataset.type ?? "gear" });
  }
  static onEditItem(event, target) { FlowStateActorSheet.#item(this, target)?.sheet.render(true); }
  static onDeleteItem(event, target) {
    const item = FlowStateActorSheet.#item(this, target);
    if (item) return actions.dropOrDelete(this.document, item);
  }
  static onWeaponAttack(event, target) {
    const item = FlowStateActorSheet.#item(this, target);
    if (item) return actions.rollWeaponAttack(this.document, item, null, { grapple: target.dataset.grapple === "true" });
  }
  /** GM: end a status/effect (or release a grapple) from the Misc tab. */
  static async onEndEffect(event, target) {
    if (!game.user.isGM) return ui.notifications.warn("Only the GM can end effects manually.");
    const actor = this.document;
    const { status, effectId, release, marked, parryKey, shroudOn } = target.dataset;
    if (marked) return actor.unsetFlag("flowstate", "markedBy");
    if (shroudOn) {
      const sh = await fromUuid(actor.getFlag("flowstate", "shroudOn"));
      return sh ? actions.endShroudPlacement(sh.parent, sh) : actor.unsetFlag("flowstate", "shroudOn");
    }
    if (parryKey) return actor.unsetFlag("flowstate", `parrying.${parryKey}`);
    if (release) return actions.setGrapple(await fromUuid(release), null);
    if (status === "grappled") return actions.setGrapple(actor, null);
    if (status) return actor.toggleStatusEffect(status, { active: false });
    if (effectId) return actor.effects.get(effectId)?.delete();
  }
  static onMartial(event, target) {
    const actor = this.document;
    if (target.dataset.op?.startsWith("auto:")) return actions.toggleAutomation(actor, target.dataset.op.slice(5));
    if (target.dataset.op?.startsWith("reaction:")) {
      const key = target.dataset.op.slice(9);
      return actor.setFlag("flowstate", "autoDecline", { [key]: reactionRules.toggledTo(actor, key) });
    }
    switch (target.dataset.op) {
      case "breakFree": return actions.breakFree(actor);
      case "release": return actions.releaseGrapple(actor);
      case "throwGrappled": return actions.throwGrappled(actor);
      case "psych": case "calm": return actions.useStance(actor, target.dataset.op);
      case "eviscerate": return actions.eviscerate(actor);
      case "careful": return actions.carefulSteps(actor);
      case "parry": return actions.startParry(actor, target.closest("[data-item-id]")?.dataset.itemId ?? target.dataset.itemId);
      case "dip": case "shatter": case "brace": return actions.startParry(actor, target.dataset.op);
      case "unstoppable": return actions.unstoppable(actor);
      case "berserk": return actions.berserk(actor);
      case "seeingRed": return actions.seeingRed(actor);
      case "properStance": return actions.properStance(actor);
      case "trudge": return actions.trudge(actor);
      case "bodyslam": return actions.bodyslam(actor);
      case "spotWeakness": return actions.spotWeakness(actor);
      case "quicken": return actions.quicken(actor);
      case "smashing": return actions.smashing(actor);
      case "taunt": return actions.taunt(actor);
      case "pullAggro": return actions.taunt(actor, { aggro: true });
      case "shakeTaunt": return (async () => {
        const inFightNow = actions.inActiveCombat(actor);
        const pay = !inFightNow ? null : await DialogV2().wait({ window: { title: "Shake off Taunt" }, rejectClose: false,
          content: "<p>Pay with:</p>", buttons: [{ action: "ap", label: "2 AP", default: true }, { action: "rp", label: "2 RP" }] });
        if (inFightNow && !pay) return;
        return actions.shakeTaunt(actor, { pay });
      })();
      case "lockDown": return actions.lockDown(actor);
      case "disrupt": return actions.disrupt(actor);
      case "slam": return actions.slamGrappled(actor);
      case "sheath": return actions.sheathWeapon(actor);
      case "dash": return actions.dash(actor);
      case "leap": return actions.leap(actor);
      case "versatility": return actions.versatility(actor);
      case "mark": return actions.markTarget(actor);
      case "placeShroud": return actions.placeShroud(actor);
      case "hematite": return actions.hematiteRefill(actor);
    }
  }
  static onReload(event, target) {
    const item = FlowStateActorSheet.#item(this, target);
    if (item) return actions.reloadWeapon(this.document, item);
  }
  static onToggleField(event, target) {
    const item = FlowStateActorSheet.#item(this, target);
    const field = target.dataset.field;
    if (item && field) return item.update({ [`system.${field}`]: !item.system[field] });
  }
  static onUnlockTier(event, target) { return actions.unlockTier(this.document, target.dataset.tree); }
  static onLowerTier(event, target) { return actions.lowerTier(this.document, target.dataset.tree); }
  static onSpendStat(event, target) { return actions.spendStatPoint(this.document, target.dataset.stat); }
  static onRepair(event, target) {
    if (!game.user.isGM) return ui.notifications.warn("Only the GM can repair equipment.");
    const item = FlowStateActorSheet.#item(this, target);
    if (item) return item.update({ "system.wear": 0 });
  }
}

export class FlowStateItemSheet extends HandlebarsApplicationMixin(ItemSheetV2) {
  static DEFAULT_OPTIONS = {
    classes: ["flowstate", "sheet", "item"],
    position: { width: 480, height: 420 },
    window: { resizable: true, controls: [{ icon: "fa-solid fa-book-open", label: "Open in the Codex", action: "openCodex" }] },
    form: { submitOnChange: true },
    actions: { editImage: pickImage, resetToEntry: FlowStateItemSheet.onResetToEntry, openCodex: FlowStateItemSheet.onOpenCodex,
      // The GM's "can be bought" flag on this one item (it wins over its catalog entry's).
      toggleBuyable: function () { return game.user.isGM ? this.document.update({ "flags.flowstate.buyable": !canBeBought(this.document) }) : null; } }
  };

  static PARTS = {
    sheet: { template: "systems/flowstate/templates/item-sheet.hbs" }
  };

  /** The item's page in the Codex (its catalog entry, else what it is). */
  static onOpenCodex() {
    const sys = this.document.system;
    return openCodex(sys.catalog?.found ? codexId.item(sys.base) : this.document.name);
  }

  /** GM: drop this copy's changes, so it is its catalog entry again. */
  static onResetToEntry() {
    if (game.user.isGM) return this.document.update({ "system.overrides": [] }, { flowstateRelinked: true });
  }

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const actor = this.document.actor;
    const identityOpen = this.isEditable && (game.user.isGM || !actor || actor.type === "pile" || actor.system?.creation);
    return Object.assign(context, {
      item: this.document, system: this.document.system,
      editable: identityOpen,                 // name, type, material, grade, description, wear
      stateEditable: this.isEditable,          // held, two-handed, loaded
      nameEditable: this.isEditable,           // owners can always rename their items
      lockedNote: this.isEditable && !identityOpen ? "Only the GM can modify this item (you can rename it and change its picture)." : "",
      isGear: this.document.type === "gear",
      ...itemSizeContext(this.document),
      // Consumables (consumables-rules.mjs): what a Festival Token's use does and its uses left; a potion's use line.
      token: consumables.tokenInfo(this.document),
      potion: this.document.system?.use === "potion" ? "Drink or give it from the Action List (Items): 1 AP in combat, one potion per rest." : "",
      cat: (() => {
        const sys = this.document.system, c = sys.catalog;
        if (!c) return null;
        const names = { description: "description", pounds: "weight", volume: "volume", price: "price" };
        const modified = (c.modified ?? []).map(p => names[p] ?? p.replace(/^system\./, "")).join(", ");
        return { ...c, modified, codex: c.found ? codexId.item(c.key) : null, canReset: game.user.isGM && !!sys.overrides?.length, pounds: sys.pounds ?? "", volume: sys.volume ?? "", price: sys.price ?? "",
          gm: game.user.isGM, buyable: canBeBought(this.document), ownBuyable: typeof this.document.flags?.flowstate?.buyable === "boolean" };
      })(),
      densities: Object.fromEntries(Object.entries(OBJECT_DENSITY).map(([k, v]) => [k, v.label])),
      ammoTypes: Object.fromEntries(Object.entries(WEAPON_TYPES).filter(([, v]) => v.ranged).map(([k, v]) => [k, `${v.label} weapons`]))
    });
  }
}

/** Dropdown builder for Martial weapons: Type → Weight → Material → Grade. */
export class FlowStateWeaponSheet extends FlowStateItemSheet {
  static DEFAULT_OPTIONS = { position: { width: 560, height: 640 } };
  static PARTS = { sheet: { template: "systems/flowstate/templates/weapon-sheet.hbs", scrollable: [""] } };

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const sys = this.document.system;
    const p = sys.profile;
    const group = ranged => Object.fromEntries(Object.entries(WEAPON_TYPES).filter(([, v]) => v.ranged === ranged).map(([k, v]) => [k, v.label]));
    const mat = WEAPON_MATERIALS[sys.material];
    return Object.assign(context, {
      p,
      meleeTypes: group(false),
      rangedTypes: group(true),
      weights: Object.fromEntries(Object.entries(WEIGHTS).map(([k, v]) => [k, `${v.label} (${STATS[v.stat].abbr}, ${v.ap} AP)`])),
      materials: materialsFor(WEAPON_MATERIALS, sys.weight),
      unarmed: sys.weaponType === "unarmed",
      improvised: sys.weaponType === "improvised",
      rarity: mat && !["unarmed", "improvised"].includes(sys.weaponType) ? RARITIES[mat.rarity] : "",
      tags: p.valid ? describeTags(p.tags) : [],
      materialName: sys.weaponType === "unarmed" ? "Unarmed" : sys.weaponType === "improvised" ? "Improvised" : mat?.label ?? "",
      damageType: p.valid ? DAMAGE_TYPES[p.damageType] : "",
      scalingLabel: p.valid ? STATS[p.scalingStat].label : "",
      farstrikeLabel: p.valid && p.farstrike > 1 ? `×${p.farstrike} (Farstrike${p.farstrike > 2 ? "+" : ""})` : "Normal",
      throwLabel: p.valid && p.throwType ? `${THROW[p.throwType].label} (${THROW[p.throwType].range} ft)` : "",
      owned: !!this.document.actor,
      hasAmmo: !!sys.ammoType,
      extraTypeChoices: ["unarmed", "improvised"].includes(sys.weaponType) ? []
        : Object.entries(WEAPON_TYPES).filter(([k]) => !["unarmed", "improvised", sys.weaponType].includes(k))
          .map(([k, v]) => ({ key: k, label: `${v.label}${v.ranged ? " (ranged)" : ""}`, on: (sys.extraTypes ?? []).includes(k) }))
    });
  }

  /** Extra-type checkboxes aren't named fields: collect them into system.extraTypes. */
  _processFormData(event, form, formData) {
    const data = super._processFormData(event, form, formData);
    const boxes = [...form.querySelectorAll("input[data-extra-type]")];
    if (boxes.length && !boxes[0].disabled) foundry.utils.setProperty(data, "system.extraTypes", boxes.filter(b => b.checked).map(b => b.dataset.extraType));
    return data;
  }
}

/** Dropdown builder for Martial armor: Weight → Material → Grade. */
export class FlowStateArmorSheet extends FlowStateItemSheet {
  static DEFAULT_OPTIONS = { position: { width: 520, height: 560 } };
  static PARTS = { sheet: { template: "systems/flowstate/templates/armor-sheet.hbs", scrollable: [""] } };

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const sys = this.document.system;
    const p = sys.profile;
    const mat = ARMOR_MATERIALS[sys.material];
    const stealth = p.valid ? (p.stealthDis === Infinity ? "Auto-fail" : p.stealthDis ? `${p.stealthDis}× Disadvantage` : "None") : "";
    return Object.assign(context, {
      p,
      weights: Object.fromEntries(Object.entries(ARMOR_WEIGHTS).map(([k, v]) => [k, v.label])),
      materials: materialsFor(ARMOR_MATERIALS, sys.weight),
      rarity: mat ? RARITIES[mat.rarity] : "",
      materialName: mat?.label ?? "",
      stealth,
      effectiveWeight: p.valid ? ARMOR_WEIGHTS[p.effectiveWeight].label : "",
      owned: !!this.document.actor
    });
  }
}

/** The Affixes in effect on a Foci (Offensive form) or Shroud (Defensive form): the owner's attuned Affix items, with their text and per-Affix settings. */
function affixContext(sys, p, side) {
  const doubledChoices = Object.fromEntries((p.affixes ?? []).map(k => [k, AFFIXES[k]?.label ?? k]));
  const attached = (p.affixes ?? []).map(k => ({ label: AFFIXES[k]?.label ?? k, text: AFFIXES[k]?.[side === "defensive" ? "shroud" : "foci"] ?? "", doubled: p.doubled === k }));
  return { attached, doubledChoices };
}

/** Magic Foci: Type (grouped by casting form) → Grade, attunement, held; shows the Affixes working through it. */
export class FlowStateFociSheet extends FlowStateItemSheet {
  static DEFAULT_OPTIONS = { position: { width: 540, height: 640 } };
  static PARTS = { sheet: { template: "systems/flowstate/templates/foci-sheet.hbs", scrollable: [""] } };

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const sys = this.document.system;
    const p = sys.profile;
    const typeGroups = Object.entries(CASTING_FORMS).map(([form, f]) => ({
      label: f.label, options: Object.fromEntries(Object.entries(FOCI_TYPES).filter(([, t]) => t.form === form).map(([k, t]) => [k, t.label]))
    }));
    const statLabel = k => STATS[k]?.label ?? k;
    return Object.assign(context, {
      p, typeGroups,
      cap: (p.grade ?? 1) * 10,
      scalingLabel: p.valid ? (p.form === "multi" ? `Lesser of Reach and Grasp (${statLabel(p.scalingStat)})` : statLabel(p.scalingStat)) : "",
      trLabel: p.valid ? (p.tr === null || p.tr === undefined ? "1 / 2 / 3 (Raw Casting)" : String(p.tr)) : "",
      isRing: sys.fociType === "ring",
      hasOpal: p.valid && p.doubled === "blackOpal", opalChoices: { targeted: "Targeted", ranged: "Ranged" }, hasEmerald: p.valid && p.affixes?.includes("emerald"),
      spellChoices: coreChoices(this.document.actor?.system?.trees),
      owned: !!this.document.actor,
      // Fused Foci: the actor's weapons it can be fused into (attuned only).
      fuseChoices: this.document.actor && sys.attuned ? { "": "Not fused", ...Object.fromEntries(this.document.actor.items.filter(i => i.type === "weapon" && !["unarmed", "improvised"].includes(i.system.weaponType)).map(i => [i.id, i.name])) } : null,
      ...(p.valid ? affixContext(sys, p, "offensive") : {})
    });
  }
}

/** An Icon's Tenet with its bolded numbers worked out for the Icon's Tenet multiplier (its Wonder's stat ÷ 10, capped by Grade): { name, text, mult } or null. */
export function iconTenet(sys) {
  const tenet = sys?.tenet ? mentalRules.wonderById(sys.tenet.split(":")[0])?.tenet : null;
  if (!tenet) return null;
  const mult = sys.profile?.tenet?.mult ?? 1;
  return { name: tenet.name, mult, text: mentalRules.scaleMentalText(tenet.text, mult, tenet.name) };
}

/** Mental Icon: Form (its Ward), Grade, attunement and the chosen Tenet. */
export class FlowStateIconSheet extends FlowStateItemSheet {
  static DEFAULT_OPTIONS = { position: { width: 540, height: 600 } };
  static PARTS = { sheet: { template: "systems/flowstate/templates/icon-sheet.hbs", scrollable: [""] } };

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const sys = this.document.system;
    const p = sys.profile;
    const actor = this.document.actor;
    const form = mentalRules.FORMS[sys.form];
    const known = actor ? mentalRules.tenetChoices(form?.align ?? "dream", actor.system.trees) : mentalRules.tenetChoices(form?.align ?? "dream");
    return Object.assign(context, {
      p,
      forms: mentalRules.formGroups(),
      tenets: Object.fromEntries([["", "— No Tenet —"], ...known.map(w => [w.tenet.id, `${w.tenet.name} (${w.name})`])]),
      tenetInfo: iconTenet(sys),
      alignLabel: form ? mentalRules.KINDS[form.align].label : "",
      baneChoice: sys.form === "bane",
      categories: { physical: "Physical", elemental: "Elemental", magical: "Magical" },
      owned: !!actor
    });
  }
}

/** An Affix: which gem it is, which form it is attuned to (Offensive for spells and Foci, Defensive for the Shroud) and whether it is attuned. */
export class FlowStateAffixSheet extends FlowStateItemSheet {
  static DEFAULT_OPTIONS = { position: { width: 500, height: 460 } };
  static PARTS = { sheet: { template: "systems/flowstate/templates/affix-sheet.hbs", scrollable: [""] } };

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const sys = this.document.system;
    const actor = this.document.actor;
    return Object.assign(context, {
      p: sys.profile,
      choices: Object.entries(AFFIX_RARITIES).map(([r, label]) => ({
        label, options: Object.fromEntries(Object.entries(AFFIXES).filter(([, a]) => a.rarity === r).map(([k, a]) => [k, a.label]))
      })),
      sides: AFFIX_SIDES,
      elements: ELEMENTS, isTourmaline: sys.affix === "tourmaline",
      isColored: sys.affix === "coloredDiamond", defensive: sys.side === "defensive",
      declareChoices: sys.side === "defensive" ? sourceTypeChoices(WEAPON_TYPES, DAMAGE_TYPES) : coreChoices(actor?.system?.trees),
      otherLabel: sys.side === "defensive" ? "Offensive" : "Defensive",
      otherText: sys.side === "defensive" ? sys.profile.foci : sys.profile.shroud,
      owned: !!actor
    });
  }
}

/** Magic Shroud: Type → Grade, attunement; shows the Affixes working through it and their settings. */
export class FlowStateShroudSheet extends FlowStateItemSheet {
  static DEFAULT_OPTIONS = { position: { width: 540, height: 640 } };
  static PARTS = { sheet: { template: "systems/flowstate/templates/shroud-sheet.hbs", scrollable: [""] } };

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const sys = this.document.system;
    const p = sys.profile;
    const t = sys.shroudType;
    const limitNote = !p.valid ? "" : t === "cinder" ? `×3 (${p.baseLimit * 3}) against damage types you've already taken this turn`
      : t === "cistern" ? `${p.baseLimit} base: ×3 at full Energy, ×2 above half`
      : t === "ember" ? `${p.baseLimit} base: ×3 at or below half HP, ×2 below full`
      : t === "carapace" ? `${p.baseLimit} base, +${p.baseLimit} each time it takes damage this turn`
      : p.negator ? "damage up to the Limit is fully negated for 1 Durability; more than that isn't blocked" : "";
    return Object.assign(context, {
      p,
      types: Object.fromEntries(Object.entries(SHROUD_TYPES).map(([k, v]) => [k, v.label])),
      limitNote,
      recoveryLabel: !p.valid ? "" : p.fixedDur ? "Fully restores at the start of your turn" : p.placed ? "Restores to full when placed; otherwise recovers its Limit each turn"
        : `+${p.recovery} Durability at the start of your turn`,
      owned: !!this.document.actor,
      hasEmerald: p.affixes?.includes("emerald"),
      ...(p.valid ? affixContext(sys, p, "defensive") : {})
    });
  }
}

/** When a weight change makes the material invalid, switch to the first valid material for that weight. */
Hooks.on("preUpdateItem", (item, changes) => {
  if (!["weapon", "armor"].includes(item.type)) return;
  const weight = foundry.utils.getProperty(changes, "system.weight");
  if (!weight) return;
  const table = item.type === "weapon" ? WEAPON_MATERIALS : ARMOR_MATERIALS;
  const material = foundry.utils.getProperty(changes, "system.material") ?? item.system.material;
  if (table[material]?.weights[weight]) return;
  const first = Object.keys(materialsFor(table, weight))[0];
  if (first) foundry.utils.setProperty(changes, "system.material", first);
});

/** Sheet for a pile of dropped items: take items onto your selected token. */
export class FlowStatePileSheet extends HandlebarsApplicationMixin(ActorSheetV2) {
  static DEFAULT_OPTIONS = {
    classes: ["flowstate", "sheet", "actor", "pile"],
    position: { width: 420, height: 360 },
    window: { resizable: true },
    actions: {
      editImage: pickImage,
      take: FlowStatePileSheet.onTake,
      editItem: FlowStatePileSheet.onEditItem
    }
  };

  static PARTS = {
    sheet: { template: "systems/flowstate/templates/pile-sheet.hbs", scrollable: [""] }
  };

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const items = this.document.items.map(i => ({
      id: i.id, name: i.name, img: i.img,
      summary: i.system.profile?.valid ? i.system.profile.label : i.type === "gear" ? `×${i.system.quantity}` : ""
    }));
    return Object.assign(context, { actor: this.document, items });
  }

  static onTake(event, target) {
    const item = this.document.items.get(target.closest("[data-item-id]")?.dataset.itemId);
    if (item) return actions.pickUp(this.document, item);
  }
  static onEditItem(event, target) {
    this.document.items.get(target.closest("[data-item-id]")?.dataset.itemId)?.sheet.render(true);
  }
}
