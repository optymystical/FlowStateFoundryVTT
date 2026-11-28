import { askImage } from "./pictures.mjs";
import { getCurrencies } from "./currency.mjs";
import { startingPurse } from "./currency-rules.mjs";
import { STATS, DAMAGE_TYPES } from "./rules.mjs";
import { WEAPON_TYPES, WEIGHTS, ARMOR_WEIGHTS, RARITIES, rarityKey, THROW, WEAPON_MATERIALS, ARMOR_MATERIALS, weaponProfile, armorProfile, describeTags } from "./martial.mjs";
import * as creation from "./creation.mjs";
import { ITEM_CATALOG, ITEM_TYPES, entrySummary } from "./catalog.mjs";
import { POTIONS, lesserPotions, potionKey } from "./consumables-rules.mjs";
import * as mentalRules from "./mental-rules.mjs";
import { FOCI_TYPES, SHROUD_TYPES, CASTING_FORMS, AFFIXES, AFFIX_SIDES, fociProfile, shroudProfile } from "./magic.mjs";
import * as actions from "./actions.mjs";
import * as skills from "./skills.mjs";
import * as abcRules from "./abc-rules.mjs";
import { esc, DialogV2 } from "./html.mjs";

const { HandlebarsApplicationMixin, ApplicationV2 } = foundry.applications.api;

// Ancestry, then Background, then the Skill Trees its free points start (the user's order, from play), stats, equipment, then Culture (roleplay, so it
// comes last, once the character is built) and the notes that finish it.
const STEPS = [
  { id: "ancestry", label: "Ancestry" },
  { id: "background", label: "Background" },
  { id: "skills", label: "Skill Trees" },
  { id: "stats", label: "Stats" },
  { id: "equipment", label: "Equipment" },
  { id: "culture", label: "Culture" },
  { id: "notes", label: "Notes" }
];
/** Editing an existing character's ABCs: only its Ancestry, Background and Culture. */
const ABC_STEPS = ["ancestry", "background", "culture"];
const blankAbc = () => ({ ancestry: "", wasteling: false, background: "", focus: "", picks: {}, alloc: {}, homeland: "", circle: "", element: "", element2: "" });

/** World creation rules from settings. */
export function creationRules() {
  return {
    statPoints: game.settings.get("flowstate", "startingStatPoints"),
    items: game.settings.get("flowstate", "startingItems"),
    maxRarity: game.settings.get("flowstate", "startingMaxRarity"),
    grade: game.settings.get("flowstate", "startingGrade"),
    multiType: game.settings.get("flowstate", "startingMultiType") === true,
    currency: startingPurse(getCurrencies())                        // each currency's starting amount (the Currencies settings)
  };
}

/** Step-by-step character creation. Players use this instead of creating actors; the GM's client creates the character. */
export class CharacterWizard extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: "flowstate-character-wizard",
    tag: "form",
    classes: ["flowstate", "fs-wizard"],
    window: { title: "New Character", icon: "fa-solid fa-user-plus", resizable: true,
      controls: [{ icon: "fa-solid fa-graduation-cap", label: "Start over with the tutorial", action: "restartTutorial" }] },
    position: { width: 720, height: 760 },
    form: { handler: CharacterWizard.onChange, submitOnChange: true, closeOnSubmit: false },
    actions: {
      next: CharacterWizard.onNext,
      back: CharacterWizard.onBack,
      goto: CharacterWizard.onGoto,
      addItem: CharacterWizard.onAddItem,
      removeItem: CharacterWizard.onRemoveItem,
      pickImage: CharacterWizard.onPickImage,
      treeUp: CharacterWizard.onTreeUp,
      treeDown: CharacterWizard.onTreeDown,
      treeToggle: CharacterWizard.onTreeToggle,
      pickAncestry: CharacterWizard.onPickAncestry,
      randomDetail: CharacterWizard.onRandomDetail,
      pickBackground: CharacterWizard.onPickBackground,
      pickChoice: CharacterWizard.onPickChoice,
      pickFocus: CharacterWizard.onPickFocus,
      restartTutorial: CharacterWizard.onRestartTutorial,
      clearCulture: CharacterWizard.onClearCulture,
      allocUp: CharacterWizard.onAllocUp,
      allocDown: CharacterWizard.onAllocDown,
      finish: CharacterWizard.onFinish
    }
  };

  static PARTS = {
    body: { template: "systems/flowstate/templates/wizard.hbs", scrollable: [".fs-wizard-body"] }
  };

  /** Open the wizard (or bring the open one to the front). */
  static open() {
    const existing = foundry.applications.instances.get(this.DEFAULT_OPTIONS.id);
    if (existing) return existing.bringToFront?.() ?? existing.render(true);
    return new this().render(true);
  }

  /**
   * GM: change an existing character's Ancestry, Background or Culture with the wizard's first three steps. The Background's free trees are worked
   * out again; tiers the character paid for stay (trees the new choices no longer allow are removed, refunding their Skill Points).
   */
  static openFor(actor) {
    if (!game.user.isGM || !actor) return null;
    const app = new this({ id: `flowstate-abc-${actor.id}`, window: { title: `Ancestry, Background and Culture: ${actor.name}`, icon: "fa-solid fa-people-group" } });
    const abc = { ...blankAbc(), ...foundry.utils.deepClone(actor.system.abc ?? {}) };
    Object.assign(app.state, { abc, trees: foundry.utils.deepClone(actor.system.trees ?? {}), freeTrees: foundry.utils.deepClone(actor.system.freeTrees ?? {}), name: actor.name, img: actor.img });
    app.editActor = actor;
    return app.render(true);
  }
  editActor = null;
  get steps() { return this.editActor ? STEPS.filter(s => ABC_STEPS.includes(s.id)) : STEPS; }

  state = { step: 0, name: "", img: creation.DEFAULT_IMG, stats: creation.emptyStats(), items: [], trees: {}, freeTrees: {}, skillArch: "ancestry", openTree: null, abc: blankAbc(), details: {} };

  /** The Background's free trees for the current choices. */
  free() { return abcRules.freeTreesFor(this.state.abc); }
  /** Rebuild the player's trees on top of the (new) free trees: what they bought above the old free tiers stays. */
  syncFree() {
    const st = this.state, free = this.free().trees;
    st.trees = creation.withFree(Object.fromEntries(Object.entries(st.trees).filter(([id, t]) => t > (st.freeTrees?.[id] ?? 0))), free);
    st.freeTrees = free;
  }

  async _prepareContext(options) {
    const rules = creationRules();
    const st = this.state;
    const pv = creation.preview(st, rules);
    const spent = creation.statTotal(st.stats);
    const remaining = rules.statPoints - spent;
    const steps = this.steps;
    st.step = Math.min(st.step, steps.length - 1);
    const step = steps[st.step].id;

    const groups = {};
    for (const [key, meta] of Object.entries(STATS)) {
      (groups[meta.group] ??= { name: meta.group, stats: [] }).stats.push({
        key, label: meta.label, value: st.stats[key], effective: pv.effective[key].value, die: pv.effective[key].die
      });
    }

    const eff = { str: pv.effective.str.value, dex: pv.effective.dex.value };
    const weaponTypes = Object.fromEntries(Object.entries(WEAPON_TYPES).filter(([k, v]) => k !== "unarmed" && k !== "improvised" && !v.hidden).map(([k, v]) => [k, `${v.label}${v.ranged ? " (ranged)" : ""}`]));
    // Each piece's details: labeled numbers (facts), what its type/material/form does (notes), its rarity and Codex pages.
    const fact = (label, value, tip = "") => ({ label, value: String(value), tip });
    const link = (label, codex) => ({ label, codex });
    const rar = r => (r ? { key: rarityKey(r), label: RARITIES[rarityKey(r)] ?? r } : null);          // Forms and Affixes write theirs as "very rare"
    // What the character can use with these stats: the other kinds' Add buttons are hidden (and a named item of such a kind isn't offered).
    const usable = creation.usableKinds(pv.effective);
    const items = st.items.map((slot, index) => {
      if (slot.kind === "potion") {
        const pt = POTIONS[slot.potion];
        return { index, ...slot, potionSlot: true, name: creation.slotName(slot), potionChoices: lesserPotions(),
          summary: pt ? `${pt.kind === "energy" ? "Energy" : "Health"} potion · free, for one item pick · 1 AP to drink, one potion per rest` : "Pick a potion.",
          effect: "", rarity: rar(pt?.rarity), links: ITEM_CATALOG[potionKey(slot.potion)] ? [link(pt.label, `item:${potionKey(slot.potion)}`)] : [], facts: [], notes: [] };
      }
      if (slot.kind === "named") {
        const e = ITEM_CATALOG[slot.key];
        return { index, ...slot, namedSlot: true, name: creation.slotName(slot),
          namedChoices: Object.fromEntries(Object.entries(creation.allowedNamed(rules.maxRarity)).filter(([k]) => k === slot.key || usable[ITEM_CATALOG[k]?.type] !== false)),
          summary: e ? `${ITEM_TYPES[e.type]?.one ?? e.type} · ${entrySummary(e, { CASTING_FORMS })}` : "Pick a named item.",
          effect: e?.description ? String(e.description).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() : "",
          rarity: rar(e?.rarity), links: e ? [link(e.name, `item:${slot.key}`)] : [], facts: [], notes: [] };
      }
      if (slot.kind === "foci" || slot.kind === "shroud") {
        const foci = slot.kind === "foci";
        const t = foci ? FOCI_TYPES[slot.fociType] : SHROUD_TYPES[slot.shroudType];
        const p = foci ? fociProfile({ ...slot, grade: rules.grade, affixes: [] }, { reach: pv.effective.reach.value, grasp: pv.effective.grasp.value })
          : shroudProfile({ ...slot, grade: rules.grade, affixes: [] }, pv.effective.build.value);
        return { index, ...slot, magic: true, foci, name: creation.slotName(slot),
          typeChoices: foci
            ? Object.entries(CASTING_FORMS).map(([form, f]) => ({ label: f.label, options: Object.fromEntries(Object.entries(FOCI_TYPES).filter(([, x]) => x.form === form && !x.hidden).map(([k, x]) => [k, x.label])) }))
            : [{ label: "Shroud", options: Object.fromEntries(Object.entries(SHROUD_TYPES).filter(([, x]) => !x.hidden).map(([k, x]) => [k, x.label])) }],
          selected: foci ? slot.fociType : slot.shroudType,
          summary: !p.valid ? p.error : foci
            ? `${p.formLabel}: ${p.formText} · Durability ${p.durability}, Limit ${p.limit} · Free Affixes: ${t.free}${t.plus ? " · doubles one Affix" : ""}`
            : `Durability ${p.durability}, Limit ${p.limit} (×${p.mult} Build) · Free Affixes: ${t.free}${t.plus ? " · doubles one Affix" : ""}`,
          effect: "",
          links: [link(t?.label ?? "Type", foci ? `foci:${slot.fociType}` : `shroud:${slot.shroudType}`), ...(foci && p.form ? [link(p.formLabel, `castingForm:${p.form}`)] : [])],
          facts: !p.valid ? [] : foci ? [
            fact("Form", p.formLabel, p.formText),
            fact("Scales with", `${p.form === "multi" ? "Lesser" : STATS[p.scalingStat]?.label ?? p.scalingStat} ${p.scaling}`, `Your ${p.form === "multi" ? "lesser of Reach and Grasp" : STATS[p.scalingStat]?.label ?? p.scalingStat}, capped at ${rules.grade * 10} by the Grade`),
            fact("Cast", `${p.castAP} AP`), fact("Threshold Red.", p.tr ?? "as Raw Casting", "Threshold Reduction: lowers a spell's Threshold"),
            fact("Durability", p.durability), fact("Limit", p.limit),
            fact("Free Affixes", t.free, "Attuned Affixes up to this cost no speed"),
            ...(p.twoHandCast ? [fact("Hands", "Two to cast")] : []),
            ...(t.plus ? [fact("Doubles", "one Affix")] : [])
          ] : [
            fact("Durability", p.durability), fact("Limit", p.limit, `The listed ${t.limit} × ${p.mult} (your Build, capped by the Grade, per 10)`),
            fact("Recovers", p.fixedDur ? "fully each turn" : `${p.baseLimit} a turn`), fact("Free Affixes", t.free, "Attuned Affixes up to this cost no speed"),
            ...(t.plus ? [fact("Doubles", "one Affix")] : [])
          ],
          notes: t?.effect ? [{ label: t.label, text: t.effect }] : [] };
      }
      if (slot.kind === "icon") {
        const form = mentalRules.FORMS[slot.iconForm];
        // Only the Forms within the starting rarity limit.
        const allowedForms = creation.allowedForms(rules.maxRarity);
        const typeChoices = mentalRules.formGroups().map(g => ({ ...g, options: Object.fromEntries(Object.entries(g.options).filter(([k]) => k in allowedForms)) })).filter(g => Object.keys(g.options).length);
        return { index, ...slot, icon: true, name: creation.slotName(slot), typeChoices, selected: slot.iconForm,
          summary: `${mentalRules.KINDS[form?.align]?.label ?? ""} Form · ${form?.rarity ?? ""} · attune to it for 6 AP in combat; pick its Tenet on the item once you know a Wonder`,
          effect: "", rarity: rar(form?.rarity),
          links: form ? [link(form.name, `form:${slot.iconForm}`)] : [],
          facts: form ? [fact("Alignment", mentalRules.KINDS[form.align]?.label ?? form.align), ...(form.ap ? [fact("Ward", `${form.ap} AP`)] : []), fact("Attune", "6 AP in combat")] : [],
          notes: form ? [{ label: "Ward", text: form.ward }, { label: "Enhanced", text: form.enhance }] : [] };
      }
      if (slot.kind === "affix") {
        const a = AFFIXES[slot.affix];
        return { index, ...slot, affixSlot: true, name: creation.slotName(slot),
          affixChoices: creation.allowedAffixes(rules.maxRarity), sideChoices: AFFIX_SIDES,
          summary: `Attuned to its ${AFFIX_SIDES[slot.side] ?? "Offensive"} form: ${slot.side === "defensive" ? "your Shroud" : "your Foci and raw casting"}. Costs 20% speed past your Free Affixes`,
          effect: "", rarity: rar(a?.rarity),
          links: a ? [link(a.label, `affix:${slot.affix}`)] : [],
          facts: a ? [fact("Works through", slot.side === "defensive" ? "your Shroud" : "your Foci and raw casting"), fact("Speed", "−20%", "Past your attuned Foci's and Shroud's Free Affixes")] : [],
          notes: a ? [{ label: "Offensive (Foci)", text: a.foci, on: slot.side !== "defensive" }, { label: "Defensive (Shroud)", text: a.shroud, on: slot.side === "defensive" }] : [] };
      }
      const armor = slot.kind === "armor";
      const p = armor
        ? armorProfile({ weight: slot.weight, material: slot.material, grade: rules.grade }, pv.effective.con.value)
        : weaponProfile({ type: slot.type, weight: slot.weight, material: slot.material, grade: rules.grade }, eff);
      return {
        index, ...slot, armor, name: creation.slotName(slot),
        weights: armor ? Object.fromEntries(Object.entries(ARMOR_WEIGHTS).map(([k, v]) => [k, v.label]))
          : Object.fromEntries(Object.entries(WEIGHTS).map(([k, v]) => [k, `${v.label} (${STATS[v.stat].abbr}, ${v.ap} AP)`])),
        materials: creation.allowedMaterials(slot.kind, slot.weight, rules.maxRarity),
        summary: !p.valid ? p.error : armor
          ? `Limit ${p.limit} · Durability ${p.durability}${p.stealthDis ? ` · Stealth ${p.stealthDis === Infinity ? "auto-fail" : `Dis ×${p.stealthDis}`}` : ""} · ${p.moveText}`
          : `${p.display ?? p.formula} · ${p.ap} AP`,
        tags: !armor && p.valid ? describeTags(p.tags) : [],
        extraChoices: armor || !rules.multiType ? [] : Object.entries(weaponTypes).filter(([k]) => k !== slot.type)
          .map(([k, label]) => ({ key: k, label, on: (slot.extraTypes ?? []).includes(k) })),
        effect: "",
        rarity: rar((armor ? ARMOR_MATERIALS : WEAPON_MATERIALS)[slot.material]?.rarity),
        links: armor ? [link(`${ARMOR_WEIGHTS[slot.weight]?.label ?? ""} armor`, `armorWeight:${slot.weight}`), link(ARMOR_MATERIALS[slot.material]?.label ?? slot.material, `armorMaterial:${slot.material}`)]
          : [link(WEAPON_TYPES[slot.type]?.label ?? slot.type, `weaponType:${slot.type}`), link(WEAPON_MATERIALS[slot.material]?.label ?? slot.material, `weaponMaterial:${slot.material}`)],
        facts: !p.valid ? [] : armor ? [
          fact("Limit", p.limit), fact("Durability", p.durability), fact("Speed", `−${p.speedPct}%`),
          fact("Stealth", !p.stealthDis ? "no penalty" : p.stealthDis === Infinity ? "auto-fail" : `Disadvantage ×${p.stealthDis}`), fact("Don", p.don)
        ] : [
          fact(`Damage (${DAMAGE_TYPES[p.damageType] ?? p.damageType})`, p.dice ? p.display ?? p.formula : "no dice yet", `One die per full 10 ${STATS[p.scalingStat]?.abbr ?? ""}, capped at ${rules.grade * 10} by the Grade`),
          fact("AP", p.ap), fact("Scales with", `${STATS[p.scalingStat]?.label ?? p.scalingStat} ${p.capped}${p.stat > p.capped ? ` (of ${p.stat})` : ""}`),
          fact("Hands", p.hands === 2 ? "Two" : "One"), fact("Range", p.ranged ? `${p.range} ft` : "Melee"),
          ...(p.throwType ? [fact("Thrown", THROW[p.throwType]?.label ?? p.throwType, `${THROW[p.throwType]?.range ?? "?"} ft`)] : []),
          fact("Durability", p.durability), fact("Limit", p.limit),
          ...(p.pierce ? [fact("Pierce", p.pierce)] : []), ...(p.bash ? [fact("Bash", p.bash)] : []),
          ...(p.knockback ? [fact("Knockback", `${p.knockback} ft`)] : []), ...(p.reloadRP ? [fact("Reload", `${p.reloadRP} RP`)] : [])
        ],
        notes: p.valid && p.effect ? [{ label: armor ? ARMOR_MATERIALS[slot.material]?.label ?? "Material" : WEAPON_MATERIALS[slot.material]?.label ?? "Material", text: p.effect }] : []
      };
    });
    // A slot added before the stats were lowered says why it can't be used yet.
    for (const it of items) it.why ||= usable[creation.slotKind(st.items[it.index])] === false ? `Can't be used yet: ${creation.UNUSABLE_WHY[creation.slotKind(st.items[it.index])]}.` : "";
    // A tree's tiers as the Skill Trees step shows them (entries, costs, Codex links; a Wonder's table worked out for these stats).
    const tierList = (t, owned, from = 1) => t.tiers.filter(x => x.tier >= from && (x.tier > 0 || x.entries.some(e => e.name || e.text))).map(x => ({ tier: x.tier, summary: x.summary, owned: x.tier <= owned,
      entries: x.entries.filter(e => e.name || e.text).map(e => ({ ...creation.entryBlurb(e), codex: e.name ? `entry:${t.id}:${String(e.name).replace(/^#\s*/, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}` : null })) }));
    const tableOf = t => (t.table?.rows?.length ? { title: t.table.title, rows: t.table.rows.map(([roll, effect, spans]) => ({ roll, effect: mentalRules.scaleSpans(effect, spans, mentalRules.wonderPower(pv.effective[mentalRules.KINDS[mentalRules.wonderById(t.id)?.kind ?? "dream"].stat]?.value ?? 0)) })) } : null);
    // A clickable tree name on an Ancestry or Background card ("Persuasion T2"); the open one shows its tiers under the card.
    const chip = (scope, id, tier = 0, label = null) => {
      const t = skills.treeById(id);
      if (!t) return null;
      const key = `${scope}:${id}`;
      return { key, id, label: label ?? `${t.name}${tier ? ` T${tier}` : ""}`, open: st.openTree === key, tier };
    };
    const opened = chips => {
      const c = chips.flat().find(x => x?.open);
      const t = c && skills.treeById(c.id);
      return t ? { id: t.id, name: t.name, tier: c.tier, ancestry: t.archetype === "ancestry", tiers: tierList(t, c.tier, t.archetype === "ancestry" ? 0 : 1), table: tableOf(t) } : null;
    };

    // Ancestry, Background and Culture.
    const abc = st.abc, anc = abcRules.ANCESTRIES[abc.ancestry] ?? null;
    const free = this.free();
    const freeTrees = free.trees;
    const ctx = abcRules.abcCtx(abc);
    const treeName = id => skills.treeById(id)?.name ?? id;
    // Every Ancestry in the doc's order, the Wasteling among them: picking it asks for your original Ancestry (`abc.ancestry`), whose core the Wasteling
    // core replaces (its Size, Languages, Backgrounds and Homelands stay).
    const ancestries = Object.values(abcRules.ANCESTRIES).filter(a => !a.hidden && !a.bestiary).map(a => {
      if (a.variant) {
        const selected = ctx.wasteling, chips = selected && anc ? skills.ancestryTrees(anc.id, true).map(t => chip("anc-wasteling", t.id)).filter(Boolean) : [];
        return { id: a.id, name: a.name, variant: true, selected, hidden: !!(abc.ancestry || abc.wasteling) && !selected,
          size: anc ? anc.size : "as your original Ancestry", lifespan: "undying", languages: anc?.languages ?? "", baseName: anc?.name ?? "",
          profile: a.profile.filter(p => !["Backgrounds and Homelands", "Lifespan"].includes(p.name) && !(anc && p.name === "Size and Languages")),
          baseChoices: abcRules.playerAncestries().map(b => ({ id: b.id, name: b.name, selected: b.id === abc.ancestry })), chips, openTree: opened(chips) };
      }
      const selected = a.id === abc.ancestry && !ctx.wasteling;
      const chips = skills.ancestryTrees(a.id).map(t => chip(`anc-${a.id}`, t.id)).filter(Boolean);
      return { id: a.id, name: a.name, size: a.size, selected, hidden: !!(abc.ancestry || abc.wasteling) && !selected, lifespan: a.lifespan, languages: a.languages,
        profile: a.profile.filter(p => !["Size", "Languages", "Lifespan", "Backgrounds", "Homelands", "Homeland"].includes(p.name)),
        trees: a.trees.map(treeName).join(", "), chips, openTree: opened(chips) };
    });
    const pkg = abc.background ? abcRules.packageFor(abc.background, abc.ancestry) : null;
    // A Background's starting trees as chips: its fixed trees in one row, then a row per choice ("one of", a Magic school, either/or). On the picked
    // Background each choice's chips get a pick button (the picks live on the card), and so does each focus.
    const slotMap = (p, focus) => Object.fromEntries(abcRules.choiceSlots(p, focus).map(x => [x.key, x]));
    const bgRows = (scope, items, prefix, slots, pickable) => {
      const fixed = [], rows = [];
      items.forEach((it, i) => {
        if (it.tree) { const c = chip(scope, abcRules.treeByName(it.tree)?.id, it.tier); if (c) fixed.push(c); return; }
        const slot = slots[prefix + i];
        if (!slot) return;
        const chips = slot.choices.map(c => { const x = chip(scope, c.id, c.tier, slot.tier ? skills.treeById(c.id)?.name : null); return x && { ...x, slot: slot.key, picked: pickable && abc.picks?.[slot.key] === c.id }; }).filter(Boolean);
        rows.push({ label: slot.tier ? `Pick one (Tier ${slot.tier})` : "Pick one", pickable, picked: chips.some(c => c.picked), chips });
      });
      return { fixed, rows };
    };
    const backgrounds = anc ? abcRules.backgroundsFor(abc.ancestry).map(b => {
      const p = abcRules.packageFor(b.id, abc.ancestry), scope = `bg-${b.id}`, selected = b.id === abc.background;
      const main = p ? bgRows(scope, p.items, "", slotMap(p, ""), selected) : { fixed: [], rows: [] };
      const focuses = (p?.options ?? []).map(o => ({ name: o.name, pickable: selected, picked: selected && abc.focus === o.name,
        ...bgRows(scope, o.trees ?? [], `focus:${o.name}:`, slotMap(p, o.name), selected && abc.focus === o.name) }));
      const all = [main, ...focuses].flatMap(g => [g.fixed, ...g.rows.map(x => x.chips)]);
      return { id: b.id, name: b.name, selected, hidden: !!abc.background && !selected, ...main, focuses,
        focusPicked: focuses.some(f => f.picked), openTree: opened(all) };
    }) : [];
    const allocState = { ...(abc.alloc ?? {}) };
    // The trees those points can go on: the Ancestry's own, or (the Outsider) every tree open with the points placed so far, grouped as the Skills tab.
    const allocTrees = !(pkg && free.owed) ? [] : free.anyTrees
      ? skills.skillGroups({ ancestry: ctx.ancestry, ancestryName: anc?.name ?? "", wasteling: ctx.wasteling })
        .flatMap(g => g.trees.filter(t => (Number(abc.alloc?.[t.id]) || 0) > 0 || skills.isAvailable(allocState, t, ctx)).map((t, i) => ({ t, group: i === 0 ? g.label : "" })))
      : skills.ancestryTrees(abc.ancestry, ctx.wasteling).map(t => ({ t, group: "" }));
    const allocRows = allocTrees.map(({ t, group }) => {
      const tier = Number(abc.alloc?.[t.id]) || 0, next = tier + 1, open = skills.isAvailable(allocState, t, ctx);
      const key = `alloc:${t.id}`;
      return { id: t.id, key, name: t.name, tier, group, nextCost: next <= skills.MAX_TIER ? next : null,
        canRaise: open && next <= skills.MAX_TIER && (free.allocCost ?? 0) + next <= free.owed, canLower: tier > 0,
        need: open ? "" : `needs ${skills.requirementText(t, ctx)}`, open: st.openTree === key, tiers: st.openTree === key ? tierList(t, tier, t.archetype === "ancestry" ? 0 : 1) : [] };
    });
    const homelands = anc ? abcRules.homelandsFor(abc.ancestry).map(h => ({ ...h, selected: h.id === abc.homeland, hidden: !!abc.homeland && h.id !== abc.homeland, shared: !h.ancestry })) : [];
    const circles = pkg ? abcRules.circlesFor(abc.background).map(c => ({ ...c, selected: c.id === abc.circle, hidden: !!abc.circle && c.id !== abc.circle, shared: !c.background })) : [];

    // Skill trees: spend the starting Skill Points (Theory first; it opens that Archetype's other trees). The Background's tiers are free.
    const sp = pv.skillPoints;
    const spentSP = skills.spentPoints(st.trees, freeTrees);
    const treeGroups = skills.skillGroups({ ancestry: ctx.ancestry, ancestryName: anc?.name ?? "", wasteling: ctx.wasteling });
    const arch = treeGroups.find(a => a.id === st.skillArch) ?? treeGroups[0];
    const available = arch.trees.filter(t => skills.isAvailable(st.trees, t, ctx));
    const treeRows = available.map(t => {
      const tier = skills.tierOf(st.trees, t.id), freeTier = skills.tierOf(freeTrees, t.id);
      const next = tier + 1;
      const dependents = tier > 0 ? Object.keys(st.trees).filter(id => {
        const other = skills.treeById(id);
        return other && other.id !== t.id && skills.tierOf(st.trees, id) > 0 && !skills.isAvailable({ ...st.trees, [t.id]: tier - 1 }, other, ctx);
      }) : [];
      return {
        id: t.id, name: t.name, tier, freeTier, theory: t.theory, open: st.openTree === t.id,
        canRaise: next <= skills.MAX_TIER && spentSP + next <= sp, nextCost: next <= skills.MAX_TIER ? next : null,
        canLower: tier > freeTier && !dependents.length,
        lowerTip: tier > 0 && tier <= freeTier ? "Free with your Background" : dependents.length ? "Lower the trees this tier opens first" : `Refund ${tier} SP`,
        tiers: tierList(t, tier, t.archetype === "ancestry" ? 0 : 1),
        // A Wonder's table, worked out for the Power these stats give (the tiers above stay as printed).
        table: tableOf(t)
      };
    });
    const pickedTrees = Object.entries(st.trees).filter(([, t]) => t > 0).map(([id, t]) => `${skills.treeById(id)?.name} ${t}${freeTrees[id] ? ` (${freeTrees[id] >= t ? "free" : `${freeTrees[id]} free`})` : ""}`);
    const armorCount = st.items.filter(creation.slotIsArmor).length;
    const errors = creation.validate(st, rules);

    return {
      steps: steps.map((s, i) => ({ ...s, index: i, num: i + 1, active: i === st.step, done: i < st.step })),
      step, isFirst: st.step === 0, isLast: st.step === steps.length - 1, editing: !!this.editActor, backDisabled: st.step === 0, suggest: {}, tutorial: null,
      [`is_${step}`]: true,
      rules, rarityLabel: RARITIES[rules.maxRarity],
      purse: getCurrencies().filter(c => rules.currency?.[c.id] > 0).map(c => `${rules.currency[c.id]} ${c.name}`).join(", "),
      name: st.name, img: st.img,
      abc, ancestries, anc, backgrounds, pkg,
      allocRows, owed: free.owed ?? 0, allocCost: free.allocCost ?? 0, allocAny: !!free.anyTrees,
      glandChoices: abc.ancestry === "drakenblood" ? Object.entries(abcRules.GLAND_ELEMENTS).map(([k, v]) => ({ k, v, selected: k === abc.element })) : null,
      homelands, circles,
      // Height and weight: the Ancestry's usual range as a hint, and a button that picks a random one in it (nothing is forced).
      details: Object.entries(creation.DETAIL_FIELDS).map(([k, label]) => {
        const r = (k === "height" || k === "weight") ? abcRules.bodyRange(abc)[k] : null, f = k === "height" ? abcRules.formatHeight : abcRules.formatWeight;
        return { k, label, value: st.details?.[k] ?? "", long: ["appearance", "personality", "goals", "backstory"].includes(k),
          hint: r ? `${f(r[0])} to ${f(r[1])}` : "", hintFor: r ? `${abc.wasteling ? "Wasteling " : ""}${anc?.name ?? ""}` : "" };
      }),
      homelandName: homelands.find(h => h.selected)?.name ?? "", circleName: circles.find(c => c.selected)?.name ?? "", backgroundName: pkg?.name ?? "",
      statGroups: Object.values(groups), spent, remaining, overspent: remaining < 0,
      preview: pv,
      items, weaponTypes, slotsLeft: rules.items - st.items.length,
      skillPoints: sp, spentSP, remainingSP: sp - spentSP, treeRows, pickedTrees,
      archetypes: treeGroups.map(a => ({ id: a.id, label: a.label, selected: a.id === arch.id })), archPlaceholder: "",
      lockedTrees: arch.trees.length - available.length, theoryName: arch.coreName,
      // Only the kinds this character can use show (each still needs a pick left; armor at most one). A Lesser potion is for anyone.
      show: usable, unusable: Object.entries(usable).filter(([, ok]) => !ok).map(([k]) => creation.UNUSABLE_WHY[k]),
      canAddWeapon: st.items.length < rules.items, canAddArmor: st.items.length < rules.items && armorCount < 1,
      canAddMagic: st.items.length < rules.items,
      canAddAffix: st.items.length < rules.items,
      canAddPotion: st.items.length < rules.items && Object.keys(lesserPotions()).length > 0,
      canAddNamed: st.items.length < rules.items && Object.keys(creation.allowedNamed(rules.maxRarity)).some(k => usable[ITEM_CATALOG[k]?.type] !== false),
      errors: this.editActor ? [...free.errors, ...abcRules.cultureErrors(abc)] : errors,
      ready: this.editActor ? !free.errors.length && !abcRules.cultureErrors(abc).length : !errors.length
    };
  }

  /** Keep typed values in state; re-render to update totals and previews. */
  static async onChange(event, form, formData) {
    const data = foundry.utils.expandObject(formData.object);
    const st = this.state;
    const rules = creationRules();
    if ("name" in data) st.name = data.name ?? "";
    if ("img" in data) st.img = data.img || creation.DEFAULT_IMG;
    if (data.skillArch) st.skillArch = data.skillArch;
    if (data.abc) {
      const a = st.abc, was = JSON.stringify([a.focus, a.picks]);
      for (const k of ["focus", "homeland", "circle", "element", "element2"]) if (k in data.abc) a[k] = String(data.abc[k] ?? "");
      if (data.abc.picks) a.picks = { ...a.picks, ...data.abc.picks };
      if (was !== JSON.stringify([a.focus, a.picks])) this.syncFree();
      // The Wasteling's original Ancestry: a new one starts the Background and Culture over.
      if ("base" in data.abc && a.wasteling) {
        const base = abcRules.playerAncestries().some(x => x.id === data.abc.base) ? data.abc.base : "";
        if (base !== a.ancestry) { st.abc = { ...blankAbc(), wasteling: true, ancestry: base }; st.freeTrees = {}; st.trees = {}; st.skillArch = "ancestry"; }
      }
    }
    if (data.details) st.details = { ...st.details, ...data.details };
    if (data.stats) for (const k of Object.keys(STATS)) if (k in data.stats) st.stats[k] = Math.max(0, Math.trunc(Number(data.stats[k]) || 0));
    if (data.items) {
      for (const [i, slot] of Object.entries(data.items)) {
        if (st.items[i]) st.items[i] = creation.normalizeSlot({ ...st.items[i], ...slot }, rules.maxRarity);
      }
    }
    this.render();
  }

  static onNext() { this.state.step = Math.min(this.steps.length - 1, this.state.step + 1); this.render(); }
  static onBack() { this.state.step = Math.max(0, this.state.step - 1); this.render(); }
  static onGoto(event, target) { this.state.step = Number(target.dataset.step) || 0; this.render(); }

  static onAddItem(event, target) {
    const rules = creationRules();
    if (this.state.items.length >= rules.items) return;
    // Only what the character can use with these stats (the button is hidden for the rest).
    const kind = target.dataset.kind;
    if (creation.usableKinds(creation.preview(this.state, rules).effective)[kind] === false) return ui.notifications.warn(`Not with these stats: ${creation.UNUSABLE_WHY[kind]}.`);
    this.state.items.push(creation.newSlot(target.dataset.kind, rules.maxRarity));
    this.render();
  }
  static onRemoveItem(event, target) {
    const gone = Number(target.dataset.index);
    this.state.items.splice(gone, 1);
    this.render();
  }

  /** Raise a tree one tier (tier N costs N Skill Points; the Background's free tiers cost nothing). */
  static onTreeUp(event, target) {
    const st = this.state;
    const id = target.dataset.tree;
    const tree = skills.treeById(id);
    const sp = creation.preview(st, creationRules()).skillPoints;
    const next = skills.tierOf(st.trees, id) + 1;
    const free = st.freeTrees ?? {}, ctx = abcRules.abcCtx(st.abc);
    if (!tree || next > skills.MAX_TIER || !skills.isAvailable(st.trees, tree, ctx)) return;
    const spent = skills.spentPoints(st.trees, free);
    if (spent + next > sp) return ui.notifications.warn(`Tier ${next} costs ${next} Skill Points; you have ${sp - spent} left.`);
    st.trees[id] = next;
    this.render();
  }
  static onTreeDown(event, target) {
    const st = this.state;
    const id = target.dataset.tree;
    const tier = skills.tierOf(st.trees, id);
    if (tier < 1) return;
    if (tier <= skills.tierOf(st.freeTrees ?? {}, id)) return ui.notifications.warn("That tier comes free with your Background.");
    if (tier === 1) delete st.trees[id]; else st.trees[id] = tier - 1;
    // Lowering a tree can't strand the trees it opened.
    if (creation.validateTrees(st.trees, Infinity, { free: st.freeTrees ?? {}, ...abcRules.abcCtx(st.abc) }).length) {
      st.trees[id] = tier;
      return ui.notifications.warn("Lower the trees this tier opens first.");
    }
    this.render();
  }

  /** Pick an Ancestry (a new one clears the Background and Culture picked for the old one). */
  static onPickAncestry(event, target) {
    const st = this.state, id = target.dataset.id;
    if (!abcRules.ANCESTRIES[id] || abcRules.ANCESTRIES[id].bestiary) return;
    // Picking your Ancestry again unpicks it: the full list shows again (and what hung on it is cleared). The Wasteling then asks for your original one.
    if (abcRules.ANCESTRIES[id].variant) st.abc = st.abc.wasteling ? blankAbc() : { ...blankAbc(), wasteling: true };
    else st.abc = st.abc.ancestry === id && !st.abc.wasteling ? blankAbc() : { ...blankAbc(), ancestry: id };
    st.freeTrees = {}; st.trees = {}; st.skillArch = "ancestry";
    this.render();
  }
  /** A random height or weight in the Ancestry's usual range (the field stays the player's to change). */
  static onRandomDetail(event, target) {
    const k = target.dataset.k, r = abcRules.bodyRange(this.state.abc)[k];
    if (!r) return;
    const v = abcRules.randomIn(r);
    this.state.details = { ...this.state.details, [k]: k === "height" ? abcRules.formatHeight(v) : abcRules.formatWeight(v) };
    this.render();
  }
  /** Pick a Background (its choices start empty; the trees bought for the old one are cleared). */
  static onPickBackground(event, target) {
    const st = this.state, id = st.abc.background === target.dataset.id ? "" : target.dataset.id;          // again: unpick it (the list shows again)
    Object.assign(st.abc, { background: id, focus: "", picks: {}, alloc: {}, circle: "" });
    st.freeTrees = {}; st.trees = {};
    this.syncFree();
    this.render();
  }
  /** Pick a tree for one of the Background's choices, on its card (the same tree again unpicks it). */
  static onPickChoice(event, target) {
    const a = this.state.abc, { slot, id } = target.dataset;
    const picks = { ...(a.picks ?? {}) };
    if (picks[slot] === id) delete picks[slot]; else picks[slot] = id;
    a.picks = picks;
    this.syncFree();
    this.render();
  }
  /** Pick the Background's focus (again: unpick it); the old focus's picks go. */
  static onPickFocus(event, target) {
    const a = this.state.abc, f = target.dataset.focus;
    a.focus = a.focus === f ? "" : f;
    a.picks = Object.fromEntries(Object.entries(a.picks ?? {}).filter(([k]) => !k.startsWith("focus:")));
    this.syncFree();
    this.render();
  }
  /** The menu's "Start over with the tutorial" (tutorial.mjs imports this file, so it's loaded when used). */
  static async onRestartTutorial() {
    const { restartWithTutorial } = await import("./tutorial.mjs");
    return restartWithTutorial(this);
  }
  _getHeaderControls() {
    const controls = super._getHeaderControls();
    return this.editActor ? controls.filter(c => c.action !== "restartTutorial") : controls;
  }
  /** Unpick the Homeland or the Circle (its full list shows again). */
  static onClearCulture(event, target) {
    const part = target.dataset.part;
    if (part === "homeland" || part === "circle") { this.state.abc[part] = ""; this.render(); }
  }
  /** The Outsider's points (on any trees), or a Background's leftovers (on the Ancestry's own trees). */
  static onAllocUp(event, target) {
    const st = this.state, id = target.dataset.tree, t = skills.treeById(id);
    const tier = Number(st.abc.alloc?.[id]) || 0, f = this.free();
    if (!t || tier >= skills.MAX_TIER || !skills.isAvailable({ ...st.abc.alloc }, t, abcRules.abcCtx(st.abc))) return;
    if ((f.allocCost ?? 0) + tier + 1 > (f.owed ?? 0)) return ui.notifications.warn(`Tier ${tier + 1} costs ${tier + 1}; ${(f.owed ?? 0) - (f.allocCost ?? 0)} left.`);
    st.abc.alloc = { ...st.abc.alloc, [id]: tier + 1 };
    this.syncFree(); this.render();
  }
  static onAllocDown(event, target) {
    const st = this.state, id = target.dataset.tree;
    const tier = Number(st.abc.alloc?.[id]) || 0;
    if (tier < 1) return;
    const alloc = { ...st.abc.alloc, [id]: tier - 1 };
    if (!alloc[id]) delete alloc[id];
    if (Object.keys(alloc).some(x => !skills.isAvailable(alloc, skills.treeById(x), abcRules.abcCtx(st.abc)))) return ui.notifications.warn("Lower the trees this tier opens first.");
    st.abc.alloc = alloc;
    this.syncFree(); this.render();
  }
  static onTreeToggle(event, target) {
    const key = target.dataset.key ?? target.dataset.tree;
    this.state.openTree = this.state.openTree === key ? null : key;
    this.render();
  }

  /** The GM's change to an existing character's ABCs: new free trees, the paid tiers kept where the new choices still allow them, Size from the Ancestry. */
  async applyToActor() {
    const actor = this.editActor, abc = creation.cleanAbc(this.state.abc);
    const free = abcRules.freeTreesFor(abc);
    if (free.errors.length) return ui.notifications.warn(free.errors[0]);
    const oldFree = actor.system.freeTrees ?? {}, ctx = abcRules.abcCtx(abc);
    const paid = Object.fromEntries(Object.entries(actor.system.trees ?? {}).filter(([id, t]) => t > (oldFree[id] ?? 0)));
    let trees = creation.withFree(paid, free.trees);
    // Drop trees the new choices don't allow (another Ancestry's trees, or ones whose requirement is gone), until nothing changes.
    for (let i = 0; i < 6; i++) {
      const gone = Object.keys(trees).filter(id => !skills.isAvailable(trees, skills.treeById(id), ctx));
      if (!gone.length) break;
      for (const id of gone) delete trees[id];
    }
    const removed = Object.keys(actor.system.trees ?? {}).filter(id => !(id in trees)).map(id => skills.treeById(id)?.name ?? id);
    const ok = await DialogV2().confirm({ window: { title: `Change ${actor.name}'s ABCs?` }, rejectClose: false,
      content: `<p>${esc(actor.name)} becomes a <strong>${abc.wasteling ? "Wasteling " : ""}${esc(abcRules.ANCESTRIES[abc.ancestry]?.name ?? "")}</strong> ${esc(abcRules.BACKGROUNDS[abc.background]?.name ?? "")}.</p>
        <p>Free trees: ${Object.entries(free.trees).map(([id, t]) => `${esc(skills.treeById(id)?.name ?? id)} ${t}`).join(", ") || "none"}.</p>
        ${removed.length ? `<p>These trees go (their Skill Points come back): ${removed.map(esc).join(", ")}.</p>` : ""}` });
    if (!ok) return;
    // Object fields merge, so the trees, choices and free trees are written whole: Foundry v14's ForcedReplacement, or (v13) deleting the old keys first.
    const opts = { flowstateAncestry: true, flowstateSystem: true };
    const Replace = foundry.data.operators?.ForcedReplacement;
    const whole = v => (Replace ? Replace.create(v) : v);
    if (!Replace) {
      const gone = Object.fromEntries(Object.keys(actor.system.trees ?? {}).filter(id => !(id in trees)).map(id => [`system.trees.-=${id}`, null]));
      await actor.update({ ...gone, "system.-=abc": null, "system.-=freeTrees": null }, opts);
    }
    await actor.update({ "system.trees": whole(trees), "system.abc": whole(abc), "system.freeTrees": whole(free.trees), "system.size": abcRules.ancestrySize(abc.ancestry) }, opts);
    ui.notifications.info(`${actor.name}'s Ancestry, Background and Culture are updated.`);
    this.close();
  }

  static async onPickImage() {
    const url = await askImage("Portrait", this.state.img);
    if (url) { this.state.img = url; this.render(); }
  }

  static async onFinish() {
    if (this.editActor) return this.applyToActor();
    const rules = creationRules();
    const errors = creation.validate(this.state, rules);
    if (errors.length) return ui.notifications.warn(errors[0]);
    if (!game.user.isGM && !game.users.activeGM) return ui.notifications.error("A GM must be connected to create your character.");
    await actions.requestGM("createCharacter", { userId: game.user.id, choice: foundry.utils.deepClone(this.state) });
    ui.notifications.info(`Creating ${this.state.name}…`);
    this.close();
    return true;                                                // sent (the tutorial goes on only then)
  }
}

/**
 * GM side: re-validate the choice (never trust the client), then create the locked character for the player
 * and make it their assigned character if they don't have one.
 */
export async function createCharacterForUser({ userId, choice }, senderId = null) {
  const user = game.users.get(senderId ?? userId);                        // a relayed request makes the asking player's character, whoever it names
  userId = user?.id ?? userId;
  const rules = creationRules();
  const errors = creation.validate(choice, rules);
  if (!user || errors.length) {
    return ChatMessage.create({
      whisper: [userId, ...game.users.filter(u => u.isGM).map(u => u.id)],
      content: `<div class="flowstate-card"><header class="fs-card-title">Character not created</header><ul class="fs-list">${errors.map(e => `<li>${esc(e)}</li>`).join("")}</ul></div>`
    });
  }
  const actor = await Actor.create(creation.buildActorData(choice, rules, userId));
  if (actor && !user.isGM && !user.character) await user.update({ character: actor.id });
  await ChatMessage.create({
    content: `<div class="flowstate-card"><header class="fs-card-title">New character</header><p><strong>${esc(user.name)}</strong> created <strong>${esc(actor.name)}</strong>.</p></div>`
  });
  return actor;
}
