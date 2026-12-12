/**
 * The Codex as a book (pure, no Foundry globals). codex.mjs builds every page; this file says where each one sits:
 *   Quick Reference · Introduction · the Rules doc's own Parts and chapters (Ch1 to Ch13, in the doc's order and with the doc's numbers) ·
 *   the other docs as further Parts (Ancestry, Background and Culture; Skill Trees; Equipment; Bestiary), their chapters numbered on from the doc's ·
 *   Appendices A to J (the reference lists).
 * It also adds the book's own pages (the Contents, the Quick Reference, the steps of making a character, part and appendix openers), gives every
 * chapter its list of pages, and names what is left out of the book (`CUT`: text nobody needs at the table; the pages still open from a link).
 *
 * The Quick Reference's words are a summary written here from the docs (the Rules doc, the Tier 0 of the Generic Groups' Core trees and of the
 * three Theories). When a doc changes one of those rules, change its line here too: every step links to the full rule, which is the one that counts.
 */
import { RULE_DOCS } from "./rules-text.mjs";
import { TREES } from "./trees.mjs";
import { ARCHETYPES, coreFor, requiredTier } from "./skills.mjs";
import { ANCESTRIES, BACKGROUNDS, HOMELANDS, CIRCLES } from "./abc-rules.mjs";
import { SIZES } from "./rules.mjs";
import { CHECK_DIFFICULTIES } from "./checks-rules.mjs";

const R = (ch, sec) => `doc:rules/${ch}${sec ? `/${sec}` : ""}`;
const slug = s => String(s ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const E = (tree, name) => `entry:${tree}:${slug(name)}`;

/**
 * Left out of the book: not in the contents, the search or any list of links. Each still opens from a direct link (a journal's `@Codex[...]`).
 * Ch1's pages about the project (its pillars, its history, where to get the Foundry system, the list of Google Docs), a section the doc itself
 * calls empty, and a list of pointers to other docs that the Conditions chapter now links directly.
 */
export const CUT = [
  R("ch1-what-is-flow-state", "sudooe"), R("ch1-what-is-flow-state", "why-make-this"), R("ch1-what-is-flow-state", "foundry-vtt"), R("ch1-what-is-flow-state", "the-documents"),
  R("ch9-equipment", "non-archetypal-equipment"), R("ch12-conditions", "other-conditions")
];
const LICENCE = R("ch1-what-is-flow-state", "cc-by");
const NUMBER_WORDS = ["One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"];

/** Rules that live in a Generic Group's Tier 0 (they left the Rules doc), listed after the Rules section that sums them up: [head, tree, { only, except }]. */
const SPLICE = {
  "ch10-exploration-and-roleplay": {
    "getting-around": [["Athletics", "generic-athletics"]],
    "resting-and-environments": [["Endurance", "generic-endurance", { except: ["Health Points", "Pain Threshold", "Energy"] }]],
    "senses-and-stealth": [["Perception", "generic-perception"], ["Stealth", "generic-stealth", { except: ["Sneak Attack", "Attacking from Stealth"] }]],
    "social-checks": [["Persuasion", "generic-persuasion"], ["Deception", "generic-deception"], ["Resolve", "generic-resolve", { only: ["Counter Checks"] }]]
  },
  "ch11-combat-rules": {
    "turn-order": [["Initiative", "generic-initiative"]],
    "attacking-dodging": [["From stealth", "generic-stealth", { only: ["Sneak Attack", "Attacking from Stealth"] }]],
    $end: [["Health and Energy", "generic-endurance", { only: ["Health Points", "Pain Threshold", "Energy"] }]]
  },
  "ch12-conditions": {
    $end: [["Found with their rules", null, { ids: [E("generic-initiative", "Surprise"), E("generic-stealth", "Stealth Value"), E("generic-athletics", "Encumbrance"), E("generic-endurance", "Pain Threshold"),
      E("generic-resolve", "Fear"), E("generic-resolve", "Forced Mental Effects"), R("ch11-combat-rules", "grappling"), E("mental-theory", "Concentration")] }]]
  }
};

/* ---------------- The Quick Reference (a summary: edit with the docs) ---------------- */

const link = (id, label) => ({ id, label });
const step = (title, md, ...links) => ({ title, md, links });
const note = "*A summary. The linked rule is the full text, and it wins where the two differ.*";

function quickPages() {
  const C11 = s => R("ch11-combat-rules", s), C12 = s => R("ch12-conditions", s), C13 = s => R("ch13-objects-and-force", s);
  const page = (key, title, blocks, keywords = []) => ({ id: `quick:${key}`, title, section: "book", badge: "Quick reference", keywords: ["quick reference", "cheat sheet", ...keywords], blocks: [...blocks, { kind: "md", md: note }] });
  return [
    page("turn", "Your Turn", [
      { kind: "steps", items: [
        step("Your turn starts", "Your **AP** refills to **6** and your **RP** refills to **6**. You regain Energy equal to **2 AP of recovery** (two tenths of your maximum).", link(C11("action-points-ap"), "Action Points"), link(C11("reaction-points-rp"), "Reaction Points"), link(E("generic-endurance", "Energy"), "Energy")),
        step("Spend your AP", "Attack, Manifest or cast (**1 to 3 AP** each), move (**1 AP** for your Movement Speed), recover Energy (**1 AP** for a tenth of your maximum), or use anything else that costs AP. 1 AP is about a second; a round is 6 seconds.", link(C11("action-points-ap"), "Action Points"), link(E("generic-athletics", "Movement"), "Movement")),
        step("Strafe if you like", "A move and an action can share the same AP: an attack for 2 AP lets you also move twice your Movement Speed with those 2 AP.", link(C11("strafing"), "Strafing")),
        step("Your turn ends", "Unused AP is lost. **Ignite** and **Stain** deal their damage, and your **Slow** or **Haste** stacks drop by half your Pain Threshold.", link(C12("ignite"), "Ignite"), link(C12("stain"), "Stain"), link(C12("slow-haste"), "Slow/Haste")),
        step("Between your turns", "Your RP stays until your next turn starts. Spend it on reactions: when others react to your reaction, theirs happen first. A reaction made invalid costs nothing.", link(C11("reaction-points-rp"), "Reaction Points"))
      ] },
      { kind: "table", label: "What things cost", head: ["Action", "Cost", "Rule"], rows: [
        ["Attack with a Light weapon / a Heavy weapon", "2 AP / 3 AP", link(E("martial-theory", "Attack"), "Attack")],
        ["Manifest a Wonder: Melee / Ranged / Area", "1 / 2 / 3 AP", link(E("mental-theory", "Wonder Ranges"), "Wonder Ranges")],
        ["Cast a spell: Igniter Foci / Channeler Foci / Raw", "2 AP / 3 AP / 1 to 3 AP", link(E("magic-theory", "Spell Casting"), "Spell Casting")],
        ["Move your Movement Speed", "1 AP (+1 in rough terrain, +2 in difficult terrain)", link(E("generic-athletics", "Movement"), "Movement")],
        ["Jump", "2 AP", link(E("generic-athletics", "Jumping"), "Jumping")],
        ["Recover a tenth of your maximum Energy", "1 AP", link(E("generic-endurance", "Energy"), "Energy")],
        ["Spot", "1 AP", link(E("generic-perception", "Spot"), "Spot")],
        ["Drop prone, or stand up", "1 AP each", link(C12("crouch-prone"), "Crouch/Prone")],
        ["Throw a held weapon or a grappled target", "2 AP", link(E("martial-theory", "Throw"), "Throw")],
        ["Counter grapple check (break free)", "2 AP", link(C11("grappling"), "Grappling")],
        ["Drag a grappled target", "+1 AP per move", link(C11("grappling"), "Grappling")],
        ["Put out Ignite (anyone in melee range)", "2 AP", link(C12("ignite"), "Ignite")],
        ["Remove Stains (anyone in melee range)", "3 AP", link(C12("stain"), "Stain")],
        ["Stabilize in flight, or hold on while climbing", "3 RP", link(C13("flight"), "Flight")]
      ] }
    ], ["ap", "rp", "action points", "costs"]),

    page("attack", "Attacking and Dodging", [
      { kind: "steps", items: [
        step("Declare the attack", "Name the target (a creature, an object, or something it wears or holds) and pay what the attack costs.", link(C11("targeting"), "Targeting"), link(C11("attack-source"), "Attack Source")),
        step("The attacker rolls", "One die the size of the attacker's **total Skill Points** (15 Skill Points: a d15).", link(C11("attacking-dodging"), "Attacking/Dodging")),
        step("The defender rolls dodge", "Two dice, each **half** the defender's total Skill Points, rounded down (15 Skill Points: 2d7). An ally, a willing target and yourself still roll.", link(C11("attacking-dodging"), "Attacking/Dodging"), link(C11("targeting"), "Targeting")),
        step("Advantage and Disadvantage", "One extra die per stack; keep the highest (Advantage) or the lowest (Disadvantage). A stack of one cancels a stack of the other.", link(R("ch6-stats", "advantage-disadvantage"), "Advantage/Disadvantage")),
        step("Compare", "The attack **hits if it equals or beats** the dodge. Otherwise it misses.", link(C11("attacking-dodging"), "Attacking/Dodging")),
        step("Check for a crit", "An attack result of **double the dodge or more** is a critical hit: two Strengthened stacks. A Double Crit gives four.", link(C11("critical-hits"), "Critical Hits")),
        step("Roll damage", "See Dealing Damage.", link("quick:damage", "Dealing Damage"))
      ] },
      { kind: "table", label: "What changes the roll", head: ["When", "What happens", "Rule"], rows: [
        ["From half stealth", "The attack has Advantage and the dodge has Disadvantage", link(E("generic-stealth", "Sneak Attack"), "Sneak Attack")],
        ["From full stealth", "No dodge roll. The attack roll only decides a crit: equal to or above the size of one of the target's dodge dice (double that: a Double Crit)", link(E("generic-stealth", "Sneak Attack"), "Sneak Attack")],
        ["The target is prone", "Its dodge has Disadvantage, and melee attacks against it have Advantage", link(C12("crouch-prone"), "Crouch/Prone")],
        ["Half cover", "Ranged and Area attacks have Disadvantage; a miss hits the cover", link(C11("cover"), "Cover")],
        ["Full cover", "The cover is in the way; Disadvantage too if the attacker can't easily sense the target; a miss hits the cover", link(C11("cover"), "Cover")],
        ["A spell cast within your melee range", "The attack has Advantage", link(E("magic-theory", "Spell Attack Types"), "Spell Attack Types")],
        ["An object, or empty space", "It hits automatically. Against an object the roll decides a crit: equal to or above its Body (or Grade × 10). Something worn or held uses its holder's dodge", link(C11("targeting"), "Targeting")],
        ["No duress (outside combat)", "The attack can hit automatically; roll only for a crit", link(C11("attacking-dodging"), "Attacking/Dodging")]
      ] }
    ], ["attack", "dodge", "hit", "crit"]),

    page("damage", "Dealing Damage", [
      { kind: "steps", items: [
        step("Roll the damage dice", "Damage rolls never take Advantage or Disadvantage.", link(C11("damage-rolls-types"), "Damage Rolls/Types")),
        step("Apply Strengthened and Weakened", "A stack of one cancels a stack of the other. Each **Strengthened** stack adds **+50%** of the base damage (three stacks: 10 becomes 25). Each **Weakened** stack **halves** it (three stacks: 10 becomes 1), rounded down. A crit is two Strengthened stacks.", link(C11("strengthened-weakened"), "Strengthened/Weakened"), link(C11("critical-hits"), "Critical Hits")),
        step("Shielding soaks first", "Before anything else. It usually blocks one damage type; you keep only the higher of two Shieldings.", link(C11("temp-hp-and-shielding"), "Temp HP and Shielding")),
        step("Then whatever is in the way", "Each thing in the way (a barrier, a parrying weapon, a Shroud, armor) takes damage up to its **Limit** from each attack, and loses that much Durability; the rest goes on to the next thing in line.", link(C11("targeting"), "Targeting"), link(C13("limit"), "Limit"), link(C13("durability"), "Durability")),
        step("Temp HP soaks last", "After every other reduction. Temp HP stacks and blocks every type.", link(C11("temp-hp-and-shielding"), "Temp HP and Shielding")),
        step("The rest comes off HP", "Below your **Pain Threshold** (half your maximum HP) you fall unconscious until you are back above it. At **0 HP** you die.", link(E("generic-endurance", "Health Points"), "Health Points"), link(E("generic-endurance", "Pain Threshold"), "Pain Threshold"))
      ] },
      { kind: "table", label: "Damage categories", head: ["Category", "Types", "What is special"], rows: [
        ["Physical", "Physical", "Nothing"],
        ["Elemental", "Heat, Cold, Acid, Radiation", "Nothing on their own"],
        ["Magical", "Arcane, and any damage a spell makes (as well as its own type)", "Arcane is Weakened against anything not fully Magical and passes through non-magical things"],
        ["Supernatural", "Supernatural", "Passes through protections that aren't against Supernatural damage, except Temp HP, Shielding, Shrouds and Wards"]
      ] },
      { kind: "links", label: "The rule", items: [link(C11("damage-rolls-types"), "Damage Rolls/Types")] }
    ], ["damage", "soak", "strengthened", "weakened", "limit"]),

    page("checks", "Checks", [
      { kind: "table", label: "Which die", head: ["Check", "Roll", "Rule"], rows: [
        ["Stat check", "A die **double** the stat (30 Strength: a d60). Out of combat and unhurried, a roll under your **Stat Minimum** (a third of the stat, rounded down) becomes the Minimum", link(R("ch6-stats", "stat-checks"), "Stat Checks")],
        ["Non Stat Check (Perception, Stealth, Persuasion, Deception, Initiative, Athletics, a counter check)", "Your plain attack die: its size is your **total Skill Points**", link(R("ch7-skill-points", "non-stat-checks"), "Non Stat Checks")],
        ["Contested Non Stat Checks", "The acting side (the spotter, the persuader) wins ties", link(R("ch7-skill-points", "non-stat-checks"), "Non Stat Checks")],
        ["Advantage / Disadvantage", "One extra die per stack; keep the highest / the lowest. They cancel one for one", link(R("ch6-stats", "advantage-disadvantage"), "Advantage/Disadvantage")]
      ] },
      { kind: "table", label: "An uncontested Non Stat Check: equal or beat the target", head: ["Difficulty", "Target"], rows: Object.values(CHECK_DIFFICULTIES).map(d => [d.label, String(d.target)]) },
      { kind: "table", label: "What your total Skill Points set", head: ["Number", "Value", "Rule"], rows: [
        ["Attack die", "One die the size of your total Skill Points", link(R("ch7-skill-points", "total-skill-points"), "Total Skill Points")],
        ["Dodge dice", "Two dice, each half your total Skill Points, rounded down", link(R("ch7-skill-points", "total-skill-points"), "Total Skill Points")],
        ["Maximum Energy", "5 × your Skill Points", link(E("generic-endurance", "Energy"), "Energy")],
        ["Stat Bonus", "+1 to every stat per 5 Skill Points", link(R("ch7-skill-points", "stat-bonus"), "Stat Bonus")]
      ] },
      { kind: "table", label: "Talking and nerve", head: ["Check", "How", "Rule"], rows: [
        ["Persuade", "Persuasion check against the target's counter check. Friendly: both normal. Neutral: its counter check has Advantage. Hostile: it can't be persuaded", link(E("generic-persuasion", "Persuade"), "Persuade")],
        ["Deceive", "Deception check against the target's counter check. Friendly or neutral: both normal. Hostile: its counter check has Advantage", link(E("generic-deception", "Deceive"), "Deceive")],
        ["Spot", "1 AP: a perception check against the target's stealth check", link(E("generic-perception", "Spot"), "Spot")],
        ["Resist Fear", "Roll Constitution, Willpower or Build: at least the source's Skill Points × its Size", link(E("generic-resolve", "Fear"), "Fear")]
      ] }
    ], ["check", "difficulty", "target number", "skill points"]),

    page("conditions", "Conditions at a Glance", [
      { kind: "table", head: ["Condition", "What it does", "How it ends", "Rule"], rows: [
        ["Crouch", "You count as half your Size for cover, and move as if in rough terrain", "Any time on your turn", link(R("ch12-conditions", "crouch-prone"), "Crouch/Prone")],
        ["Prone", "You count as a quarter of your Size for cover. Your dodge has Disadvantage, melee attacks against you have Advantage, and you move as if in difficult terrain", "1 AP to stand (1 AP to drop)", link(R("ch12-conditions", "crouch-prone"), "Crouch/Prone")],
        ["Ignite", "At the end of your turn: Heat damage equal to the stacks", "2 AP by anyone in melee range removes every stack; so does any Cold damage", link(R("ch12-conditions", "ignite"), "Ignite")],
        ["Stain", "At the end of your turn: Acid damage equal to the stacks", "3 AP by anyone in melee range removes every stack", link(R("ch12-conditions", "stain"), "Stain")],
        ["Slow", "Stacks of at least half your Pain Threshold: moves cost +1 AP. At your Pain Threshold: +2 AP", "End of your turn: the stacks drop by half your Pain Threshold. Haste cancels it one for one", link(R("ch12-conditions", "slow-haste"), "Slow/Haste")],
        ["Haste", "Stacks of at least half your Pain Threshold: moves cost 1 AP less (at 1 AP, you move twice as fast). At your Pain Threshold: 2 AP less (at 1 AP, three times as fast)", "End of your turn: the stacks drop by half your Pain Threshold. Slow cancels it one for one", link(R("ch12-conditions", "slow-haste"), "Slow/Haste")],
        ["Grappled", "You can't move out of your grappler's range", "2 AP: an attack roll against the grappler's dodge (an object: against its Limit)", link(R("ch11-combat-rules", "grappling"), "Grappling")],
        ["Surprised", "No RP in the surprise round (round 0), where only each side's opener takes a turn", "You gain RP at the start of your first turn", link(E("generic-initiative", "Surprise"), "Surprise")],
        ["Stealthing", "Your moves cost +1 AP (as rough terrain), your sounds count as soft, and you count as lightly obscured except in well lit places; a Spot against you needs your stealth check", "When you stop", link(E("generic-stealth", "Stealthing"), "Stealthing")],
        ["Fear", "You can't gain Energy from any source, regeneration included", "As its source says", link(E("generic-resolve", "Fear"), "Fear")],
        ["Unconscious", "Your HP is below your Pain Threshold (half your maximum HP)", "When your HP is back above it", link(E("generic-endurance", "Pain Threshold"), "Pain Threshold")],
        ["Encumbered", "Over 6 Load: moves cost +1 AP and you can't jump. Over 12 Load: you can't move", "Carry less", link(E("generic-athletics", "Encumbrance"), "Encumbrance")],
        ["Concentration", "On direct damage: 1 RP for a Willpower check against the damage, or every Concentration ends. You hold as many as your Mental Theory tier", "Freely; or when you fall unconscious", link(E("mental-theory", "Concentration"), "Concentration")],
        ["A Charge", "A stored effect, named after what made it. Only its creator consumes it, on its trigger, one per trigger", "The start of its creator's next turn", link(R("ch12-conditions", "charges"), "Charges")]
      ] },
      { kind: "links", label: "See also", items: [link("appendix:statuses", "Appendix: Statuses and Conditions")] }
    ], ["conditions", "status"]),

    page("moving", "Moving", [
      { kind: "table", head: ["Move", "Cost", "Rule"], rows: [
        ["Your Movement Speed, in any direction", "1 AP. Speed counts in 5 ft steps and starts at your Size's maximum", link(E("generic-athletics", "Movement"), "Movement")],
        ["Rough terrain (swamp, brush, rubble) / difficult terrain (water, steep climbs)", "+1 AP / +2 AP a move. The two don't stack with each other", link(E("generic-athletics", "Rough/Difficult Terrain"), "Rough/Difficult Terrain")],
        ["Jump", "2 AP (anything that slows your moves counts double): up to a fifth of your speed upward, your full speed along", link(E("generic-athletics", "Jumping"), "Jumping")],
        ["Crouching / prone / Stealthing", "As rough / difficult / rough terrain", link(R("ch12-conditions", "crouch-prone"), "Crouch/Prone")],
        ["Encumbered (over 6 Load)", "+1 AP a move, no jumping; over 12 Load you can't move", link(E("generic-athletics", "Encumbrance"), "Encumbrance")],
        ["Dragging a grappled target, or something larger than you", "+1 AP a move", link(E("generic-athletics", "Carrying"), "Carrying")],
        ["A hostile creature's space", "You can't move through it", link(E("generic-athletics", "Movement"), "Movement")],
        ["Flying", "With Lift at least your Gravity Force: your ground speed (double flying downward)", link(R("ch13-objects-and-force", "flight"), "Flight")]
      ] },
      { kind: "table", label: "Sizes", head: ["Size", "Space", "Max move", "Melee range", "Unarmed and natural attacks"], rows: Object.entries(SIZES).map(([n, z]) => [n, z.space, `${z.maxMove} ft per AP`, `${z.melee} ft`,
        z.physical > 0 ? `${z.physical === 1 ? "" : "Doubly "}Strengthened` : z.physical < 0 ? `${z.physical === -1 ? "" : "Doubly "}Weakened` : "Normal"]) },
      { kind: "table", label: "Travel (the party moves at half its slowest member's speed)", head: ["Pace", "Speed", "Day"], rows: [
        ["Fast", "+50%", "16 hours of travel, 8 of rest, no downtime"],
        ["Normal", "Regular", "12 hours of travel, 4 of downtime, 8 of rest; the party is always aware"],
        ["Slow", "Half", "8 hours of travel, 8 of downtime, 8 of rest; always aware, and activities can be done on the way"]
      ] },
      { kind: "links", label: "The rules", items: [link(R("ch2-ancestry", "size-categories"), "Size Categories"), link(R("ch10-exploration-and-roleplay", "traveling-speeds"), "Traveling Speeds")] }
    ], ["movement", "speed", "terrain", "travel", "size"]),

    page("force", "Force and Falling", [
      { kind: "steps", label: "Resolving Force", items: [
        step("Take off Lift", "If the target is using Lift, subtract it from the Force. Nothing left: stop.", link(R("ch13-objects-and-force", "force"), "Force"), link(R("ch13-objects-and-force", "flight"), "Flight")),
        step("Take off half its maximum HP", "(Half its Durability for an object.) Not when it is falling under Gravity.", link(R("ch13-objects-and-force", "force"), "Force")),
        step("Divide by 10", "Rounded down: the target is pushed that many feet in the Force's direction.", link(R("ch13-objects-and-force", "force"), "Force")),
        step("Downward Force", "If it would push the target down by at least its own height, it is also knocked prone.", link(R("ch13-objects-and-force", "force"), "Force")),
        step("Hitting something", "Pushed into an object or a creature: both take Physical damage equal to **3 ×** the feet it could not travel.", link(R("ch13-objects-and-force", "force-damage"), "Force Damage"))
      ] },
      { kind: "table", label: "Where Force comes from", head: ["Source", "Force", "Rule"], rows: [
        ["Pushing (a Martial attack roll, no damage)", "5 × your Strength", link(R("ch11-combat-rules", "pushing"), "Pushing")],
        ["Throwing a grappled target", "10 × your Strength", link(E("martial-theory", "Throw"), "Throw")],
        ["Gravity, each turn something falls", "Its maximum HP × the world's Gravity (1 as standard), added again each turn it keeps falling", link(R("ch13-objects-and-force", "gravity-force"), "Gravity Force")],
        ["Forced movement", "Skips the steps above: it moves the target, and goes straight to Force damage on a collision", link(R("ch13-objects-and-force", "force"), "Force")]
      ] },
      { kind: "table", label: "Terminal velocity: Gravity Force stops growing after", head: ["Size", "Rounds"], rows: Object.entries(SIZES).map(([n, z]) => [n, `${z.terminal}${z.noFallDamage ? " (and no Force damage from falling)" : ""}`]) },
      { kind: "table", label: "Flying", head: ["Your Lift", "What it gives"], rows: [
        ["At least half your Gravity Force", "You fall slowly and safely while stabilized: 10 ft a round, no Force damage"],
        ["At least your Gravity Force", "You fly at your ground speed (double flying downward), and gravity doesn't pull you while stabilized"],
        ["Hurt for a tenth of your maximum HP, or pushed by Force", "Spend 3 RP to stabilize, or start falling (if the Lift is your own)"]
      ] },
      { kind: "links", label: "The rules", items: [link(R("ch13-objects-and-force", "gravity"), "Gravity"), link(R("ch13-objects-and-force", "flight"), "Flight")] }
    ], ["force", "knockback", "falling", "gravity", "flight", "push"]),

    page("rest", "Rest and Recovery", [
      { kind: "table", head: ["What", "How it works", "Rule"], rows: [
        ["Energy in a fight", "Maximum 5 × your Skill Points. Each turn starts with 2 AP of recovery; 1 AP recovers a tenth of your maximum", link(E("generic-endurance", "Energy"), "Energy")],
        ["Energy outside a fight", "Always full, except in a tense scene (sneaking past guards, a collapsing building), where it is spent and regained as in combat", link(E("generic-endurance", "Energy"), "Energy")],
        ["A rest", "8 hours each day. You regain HP equal to your Constitution, Willpower and Build Minimums added together", link(E("generic-endurance", "Rest"), "Rest")],
        ["Going without rest", "After 1 day: Disadvantage on every roll. At 3 days: unconscious until a full 24 hours of rest. The rest you owe adds up", link(E("generic-endurance", "Rest"), "Rest")],
        ["Pain Threshold", "Half your maximum HP, rounded down. Below it you are unconscious", link(E("generic-endurance", "Pain Threshold"), "Pain Threshold")],
        ["0 HP", "You die. Damage past that is Overkill; Overkill equal to your maximum HP destroys the body", link(E("generic-endurance", "Health Points"), "Health Points")],
        ["An Extreme biome, without shelter", "Athletics checks have Disadvantage, and a rest restores half the usual HP", link(E("generic-endurance", "Extreme Biomes"), "Extreme Biomes")],
        ["A Hazard, without shelter", "Each hour: you lose a tenth of your maximum HP", link(E("generic-endurance", "Hazards"), "Hazards")],
        ["Holding your breath", "10 rounds (1 minute). After that you lose a tenth of your maximum HP at the start of each of your turns", link(E("generic-athletics", "Swimming"), "Swimming")]
      ] }
    ], ["rest", "energy", "hp", "healing", "recovery"]),

    page("spell", "Casting a Spell", [
      { kind: "steps", items: [
        step("Choose the spell", "A Core Spell you know, or a Combo Spell of two Core Spells from different Schools (it can use the Mods of both).", link(E("magic-theory", "Core Spells"), "Core Spells"), link("appendix:combos", "Appendix: Combo Spells")),
        step("Add Spell Mods", "Each Mod once, unless it is Stackable. Universal Mods fit any spell. A Replacement Mod can replace the spell's base effect (at double Power) or simply add on.", link(E("magic-theory", "Spell Mods"), "Spell Mods")),
        step("Add up the Threshold", "The spell's Threshold plus each Mod's, less your **Threshold Reduction**. It can't go below 0.", link(E("magic-theory", "Spell Threshold"), "Spell Threshold"), link(E("magic-theory", "Threshold Reduction (TR)"), "Threshold Reduction")),
        step("Pay", "Energy: **half your Skill Points** (rounded down) for each point of Threshold; nothing at 0. AP: by how you cast (the table below).", link(E("magic-theory", "Spell Threshold"), "Spell Threshold"), link(E("magic-theory", "Spell Casting"), "Spell Casting")),
        step("Attack", "Roll against each target's dodge, as the spell's attack type says (the second table).", link(E("magic-theory", "Spell Attack Types"), "Spell Attack Types"), link("quick:attack", "Attacking and Dodging")),
        step("Resolve it", "Scale the spell's **bolded** numbers by your Spell Power: 1 for every 10 points of the Scaling Stat, no higher than your Foci's Grade allows.", link(E("magic-theory", "Spell Power"), "Spell Power"))
      ] },
      { kind: "table", label: "How you cast", head: ["Method", "Needs", "AP", "Threshold Reduction"], rows: [
        ["Igniter Foci", "10 Grasp", "2", "1"],
        ["Channeler Foci", "10 Reach", "3", "2"],
        ["Raw Casting (no Foci and a free hand, or a Multi Foci)", "10 Reach and 10 Grasp; scales with the lower of the two", "1, 2 or 3", "1, 2 or 3 (the AP you spend)"]
      ] },
      { kind: "table", label: "Attack types", head: ["Type", "Reach", "Notes"], rows: [
        ["Melee", "A target within your melee range", "Any spell cast this close is a melee attack and has Advantage"],
        ["Ranged", "200 ft", "A normal attack; cover counts"],
        ["Targeted", "100 ft", "Made from half stealth, unless the target is immune to stealth attacks or has Primary or Heightened Spirit Sense"],
        ["Area", "A 10 ft radius, a 20 ft 90° cone, or a 30 ft by 5 ft line", "One attack roll; every target in it dodges separately. It can include you"]
      ] }
    ], ["spell", "cast", "threshold", "magic"]),

    page("manifest", "Manifesting a Wonder", [
      { kind: "steps", items: [
        step("Choose a Mode", "A Mode of a Wonder you know. The Wonder's **Power** is 1 for every 10 points of Ponderance (a Dream) or Snappence (a Nightmare); at Power 0 you can't Manifest it.", link(E("mental-theory", "Wonders and Modes"), "Wonders and Modes"), link(E("mental-theory", "Wonder Power"), "Wonder Power")),
        step("Choose the range", "It sets the AP cost (the table below).", link(E("mental-theory", "Wonder Ranges"), "Wonder Ranges")),
        step("Enhance it if you like", "For Energy equal to the Wonder's Scaling Stat Minimum, this Manifest gets the Mode's Enhanced part.", link(E("mental-theory", "Enhancing"), "Enhancing")),
        step("Attack", "Manifesting is an attack: roll against each target's dodge.", link(E("mental-theory", "Manifesting"), "Manifesting"), link("quick:attack", "Attacking and Dodging")),
        step("Resolve it", "Scale the Mode's **bolded** numbers by the Wonder's Power.", link(E("mental-theory", "Wonder Power"), "Wonder Power"))
      ] },
      { kind: "table", label: "Ranges", head: ["Range", "AP", "Notes"], rows: [
        ["Melee", "1", "One target within your melee range"],
        ["Ranged", "2", "Up to 100 ft; a normal attack, cover counts"],
        ["Area", "3", "A 10 ft radius around you, a 20 ft 90° cone in front of you, or a 30 ft by 5 ft line. One attack roll, every target dodges separately; Weakened if it hits more than two targets. It can include you"]
      ] },
      { kind: "links", label: "Also", items: [link(E("mental-theory", "Concentration"), "Concentration"), link(E("mental-theory", "Alignment"), "Alignment"), link(E("mental-theory", "Dismissing Wonders"), "Dismissing Wonders")] }
    ], ["manifest", "wonder", "mode", "mental"])
  ];
}

/** The steps of making a character, in the order the New Character wizard takes them. */
function creationSteps() {
  return [
    { kind: "md", md: "Seven steps make a character. The New Character wizard takes them in this order and works out the numbers; each step names the chapter that explains it." },
    { kind: "steps", items: [
      step("Ancestry", "Pick the people your character was born to. It sets your **Size**, languages and lifespan, and gives you its own skill trees.", link(R("ch2-ancestry"), "Ch2 - Ancestry"), link(R("ch2-ancestry", "size-categories"), "Size Categories"), link("abc:rules", "The Ancestries")),
      step("Background", "Pick how your character was raised, from your Ancestry's list (Outsider lets you build your own). It gives **15 free points** of starting skill trees.", link(R("ch5-background-and-culture", "background"), "Background"), link("book:backgrounds", "The Backgrounds")),
      step("Skill Trees", "Choose an Archetype (Martial, Mental or Magic; one is plenty at first), then spend your **Skill Points** (15 in most campaigns). A tier costs its number, and a tree's tiers are bought in order.", link(R("ch3-archetypes"), "Ch3 - Archetypes"), link(R("ch4-skill-trees-groups"), "Ch4 - Skill Trees/Groups"), link(R("ch7-skill-points"), "Ch7 - Skill Points")),
      step("Stats", "Place your stat points (45 in most campaigns), one for one, among the nine stats.", link(R("ch6-stats"), "Ch6 - Stats")),
      step("Equipment", "Take your starting gear: a few common or uncommon pieces for your Archetype, as the GM allows.", link(R("ch9-equipment"), "Ch9 - Equipment"), link("book:part:equipment", "The Equipment chapters")),
      step("Culture", "Pick a Homeland and a Circle. They are roleplay only: your character's values, customs and ties.", link(R("ch5-background-and-culture", "culture"), "Culture"), link("book:cultures", "Homelands and Circles")),
      step("Finish", "Health Points, Pain Threshold, Energy and Movement come from what you chose; the sheet works them out.", link(R("ch8-finishing-your-character"), "Ch8 - Finishing Your Character"))
    ] }
  ];
}

/* ---------------- Building the book ---------------- */

/**
 * Lay the pages out as a book. `ctx` = { pages (Map, every page built so far), add(page) (adds one; book pages don't take names), sections }.
 * Returns { parts: [{ id, label, icon, page, flat, chapters: [{ key, label, page, items: [{ id } | { head }], home: [ids] }] }], where: Map(id → { part, chapter }), order: [ids] }.
 */
export function buildBook({ pages, add, sections = [] }) {
  for (const id of CUT) { const p = pages.get(id); if (p) p.cut = true; }
  const has = id => pages.has(id) && !pages.get(id).cut;
  const grouped = (section, group) => [...pages.values()].filter(p => p.section === section && p.group === group && p.listed !== false).map(p => p.id);
  const t0 = (treeId, { only = null, except = [] } = {}) => (TREES.find(t => t.id === treeId)?.tiers.find(x => x.tier === 0)?.entries ?? [])
    .filter(e => e.name && (!only || only.includes(e.name)) && !except.includes(e.name)).map(e => E(treeId, e.name));
  const withHeads = groups => groups.flatMap(([head, ids]) => (ids.length ? [{ head }, ...ids] : []));
  const parts = [];

  // --- Quick Reference
  for (const p of quickPages()) add(p);
  add({ id: "quick:index", title: "Quick Reference", section: "book", badge: "Quick reference", keywords: ["cheat sheet"], blocks: [{ kind: "md", md: "The rules you reach for in play, each on one page: numbered steps, the costs and the tables. Every line links to the full rule." }] });
  parts.push({ id: "quick", label: "Quick Reference", icon: "fa-solid fa-bolt", page: "quick:index", flat: true,
    chapters: [{ key: "quick", label: "Quick Reference", page: "quick:index", items: ["turn", "attack", "damage", "checks", "conditions", "moving", "force", "rest", "spell", "manifest"].map(k => `quick:${k}`) }] });

  // --- The Rules doc, in its own order: what comes before "Part One" is the Introduction; each "Part ..." heading starts a Part.
  const rules = RULE_DOCS.find(d => d.id === "rules"), equip = RULE_DOCS.find(d => d.id === "equipment");
  let part = { id: "intro", label: "Introduction", icon: "fa-solid fa-book-open", page: null, chapters: [] };
  let chapterNo = 0, partNo = 0;
  for (const ch of rules?.chapters ?? []) {
    const id = `doc:rules/${ch.id}`;
    if (/^part\b/i.test(ch.title) && !ch.sections.length) {
      if (part.chapters.length) parts.push(part);
      partNo++;
      part = { id: ch.id, label: ch.title, icon: partNo === 1 ? "fa-solid fa-user-plus" : "fa-solid fa-scale-balanced", page: id, chapters: [] };
      const p = pages.get(id);
      if (p) { p.badge = "Part"; p.partPage = true; if (partNo === 1) p.blocks = [...creationSteps(), ...p.blocks]; }
      continue;
    }
    chapterNo = Math.max(chapterNo, Number(/^Ch(\d+)/.exec(ch.title)?.[1]) || 0);
    const splice = SPLICE[ch.id] ?? {};
    const extra = list => (list ?? []).flatMap(([head, tree, o = {}]) => { const ids = (o.ids ?? t0(tree, o)).filter(has); return ids.length ? [{ head }, ...ids] : []; });
    const items = [];
    let spliced = false;
    for (const s of ch.sections) {
      const sid = `${id}/${s.id}`;
      if (!has(sid) || sid === LICENCE) continue;                          // the licence is an Appendix of its own
      if (spliced) items.push({ head: "" });                               // back to the chapter's own sections after a spliced-in group
      items.push(sid);
      const more = extra(splice[s.id]);
      items.push(...more);
      spliced = more.length > 0;
    }
    items.push(...extra(splice.$end));
    part.chapters.push({ key: ch.id, label: ch.title, page: id, items });
  }
  if (part.chapters.length) parts.push(part);
  const partLabel = name => `Part ${NUMBER_WORDS[partNo++] ?? partNo} - ${name}`;
  const chapterLabel = name => `Ch${++chapterNo} - ${name}`;
  /** A page the book makes for a chapter or a Part that has none of its own. */
  const opener = (id, title, badge, blocks = []) => { add({ id, title, section: "book", badge, blocks }); return id; };

  // --- Ancestry, Background and Culture
  {
    const label = partLabel("Ancestry, Background and Culture");
    const anc = Object.values(ANCESTRIES).filter(a => !a.bestiary).map(a => `abc:ancestry:${a.id}`);
    const ancTrees = TREES.filter(t => t.archetype === "ancestry" && !t.rulesOnly && !isBestiaryTree(t));
    const c1 = chapterLabel("Ancestries"), c2 = chapterLabel("Backgrounds"), c3 = chapterLabel("Cultures");
    const homes = new Map();
    for (const h of HOMELANDS) { const k = h.ancestry ? ANCESTRIES[h.ancestry]?.name ?? h.ancestry : "Shared"; homes.set(k, [...(homes.get(k) ?? []), `abc:homeland:${h.id}`]); }
    const shared = [...homes].filter(([k]) => k === "Shared"), own = [...homes].filter(([k]) => k !== "Shared");
    parts.push({ id: "abc", label, icon: "fa-solid fa-people-group", page: opener("book:part:abc", label, "Part"), chapters: [
      { key: "ancestries", label: c1, page: "abc:rules", home: ["archetype:ancestry", "tree:ancestry-abc-rules"],
        items: withHeads([["Ancestries", anc], ["Core trees", ancTrees.filter(t => t.core).map(t => `tree:${t.id}`)], ["Ancestry trees", ancTrees.filter(t => !t.core).map(t => `tree:${t.id}`)]]) },
      { key: "backgrounds", label: c2, page: opener("book:backgrounds", c2, "Chapter", [{ kind: "links", label: "The rule", items: [link(R("ch5-background-and-culture", "background"), "Background")] }]),
        items: Object.values(BACKGROUNDS).filter(b => !b.bestiary).map(b => `abc:background:${b.id}`) },
      { key: "cultures", label: c3, page: opener("book:cultures", c3, "Chapter", [{ kind: "links", label: "The rule", items: [link(R("ch5-background-and-culture", "culture"), "Culture")] }]),
        items: withHeads([...shared.map(([, ids]) => ["Shared Homelands", ids]), ...own.map(([k, ids]) => [`Homelands: ${k}`, ids]),
          ["Shared Circles", CIRCLES.filter(c => !c.background).map(c => `abc:circle:${c.id}`)],
          ["Circles by Background", CIRCLES.filter(c => c.background).map(c => `abc:circle:${c.id}`)]]) }
    ] });
  }

  // --- Skill Trees: one chapter for each Archetype, then the Generic Groups
  {
    const label = partLabel("Skill Trees");
    const chapters = [];
    for (const a of ARCHETYPES.filter(x => x.id !== "ancestry")) {
      const trees = TREES.filter(t => t.archetype === a.id);
      let items;
      if (a.id === "generic") items = withHeads(trees.filter(t => t.core).map(core => [core.name, trees.filter(t => t === core || (!t.core && coreFor(t) === core)).map(t => `tree:${t.id}`)]));
      else {
        const theory = trees.filter(t => t.theory).map(t => `tree:${t.id}`);
        const tiers = [...new Set(trees.filter(t => !t.theory).map(t => requiredTier(t) || t.requires || 0))].sort((x, y) => x - y);
        items = [...theory, ...(a.id === "mental" && pages.has("section:mental") ? ["section:mental"] : []),
          ...withHeads(tiers.map(n => [`Theory Tier ${n}`, trees.filter(t => !t.theory && (requiredTier(t) || t.requires || 0) === n).map(t => `tree:${t.id}`)]))];
      }
      chapters.push({ key: a.id, label: chapterLabel(a.id === "generic" ? "Generic Groups" : a.label), page: `archetype:${a.id}`, items });
    }
    parts.push({ id: "trees", label, icon: "fa-solid fa-sitemap", page: opener("book:part:trees", label, "Part"), chapters });
  }

  // --- Equipment: the Equipment doc's chapters
  if (equip) {
    const label = partLabel("Equipment");
    parts.push({ id: "equipment", label, icon: "fa-solid fa-shield-halved", page: opener("book:part:equipment", label, "Part", [{ kind: "links", label: "See also", items: [link(R("ch9-equipment"), "Ch9 - Equipment"), link("book:part:appendices", "The Appendices: every type, tag, material and item")] }]),
      chapters: equip.chapters.map(ch => ({ key: `equip-${ch.id}`, label: chapterLabel(ch.title), page: `doc:equipment/${ch.id}`, items: ch.sections.map(s => `doc:equipment/${ch.id}/${s.id}`) })) });
  }

  // --- The Bestiary (the GM's creatures)
  if (pages.has("abc:bestiary")) {
    const label = partLabel("Bestiary");
    parts.push({ id: "bestiary", label, icon: "fa-solid fa-dragon", gmOnly: true, page: opener("book:part:bestiary", label, "Part"), chapters: [
      { key: "bestiary", label: chapterLabel("Bestiary"), page: "abc:bestiary", home: ["tree:ancestry-bestiary-rules"], items: withHeads([
        ["Creatures", Object.values(ANCESTRIES).filter(a => a.bestiary).map(a => `abc:ancestry:${a.id}`)],
        ["Backgrounds", Object.values(BACKGROUNDS).filter(b => b.bestiary).map(b => `abc:background:${b.id}`)],
        ["Skill trees", TREES.filter(t => t.archetype === "ancestry" && !t.rulesOnly && isBestiaryTree(t)).map(t => `tree:${t.id}`)]]) }
    ] });
  }

  // --- Appendices: the reference lists
  {
    const label = "Appendices";
    const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    const list = [
      ["weapon-types", "Weapon Types", [[null, grouped("equipment", "Weapon types")]]],
      ["weapon-tags", "Weapon Tags", [[null, grouped("equipment", "Weapon tags")]]],
      ["materials", "Materials", [["Weapon materials", grouped("equipment", "Weapon materials")], ["Armor", grouped("equipment", "Armor")], ["Armor materials", grouped("equipment", "Armor materials")], ["Object densities", grouped("equipment", "Object densities")]]],
      ["foci", "Foci, Shrouds and Affixes", [["Foci", grouped("equipment", "Foci")], ["Shrouds", grouped("equipment", "Shrouds")], ["Affixes", grouped("equipment", "Affixes")]]],
      ["forms", "Icon Forms", [[null, grouped("equipment", "Icon Forms")]]],
      ["combos", "Combo Spells", [[null, grouped("magic", "Combo spells")]]],
      ["items", "Items", [[null, grouped("equipment", "Items")]]],
      ["numbers", "Stats, Sizes and Damage Types", [["Stats", grouped("basics", "Stats")], ["Sizes", grouped("basics", "Sizes")], ["Damage types", grouped("basics", "Damage types")]]],
      ["statuses", "Statuses and Conditions", [["Conditions", grouped("basics", "Conditions")], ["Statuses", grouped("statuses", "Statuses")]]]
    ];
    const chapters = [];
    for (const [key, name, groups] of list) {
      const full = groups.filter(([, ids]) => ids.length);
      if (!full.length) continue;
      const title = `Appendix ${letters[chapters.length]} - ${name}`;
      chapters.push({ key: `appendix-${key}`, label: title, page: opener(`appendix:${key}`, title, "Appendix"), items: full.length === 1 && !full[0][0] ? full[0][1] : withHeads(full.map(([h, ids]) => [h ?? name, ids])) });
    }
    if (pages.has(LICENCE)) chapters.push({ key: "appendix-licence", label: `Appendix ${letters[chapters.length]} - Licence`, page: LICENCE, items: [] });
    parts.push({ id: "appendices", label, icon: "fa-solid fa-table-list", page: opener("book:part:appendices", label, "Part"), chapters });
  }

  // --- Where everything is, and the reading order
  const where = new Map(), order = [];
  const place = (id, part, chapter) => { if (!where.has(id)) { where.set(id, { part, chapter }); order.push(id); } };
  for (const p of parts) {
    for (const ch of p.chapters) ch.items = ch.items.filter(i => i.head !== undefined || has(i)).map(i => (typeof i === "string" ? { id: i } : i));
    if (p.page) place(p.page, p, null);
    for (const ch of p.chapters) {
      if (ch.page && ch.page !== p.page) place(ch.page, p, ch);
      for (const i of ch.items) if (i.id) place(i.id, p, ch);
      for (const id of ch.home ?? []) if (pages.has(id) && !where.has(id)) where.set(id, { part: p, chapter: ch });
    }
  }
  // Anything a module's own section adds (or a page this layout doesn't know) still gets a place, at the end.
  const rest = new Map();
  for (const p of pages.values()) {
    if (where.has(p.id) || p.cut || !p.group || p.listed === false || p.section === "book") continue;
    const key = `${sections.find(s => s.id === p.section)?.label ?? p.section}: ${p.group}`;
    rest.set(key, [...(rest.get(key) ?? []), p.id]);
  }
  if (rest.size) {
    const more = { id: "more", label: "More", icon: "fa-solid fa-ellipsis", page: null, chapters: [...rest].map(([label, ids]) => ({ key: slug(label), label, page: null, items: ids.map(id => ({ id })) })) };
    parts.push(more);
    for (const ch of more.chapters) for (const i of ch.items) place(i.id, more, ch);
  }
  const items = parts.find(p => p.id === "appendices")?.chapters.find(c => c.key === "appendix-items");
  if (items) for (const p of pages.values()) if (p.id.startsWith("item:") && !where.has(p.id)) where.set(p.id, { part: parts.find(x => x.id === "appendices"), chapter: items });

  // --- Every chapter page lists its pages; a Part's page lists its chapters; the Contents lists them all.
  const title = id => pages.get(id)?.title ?? id;
  const tocOf = ch => {
    const groups = [];
    for (const i of ch.items) {
      if (i.head !== undefined) groups.push({ label: i.head, items: [] });
      else { if (!groups.length) groups.push({ label: "", items: [] }); groups.at(-1).items.push({ id: i.id, label: title(i.id) }); }
    }
    return groups.filter(g => g.items.length);
  };
  for (const p of parts) {
    for (const ch of p.chapters) {
      const page = ch.page && pages.get(ch.page);
      if (!page) continue;
      const appendix = /^Appendix /.test(ch.label);
      if (ch.page !== p.page) { page.badge = appendix ? "Appendix" : "Chapter"; page.chapterLabel = ch.label; }
      const groups = tocOf(ch);
      page.blocks = [...(page.blocks ?? []).filter(b => !b.toc), ...(groups.length ? [{ kind: "toc", label: p.flat ? "" : appendix ? "In this appendix" : "In this chapter", groups }] : [])];
    }
    const pp = p.page && pages.get(p.page);
    if (pp && !p.flat) pp.blocks = [...(pp.blocks ?? []).filter(b => !b.toc), { kind: "toc", label: "", groups: [{ label: "Chapters", items: p.chapters.filter(c => c.page).map(c => ({ id: c.page, label: c.label })) }] }];
  }
  add({ id: "book:contents", title: "Contents", section: "book", badge: "", blocks: [
    { kind: "md", md: "Flow State as this world plays it: the rules, every skill tree and ability, the equipment and the creatures." },
    { kind: "toc", label: "", groups: parts.map(p => ({ label: p.label, id: p.page, items: p.flat ? p.chapters.flatMap(c => c.items.filter(i => i.id).map(i => ({ id: i.id, label: title(i.id) })))
      : p.chapters.map(c => (c.page ? { id: c.page, label: c.label } : c.items.find(i => i.id) ? { id: c.items.find(i => i.id).id, label: c.label } : null)).filter(Boolean) })) }
  ] });
  return { parts, where, order };
}

/** A Bestiary creature's tree: every Ancestry it belongs to is a Bestiary one. */
function isBestiaryTree(t) {
  return !!t.ancestries?.length && t.ancestries.every(a => ANCESTRIES[a]?.bestiary);
}
