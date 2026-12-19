# Changelog

Newest first. Short notes; the rules as implemented are in `dev/AUTOMATION.md`.

**0.111.1:** A Light breath's Fast follow-up can be the breath again (it had to be a fist). After a fist it is still the other fist or the breath. With both hands full, a Drakenblood's Light breath now opens a Fast follow-up too.
- New or changed UI (for the designer): the follow-up labels are now "Fast follow-up: a fist or breath", "…: other fist or breath" and "…: breath".

**0.111.0:** A Drakenblood's breath is an Unarmed attack, and HP rises with Max HP.
- **Breath is an Unarmed attack:** the Unarmed attack's dialog has a **Made with** choice (your body, or your breath in a gland's element). A breath is ranged (15 ft), deals the gland's element, is a natural attack, needs no fist and can't grapple. Everything else is the Unarmed attack's: Twin Fang, Jab, Dragon Lash, Kick Out, Combo and Flow Like Water, Weaving, follow-ups and whatever else an Unarmed attack takes.
- **Follow-ups:** a Fast follow-up is made with something other than the first attack: the other fist, a fist after a breath, the breath after a fist (so one free fist is enough). A Solitary follow-up is made the way its first attack was.
- **The Breath rows** on the Action List open the Unarmed attack with the breath and the weight already picked. They work with both hands full.
- **HP rises with Max HP:** when a stat or Skill Point gain raises Max HP, current HP rises by the same amount. Not when Max HP falls, when lost Max HP is restored, or when the same change sets HP.
- New or changed UI (for the designer): the Unarmed attack dialog's **Made with** select (Drakenblood only), also inside a planned Fast follow-up's options; the Breath rows' detail text; follow-up labels "Fast follow-up: a fist", "…: breath", "…: other fist or breath"; the card title "Breath (Cold, Light)" and its note "Elemental Gland: made with your breath (ranged, 15 ft, Cold damage)".

**0.110.2:** Personal Well and Personal Repulsion now also work on Manifests, Breath and natural attacks: each has a Scaling Stat.
- **Manifests:** the Wonder's stat (Ponderance for a Dream, Snappence for a Nightmare). A Ward uses its Icon Form's type. A Mental attack that names no Wonder (a reflected strike, a Dismiss, Quicksand) uses the higher of the two.
- **A Mental Force** (Herald, Gust, Momentum, Uproot, the Fortune Table) that knocks a creature into another: the same stat.
- **Breath** (Drakenblood): Dexterity for a Light breath, Strength for a Heavy one.
- **The Bestiary's natural attacks** (Budding Gore, Black Jaws, Root Lash and the rest): the creature's Wonder's stat, as for its Wonder Power.
- Still without a Scaling Stat: Break Free, a Shield's Reflect and a Shroud's Rebuke.

**0.110.1:** Personal Well and Personal Repulsion now work on attacks that carry Force. Those attacks had no Scaling Stat in the code, so a field never touched them.
- **A creature knocked into another** (the Push button's *Into...* choice): the attack roll has the Scaling Stat of what made the Force: the Spell's (Force and its Combos, a Poison, Charm or Hex Combo's Force), the weapon's for a Knockback, a Push or a Shove.
- **Throw and Living Weapon:** Strength (their Force is 10 × Strength).
- **Bodyslam** (and Launch): Constitution, capped by the armor's Grade.
- Still without a Scaling Stat, so a field doesn't touch them: Manifests and Wards, a Mental Force (Gust, Momentum, Uproot, the Fortune Table), Breath, the Bestiary's natural attacks, Break Free, a Shield's Reflect and a Shroud's Rebuke.

**0.110.0:** A Hex Combo carries the other Core's part: what that Core adds, and its Mods on it, apply each time the Hex procs (a failed Build check), not when the Spell hits. A Ritual's Hex is permanent, so it applies them on every proc for as long as the Ritual lasts.
- **The Combo's own part** already did this (Force, Ignite, Energy loss, Stains, the die size penalty, the Arc attacks); it is now tested on a Ritual's Hex for every Combo.
- **Gravity's Mods** (Burden, Lighten, Personal Repulsion, Personal Well, Hold) on Force + Hex used to land once, on the hit. They now ride on the Hex: nothing on the hit, the Mod on each proc. A Mod that replaced the Force is applied doubled and the Hex applies no Force.
- **As a Ritual:** a Ritual of a Poison, Charm or Hex Combo with one of Gravity's Mods no longer settles the Mod on the target when the Ritual is complete (and then again on the free cast's hit). The free cast is the delivery: for a Hex, each proc applies the Mod as an ordinary application (Slow or Haste stacks that wear off as usual, a field or a Hold until the start of your next turn); for a Poison or Charm Combo the hit holds it until the Ritual ends, once.
- **Tier 2 Mods on what the Combo adds:** Ignition (three times the Ignite on a target with none; on one already burning the Ignite triggers after the proc, then burns out), Frostbite (its extra Energy loss on each proc, where it used to happen once on the hit), Chill (the Energy a proc removes is dealt as cold damage, Strengthened), Freeze (placed on each proc, not on the hit), Solidify (the proc's Stains are Solid), Catalyst (your Stains on them go off after each proc). Melt already worked. Damage a proc deals this way comes from the Hex, so it doesn't set off a Harm Hex.
- **Not carried** (unchanged: these Mods shape a Spell's own damage, and a Hex's damage is not changed by them): Bleed, Gash, Rend, Chop; Pierce, Setup, Weakpoint; Crush, Bash, Telegraph; Brand, Flare, Cook; Shatter; Electrify, Lightning Rod, Charge, Discharge. Beatdown stays on the hit (its own text).
- **Judgment calls:** "procs" is a failed Build check, as before: a passed check stops the damage and everything riding on it. The Mods use the stacks the Hex was cast with, like the Combo's part.
- **New or changed UI** (for the designer): the whispered Hex card has a new sentence, *Each time it procs it also applies: 60d10 Force, Burden.* (the Combo's part, then the Mods riding on it; a replacing Mod reads *Burden (in place of the Force, doubled)*). The proc card lists each Mod's result under the damage.

**0.109.4:** The Forge's item type tabs work again (Weapons, Armor, Foci...), in the Forge and when ordering from a shop. Their buttons used the action name `tab`, which Foundry's ApplicationV2 keeps for its own tab navigation, so the click never reached the Forge; the action is now `itemType`. A new harness (`forge-test.mjs`) clicks the tabs the way Foundry hands out clicks and fails if any window names an action `close`, `tab` or `toggleControls`.

**0.109.3:** Melt (Acid) covers its Stains: the Stains a Spell with Melt applies are counted as Melted (`conditions.melted`, on the creature, its armor or an item aimed at), and their damage to objects is Strengthened.
- **A Stain on a creature** ticks as before; whatever object soaks the tick (armor, a Shield, a Shroud) loses half as much again, and an NPC that is an object takes half as much again itself. The creature's own HP loss doesn't change.
- **A Stain on an object** (armor that soaked the hit, an item aimed at): the object takes half as much again from it each turn.
- **Mixed Stains:** when only some of a holder's Stains are Melted, that share of each tick is Strengthened (15 Melted of 30: a quarter more). Searing Stains' heat and Electric Stains' radiation count too; Electric Stains passed on keep their Melted count.
- **Catalyst:** the Stains it sets off are Strengthened against objects when the Spell has Melt, else by their Melted share.
- **Lingering Combos with Melt** (a Poison, Charm or Hex Combo): their damage is Strengthened against objects and their Stains are Melted, where before Melt did nothing for them.
- **Judgment calls:** Melted is a count beside the Stain stacks, not a Stain of its own, so it works with every kind (Solid, Searing, Frozen, Electric) and removing a kind removes its share. Feed's extra stacks on a Melt Spell are Melted too.
- **New or changed UI** (for the designer):
  - *Character sheet, Misc tab, Conditions:* a new number row under Electric Stain, **of them Melted** (with a tooltip); the *Objects:* hint adds "(8 Melted)" after an object's stacks.
  - *Chat:* a Stain line ends with "(Melted)" when the Spell had Melt; the End of Turn card says "30 Acid from Stain (Melted: Strengthened against objects)" or "(15 of it Melted: …)", and "Plate takes 12 from its own Ignite/Stain (Melt: +4)".

**0.109.2:** Rend (Striker) and Melt (Acid) work against an NPC that is an object: the damage that reaches it, its Cleave included, is Strengthened (Rend twice with Shred), after the Limits of whatever was in the way. The damage card's outcome says so ("Rend: Crate is an object, so the damage to it is Strengthened (30 → 45)"). Melt covers the spell's hit, as it does for armor. No other UI change.

**0.109.1:** Cleave works against an NPC that is an object (the Object tick, or a fixed dodge with the world setting on): the Cleave left after whatever is in the way (its armor, a Shield) lands on its HP, where before it was lost with "no object in the way". The damage card's Cleave note and outcome line say so; the Cleave tag's text lists it. No UI change beyond those two lines of card text.

**0.109.0:** Festival Tokens are items of their own, two new kinds, and what the campaign module asked for.
- **One item for each kind** (no dropdown): *Festival Token (Perception)*, *(Athletics)*, *(Deception)*, *(Persuasion)*, *(Stealth)*, *(Initiative)*, *(Courage)* (resisting Fear), *(Constitution)*, *(Strength)*, *(Attack)*, *(Damage)* and *(Protection)*, each with its own picture, text and catalog entry (`token.<kind>`), all in the `flowstate.consumables` pack (ids in `docs/PACK_IDS.md`). The unmarked *Festival Token* is still there (same catalog key and pack id): the first time it's used its holder picks what it is, and it becomes the token of that kind.
- **Tokens made the old way keep working:** a copy of the unmarked token with `checkType` set (how Edretnor makes its prizes) is linked to that kind's token as it loads; its own name and picture stay.
- **Two new kinds** (`TOKEN_CHECKS`): `damage`: a use puts one Strengthened stack on the holder's next damage roll (an attack, spell or Manifest that hits, an attack on an object, an untargeted attack). `protection`: a use puts one Weakened stack on the next damage the holder takes, whatever deals it (a card says so).
- **They work by themselves:** using a token (free) arms it; the next roll of its kind takes it without anyone doing anything, for all twelve kinds. `rollCheck` now also spends an Initiative token when initiative is rolled through it.
- **For modules:** `actions.rollAttackCheck` and `actions.rollStatCheck` return `{ result, message }` as `rollCheck` does (null if cancelled; an automatic success returns the die's maximum with `auto: true`).
- **Judgment calls:** the names are plain (the campaign gives its own: Bell Token, Anvil Token...). Tokens are prizes: shops don't order or randomly stock them (the entry's *Can be bought* is off; the GM can turn it on in the Forge). The Damage token is used by the next damage roll, not by damage that has no roll (a tick, Force). The Protection token is used by the next instance of damage, however small.
- **New or changed UI** (for the designer):
  - *Item sheet of a Festival Token:* the *Set to* dropdown is gone. In its place a bold line with a coin icon saying what a use does ("Advantage on your next Stealth check"), then *Uses left* and a hint.
  - *Character sheet, Equipment tab, Misc items:* a Festival Token's row shows what a use does and its uses ("2/3 uses", or "spent (a keepsake)"), and a **Use** button (coin icon) while it has uses.
  - *Action List, Items:* a token's row is its own name; the detail says what a use does and the uses left. The row that showed *Advantage ready* is now **Ready**, listing each thing armed ("Advantage on the next Stealth check · Strengthened on the next damage roll").
  - *Unmarked token, first use:* the dialog's dropdown lists the twelve tokens by name with what each does.
  - *Chat:* a token's use card says what it armed; a damage roll's stack list shows "+1 Festival Token"; a small *Festival Token* card says "The damage is Weakened (20 → 10)" when the Protection token is used.
  - *Forge and the consumables pack:* thirteen token entries, each with its own coin picture.

**0.108.2:** A player reads the Codex pages of a Bestiary creature they own (the user's ruling).
- **Their own creature only:** a player who owns a Bestiary creature (a bound Omen, an Omen at their side, a creature the GM handed them) reads that creature's page, its Background's page (Omen or Herald, whichever it has), its Ancestry's skill trees and every ability in them: in the contents, the search, previous / next and as links on its sheet and chat cards. The rest of the Bestiary (its rules page, the other Background, every other creature) stays the GM's. When the creature is no longer theirs (an Omen that goes free or hostile), the pages close again.
- **Judgment calls:** it goes by ownership of the actor, so any Bestiary creature a player owns counts, not only an Omen. An Omen of a Wonder with no written Wonderborn has no Bestiary pages to open.
- **New or changed UI** (for the designer): for such a player the contents show *Part Six - Bestiary* (not a link) with *Ch28 - Bestiary* (not a link) holding only their creature's pages under its *Creatures*, *Backgrounds* and *Skill trees* headings; no **GM only** tag for them.

**0.108.1:** The Codex's Bestiary is for the GM alone.
- **Players** no longer get *Part Six - Bestiary* (its rules page, every creature, the Bestiary Backgrounds, the creatures' skill trees and each of their abilities): it is left out of the contents, the Contents page, the search, previous / next and every link on other pages, `/codex <a creature>` searches instead of opening, and a link that still leads there (a journal, a sheet of a creature the player runs) opens a page that says *That page is for the GM.* The GM sees all of it without the eye button (that button still only shows what the world hides).
- **Judgment calls:** the *Pinned* and *Dormant* status pages stay readable (a player can see those on a token). Not a setting: say so if a world should be able to open the Bestiary to its players.
- **New or changed UI** (for the designer): a small **GM only** tag after the Bestiary's Part heading in the contents and after the title of each of its pages (the GM's view only); the line *That page is for the GM.* where a player would have seen the page.

**0.108.0:** The Codex is laid out as a book.
- **Contents:** a **Quick Reference** first, then the Rules doc's own Parts and chapters (Ch1 to Ch13, with the doc's numbers), then the other docs as further Parts: Ancestry, Background and Culture (Ch14 to Ch16), Skill Trees (Ch17 Martial, Ch18 Mental, Ch19 Magic, Ch20 Generic Groups), Equipment (Ch21 to Ch27), Bestiary (Ch28), and **Appendices A to J** (weapon types, tags, materials, Foci / Shrouds / Affixes, Icon Forms, Combo spells, items, stats / Sizes / damage types, statuses and conditions, the licence). No page id changed: every link, journal `@Codex[...]` and book icon still opens its page.
- **Quick Reference** (ten pages of numbered steps, costs and tables, every line linked to its rule): Your Turn, Attacking and Dodging, Dealing Damage, Checks, Conditions at a Glance, Moving, Force and Falling, Rest and Recovery, Casting a Spell, Manifesting a Wonder. It is a summary written from the docs (`module/codex-book.mjs`); the linked rule is the one that counts.
- **Numbered steps:** *Part One - Making Your Character* opens with the seven steps of making a character, in the New Character wizard's order.
- **Rules that moved to the Generic Groups** (initiative, surprise, HP, Pain Threshold, Energy, movement, terrain, senses, stealth, persuasion, fear...) are listed in the chapter that sums them up (Ch10, Ch11, Ch12), beside the doc's own sections.
- **Cut from the book** (not in the contents or the search; a direct link still opens them): Ch1's *SUDOOE*, *Why make this?*, *Foundry VTT* and *The Documents*; Ch9's *Non-Archetypal Equipment* (the doc calls it empty); Ch12's *Other Conditions* (a list of pointers to other docs, replaced by links to those rules). The list is `CUT` in `codex-book.mjs`.
- **New or changed UI** (for the designer):
  - *Codex window, left side:* the contents are now a book. Part headings (with an icon; most are links to the Part's page), under each a list of chapters: a chevron that opens and closes the chapter, the chapter's name (a link to its first page) and its page count. An open chapter lists its pages, with small upper-case headings between groups of pages (and a dotted rule where a group ends). The Quick Reference's ten pages are always in view at the top. The chapter and page being read are bold.
  - *Codex window, tools row:* a new **Contents** button (house icon) left of Back and Forward.
  - *Codex window, page:* a **trail** above the title (Contents > Part > chapter > tree); **previous / next** links under the page, in reading order; the page starts at its top when you change page. A chapter's first page shows the chapter's number as its title (its own name under it when that differs) and a *Chapter*, *Part* or *Appendix* badge.
  - *New page furniture:* **numbered steps** (a numbered disc, a bold title, text, then link chips), a **chapter list** (two columns of links under small headings; "In this chapter" / "In this appendix"), and tables whose last column links to the rule. The old "up to parent" line and the "Sections" chip list are gone (the trail and the chapter list replace them).
  - *Codex window, opening page:* the Contents (every Part, chapter and Appendix) instead of the welcome text; the hints about search and links sit under it.
  - *Search results:* each result says where it is (its chapter) when it has no subtitle of its own.
  - *For design work without Foundry:* `cd dev && node tools/codex-preview.mjs <folder>` writes the Codex window as static HTML pages (the real template, stylesheet and pages).

**0.107.0:** Objects, and shop work.
- **Objects:** an NPC can be ticked **Object** (a projectile, a dummy, a door): no Pain Threshold, never Unconscious or Prone, not a living target. A new world setting, *Fixed-dodge NPCs are objects* (off by default), makes every NPC with a fixed dodge one.
- **Shops:** a second way to price, the **Market formula** ((40 + 40 × Grade) × item type × material work × rarity; Affixes 40 × 5/10/20/40; ammunition 1 a round, sold in 20s). **Repairs** (a quarter of the price × the Durability lost). **Orders** from the catalog without stocking. A **Can be bought** flag on catalog entries and items. **Restock from a linked roll table**. `game.flowstate.shops` for modules (create, configure, stock, restock, price).
- **New or changed UI** (for the designer):
  - *NPC sheet, Main tab:* an **Object** tick beside Fixed dodge (GM). For an object the HP block reads "No Pain Threshold (object)" and "Destroyed" at 0 HP.
  - *System settings:* a new tick, **Fixed-dodge NPCs are objects**.
  - *Shop prices dialog:* wider (520 px). New **Prices are worked out** select (By rarity / By the Market formula) at the top, with the currency select under it; then two headed blocks, **By rarity** (the old fields) and **The Market formula** (18 number fields: base, per Grade, five item types, four rarities, the Affix base and its four rarities, ammunition a round, lot size).
  - *Shop sheet, For sale table:* a **Not for sale** tag on rows that are only on show; ammunition prices read "20 Shards for 20" and the quantity box steps by the lot; the GM gets a new tag / ban button on each row (for sale or on show only).
  - *Shop sheet, under the For sale table:* an **Order from the catalog** button with a line saying what the shop can order (only when it takes orders).
  - *Shop sheet, new section:* **Repairs at (shop)**: a table of the buyer's damaged items (picture, name, Durability, cost, a Repair button), only when the shop repairs.
  - *Shop sheet, GM block:* the World prices button says "(Market formula)" when that is on; three new blocks: **Repairs** (kinds, rarities, rate %), **Orders** (kinds, rarities, up to Grade) and **Stock from a roll table** (a drop hint; once linked, the table's name as a link, an unlink ×, a Rolls field and two buttons).
  - *Forge window:* opened from a shop's Order button it becomes an order list: a banner (shop, buyer, purse, Grade up to the shop's limit, a close ×), only the tabs and entries the shop can order, the shop's price in the Price column, and a cart button (with a quantity box for Misc items) on each row; the GM tools and dragging are off. Everywhere, entries that can't be bought get a **Not sold** tag; the entry editor has a new **Can be bought** tick.
  - *Item sheet, catalog block:* a **Can be bought** tick (GM).
  - *Chat:* whispered receipts for repairs and orders, and a line when something is on show only.

**0.106.6:** Flying can be set from the sheet: a Take off / Land button beside the speed and a free Action List row, for anything with wings or Lift (a Strigid or Noctua was stuck at its halved ground speed without the token's status menu). Max move in the Body block shows a winged creature's flying and ground speeds. A Ritual in the Active Effects list says who it is affecting.

**0.106.5:** Haste shows as speed: a creature moving twice or three times as fast shows that many feet for 1 AP, past its Size's maximum, instead of its usual speed with a "2× distance" note (Slow is still extra AP per move). Bulwark and Lattice keep their Durability whatever their Size.

**0.106.4:** A Ritual of Lighten, Burden, Personal Repulsion, Personal Well or Hold now works as ruled: once the Ritual is complete its effect is on the target with no attack roll, and it lingers until the Ritual ends. A Ritual's Haste or Slow stacks don't wear off and can't be removed any other way. (The Ritual only stored Force's two free casts, whose stacks wore off like any others.)

**0.106.3:** Two rulings and the reviewers' cleanup notes. Benediction keeps its Energy on a miss. Adaptive Skin counts the stacks consumed for the instance, as the doc has it (a second purchase carries on; an Enhanced one starts one stack ahead). A won coin flip against an Illusion Combo's fear makes the creature immune until the caster's next turn. Animate asks which item. Ricochet's range is border to border; an unpaid Momentum isn't used up; a Multi Foci says why it can't be cast through; rarities match whatever their capitals. Card wording fixes, dead code removed, and the test mocks now merge flags the way Foundry does.

**0.106.2:** Vigil, as ruled: its shielding is passive (you have it on attuning, no roll), it outlasts the end of a fight, and only a rest or attuning outside a fight makes it whole again. A used-up Vigil is no longer rebuilt at full by its next activation: the Ward recovers its 8, from nothing too.

**0.106.1:** The audit's lower-priority findings (the list is in `dev/AUTOMATION.md`, "Code audit"). In play: each token of an NPC keeps its own Momentum and Clockwork marks; Palisade goes by side; Immovable is asked before a flight's wall damage; a Summon stands on its caster's side; Benediction refunds once and only on a full miss; Adaptive Skin's bought reduction counts once and lasts; Quicksand restores every Burden; a Trance ability checks its Range; ancestry effects (Red Tide, Overclock, Zig-Zag...) end with the fight; the Reaction List shows Kinship Tenets; the wizard leaves out what the GM hid; two shops can't spend the same coin. Cones and lines are drawn as polygons on Foundry v13. The twelve test harnesses that only printed now check their results.

**0.106.0:** Rulings from the audit. A Melee or Ranged Manifest has one target (Enhanced Riptide two; an Area for more). Innate and Innate Mastery work for the Nightmare Wards too: the first Ward of each turn costs no RP and is Enhanced. Quickload on a Mark shot, Riposte, Blade Flurry or Palisade spends that attack's RP. Uproot and Crush are normal Force. Ignition applies double the damage dealt as Ignite when the Spell applies none of its own (and works on a held Flame and Flame + Frost). Guard and Bloodbond use up to one stack per instance of damage. Enhanced Vigil's recovery succeeds on its own.

**0.105.0:** Code audit: a full review of the code, with about a hundred fixes (the list is in `dev/AUTOMATION.md`, "Code audit"). The ones you'd notice in play: end-of-turn effects are judged by the turn that ended (Overexert's debt, Pace Yourself, Delta, Overclock, Red Tide, Pinned and others ended or paid out wrongly); Crunch's Controlled and Wild Swing give both effects; Summons no longer fall unconscious at their first damage; Delayed spells fire on anyone's turn; Cook, Electrify, Force + Flame and Catalyst count properly in a real world; players can trade at shops; initiative ties settle when a player rolls; Echo lasts to your next turn; saving the sheet no longer writes a raised Lift or sense back; Palisade triggers at the strike's real range. The GM relay now checks the requests that carried a player's data. Cleanup: dead code and CSS removed, the Combo list generator fixed, the bolded Mental numbers regenerated (Toll, Grind, Stasis).

**0.104.1:** The GM can lower Ancestry tree tiers bought with Skill Points (only the Background's free tiers stay locked).

**0.104.0:** The New Character wizard's Equipment step only offers what your stats can use: no Weapon without 10 Strength or Dexterity, no Armor without 10 Constitution, no Foci without 10 Reach or Grasp, no Shroud without 10 Build, no Icon without 10 Ponderance, Snappence or Willpower, no Affix without a Foci or Shroud (the Stat Bonus counts). A new **Potion** button spends an item pick on a free Lesser Health or Energy potion, as often as you like.

**0.103.3:** The New Character wizard's steps are reordered (from play): Ancestry, Background, Skill Trees, Stats, Equipment, Culture, Notes. The tutorial follows: "Which Archetype?" now comes with the Skill Trees, and the Stats step suggests the stats of the Archetype your trees are in. The GM's change of an existing character's ABCs still runs Ancestry, Background and Culture.

**0.103.2:** Living Metal Arm (Sworan): reshaping it into an open hand (Unarmed) frees that hand, so the Sworan holds things and two-hands weapons like anyone; as a Weapon, Foci or Icon Form it takes the hand (one other thing, one-handed).

**0.103.1:** Bestiary doc distances: Overgrowth (Growth T5) is a 10 ft aura; Quarry (Death T2) is lost while an ally of the Quarry is within 10 ft (and is tracked within 1,000 ft); Carrion Feast reaches 10 ft; a Split piece breaks away within 10 ft; Noonlight stops stealth in the Blazehart's bright light (its token's bright radius).

**0.103.0:** From the docs. **Bestiary:** four new Wonderborn: Death (the Carrion-Stalker: Culling Hook, Quarry, Carrion Feast, Carrion Flock, Funeral by Funeral), Light (the Blazehart: Burning Antlers, Noonlight's light and no stealth near it, Run Them Down, Sleepless, Solar Storm), Order (the Lawstone: Gavel, Edicts, Clockwork, the Unbroken Rule) and Chaos (the Smear: Unmaking Touch with a random damage type, Unfixed and the Pinned status, Split, Lost Names); Size 6 and 7 for rare creatures (one more Strengthen per Size past 5). **Rules doc:** Shielding (Shields, Ward shielding) now soaks first, before parrying weapons, and doesn't stack: you keep the higher; Temp HP always stacks. The Rules doc's new chapter layout is in the Codex.

**0.102.0:** NPCs need an Ancestry. The NPC wizard lists the Bestiary's creatures and (until they move into the Bestiary) the peoples; a people also needs a Background (its choices give its free trees) and a Culture, a Bestiary creature with Backgrounds needs one, and one without needs only its Ancestry. Foundry's Create Actor dialog no longer offers NPCs: they're made with the NPC wizard (shops, piles and characters as before).

**0.101.0:** The ABCs doc's Background rework: most Backgrounds now start with fewer, deeper trees (the Recruit, Novice, Hunter, Trader's Apprentice, Laborer, Urchin, Explorer and the rest); three new Backgrounds: **Hill Warden** (Halfling, Wildibit), **Waste Scavenger** (Drakenblood) and **Escaped Subject** (Smoblin). Every Ancestry has a usual height and weight: the New Character wizard's Notes step shows them beside the Height and (new) Weight fields, with a Random button for each that picks a value in the range (you can still type your own).

**0.100.2:** Ignition (Heat T2), from the Magic doc: when it triggers the Ignite on a target that already had some, the target then loses all of its Ignite stacks (a Searing Stain too), so a Multicast chain no longer triggers an ever-growing pile.

**0.100.1:** The Wasteling is an Ancestry card in the New Character wizard, with a pick for your original Ancestry. A Sworan's Living Metal Arm takes a hand: besides it they hold one thing, one-handed, and only the arm's Weapon can be two-handed. Thick Hide: no other Armor can be worn while it's grown out (Shrouds can), and it comes off only by shedding it.

**0.100.0:** The ABCs doc's new layout and Ancestries. Eight new Ancestries: **Namuh, Sworan, Wildibit, Myrthel, Dawn Elf, Noctua, Minotaur and Smoblin**, with the **Lakeborn, Strigid and Leporid** cores, and the **Wasteling** (a tick on the wizard's Ancestry step: the Wasteling core replaces your Ancestry's core). No ancestry tree requires another any more, and every tree's Tier 0 is free. The **Outsider** now spends its 15 points on any trees you could take. The new trees' abilities are automated: Bounding, Wings and flight, senses, the Living Metal Arm, Thick Hide, Accelerated Healing, Red Tide, Lashing Shadow, Shy of Pain, Blood Price, Overclock and the rest (the list is in AUTOMATION.md).

**0.99.2:** Stagnation's **Crush** is 12d8 downward Force again (it was 12d10 since 0.98.9), from the Mental doc; Stasis's two Crushes are 24d8.

**0.99.1:** Thrasher buffs from the Martial doc: **Grapple** (T1) now deals the attack's damage as normal as well as holding the target; **Windup** (T2) costs half the Scaling Stat min (rounded down) in Energy per use instead of the full min.

**0.99.0:** NPCs can have a **fixed dodge**: a switch and a number on the NPC sheet's Main tab, beside the Dodge die. While it's on, attacks against that NPC don't roll a dodge; they're answered at once against the number (a hit at or above it, a crit at double). Beatdown and Topple use it too.

**0.98.9:** Balance (from the focused sims): Acid's **Sticky** now needs Stain stacks equal to the target's HP regeneration (the Con, Will and Build minimums an 8 hour rest heals) instead of their Pain Threshold, which took hundreds of stacks; **Catalyst** costs 1 Threshold (was 2). Stagnation: **Toll** takes 3 Energy (was 2), **Grind** deals 1d12 (was 1d8), **Crush** is 12d10 downward Force (was 12d8); Stasis doubles the new numbers.

**0.98.8:** The attack dialog's Unarmed attack now defaults to the weight of your better stat: Heavy when Strength is higher, Light when Dexterity is (a tie keeps the fists' own weight). A Strength brawler no longer throws Light punches that roll no dice unless they change the pick.

**0.98.7:** Sim-found fix: when a Ruin Jinx or Reversal changed an attack roll's number, the attack stopped with an error ("Cannot set property total"), since a Foundry roll's total can't be written directly. It now goes through the same helper the Order and Chaos charges use. The test rolls now behave like Foundry's, so this can't slip past the tests again.

**0.98.6:** Sim-found fix: a creature with The Choking Green or Overgrowth (the Bestiary's ground auras) could get two aura regions, or log a "does not exist" error, when it moved twice in quick succession, since each move redrew the aura at the same time. The redraws now run one after another, and a duplicate left over from before is cleared.

**0.98.5:** Sim-found fix: Reflex (Snappence Arts) was offered on every attack nearby even when the character couldn't pay for it (no Energy left, or no Wonder its stat can Manifest), and a "yes" then failed; it's now only offered when it can be paid for.

**0.98.4:** Sim-found fix: an Area spell's region removed twice in the same moment (a turn start and a broken barrier) logged a "does not exist" error; a region that's already gone is now skipped.

**0.98.3:** Sim-found fix: the Manifest dialog (and Reflex, which opens it) started on the first Wonder you know even when its stat is under 10, so it couldn't be Manifested (a Snappence character with Life from the Novice Background). Such a Wonder is now listed but greyed out ("needs Ponderance 10"), and the dialog starts on one you can use. Dormant creatures leave the tracker the way downed ones do.

**0.98.2:** Visual audit fixes: the NPC wizard's Gear step's Add buttons were squashed onto two lines each (now a wrapping grid, as in the player wizard); the Skills tab's tree list is a little wider so long names ("Destruction (Nightmare)") aren't cut off beside the "can buy" mark; a Deck Foci's "isn't in your hand" now says it means the cards in your hand.

**0.98.1:** Visual audit fix: on a laptop screen (1366×768) the sheet tutorial's popups covered the part they were explaining; now the tour moves the sheet to the screen's edge and narrows the popup to sit beside it. The NPC wizard's Bestiary pick sets the 5:1 start (the form's old Sapience no longer overrides it), and Bestiary natural attacks run from the Action List again. A dev visual-audit script (`dev/sim/audit.mjs`) and the grand balance pass's generator (`dev/sim/grand.mjs`, `grand-report.mjs`).

**0.98.0:** The Bestiary (Flow State - Bestiary): the world's creatures as Ancestries, for the GM.
- **Wonderborn** Omens and Heralds of **Life** (Bloomrot / Thicket), **Dark** (Gloamhound / Candle-Noon) and **Growth** (Burgeon / Bubble): their trees (Wonderborn, Dreamborn / Nightmareborn, and their own) and the Omen / Herald Backgrounds, with Codex pages.
- **The NPC wizard** lists them: the Background sets the Size and the trees' tiers (free), adds the Wonderborn's Domain, its own natural Icon and its Patron, and starts it at 5:1.
- **Seed and Rend** build an Omen of Life, Dark or Growth from the Bestiary.
- **Automated:** the natural attacks (Budding Gore Infects), Pole-Bound for every Wonderborn, Recognition, Follow the Pole, Sustain, Portent, Allure / Dread as a fight starts, Bounty, Prey on Fear, Unwaking / Unrelenting, Regrowth, Sporing and Ripen / Seed on the 4th turn (then Dormant), Deathless, the Choking Green and Overgrowth auras, Pack Hunter, Drag Into the Dark (by the scene's lighting) and Rooted. A sheet's Misc tab has a GM field for the pole a creature serves.

**0.97.0:** Tutorials, after a player test.
- **The sheet tutorial names your own abilities:** your Combat rows, your Core Spells or Wonders, each of your other Action List groups (Generic, Ancestry, Items, a tree's abilities) with its rows and costs, your Checks, what can ask you in the Reaction List, and your trees with their tiers.
- **Codex links in the tutorial popups:** terms, stats, trees, spells and abilities are underlined links that open their Codex page (on top of the popup). The popups no longer freeze the whole screen: only the wizard or sheet behind them is blocked.
- **Fix:** finishing the character tutorial with no GM connected said "Your character is ready!" though nothing was made; now the wizard stays open after the "A GM must be connected" warning.

**0.96.0:** The character sheet tutorial (tutorial part 2). Saying yes at the end of the character tutorial, or picking **Sheet tutorial** from a character sheet's ⋮ menu, starts a guided tour of the sheet: it switches to each tab, outlines the part it's explaining in gold, and explains it in a popup (Back / Next / End tour; the sheet is locked while it runs). It covers every tab (stats and checks, Energy and HP, Skill Points and trees, equipment, the Action and Reaction Lists, Misc, Notes) and then walks through a first turn: AP and RP, targeting and attacking, the chat cards, being attacked and dodging, moving and ending the turn. It's tailored to the character: Martial characters hear about their weapons and armor, Magic ones about Foci, Shrouds and Cast Spell, Mental ones about Icons and Manifest, with a reminder when a weapon or Foci isn't in hand or armor isn't on.

**0.95.0:** New Character wizard rework.
- **Background cards** drop the text list of trees (the chips show them) and lay the trees out in labelled rows: the fixed trees, then one row per "Pick one" choice, spaced so the options don't wrap into each other. The picked Background's choices are made right on its card (a circle beside each option or focus; a mark on each row still to pick); the separate "your choices" and "Free trees" section below the cards is gone, and an Outsider's Ancestry points sit inside its card.
- **Stats:** the "New to Flow State?" box is gone (the tutorial explains it).
- **Tutorial prompt:** a plain Yes / No every time (no "ask me again" box, nothing that stops it asking; the GM's world setting still turns it off). The wizard's menu (⋮) has **Start over with the tutorial**.

**0.94.1:** Live-test fix (New Character): a Background with choices no longer shows "spend 6 points on your Ancestry's trees" before its choices are picked (an unpicked choice isn't unplaced points), and Ancestry points spent before the picks no longer count as free trees once the picks fill the 15. The tutorial's choices popup no longer mentions those phantom points.

**0.94.0:** The character tutorial (part 1: character creation).
- **New Character asks** whether you'd like the tutorial. No (with "Ask me again next time" unticked, the default) stops asking you; your own setting brings it back, and the GM's world setting turns the offer off for everyone.
- **The tutorial** is the same wizard, railroaded: popups over it explain every step in plain language (Ancestry, Background and its choices, Culture, each stat and the three Archetypes, skill trees, equipment, notes), a bar says what to do next, Next is refused until a step is done and then locks it in, and there's no going back. It suggests one Archetype (the one your Background gives, else where your stats went), opens the skill list on it, and marks the equipment that fits your stats and trees with ★. Finishing offers the character sheet tutorial (coming next).
- **The wizard:** picking an Ancestry, Background, Homeland or Circle hides the other cards; picking it again (or Change) shows the list again.

**0.93.0:** The wizard's Equipment step: each piece shows its numbers as a grid (damage, AP, scaling, range, Durability, Limit, speed, stealth, casting form and cost, Free Affixes, Ward...), its rarity, Codex links for its type and material, and what its material, type, Form or Affix does (an Affix shows both forms, the attuned one marked). The add buttons are a wrapping grid (Weapon, Armor, Foci, Shroud, Icon, Affix, Named item) instead of a squashed row.

**0.92.0:** The New Character wizard shows every tree before you pick: on the Ancestry and Background steps each tree a card names (Ancestry trees, Generic Groups, Martial/Magic/Mental, "one of" choices and focus trees) is a chip that opens its tiers under the card, like the Skill Trees step (the tiers you'd get are highlighted). The Background's Ancestry-point rows open the same way.

**0.91.1:** Fixes from the live test of the new content.
- **Emerald** reads the scene's Environment: a Lush biome counts (the old Scene Configuration checkbox is folded into the Environment tool; a scene that had it opens as Lush). Its Shroud side was doubling or halving the Limit twice (×4/÷4); now once.
- **Shadow Spirit:** the spirit's moves are paid by its body (they were charged to the spirit token, so they cost nothing).
- **Underfoot / Neutral Party:** the button leaves the attack card once used, and the card shows the re-rolled attack.
- Searing Zeal and Elemental Mastery are named in the damage card's stacks; Grudgebearer's card says who is Strengthened against whom.

**0.91.0:** ABCs part 2: the ancestry abilities, and Environments.
- **Action List (Ancestry group):** Shed the Heat, Acclimated, Territorial, Lucky (and Charmed Life), Good Spirits, Duelist, Topple, Overgrowth, Ward of the Hold, Elemental Wings, Mob Rule, Shadow Spirit (a spirit token you move and cast Spells from) and Transference, the Drakenblood breath attack (ranged 15 ft, the gland's element, fists free) and Elemental Diversity. Every other active ancestry ability pays its cost and posts its text.
- **In the exchange:** Small Target, Home Ground, Mob Rule (attack Advantage); Mindful of Fragility, Awakened Scales, Underdog (dodge Advantage); Underfoot and Neutral Party (buttons on the attack card: the attack is re-rolled, the lower stands); Unlucky (and Jinx) and Indomitable after the dodge; Searing Zeal and Elemental Mastery as damage is rolled; Grudgebearer.
- **Damage:** Elemental Ward, Flamekin, Curse-Hardened, Ward of the Hold and Spirit Shell Weaken it; Lingering Spirit leaves you at 1 HP once per rest; Elemental Absorption; Immovable ignores Force or being knocked Prone.
- **Passives:** Keen Instincts, Quick Feet, Big Gear, Slip Through, Unassuming, Territorial (no Surprise, perception Advantage), Unbowed, Magic Boost (a Cast Spell option), Wild Heart and your own Overgrowth (no terrain cost).
- **Environments** (Generic Groups, a GM option in the Flow State scene controls): a scene's biome (Extreme: Athletics Disadvantage, half rest outside Shelter) and Hazard (a tenth of Max HP an hour outside Shelter), Shelter regions, and "an hour passes". Acclimated, Hardy Constitution and Endless Adaptation use them.
- New reaction switches for the popups (Unlucky, Indomitable, Immovable, Grudgebearer, Spirit Shell, Searing Zeal, Elemental Mastery, Elemental Absorption).

**0.90.0:** Ancestry, Background and Culture (Flow State - ABCs), part 1:
- **Ancestry trees:** the Wusonian core (free Tier 0), Commonkin and Bestial, Smallfolk, and each Ancestry's own trees, open only to their Ancestries. Ancestry trees can't be lowered.
- **Backgrounds** give 15 free points of starting trees (with their choices, foci and each Ancestry's differences; the Outsider spends them on the Ancestry's trees). Free tiers unlock trees and count for requirements, not for Skill Points.
- **The New Character wizard** is now Ancestry → Background → Culture (Homeland and Circle) → Stats → Skill Trees → Equipment → Notes (name, portrait, and optional details). Starting stat points default to 45 (15 Skill Points) plus the Background's 15.
- The sheet's Notes tab shows the ABCs and details; the GM can change them (the free trees are worked out again). The creature wizard has an optional Ancestry and a Sapience pick (3:1, 5:1, 10:1).
- **Movement:** you can't move through a hostile creature's space (Generic Groups); Slip Through (Smallfolk) passes creatures a Size or more larger. Players are stopped; the GM only in combat.
- The Codex has the ABC rules, every Ancestry, Background, Homeland and Circle. The ancestry abilities themselves come in part 2.

**0.89.0:** Consumables and content support:
- **Potions:** Lesser, regular and Greater Health (½, 1, 2 × an 8 hour rest's healing) and Energy (½, 1, 2 × max Energy as **bonus Energy**: it can go past your maximum, is spent first, and lasts 1 minute or 10 rounds). One potion per rest. 1 AP to drink, or to give one to a creature within reach. They're in the Action List's new **Items** group.
- **Festival Token:** 3 uses, each Advantage on your next roll of the kind it's set to (Spot, Athletics, Deception, Persuasion, Stealth, Initiative, resisting Fear, Constitution or Strength checks, attack rolls); a keepsake at 0.
- **Infected** status: lasts a day; heat damage clears it.
- **Starting purse:** each currency has a starting amount (Settings → Currencies) that new characters start with.
- **Compendium packs** with ids that never change: Consumables, and Starting Gear (every Common item at Grade 3). `docs/SCHEMA.md` describes the system's data for content builders; `docs/PACK_IDS.md` lists the pack UUIDs.

**0.88.2:** Areas are Regions now (Foundry v14 merged Measured Templates into Regions, and the old API goes away in v16): placing one uses Foundry's own Region placement (it follows the mouse, Ctrl/Shift + wheel turns it, click to place, Esc to cancel). Emplace barriers, anti-magic fields and clearing work on them, as on areas placed before. Fixed: a line Area's width was read back in pixels, so it could catch creatures well off the line. No more v14 deprecation warnings from the system.

**0.88.1:** The character and creature wizards list each Generic Group as its own choice (as the Skills tab does). Turns the tracker jumps over are no longer processed (the surprise round's waiting creatures kept their Surprised status removed and got RP before). Tier 0 rules (Energy, Climbing) no longer get Use rows. Stall's card shows the right new initiative.

**0.88.0:** Generic Groups, part 4:
- **Surprise round:** beginning a combat with anyone Surprised (or after a Sneak Attack outside combat) asks who was unaware, offers Vigilance, and picks each side's opener. Only the openers act in round 0 (the tracker shows it), the Surprised have no RP until their first turn, and RP refills for everyone else when round 1 starts. A Sneak Attack's AP come out of its opener's turn; Poised can move with RP.
- **Load:** too much Load stops a token from moving; Encumbered can't Jump or Leap; Overburdened can't Dash, Leap or Scramble. Equipment bigger than you can't be used (Heavy Lifter: one Size larger, at Disadvantage). Jump (and Running Start) is in the Action List. The Size picker lists Usual first.
- **Natural items** have their creature's usual Size built in (no picker, no Load).

**0.87.0:** Generic Groups, part 3: Feint (the target's next dodge has Disadvantage), Exploit Opening, Stall and Siphon (offered when you hit), Grit (rerolls Constitution/Willpower/Build checks), Kip Up, Breakfall and Brace. Taunt's contest uses each side's attack die, ties to the taunter. The rules as implemented are in `dev/AUTOMATION.md` (Generic Groups).

**0.86.0:** Generic Groups, part 2 (the rules and the abilities that change a fight):
- **Non Stat Checks:** Stealth, Perception (Spot), Persuasion, Deception, counter checks and Athletics roll the plain attack die (d your total Skill Points), not a d100. Pick the GM's static target (Easy 5 … Legendary 60) or target one creature to contest it: the card has a button for its player to roll the other side, and the acting side wins ties. Persuade/Deceive ask the target's attitude (neutral counters with Advantage; hostile can't be persuaded). The Tier 3 rerolls (Focus, Still Breath, Rephrase, Double Down, Hold Firm) and Push Through are offered after the roll.
- **Initiative** is the same die: Alacrity is asked first, ties are rerolled (Poised wins them), Delay is in the Action List, and a Surprised status gives no RP until your first turn (Collected keeps it). Tempo's Rebound, Quickening, Seize and Surge are in the Action List.
- **Stealth:** Start/Stop Stealthing (Fade outside your turn). A Stealthing attacker attacks from half stealth against targets that haven't spotted it (full outside combat, or with Blindside); a won Spot or Glimpse spots it. Lift, Pick, Glimpse and Vigilance are automated.
- **Energy outside combat** stays full, except in a tense scene (the GM's new scene-control toggle, with a "turn passes" button).
- **Equipment Size and Load:** weapons, armor, Foci and Shrouds have a Size (by default one below their user): each Size above 2 is a Strengthened stack on their damage, Durability, Limit and a Foci's spells. Load and Encumbrance are on the Equipment tab (Encumbered +1 AP a move; too much and you can't move). Only Unarmed and natural attacks take the creature's own Size now.
- **Passives:** Ghost Step, Sure Footing, Scramble, Shake It Off, Thick Skin, Catch Your Breath, Pace Yourself, Inexhaustible, Overexert, Adrenaline Rush, Fight Through It, Brave, Iron Will, Face Your Fear, Rallying Cry, First Aid and Patch Up work. Every other active Generic ability has an Action List row that pays its cost and posts what it does.

**0.85.0:** Generic Groups (the new Flow State - Generic Groups doc), part 1:
- **Skill trees:** the eight Groups (Perception, Stealth, Initiative, Persuasion, Deception, Endurance, Athletics, Resolve) and their 33 trees are on the Skills tab and in the Codex. Each Group's Core tree has a free Tier 0 and opens its own trees; Sight, Hearing and Smell need Perception 1, 3 or 5 by your base sense.
- **Rules doc:** Stealth, Senses, Persuasion/Deception, Rest, HP, Pain Threshold, Energy, Movement, terrain, Jumping and Fear moved to the Generic Groups' Tier 0s; the Codex links there now.
- **Martial:** Strength T1 is Shove (a Push is 10 × Strength); Dexterity T1 is Quick Change (moved from T3) and T3 is Quick Draw (the first Quick Change each turn is free). Intimidate and Fast Lips are gone.

**0.84.0:** Mental doc updates: Bloom gives 20 × Power temp HP (was 50; still stacks), and Herald's Force loses a quarter of the target's current HP (was half).

**0.83.2:** Arcane against a creature that isn't fully Magical: its Shroud and Shields (fully magical) take the hit at full strength, and only what gets past them is Weakened.

**0.83.1:** Shrouds: the Equipment doc's table now lists the doubled Durability and Limit (Bastion 100 / 20...), and the scaling is back to the usual base × Build ÷ 10. Same numbers in play.

**0.83.0:** Magic vs Martial balance (Equipment and Magic docs):
- **Light Assault:** rolls d12s and reloads every 2 shots.
- **Strike:** 2d8 arcane, and Ranged instead of Targeted.
- **Shrouds:** twice their listed Durability and Limit per 10 Build.
- **Build Arcana's Reactive:** also works on your own attuned Shroud.
- The hidden balance test setting is gone.

**0.82.0:** Doc updates (Mental, Rules, Equipment).
- **Supernatural damage:** it passes through anything not made against it, except Temp HP, shielding, Shrouds and Wards. Shrouds and Shields now reduce it, which they didn't before.
- **Supernatural instead of health loss:** Wither, Mortal Coil (its Temp HP is the damage dealt), Drown, Toll, Windfall, Forfeit and the Fortune/Ruin Table rows.
- **Charges:** several of one name can be stored, at most one used per trigger; Premonition charges now stack.
- **Mental tree tiers moved:** Adaptation and Perfection to T3, Earth and Sea to T4, Fortune and Ruin to T5.
- **Ruin's Bands inverted:** half or higher fizzles, under one half 2 Strengthened, under one quarter 4. Gild costs your SNA min and gives Disadvantage; Jinx is 1d12.
- **Force:** Herald is 10d8 Force, less half the target's current HP. Gust, Momentum and Fortune Table 51–53 are 12d8 normal Force; 54–56 moves 5 ft.
- **Smaller changes:** Growth's Flourish option is now Thorn, and Seed no longer needs a Trance.

**0.81.2:** A hidden world setting for balance variants under test in the combat sim (Assault, Strike, Shrouds; off by default: the rules are unchanged).

**0.81.1:** A Bash that breaks through an object's Limit on a woven hit lets the woven spell's part through that object too (one hit; no second Bash bonus).

**0.81.0:** Weaving now joins the woven spell to the weapon hit (Magic doc): one attack roll, and the spell's damage lands as its own part of the hit (its own type, the attack's stacks and crit) sharing one Limit with the weapon's part; its riders (Bleed, Ignite...) apply on a hit; only the main attack weaves. New: **Fused Foci** (Equipment doc). On the Foci's sheet, an attuned Foci can be fused into one of your weapons (a 1 hour Ritual, not in combat): one hand holds both, the Foci casts while the weapon is held, the weapon gains the Foci's Durability and Limit (and Zircon), and it can't be dropped, disarmed or thrown. Unattuning separates them. The prototype test hook is gone.

**0.80.4:** A test hook for the combat sim: a woven spell's damage can be queued to join the next weapon hit (a prototype under test; nothing in play uses it).

**0.80.3:** Removed the hidden Venomancy test setting (Poison stays as written).

**0.80.2:** Summons are fully Magical (made of Spirit): Arcane damage isn't Weakened against them and Strike has Advantage. Animations stay non-Magical. Neither is a living target: Restore, Cut's living die and Mental's living-target checks skip both (they used to treat any non-Magical creature as living).

**0.80.1:** A hidden world setting for Venomancy variants under test in the combat sim (off by default: the rules are unchanged).

**0.80.0:** From the updated Magic doc: an Animation's Size is capped by its Threshold, as a Summon's is (Size 3 needs Threshold 5, Size 4 needs 10, no Size 5). A big pile no longer makes a low-Threshold Animation huge (the sim's Stone Animations reached 2,500 HP).

**0.79.6:** Renewal (Life) and the Fortune Table's heals use Restore's window: on the caster's own turn it reaches back to their previous turn, and health already given back in the window (by Restore or Renewal) counts against it.

**0.79.5:** Restore's window: cast on your own turn, "since the start of your last turn" reaches back to the start of your previous turn (never before the fight began); between your turns it starts at your latest one. Health Restore already gave back counts against the window, so several casts can't heal more than was lost.

**0.79.4:** From the updated Martial doc: Impale (Reach T5) works after any direct damage from a Reach weapon; it no longer needs more than half the target's Pain Threshold.

**0.79.3:** A hidden world setting for the Pain Threshold divisor (the rule stays half of max HP), so the combat sim can compare values on the same code.

**0.79.2:** An attack dialog that planned a follow-up now remembers its picks too (the follow-up's fields broke the save).

**0.79.1:** Auto-Dodge and Auto-Limber run on exactly one client (the character's first connected player, else the active GM). With two GMs connected, both used to answer, so a GM's creature dodged twice and paid for Shift twice.

**0.79.0:** From the updated Rules doc: the Pain Threshold is half of max HP (was a quarter), so creatures fall unconscious after losing half their HP and fights end sooner. Everything measured against it moves with it: Impale needs more than a quarter of max HP in direct damage, and Slow/Haste stacks need twice as many to change movement.

**0.78.0:** Fewer clicks. Dialogs remember what you picked last time (attacks per weapon, "attack as", Knockback direction, the empty-gun choice), and an empty gun with only Quickload reloads without asking. An attack's dialog can plan its follow-up (Solitary or Fast, with its own options): it's made on its own once the exchange is resolved, with no card. New in the Reaction List's **Automation** group: **Auto-Dodge** (dodges for you, trying the reactions you pick first when they're affordable), **Auto-Limber**, and **Keep up** for Berserk, Proper Stance, Quicken and Smashing. The start-of-turn card now comes every turn for player characters and collects the turn's start: Energy regained, Careful Steps, what ended, what was kept up and what couldn't be. Twist, Impale and Redirect buttons can be switched off.

**0.77.1:** The start-of-turn card offers Smashing (it was left off: the card checked "only on your own turn" before the turn had begun).

**0.77.0:** From the updated docs: Smash (Weighted T4) is now **Smashing**, a start-of-turn ability (2 × Scaling Stat min Energy; the turn card and the Action List's Weighted Weapons group). Until your next turn, each Strengthened stack on a Weighted attack adds half the base Knockback to it; Weakened never takes it below the baseline. Light Blast weapons are Area, Pierce, Cleave (Pepper is gone).

**0.76.1:** From the updated docs: Light Blast weapons are Area, Pierce, Pepper (no longer Cleave), and Smash (Weighted T4) costs Energy equal to your Scaling Stat min (was half). An Area attack with Pepper gives every target it hits all the shots.

**0.76.0:** Two-handed weapons follow the updated Equipment doc: two hands give the damage one stack of Strengthened instead of doubling it (Knockback, Cleave, Pierce and Bash still double). Titan Weapon (Bladed T4): Remise costs twice the Energy with a two-handed Heavy Bladed weapon.

**0.75.19:** Quickload (Rapid and Assault T1) works on a free follow-up: when an empty gun's Fast or Solitary follow-up comes up, you can give it up to reload instantly at no cost, instead of the follow-up failing with "needs to be reloaded".

**0.75.18:** A Fast or Solitary follow-up made with Pinpoint Accuracy no longer says "— Disadvantage" on its card (Pinpoint had already taken the Disadvantage away; only the label was wrong). Found by the combat sim.

**0.75.17:** Ally help no longer offers "Shield Toss to guard" to an ally without the 2 RP it costs (picking it could only fail). Found by the combat sim.

**0.75.16:** Turning a status off can't fail any more when two things remove it at once (a Limber used up by a roll as the turn start clears it): the second removal waits for the first instead of erroring with "ActiveEffect … does not exist". Found by the combat sim.

**0.75.15:** Range and placement read where a token is, not where its move animation has got to. Right after Knockback (or any animated move), and for as long as a window stays minimized, a creature flown 60 ft away still counted as being next to its attacker, so melee attacks reached it. Distances, Knockback directions, areas, landing spots, Palisade, auras and tile checks now use the stored position.

**0.75.14:** Areas leave the caster out: a radius around you, or a cone or line starting at you, no longer targets you. Tick the new **Include yourself** box in the shape picker to be in it (the docs: "This Area can include yourself if desired").

**0.75.13:** Terrain regions are detected again in Foundry v14 (its region point test takes the elevation inside the point), so rough and difficult terrain raise movement costs on v14.

**0.75.12:** Movement: a step costs the worst terrain it passes through. Before, it cost whatever terrain the token stood in when the step was paid, so walking through a patch of difficult terrain and out again within one step cost no extra.

**0.75.11:** A Chant reroll of a Fortune Manifest reads as a hit or a miss, not "Critical Hit" (Fortune can't crit; its band decides).

**0.75.10:** Fixes from live testing in Foundry: placing an Area (Area Manifests and spells, barriers) failed at the "place the area" step since 0.75.7; dragging a creature you grapple now pulls it along (it never followed); a dismissed Omen or an expiring Summon leaves the combat tracker instead of staying as an empty combatant; Flourish's dice show as their own roll on the damage card, not a second shot; shielding named with its amount ("Aegis (60 shielding)") shows what is left.

**0.75.9:** A pass over scaled numbers and layout. Skills tab: a Wonder's Tenet shows its numbers for your Icon's Tenet multiplier (as printed if it isn't your active Tenet), not Wonder Power. Magic Theory's text no longer shows a raw Google Docs link. Readability: dialog checkboxes are visible again on the option cards, the Action List and Reaction List descriptions are brighter, the weapon sheet's Extra types wrap without splitting "Rapid (ranged)", the New Character wizard's Stats columns fit the window, the Codex's page badge isn't clipped, and a Mode's options (Cultivate's Flourish and Thrift) are listed under its text in the Codex.

**0.75.8:** Fix: Chant now works with Fortune. A Fortune Manifest that misses under one half (the self-hit band) asks about Chant before the self hit: a reroll that hits lands on the target by its own band; declining, or a reroll that misses, leaves the self hit to apply. Every Chant reroll of a Fortune Manifest lands by Fortune's Bands (it could crit before).

**0.75.7:** Easier-to-read popups: every option in the system's dialogs is a card of its own (a field's label beside its control, a checkbox's description under its name; a ticked option is highlighted), and the Manifest and Ward dialogs have section headings (Mode, Options, the Mode's own choices such as Parlay and Double Down, What it does). Skills tab: the tree list and the tree scroll on their own, so the list always fits the sheet.

**0.75.6:** Fix: Enhanced Providence's "which result" pick (and the other picks a Mental user makes while a Manifest resolves: Calamity, Illuminate/Eclipse's ally or enemy, Sapling, Fortune/Ruin Table choices) is asked of that character's player, not whoever answered the attack.

**0.75.5:** Wards: a Dream Form's Ward (the AP ones) can no longer be Burst; the Ward dialog's Burst box is gone.

**0.75.4:** Icons: the Tenet text on an Icon's sheet has its bolded numbers worked out for the Icon's Tenet multiplier (shown beside it), and the Equipment tab's Icons table shows the multiplier with the scaled text on hover.

**0.75.3:** Skills tab: the notes under the tree list (how many more trees open later, Generic coming soon) are gone.

**0.75.2:** Skills tab: each group of the tree list (Pinned, Your trees, and each Archetype's "can start") collapses with a click on its heading, and shows how many trees it holds. The sheet remembers which are collapsed, per character; searching opens them all.

**0.75.1:** A character can have several Omens, up to their Concentration cap (each is one Concentration). Channel asks which Omen to Manifest from, Unbind and Rebind have a row per Omen, and Kinship gives the Tenet of every Omen within 30 ft (your own selected Tenet triggers once more a round per Omen sharing it).

**0.75.0:** **Esoteric Arts (Mental T5) and natural items.** Seed an Omen of a Tier 5 Wonder (an NPC of its own, bound to you as a Concentration, its own natural Icon); Pole-Bound (Strengthened against its paired Wonder), Bond (dismissing it, an unwilling or lost Omen, anger, rebinding), Channel (Manifest from its position), Unbind (its full stats until your next turn), Kinship (its Tenet as well as yours, or yours twice a round) and Rend (summon one at once and try to bind it). **Natural** weapons, armor, Foci, Shrouds, Affixes and Icons have no Grade: they scale with their stat uncapped, and can't be dropped, sold or regraded.

**0.74.0:** **Growth and Stagnation, the two new Mental trees.** Growth (Dream): Cultivate gives Growth stacks that the target spends on its actions (a popup as an action pays its AP/RP, or armed from the Action List): Flourish, Thrift, Pierce, Feed, Graft, Bark, Uproot and Offshoot, Full Bloom at three options, and the Sapling Tenet. Stagnation (Nightmare): Mire turns AP/RP spent on Mired action types into shared Stagnation stacks that set off Toll, Silt, Grind, Wane, Crush and Stasis as they build, and the Moss Tenet. Both are in the Codex; a Mode's sub-points no longer show twice there.

**0.73.0:** **Shops can regrade.** The GM picks which kinds and rarities of item a shop works on (none by default), a surcharge and the highest Grade it works to; players then raise the Grade of items they own from the shop's Regrade list, paying the per-Grade price for each Grade gained plus the surcharge. Grades only go up.

**0.72.0:** **Skills tab: a tree list instead of two dropdowns.** The trees sit in a list beside the one shown: pinned trees first (pin any tree from its header), then the trees you have points in, then the ones you could start, by Archetype. A green arrow marks a tree whose next tier you can buy now, a filter box finds a tree by name, locked trees are counted, and the tab remembers the last tree you looked at.

**0.71.3:** **Codex pages, laid out for reading.** Each page says what it is (a badge: Core Spell, Mode, Ability, Weapon type, Status...). Facts sit in a stat block (tree, tier, Energy, Threshold, attack); the text drops what the block already says (the spell's Threshold line, the Energy cost). Enhanced, Ritual, Combo bonus and Illusion Combo parts get their own boxes; dice, AP/RP costs and a Mode's bolded numbers stand out. Lists of links are chips; a skill tree's tiers are headed bars with each entry as a card and its Energy cost as a badge; weapon types are a table of both weights; a status shows the rule or ability it comes from under that page's own title; tables are striped.

**0.71.2:** Starting Icons obey the starting rarity limit, like materials and Affixes: the wizard only offers Forms within it, and the GM's check refuses one above it.

**0.71.1:** **Code audit.** Fixed: undoing a move after spending AP on an action could still give the move's AP back (Foundry merges flag data, so the cleared undo list lingered; the movement ledger is now always written whole). Fixed: a Very Rare Form or Affix was read as Common by Forge/Conjure/Consecrate's Rite timing. Names that go into dialogs and chat cards (a picked-up item's taker, Phantom Pain, the Mods tabs, armor changes, Ward and Mode lines, attack card notes) are escaped, so a name with `<` or `&` in it shows as written. Cleanup: the small helpers copied into 26 modules (escaping, dialog fields, selects, form reading) are one shared module; the rarity name and order helpers are shared; unused code removed.

**0.71.0:** **Shops.** A new Shop actor: put a merchant token on the map, stock it from the Forge, by dragging items in, or with random stock rules (kinds, rarities, Grades, how many), and players buy and sell with their characters' money. Prices come from the catalog, or the world's price per rarity, plus a flat amount per Grade above 1 (Settings → Shop prices); each shop has a markup and a sell rate, and each stock row can have its own price, a count or unlimited stock. Money changes hands in whichever linked currencies a character holds, with change. Every trade goes through the GM's client and is whispered as a receipt. The New Character wizard can now start characters with the GM's named catalog items.

**0.70.2:** Fixed: the Journal sidebar's Codex button spans the full width (like the Forge's), instead of sitting small at the top.

**0.70.1:** **Force (the Rules doc).** Downward Force knocks a creature prone only when it's at least the creature's height (Sizes 1–5: 1, 3, 5, 10, 20 ft; shown on the Size pages in the Codex): being driven into the ground, a grapple slammed down, and a damaging fall landing (Gravity is downward Force) all check it. Forced movement (Sea's moves, the Fortune Table) already skipped Lift and half Max HP, with walls turning the feet left into Force damage; that's now written down as the doc's rule.

**0.70.0:** **The Codex.** A window everyone can open with every element of the game as a page (over 1,400): the Rules and Equipment docs chapter by chapter, stats, Sizes, damage types and conditions, every skill tree and every ability, spell, Mod and Mode, the Combo spells, the Wonders, weapon types, tags, materials, armor, Foci, Shrouds, Affixes, Icon Forms, items and statuses, all linked to each other and built from this world's data (its edits show; what it hides stays hidden from players). Search it, or follow the links now on sheets (tags, skill entries, Action List rows, statuses, an item's catalog line), the wizards and chat cards. Open it from the Journal sidebar, `/codex [search]`, or a sheet's header menu; link to a page from any journal with `@Codex[name]`. The Rules doc snapshot is refreshed from the live doc.

**0.69.0:** **Item catalog.** Every item now comes from one catalog: an entry for every valid weapon, armor, Foci, Shroud, Icon Form, Affix and ammunition (568, built from the tables, so new materials get their weapons automatically), plus the GM's own named entries with a picture, text, rarity, weight, volume and price. A sheet's item is a copy at a Grade that reads everything else from its entry (edit the entry, every copy follows), with the GM's per-copy changes kept as overrides. The **Forge** is now the catalog: browse and filter it, give an item at a Grade (a sheet's + opens it for that character) or drag it onto a sheet, make, edit, copy, hide or delete entries. Existing items are linked as they load with nothing lost; items in the Items sidebar become named entries once. Item sheets show their entry and weight/volume/price; the Equipment tab shows what a character carries.

**0.68.0:** **World data store.** Every table of game data (Stats, Sizes, weapon types, tags, materials, armor, Foci, Shrouds, Affixes, Icon Forms, Combo spells, skill trees and the rest: 33 tables) now lives in one store. The system's values from the docs are the defaults, and a world can layer its own changes on top (edits field by field, new entries where the engine handles them generically, hidden entries), so doc updates still reach everything a world hasn't changed. Settings → **World data** shows what a world changed and can export, import or clear it. Nothing changes in play yet: this is the groundwork for the Codex and the GM editor.

**0.67.0:** **Movement cost overhaul.** A move longer than your AP can pay for is now cut short at the last square you can afford, along the path you chose, instead of being refused (Enforce). The cost is measured along the token's real path (waypoints, around walls), not the straight line. Undoing a move (Ctrl+Z) gives its AP back if you haven't acted since. Fixed: the movement ledger is cleared at the start of each turn and keyed by the combatant, so nothing banked carries into a later turn, and a creature leaving the tracker mid-turn no longer resets the current turn (this also fixes "once per turn" abilities resetting then); quick moves in a row (arrow keys) are charged from where the last one left off; the AP and the ledger are written in one update; stowing a weapon, changing Light armor and clicking an AP pip now count as actions for strafing; Careful Steps' upkeep no longer banks movement; clicking the tracker's Move pill no longer throws an error.

**0.66.0:** **Sea update (the Mental doc).** Surge (horizontally), Current and Riptide now move up to 5 ft, fixed (they no longer scale with Power); Drown needs 10 ft of forced movement. Riptide's move deals Power d6 more Force damage when it causes Force damage (into a wall or a barrier).

**0.65.13:** **Fixed: free stat points from GM edits.** A character's unspent stat points are now worked out as 3 per Skill Point (plus the carried remainder) less what's in their stats, instead of a separate count. Lowering a stat frees points, raising one uses them, and lowering then raising no longer leaves extra points behind. To take points away for good, lower Skill Points. New characters start with any leftover (stat points not a multiple of 3) carried.

**0.65.12:** **Fixed: combat ending ended Concentrations.** Clearing a creature's effects when combat ends now leaves the effects its Concentrations keep going (Trance, Premeditate, an Enhanced Drown), so the Concentration carries on.

**0.65.11:** **Melee Manifests no longer have Disadvantage** (the Mental doc's update): Melee is 1 AP at a target within your personal melee range, with a normal attack roll.

**0.65.10:** **Trance on yourself.** A hostile Mode Tranced onto yourself makes your Manifests of that Mode Enhanced for free while the Trance lasts (Burst still costs Energy), instead of adding a Trance ability you already have.

**0.65.9:** **Illuminate and Eclipse are bulleted too.** Their "Against an enemy", "Against an ally" and "Enhanced" lines show as bullets in the Skills tab and the wizards. Fixed: a bolded phrase that appears in both versions (Illuminate's "die size reduced by 1") now scales in both, in the Skills tab and on Manifest cards.

**0.65.8:** **Fortune's and Ruin's Bands are a list again.** Their three bands show as bullets under the passive in the Skills tab and the wizards, instead of running into one sentence.

**0.65.7:** **The Fortune and Ruin Tables show real numbers.** Their bolded values are worked out for the character's Wonder Power in the Skills tab and the wizards (e.g. 3d12 at Power 3, not 1d12); a note says when Rig or Doom use a different Tenet multiplier.

**0.65.6:** **The Fortune and Ruin Tables in the Skills tab.** A Wonder's table shows under its tree's tiers (with how its bolded values scale for you), and in the creation wizards' Skill Trees step.

**0.65.5:** **Trance abilities: free Enhance, Burst with your own Energy** (the doc's update). Using a hostile Trance Mode can be Enhanced for free; Burst (RP instead of AP) is now offered and costs the user's own Energy.

**0.65.4:** **Stat points the GM takes back stay spendable.** Lowering a character's stat (after creation) puts those points into their unspent stat points, so the player can still spend their whole total (setting the unspent points in the same edit overrides it). The character sheet opens wider (900 px), so the stat rows and their + buttons fit.

**0.65.3:** **Mental costs in the Skills tab.** PON, SNA and WIL mins and "total Mind" are worked out (they showed "see text"), and "Scaling Stat" in a Mental tree is a stat, not a held weapon: a Wonder's own, or for the Arts (Reflex, Impulse, Premeditate, Mantra) both amounts, Dream (PON) and Nightmare (SNA). The Reflex row in the Action List shows both numbers, and the Reflex Manifest dialog no longer offers Burst.

**0.65.2:** **Trance: hostile goes by the Mode.** A Trance Mode is hostile (an ability the target can use) by what its baseline effect does, not by Dream or Nightmare: Pacify, Herald, Crescendo, Wager, Dispersion and Providence are hostile; Warzone, Bloodbond, Hone, Umbral Strike and Eclipse aren't (Illuminate and Eclipse give a willing target their ally version).

**0.65.1:** **Character creation help.** The wizards' Skill Trees step now describes each tier: the doc's tier line, then every entry's name with its first sentence or two and its Energy cost (the full text on hover). The Stats step has advice for new players: one Archetype, one offensive stat (Str/Dex, Pon/Snap or Reach/Grasp) plus its defensive stat (Con, Will or Build).

**0.65.0:** **Ruin (Nightmare) Wonder, the Reaction List tab, and Rig's attack roll.**
- **Ruin:** Jinx, Forfeit and Calamity store Jinxes (no crits); the Jinxed creature's next attack roll resolves them all (under half its die: they fizzle; higher: 2 or 4 Strengthened). Gild (Advantage on that roll), Reversal (flip their attack roll after the Jinxes resolve), Doom (Tenet: roll the Ruin Table, apply it on a hit), and all 25 Ruin Table effects.
- **Reaction List:** the popup and offer card switches have their own sheet tab (Popups and Offer cards) instead of the Action List's Reactions group, and their own Token Action HUD tab.
- **Fortune:** Rig now needs a successful attack roll at the creature you pick (the doc's update).

**0.64.2:** **More offer cards can be switched off** under Reactions in the Action List: Palisade, Blade Flurry, Combo / Flow Like Water, the start-of-turn card, the Wonder ability buttons, Chant, Will of Body and Spirit, Perennial, Vice / Quicksand, Momentum, Warpath and Current. Each switch only shows for characters who can get that card.

**0.64.1:** **Mark shot switch.** Rapid Weapons T3 characters get a "Mark shot" switch under Reactions in the Action List: off, a Marked creature acting uses the Mark up without posting the Shoot card (Lead Blindness still applies).

**0.64.0:** **Fortune (Dream) Wonder, and Mental doc changes.**
- **Fortune:** Wager (damage), Windfall (Energy, overflow to Temp HP), Providence (the Fortune Table), Fortune's Bands (no crits: a low roll hits you, a high one adds 2/4 Strengthened), Parlay (stacks multiply), Double Down (Disadvantage, an 8-stack band), and Rig (Tenet: roll the table any time, from the Action List). All 25 Fortune Table effects are automated.
- **Changed:** Herald is 6d8 × Power Force (was 10d8); Umbral Strike adds 1d4 × Power (was 1d8); Drown drains 2d8 × Power (was 2d10), and downward movement doesn't count toward it.
- **Fixed:** Umbral Strike's extra damage always rolled at Power 1 (it cleared the charge before reading it).
- The tree generator reads Wonder tables and indented sub-bullets, and the Wonder parser tells a tier's Mode from its passive when the tier names both.

**0.63.0:** **Earth (Dream) and Sea (Nightmare) Wonders.**
- **Earth:** Accretion encases a creature in an object that soaks Physical and Elemental hits up to its Limit before anything else (your Accretions meld; Enhanced Weakens a chosen category against it); Adamant (Tenet) lowers a Pain Threshold; Reinforce and Bedrock are asked when a big hit strikes an Accretion; Ejecta throws an Accretion (Action List); Batholith widens both.
- **Sea:** Undertow hurts a creature whenever it moves or something else moves it; Surge (Tenet), Current and Riptide are short forced moves that ignore Force and Lift (direction card, up to the distance); Shoal Strengthens Sea damage on prone targets; Drown knocks prone and drains health after enough forced movement this turn (Enhanced: a Concentration that keeps them down; getting up is an attack roll).
- Forced movement (throws, knockback, pulls, drags) is now tracked per creature. The Mental snapshot is refreshed, and the tree and bold-number generators handle the doc's new bullet layout for Light and Dark; decimal bolded numbers (Eclipse's 0.5, Current's 1.5 ft) now scale with Power in the shown text.

**0.62.1:** **New NPC stats start at 0** (Even spread still fills them). **Terrain regions are GM only:** players don't see rough/difficult/cleared terrain but still pay its AP; terrain already on scenes is hidden once when the GM loads the world.

**0.62.0:** **Rules audit: Fear, dragging, Cut + Hex and Stab + Hex.**
- **Fear** now also blocks the free Energy at the start of a turn (Rules Ch9: no Energy from any source), not just Recover Energy.
- **Dragging** a grappled creature along costs +1 AP per move (Rules Ch8); the Action List's Move row and the movement pill show it, and the pill now says how far a grappled creature can move instead of "can't move".
- **Cut + Hex** (+12 die size against a living target the Hex damages directly) and **Stab + Hex** (three Strengthened when the Build check rolls half or less) are automated: every Combo in the list now is.
- **Impale** note in AUTOMATION.md corrected (more than half the Pain Threshold, as the code already did); the Eclipse snapshot and trees carry the doc's "reduction rounded up" wording (the code already rounded that way); the Pure Body sheet note no longer says it's manual.
- Cleanups: a duplicate Energy check in the attack flow, a dead Shield-guard variable, an empty Control branch in the Wonder reroll, a `var` in Strike a Spell, and a comment that swallowed a line in Forging.

**0.61.2:** **Emplace barrier health** is the Shield's 10 × Power (it was still the old 20 × Power), and Amplify adds 10 per Power level to a barrier.

**0.61.1:** **Shown numbers match applied numbers.**
- **Mental:** charge names, descriptions and dialogs, the Order sign options, Tenet tips and popups (Verdant Soul, Mortal Coil, Weight, Gust, Ego), Ward text (with Alignment's Strengthened), Eclipse, Flourish, Redirect, Vice, Absolution, Adaptive Skin and Umbral Strike now show the scaled values; Pacify and Dampen reductions read "−".
- **Magic:** the Cast Spell dialog, Mod tooltips (a ticked Replacement doubles them), the Skills tab and the cast card scale check targets, Prolong/Linger counts, Hold, Telegraph, Freeze, Form/Animate points, Grade, Body, Amplify and Rip; Combo rider text stays "per level"; the Slam + Hex choice shows the scaled die size; Poison, Hex and Charm cards show the real check target, count and stacks (Weakened too); Hold on a grappled target shows the stacked total; Amplify and Mirage updates keep effect names and descriptions in step.

**0.61.0:** **Every bolded number scales with Power and stacks.**
- **Check targets:** Poison's, Charm's and Hex's "3 or higher" (and the combined "5 or higher") are multiplied by Spell Power and the spell's stacks (a Power 3 Poison needs a 9). Combo riders use their level.
- **Pools:** Form, Animate and Make + Animate point pools and Body minimums scale with Spell Power too (a Power 3 Form has 15 points before the Threshold multiplier).
- **Amplify** adds the Amplify caster's Spell Power in Power levels; **Rip** accepts Spells up to 5 × the Rip caster's Spell Power; Exploit's +4 die size uses the caster's stacks.

**0.60.2:** **Power scales the rest.** Make/Animate's Grade 2, Creation's grade of 1 and Prolong/Linger's counts now scale with Power as well as stacks; a doubled Hematite is 4× Power and a doubled Taaffeite quarters a Ritual's Energy.

**0.60.1:** **Audit follow-ups.**
- **Foci Affix doubling** (Shard / Orb / Band) now also doubles Quartz's range, Jasper / Tourmaline / Colored Diamond / Alexandrite's stacks and Ruby / Sapphire / Painite's numbers (only some Affixes were wired before).
- **Scaling:** Prolong and Linger counts, Make/Animate Grade, Creation's grade and Brand's damage (with its stacks) are scaled by Strengthened/Weakened.
- **Frostbite** works on spells with no Energy removal of their own (held Frost, Slam + Frost, a Stab + Frost that doesn't crit). **Vigil**'s later activations recover 8 shielding instead of placing a new one. Lingering Arcane damage and riders are Weakened once against non-magical targets.

**0.60.0:** **Strengthened/Weakened now scale every bolded number (audit).**
- **Mental:** a Ward's amounts are scaled by a crit on its activation roll and by an Area Ward that hits more than two targets (Weakened); Reverie's cap and growth by Alignment's Strengthened. Enhanced Mandate damage (±10), damage-roll Fracture (±3, was 2) and the manual charge dialog scale with Power and stacks. A Weakened Burden is no longer held at 3 to escape. Dispersion counts a crit's stacks. Umbral Strike's damage is Power d8 scaled by the Manifest's stacks. Warmonger's 1d12 scales with the buffing Mode's stacks.
- **Magic:** Poison, Hex and combo Charms (and their Force, dice, Ignite/Stain/Energy extras and die-size penalties) keep the stacks they were cast with and use them every tick; Summon, Animation and Made riders use the attack's stacks; a spell's Pierce and Bash, Telegraph's tolerance, Hold's minimum, Phantom Pain, Strike on a Spell and Combo Force go through the stacks too. Slam + Acid's 1 Stain is now × Power and scaled; object-aimed Ignite/Stain no longer scales twice.

**0.59.1:** **Dispersion works on magically made things.** Summons, Animations (the `summon` marker) and Made items (the `made` marker) can be dispersed; they lose 20 × Power health or durability, and the attack goes at their creator.

**0.59.0:** **Light (Dream) and Dark (Nightmare) Wonders.**
- **Illuminate / Eclipse:** the version follows the target's side (ally or enemy; a neutral one asks). Illuminate shrinks an enemy's attack die, or the attack die of anyone attacking a warded ally (not the caster's allies); Eclipse shrinks an enemy's dodge die by 0.5 × Power (rounded down), or the dodge die of whoever an Eclipsed ally attacks. The versions don't stack with each other (Convergence lets the Illuminate ones). Enhanced: the damage of affected attacks is Weakened (Illuminate) or Strengthened (Eclipse).
- **Tenets:** Beacon and Shadowmark (markers for the GM: seen through obstruction, one step more obscured). **Refraction / Penumbra** spread the Mode with an attack roll. **Totality:** an Eclipsed ally attacking an Eclipsed target is in half stealth. **Umbral Strike:** a charge that gives a step deeper into stealth and 1d8 damage, asked when the holder attacks. **Dispersion:** an attack with Advantage at an effect's creator; the effect loses 20 health or is destroyed if its creator's Scaling Stat is 15 or less. **Corona / Nightfall** (Action List, 1 AP) spread a lasting Illuminate / Eclipse to everyone within 10 ft.

**0.58.1:** **Reflex picks its target.** The Reflex popup lets you choose whether the Manifest goes at the attacker or at who they are attacking.

**0.58.0:** **Snappence Arts (new Mental T3 tree).**
- **Reflex** (T1): when a character you can sense attacks, you're offered a Manifest first, for RP equal to the Range's AP cost and half the Wonder's Scaling Stat min in Energy; its effects are Weakened. Other actions (moving, dodging...) use the Action List row.
- **Impulse** (T2): once a round, pay half the Scaling Stat min to apply your Tenet again after it already triggered (Tenet buttons, Balance, Infuse, Empower, Dampen, Adapt).
- **Fixation** (T3): at the start of your turn you declare a character; Reflex against them isn't Weakened.
- **Nerve** (T4): Advantage on the Willpower check that keeps a Concentration.
- **Afterimage** (T5): once a round, Reflex costs no RP or Energy for the ability.
- Reflex, Impulse and Fixation are switchable popups under Reactions.

**0.57.0:** **Concentration, Trance and the Ponderance Arts (Mental doc changes).**
- **Concentration:** you can concentrate on as many things as your Mental Theory tier. Taking direct damage costs 1 RP and a Willpower-die check (the result must at least match the damage), or every Concentration is lost; falling unconscious loses them all. Ending one (Action List: Concentration, or Dismiss) ends the effects it was keeping up, for free.
- **Trance** (Mental Theory T2): an 8 hour activity (not in combat) that puts a permanent Mode on a creature and a Concentration on you. At the start of their turn they make a self attack roll; a hit applies the Mode (last round's copy is replaced). Nightmare Modes become abilities of the target instead.
- **Ponderance Arts** (new tree): Premeditate (store a Manifest that hits, trigger it later; Forethought makes it free of once-per-turn limits), Mantra (asked whenever a Tenet triggers: pay Energy to double its bolded effect; with Infuse it removes the Weakened stack, with Adapt it adds a second Strengthened stack), Composure (damage costs you only one Concentration), Daydreaming (one Concentration can't be broken).
- **Burden / Entomb:** Burden stacks are counted per Disadvantage, so Entomb (escape 4 × Power) needs 4 stacks in total (two Burden applications).
- **Tier moves:** Chant is Mental Theory T3, Fluidity T4, Will of Body and Spirit T5.

**0.56.1:** **Mental and Magic doc changes.**
- **Magic:** Shield has 10 × Power health (was 20); Reactive works once per instance of damage.
- **Mental:** Bloom is 50 × Power temp HP and stacks with itself; Wither (1d12) is reduced by Temp HP, shielding, Shrouds and Wards; Fracture changes the die by 3; Entropy is now a Chaos T5 passive that lets Fracture charges be spent on a crit; Burden is two Disadvantages split as you choose (escape 3 × Power) and Entomb escapes on 4 × Power (it needs 3 Burden instances); Warzone adds 1d10 per stack (Enhanced adds your Snappence min) and no longer uses up; Adaptation Modes give their stack hit or miss, Crescendo's die grows 2, 6, 10..., Exact is 1d12; Instinct is a passive (keep 4 stacks, start combat with 4).

**0.56.0:** **Affixes are items of their own, and Rip.**
- **Affix items** (Equipment tab, new item type): a gem with an Offensive and a Defensive form, attuned separately (an hour, not in combat) to one of them. Offensive Affixes work through your attuned Foci and Raw Casting, Defensive ones through your Shroud. Each attuned Affix costs 20% speed past the Free Affixes of the matching Foci (Offensive) or Shroud (Defensive). Tourmaline's element and Colored Diamond's declaration are set on the Affix. Old per-item lists convert automatically when the GM's client loads.
- **Wizards and Forge:** the New Character and New NPC wizards pick Affixes as their own items with a form (no Foci or Shroud needed); Conjure makes Foci, Shrouds or Affixes.
- **Shroud ids** renamed to bulwark / mantle / rebuke (old items convert).
- **Rip** compares the Scaling Stat the caster had (5 or less), as the Magic doc says.

**0.55.0:** **Doc refresh (Rules, Martial, Equipment, Magic, Combos, Mental) and Action List tidy.**
- **Action List:** Grapple is no longer its own row (it's an option in the Unarmed attack dialog); Reactions sit just above Checks (also in the Token Action HUD).
- **Rules:** speed rounds down to 5 ft steps; Magic damage also counts as Magical (Agate/Jasper/Obsidian, Prism, Wards, Limit factors); Thrasher grapples need a target your size or smaller; Heave costs double STR min; Impale uses half Pain Threshold; Pure Body doubles with Unstoppable.
- **Martial:** Shield Toss is now Return / Block / Strengthened boxes (none needed beyond one); Quickload can replace a Pepper shot; renamed Rend, Living Weapon, Giga Harden, Delta/Omega; Solitary can't be used while holding another weapon.
- **Equipment:** Iron/Copper armor swapped, Steel/Bronze armor Limit is a third (was a tenth), Silver Coating; Shrouds renamed Bulwark / Mantle / Rebuke; Painite works as Pierce; every Icon Form Ward number changed (and Bane Enhanced Weakens, Zealot Enhanced Weakens on a crit).
- **Magic:** Flare sets (2d12 = two 3d4), Phantom Pain raises the Pain Threshold, Animation speed as a percentage of Size, Animate Armor/Shroud by weight (Shrouds Arcane), Animate Icon, Amplify +1 Power, Skin uses Iron, Slashing/Piercing/Crushing + Radiation deal radiation.
- **Mental:** Alignment reworked: it now only shapes your Form's Ward (1 Advantage, 2 Strengthened, 3 half stealth, 4 hits regardless), depths 3-4 need Deepening (Mental T3) and cost 1/2 AP a turn; Equilibrium and the Tenet doubling are gone; Melee Manifests have Disadvantage; Patron no longer needs Alignment; Wither is 1d12; Rite can't make Rare or Hard things permanent.
- Affixes as separately attuned items (Equipment doc) are not built yet: Affixes still sit on the Foci/Shroud.

**0.54.1:** **Lint and CI.** ESLint config in the repo (`eslint.config.mjs`, run with `npm run lint` from `dev/`) and a GitHub Action that runs lint and the tests on every push and pull request. No change to play.

**0.54.0:**
- **Open prompts list (GM).** A bell button in the scene controls opens a list of every question the game is waiting on a player to answer: what, who it waits on, about whom, and for how long, with a Cancel button each (and Cancel all). It opens by itself when a question has waited 30 seconds. Cancelling closes the window for the player and counts as "no".
- **Questions no longer time out.** The 60-second timer on questions to players and the 2-minute timer on requests to the GM are gone. A question asked of a player who goes offline is answered "no" at once, and requests waiting on a GM who left are dropped.
- **Warden / Riposte (Enhanced):** the reflect attack roll gets the Ward's Alignment 4 Advantage (and Equilibrium's Disadvantage on the dodge), like the Ward's own roll.
- Removed the console line logged for every question. Un-exported 114 functions nothing else imports. The harnesses share one Foundry mock (`dev/tests/support/foundry.mjs`).
- README is now a short front page; the detail moved to `dev/AUTOMATION.md` and the version notes to this file.

**0.53.1:**
- **Concurrent relayed requests no longer lose updates.** The GM's client now runs relayed requests for the same creature (or item or effect of it) one after another, so two hits that arrive at once both land instead of both reading the same health. A request waits for the one before it, including a Ward question still open for that creature.
- **Redirected damage (Guard) no longer uses a global flag** that made every other damage instance skip its Wonder effects while it was being applied; it now says so on the damage itself.
- **Placement beside a token works on hex and gridless scenes** (see "Range on any grid").

**0.53.0:** **Audit follow-ups.**
- **The GM relay only carries out what the system sends.** A player's client asks the GM's client to change things it doesn't own (damage, conditions, Durability). Every such request is now checked: only health, the pools, conditions, Durability, Ward placement and the system's own flags and effects are accepted; stats, Skill Points, trees, ownership, items' identity and the GM-only stealth statuses are refused (and logged to the console). It cannot tell a real hit from a made-up one, so this narrows what a modified client can do rather than stopping all cheating.
- **Reaction switches** in the Action List (see "Reactions: skipping popups").
- **Distance works on hex and gridless scenes.**
- **Fix:** the Infuse card showed dice left over from the previous resolution; it now shows only its own.
- **Cleanup:** dead code and unused imports removed, and the Mental modules no longer import each other in a circle (`ask.mjs`, and `wonders.mjs` is handed `mental.mjs` when it loads).
- `system.json` description updated.

**0.52.3:** **Echo's free negation is Strengthened at 4 Alignment too.** Every Ward already got Advantage on its attack roll and a Strengthened bolded effect at 4 Alignment of its own type (shielding, Premonition charges, every negating Ward); Echo's free negation on later instances of damage was the one piece that still used the unscaled number.

**0.52.2:** **Infuse, Empower and Dampen only look at creatures on the scene.** They scanned every character in the world, so a character who wasn't on the scene at all (Rustgnaw, with no token) was still asked about hits in the fight, and the GM got the popup. A character who isn't on the scene can't see the fight and isn't asked.

**0.52.1:** **A Tenet only works for someone who has learned its Wonder.** An Icon set to a Tenet (Infuse, Empower, Dampen, Verdant Soul...) gave that Tenet to its attuned holder even if they hadn't learned the Wonder it comes with (its first tier), so Infuse could pop up for a character who had no Destruction.

**0.52.0:** **Half Stealth and Full Stealth statuses (GM only).** Two new statuses on the token HUD, "Half Stealth (GM)" and "Full Stealth (GM)". A token with one attacks from that stealth value:
- **Half stealth:** Advantage on the attack roll and Disadvantage on the target's dodge. **Full stealth:** the target can't react, and the attack roll only decides a crit (at or above their dodge die size, double crit at twice that).
- **They don't stack.** Full beats Half, and an attack that already has half stealth by itself (a Targeted spell, Vector Assault's return attack) is still a single half stealth, not two. Spirit Sense (Grasp Arcana T4) only cancels the Targeted spell's own bonus, not one the GM set with the status.
- Breaking free, throwing or slamming a grapple victim, and Ward rolls aren't attacks from stealth, so the status doesn't apply to them.
- Only the GM can add or remove them: players don't see them on the token HUD and can't toggle them.

**0.51.17:** **Helping effects only come up for allies, harming ones for foes.** A new check by token disposition (Friendly vs Hostile; Neutral and tokenless creatures count as either side):
- **Offered only for a creature not on the opposite side of the one being helped:** Block, Shield Toss guard, Perfect Block, Quartz and Adjust (the "Ally help" button), Dampen (Peace Tenet) and Infuse (Destruction Tenet; also never offered to a creature whose own hit it would be, or the one being hit).
- **Offered only against a creature that isn't the holder's ally:** Empower (War Tenet).
- Choices you pick yourself (a Ward projected at someone, Bloodbond's second target, Zap an ally, Scepter and Tablet's ally bonus) are unchanged.

**0.51.16:** **Infuse needs a willing character.** The Infuse question went to every creature holding the Tenet, including the enemy being hit (the GM got asked for an NPC's Infuse). It is now skipped when the holder is the one being hit, and when the holder and the attacker are on opposite sides of the scene (a friendly token and a hostile token); neutral tokens still get asked.

**0.51.15:** Every question the system asks a player logs a line to the browser console (F12) saying whose client asked, who answered it, and who owns the character: a debugging aid for prompts that reach the wrong client.

**0.51.14:** **Infuse is offered once per hit.** At 3 Alignment a Tenet can be used twice a round, but the same hit is never offered Infuse twice.

**0.51.13:** **Infuse is asked after the response is on the card.** The Infuse question used to open while the defense was still being worked out, so the attack card kept showing its response buttons until it was answered; a second click (from either client) repeated the whole attack. The defense card is now posted first, then Infuse is offered.

**0.51.12:** **Questions about an unlinked token's character go to its owning player.** A token whose character isn't linked is a copy of the world actor, and the copy didn't always show who owned it, so Infuse and other prompts could fall through to the GM. The copy now defers to the original character's owners, and each creature is asked about once instead of both the world actor and its token copy.

**0.51.11:** **One popup per question.** The questions the system asks a player (Ward and Premonition negation, charges, Tenets, Far Sight, Discharge, Adapt...) are de-duplicated on each client: if the same question is asked twice at once (by two clients, or twice by one), a single window opens and both askers get its answer; the same ability sent to a client twice within three seconds runs once. This is a safeguard for two connected clients ever getting the same prompt.

**0.51.10:** **Prompts about a player's character go to that player, not the GM**, whenever the player is connected (the GM only answers for NPCs and for players who are offline). This was true for the Ward and Premonition prompts, charges and Tenets since 0.51.8; it now covers the turn-start **Far Sight** upkeep question (the GM's client runs turn starts) and **Discharge** (the attacker's choice, which a defender's or GM's client could be the one to ask).

**0.51.9:** **Nightmare negate Wards (Veil, Warden, Bane, Grudge, Riposte, Zealot, Echo) need an attack roll**, as the Equipment doc says Wards are used with "a self attack as per the rules". Each use costs the 1 RP, then you roll your attack against your own dodge roll (4 Alignment gives the roll Advantage, Equilibrium gives the dodge Disadvantage, exhaustion and the like apply to the dodge): a hit negates, a miss spends the RP (and Enhance Energy) and negates nothing. **Make Clear** (Willpower Arts T2) is offered in the same prompt: Advantage and one reroll for its Energy. Echo's free uses after it fully negates an attack need no roll, and Grudge only counts hits.

**0.51.8 (testing fixes):**
- **Ward and Premonition prompts go to the defender's player.** "Spend 1 RP to negate…" was asked on whichever client applied the damage, so a GM's or an attacker's screen got it (most visibly after a Chant reroll). It is now asked of the character's own player (the GM only for NPCs or when no player owns it). Charge and Tenet questions use the same rule.
- **Infuse (Destruction Tenet)** now comes up on the caster's own Manifest hits (and Chant rerolls that hit), as the Tenet says; it still skips Ward activations and Warden/Riposte reflects.
- **Icons show scaled numbers:** the Equipment tab, Icon sheet, Ward dialog and cards now show the Ward and Enhance text with its shielding and negation scaled by Willpower and Grade.
- **Alignment explains itself:** the Set Alignment row in the Action List says what your current Alignment does at each point and its speed cost.
- **Removing Ignite or Stain can be strafed with.** "Removing Stain" and "putting out Ignite" were being mistaken for movement (the word "removing" contains "moving"), so their AP did not pay for pending movement. The movement check now matches whole words only.
- **Free movement indicator:** the combat tracker shows **Move N ft** for the creature whose turn it is (what it can move without spending AP; hover for the AP the next step would cost), and the sheet header shows the same ("30 ft free · moving past it costs 2 AP"). A fresh turn shows a whole step.

**0.51.7 (doc refresh: Rules, Martial, Magic, Equipment; Mental unchanged):**
- **Ignite and Stain ticks** no longer slip past barriers and temp HP: each tick goes through the normal damage pipeline (Shields, Shroud, armor, temp HP, Wards).
- **Pure Body:** when resisting, Constitution (not doubled) can stand in for the required stat if it is higher; the check uses whichever is better.
- **Hold** (Gravity): the counter grapple check needs a minimum of **2** (was 3), and a creature that is already grappled takes **1d12** physical (was 2d12), both × Power.
- **Affixes** (Equipment): nobody gets an Affix free any more. Every attuned Affix costs 20% speed, not counting the Free Affixes of your attuned Foci and Shroud (a Wand with one Affix is -20%).
- **Grappling** (Rules): a grappled creature can't move out of its grappler's range (this was already how held creatures work). **Get Over Here!** still deals its damage. Wording only: Harden ("when Brace would apply"), Skin (Soft Leather), and the Foci/Shroud Affix columns now read Offensive/Defensive Effect.

**0.51.6:** Fixed the terrain buttons dropping two regions per click: the buttons were wired through both `onChange` and `onClick`, which Foundry can fire together. They now use `onChange` only, and a repeat click on the same button within a moment is ignored.

**0.51.5:** Cleanup, no rules changes: removed the old Gray Iron/Gray Steel physical-roll penalty fields from the engine, renamed the Affix profile fields (`affixLimit`, `doubles`), and rewrote the Code map below to list every module.

**0.51.4:** More Mental follow-ups now carry the stacks of the Manifest that caused them, so a crit doubles their bolded numbers:
- **Fester**'s re-application at the start of their turn, **Unbound** and **Ricochet** charges, **Benediction**'s copies, **Infuse** (its own Weakened now scales the Mode's numbers), and the Tenets that fire on a Manifest hit: **Verdant Soul**, **Mortal Coil**, **Weight**, **Gust** (its Force too), and **Ego** (on a crit it always doubles).
- **Momentum** (Beyond T2) is now offered automatically, on a card, whenever a creature moved by Herald, Gust or Momentum collides (a wall, an Emplace barrier, the ground, or another creature it was knocked into), like Vice after a failed counter grapple check. It uses fresh Power and no stacks; you can still use the Action List row for a collision the system didn't see.
- Vice and Quicksand already come up after every failed or successful counter grapple check against a Below Mode (holds and Burden).

**0.51.3:** Spells with no attack roll (Restore and Painless, Shift, Mend, Summons and Animations pools, a Mirage's Power) now scale with Strengthened/Weakened too, from the plan's stacks and from any effect on the caster with a `strengthened` value (nothing in the rules gives one yet, so this is plumbing for when something does). A crit Mirage's Power now scales with its stacks. Removed a stray `trees.mjs.orig`.

**0.51.2:** Any Strengthened or Weakened stack on an attack (a crit's two, Alignment, an Area spread, Adapt, a Mod) now scales the **bolded** numbers of what it carries, not just damage.
- **Mental:** every Manifest's stacks (crit included) scale the bolded numbers of its Mode (temp HP, healing, Lift, die sizes, escape checks, charge sizes, damage reduction and caps, Body); effects that last remember the stacks they were made with. A critical Bloom gives 120 temp HP at Power 3 instead of 60.
- **Magic:** on a hit, a Shield's health, Slow/Haste and die-size penalties, Personal Repulsion/Well thresholds, Hold's escape check, Static, Freeze and held-spell Energy removal scale with the spell's stacks (the damage's stacks for attack-die penalties, Frostbite and Lightning Rod). Restore, Shift/Mend, Mirage and Summons resolve at the cast with no attack roll, so there is no crit to scale them.
- **Martial:** the Martial doc has no bolded numbers, so nothing changed there.

**0.51.1:** Heavy armor keeps its two stealth Disadvantages. Alignment 2 now scales every bolded number of a Mode (see Alignment), not just damage; Wards ignore it. Reverie and Zealot follow the updated Equipment doc (Alignment numbers).

**0.51.0 (movement speed rework):** speed is no longer a stat-based value. It starts at your Size's maximum (Size 3: 50 ft) and **percentages add together** (two 20%s are 40%), rounded to the nearest 5 ft, never under 5 ft:
- **Armor** (Equipment doc): Light -20%, Medium -40%, Heavy -60%, Titanic -80%. Armor no longer costs extra AP to move, and Heavy keeps two stealth Disadvantages (Titanic auto-fails). **Gray Iron** pushed past Titanic (Titanic) and **Gray Steel** pushed past it (Heavy, Titanic) have speed 0% (the 5 ft minimum); Gray Steel Titanic also takes +1 AP to move. The old "Disadvantage on physical rolls" is gone. **Trudge** ignores the armor's speed loss (and that AP) for the next move; **Quicken** doubles the final speed.
- **Affixes** and **Mental Alignment** (see above and Magic Equipment).
- The header's speed pill tooltip lists where your speed went. Summons use the speed they were made with.
- Doc refresh: Martial (Trudge), Mental (Alignment, Fluidity, Expansion/Equilibrium positions), Equipment (armor, Foci, Shrouds), and the Rules doc snapshot is now kept in `dev/docs/rules.md`.

**0.50.2:** Forced and free movement is explicitly kept out of movement cost: it costs nothing and doesn't change the movement ledger, whoever's turn it is (see the list under 0.50.0).

**0.50.0 — Movement cost in combat.** Moving a token on its creature's turn costs AP, but the cost isn't paid when you move.
- **Steps:** a move is made in steps. One step carries you your speed in feet (Haste's multiplier included) and costs the creature's move AP (1, plus terrain, slows, armor...). A step you open stays **pending**: its AP is simply still there to use.
- **When it's paid:** only if you move on past the step (the pending step is paid then, and a new one opens), or never: **AP spent on an action settles a pending step for free** (strafing), and whatever is left of that action's AP is **banked** toward your next step (the bank is used first when a step has to be paid, and a step the bank covers in full is settled the moment it opens). The distance left in a step you've settled stays free. A step still pending when your turn ends costs nothing.
- **Affording it:** you need a step's cost available (real AP plus bank) to open it, and to pay for one you move past. The sheet header shows "(N ft of move left)" beside your AP.
- *The worked example (2 AP per 30 ft, 6 AP):* move 30 ft (nothing spent: 2 AP of movement pending); cast a 3 AP spell (3 left: it settles the pending 2 AP of movement and banks 1); move 40 ft (the first 30 ft cost 1 AP, 2 minus the bank, because the move went on past it: 2 AP left; the last 10 ft are the start of a new step, 20 ft of its 30 left, its 2 AP pending).
- **Not charged, and the ledger isn't touched:** forced or free movement: everything the system moves (throws, knockback, Force pushes, pulls like Get Over Here!, Palisade, Redirect, dragging a held creature), teleports, moves Foundry says came from a script or macro, the token's configuration, a paste or an undo, Dip's and Dash's free moves, and anyone moving off their own turn. Only a creature being dragged or walked with the keys on its own turn pays. AP spent on standing up, jumping, leaping, dashing or climbing doesn't bank movement. Terrain counts as it is where the move starts.
- **Setting: Movement cost in combat** — *Enforce* (default: a player's move the AP can't pay for is refused; the GM may overspend, the AP just goes to 0), *Warn only* (everything goes through), or *Off*.
- The rules are pure (`module/movement-rules.mjs`) and unit-tested with that example; the token hooks (`module/movement.mjs`) use Foundry's pending-movement distance when it has one, else the straight line on the grid, and haven't been tried in a live Foundry yet.

**0.49.2:** **Objects get Ignite and Stain stacks when they're aimed at directly.** A spell aimed at a worn or held object (weapon, armor, Foci, Shroud) now puts its Ignite / Stain stacks on the object instead of skipping them: the ones that follow its damage go by the damage the object took, and a spell with no damage (Searing Stain, Heat + Cold...) puts its stacks on the object when it lands. Each object has its own stacks (shown under the conditions as "Objects: ..."): at the end of its holder's turn it takes damage from them, cold damage aimed at it puts out its Ignite, and cleaning or putting out a condition clears it from the objects too. Stacks that land on armor because it absorbed an ordinary hit work as before (only a direct aim does this).

**0.49.1:** **Unstoppable and Pure Body multiply** (×4 with both). **Anything worn or held can be aimed at**, not just weapons and armor: the target dropdown in a weapon attack's dialog and the Cast dialog (for a damaging spell at one target) lists the creature's held weapons (not fists), worn armor, held Foci and melded Shroud. Icons, Misc items, currency and Affixes can't be aimed at. The creature's own dodge roll answers the attack, and the damage goes to the object's Durability. A spell aimed at an object only damages it: its riders (Stains, Force, Poison and so on) don't apply to the creature.

**0.49.0 — Automation pass:**
- **Martial resisting:** Strength, Dexterity and Constitution checks get *resisting* checkboxes for **Unstoppable** (while active: Advantage, stat counts twice) and **Pure Body** (stat counts twice; a target number under half your stat is an automatic success). They multiply: with both, the stat counts four times as high.
- **Terrain regions** (Muddy and Harden included): see *Terrain regions* above.
- **Larceny on damage rolls:** the caster can steal a damage roll (the target rerolls with bigger or smaller dice), and the thief can use a stolen roll for a damage roll of their own.
- **Flight and Force:** a flyer moved by Force must spend 3 RP to stabilize or begin falling, as for a big hit.
- **Currency:** the GM sets up the world's currencies in **Settings → Configure Settings → Flow State → Set up currencies**: how many there are (default 1), and for each a name, a picture, and whether it merges into another currency and how many it takes (100 copper = 1 silver; merges chain). Every character has a **Currency** section in its Misc items equipment tab with an amount per currency (they can't be deleted); amounts merge as soon as they're saved.
- **Checked and already done** (the old "not automated" notes were out of date and are gone): Thrasher/Impale grapples (the weapon's reach is the leash), Aura entrants, striking a spell mid cast, and every Mod (all 97).

**0.48.8:** **Manifests earn the whole guard payoff.** A Manifest that a Parry, Dip or Shatter takes all the damage of now also offers **Dip's free move** and, against a melee Manifest, Brawling's **Redirect** (not just the Riposte), on its card. A **Chant reroll** whose hit gets all its damage taken away offers the same Riposte, Dip move and Redirect on the reroll's card. **Combo Spell List** re-checked against the live doc: the only difference is wording (the Geomancy combo now says "refer to the below chart", the same chart as the T4 combos list), so the snapshot and `module/combos.mjs` text were updated and nothing else changed. "Take the hit" stays a GM-only card option, by design.

**0.48.7:** **Flare, Manifest Riposte, Shatter once, doc refresh.** **Heat's Flare:** each set of d4s now goes through Shatter, Brace/Dip, Wonder effects and the Ward on its own *before* the damage card is worked out (the card says "Set 1:", "Set 2:"...), so its Ignite and everything else go by what each set dealt. Before, Brace/Dip didn't touch a Flare at all. **Manifests earn Ripostes:** when a Parry, Dip or Shatter takes all the damage of a Manifest (no HP lost), the defender gets the same Riposte buttons (and "No riposte") on the Manifest's card. **Shatter strikes an attack once:** a melee miss meets it, and a Chant reroll that hits no longer meets it again (a ranged miss isn't struck, so a hit after a reroll is the one time). **Docs:** the live Martial and Magic docs were compared with the snapshots: Magic is unchanged, Martial's only parsed change is "Melee/Ranged" capitalised in Parry. Skill trees were regenerated from all three docs (`module/trees.mjs`): besides the Mental/Martial text, this brings the Magic tree text in line with the Magic doc (Hex triggers, Summon Body/Skill and Make/Animate lists are separate entries now instead of sub-bullets); nothing in the engine depends on those, and all tests pass.

**0.48.6:** **"Take the hit" is GM-only on attack cards.** Players no longer see it next to Dodge and the other defenses (a GM still can, for forced hits and targets who are unaware). It's hidden on the card for non-GMs, so nothing about the exchange itself changed.

**0.48.5 — Mental doc update:** **Freeze** no longer costs +1 AP to move: a target left at 0 Energy doesn't gain their free Energy at the start of their next turn (once; Enhanced: damage lifts it and is doubly Strengthened). **Reap** and **Pride** need the crit to be against a living target (not a Summon, Animation or object). **Hubris's** automatic crit only happens if the attack can crit (a target who took the hit without dodging, or grapple/break-free attacks, can't). **Unbound** now simply needs a crit (the "even if it cannot crit" aside is gone; the engine already required one). Doc snapshot and skill trees refreshed (only the Mental text changed in `module/trees.mjs`: the Martial/Magic snapshots in `dev/docs` had already drifted from it, so I patched just the Mental changes rather than regenerating everything).

**0.48.4:** **Brace, Dip, Shatter and parrying weapons guard against Mental Manifests too.** They work against every Melee and Ranged attack whatever its archetype, so a Manifest's damaging Modes (Corrode, Immolate, Irradiate, Freeze, Crescendo, Exact, Masterstroke) now take them into account: Slip Off/Harden's Weakened stacks on the damage roll, Shatter (rolled once per Manifest, spent across its damage instances; vs a melee Manifest it hits the attacker as it does for any weapon), then Brace/Dip's flat reduction off each damage instance, and parrying/Blocking weapons soak first. Stains, Ignite, Energy loss and the like go by what's left. Area Manifests aren't guarded (as for any Area attack); Wither and other damage that ignores defenses isn't either. A Manifest has no Riposte prompt yet when a guard takes all the damage.

**0.48.3:** **Anything that takes damage off first now shrinks the effects that go by damage dealt**, not just Wards: Brace, Dip, Shatter (and a Shatter that breaks the weapon: no damage, so no Stains), Wonder effects such as Dampen, Guard and Pacify, and Reactive Summons. An Acid spell's Stains, Energy removal, extra damage, Scorch and the like use the damage left after those (it never goes above the damage rolled: effects that add damage, like Irradiate, don't add Stains). Armor, Shroud and Shield soak don't count: Stains still land on whatever is damaged. (Manifest Modes are covered in 0.48.4.)

**0.48.2:** **Wards now settle before an attack's damage card is worked out.** When a hit lands on someone with a Nightmare Ward (or a Premonition charge), their owner is asked about negating right then (the GM's client answers for someone else's character), so the damage card shows the reduced damage and everything that goes by the damage dealt uses it: an Acid spell's Stains, Bleed, Gash, Force that needs direct damage, Twist/Impale, Riposte (no direct damage) and so on. The Ward is asked once per hit (not again when the damage lands); Let it Rip!'s repeat is a second instance and asks again. (Flare is covered in 0.48.7.)

**0.48.1:** **Max HP loss no longer lowers the Pain Threshold**: it stays a quarter of your full Max HP (Chop, Wither Enhanced and other Max HP loss only shrink Max HP and health). **Wards cut effects that go by damage dealt**: damage an Icon's Ward (or a Premonition) negates no longer counts for effects "equal to the damage dealt": Corrode's Stains, Immolate's Ignite, Freeze's Energy removal, Masterstroke's reapplied direct damage, a Summon rider's Ignite/Stain/Energy and the Poison/Hex Combos' Stains and Ignite all shrink by what was negated (ordinary spell attacks are covered in 0.48.2). The attacker's client now waits for the GM's client to finish applying such damage (including any Ward prompt) so it knows the result.

**0.47.1:** **Tenets are pop-ups now**, not buttons: Verdant Soul, Mortal Coil, Gust, Weight, Unbound, Alter, Ego and Infuse ask "Use it?" as soon as their condition is met (a Manifest hit, a crit, an ally's hit...), on the Mental user's own client. Declining leaves it unused, so it pops up again the next time the condition is met that round, until it's used (once per round). Adapt asks when you Manifest. Burden's cards now say how many stacks of Disadvantage they apply.

**0.47.0 — scaling pass:** the Skills tab now shows numbers worked out for you: a Mental Wonder's tree uses that Wonder's Power (every bolded effect in the doc, picked up by `dev/tools/build_bold.py` into `module/mental-bold.mjs`, run `npm run bold` after doc changes) and Magic trees use your Spell Power (attuned Foci's Scaling Stat, else Raw Casting); Martial numbers aren't Power-scaled (Energy costs there already show your values). The engine was brought in line with the bolded numbers: Decree, Mandate, Verdict, Fracture, Larceny and Entropy now scale with Power (±1 becomes ±Power, die size changes ×Power, 5 and 10 damage ×Power), Flourish and Waste, Pacify's die sizes, Provoke's +2 die size, Execute's 1d12 (Power d12 now, not a roll times Power) and Fabricate's Body limit (15 × Power) scale too, and a Fabricated object is a real object with that Body.

**0.46.2:** the counter grapple numbers in Below scale with Wonder Power like every other bolded number: Sink and Burden need 2 × Power or higher, Entomb 3 × Power.

**0.46.1:** a grapple made by a spell or a Manifest (Sink, Gravity's Hold and the like) no longer takes up one of your hands; only an Unarmed grapple does.
