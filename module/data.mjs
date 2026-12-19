import { STATS, SENSE_LEVELS, deriveCharacter, tempoModifier, movementCost, speedFt, OBJECT_DENSITY, objectStats, statPointsLeft, equipSize, equipStacks, applyStacks, loadFor, encumbrance, gravityForce } from "./rules.mjs";
import { spentPoints, hasAncestryTree } from "./skills.mjs";
import { WEAPON_TYPES, WEIGHTS, ARMOR_WEIGHTS, weaponProfile, armorProfile } from "./martial.mjs";
import { FOCI_TYPES, SHROUD_TYPES, AFFIXES, AFFIX_SIDES, fociProfile, shroudProfile, affixProfile, affixMultOf, affixSpeedPct, attunedAffixKeys, attunedAffixItems, emeraldLimit } from "./magic.mjs";
import { penalizedDie } from "./spellfx.mjs";
import { FORMS, iconProfile, alignmentSpeedPct, alignmentApLoss } from "./mental-rules.mjs";
import { linkFor, identityFor, isGenerated } from "./catalog.mjs";
import { tokenBase } from "./consumables-rules.mjs";
import { fusedFociOf } from "./kinds.mjs";
import { lushAt } from "./environment-rules.mjs";
import { tiers as bestiaryTiers } from "./bestiary-rules.mjs";

const f = foundry.data.fields;
const int = (initial = 0, opts = {}) => new f.NumberField({ required: true, nullable: false, integer: true, initial, ...opts });
/** Ignite and Stain stacks on an object (armor, or a held or worn item that was aimed at). */
const objectConditions = () => new f.SchemaField({ ignite: int(0, { min: 0 }), stain: int(0, { min: 0 }), solid: int(0, { min: 0 }), searing: int(0, { min: 0 }), frozen: int(0, { min: 0 }), electric: int(0, { min: 0 }),
  melted: int(0, { min: 0 }) });          // how many of the Stain stacks came from a Spell with Melt

/* ---- The item catalog link (catalog.mjs has the rules) ---- */

/**
 * Every item's link to its catalog entry: `base` (the entry's key), `overrides` (the GM's changes to this one copy, [{ path, value }]), and copies of
 * the entry's weight (lb), volume (ft³) and price. The identity fields an item stores (type, weight, material, description...) are a copy too: when
 * the item is prepared they are read from its entry with the overrides on top, and the stored copy is only used if the entry is gone.
 */
const catalogSchema = () => ({
  base: new f.StringField({ initial: "" }),
  overrides: new f.ArrayField(new f.ObjectField()),
  pounds: new f.NumberField({ required: false, nullable: true, initial: null, min: 0 }),
  volume: new f.NumberField({ required: false, nullable: true, initial: null, min: 0 }),
  price: new f.NumberField({ required: false, nullable: true, initial: null, min: 0 })
});
/** The fields a whole stored item has (a partial update doesn't), for telling the two apart where Foundry doesn't say. */
const KEY_FIELDS = { weapon: [["weaponType"]], armor: [["weight", "material"]], foci: [["fociType"]], shroud: [["shroudType"]], icon: [["form"]], affix: [["affix"]],
  gear: [["description", "quantity"], ["ammoType", "quantity"]] };
/**
 * An item made before the catalog (or by code that doesn't name an entry) is linked as it loads: to the generated entry its identity matches, with
 * whatever differs kept as overrides. Nothing is lost, and nothing has to be rewritten in the world.
 */
function migrateCatalog(type, source, options) {
  if (!source || typeof source !== "object" || options?.partial) return;
  // A Festival Token is the item of its kind: one made from the unmarked token with a kind set (a module's prize) links to that kind's entry.
  if (type === "gear" && source.use === "token" && source.base) { const k = tokenBase(source.base, source.checkType); if (k) source.base = k; }
  if (source.base) return;
  if (!KEY_FIELDS[type].some(set => set.every(k => k in source))) return;
  const link = linkFor(type, source, { description: source.description });
  if (link) { source.base = link.base; source.overrides = link.overrides; }
}
/** Read the item's identity from its catalog entry (and note where it came from in `catalog`). */
function applyCatalog(sys, type) {
  const id = sys.base ? identityFor(type, sys.base, sys.overrides) : null;
  sys.catalog = id ? { key: sys.base, name: id.name, found: true, named: !isGenerated(sys.base), modified: id.modified }
    : { key: sys.base ?? "", name: "", found: false, named: false, modified: [] };
  sys.rarity = id?.rarity ?? null;
  sys.buyable = id ? id.buyable : true;          // the entry's "can be bought" flag (shop-rules.mjs canBeBought; an item's own flag wins)
  if (!id) return;
  for (const [k, v] of Object.entries(id.system)) sys[k] = Array.isArray(v) ? [...v] : v;
  sys.description = id.description;
  sys.pounds = id.pounds; sys.volume = id.volume; sys.price = id.price;
}

/** Mental Alignment without Overclock's extra point (Smoblin T3: it adds no speed or AP penalty). */
function alignNoOverclock(actor) {
  const a = actor?.getFlag?.("flowstate", "alignment"), oc = Number(actor?.getFlag?.("flowstate", "overclock")?.extra) || 0;
  return a && oc ? { ...a, level: Math.max(0, (Number(a.level) || 0) - oc) } : a;
}
/** The world's gravity (G), for Lift from wings. */
function worldGravity() {
  try { return Number(game.settings.get("flowstate", "gravity")) || 1; } catch { return 1; }
}
const SENSE_ORDER = ["none", "secondary", "primary", "heightened"];

/** Shared data model for characters and NPCs (Flow State has no class split). */
/** The Pain Threshold divisor (hidden world setting, for testing; the rule is 2, half of max HP). */
function painDivisor() {
  try { return Number(game.settings.get("flowstate", "painDivisor")) || 2; } catch { return 2; }
}

export class FlowStateActorData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    const stats = {};
    // 90 starting stat points spread evenly = 10 each.
    for (const key of Object.keys(STATS)) stats[key] = int(10);

    const sense = initial => new f.StringField({ required: true, initial, choices: SENSE_LEVELS });

    return {
      stats: new f.SchemaField(stats),
      skillPoints: int(30, { min: 0 }),
      // Progression: GM grants points; players spend stat points outside combat.
      unspentStats: int(0, { min: 0 }),
      statCarry: int(0, { min: 0 }),           // stat points granted toward the next skill point (3:1)
      trees: new f.ObjectField({ initial: {} }), // skill tree id → current tier
      // Flow State - ABCs (abc-rules.mjs): { ancestry, background, focus, picks, alloc, homeland, circle, element, element2 }, and the trees the
      // Background gives for free (tree id → tier; part of `trees`, but not paid for with Skill Points).
      abc: new f.ObjectField({ initial: {} }),
      freeTrees: new f.ObjectField({ initial: {} }),
      details: new f.ObjectField({ initial: {} }),      // the wizard's Notes: age, pronouns, appearance, personality... (roleplay)
      currency: new f.ObjectField({ initial: {} }), // currency id (c0, c1, ...; see currency-rules.mjs) → amount
      creation: new f.BooleanField({ initial: false }), // legacy unlock flag; creation now happens in the New Character wizard
      size: int(3, { min: 1, max: 7 }),                 // 6 and 7 are rare (the Bestiary): Size 5's numbers, more Strengthened natural attacks
      hp: new f.SchemaField({
        value: int(0),        // may go negative: below 0 is Overkill
        lost: int(0, { min: 0 }) // Max HP lost (chunks of body removed)
      }),
      energy: new f.SchemaField({ value: int(0),                          // can go below 0 only while Overexerting (Stamina T5)
        bonus: int(0, { min: 0 }) }),                                     // an Energy potion's bonus pool: past the maximum, spent first, lasts 1 minute
      ap: new f.SchemaField({ value: int(6, { min: 0 }) }),
      rp: new f.SchemaField({ value: int(6, { min: 0 }) }),
      conditions: new f.SchemaField({
        ignite: int(0, { min: 0 }),
        stain: int(0, { min: 0 }),
        slow: int(0, { min: 0 }),
        haste: int(0, { min: 0 }),
        solid: int(0, { min: 0 }), searing: int(0, { min: 0 }), frozen: int(0, { min: 0 }), electric: int(0, { min: 0 }),  // Stain variants (Magic)
        melted: int(0, { min: 0 })                                         // how many of the Stain stacks (any kind) came from a Spell with Melt
      }),
      lift: int(0, { min: 0 }),
      magical: new f.BooleanField({ initial: false }),      // fully Magical: not Weakened by Arcane
      supernatural: new f.BooleanField({ initial: false }), // Supernatural: Silver/Cold Iron Strengthened
      daysWithoutRest: int(0, { min: 0 }),
      senses: new f.SchemaField({
        sight: sense("primary"),
        hearing: sense("primary"),
        smell: sense("secondary")
      }),
      focusedSpell: new f.StringField({ initial: "" }),    // Magic Theory T2: the Focused Spell's Core id
      biography: new f.HTMLField({ initial: "" })
    };
  }

  prepareDerivedData() {
    // A character's unspent stat points: 3 per Skill Point (plus the carried remainder) less what's in their stats (statPointsLeft). NPCs keep their own count.
    if (this.parent?.type === "character" && !this.creation) this.unspentStats = statPointsLeft(this);
    const d = deriveCharacter({
      stats: this.stats,
      skillPoints: this.skillPoints,
      size: this.size,
      hpLost: this.hp.lost,
      omen: !!this.parent?.flags?.flowstate?.omen,         // an Omen (Esoteric Arts): its skill points only set its dice
      painDivisor: painDivisor()
    });
    // Summons and Animations (Tier 4 Magic) have their own health, Energy, dice, speed and physical-attack stacks, set when they're made.
    const sm = this.parent?.flags?.flowstate?.summon;
    if (sm) {
      d.hpMax = sm.hp - Math.max(0, this.hp.lost);
      d.pain = sm.hp;                                  // (Max HP loss doesn't lower it)
      d.energyMax = sm.energy ?? 0;
      d.energyRecover = 0;
      if (sm.attackDie) d.attackDie = sm.attackDie;
      if (sm.dodgeDie) d.dodgeDie = sm.dodgeDie;
      if (sm.speed) d.move = sm.speed;
      if (sm.physical) d.size = { ...d.size, physical: (d.size?.physical ?? 0) + sm.physical };
      // A Summon is made entirely of its caster's Spirit: fully Magical (Arcane isn't Weakened against it, Strike has Advantage). An Animation isn't.
      if (sm.kind === "summon") this.magical = true;
    }
    Object.assign(this, { derived: d });
    const spent = spentPoints(this.trees, this.freeTrees ?? {});
    this.skills = { total: this.skillPoints, spent, unspent: this.skillPoints - spent, free: spentPoints(this.freeTrees ?? {}) };
    this.hp.max = d.hpMax;
    // What the Max HP was before it last changed, kept on the actor itself (derived data is rebuilt each time): the actor's _onUpdate raises current
    // HP by a Max HP that stats or Skill Points raised (flowstate.mjs). An unlinked token's actor never runs _preUpdate, so it can't be noted there.
    const doc = this.parent;
    if (doc && doc.fsHpMax?.now !== d.hpMax) doc.fsHpMax = { was: doc.fsHpMax?.now, now: d.hpMax };
    this.hp.pain = d.pain;
    this.hp.overkill = Math.max(0, -this.hp.value);
    this.hp.destroyed = this.hp.overkill >= d.hpMax && d.hpMax > 0 && this.hp.value < 0;
    const effects = Array.from(this.parent?.effects ?? []).filter(e => !e.disabled);
    // Spell effects that shrink dice (Slam: dodge dice, Cut + Slam: attack dice). The worst one applies; they don't stack.
    const penalty = key => Math.max(0, ...effects.map(e => Number(e.flags?.flowstate?.spellEffect?.[key]) || 0));
    // Painless (Restoration Arcana T2) lowers the Pain Threshold.
    const painDown = effects.reduce((n, e) => n + (Number(e.flags?.flowstate?.spellEffect?.painDown) || 0), 0);
    // Phantom Pain (Illusion T2): illusion damage from a Mirage only raises the Pain Threshold (gone when no Mirage affects them).
    const phantom = effects.reduce((n, e) => n + (Number(e.flags?.flowstate?.spellEffect?.phantomTotal) || 0), 0);
    // Execute (Mental, Death T5) raises it.
    const painUp = effects.reduce((n, e) => n + (Number(e.flags?.flowstate?.spellEffect?.painUp) || 0), 0);
    if (painDown || phantom || painUp) { d.pain = Math.max(0, d.pain - painDown + phantom + painUp); this.hp.pain = d.pain; }
    // Mental: Flourish (Life) makes dodge dice a size bigger (it doesn't stack).
    const bonus = key => Math.max(0, ...effects.map(e => Number(e.flags?.flowstate?.spellEffect?.[key]) || 0));
    this.lift = (this.lift ?? 0) + bonus("liftUp");                // Ascend (Mental, Beyond T5)
    d.dodgeDie = penalizedDie(d.dodgeDie, penalty("dodgeDie")) + bonus("dodgeDieUp");
    d.attackDie = penalizedDie(d.attackDie, penalty("attackDie")) + bonus("attackDieUp");
    // Active Rituals lower max Energy until they end (the Ritual effect carries the amount).
    this.ritualLoss = effects.reduce((n, e) => n + (Number(e.flags?.flowstate?.ritual?.energyLost) || 0), 0);
    this.energy.max = Math.max(0, d.energyMax - this.ritualLoss);
    this.energy.total = (this.energy.value ?? 0) + (this.energy.bonus ?? 0);
    // Deepening (Mental T3): Alignment past 2 costs 1 AP a turn per point.
    this.ap.max = Math.max(0, (sm?.ap ?? 6) - alignmentApLoss(alignNoOverclock(this.parent)));
    this.rp.max = sm?.rp ?? 6;

    // Martial equipment scales off this actor's effective stats.
    const eff = d.effective;
    this.armor = null;
    this.shroud = null;
    this.foci = null;
    this.icon = null;
    for (const item of this.parent?.items ?? []) {
      if (item.type === "weapon") item.system.computeProfile({ str: eff.str.value, dex: eff.dex.value });
      else if (item.type === "foci") {
        item.system.computeProfile({ reach: eff.reach.value, grasp: eff.grasp.value });
        if (item.system.attuned && item.system.profile.valid && !this.foci) this.foci = item;
      } else if (item.type === "icon") {
        item.system.computeProfile({ will: eff.will.value, pon: eff.pon.value, snap: eff.snap.value });
        if (item.system.attuned && item.system.profile.valid && !this.icon) this.icon = item;
      } else if (item.type === "shroud") {
        item.system.computeProfile(eff.build.value, this);
        if (item.system.attuned && item.system.profile.valid && !this.shroud) this.shroud = item;
      }
      else if (item.type === "armor") {
        item.system.computeProfile(eff.con.value);
        if (item.system.equipped && item.system.profile.valid && !this.armor) this.armor = item;
      }
    }
    const penalties = this.armor?.system.profile ?? { stealthDis: 0, moveAP: 1, speedPct: 0 };
    // Careful Steps (Medium Armor T3): no stealth penalty from worn Medium armor while it's active.
    const careful = this.parent?.statuses?.has?.("carefulSteps") && !this.parent?.getFlag?.("flowstate", "carefulLapsed")
      && this.armor?.system.weight === "medium";
    this.penalties = {
      stealthDis: careful ? 0 : penalties.stealthDis,
    };

    const statuses = this.parent?.statuses ?? new Set();
    // Unfettered (Unarmored T5): immune to all Stage 1 movement slows (the Slow stacks, Like Shooting Fish, Sliced) while wearing no armor.
    const noArmor = !(this.parent?.items ?? []).some?.(i => i.type === "armor" && i.system.equipped);
    // Lake Surge (Lakeborn T3): until the start of its next turn, the same (flag `lakeSurge`).
    const unfettered = (noArmor && (Number(this.trees?.["martial-unarmored"]) || 0) >= 5) || !!this.parent?.getFlag?.("flowstate", "lakeSurge");
    // Zircon (Shroud): while the melded Shroud is undamaged, ignore Rough Terrain and Slow stacks.
    const zircon = !!this.shroud?.system.profile.affixes?.includes("zircon") && this.shroud.system.wear <= 0;
    // A Ritual's Slow / Haste stacks (Burden, Lighten) are held apart from the creature's own (`tempo` spell effects): they count here like any others.
    const held = key => effects.reduce((n, e) => n + (e.flags?.flowstate?.spellEffect?.kind === "tempo" ? Number(e.flags.flowstate.spellEffect[key]) || 0 : 0), 0);
    d.ritualTempo = { slow: held("slow"), haste: held("haste") };
    const tempo = tempoModifier(zircon || unfettered ? 0 : this.conditions.slow + d.ritualTempo.slow, this.conditions.haste + d.ritualTempo.haste, d.pain);
    // Speed is the Size's maximum, less percentages that add together: armor, attuned Affixes past the free ones, and Mental Alignment.
    // Trudge (Heavy T2 / Titanic T4) ignores the armor's share for the next move. A summon's speed is whatever it was made with.
    const trudge = !!this.parent?.getFlag?.("flowstate", "trudge");
    const speedLoss = {
      armor: trudge ? 0 : penalties.speedPct ?? 0,
      affix: affixSpeedPct(attunedAffixCount(this.parent, this.foci, this.shroud), this.foci?.system.profile, this.shroud?.system.profile),
      // Lucid Depth / Nightmare Depth (Bestiary, Dreamborn / Nightmareborn T2): its Alignment costs it no speed.
      alignment: (bestiaryTiers(this.parent).dream >= 2 || bestiaryTiers(this.parent).nightmare >= 2) ? 0
        : Math.floor(alignmentSpeedPct(alignNoOverclock(this.parent)) * ((Number(this.trees?.["ancestry-smoblin-tree"]) || 0) >= 2 ? 0.5 : 1))
    };
    speedLoss.total = sm ? 0 : speedLoss.armor + speedLoss.affix + speedLoss.alignment;
    // Quick Feet (Smallfolk T2): a Size 2 creature's maximum speed is 40 ft per AP instead of 25.
    const anc = id => Number(this.trees?.[id]) || 0;
    if (anc("ancestry-smallfolk") >= 2 && Math.round(this.size) === 2 && !sm) d.move = Math.max(d.move, 40);
    // Bounding (Leporid T0): the Size's maximum movement speed (and so the speed) is doubled.
    const has = id => hasAncestryTree(this, id);
    if (has("ancestry-leporid") && !sm) d.move *= 2;
    // Wings (Strigid T0): Lift equal to the Gravity Force, to fly at full speed; on the ground the speed is halved. Wing-Hands (Noctua T0): no flying
    // while holding something in two hands or wielding a Heavy weapon (Strong Wings, Noctua T4, drops that).
    const wings = has("ancestry-strigid") && !sm;
    this.wingsGrounded = wings && has("ancestry-noctua-tree") && anc("ancestry-noctua-tree") < 4 && (this.parent?.items ?? []).some(i => i.type === "weapon" && i.system.equipped
      && i.system.weaponType !== "unarmed" && (i.system.twoHanded || i.system.weight === "heavy"));
    if (wings && !this.wingsGrounded) this.lift = Math.max(this.lift ?? 0, gravityForce({ gravity: worldGravity(), maxHp: this.hp.max, rounds: 1, size: Math.round(this.size) }));
    let walk = speedFt(d.move, speedLoss.total);
    // Flying is the Flying status (the sheet's Take off / Land, or the token's status menu); a Noctua whose hands are too full isn't flying whatever it says.
    const flying = !!this.parent?.statuses?.has?.("flying") && !this.wingsGrounded;
    if (wings && !flying) walk = Math.max(5, Math.floor(walk / 10) * 5);
    // The Size's maximum, split for a winged creature: full in the air, halved on the ground (5 ft steps, rounded down).
    d.wings = wings ? { fly: d.move, ground: Math.max(5, Math.floor(d.move / 10) * 5), flying, grounded: !!this.wingsGrounded } : null;
    // Carrying (Athletics Tier 0): Load by each item's Size against yours. Natural items, Unarmed and Improvised, Icons and Affixes carry nothing.
    const tier = id => Number(this.trees?.[id]) || 0;
    let load = 0;
    const drag = [];
    for (const i of this.parent?.items ?? []) {
      const s = i.system;
      if (!["weapon", "armor", "foci", "shroud", "gear"].includes(i.type) || s?.natural || (i.type === "weapon" && ["unarmed", "improvised"].includes(s.weaponType))) continue;
      const isz = s.sizeValue ?? equipSize(s.size, this.size, i.type === "gear" ? 2 : 1);
      // Big Gear (Smallfolk T3): a Size 2 creature carries Size 2 equipment (made for Size 3 creatures) as 1 Load.
      const l = anc("ancestry-smallfolk") >= 3 && Math.round(this.size) === 2 && isz === 2 ? 1 : loadFor(isz, this.size);
      // Heavy Lifter (Hauling T5): one Size larger than you can be lifted, at 12 Load.
      const each = l === null && tier("generic-hauling") >= 5 && (s.sizeValue ?? 0) === Math.round(this.size) + 1 ? 12 : l;
      if (each === null) drag.push(i.name);
      else load += each * (i.type === "gear" ? Math.max(0, Number(s.quantity) || 0) : 1);
    }
    const enc = encumbrance(load, { strongBack: tier("generic-athletics") >= 4, packMule: tier("generic-hauling") >= 4 });
    // Big Gear: wielding a Size 2 weapon gives a Size 2 creature a 5 ft melee range.
    if (anc("ancestry-smallfolk") >= 3 && Math.round(this.size) === 2 && (this.parent?.items ?? []).some(i => i.type === "weapon" && i.system.equipped && i.system.sizeValue === 2)) {
      this.derived.size = { ...this.derived.size, melee: Math.max(this.derived.size?.melee ?? 0, 5) };
    }
    // Keen Instincts (Bestial T1): Smell is a Primary sense.
    if (anc("ancestry-bestial") >= 1 && this.senses?.smell === "secondary") this.senses.smell = "primary";
    // The cores' senses: Strigid (Sight Primary, Hearing Heightened, no Smell), Leporid (Hearing Heightened, Smell Primary); Deep-Dweller (Sworan T0).
    const senseUp = (k, lvl) => { if (this.senses && SENSE_ORDER.indexOf(this.senses[k]) < SENSE_ORDER.indexOf(lvl)) this.senses[k] = lvl; };
    if (has("ancestry-strigid")) { senseUp("hearing", "heightened"); if (this.senses && anc("ancestry-bestial") < 1) this.senses.smell = "none"; }
    if (has("ancestry-leporid")) { senseUp("hearing", "heightened"); senseUp("smell", "primary"); }
    if (has("ancestry-sworan-tree")) senseUp("hearing", "heightened");
    this.load = { value: load, drag, ...enc };
    // Terrain regions (rough +1, difficult +2; Zircon ignores rough terrain). Sure Footing (Mobility T1): actual rough terrain costs nothing extra;
    // Scramble (Mobility T3, this turn): no terrain costs anything extra.
    const scramble = !!this.parent?.getFlag?.("flowstate", "scramble");
    const sureFooting = tier("generic-mobility") >= 1;
    const ground = lvl => (scramble ? 0 : (zircon || sureFooting) && lvl === 1 ? 0 : lvl);
    const costArgs = {
      prone: statuses.has("prone"),
      // Like Shooting Fish (Longshot T2): moves as if in rough terrain.
      crouch: statuses.has("crouch") || (statuses.has("fishy") && !unfettered && !zircon),
      // Ghost Step (Infiltration T4): Stealthing doesn't cost the extra AP.
      stealth: statuses.has("stealth") && tier("generic-infiltration") < 4,
      tempo,
      // Trudge (Heavy T2 / Titanic T4): the next move ignores the armor's movement penalty.
      base: (trudge ? 1 : penalties.moveAP)
        // Slice (Balanced T3): +1 AP per move (a Martial source, so Unfettered ignores it).
        + (statuses.has("sliced") && !unfettered ? 1 : 0)
        // Freeze (Mental, Destruction T4): +1 AP per move
        + bonus("moveUp")
        // Encumbered +1 AP a move (Overburdened +2).
        + enc.moveAP
    };
    // Where the creature stands now (the GM keeps its `terrainLevel` flag in step with the regions).
    const here = movementCost({ ...costArgs, terrain: ground(Number(this.parent?.getFlag?.("flowstate", "terrainLevel")) || 0) });
    // Quicken (Unarmored T4): double speed. Carrying more than you can move with: none.
    const ownSpeed = enc.state === "immobile" ? 0 : statuses.has("quickened") ? walk * 2 : walk;
    this.movement = {
      // Haste that would take a move under 1 AP makes the creature faster instead (Rules doc: "they move twice as fast"): `speed` is the real feet
      // per AP, which can pass the Size's maximum (the user's ruling). `baseSpeed` is the speed without it, `hasteTimes` how many times faster.
      speed: ownSpeed * here.multiplier,
      baseSpeed: ownSpeed,
      hasteTimes: here.multiplier,
      speedLoss,
      tempo,
      ap: here.ap,
      // What a step costs in terrain of this level (movement.mjs prices a move by the terrain along its path).
      costAt: lvl => movementCost({ ...costArgs, terrain: ground(Number(lvl) || 0) }).ap
    };
    // Ch7 Rest: after 1 day without rest, disadvantage on all rolls.
    this.exhausted = this.daysWithoutRest >= 1;
  }
}

/**
 * An item's own Size (Equipment doc): set on the item, or one below its user's (gear: two below). Each Size above 2 is a Strengthened stack on its values,
 * each below a Weakened one. A natural item has no Size of its own: the usual one for its creature is built in (so it follows the creature's Size, and
 * it carries no Load). Unarmed and Improvised strikes aren't equipment: the creature's own Size applies to them (`unsized`).
 */
function itemSize(sys, below = 1) {
  const size = equipSize(sys.natural ? null : sys.size, sys.parent?.actor?.system?.size ?? 3, below);
  return { size, stacks: equipStacks(size) };
}
/** A profile with its Size's stacks on its Durability and Limit (and `sizeStacks` for what else they scale). */
function sized(profile, stacks, { unsized = false } = {}) {
  if (!profile?.valid) return profile;
  if (unsized || !stacks) return { ...profile, sizeStacks: unsized ? null : 0 };
  return { ...profile, durability: applyStacks(profile.durability ?? 0, stacks), limit: applyStacks(profile.limit ?? 0, stacks), sizeStacks: stacks };
}

export class FlowStateGearData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      quantity: int(1, { min: 0 }),
      // Ammunition: the ranged weapon type it feeds ("" = not ammunition).
      ammoType: new f.StringField({ initial: "" }),
      // A Non-Archetypal object (Rules, Ch10): Body above 0 makes it one, with Durability and Limit from its Body and density.
      body: new f.NumberField({ required: true, nullable: false, integer: true, initial: 0, min: 0 }),
      density: new f.StringField({ initial: "soft", choices: () => Object.fromEntries(Object.entries(OBJECT_DENSITY).map(([k, v]) => [k, v.label])) }),
      wear: new f.NumberField({ required: true, nullable: false, integer: true, initial: 0 }),
      size: new f.NumberField({ required: false, nullable: true, integer: true, initial: null, min: 0, max: 5 }),   // its own Size (Equipment doc); empty = the usual for its user
      // Consumables (consumables-rules.mjs): "potion" (which one: `potion`, a key of the potions table) or "token" (a Festival Token).
      use: new f.StringField({ initial: "" }),
      potion: new f.StringField({ initial: "" }),
      charges: new f.NumberField({ required: false, nullable: true, integer: true, initial: null, min: 0 }),   // a Festival Token's uses left (empty: all 3)
      checkType: new f.StringField({ initial: "" }),                                                          // ...and its kind (consumables-rules.mjs TOKEN_KINDS)
      description: new f.HTMLField({ initial: "" }),
      ...catalogSchema()
    };
  }

  static migrateData(source, options) {
    migrateCatalog("gear", source, options);
    return super.migrateData(source, options);
  }

  prepareBaseData() { applyCatalog(this, "gear"); }

  prepareDerivedData() {
    this.sizeValue = itemSize(this, 2).size;
    const o = objectStats(this.body, this.density);
    this.isObject = o.body > 0;
    this.objectLimit = o.limit;
    this.durability = { max: o.durability, value: o.durability - (this.wear ?? 0) };
    this.broken = this.isObject && this.durability.value <= 0;
  }
}

/** Stats an unowned item previews at: the most its Grade allows. */
const gradePreview = grade => Math.max(1, grade || 1) * 10;

/** Martial weapon: Type × Weight × Material × Grade. Wear = Durability lost. */
export class FlowStateWeaponData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      weaponType: new f.StringField({ required: true, initial: "bladed", choices: () => Object.fromEntries(Object.entries(WEAPON_TYPES).map(([k, v]) => [k, v.label])) }),
      weight: new f.StringField({ required: true, initial: "light", choices: () => Object.fromEntries(Object.entries(WEIGHTS).map(([k, v]) => [k, v.label])) }),
      material: new f.StringField({ required: true, initial: "hardwood" }),
      grade: int(1, { min: 1 }),
      twoHanded: new f.BooleanField({ initial: false }),
      equipped: new f.BooleanField({ initial: false }),
      secondHand: new f.BooleanField({ initial: false }), // Unarmed only: the other fist is up too
      natural: new f.BooleanField({ initial: false }),    // a natural weapon (Summoning Arm, ...): can't be dropped or thrown
      returning: new f.BooleanField({ initial: false }),  // a natural weapon that returns when thrown (Geomancy Combos)
      // Ranged: shots per reload (X, uses X ammunition) and shots currently loaded.
      magazine: int(1, { min: 1 }),
      rounds: int(1, { min: 0 }),
      // Multi-type weapons (Weapon Master, Martial Theory T5): extra weapon types besides the main one.
      extraTypes: new f.ArrayField(new f.StringField()),
      wear: int(0, { min: 0 }),
      size: new f.NumberField({ required: false, nullable: true, integer: true, initial: null, min: 0, max: 5 }),   // its own Size (Equipment doc); empty = the usual for its user
      conditions: objectConditions(),                    // Ignite / Stain stacks, when it was aimed at
      description: new f.HTMLField({ initial: "" }),
      ...catalogSchema()
    };
  }

  static migrateData(source, options) {
    migrateCatalog("weapon", source, options);
    return super.migrateData(source, options);
  }

  prepareBaseData() { applyCatalog(this, "weapon"); }

  prepareDerivedData() {
    const eff = this.parent?.actor?.system?.derived?.effective;
    const p = gradePreview(this.grade);
    this.computeProfile(eff ? { str: eff.str.value, dex: eff.dex.value } : { str: p, dex: p });
  }

  computeProfile(stats) {
    const { weaponType: type, weight, material, grade, twoHanded, natural } = this;
    const sz = itemSize(this);
    this.sizeValue = sz.size;
    // A Living Metal Arm (Sworan T0) may be a Light Weapon of a Heavy-only material, at half its Durability and Limit.
    this.profile = weaponProfile({ type, weight, material, grade, twoHanded, natural, livingArm: !!this.parent?.flags?.flowstate?.livingArm }, stats);
    // Unarmed and Improvised strikes aren't equipment: the creature's Size applies to them (as to natural weapons).
    this.profile = sized(this.profile, sz.stacks, { unsized: type === "unarmed" || type === "improvised" });
    // A natural weapon's attacks take the creature's Size stacks (Rules doc), which also carry a Summon's or Animation's own physical modifier.
    if (natural && this.profile?.valid) this.profile.sizeStacks = null;
    if (this.parent?.flags?.flowstate?.made?.harden?.armor && this.profile) this.profile.selfWeakened = Math.max(this.profile.selfWeakened ?? 0, 1);
    this._stats = stats;
    // All of this weapon's types: the main one first, then any extra (Unarmed/Improvised can't be multi-type).
    const extra = type === "unarmed" || type === "improvised" ? []
      : [...new Set((this.extraTypes ?? []).filter(k => k !== type && WEAPON_TYPES[k] && k !== "unarmed" && k !== "improvised"))];
    this.types = [type, ...extra];
    // Ranged ammunition: the weapon's ranged type (main first) and its loaded shots.
    this.ammoType = this.types.find(k => WEAPON_TYPES[k]?.ranged) ?? null;
    this.loaded = (this.rounds ?? 0) > 0;
    // Fused Foci: the attuned Foci's Durability and Limit are added to the weapon's (each keeps its own Grade), and Affixes that change how the Foci
    // takes damage (Zircon) protect the weapon too.
    const fused = fusedFociOf(this.parent);
    if (fused && this.profile?.valid) {
      if (!fused.system.profile) fused.system.prepareDerivedData?.();
      const fp = fused.system.profile;
      if (fp?.valid) this.profile = { ...this.profile, durability: (this.profile.durability ?? 0) + (fp.durability ?? 0), limit: (this.profile.limit ?? 0) + (fp.limit ?? 0),
        selfWeakened: Math.max(this.profile.selfWeakened ?? 0, fp.selfWeakened ?? 0), fusedFoci: fused.id, fusedName: fused.name };
    }
    this.durability = { max: this.profile.durability ?? 0, value: (this.profile.durability ?? 0) - this.wear };
    this.broken = this.profile.valid && !this.profile.unarmed && !this.profile.improvised && this.profile.durability - this.wear <= 0;
    this.held = this.equipped || (this.weaponType === "unarmed" && this.secondHand);
  }

  /** The profile when attacking as one of this weapon's types (same weight, material, Grade, hands). */
  profileFor(type) {
    if (!type || type === this.weaponType || !this.types?.includes(type)) return this.profile;
    const { weight, material, grade, twoHanded, natural } = this;
    const alt = sized(weaponProfile({ type, weight, material, grade, twoHanded, natural, livingArm: !!this.parent?.flags?.flowstate?.livingArm }, this._stats ?? {}), itemSize(this).stacks);
    if (!alt?.valid) return alt;
    // What belongs to the item whatever type it is used as (as in computeProfile): a natural weapon's Size, Harden, a Fused Foci.
    if (natural) alt.sizeStacks = null;
    if (this.parent?.flags?.flowstate?.made?.harden?.armor) alt.selfWeakened = Math.max(alt.selfWeakened ?? 0, 1);
    const fused = fusedFociOf(this.parent), fp = fused?.system?.profile;
    if (fp?.valid) {
      alt.durability = (alt.durability ?? 0) + (fp.durability ?? 0);
      alt.limit = (alt.limit ?? 0) + (fp.limit ?? 0);
      alt.selfWeakened = Math.max(alt.selfWeakened ?? 0, fp.selfWeakened ?? 0);
      alt.fusedFoci = fused.id; alt.fusedName = fused.name;
    }
    return alt;
  }
}

/** Martial armor: Weight × Material × Grade; stats scale with Con up to Grade × 10. */
export class FlowStateArmorData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      weight: new f.StringField({ required: true, initial: "light", choices: () => Object.fromEntries(Object.entries(ARMOR_WEIGHTS).map(([k, v]) => [k, v.label])) }),
      material: new f.StringField({ required: true, initial: "cloth" }),
      grade: int(1, { min: 1 }),
      equipped: new f.BooleanField({ initial: false }),
      natural: new f.BooleanField({ initial: false }),    // natural armor (Summoning Skin): can't be dropped
      wear: int(0, { min: 0 }),
      size: new f.NumberField({ required: false, nullable: true, integer: true, initial: null, min: 0, max: 5 }),   // its own Size (Equipment doc); empty = the usual for its user
      // Ignite and Stain stacks "on whatever is damaged" can land on the armor itself.
      conditions: objectConditions(),
      description: new f.HTMLField({ initial: "" }),
      ...catalogSchema()
    };
  }

  static migrateData(source, options) {
    migrateCatalog("armor", source, options);
    return super.migrateData(source, options);
  }

  prepareBaseData() { applyCatalog(this, "armor"); }

  prepareDerivedData() {
    const eff = this.parent?.actor?.system?.derived?.effective;
    this.computeProfile(eff ? eff.con.value : gradePreview(this.grade));
  }

  computeProfile(con) {
    const { weight, material, grade, natural } = this;
    const sz = itemSize(this);
    this.sizeValue = sz.size;
    this.profile = sized(armorProfile({ weight, material, grade, natural }, con), sz.stacks);
    if (this.parent?.flags?.flowstate?.made?.harden?.armor && this.profile) this.profile.selfWeakened = Math.max(this.profile.selfWeakened ?? 0, 1);   // Harden: damage to it is Weakened
    const max = this.profile.durability ?? 0;
    this.durability = { max, value: max - this.wear };
    this.broken = this.profile.valid && max - this.wear <= 0;
  }
}

/** Tourmaline's element and Colored Diamond's declaration are set on the Affix itself; the Foci or Shroud it works through reads them from there. */
function applyAffixSettings(sys, side) {
  const items = attunedAffixItems(sys.parent?.actor, side);
  const tourmaline = items.find(i => i.system.affix === "tourmaline");
  if (tourmaline) sys.element = tourmaline.system.element;
  const colored = items.find(i => i.system.affix === "coloredDiamond");
  if (colored) sys.declared = colored.system.declared;
}

/** How many Affixes are attuned on each side (each costs speed past the Free Affixes): Affix items, plus any still in an attuned Foci/Shroud's old list. */
function attunedAffixCount(actor, foci, shroud) {
  const n = side => attunedAffixItems(actor, side).length;
  return { offensive: n("offensive") + (foci?.system.affixes?.length ?? 0), defensive: n("defensive") + (shroud?.system.affixes?.length ?? 0) };
}

/** An Affix: a gem attuned on its own to its Offensive form (it works through your Foci and raw casting) or its Defensive form (your Shroud). */
export class FlowStateAffixData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      affix: new f.StringField({ required: true, initial: "quartz", choices: () => Object.fromEntries(Object.entries(AFFIXES).map(([k, v]) => [k, v.label])) }),
      side: new f.StringField({ required: true, initial: "offensive", choices: () => AFFIX_SIDES }),
      attuned: new f.BooleanField({ initial: false }),
      natural: new f.BooleanField({ initial: false }),    // part of a creature: can't be dropped or sold
      element: new f.StringField({ initial: "heat" }),    // Tourmaline: the specified element
      declared: new f.StringField({ initial: "" }),       // Colored Diamond: the spell (Offensive) or source type (Defensive) declared
      description: new f.HTMLField({ initial: "" }),
      ...catalogSchema()
    };
  }

  static migrateData(source, options) {
    migrateCatalog("affix", source, options);
    return super.migrateData(source, options);
  }

  prepareBaseData() { applyCatalog(this, "affix"); }

  prepareDerivedData() {
    this.profile = affixProfile(this);
    this.broken = false;
  }
}

/** Magic Foci: attuned (one at a time) and held to cast. */
export class FlowStateFociData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      fociType: new f.StringField({ required: true, initial: "rod", choices: () => Object.fromEntries(Object.entries(FOCI_TYPES).map(([k, v]) => [k, v.label])) }),
      grade: int(1, { min: 1 }),
      natural: new f.BooleanField({ initial: false }),    // no Grade: scales with Reach/Grasp uncapped; can't be dropped or sold
      attuned: new f.BooleanField({ initial: false }),
      equipped: new f.BooleanField({ initial: false }),   // held
      twoHanded: new f.BooleanField({ initial: false }),
      wear: int(0, { min: 0 }),
      size: new f.NumberField({ required: false, nullable: true, integer: true, initial: null, min: 0, max: 5 }),   // its own Size (Equipment doc); empty = the usual for its user
      conditions: objectConditions(),                    // Ignite / Stain stacks, when it was aimed at
      affixes: new f.ArrayField(new f.StringField()),
      doubled: new f.StringField({ initial: "" }),        // Shard / Orb / Band: the Offensive Affix whose effects are doubled
      element: new f.StringField({ initial: "heat" }),    // Tourmaline
      chosenSpell: new f.StringField({ initial: "" }),    // Ring
      lush: new f.BooleanField({ initial: false }),       // Emerald: in a Lush biome
      declared: new f.StringField({ initial: "" }),     // Colored Diamond: the Core Spell declared this turn
      opalRange: new f.StringField({ initial: "targeted" }), // Black Opal (+): which range gets +50%
      fusedInto: new f.StringField({ initial: "" }),     // Fused Foci (Equipment doc): the id of the weapon it's fused into, by a 1 hour Ritual
      description: new f.HTMLField({ initial: "" }),
      ...catalogSchema()
    };
  }

  static migrateData(source, options) {
    migrateCatalog("foci", source, options);
    return super.migrateData(source, options);
  }

  prepareBaseData() { applyCatalog(this, "foci"); }

  prepareDerivedData() {
    const eff = this.parent?.actor?.system?.derived?.effective;
    this.computeProfile(eff ? { reach: eff.reach.value, grasp: eff.grasp.value } : { reach: gradePreview(this.grade), grasp: gradePreview(this.grade) });
  }

  computeProfile(stats) {
    this.attached = attunedAffixKeys(this.parent?.actor, "offensive");
    applyAffixSettings(this, "offensive");
    const sz = itemSize(this);
    this.sizeValue = sz.size;
    this.profile = sized(fociProfile(this, stats), sz.stacks);
    const max = this.profile.durability ?? 0;
    this.durability = { max, value: max - this.wear };
    this.broken = this.profile.valid && max - this.wear <= 0;
    // Fused into a weapon: it counts as held while that weapon is held (one hand holds both).
    const into = this.attuned && this.fusedInto ? this.parent?.actor?.items?.get?.(this.fusedInto) : null;   // (equipped, not held: the weapon may not be prepared yet)
    this.fused = into?.type === "weapon";
    this.held = this.equipped || (this.fused && !!into.system.equipped);
  }
}


/**
 * Mental Icon: an object of devotion with a Form (its Ward effect) and a Tenet. Attuned (one at a time, 6 AP in combat) it works from anywhere on your
 * body. Ward numbers scale per 10 Willpower, the Tenet per 10 of its Wonder's Scaling Stat, both limited by Grade (10 per Grade).
 */
export class FlowStateIconData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      form: new f.StringField({ required: true, initial: "aegis", choices: () => Object.fromEntries(Object.entries(FORMS).map(([k, v]) => [k, v.name])) }),
      grade: int(1, { min: 1 }),
      natural: new f.BooleanField({ initial: false }),    // no Grade: scales with the stats uncapped (an Omen is its own Icon); can't be dropped or sold
      attuned: new f.BooleanField({ initial: false }),
      tenet: new f.StringField({ initial: "" }),          // the Tenet's id ("mental-life-dream:verdant-soul"), chosen when attuning
      chosen: new f.StringField({ initial: "physical" }), // Bane: the damage category chosen on attuning
      description: new f.HTMLField({ initial: "" }),
      ...catalogSchema()
    };
  }

  static migrateData(source, options) {
    migrateCatalog("icon", source, options);
    return super.migrateData(source, options);
  }

  prepareBaseData() { applyCatalog(this, "icon"); }

  prepareDerivedData() {
    const eff = this.parent?.actor?.system?.derived?.effective;
    this.computeProfile(eff ? { will: eff.will.value, pon: eff.pon.value, snap: eff.snap.value } : { will: this.grade * 10, pon: this.grade * 10, snap: this.grade * 10 });
  }

  computeProfile(stats) {
    this.profile = iconProfile(this, stats);
    this.broken = false;
  }
}

/** Magic Shroud: attuned (one at a time), melded into the Spirit. Soaks before armor and recovers each turn. */
export class FlowStateShroudData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      shroudType: new f.StringField({ required: true, initial: "bastion", choices: () => Object.fromEntries(Object.entries(SHROUD_TYPES).map(([k, v]) => [k, v.label])) }),
      grade: int(1, { min: 1 }),
      natural: new f.BooleanField({ initial: false }),    // no Grade: scales with Build uncapped; can't be dropped or sold
      attuned: new f.BooleanField({ initial: false }),
      wear: int(0),                                       // spent Durability (Bulwark/Lattice: charges used)
      size: new f.NumberField({ required: false, nullable: true, integer: true, initial: null, min: 0, max: 5 }),   // its own Size (Equipment doc); empty = the usual for its user
      conditions: objectConditions(),
      affixes: new f.ArrayField(new f.StringField()),
      doubled: new f.StringField({ initial: "" }),        // Keystone: the Defensive Affix whose effects are doubled
      element: new f.StringField({ initial: "heat" }),    // Tourmaline
      declared: new f.StringField({ initial: "" }),       // Colored Diamond source type
      lush: new f.BooleanField({ initial: false }),       // Emerald: in a Lush biome
      carapace: int(0, { min: 0 }),                       // Carapace: hits taken since your turn started
      negated: new f.ArrayField(new f.StringField()),     // Agate/Jasper/Obsidian categories used since recovery
      lastType: new f.StringField({ initial: "" }),       // Alexandrite
      hitSources: new f.ArrayField(new f.StringField()),  // Diamond: "turnKey|source"
      placedOn: new f.StringField({ initial: "" }),       // Ward/Bond: the other creature's UUID
      description: new f.HTMLField({ initial: "" }),
      ...catalogSchema()
    };
  }

  /** Shroud types renamed in the Equipment doc: Aegis → Bulwark, Ward → Mantle, Riposte → Rebuke. */
  static migrateData(source, options) {
    const renamed = { aegis: "bulwark", ward: "mantle", riposte: "rebuke" };
    if (renamed[source.shroudType]) source.shroudType = renamed[source.shroudType];
    migrateCatalog("shroud", source, options);
    return super.migrateData(source, options);
  }

  prepareBaseData() { applyCatalog(this, "shroud"); }

  prepareDerivedData() {
    const eff = this.parent?.actor?.system?.derived?.effective;
    this.computeProfile(eff ? eff.build.value : gradePreview(this.grade), this.parent?.actor?.system ?? null);
  }

  /** `owner` is the wearer's system data (for Cistern/Ember/Carapace/Emerald limits). */
  computeProfile(build, owner = null) {
    this.attached = attunedAffixKeys(this.parent?.actor, "defensive");
    applyAffixSettings(this, "defensive");
    const sz = itemSize(this);
    this.sizeValue = sz.size;
    const p = shroudProfile(this, build);
    if (p.valid && sz.stacks) {
      // Bulwark and Lattice: "the Durability of this Shroud does not scale", by anything, its Size included (the user's ruling). Their Limit still does.
      if (!p.fixedDur) p.durability = applyStacks(p.durability ?? 0, sz.stacks);
      p.baseLimit = applyStacks(p.baseLimit ?? 0, sz.stacks);
    }
    if (p.valid) p.sizeStacks = sz.stacks;
    if (p.valid) {
      let factor = 1;
      const t = this.shroudType;
      if (owner && t === "cistern") {
        const e = owner.energy?.value ?? 0, m = owner.energy?.max ?? 0;
        factor = m > 0 && e >= m ? 3 : e > m / 2 ? 2 : 1;
      } else if (owner && t === "ember") {
        const h = owner.hp?.value ?? 0, m = owner.hp?.max ?? 0;
        factor = h <= m / 2 ? 3 : h < m ? 2 : 1;
      }
      if (t === "carapace") factor += this.carapace;
      p.limitFactor = factor;
      p.limit = p.baseLimit * factor;
      // Emerald: doubled in a Lush biome, halved elsewhere (×4 / ÷4 with an upgraded affix). The soak applies it again from preEmerald
      // at the moment of the hit (the scene may have changed since this was prepared).
      p.preEmerald = p.limit;
      if (p.affixes.includes("emerald")) p.limit = emeraldLimit(p.limit, this.lush || lushAt(), affixMultOf(p, "emerald"));
      p.recovery = t === "cistern" || t === "ember" ? p.limit : p.baseLimit;
    }
    this.profile = p;
    const max = p.durability ?? 0;
    this.durability = { max, value: max - this.wear };
    this.broken = p.valid && max - this.wear <= 0;
  }
}

/** A pile of dropped items on the map (e.g. a thrown weapon). Holds items; no stats. */
export class FlowStatePileData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return { description: new f.HTMLField({ initial: "" }) };
  }
}

/**
 * A shop (shop.mjs): its stock is its items (each a catalog copy at a Grade; `flags.flowstate.shop` holds a stock row's count, an own price, or
 * `infinite`; `flags.flowstate.buyable: false` puts a row on show only). It sells at `markup` % of an item's price and, if it `buys`, buys at `sellRate` %. `random` holds the GM's random stock rules,
 * `regrade` which kinds and rarities of item it can regrade (none by default), its surcharge and its highest Grade.
 */
export class FlowStateShopData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      description: new f.HTMLField({ initial: "" }),
      open: new f.BooleanField({ initial: true }),
      markup: int(100, { min: 0 }),
      buys: new f.BooleanField({ initial: true }),
      sellRate: int(50, { min: 0 }),
      random: new f.ObjectField({ initial: {} }),
      regrade: new f.ObjectField({ initial: {} }),           // what it can regrade (shop-rules.mjs sanitizeRegrade): nothing by default
      repair: new f.ObjectField({ initial: {} }),            // what it can repair (sanitizeRepair): nothing by default
      orders: new f.ObjectField({ initial: {} }),            // what it can order from the catalog without stocking it (sanitizeOrders): nothing by default
      table: new f.StringField({ initial: "" }),             // a linked RollTable's uuid: its Restock rolls it
      tableRolls: int(8, { min: 1 })                         // how many times
    };
  }
}
