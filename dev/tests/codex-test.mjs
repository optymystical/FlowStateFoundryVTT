// The Codex: every element of the game as a page, built from the live tables; links between pages, names, search, hiding, the Markdown renderer,
// and the book (Quick Reference, Parts and chapters, Appendices, what is cut, the window's contents and trail).
import { createRequire } from "node:module"; const require = createRequire(import.meta.url);
const H = require("handlebars"), fs = require("fs");
await import("../../module/store-catalog.mjs");
const S = await import("../../module/store.mjs");
const C = await import("../../module/codex.mjs");
const M = await import("../../module/codex-md.mjs");
const { TREES } = await import("../../module/trees.mjs");
const { CATALOG } = await import("../../module/spells.mjs");
const { WONDERS } = await import("../../module/mental-rules.mjs");
const { RULE_DOCS } = await import("../../module/rules-text.mjs");
let fails = 0; const ok = (c, m) => { console.log(`  ${c ? "PASS" : "FAIL"} ${m}`); if (!c) fails++; };
/** The first ability of the Wonderborn of Life's own tree. */
const lifeOf = ix => [...ix.pages.values()].find(p => p.parent === "tree:ancestry-wonderborn-life").id;

const STATUSES = ["dead", "unconscious", "prone", "falling", "crouch", "stealth", "halfStealth", "fullStealth", "fear", "grappled", "flying", "psychedUp", "calmedDown", "limber",
  "carefulSteps", "berserk", "seeingRed", "unstoppable", "properStance", "fishy", "sliced", "taunted", "quickened"].map(id => ({ id, name: id, img: "x.svg" }));
C.setStatuses(STATUSES);
let ix = C.codexIndex();

console.log("== Everything has a page");
ok(ix.pages.size > 1300, `${ix.pages.size} pages`);
const entries = TREES.flatMap(t => t.tiers.flatMap(tier => tier.entries.filter(e => e.name).map(e => C.codexId.entry(t.id, e.name))));
ok(TREES.every(t => ix.pages.has(C.codexId.tree(t.id))) && entries.every(id => ix.pages.has(id)), `Every skill tree (${TREES.length}) and every named entry (${new Set(entries).size}) has a page`);
ok(CATALOG.every(s => ix.pages.has(`entry:${s.id}`)), `Every Core Spell and Mod (${CATALOG.length}) has a page under the id the spell engine uses`);
ok(WONDERS.flatMap(w => w.modes).every(m => ix.pages.has(`entry:${m.id}`)), "…and so does every Wonder Mode");
const secs = RULE_DOCS.flatMap(d => d.chapters.flatMap(c => [C.codexId.doc(d.id, c.id), ...c.sections.map(s => C.codexId.doc(d.id, c.id, s.id))]));
ok(secs.every(id => ix.pages.has(id)), `Every chapter and section of the Rules and Equipment docs (${secs.length})`);
ok(["tag:fast", "weaponType:bladed", "weaponMaterial:iron", "armorWeight:titanic", "armorMaterial:chitin", "foci:rod", "shroud:bastion", "affix:quartz", "form:aegis",
  "stat:str", "size:3", "damage:heat", "combo:gravity+slashing", "item:weapon.bladed.heavy.iron", "status:ignite", "archetype:martial"].every(id => ix.pages.has(id)), "Equipment, materials, tags, stats, sizes, damage types, Combos, items and conditions too");
ok(ix.pages.has(C.codexId.doc("rules", "ch2-ancestry")), "The Ancestry chapter is there");
ok(Object.keys(C.RULE).every(k => ix.pages.has(C.codexId.doc("rules", ...C.RULE[k]))), "Every rule the Codex points at by name exists in the Rules doc (no stale section names)");
ok(Object.keys(C.RULE_ENTRIES).every(k => ix.pages.has(C.codexId.entry(...C.RULE_ENTRIES[k]))), "Every rule that moved to the Generic Groups doc has its tree entry page");

console.log("== No dead links");
let dead = [];
for (const p of ix.pages.values()) {
  for (const id of (C.renderPage(p, { gm: true }).match(/data-codex="([^"]+)"/g) ?? []).map(x => x.slice(12, -1).replace(/&amp;/g, "&").replace(/&#39;/g, "'"))) if (!ix.pages.has(id)) dead.push(`${p.id} → ${id}`);
}
ok(!dead.length, `Every link on every page goes somewhere${dead.length ? ` (dead: ${dead.slice(0, 5).join("; ")})` : ""}`);
for (const s of STATUSES) {
  const p = ix.pages.get(C.codexId.status(s.id));
  if (!p.embed) dead.push(s.id);
}
ok(!dead.length, `Every status leads to its rule or the ability that gives it${dead.length ? ` (none for: ${dead.join(", ")})` : ""}`);
const nav = ix.nav.flatMap(s => s.groups.flatMap(g => [g.page, ...g.ids].filter(Boolean)));
ok(nav.every(id => ix.pages.has(id)) && nav.length > 300 && !nav.some(id => id.startsWith("item:weapon.")), `The contents list ${nav.length} pages (generated items are found by search, not listed)`);

console.log("== The book");
{ const B = await import("../../module/codex-book.mjs");
  const parts = ix.nav.map(s => s.label);
  ok(parts.join(" | ") === "Quick Reference | Introduction | Part One - Making Your Character | Part Two - Rules Reference | Part Three - Ancestry, Background and Culture | Part Four - Skill Trees | Part Five - Equipment | Part Six - Bestiary | Appendices",
    `The contents are a book: ${parts.join(", ")}`);
  const chapters = ix.nav.flatMap(s => s.groups.map(g => g.label)).filter(l => /^Ch\d+/.test(l));
  ok(chapters.every((l, i) => l.startsWith(`Ch${i + 1} `)) && chapters.length >= 28, `Chapters are numbered in order, the Rules doc's own numbers first (${chapters.length}: ${chapters[0]} ... ${chapters.at(-1)})`);
  const rulesCh = RULE_DOCS[0].chapters.filter(c => /^Ch\d+/.test(c.title)).map(c => c.title);
  ok(rulesCh.every((t, i) => chapters[i] === t), "A Rules doc chapter keeps the number the doc gives it");
  const app = ix.nav.at(-1).groups.map(g => g.label);
  ok(app.every((l, i) => l.startsWith(`Appendix ${"ABCDEFGHIJKLMNOP"[i]} - `)) && app.some(l => / - Weapon Tags$/.test(l)) && app.at(-1).endsWith("Licence"), `Appendices are lettered (${app.map(l => l.slice(9)).join("; ")})`);
  // Every page that used to be listed is still in the book, or cut on purpose.
  const listed = [...ix.pages.values()].filter(p => p.group && p.listed !== false && p.section !== "book");
  const homeless = listed.filter(p => !p.cut && !ix.book.where.has(p.id)).map(p => p.id);
  ok(!homeless.length && !ix.nav.some(s => s.id === "more"), `Every listed page has a place in the book${homeless.length ? ` (none for: ${homeless.slice(0, 6).join(", ")})` : ""}`);
  ok(B.CUT.every(id => ix.pages.get(id)?.cut) && B.CUT.length === 6 && !nav.some(id => B.CUT.includes(id)), `${B.CUT.length} pages are cut from the book (${B.CUT.map(id => ix.pages.get(id).title).join("; ")}): not in the contents`);
  ok(!C.searchCodex("SUDOOE", { gm: true }).some(p => p.cut) && C.findPage("doc:rules/ch1-what-is-flow-state/sudooe")?.cut && C.renderPage(C.findPage("doc:rules/ch1-what-is-flow-state/sudooe")).includes("not part of the book"),
    "...nor in the search, and a direct link still opens one, with a note");
  ok(!C.renderPage(ix.pages.get("doc:rules/ch1-what-is-flow-state"), { gm: true }).includes("sudooe") && !C.renderPage(ix.pages.get("doc:rules/ch12-conditions"), { gm: true }).includes("other-conditions"), "A chapter doesn't list its cut sections");
  // Every id the book's own pages point at exists (a renamed rule would otherwise just vanish from a step).
  const ids = [];
  for (const p of ix.pages.values()) for (const b of p.blocks ?? []) {
    if (b.kind === "steps") for (const i of b.items) for (const l of i.links ?? []) ids.push([p.id, l.id]);
    if (b.kind === "toc") for (const g of b.groups) { if (g.id) ids.push([p.id, g.id]); for (const i of g.items) ids.push([p.id, i.id]); }
    if (b.kind === "table") for (const c of b.rows.flat()) if (c && typeof c === "object") ids.push([p.id, c.id]);
    if (b.kind === "links" && p.section === "book") for (const i of b.items) ids.push([p.id, i.id]);
  }
  const gone = ids.filter(([, id]) => !ix.pages.has(id) || ix.pages.get(id).cut).map(([from, id]) => `${from} → ${id}`);
  ok(!gone.length && ids.length > 500, `Every step, table link and chapter list points at a page that exists (${ids.length})${gone.length ? ` (missing: ${gone.slice(0, 6).join("; ")})` : ""}`);
  const quick = ix.nav[0].groups[0].ids;
  ok(quick.length === 10 && quick.every(id => id.startsWith("quick:")) && ix.nav[0].flat, `The Quick Reference comes first, its ${quick.length} pages always in view`);
  const attack = C.renderPage(ix.pages.get("quick:attack"));
  ok((attack.match(/<li><span class="fs-codex-step-title">/g) ?? []).length === 7 && attack.includes("fs-codex-steps") && attack.includes('data-codex="doc:rules/ch11-combat-rules/critical-hits"') && attack.includes("<table"),
    "A Quick Reference page is numbered steps, each linked to its rule, and a table");
  const checks = C.renderPage(ix.pages.get("quick:checks"));
  ok(checks.includes("<td>Legendary</td><td>60</td>") && C.renderPage(ix.pages.get("quick:moving")).includes("<td>3</td><td>3–5 ft³</td><td>50 ft per AP</td><td>5 ft</td><td>Normal</td>"), "Its tables read the live numbers (check difficulties, Sizes)");
  const one = C.renderPage(ix.pages.get("doc:rules/part-one-making-your-character"));
  ok((one.match(/fs-codex-step-title/g) ?? []).length === 7 && /Ancestry<\/span>[\s\S]*Background<\/span>[\s\S]*Skill Trees<\/span>[\s\S]*Stats<\/span>[\s\S]*Equipment<\/span>[\s\S]*Culture<\/span>[\s\S]*Finish<\/span>/.test(one) && one.includes("fs-codex-toc"),
    "Part One opens with the seven steps of making a character (the wizard's order) and its chapters");
  const combat = C.renderPage(ix.pages.get("doc:rules/ch11-combat-rules"));
  ok(combat.includes("In this chapter") && combat.includes('data-codex="entry:generic-initiative:surprise"') && combat.includes('data-codex="entry:generic-endurance:pain-threshold"') && !combat.includes(">Sections<"),
    "A chapter lists its pages, with the rules that moved to the Generic Groups beside the sections that sum them up");
  const home = C.renderPage(ix.pages.get(C.HOME));
  ok(home.includes('data-codex="quick:turn"') && home.includes('data-codex="doc:rules/ch11-combat-rules"') && home.includes('data-codex="appendix:weapon-tags"') && home.includes(">Part Four - Skill Trees<"), "The Contents page lists every Part, chapter and Appendix");
  ok(C.idForName("Contents") === null && C.idForName("Checks") !== "quick:checks" && C.searchCodex("cheat sheet").some(p => p.id === "quick:index") && C.searchCodex("your turn")[0]?.id === "quick:turn", "The book's own pages are found by search, never by a card's name");
  // The trail and the pages before and after.
  const f = C.bookFrame("doc:rules/ch11-combat-rules/grappling");
  ok(f.crumbs.map(c => c.label).join(" > ") === "Contents > Part Two - Rules Reference > Ch11 - Combat Rules" && f.prev.id.endsWith("temp-hp-and-shielding") && f.next.id.endsWith("pushing"), `A page shows where it is (${f.crumbs.map(c => c.label).join(" > ")}) and what comes before and after`);
  const e = C.bookFrame("entry:martial-bladed-weapons:whirlwind-light");
  ok(e.crumbs.map(c => c.label).join(" > ") === "Contents > Part Four - Skill Trees > Ch17 - Martial > Bladed Weapons" && !e.prev && !e.next, "An ability's trail runs through its tree to its chapter");
  const last = C.bookFrame(ix.book.order.at(-1)), first = C.bookFrame(ix.book.order[0]);
  ok(!last.next && last.prev && !first.prev && first.next && new Set(ix.book.order).size === ix.book.order.length, "The reading order has a first and a last page, and no page twice");
  const skip = C.bookFrame("doc:rules/ch11-combat-rules/grappling", { visible: id => !id.endsWith("pushing") });
  ok(skip.next.id.endsWith("cover"), "Previous and next step over a page the reader can't see");
  // The Bestiary is the GM's: its Part, creatures, Backgrounds, trees and their abilities.
  const { ANCESTRIES, BACKGROUNDS } = await import("../../module/abc-rules.mjs");
  const beast = Object.values(ANCESTRIES).find(a => a.bestiary), folk = Object.values(ANCESTRIES).find(a => !a.bestiary);
  const beastTree = TREES.find(t => t.archetype === "ancestry" && !t.rulesOnly && t.ancestries?.length && t.ancestries.every(a => ANCESTRIES[a]?.bestiary));
  const beastEntry = C.codexId.entry(beastTree.id, beastTree.tiers.flatMap(t => t.entries).find(e => e.name).name);
  const gmIds = ["book:part:bestiary", "abc:bestiary", "tree:ancestry-bestiary-rules", `abc:ancestry:${beast.id}`, `abc:background:${Object.values(BACKGROUNDS).find(b => b.bestiary).id}`, `tree:${beastTree.id}`, beastEntry];
  ok(gmIds.every(id => ix.pages.get(id)?.gmOnly), `The Bestiary's pages are for the GM (its Part and chapter, ${beast.name}, a Bestiary Background, ${beastTree.name} and its abilities)`);
  const open = [...ix.pages.values()].filter(p => p.gmOnly).length;
  ok(!ix.pages.get(`abc:ancestry:${folk.id}`).gmOnly && !ix.pages.get("abc:rules").gmOnly && !ix.pages.get("status:dormant")?.gmOnly && !ix.pages.get(C.HOME).gmOnly && open > 50 && open < ix.pages.size / 2, `...and nothing else is (${open} of ${ix.pages.size} pages)`);
  ok(!C.searchCodex(beast.name).some(p => p.gmOnly) && !C.searchCodex("bestiary").some(p => p.gmOnly) && C.searchCodex(beast.name, { gm: true }).some(p => p.id === `abc:ancestry:${beast.id}`) && C.searchCodex(beast.name, { gm: true, hidden: false }).some(p => p.id === `abc:ancestry:${beast.id}`),
    "A player's search doesn't find them; a GM's does, without asking for what the world hides");
  const leaks = [...ix.pages.values()].filter(p => !p.gmOnly).flatMap(p => (C.renderPage(p).match(/data-codex="([^"]+)"/g) ?? []).map(x => x.slice(12, -1).replace(/&amp;/g, "&").replace(/&#39;/g, "'")).filter(id => ix.pages.get(id)?.gmOnly).map(id => `${p.id} → ${id}`));
  ok(!leaks.length, `No page a player reads links into the Bestiary${leaks.length ? ` (${leaks.slice(0, 5).join("; ")})` : ""}`);
  ok(!C.renderPage(ix.pages.get(C.HOME)).includes("Bestiary") && C.renderPage(ix.pages.get(C.HOME), { gm: true }).includes('data-codex="abc:bestiary"') && C.canRead(ix.pages.get("abc:bestiary"), { gm: true }) && !C.canRead(ix.pages.get("abc:bestiary")) && !C.canRead(ix.pages.get("abc:bestiary"), { hidden: true }),
    "The Contents page lists the Bestiary for the GM only");
  const around = C.bookFrame(ix.book.order[ix.book.order.indexOf("book:part:bestiary") - 1], { visible: id => C.canRead(ix.pages.get(id)) });
  ok(around.next && !ix.pages.get(around.next.id).gmOnly, `A player's next page steps over the Bestiary (to ${around.next?.title})`);
  // ...but for the creatures a player owns (a bound Omen): its Ancestry, its Background, its trees and their abilities.
  const own = C.ownPages([{ ancestry: "wonderborn-life", background: "omen" }]);
  const lifeEntry = C.codexId.entry("ancestry-wonderborn-life", TREES.find(t => t.id === "ancestry-wonderborn-life").tiers.flatMap(t => t.entries).find(e => e.name).name);
  ok(["abc:ancestry:wonderborn-life", "abc:background:omen", "tree:ancestry-wonderborn", "tree:ancestry-dreamborn", "tree:ancestry-wonderborn-life", lifeEntry].every(id => own.has(id) && C.canRead(ix.pages.get(id), { own })) && [...own].every(id => ix.pages.get(id).gmOnly),
    `An Omen of Life's owner may read its pages (${own.size}: the creature, the Omen Background, its three trees and their abilities)`);
  ok(["abc:bestiary", "book:part:bestiary", "tree:ancestry-bestiary-rules", "abc:background:herald", "abc:ancestry:wonderborn-dark", "tree:ancestry-nightmareborn", "tree:ancestry-wonderborn-dark"].every(id => !own.has(id) && !C.canRead(ix.pages.get(id), { own })),
    "...and no more of the Bestiary than that (not its rules, the Herald Background or another creature)");
  ok(!C.ownPages([{ ancestry: folk.id, background: "omen" }]).size && !C.ownPages([]).size && !C.ownPages([{ ancestry: "nope" }]).size, "A character of a players' Ancestry opens nothing");
  const lifePage = C.renderPage(ix.pages.get("abc:ancestry:wonderborn-life"), { own });
  ok(lifePage.includes('data-codex="tree:ancestry-wonderborn-life"') && lifePage.includes('data-codex="abc:background:omen"') && !lifePage.includes('data-codex="abc:background:herald"')
    && C.searchCodex("wonderborn", { own }).some(p => p.id === "tree:ancestry-wonderborn") && !C.searchCodex("wonderborn", { own }).some(p => p.gmOnly && !own.has(p.id)), "Their creature's page links only what they may read, and their search finds only that");
}

console.log("== The window");
{ globalThis.foundry = { applications: { api: { HandlebarsApplicationMixin: K => K, ApplicationV2: class { render() {} } }, instances: new Map() } };
  globalThis.game = { user: { isGM: false } };
  globalThis.ui = { notifications: { info() {} } };
  const A = await import("../../module/codex-app.mjs");
  H.registerHelper("eq", (a, b) => a === b);
  const tpl = H.compile(fs.readFileSync(new URL("../../templates/codex.hbs", import.meta.url), "utf8"));
  const app = A.openCodex(); foundry.applications.instances.set("flowstate-codex", app);
  let ctx = await app._prepareContext(), html = tpl(ctx);
  ok(ctx.home && ctx.page.id === C.HOME && !ctx.pager && html.includes("The Codex") && html.includes('data-action="contents"') && (html.match(/class="fs-codex-part/g) ?? []).length === 8 && !html.includes("Bestiary"), "It opens on the Contents, with a player's eight Parts down the side (no Bestiary)");
  ok(html.includes('<ul class="fs-codex-flat">') && html.includes('data-codex="quick:damage"') && !html.includes('data-codex="doc:rules/ch11-combat-rules/grappling"'), "The Quick Reference is open; chapters start closed");
  A.openCodex("doc:rules/ch11-combat-rules/grappling");
  ctx = await app._prepareContext(); html = tpl(ctx);
  const ch11 = ctx.nav.flatMap(s => s.groups).find(g => g.key.endsWith("/ch11-combat-rules"));
  ok(ch11.open && ch11.items.some(i => i.head === "Initiative") && ch11.items.find(i => i.id?.endsWith("/grappling")).current && html.includes('<li class="fs-codex-nav-head">Initiative</li>'), "Opening a page opens its chapter, with headings between its groups of pages");
  ok(html.includes('class="fs-codex-crumbs"') && html.includes('class="fs-codex-prev" data-codex="doc:rules/ch11-combat-rules/temp-hp-and-shielding"') && html.includes('class="fs-codex-next" data-codex="doc:rules/ch11-combat-rules/pushing"'), "The page has its trail above and previous / next below");
  A.openCodex("archetype:martial");
  ctx = await app._prepareContext();
  ok(ctx.page.title === "Ch17 - Martial" && ctx.page.badge === "Chapter" && ctx.nav.flatMap(s => s.groups).find(g => g.key === "trees/martial").current, "A chapter's first page carries the chapter's number");
  A.openCodex("abc:rules");
  ctx = await app._prepareContext();
  ok(ctx.page.title === "Ch14 - Ancestries" && ctx.page.subtitle === "Ancestry, Background and Culture", "...and keeps its own name under it when that differs");
  A.openCodex("abc:bestiary"); ctx = await app._prepareContext(); html = tpl(ctx);
  ok(!ctx.page && ctx.forGM && html.includes("That page is for the GM.") && !html.includes("Part Six") && !A.readable("abc:bestiary") && A.codexLink("abc:bestiary") === "" && A.codexLink("abc:bestiary", { label: "Bestiary" }) === "Bestiary" && A.readable("tag:fast"),
    "A player who follows a link into the Bestiary is told it's the GM's; the system gives players no link to it");
  game.user.isGM = true; ctx = await app._prepareContext(); html = tpl(ctx);
  ok(ctx.page?.id === "abc:bestiary" && ctx.page.gmOnly && !app.showHidden && (html.match(/class="fs-codex-part/g) ?? []).length === 9 && (html.match(/>GM only</g) ?? []).length === 2 && A.readable("abc:bestiary") && A.codexLink("abc:bestiary").includes('data-codex="abc:bestiary"'),
    "The GM reads it without asking (nine Parts), with GM only on the Part and the page");
  game.user.isGM = false;
  game.actors = [{ system: { abc: { ancestry: "wonderborn-life", background: "omen" } }, isOwner: true }, { system: { abc: { ancestry: "wonderborn-dark", background: "herald" } }, isOwner: false }, { system: {}, isOwner: true }];
  A.openCodex("tree:ancestry-wonderborn-life"); ctx = await app._prepareContext(); html = tpl(ctx);
  const b28 = ctx.nav.find(s => s.id === "bestiary")?.groups[0];
  ok(ctx.page?.id === "tree:ancestry-wonderborn-life" && !ctx.page.gmOnly && !html.includes(">GM only<") && b28 && !b28.page && b28.open && b28.items.filter(i => i.id).map(i => i.id).join(" ") === "abc:ancestry:wonderborn-life abc:background:omen tree:ancestry-wonderborn tree:ancestry-dreamborn tree:ancestry-wonderborn-life"
    && ctx.crumbs.every(c => !c.id || !ix.pages.get(c.id).gmOnly || c.id.includes("wonderborn-life")) && A.readable("abc:ancestry:wonderborn-life") && A.codexLink(lifeOf(ix)).includes("data-codex"),
    "A player who owns an Omen of Life reads its pages: the Bestiary shows in their contents with that creature alone");
  A.openCodex("abc:ancestry:wonderborn-dark"); ctx = await app._prepareContext();
  ok(!ctx.page && ctx.forGM && !A.readable("abc:ancestry:wonderborn-dark") && !A.readable("abc:bestiary"), "...and still not a creature they don't own, nor the Bestiary's rules");
  game.actors = []; ctx = await app._prepareContext();
  ok(!ctx.nav.some(s => s.id === "bestiary") && !A.readable("abc:ancestry:wonderborn-life"), "Once the Omen is no longer theirs, its pages close again");
  A.openCodex("abc:rules");
  app.query = "grapple"; ctx = await app._prepareContext();
  ok(ctx.results.length > 3 && ctx.results.every(r => r.subtitle), "Search results say where each page is");
  app.query = "";
  S.applyWorldData(S.withHidden({}, "weaponTags", "pepper"));
  A.openCodex("appendix:weapon-tags"); ctx = await app._prepareContext();
  const tags = ctx.nav.flatMap(s => s.groups).find(g => g.key === "appendices/appendix-weapon-tags");
  ok(ctx.page.badge === "Appendix" && ctx.page.title === "Appendix B - Weapon Tags" && ctx.page.html.includes("In this appendix") && C.findPage("doc:rules/ch1-what-is-flow-state/cc-by").badge === "Appendix", "An Appendix's first page says so (the licence is the last one)");
  ok(!tags.items.some(i => i.id === "tag:pepper") && tags.count === tags.items.length && !tpl(ctx).includes('data-codex="tag:pepper"'), "What the world hides is left out of the contents for a player");
  game.user.isGM = true; app.showHidden = true; ctx = await app._prepareContext();
  ok(ctx.nav.flatMap(s => s.groups).find(g => g.key === "appendices/appendix-weapon-tags").items.some(i => i.id === "tag:pepper" && i.hidden), "...and shown, marked, to the GM who asks for it");
  S.applyWorldData({});
  ix = C.codexIndex();
}

console.log("== Names and search");
ok(C.idForName("Whirlwind") === "entry:martial-bladed-weapons:whirlwind-light" && C.idForName("Fast") === "tag:fast" && C.idForName("Iron") === "weaponMaterial:iron", "Names find their page (Whirlwind, Fast, Iron)");
ok(C.idForName("Cut") === "entry:magic-slashing:cut" && C.idForName("Bloom") === "entry:mental-life-dream:bloom" && C.idForName("Attack: Fast") === "tag:fast", "…spells and Modes too, and a label's prefix is ignored");
ok(C.findPage("Psych Up")?.id === "entry:martial-theory:psych-up" && C.findPage("tag:pierce")?.title === "Pierce", "Pages open by id or by name");
let hits = C.searchCodex("ignite");
ok(hits[0]?.id === "status:ignite" && hits.some(p => p.id === "doc:rules/ch12-conditions/ignite"), `Search puts the best match first (${hits.slice(0, 3).map(p => p.title).join(", ")})`);
ok(C.searchCodex("cold iron").some(p => p.id === "weaponMaterial:coldIron") && !C.searchCodex("x").length, "Several words match together; one letter searches nothing");

console.log("== The world's changes show");
S.applyWorldData(S.withHidden(S.withEntry({}, "weaponMaterials", "iron", { effect: "World text for iron." }), "weaponTags", "pepper"));
ix = C.codexIndex();
ok(C.renderPage(ix.pages.get("weaponMaterial:iron")).includes("World text for iron."), "An edited material reads as the world has it");
ok(ix.pages.get("tag:pepper").hidden && !C.searchCodex("pepper").some(p => p.id === "tag:pepper") && C.searchCodex("pepper", { gm: true }).some(p => p.id === "tag:pepper"), "A hidden tag is hidden from players' searches (the GM still finds it)");
ok(!C.renderPage(ix.pages.get("weaponType:rapid")).includes('data-codex="tag:pepper"') && C.renderPage(ix.pages.get("weaponType:rapid"), { gm: true }).includes('data-codex="tag:pepper"'), "…and links to it are left out for players");
S.applyWorldData(S.withEntry({}, "items", "named.longsword", { type: "weapon", name: "Longsword", img: "x.webp", description: "<p>A <b>long</b> sword.</p><script>alert(1)</script>", rarity: "uncommon", pounds: 3, volume: null, price: 15,
  system: { weaponType: "bladed", weight: "light", material: "steel", magazine: 1, extraTypes: [] } }));
ix = C.codexIndex();
const ls = C.renderPage(ix.pages.get("item:named.longsword"));
ok(ix.nav.some(s => s.groups.some(g => / - Items$/.test(g.label) && g.ids.includes("item:named.longsword"))) && ls.includes("A long sword.") && !ls.includes("<script") && ls.includes('data-codex="weaponMaterial:steel"'), "A named item is listed, links to what it's made of, and its text can't run markup");
S.applyWorldData({});

console.log("== Entry text, laid out for reading");
{ const p = C.entryParts("1 Threshold, Core Spell, Ranged. Cost: Energy equal to your Scaling Stat min. Deals 2d6 damage for 2 AP. Ritual: Cast it twice. Enhanced: More.", { spell: true });
  ok(p.main === "Deals **2d6** damage for **2 AP**." && p.extra.map(x => x.label).join() === "Ritual,Enhanced" && p.extra[0].text === "Cast it twice.", "The cost and the spell's Threshold line leave the text (they're above it); Ritual and Enhanced get their own boxes; dice and AP stand out");
  ok(C.entryParts("At the start of the target's next turn, they get 20 temp HP.", { name: "Bloom" }).main.includes("**20 temp HP**"), "A Mode's bolded numbers (the doc's bold) stand out");
  const cut = C.renderPage(C.findPage("entry:magic-slashing:cut"));
  ok(cut.includes("fs-codex-fields") && cut.includes("fs-codex-callout") && cut.includes("fs-codex-chips") && !cut.includes("1 Threshold, Core Spell"), "A spell page: a stat block, its Ritual in a box, its Combos as chips, no repeated header");
  const tree = C.renderPage(C.findPage("tree:martial-bladed-weapons"));
  ok((tree.match(/fs-codex-entry"/g) ?? []).length >= 6 && tree.includes("fs-codex-cost") && !/Cost: Energy/.test(tree), "A tree page: each entry a card with its Energy cost as a badge");
  ok(C.renderPage(C.findPage("weaponType:rapid")).includes("<th>Reload</th>") && C.findPage("weaponType:rapid").badge === "Weapon type" && C.findPage("status:psychedUp").badge === "Status", "Weapon types are a table; every page says what kind of thing it is"); }

console.log("== The docs' Markdown");
const html = M.renderMarkdown("**Bold** and *it*, \\- dash, <b>tag</b>\n\n- one\n- two\n  - nested\n\n1. first\n2. second\n\n| A | B |\n| :---- | :---- |\n| x | **y** |\n\nLine one  \nLine two");
ok(html.includes("<strong>Bold</strong>") && html.includes("<em>it</em>") && html.includes("- dash") && html.includes("&lt;b&gt;tag&lt;/b&gt;"), "Bold, italic and escapes render; HTML in the text is shown, not run");
ok(/<ul><li>one<\/li><li>two<ul><li>nested<\/li><\/ul><\/li><\/ul>/.test(html) && html.includes("<ol><li>first</li><li>second</li></ol>"), "Lists, nested lists and numbered lists");
ok(html.includes("<table") && html.includes("<td><strong>y</strong></td>") && html.includes("Line one<br>Line two"), "Tables and line breaks");
ok(M.renderMarkdown("[a](#anchor) [b](https://x.y)").includes('a <a href="https://x.y" target="_blank" rel="noopener">b</a>'), "The doc's own anchors become text; web links open in a new tab");

console.log(fails ? `\n${fails} FAILED` : "\nAll Codex checks passed");
if (fails) process.exit(1);
