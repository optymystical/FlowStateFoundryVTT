/**
 * Reaction prompts a player can switch off. Every question the system asks a player in the middle of someone else's turn ("Use Infuse?", "Spend 1 RP
 * to negate with your Ward?") has a key here; when it is switched off for a character the question is never asked and counts as "no" (nothing is
 * spent, nothing happens). The switches live on the character (flag `autoDecline`) and show up in the sheet's Reaction List tab (offer cards too: off, the card isn't posted), only for the
 * reactions that character can actually be asked. Pure: no Foundry globals.
 */

/** A reaction: `key` (what askFor carries as `react`), a label and tip for the Reaction List tab, when the character can be asked it, and `card` for an offer card (posted, not asked). */
const REACTIONS = [
  { key: "ward", label: "Ward negation", tip: "Whether to spend 1 RP to negate incoming damage with your Icon's Ward.", when: c => c.iconKind === "negate" },
  { key: "premonition", label: "Premonition charge", tip: "Whether to consume a Premonition charge to negate incoming damage.", when: c => c.iconKind === "charge" || c.hasPremonition },
  { key: "tenet", label: "Tenet on a Manifest hit", tip: "Verdant Soul, Mortal Coil, Weight, Gust, Beacon, Shadowmark, Adamant, Surge, Sapling and Moss: offered when your Manifest hits.", when: c => ["verdant-soul", "mortal-coil", "weight", "gust", "beacon", "shadowmark", "adamant", "surge", "sapling", "moss"].includes(c.tenet) },
  { key: "growth", label: "Spend Growth stacks", tip: "Asked as an action pays its first AP or RP (or makes its attack) while you have Growth stacks. Switched off, arm them from the Action List instead.", when: c => !!c.hasGrowth || c.tier("mental-growth-dream") >= 1 },
  { key: "stasis", label: "Stasis", tip: "Which two effects each Stagnation stack from 6 on applies (switched off: Crush and Grind).", when: c => c.tier("mental-stagnation-nightmare") >= 5 },
  { key: "accretion", label: "Reinforce / Bedrock", tip: "Offered when damage bigger than its Limit is about to strike one of your Accretions.", when: c => c.tier("mental-earth-dream") >= 2 },
  { key: "infuse", label: "Infuse", tip: "Offered when a willing character within 100 ft hits something.", when: c => c.tenet === "infuse" },
  { key: "empower", label: "Empower", tip: "Offered when damage is about to be dealt to a foe within 100 ft.", when: c => c.tenet === "empower" },
  { key: "dampen", label: "Dampen", tip: "Offered when damage is about to be dealt to an ally within 100 ft.", when: c => c.tenet === "dampen" },
  { key: "balance", label: "Balance", tip: "Offered when it would change the result of an attack or dodge you are part of.", when: c => c.tenet === "balance" },
  { key: "mantra", label: "Mantra", tip: "Whether to pay Energy to double a Tenet's bolded effect (or, for Infuse and Adapt, its extra stack) as it triggers.", when: c => !!c.tenet && c.ponderance >= 2 },
  { key: "reflex", label: "Reflex", tip: "Offered when a character you can sense is about to attack.", when: c => c.snappence >= 1 },
  { key: "impulse", label: "Impulse", tip: "Whether to pay Energy to apply your Tenet once more after it has already triggered this round.", when: c => c.snappence >= 2 && !!c.tenet },
  { key: "checkReroll", label: "Check rerolls", tip: "Focus, Still Breath, Rephrase, Double Down and Hold Firm (Tier 3 of Perception, Stealth, Persuasion, Deception and Resolve): offered when a check rolls under half its die; Push Through (Athletics T3) when an Athletics check fails.",
    when: c => ["generic-perception", "generic-stealth", "generic-persuasion", "generic-deception", "generic-resolve", "generic-athletics"].some(id => c.tier(id) >= 3) },
  { key: "vigilance", label: "Vigilance", tip: "Asked as combat begins while you are Surprised: become aware for your Skill Points in Energy (Perception T2).", when: c => c.tier("generic-perception") >= 2 },
  { key: "alacrity", label: "Alacrity", tip: "Asked before initiative is rolled: Advantage for half your Skill Points in Energy (Initiative T1).", when: c => c.tier("generic-initiative") >= 1 },
  { key: "exploitOpening", label: "Exploit Opening", tip: "Offered when you hit a creature that hasn't taken its turn this round (Punish T1).", when: c => c.tier("generic-punish") >= 1 },
  { key: "stall", label: "Stall / Siphon", tip: "Offered when you hit a creature in combat (Delay T1; Siphon at T2).", when: c => c.tier("generic-delay") >= 1 },
  // Ancestry (Flow State - ABCs).
  { key: "unlucky", label: "Unlucky", tip: "Offered when an attack would hit you (Goblin T1), or an ally within 30 ft (Jinx, T5).", when: c => c.tier("ancestry-goblin-tree") >= 1 },
  { key: "indomitable", label: "Indomitable", tip: "Offered when your attack misses or your dodge fails (Human T5): re-roll it, once per round.", when: c => c.tier("ancestry-human-tree") >= 5 },
  { key: "immovable", label: "Immovable", tip: "Offered when Force would move you or you'd be knocked Prone (Dwarf T4): 1 RP to ignore it, once per round.", when: c => c.tier("ancestry-dwarf-tree") >= 4 },
  { key: "grudge", label: "Grudgebearer", tip: "Offered when a creature damages you (Dwarf T5): mark it as your Grudge, once per combat.", when: c => c.tier("ancestry-dwarf-tree") >= 5 },
  { key: "spiritShell", label: "Spirit Shell", tip: "Offered when a Spell's damage is about to hit you (Dusken Spirit T3): 2 RP for a Weakened stack.", when: c => c.tier("ancestry-dusken-spirit") >= 3 },
  { key: "rottingTouch", label: "Rotting Touch", tip: "Offered when you hit in melee (Wasteling T3): 1 RP, the damage becomes Acid with a Strengthened stack.", when: c => c.tier("ancestry-wasteling") >= 3 },
  { key: "redTide", label: "Red Tide", tip: "Offered when an attack damages you (Minotaur T3): 1 RP to rage (melee Strengthened, dodges with Disadvantage).", when: c => c.tier("ancestry-minotaur-tree") >= 3 },
  { key: "lashingShadow", label: "Lashing Shadow", tip: "Offered when a creature in your melee range hits you (Dawn Elf T3): 1 RP, Arcane damage equal to your Build Min.", when: c => c.tier("ancestry-dawn-elf-tree") >= 3 },
  { key: "heavyWings", label: "Heavy Wings", tip: "Asked when you end a turn off the ground (Noctua T0, until Strong Wings): are you in the air (you begin falling) or on a perch?", when: c => c.ancestry === "noctua" && c.tier("ancestry-noctua-tree") < 4 },
  { key: "searingZeal", label: "Searing Zeal", tip: "Offered when you hit (Firelander T3): make the damage Heat with a Strengthened stack.", when: c => c.tier("ancestry-firelander") >= 3 },
  { key: "elementalMastery", label: "Elemental Mastery", tip: "Offered when you deal damage of your gland's element (Draken Elements T3): a Strengthened stack.", when: c => c.tier("ancestry-draken-elements") >= 3 },
  { key: "elementalAbsorption", label: "Elemental Absorption", tip: "Offered when you take damage of your gland's element (Draken Elements T4): 2 RP for Energy.", when: c => c.tier("ancestry-draken-elements") >= 4 },
  { key: "fixation", label: "Fixation", tip: "The question at the start of your turn about whom to fixate on.", when: c => c.snappence >= 3 },
  // Offer cards: optional buttons the system posts on their own card. Switched off, the card isn't posted (nothing is spent).
  { key: "palisade", card: true, label: "Palisade", tip: "The card to strike a creature that moves into your Reach weapon's range.", when: c => c.tier("martial-reach-weapons") >= 1 },
  { key: "flurry", card: true, label: "Blade Flurry", tip: "The card offered when both Fast Swift attacks land on one target.", when: c => c.tier("martial-swift-weapons") >= 3 },
  { key: "brawling", card: true, label: "Combo / Flow Like Water", tip: "The card offered when a whole Fast or Solitary Unarmed set lands on one target.", when: c => c.tier("martial-brawling-methods") >= 3 },
  { key: "twist", card: true, label: "Twist button", tip: "The Twist button on a Reach weapon's damage card (Reach T4).", when: c => c.tier("martial-reach-weapons") >= 4 },
  { key: "impale", card: true, label: "Impale button", tip: "The Impale button on a Reach weapon's damage card (Reach T5).", when: c => c.tier("martial-reach-weapons") >= 5 },
  { key: "redirect", card: true, label: "Redirect button", tip: "The Redirect button after you Parry or dodge a melee attack (Brawling T4).", when: c => c.tier("martial-brawling-methods") >= 4 },
  { key: "turnStart", card: true, label: "Start-of-turn abilities", tip: "The card at the start of your turn with Berserk, Proper Stance and Quicken (switched off, Berserk can't be maintained from it).", when: c => c.tier("martial-striker-weapons") >= 2 || c.tier("martial-assault-weapons") >= 5 || c.tier("martial-unarmored") >= 4 },
  { key: "wonderAbilities", card: true, label: "Wonder ability buttons", tip: "The card of ability buttons after a Manifest (Pollinate, Fester, Refraction, Ricochet, Instinct and the like).", when: c => !!c.anyWonder },
  { key: "chant", card: true, label: "Chant reroll", tip: "The card offering to reroll a missed Manifest (Mental Theory T3), and the question before a Fortune Manifest's self hit.", when: c => (c.theory ?? 0) >= 3 },
  { key: "wobs", card: true, label: "Will of Body and Spirit", tip: "The card offering a free Manifest after your Martial or Magic attacks (Mental Theory T5).", when: c => (c.theory ?? 0) >= 5 },
  { key: "perennial", card: true, label: "Perennial", tip: "The card at the start of your turn to reapply expiring Life effects.", when: c => c.tier("mental-life-dream") >= 4 },
  { key: "below", card: true, label: "Vice / Quicksand", tip: "The card offered when someone tries to break free of your Below effects.", when: c => c.tier("mental-below-nightmare") >= 2 },
  { key: "momentum", card: true, label: "Momentum", tip: "The card offered when a creature you moved with a Beyond Mode collides.", when: c => c.tier("mental-beyond-dream") >= 2 },
  { key: "warpath", card: true, label: "Warpath", tip: "The card offering to carry your War buffs to another creature.", when: c => c.tier("mental-war-nightmare") >= 4 },
  { key: "current", card: true, label: "Current", tip: "The button to move a creature after your Sea Modes hurt it.", when: c => c.tier("mental-sea-nightmare") >= 2 },
  { key: "mark", card: true, label: "Mark shot", tip: "The card to shoot your Marked creature when it attacks, acts or moves (the Mark is used up either way; Lead Blindness still applies).", when: c => c.tier("martial-rapid-weapons") >= 3 },
  { key: "reversal", label: "Reversal / Ruin flips", tip: "Offered when a creature's attack roll resolves your Jinxes (Reversal, Ruin T4) or a Ruin Table result lets you flip their roll.", when: c => c.tier("mental-ruin-nightmare") >= 1 },
  { key: "umbral", label: "Umbral Strike", tip: "Offered when you attack while you hold an Umbral Strike charge.", when: c => !!c.hasUmbral },
  { key: "charges", label: "Order / Chaos charges", tip: "Spending your charges on rolls (attack, dodge, other and damage rolls).", when: c => c.tier("mental-order-dream") >= 1 || c.tier("mental-chaos-nightmare") >= 1 },
  { key: "verdict", label: "Verdict", tip: "Passing judgment after an attack lands.", when: c => c.tier("mental-order-dream") >= 1 },
  { key: "entropy", label: "Entropy", tip: "Spending Entropy on a roll.", when: c => c.tier("mental-chaos-nightmare") >= 1 },
  { key: "serenity", label: "Tranquility", tip: "Offered when a creature under your Peace Mode attacks or is attacked.", when: c => c.tier("mental-peace-dream") >= 2 },
  { key: "absolution", label: "Absolution stacks", tip: "How many Absolution stacks to consume when damage is dealt or taken.", when: c => c.tier("mental-peace-dream") >= 1 },
  { key: "guard", label: "Guard redirect", tip: "Whether to redirect damage from a creature you Guard onto yourself.", when: c => c.tier("mental-peace-dream") >= 1 },
  { key: "warmonger", label: "Warmonger", tip: "Whether to spend Energy to add damage to a buffed attack.", when: c => c.tier("mental-war-nightmare") >= 2 },
  { key: "bloodbond", label: "Bloodbond", tip: "Whether to duplicate damage onto another target.", when: c => c.tier("mental-war-nightmare") >= 5 },
  { key: "adaptiveSkin", label: "Adaptive Skin stacks", tip: "Whether to spend Adaptation stacks for extra damage reduction.", when: c => c.tier("mental-adaptation-dream") >= 1 }
];

/** Has this character switched the reaction off? */
export const isDeclined = (actor, key) => !!key && actor?.getFlag?.("flowstate", "autoDecline")?.[key] === true;

/**
 * The reactions this character can be asked, each with whether it is switched off. `ctx` = { tenet (short id), iconKind, hasPremonition, tier(wonderId) };
 * `ctx.tenets` lists every Tenet they can use (their Icon's, and an Omen's through Kinship): a reaction of any of them is listed.
 */
export function reactionRows(actor, ctx) {
  const tenets = ctx.tenets?.length ? ctx.tenets : [ctx.tenet ?? ""];
  return REACTIONS.filter(r => tenets.some(tenet => r.when({ ...ctx, tenet }))).map(r => ({ ...r, off: isDeclined(actor, r.key) }));
}

/** What a toggle sets the reaction's switch to (flags merge, so the switch is always written as true or false). */
export const toggledTo = (actor, key) => !isDeclined(actor, key);
