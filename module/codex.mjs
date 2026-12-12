/**
 * The Codex (pure, no Foundry globals): every element of the game as a page, built from the same tables the engine reads (the store, with the
 * world's changes), so it always shows what this world plays with. Pages have ids like `tree:martial-theory`, `entry:magic-slashing:cut` (the
 * same ids the spell catalog and the Wonders use), `tag:fast`, `weaponMaterial:iron`, `item:named.longsword`, `doc:rules/ch12-conditions/ignite`.
 * Anything can link to a page with `data-codex="<id>"` (the Codex window opens it), and journal text with `@Codex[<id or name>]{label}`.
 *
 * A page is { id, title, section, group, subtitle, hidden, blocks, keywords }: blocks are
 *   { kind: "md", md }               the docs' text (rendered by codex-md.mjs)
 *   { kind: "fields", rows: [[label, value, linkId?]] }
 *   { kind: "links", label, items: [{ id, label, note }] }
 *   { kind: "entries", label, items: [{ id, name, text, sub }] }   a tier's entries
 *   { kind: "table", head: [...], rows: [[...]] }      a cell may be { id, label }: a link
 *   { kind: "steps", items: [{ title, md, links }] }    numbered steps (the Quick Reference, making a character)
 *   { kind: "toc", label, groups: [{ label, items }] }  a chapter's pages
 * The pages are laid out as a book (codex-book.mjs): Quick Reference, Parts and chapters, Appendices. A block with `toc: true` is replaced by the
 * chapter's own list of pages when its page opens a chapter.
 * Sections are registered with `registerSection` (the A.B.C.s and anything new add their own).
 * Who reads what (`canRead`): a `hidden` page is one this world hides (the GM can ask to see those); a `gmOnly` page is for the GM alone
 * (everything in a Part marked gmOnly: the Bestiary). Players don't get either in the contents, the search or as a link, except the GM-only
 * pages of a creature they own (`ownPages`: a bound Omen's Ancestry, Background, trees and abilities).
 */
import { dataVersion } from "./store.mjs";
import { renderMarkdown, inline, escapeHtml, plainText } from "./codex-md.mjs";
import { RULE_DOCS } from "./rules-text.mjs";
import { TREES } from "./trees.mjs";
import { ARCHETYPES, coreFor, requiredTier, treeById } from "./skills.mjs";
import { ANCESTRIES, BACKGROUNDS, HOMELANDS, CIRCLES, ABC_RULES, BESTIARY_RULES, packageFor } from "./abc-rules.mjs";
import { STATS, SIZES, DAMAGE_TYPES, OBJECT_DENSITY, STAIN_VARIANTS } from "./rules.mjs";
import { RARITIES, WEAPON_TAGS, WEAPON_TYPES, WEIGHTS, THROW, RELOAD_RP, DAMAGE_CATEGORY, WEAPON_MATERIALS, ARMOR_WEIGHTS, ARMOR_MATERIALS } from "./martial.mjs";
import { CASTING_FORMS, FOCI_TYPES, SHROUD_TYPES, AFFIXES } from "./magic.mjs";
import { FORMS, KINDS, WONDERS } from "./mental-rules.mjs";
import { CATALOG, stripHeader } from "./spells.mjs";
import { COMBO_PAIRS, COMBO_GENERIC, COMBO_BONUS, COMBO_ILLUSION } from "./combos.mjs";
import { ITEM_CATALOG, ITEM_TYPES, isGenerated, entrySummary } from "./catalog.mjs";
import { parseEnergyCost, stripEnergyCost } from "./energy.mjs";
import { BOLD } from "./mental-bold.mjs";
import { buildBook } from "./codex-book.mjs";

export const slug = s => String(s ?? "").replace(/^#\s*/, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** Page ids for the things the rest of the system links to. */
export const codexId = {
  tree: id => `tree:${id}`,
  entry: (treeId, name) => `entry:${treeId}:${slug(name || "x")}`,
  weaponType: k => `weaponType:${k}`, tag: k => `tag:${k}`, weaponMaterial: k => `weaponMaterial:${k}`,
  armorWeight: k => `armorWeight:${k}`, armorMaterial: k => `armorMaterial:${k}`,
  castingForm: k => `castingForm:${k}`, foci: k => `foci:${k}`, shroud: k => `shroud:${k}`, affix: k => `affix:${k}`, form: k => `form:${k}`,
  density: k => `density:${k}`, stat: k => `stat:${k}`, size: n => `size:${n}`, damage: k => `damage:${k}`,
  status: k => `status:${k}`, item: key => `item:${key}`, combo: k => `combo:${k}`, archetype: k => `archetype:${k}`,
  doc: (doc, ch, sec) => `doc:${doc}/${ch}${sec ? `/${sec}` : ""}`
};

/** Where a rule lives in the Rules doc (for links from the conditions and core pages). */
export const RULE = {
  stats: ["ch6-stats"], statMinimums: ["ch6-stats", "stat-checks"], sizes: ["ch2-ancestry", "size-categories"],
  damage: ["ch11-combat-rules", "damage-rolls-types"], strengthened: ["ch11-combat-rules", "strengthened-weakened"],
  crouch: ["ch12-conditions", "crouch-prone"], ignite: ["ch12-conditions", "ignite"], stain: ["ch12-conditions", "stain"],
  slow: ["ch12-conditions", "slow-haste"], haste: ["ch12-conditions", "slow-haste"], grappling: ["ch11-combat-rules", "grappling"],
  gravity: ["ch13-objects-and-force", "gravity"], flight: ["ch13-objects-and-force", "flight"], objects: ["ch13-objects-and-force", "objects"],
  archetypes: ["ch3-archetypes"], abcs: ["ch2-ancestry"], backgrounds: ["ch5-background-and-culture"], tempHp: ["ch11-combat-rules", "temp-hp-and-shielding"]
};
/** Rules that moved to the Generic Groups doc: they live in the Tier 0 of a Group's Core tree. */
export const RULE_ENTRIES = {
  stealth: ["generic-stealth", "Stealthing"], stealthValue: ["generic-stealth", "Stealth Value"], sneakAttack: ["generic-stealth", "Sneak Attack"],
  fear: ["generic-resolve", "Fear"], hp: ["generic-endurance", "Health Points"], pain: ["generic-endurance", "Pain Threshold"],
  energy: ["generic-endurance", "Energy"], rest: ["generic-endurance", "Rest"], movement: ["generic-athletics", "Movement"],
  terrain: ["generic-athletics", "Rough/Difficult Terrain"], jumping: ["generic-athletics", "Jumping"], carrying: ["generic-athletics", "Carrying"],
  senses: ["generic-perception", "Senses"], spot: ["generic-perception", "Spot"], initiative: ["generic-initiative", "Initiative"], surprise: ["generic-initiative", "Surprise"]
};
const ruleId = key => (RULE[key] ? codexId.doc("rules", ...RULE[key]) : RULE_ENTRIES[key] ? codexId.entry(...RULE_ENTRIES[key]) : null);
/** A Rules doc chapter's title as the doc has it ("Ch6 - Stats"), for a link's label. */
const docTitle = chId => RULE_DOCS.find(d => d.id === "rules")?.chapters.find(c => c.id === chId)?.title ?? "Rules";

/** Statuses (token conditions): what each one is, as a rule or the tree ability that gives it. */
export const STATUS_SOURCES = {
  dead: { rule: "hp" }, unconscious: { rule: "pain" }, prone: { rule: "crouch" }, crouch: { rule: "crouch" }, falling: { rule: "gravity" }, flying: { rule: "flight" },
  stealth: { rule: "stealth" }, halfStealth: { rule: "stealthValue" }, fullStealth: { rule: "stealthValue" }, fear: { rule: "fear" }, surprised: { rule: "surprise" }, grappled: { rule: "grappling" },
  psychedUp: { entry: "Psych Up" }, calmedDown: { entry: "Calm Down" }, limber: { entry: "Limber" }, carefulSteps: { entry: "Careful Steps" },
  berserk: { entry: "Berserk" }, seeingRed: { entry: "Seeing Red" }, unstoppable: { entry: "Unstoppable" }, properStance: { entry: "Proper Stance" },
  fishy: { entry: "Like Shooting Fish" }, sliced: { entry: "Slice" }, taunted: { entry: "Taunt" }, quickened: { entry: "Quicken" },
  infected: { text: "Infected: a marker for an infection (a Bloomrot Omen's, for one). It lasts a day of world time, and any heat damage the creature takes clears it. How it spreads is up to the GM." },
  pinned: { text: "Pinned: a Smear (Bestiary, Chaos T2) held still by iron, an Order Manifest, its true name or an Order effigy. Until the end of its next turn it can't Split, and it can be grappled (an unpinned one can't be)." },
  dormant: { text: "Dormant: a Bestiary creature that has spent itself (a Bloomrot's Sporing, a Burgeon's Seed). It leaves the fight and can't act; after a day of world time (or when the GM removes the status) it regrows, back at full HP." }
};
/** The stacking conditions on a character (not token statuses). */
const CONDITIONS = { ignite: { name: "Ignite", rule: "ignite" }, stain: { name: "Stain", rule: "stain" }, slow: { name: "Slow", rule: "slow" }, haste: { name: "Haste", rule: "haste" } };

/** The book's first page: its table of contents. */
export const HOME = "book:contents";
const SECTIONS = [];
let cache = null;
let statusList = [];
/** Add a section of pages: { id, label, icon, order, build(ctx) → pages }. */
export function registerSection(section) {
  const i = SECTIONS.findIndex(s => s.id === section.id);
  if (i >= 0) SECTIONS.splice(i, 1, section); else SECTIONS.push(section);
  cache = null;
}

const fieldsBlock = rows => ({ kind: "fields", rows: rows.filter(r => r && r[1] !== undefined && r[1] !== null && r[1] !== "") });
const linksBlock = (label, items) => ({ kind: "links", label, items: items.filter(Boolean) });
const md = text => (text ? { kind: "md", md: String(text) } : null);
const tagText = tags => Object.entries(tags ?? {}).map(([k, v]) => `${WEAPON_TAGS[k]?.label ?? k}${v === 2 ? "+" : ""}`).join(", ");
const tagLinks = tags => Object.entries(tags ?? {}).map(([k, v]) => ({ id: codexId.tag(k), label: `${WEAPON_TAGS[k]?.label ?? k}${v === 2 ? "+" : ""}` }));
const treeExists = id => TREES.some(t => t.id === id);
const weaponTree = k => (k === "unarmed" ? "martial-brawling-methods" : `martial-${k}-weapons`);
const armorTree = w => `martial-${w}-armor`;
const school = treeId => treeId.replace(/^magic-/, "");

/* ---------------- An entry's text, for reading ---------------- */

/** What an Energy cost says ("half of your Scaling Stat min"), from an entry's text. */
const costOf = text => (parseEnergyCost(text ?? "") ? (/Cost:\s*Energy equal to ([^.]*)\./i.exec(text)?.[1] ?? "").trim() : "");
/** Dice (2d6) and AP/RP costs stand out in a paragraph. */
const emphasize = t => {
  // Already-bold spans (between the private-use marks  and ) are kept whole; dice and AP/RP costs elsewhere are bolded.
  const parts = String(t ?? "").split(/([^]*)/);
  return parts.map(p => (p.startsWith("") ? `**${p.slice(1, -1)}**`
    : p.replace(/\b(\d+d\d+)\b/g, "**$1**").replace(/\b(\d+(?:\s*(?:\/|or)\s*\d+)?)\s?(AP|RP)\b/g, "**$1 $2**"))).join("");
};
/**
 * A skill tree entry's text in parts: what it does, then its Enhanced and Ritual parts on their own. The Energy cost and a spell's Threshold line
 * are left out (the page shows them above the text).
 */
export function entryParts(text, { spell = false, name = null } = {}) {
  let t = stripEnergyCost(String(text ?? ""));
  if (spell) t = stripHeader(t);
  t = boldSpans(t, name);
  const bits = t.split(/\s*\b(Enhanced|Ritual):\s*/);
  return { main: emphasize(bits[0].trim()), extra: bits.slice(1).reduce((out, b, i, a) => (i % 2 ? out : [...out, { label: b, text: emphasize(String(a[i + 1] ?? "").trim()) }]), []) };
}
/** A Mental entry's bolded numbers (the doc's bold, kept in mental-bold.mjs), marked so they render bold; dice inside them aren't marked twice. */
function boldSpans(text, name) {
  let t = String(text ?? "");
  for (const span of (name && BOLD[name]) || []) {
    const i = t.indexOf(span);
    if (i >= 0) t = `${t.slice(0, i)}${span}${t.slice(i + span.length)}`;
  }
  return t;
}
const isSpellText = text => /^(?:X\+1|\d+(?:-\d+)?) Threshold, [^.]*\b(Core Spell|Spell Mod)\b/.test(String(text ?? ""));

/* ---------------- Sections ---------------- */

registerSection({ id: "rules", label: "Rules", icon: "fa-solid fa-book", order: 0, build() {
  const pages = [];
  for (const doc of RULE_DOCS) {
    for (const ch of doc.chapters) {
      const group = doc.id === "rules" ? ch.title : `Equipment: ${ch.title}`;
      const chId = codexId.doc(doc.id, ch.id);
      pages.push({ id: chId, title: ch.title, section: "rules", group, chapter: true, blocks: [md(ch.intro),
        ch.sections.length ? { ...linksBlock("Sections", ch.sections.map(s => ({ id: codexId.doc(doc.id, ch.id, s.id), label: s.title }))), toc: true } : null,
        // Ch2 (Ancestry) and Ch5 (Background and Culture) point at the Ancestries section, where each Ancestry, Background and Culture has its page.
        ["ch2-ancestry", "ch5-background-and-culture"].includes(ch.id) ? linksBlock("In the Codex", [{ id: "abc:rules", label: "Ancestry, Background and Culture: every one of them" }]) : null].filter(Boolean) });
      for (const s of ch.sections) pages.push({ id: codexId.doc(doc.id, ch.id, s.id), title: s.title, section: "rules", group, parent: chId, subtitle: ch.title, blocks: [md(s.md)].filter(Boolean) });
    }
  }
  return pages;
} });

registerSection({ id: "basics", label: "Basics", icon: "fa-solid fa-dice-d20", order: 1, build() {
  const pages = [];
  for (const [k, s] of Object.entries(STATS)) {
    const scaling = [
      ...Object.entries(WEIGHTS).filter(([, w]) => w.stat === k).map(([, w]) => ({ id: codexId.doc("equipment", "martial-weapons", "weapon-info"), label: `${w.label} weapons` })),
      ...Object.entries(CASTING_FORMS).filter(([, f]) => f.stat === k).map(([fk, f]) => ({ id: codexId.castingForm(fk), label: `${f.label} Foci` })),
      ...Object.entries(KINDS).filter(([, x]) => x.stat === k).map(([, x]) => ({ id: "section:mental", label: `${x.label} Wonders` }))
    ];
    pages.push({ id: codexId.stat(k), title: s.label, section: "basics", group: "Stats", subtitle: `${s.group} · ${s.abbr}`,
      blocks: [fieldsBlock([["Abbreviation", s.abbr], ["Group", s.group]]), scaling.length ? linksBlock("Scales", scaling) : null,
        linksBlock("Rules", [{ id: ruleId("stats"), label: docTitle("ch6-stats") }, { id: ruleId("statMinimums"), label: "Stat Minimums" }])].filter(Boolean) });
  }
  for (const [n, z] of Object.entries(SIZES)) pages.push({ id: codexId.size(n), title: `Size ${n}`, section: "basics", group: "Sizes",
    blocks: [fieldsBlock([["Space", z.space], ["Height", z.height ? `${z.height} ft` : ""], ["Max move", `${z.maxMove} ft per AP`], ["Melee range", `${z.melee} ft`], ["Rations a day", z.rations],
      ["Physical attacks", z.physical > 0 ? `${z.physical === 1 ? "" : "doubly "}Strengthened` : z.physical < 0 ? `${z.physical === -1 ? "" : "doubly "}Weakened` : "normal"]]),
    linksBlock("Rules", [{ id: ruleId("sizes"), label: "Size Categories" }])] });
  for (const [k, label] of Object.entries(DAMAGE_TYPES)) pages.push({ id: codexId.damage(k), title: label, section: "basics", group: "Damage types",
    blocks: [fieldsBlock([["Category", DAMAGE_CATEGORY[k] ? DAMAGE_CATEGORY[k][0].toUpperCase() + DAMAGE_CATEGORY[k].slice(1) : ""]]),
      linksBlock("Rules", [{ id: ruleId("damage"), label: "Damage Rolls/Types" }, { id: ruleId("strengthened"), label: "Strengthened/Weakened" }])] });
  for (const [k, c] of Object.entries(CONDITIONS)) pages.push({ id: codexId.status(k), title: c.name, section: "basics", group: "Conditions", redirect: ruleId(c.rule),
    blocks: [linksBlock("Rules", [{ id: ruleId(c.rule), label: c.name }])] });
  for (const [k, v] of Object.entries(STAIN_VARIANTS)) pages.push({ id: codexId.status(`stain-${k}`), title: v.label, section: "basics", group: "Conditions",
    blocks: [fieldsBlock([["To remove", v.ap == null ? "Can't be removed" : `${v.ap} AP`]]), linksBlock("Rules", [{ id: ruleId("stain"), label: "Stain" }])] });
  return pages;
} });

registerSection({ id: "trees", label: "Skill trees", icon: "fa-solid fa-sitemap", order: 2, build() {
  const pages = [];
  for (const a of ARCHETYPES) {
    const trees = TREES.filter(t => t.archetype === a.id);
    pages.push({ id: codexId.archetype(a.id), title: a.id === "generic" ? "Generic Groups" : a.label, section: "trees", group: a.label, archetypePage: true,
      blocks: [a.placeholder ? md(a.placeholder) : null, { ...linksBlock("Skill trees", trees.map(t => ({ id: codexId.tree(t.id), label: t.name, note: needs(t) }))), toc: a.id !== "ancestry" },
        linksBlock("Rules", [{ id: ruleId("archetypes"), label: docTitle("ch3-archetypes") }])].filter(Boolean) });
    for (const t of trees) {
      const tierBlocks = t.tiers.map(tier => ({ kind: "entries", label: `Tier ${tier.tier}${tier.free ? " (free)" : ""}`, summary: tier.summary ?? "",
        items: tier.entries.map(e => ({ id: codexId.entry(t.id, e.name), name: e.name ?? "", text: e.text ?? "", sub: e.sub ?? [], cost: costOf(e.text), bold: t.archetype === "mental" })) }));
      const anc = t.archetype === "ancestry";
      pages.push({ id: codexId.tree(t.id), title: t.name, section: "trees", group: t.group ? `Generic: ${coreFor(t)?.name}` : a.label, badge: t.rulesOnly ? "Rules" : t.core ? "Core tree" : t.theory ? "Theory" : "Skill tree",
        subtitle: anc ? `${t.core ? "Ancestry core tree (Tier 0 is free)" : t.requiresTree ? `Needs ${needs(t)}` : t.lineage ? "Lineage tree" : "Ancestry tree"} · ${t.replacesCore ? "Every Wasteling (in place of its core)" : (t.ancestries ?? []).map(x => ANCESTRIES[x]?.name ?? x).join(", ")}`
          : t.core ? "Generic Group Core tree (Tier 0 is free)" : t.theory ? `${a.label} Theory` : needs(t) ? `Needs ${needs(t)}` : a.label,
        hidden: !!t.hidden, blocks: [...tierBlocks, t.table?.rows?.length ? { kind: "table", label: t.table.title, head: ["Roll", t.table.title ?? "Effect"], rows: t.table.rows.map(r => [r[0], r[1]]) } : null].filter(Boolean) });
      for (const tier of t.tiers) for (const e of tier.entries) pages.push(entryPage(t, tier, e));
    }
  }
  return pages;
} });

/* ---------------- Ancestry, Background and Culture (Flow State - ABCs) ---------------- */

registerSection({ id: "abcs", label: "Ancestries", icon: "fa-solid fa-people-group", order: 3, build() {
  const pages = [];
  const tree = id => ({ id: codexId.tree(id), label: treeById(id)?.name ?? id });
  const rules = ABC_RULES?.tiers?.[0]?.entries ?? [];
  pages.push({ id: "abc:rules", title: "Ancestry, Background and Culture", section: "abcs", group: "Rules", badge: "Rules",
    blocks: [{ kind: "entries", label: "Tier 0 (free)", items: rules.map(e => ({ id: codexId.entry("ancestry-abc-rules", e.name), name: e.name, text: e.text, sub: e.sub ?? [] })) },
      { ...linksBlock("Ancestries", Object.values(ANCESTRIES).filter(x => !x.hidden && !x.bestiary).map(x => ({ id: `abc:ancestry:${x.id}`, label: x.name }))), toc: true }] });
  // Flow State - Bestiary: the world's creatures (Omens and Heralds of a Wonder...), for the GM's NPCs.
  const brules = BESTIARY_RULES?.tiers?.[0]?.entries ?? [];
  if (brules.length) pages.push({ id: "abc:bestiary", title: "Bestiary", section: "abcs", group: "Bestiary", badge: "Rules",
    blocks: [{ kind: "entries", label: "Tier 0 (free)", items: brules.map(e => ({ id: codexId.entry("ancestry-bestiary-rules", e.name), name: e.name, text: e.text, sub: e.sub ?? [] })) },
      { ...linksBlock("Creatures", Object.values(ANCESTRIES).filter(x => !x.hidden && x.bestiary).map(x => ({ id: `abc:ancestry:${x.id}`, label: `${x.name}${x.coreName ? ` (${x.coreName})` : ""}` }))), toc: true }] });
  for (const a of Object.values(ANCESTRIES)) {
    const wonder = a.bestiary ? TREES.find(t => t.archetype === "mental" && t.name.replace(/\s*\((dream|nightmare)\)$/i, "") === (a.wonderName ?? a.name)) : null;
    pages.push({ id: `abc:ancestry:${a.id}`, title: a.bestiary && a.coreName ? `${a.name} (${a.coreName})` : a.name, section: "abcs", group: a.bestiary ? "Bestiary" : "Ancestries",
      badge: a.bestiary ? "Creature" : "Ancestry", hidden: !!a.hidden, subtitle: a.sizes ? Object.entries(a.sizes).map(([k, n]) => `${k[0].toUpperCase()}${k.slice(1)}: Size ${n}`).join(" · ") : `Size ${a.size}`,
      blocks: [fieldsBlock(a.profile.filter(p => !["Backgrounds", "Homelands"].includes(p.name)).map(p => [p.name, p.text])),
        linksBlock("Skill trees", a.trees.map(tree)),
        wonder ? linksBlock("Its Wonder", [{ id: codexId.tree(wonder.id), label: wonder.name }]) : null,
        linksBlock("Backgrounds", (a.backgrounds ?? []).filter(b => BACKGROUNDS[b]).map(b => ({ id: `abc:background:${b}`, label: BACKGROUNDS[b].name }))),
        linksBlock("Homelands", HOMELANDS.filter(h => h.ancestry === a.id).map(h => ({ id: `abc:homeland:${h.id}`, label: h.name })))].filter(Boolean) });
  }
  for (const b of Object.values(BACKGROUNDS)) {
    const avail = b.available === "all" ? "Every Ancestry" : (b.available ?? []).map(x => ANCESTRIES[x]?.name ?? x).join(", ");
    const pkg = packageFor(b.id, null);
    pages.push({ id: `abc:background:${b.id}`, title: b.name, section: "abcs", group: b.bestiary ? "Bestiary" : "Backgrounds", badge: b.bestiary ? "Bestiary Background" : "Background", hidden: !!b.hidden, subtitle: avail,
      blocks: [fieldsBlock(Object.entries(b.text ?? {}).map(([k, v]) => [k, v])),
        pkg?.items?.length ? linksBlock("Starting trees", pkg.items.filter(i => i.tree).map(i => ({ ...tree(treeByNameSafe(i.tree)), note: `Tier ${i.tier}` }))) : null,
        linksBlock("Circles", CIRCLES.filter(c => c.background === b.id).map(c => ({ id: `abc:circle:${c.id}`, label: c.name })))].filter(Boolean) });
  }
  for (const h of HOMELANDS) pages.push({ id: `abc:homeland:${h.id}`, title: h.name, section: "abcs", group: h.ancestry ? `Homelands: ${ANCESTRIES[h.ancestry]?.name ?? h.ancestry}` : "Homelands: Shared", badge: "Homeland", hidden: !!h.hidden, blocks: [md(h.text)] });
  for (const c of CIRCLES) pages.push({ id: `abc:circle:${c.id}`, title: c.name, section: "abcs", group: c.background ? "Circles: Backgrounds" : "Circles: Shared", badge: "Circle", hidden: !!c.hidden,
    subtitle: c.background ? BACKGROUNDS[c.background]?.name ?? "" : "", blocks: [c.text ? md(c.text) : md("*Not described in the doc yet.*")].filter(Boolean) });
  return pages;
} });
/** A Background's tree name → its id (the Codex only links trees it knows). */
function treeByNameSafe(name) {
  const n = String(name).toLowerCase();
  return TREES.find(t => t.archetype !== "ancestry" && (t.name.toLowerCase() === n || t.name.toLowerCase().replace(/\s*\((dream|nightmare)\)$/, "") === n))?.id ?? "";
}

/** What opens a tree: "Theory Tier 2", "Stealth Tier 1", "Perception Tier 1, 3 or 5 (Heightened, Primary or Secondary Sight)". */
function needs(t) {
  if (t.archetype === "ancestry") return t.requiresTree ? `${treeById(t.requiresTree.id)?.name} Tier ${t.requiresTree.tier}` : t.core ? "Core" : (t.ancestries ?? []).map(a => ANCESTRIES[a]?.name ?? a).join(" or ");
  if (t.core) return "Core";
  if (t.theory) return "Theory";
  const r = t.senseRequires;
  if (r) return `${coreFor(t)?.name} Tier ${r.heightened}, ${r.primary} or ${r.secondary} (Heightened, Primary or Secondary ${cap(r.sense)})`;
  return t.group ? `${coreFor(t)?.name} Tier ${requiredTier(t)}` : t.requires ? `Theory Tier ${t.requires}` : "";
}

/** A skill tree entry: its text, cost, and (spells, Wonders) what it is in play. */
function entryPage(tree, tier, e) {
  const id = codexId.entry(tree.id, e.name);
  const sid = id.slice("entry:".length);
  const blocks = [];
  const cost = costOf(e.text);
  const spell = CATALOG.find(s => s.id === sid);
  const wonder = WONDERS.find(w => w.id === tree.id);
  const mode = wonder?.modes.find(m => m.id === sid);
  const tenet = wonder?.tenet?.id === sid;
  const threshold = spell ? `${spell.replicate ? "X+1" : spell.min === spell.max ? spell.min : `${spell.min}–${spell.max}`}` : "";
  blocks.push(fieldsBlock([["Tree", tree.name, codexId.tree(tree.id)], ["Tier", tier.tier], ["Energy", cost ? `Equal to ${cost}` : ""],
    spell ? ["Threshold", threshold] : null, spell?.attack ? ["Attack", spell.attack] : null,
    spell ? ["Tags", [spell.universal && "Universal", spell.stackable && "Stackable", spell.replacement && "Replacement", spell.uncombinable && "Uncombinable"].filter(Boolean).join(", ")] : null,
    mode || tenet ? ["Wonder", `${KINDS[wonder.kind]?.label} · scales with ${KINDS[wonder.kind]?.statLabel}`] : null]));
  // A Mode's text holds its sub-points (Cultivate's Thorn and Thrift): they're listed under it instead.
  const modeBase = mode ? (e.sub ?? []).reduce((t, s) => t.replace(s, ""), mode.base).replace(/\s{2,}/g, " ").trim() : null;
  const parts = entryParts(mode ? modeBase : e.text, { spell: !!spell, name: tree.archetype === "mental" ? e.name : null });
  blocks.push(md(parts.main));
  if (e.sub?.length) blocks.push({ kind: "md", md: e.sub.map(s => `- ${emphasize(boldSpans(s, tree.archetype === "mental" ? e.name : null))}`).join("\n") });
  for (const x of parts.extra) blocks.push({ kind: "callout", label: x.label, md: x.text });
  for (const tb of e.tables ?? []) blocks.push({ kind: "table", label: tb.title, head: tb.head, rows: tb.rows });
  if (mode?.enhanced) blocks.push({ kind: "callout", label: "Enhanced", md: emphasize(boldSpans(mode.enhanced, e.name)) });
  if (spell?.kind === "core") {
    const me = school(tree.id);
    const pairs = Object.keys(COMBO_PAIRS).filter(k => k.split("+").includes(me));
    blocks.push(linksBlock("Combos", [...pairs.map(k => ({ id: codexId.combo(k), label: comboTitle(k) })),
      ...Object.keys(COMBO_GENERIC).map(k => ({ id: codexId.combo(`any-${k}`), label: `${cap(me)} + ${cap(k)} (any Core)` }))]));
    if (COMBO_BONUS[me]) blocks.push({ kind: "callout", label: "As a Combo bonus", md: emphasize(COMBO_BONUS[me]) });
    if (COMBO_ILLUSION[me]) blocks.push({ kind: "callout", label: "Illusion Combo", md: emphasize(COMBO_ILLUSION[me]) });
  }
  const badge = spell ? (spell.kind === "core" ? "Core Spell" : "Spell Mod") : mode ? "Mode" : tenet ? "Tenet" : cost ? "Ability" : null;
  return { id, title: e.name || `${tree.name}, Tier ${tier.tier}`, section: "trees", group: null, parent: codexId.tree(tree.id), subtitle: `${tree.name} · Tier ${tier.tier}`, badge,
    hidden: !!tree.hidden, keywords: [tree.name], blocks: blocks.filter(Boolean) };
}
/** Rich text (an old item's description) as plain lines, so nothing in it runs as markup. */
const htmlToText = h => String(h ?? "").replace(/<\s*br\s*\/?>/gi, "\n").replace(/<\/(p|div|li|h\d)>/gi, "\n\n").replace(/<[^>]+>/g, "")
  .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim();
const cap = s => String(s).replace(/(^|[-\s])(\w)/g, (m, a, b) => `${a === "-" ? " " : a}${b.toUpperCase()}`);
const comboTitle = k => k.split("+").map(cap).join(" + ");

registerSection({ id: "magic", label: "Magic", icon: "fa-solid fa-wand-sparkles", order: 3, build() {
  const pages = [];
  const coreOf = s => CATALOG.find(c => c.kind === "core" && school(c.treeId) === s);
  for (const [k, c] of Object.entries(COMBO_PAIRS)) {
    pages.push({ id: codexId.combo(k), title: comboTitle(k), section: "magic", group: "Combo spells", subtitle: c.head,
      blocks: [md(c.text), linksBlock("Cores", k.split("+").map(s => { const core = coreOf(s); return core ? { id: `entry:${core.id}`, label: `${core.name} (${core.school})` } : null; }))] });
  }
  for (const [k, c] of Object.entries(COMBO_GENERIC)) pages.push({ id: codexId.combo(`any-${k}`), title: `${cap(k)} + any Core`, section: "magic", group: "Combo spells", subtitle: c.head,
    blocks: [md(c.text), k === "illusion" ? { kind: "table", head: ["Core", "Illusion effect"], rows: Object.entries(COMBO_ILLUSION).map(([s, t]) => [cap(s), t]) } : null,
      ["summoning", "animation", "creation", "geomancy"].includes(k) ? { kind: "table", head: ["Core", "Bonus"], rows: Object.entries(COMBO_BONUS).map(([s, t]) => [cap(s), t]) } : null].filter(Boolean) });
  return pages;
} });

registerSection({ id: "mental", label: "Mental", icon: "fa-solid fa-brain", order: 4, build() {
  const pages = [{ id: "section:mental", title: "Wonders", section: "mental", group: "Wonders",
    blocks: Object.entries(KINDS).map(([k, x]) => linksBlock(`${x.label} Wonders (scale with ${x.statLabel})`, WONDERS.filter(w => w.kind === k).map(w => ({ id: codexId.tree(w.id), label: w.name,
      note: [w.modes.map(m => m.name).join(", "), w.tenet ? `Tenet: ${w.tenet.name}` : ""].filter(Boolean).join(" · ") })))) }];
  return pages;
} });

/** The page about natural items (a body part, a Summon's arms, an Omen's Icon). */
export const NATURAL_PAGE = "equipment:natural";
registerSection({ id: "equipment", label: "Equipment", icon: "fa-solid fa-shield-halved", order: 5, build() {
  const pages = [{ id: NATURAL_PAGE, title: "Natural items", section: "equipment", group: "Items", badge: "Rule", keywords: ["natural", "grade"],
    blocks: [md("A **natural** item is part of a creature: a Summon's arms and skin, an Animation's body, an Omen's Icon, or anything the GM marks Natural on its sheet (weapons, armor, Foci, Shrouds, Affixes and Icons).\n\n"
      + "- It has **no Grade**: it scales with its stat **uncapped** (a weapon's Strength or Dexterity, armor's Constitution, a Foci's Reach or Grasp, a Shroud's Build, an Icon's Willpower and its Tenet's stat).\n"
      + "- Anything that counts its Grade (Durability, Limit, a Foci's effects) counts **one Grade per 10** of that stat.\n"
      + "- It can't be dropped, sold or regraded, and a natural weapon can't be thrown unless it returns.")] }];
  const vis = t => Object.entries(t);
  for (const [k, w] of vis(WEAPON_TYPES)) {
    const rows = [];
    for (const [wk, wt] of Object.entries(WEIGHTS)) {
      const r = w[wk];
      if (!r) continue;
      rows.push([wt.label, `${STATS[wt.stat]?.abbr ?? ""}`, `${wt.ap} AP`, `d${r.die}`, w.ranged ? `${r.range} ft` : r.throw ? `${THROW[r.throw]?.label ?? r.throw} (${THROW[r.throw]?.range ?? "?"} ft)` : "—",
        ...(w.ranged ? [`${cap(r.reload ?? "")} (${RELOAD_RP[r.reload] ?? "?"} RP)`] : []), tagText(r.tags) || "—"]);
    }
    const tags = [...new Map([...tagLinks(w.light?.tags), ...tagLinks(w.heavy?.tags)].map(t => [t.id, t])).values()];
    pages.push({ id: codexId.weaponType(k), title: w.label, section: "equipment", group: "Weapon types", subtitle: w.ranged ? "Ranged" : "Melee", hidden: !!w.hidden,
      blocks: [{ kind: "table", head: ["Weight", "Scaling", "Attack", "Die", w.ranged ? "Range" : "Throw", ...(w.ranged ? ["Reload"] : []), "Tags"], rows }, linksBlock("Tags", tags), treeExists(weaponTree(k)) ? linksBlock("Skill tree", [{ id: codexId.tree(weaponTree(k)), label: TREES.find(t => t.id === weaponTree(k)).name }]) : null,
        linksBlock("Rules", [{ id: codexId.doc("equipment", "martial-weapons", "weapon-info"), label: "Weapon Info" }])].filter(Boolean) });
  }
  for (const [k, t] of vis(WEAPON_TAGS)) {
    const users = Object.entries(WEAPON_TYPES).filter(([, w]) => w.light?.tags?.[k] || w.heavy?.tags?.[k]).map(([wk, w]) => ({ id: codexId.weaponType(wk), label: w.label,
      note: [w.light?.tags?.[k] ? `Light${w.light.tags[k] === 2 ? "+" : ""}` : "", w.heavy?.tags?.[k] ? `Heavy${w.heavy.tags[k] === 2 ? "+" : ""}` : ""].filter(Boolean).join(", ") }));
    pages.push({ id: codexId.tag(k), title: t.label, section: "equipment", group: "Weapon tags", hidden: !!t.hidden,
      blocks: [md(t.base), t.plus ? { kind: "md", md: `**${t.label}+:** ${t.plus}` } : null, linksBlock("Weapon types with it", users)].filter(Boolean) });
  }
  const matPage = (kind, k, m, weights, group) => ({ id: kind === "weapon" ? codexId.weaponMaterial(k) : codexId.armorMaterial(k), title: m.label, section: "equipment", group, hidden: !!m.hidden,
    subtitle: RARITIES[m.rarity] ?? m.rarity,
    blocks: [fieldsBlock([["Rarity", RARITIES[m.rarity] ?? m.rarity], ...Object.entries(m.weights ?? {}).map(([w, s]) => [`${weights[w]?.label ?? w}`, `Durability ${s.dur} · Limit ${s.limit} per Grade`])]),
      md(m.effect), linksBlock("Rules", [{ id: codexId.doc("equipment", kind === "weapon" ? "martial-weapons" : "martial-armor", kind === "weapon" ? "weapon-material-info" : "armor-info"), label: kind === "weapon" ? "Weapon Material Info" : "Armor Info" }])].filter(Boolean) });
  for (const [k, m] of vis(WEAPON_MATERIALS)) pages.push(matPage("weapon", k, m, WEIGHTS, "Weapon materials"));
  for (const [k, w] of vis(ARMOR_WEIGHTS)) pages.push({ id: codexId.armorWeight(k), title: `${w.label} armor`, section: "equipment", group: "Armor",
    blocks: [fieldsBlock([["Stealth", w.stealthDis === Infinity ? "Automatically fails" : w.stealthDis ? `${w.stealthDis} Disadvantage` : "No penalty"], ["Speed", `−${w.speedPct}%`], ["Time to put on", w.don]]),
      linksBlock("Materials", Object.entries(ARMOR_MATERIALS).filter(([, m]) => m.weights?.[k] && !m.hidden).map(([mk, m]) => ({ id: codexId.armorMaterial(mk), label: m.label, note: `Durability ${m.weights[k].dur} · Limit ${m.weights[k].limit}` }))),
      treeExists(armorTree(k)) ? linksBlock("Skill tree", [{ id: codexId.tree(armorTree(k)), label: TREES.find(t => t.id === armorTree(k)).name }]) : null].filter(Boolean) });
  for (const [k, m] of vis(ARMOR_MATERIALS)) pages.push(matPage("armor", k, m, ARMOR_WEIGHTS, "Armor materials"));
  for (const [k, f] of vis(CASTING_FORMS)) pages.push({ id: codexId.castingForm(k), title: f.label, section: "equipment", group: "Foci", subtitle: "Casting form", blocks: [md(f.text),
    linksBlock("Foci", Object.entries(FOCI_TYPES).filter(([, x]) => x.form === k && !x.hidden).map(([fk, x]) => ({ id: codexId.foci(fk), label: x.label })))] });
  for (const [k, x] of vis(FOCI_TYPES)) pages.push({ id: codexId.foci(k), title: x.label, section: "equipment", group: "Foci", subtitle: `${CASTING_FORMS[x.form]?.label ?? x.form} Foci`, hidden: !!x.hidden,
    blocks: [fieldsBlock([["Casting form", CASTING_FORMS[x.form]?.label, codexId.castingForm(x.form)], ["Durability", `${x.dur} per Grade`], ["Limit", `${x.limit} per Grade`], ["Free Affixes", x.free], ["Doubles an Affix", x.plus ? "Yes" : ""]]),
      md(x.effect), linksBlock("Rules", [{ id: codexId.doc("equipment", "magic-foci", "foci-info"), label: "Foci Info" }])].filter(Boolean) });
  for (const [k, x] of vis(SHROUD_TYPES)) pages.push({ id: codexId.shroud(k), title: x.label, section: "equipment", group: "Shrouds", hidden: !!x.hidden,
    blocks: [fieldsBlock([["Durability", x.dur], ["Limit", x.limit], ["Free Affixes", x.free], ["Doubles an Affix", x.plus ? "Yes" : ""]]), md(x.effect),
      linksBlock("Rules", [{ id: codexId.doc("equipment", "magic-shrouds", "shroud-info"), label: "Shroud Info" }])].filter(Boolean) });
  for (const [k, x] of vis(AFFIXES)) pages.push({ id: codexId.affix(k), title: x.label, section: "equipment", group: "Affixes", subtitle: RARITIES[x.rarity] ?? x.rarity, hidden: !!x.hidden,
    blocks: [fieldsBlock([["Rarity", RARITIES[x.rarity] ?? x.rarity]]), x.foci ? { kind: "md", md: `**Offensive (through your Foci):** ${x.foci}` } : null, x.shroud ? { kind: "md", md: `**Defensive (through your Shroud):** ${x.shroud}` } : null,
      linksBlock("Rules", [{ id: codexId.doc("equipment", "magic-affixes"), label: "Magic Affixes" }])].filter(Boolean) });
  for (const [k, x] of vis(FORMS)) pages.push({ id: codexId.form(k), title: x.name, section: "equipment", group: "Icon Forms", subtitle: `${KINDS[x.align]?.label ?? x.align} Form · ${x.rarity}`, hidden: !!x.hidden,
    blocks: [md(x.ward), x.enhance ? { kind: "md", md: `**Enhanced:** ${x.enhance}` } : null, linksBlock("Rules", [{ id: codexId.doc("equipment", "mental-icons", "icon-info"), label: "Icon Info" }])].filter(Boolean) });
  for (const [k, d] of vis(OBJECT_DENSITY)) pages.push({ id: codexId.density(k), title: d.label, section: "equipment", group: "Object densities",
    blocks: [fieldsBlock([["Durability", `Body × ${d.durability}`], ["Limit", `Body × ${d.limit}`]]), linksBlock("Rules", [{ id: ruleId("objects"), label: "Objects" }])] });
  // Items: named entries are listed; generated ones have pages too (search finds them), shown with what they're made of.
  for (const [key, e] of Object.entries(ITEM_CATALOG)) {
    const s = e.system ?? {};
    const parts = e.type === "weapon" ? [[`Type`, WEAPON_TYPES[s.weaponType]?.label, codexId.weaponType(s.weaponType)], ["Weight", WEIGHTS[s.weight]?.label], ["Material", WEAPON_MATERIALS[s.material]?.label, codexId.weaponMaterial(s.material)]]
      : e.type === "armor" ? [["Armor", ARMOR_WEIGHTS[s.weight]?.label, codexId.armorWeight(s.weight)], ["Material", ARMOR_MATERIALS[s.material]?.label, codexId.armorMaterial(s.material)]]
      : e.type === "foci" ? [["Foci", FOCI_TYPES[s.fociType]?.label, codexId.foci(s.fociType)]] : e.type === "shroud" ? [["Shroud", SHROUD_TYPES[s.shroudType]?.label, codexId.shroud(s.shroudType)]]
      : e.type === "icon" ? [["Form", FORMS[s.form]?.name, codexId.form(s.form)]] : e.type === "affix" ? [["Affix", AFFIXES[s.affix]?.label, codexId.affix(s.affix)]]
      : [["Ammunition for", s.ammoType ? WEAPON_TYPES[s.ammoType]?.label : "", s.ammoType ? codexId.weaponType(s.ammoType) : null], ["Body", s.body || ""]];
    pages.push({ id: codexId.item(key), title: e.name, section: "equipment", group: isGenerated(key) ? null : "Items", subtitle: `${ITEM_TYPES[e.type]?.one ?? e.type} · ${RARITIES[e.rarity] ?? e.rarity}`,
      hidden: !!e.hidden, img: e.img, listed: !isGenerated(key),
      blocks: [fieldsBlock([...parts, ["Rarity", RARITIES[e.rarity] ?? e.rarity], ["Weight", e.pounds != null ? `${e.pounds} lb` : ""], ["Volume", e.volume != null ? `${e.volume} ft³` : ""], ["Price", e.price ?? ""]]),
        { kind: "md", md: entrySummary(e, { CASTING_FORMS, tagLabel: t => WEAPON_TAGS[t]?.label ?? t }) }, e.description ? md(htmlToText(e.description)) : null].filter(Boolean) });
  }
  return pages;
} });

registerSection({ id: "statuses", label: "Statuses", icon: "fa-solid fa-person-falling", order: 6, build(ctx) {
  return (ctx.statuses ?? []).map(s => {
    const src = STATUS_SOURCES[s.id] ?? {};
    const target = src.rule ? ruleId(src.rule) : src.entry ? ctx.byName(src.entry) : null;
    return { id: codexId.status(s.id), title: s.name, section: "statuses", group: "Statuses", img: s.img, embed: target,
      blocks: target ? [] : [md(src.text ?? "A status a GM or an ability sets.")] };
  });
} });

/* ---------------- The index ---------------- */

/** The statuses Foundry knows (CONFIG.statusEffects); the Foundry side hands them in. */
export function setStatuses(list) { statusList = (list ?? []).map(s => ({ id: s.id, name: s.name ?? s.label ?? s.id, img: s.img ?? s.icon })); cache = null; }

/**
 * Build (or reuse) the index: every page by id, a name lookup, the book (its Parts, chapters and reading order) and the navigation tree made from
 * it: nav = [{ id, label, icon, page, flat, groups: [{ key, label, page, ids, items: [{ id } | { head }] }] }]. It's rebuilt when the world data changes.
 */
export function codexIndex() {
  if (cache && cache.version === dataVersion) return cache;
  const pages = new Map(), names = new Map();
  const ctx = { pages, statuses: statusList, byName: n => names.get(String(n).toLowerCase()) ?? null };
  const sections = [...SECTIONS].sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
  const later = [];
  for (const sec of sections) {
    if (sec.id === "statuses") { later.push(sec); continue; }
    for (const p of sec.build(ctx) ?? []) add(p);
  }
  for (const sec of later) for (const p of sec.build(ctx) ?? []) add(p);
  function add(p, { named = true } = {}) {
    if (!p?.id || pages.has(p.id)) return;
    p.badge ??= p.id.startsWith("doc:") ? (p.chapter ? "Chapter" : "Rule") : p.id.startsWith("item:") ? "Item" : BADGES[p.group] ?? null;
    pages.set(p.id, p);
    if (!named) return;                                                    // the book's own pages are found by search, not by name
    const n = String(p.title ?? "").toLowerCase();
    // Names point at the most useful page: a skill tree entry over an item of the same name, a tree over a rules section.
    for (const key of [n, n.replace(/\s*\([^)]*\)\s*$/, "")]) {               // "Whirlwind (Light)" is also "Whirlwind"
      if (key && (!names.has(key) || rank(p) < rank(pages.get(names.get(key))))) names.set(key, p.id);
    }
  }
  const book = buildBook({ pages, add: p => add(p, { named: false }), sections });
  // A Part for the GM alone (the Bestiary): its pages, and the abilities under them, are gmOnly (players don't see, find or open them).
  const placed = p => { for (let q = p, n = 0; q && n < 6; q = pages.get(q.parent), n++) if (book.where.has(q.id)) return book.where.get(q.id); return null; };
  for (const p of pages.values()) if (placed(p)?.part.gmOnly) p.gmOnly = true;
  const nav = book.parts.map(part => ({ id: part.id, label: part.label, icon: part.icon, page: part.page, flat: !!part.flat, gmOnly: !!part.gmOnly,
    groups: part.chapters.map(ch => ({ key: `${part.id}/${ch.key}`, label: ch.label, page: ch.page, ids: ch.items.filter(i => i.id).map(i => i.id), items: ch.items })) }))
    .filter(s => s.groups.length);
  cache = { version: dataVersion, pages, names, nav, book };
  return cache;
}
const BADGES = { "Weapon types": "Weapon type", "Weapon tags": "Tag", "Weapon materials": "Weapon material", Armor: "Armor", "Armor materials": "Armor material",
  Foci: "Foci", Shrouds: "Shroud", Affixes: "Affix", "Icon Forms": "Icon Form", "Object densities": "Density", Stats: "Stat", Sizes: "Size", "Damage types": "Damage type",
  Conditions: "Condition", Statuses: "Status", "Combo spells": "Combo", Wonders: "Wonders" };
const RANK = { trees: 0, equipment: 1, basics: 2, magic: 3, mental: 4, statuses: 5, rules: 6, book: 7 };
const rank = p => (p.id.startsWith("item:") ? 9 : RANK[p.section] ?? 8);

/** A page by id, or by name (case-insensitive), or null. */
export function findPage(idOrName) {
  const { pages, names } = codexIndex();
  const s = String(idOrName ?? "").trim();
  return pages.get(s) ?? pages.get(names.get(s.toLowerCase())) ?? null;
}
/** The page id for a name ("Whirlwind", "Fast", "Iron"), or null. Labels like "Attack: Sword" or "Whirlwind (2 AP)" are tried without their extras. */
export function idForName(name) {
  const { names } = codexIndex();
  const n = String(name ?? "").trim().toLowerCase();
  if (!n) return null;
  return names.get(n) ?? names.get(n.replace(/\s*\([^)]*\)\s*$/, "")) ?? names.get(n.replace(/^[^:]+:\s*/, "")) ?? null;
}

/**
 * May this reader see the page? `gm`: the reader is a GM (GM-only pages: the Bestiary); `hidden`: what this world hides is shown too
 * (a GM, unless they ask otherwise); `own`: the GM-only pages this reader may read all the same (a Set of ids from `ownPages`).
 */
export function canRead(page, { gm = false, hidden = gm, own = null } = {}) {
  return !!page && (gm || !page.gmOnly || !!own?.has(page.id)) && (hidden || !page.hidden);
}
/**
 * The GM-only pages the owner of these creatures may read: each one's Ancestry page, its Background page, its Ancestry's skill trees and every
 * ability under them (a player running a bound Omen reads its pages, not the rest of the Bestiary). `creatures` = [{ ancestry, background }].
 */
export function ownPages(creatures) {
  const { pages } = codexIndex();
  const top = new Set();
  for (const c of creatures ?? []) {
    const ids = [c?.ancestry && `abc:ancestry:${c.ancestry}`, c?.background && `abc:background:${c.background}`, ...(ANCESTRIES[c?.ancestry]?.trees ?? []).map(t => codexId.tree(t))];
    if (!pages.get(ids[0])?.gmOnly) continue;                                // not a creature of the GM's pages: nothing to open
    for (const id of ids) if (id && pages.get(id)?.gmOnly) top.add(id);
  }
  const out = new Set(top);
  if (top.size) for (const p of pages.values()) {
    if (!p.gmOnly || !p.parent) continue;
    for (let q = pages.get(p.parent), n = 0; q && n < 6; q = pages.get(q.parent), n++) if (top.has(q.id)) { out.add(p.id); break; }
  }
  return out;
}

/** Search every page: title first, then keywords, then text. Hidden and GM-only pages only for the GM (see canRead). Returns pages. */
export function searchCodex(query, { gm = false, hidden = gm, own = null, limit = 60 } = {}) {
  const q = String(query ?? "").trim().toLowerCase();
  if (q.length < 2) return [];
  const words = q.split(/\s+/);
  const out = [];
  for (const p of codexIndex().pages.values()) {
    if (!canRead(p, { gm, hidden, own }) || p.cut || p.id === HOME) continue;
    const t = String(p.title).toLowerCase();
    let score = t === q ? 100 : t.startsWith(q) ? 60 : t.includes(q) ? 40 : 0;
    if (!score && words.every(w => t.includes(w))) score = 30;
    const kw = (p.keywords ?? []).join(" ").toLowerCase();
    if (!score && kw.includes(q)) score = 15;
    if (!score) { const body = pageText(p).toLowerCase(); if (words.every(w => body.includes(w))) score = 5 + (body.includes(q) ? 3 : 0); }
    if (!score) continue;
    out.push({ p, score: score - rank(p) * 0.1 - (p.id.startsWith("item:") && !p.listed ? 2 : 0) });
  }
  return out.sort((a, b) => b.score - a.score || a.p.title.localeCompare(b.p.title)).slice(0, limit).map(x => x.p);
}
const textCache = new WeakMap();
function pageText(p) {
  if (textCache.has(p)) return textCache.get(p);
  const t = (p.blocks ?? []).map(b => b.kind === "md" || b.kind === "callout" ? plainText(b.md) : b.kind === "fields" ? b.rows.map(r => r.slice(0, 2).join(" ")).join(" ")
    : b.kind === "entries" ? b.items.map(i => `${i.name} ${i.text}`).join(" ") : b.kind === "links" ? b.items.map(i => i.label).join(" ")
      : b.kind === "table" ? b.rows.flat().map(c => (c && typeof c === "object" ? c.label : c)).join(" ")
        : b.kind === "steps" ? b.items.map(i => `${i.title} ${plainText(i.md)}`).join(" ") : "").join(" ");
  textCache.set(p, t);
  return t;
}

/* ---------------- Rendering ---------------- */

const link = (id, label, cls = "fs-codex-link") => `<a class="${cls}" data-codex="${escapeHtml(id)}">${escapeHtml(label)}</a>`;
/** One entry of a tree's tier: its name (to its page) and Energy cost, then its text in parts. */
function entryCard(i) {
  const p = entryParts(i.text, { spell: isSpellText(i.text), name: i.bold ? i.name : null });
  return `<div class="fs-codex-entry"><div class="fs-codex-entry-head">${i.name ? link(i.id, i.name, "fs-codex-link fs-codex-entry-name") : ""}${i.cost ? `<span class="fs-codex-cost" data-tooltip="Energy cost"><i class="fa-solid fa-bolt"></i> ${escapeHtml(i.cost)}</span>` : ""}</div>`
    + `${renderMarkdown(p.main)}${p.extra.map(x => `<div class="fs-codex-callout"><span class="fs-codex-callout-label">${escapeHtml(x.label)}</span>${renderMarkdown(x.text)}</div>`).join("")}`
    + `${i.sub?.length ? `<ul class="fs-codex-list">${i.sub.map(s => `<li>${inline(emphasize(s))}</li>`).join("")}</ul>` : ""}</div>`;
}
/** A page as HTML (links carry data-codex; `embed` pages show the page they point to under their own). */
export function renderPage(page, { gm = false, hidden = gm, own = null } = {}) {
  if (!page) return `<p class="hint">That page doesn't exist (yet).</p>`;
  const { pages } = codexIndex();
  const known = id => pages.has(id) && !pages.get(id).cut && canRead(pages.get(id), { gm, hidden, own });
  const chips = items => `<div class="fs-codex-chips">${items.map(i => `<span class="fs-codex-chip">${link(i.id, i.label)}</span>`).join("")}</div>`;
  const parts = [];
  for (const b of page.blocks ?? []) {
    if (b.kind === "md") parts.push(`<div class="fs-codex-text">${renderMarkdown(b.md)}</div>`);
    else if (b.kind === "callout") parts.push(`<div class="fs-codex-callout"><span class="fs-codex-callout-label">${escapeHtml(b.label)}</span>${renderMarkdown(b.md)}</div>`);
    else if (b.kind === "fields" && b.rows.length) parts.push(`<dl class="fs-codex-fields">${b.rows.map(([l, v, id]) => `<dt>${escapeHtml(l)}</dt><dd>${id && known(id) ? link(id, String(v)) : escapeHtml(v)}</dd>`).join("")}</dl>`);
    else if (b.kind === "links" && b.items.length) {
      const items = b.items.filter(i => i.id && (known(i.id) || i.id === page.id));
      if (!items.length) continue;
      const one = i => (i.id === page.id ? escapeHtml(i.label) : link(i.id, i.label));
      // A plain list of names reads as chips; one with a note for each reads as a list.
      const body = items.some(i => i.note) ? `<ul class="fs-codex-list">${items.map(i => `<li>${one(i)}${i.note ? ` <span class="fs-sub">${escapeHtml(i.note)}</span>` : ""}</li>`).join("")}</ul>`
        : `<div class="fs-codex-chips">${items.map(i => `<span class="fs-codex-chip">${one(i)}</span>`).join("")}</div>`;
      parts.push(`<div class="fs-codex-links">${b.label ? `<h4>${escapeHtml(b.label)}</h4>` : ""}${body}</div>`);
    }
    else if (b.kind === "entries") parts.push(`<section class="fs-codex-tier"><header><span class="fs-codex-tier-num">${escapeHtml(b.label)}</span>${b.summary ? `<span class="fs-codex-tier-summary">${inline(b.summary)}</span>` : ""}</header>${b.items.map(i => entryCard(i)).join("")}</section>`);
    else if (b.kind === "table") parts.push(`<table class="fs-codex-table">${b.label ? `<caption>${escapeHtml(b.label)}</caption>` : ""}<thead><tr>${b.head.map(h => `<th>${escapeHtml(h)}</th>`).join("")}</tr></thead><tbody>${b.rows.map(r => `<tr>${r.map(c => `<td>${c && typeof c === "object" ? (known(c.id) ? link(c.id, c.label) : escapeHtml(c.label)) : inline(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>`);
    else if (b.kind === "steps") {
      parts.push(`${b.label ? `<h4 class="fs-codex-steps-label">${escapeHtml(b.label)}</h4>` : ""}<ol class="fs-codex-steps">${b.items.map(i => { const ls = (i.links ?? []).filter(l => known(l.id) && l.id !== page.id);
        return `<li><span class="fs-codex-step-title">${escapeHtml(i.title)}</span>${renderMarkdown(i.md)}${ls.length ? chips(ls) : ""}</li>`; }).join("")}</ol>`);
    }
    else if (b.kind === "toc") {
      const groups = b.groups.map(g => ({ ...g, items: g.items.filter(i => known(i.id) && i.id !== page.id) })).filter(g => g.items.length);
      if (!groups.length) continue;
      parts.push(`<nav class="fs-codex-toc">${b.label ? `<h4>${escapeHtml(b.label)}</h4>` : ""}${groups.map(g => `<section>${g.label ? `<h5>${g.id && known(g.id) ? link(g.id, g.label) : escapeHtml(g.label)}</h5>` : ""}<ul>${g.items.map(i => `<li>${link(i.id, i.label)}</li>`).join("")}</ul></section>`).join("")}</nav>`);
    }
  }
  if (page.cut) parts.unshift(`<p class="hint">This page is not part of the book: it is left out of the contents and the search.</p>`);
  if (page.embed && pages.has(page.embed)) {
    const e = pages.get(page.embed);
    parts.push(`<div class="fs-codex-embed"><h3>${link(e.id, e.title)}${e.badge ? ` <span class="fs-codex-badge">${escapeHtml(e.badge)}</span>` : ""}</h3>${e.subtitle ? `<div class="fs-sub">${escapeHtml(e.subtitle)}</div>` : ""}${renderPage(e, { gm, hidden, own })}</div>`);
  }
  return parts.join("");
}

/* ---------------- The book: where a page sits ---------------- */

/** The chapter a page belongs to: its own place in the book, or its parent's (an ability's tree, a tree's chapter). { part, chapter } or null. */
export function bookPlace(id) {
  const { pages, book } = codexIndex();
  for (let p = pages.get(id), n = 0; p && n < 6; p = pages.get(p.parent), n++) if (book.where.has(p.id)) return book.where.get(p.id);
  return null;
}
/**
 * What frames a page: the trail down to it (Contents, its Part, its chapter, the pages above it) and the pages before and after it in the book's
 * reading order. `visible(id)` leaves out what this reader can't see.
 */
export function bookFrame(id, { visible = () => true } = {}) {
  const { pages, book } = codexIndex();
  const page = pages.get(id);
  if (!page || id === HOME) return { crumbs: [], prev: null, next: null };
  const crumbs = [{ id: HOME, label: "Contents" }];
  const place = bookPlace(id);
  if (place) {
    if (place.part.page !== id) crumbs.push({ id: place.part.page, label: place.part.label });
    if (place.chapter && place.chapter.page !== id && !place.part.flat) crumbs.push({ id: place.chapter.page, label: place.chapter.label });
  }
  const above = [];
  for (let p = pages.get(page.parent), n = 0; p && n < 6; p = pages.get(p.parent), n++) { if (p.id !== place?.chapter?.page) above.unshift({ id: p.id, label: p.title }); if (book.where.has(p.id)) break; }
  crumbs.push(...above);
  const i = book.order.indexOf(id);
  const step = d => { for (let k = i + d; i >= 0 && k >= 0 && k < book.order.length; k += d) if (visible(book.order[k])) return { id: book.order[k], title: pages.get(book.order[k]).chapterLabel ?? pages.get(book.order[k]).title }; return null; };
  return { crumbs: crumbs.filter(c => !c.id || visible(c.id)), prev: step(-1), next: step(1) };
}
