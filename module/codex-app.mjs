/**
 * The Codex window (Foundry side; codex.mjs builds the pages and codex-book.mjs lays them out as a book: the contents on the left are its Parts,
 * chapters and Appendices; a page shows the trail down to it and the pages before and after). Every player and the GM can open it: from the Journal sidebar's Codex button, the
 * `/codex [search]` chat command, a sheet's header menu, or any link with `data-codex` (sheets, chat cards, the wizard, journal text written as
 * `@Codex[<page id or name>]{label}`). Pages the world hides are shown to the GM only, and so is the Bestiary (codex.mjs's `canRead`), except the pages of a Bestiary creature a player owns (`ownOf`).
 */
import { codexIndex, findPage, searchCodex, renderPage, setStatuses, idForName, codexId, bookPlace, bookFrame, canRead, ownPages, HOME } from "./codex.mjs";
import { escapeHtml } from "./codex-md.mjs";

let CodexClass = null;
function codexClass() {
  if (CodexClass) return CodexClass;
  const { HandlebarsApplicationMixin, ApplicationV2 } = foundry.applications.api;
  class Codex extends HandlebarsApplicationMixin(ApplicationV2) {
    static DEFAULT_OPTIONS = {
      id: "flowstate-codex",
      classes: ["flowstate", "fs-codex"],
      window: { title: "Codex", icon: "fa-solid fa-book-open", resizable: true },
      position: { width: 960, height: 760 },
      actions: { back: Codex.onBack, forward: Codex.onForward, copyLink: Codex.onCopyLink, toggleHidden: Codex.onToggleHidden, toggleGroup: Codex.onToggleGroup, home: Codex.onHome, contents: Codex.onContents }
    };
    static PARTS = { body: { template: "systems/flowstate/templates/codex.hbs", scrollable: [".fs-codex-nav", ".fs-codex-page"] } };

    history = [];
    pos = -1;
    query = "";
    showHidden = false;
    open = new Set();

    get pageId() { return this.history[this.pos] ?? null; }

    /** Show a page (by id or name), remembering where we were. */
    go(idOrName) {
      const p = findPage(idOrName);
      if (!p) { ui.notifications.info(`The Codex has no page for "${idOrName}".`); return; }
      if (this.pageId !== p.id) { this.history = [...this.history.slice(0, this.pos + 1), p.id].slice(-100); this.pos = this.history.length - 1; }
      const place = bookPlace(p.id);
      if (place?.chapter) this.open.add(`${place.part.id}/${place.chapter.key}`);
      this.render({ force: true });
    }

    async _prepareContext() {
      const gm = game.user.isGM, ix = codexIndex(), seeHidden = gm && this.showHidden;
      const reader = { gm, hidden: seeHidden, own: ownOf() };               // a GM reads the GM-only pages (a player those of their own creatures); what the world hides only on request
      const pageId = this.pageId ?? HOME;                                  // nothing open yet: the Contents
      const page = ix.pages.get(pageId) ?? null;
      const visible = id => { const p = ix.pages.get(id); return !!p && !p.cut && canRead(p, reader); };
      const whereOf = p => { const w = bookPlace(p.id); return w ? (w.chapter && !w.part.flat ? w.chapter.label : w.part.label) : ""; };
      const results = this.query.length >= 2 ? searchCodex(this.query, reader).map(p => ({ id: p.id, title: p.title, subtitle: p.subtitle || whereOf(p) || p.group || "", current: p.id === pageId })) : null;
      const shown = page && canRead(page, reader) ? page : null;
      const frame = shown ? bookFrame(shown.id, { visible }) : { crumbs: [], prev: null, next: null };
      /** A chapter's pages as the contents list them: its headings kept only where a page under them shows. */
      const rows = items => {
        const out = [];
        let head = null;
        for (const i of items) {
          if (i.head !== undefined) { head = i.head; continue; }
          if (!visible(i.id)) continue;
          if (head !== null) { out.push({ head }); head = null; }
          out.push({ id: i.id, title: ix.pages.get(i.id).title, current: i.id === pageId, hidden: ix.pages.get(i.id).hidden });
        }
        return out;
      };
      return {
        gm, showHidden: this.showHidden, query: this.query, results, noResults: results && !results.length,
        canBack: this.pos > 0, canForward: this.pos < this.history.length - 1,
        nav: ix.nav.map(s => ({ id: s.id, label: s.label, icon: s.icon, gmOnly: gm && s.gmOnly, page: s.page && visible(s.page) ? s.page : null, current: s.page === pageId, flat: s.flat,
          groups: s.groups.map(g => { const items = rows(g.items); return { key: g.key, label: g.label, page: g.page && visible(g.page) ? g.page : null, current: g.page === pageId,
            open: this.open.has(g.key), count: items.filter(i => i.id).length, items }; }).filter(g => g.items.length || g.page) })).filter(s => s.groups.length),
        home: pageId === HOME, forGM: !!page?.gmOnly && !shown, crumbs: frame.crumbs, prev: frame.prev, next: frame.next, pager: !!(frame.prev || frame.next),
        page: shown ? { id: shown.id, title: shown.chapterLabel ?? shown.title, subtitle: shown.subtitle ?? (shown.chapterLabel && !shown.chapterLabel.endsWith(shown.title) ? shown.title : ""), badge: shown.badge ?? "", img: shown.img ?? "",
          hidden: shown.hidden, gmOnly: gm && !!shown.gmOnly, html: renderPage(shown, reader) } : null
      };
    }

    _onRender(context, options) {
      super._onRender?.(context, options);
      // A new page starts at its top (the window keeps its scroll through a re-render of the same page).
      const shownId = context.page?.id ?? null;
      if (shownId !== this._shown) { this._shown = shownId; const el = this.element.querySelector(".fs-codex-page"); if (el) el.scrollTop = 0; }
      const search = this.element.querySelector("[name=codexSearch]");
      search?.addEventListener("input", ev => {
        this.query = ev.currentTarget.value;
        clearTimeout(this._t);
        this._t = setTimeout(async () => { await this.render(); const s = this.element.querySelector("[name=codexSearch]"); s?.focus(); s?.setSelectionRange?.(s.value.length, s.value.length); }, 200);
      });
      search?.addEventListener("keydown", ev => {
        if (ev.key !== "Enter") return;
        ev.preventDefault();
        const first = this.element.querySelector(".fs-codex-results [data-codex]");
        if (first) this.go(first.dataset.codex);
      });
    }

    static onBack() { if (this.pos > 0) { this.pos--; this.render(); } }
    static onForward() { if (this.pos < this.history.length - 1) { this.pos++; this.render(); } }
    static onHome() { this.query = ""; this.render(); }
    static onContents() { this.query = ""; this.go(HOME); }
    static onToggleHidden() { this.showHidden = !this.showHidden; this.render(); }
    static onToggleGroup(event, target) {
      const k = target.dataset.group;
      if (this.open.has(k)) this.open.delete(k); else this.open.add(k);
      this.render();
    }
    /** Copy a link to this page for a journal or an item's text: @Codex[id]{Title}. */
    static async onCopyLink() {
      const p = this.pageId && codexIndex().pages.get(this.pageId);
      if (!p) return;
      const text = `@Codex[${p.id}]{${p.title}}`;
      try { await navigator.clipboard.writeText(text); ui.notifications.info(`Copied ${text}: paste it into any journal or description.`); }
      catch (err) { ui.notifications.info(text); }
    }
  }
  CodexClass = Codex;
  return Codex;
}

/** Open the Codex (on a page, by id or name, or on a search). */
export function openCodex(target = null, { search = null } = {}) {
  const Cls = codexClass();
  const app = foundry.applications.instances.get("flowstate-codex") ?? new Cls();
  if (search != null) { app.query = String(search); app.render({ force: true }); return app; }
  if (target) app.go(target); else app.render({ force: true });
  return app;
}

/**
 * The GM's pages this user may read all the same: those of the Bestiary creatures they own (a bound Omen, a creature the GM handed them).
 * Null for a GM, who reads everything. Kept until the user's creatures or the index change.
 */
let ownCache = null;
function ownOf() {
  const user = globalThis.game?.user;
  if (!user || user.isGM) return null;
  const mine = new Map();
  for (const a of game.actors ?? []) {
    const abc = a.system?.abc;
    if (abc?.ancestry && findPage(`abc:ancestry:${abc.ancestry}`)?.gmOnly && a.isOwner) mine.set(`${abc.ancestry}/${abc.background ?? ""}`, { ancestry: abc.ancestry, background: abc.background });
  }
  const key = `${codexIndex().version}|${[...mine.keys()].sort().join(",")}`;
  if (ownCache?.key !== key) ownCache = { key, ids: ownPages([...mine.values()]) };
  return ownCache.ids;
}

/** May this user read the page (a page, an id or a name)? Players can't read what the world hides, nor the GM's pages (the Bestiary) but for their own creatures'. */
export function readable(page) {
  const p = typeof page === "string" ? findPage(page) : page;
  return canRead(p, { gm: !!game.user?.isGM, own: ownOf() });
}

/** A link to a Codex page for HTML the system builds (a book icon by default, or `label`). Empty when there's no such page. */
export function codexLink(idOrName, { label = null, icon = true, cls = "" } = {}) {
  const p = findPage(idOrName) ?? (idForName(idOrName) ? findPage(idForName(idOrName)) : null);
  if (!readable(p)) return label ? escapeHtml(label) : "";
  const inner = label ? escapeHtml(label) : `<i class="fa-solid fa-book-open"></i>`;
  return `<a class="fs-codex-link ${icon && !label ? "fs-codex-icon" : ""} ${cls}" data-codex="${escapeHtml(p.id)}" data-tooltip="Codex: ${escapeHtml(p.title)}">${inner}</a>`;
}

export function registerCodex() {
  // Any element with data-codex, anywhere (sheets, chat, the wizard, journals), opens its page.
  document.addEventListener("click", ev => {
    const el = ev.target?.closest?.("[data-codex]");
    if (!el || ev.button !== 0) return;
    ev.preventDefault(); ev.stopPropagation();
    openCodex(el.dataset.codex);
  }, true);

  // Journal text: @Codex[weaponMaterial:iron]{Iron} or @Codex[Whirlwind].
  CONFIG.TextEditor.enrichers.push({
    pattern: /@Codex\[([^\]]+)\](?:\{([^}]+)\})?/g,
    enricher: async match => {
      const a = document.createElement("a");
      const p = findPage(match[1]);
      a.classList.add("fs-codex-link", "content-link");
      if (p?.gmOnly && !readable(p)) { const s = document.createElement("span"); s.textContent = match[2] ?? ""; return s; }   // a GM's page in a journal players read: its label, no link
      a.dataset.codex = p?.id ?? match[1];
      a.innerHTML = `<i class="fa-solid fa-book-open"></i> ${escapeHtml(match[2] ?? p?.title ?? match[1])}`;
      if (!p) a.classList.add("broken");
      return a;
    }
  });

  // /codex [search]
  Hooks.on("chatMessage", (log, message) => {
    const m = String(message).trim().match(/^\/codex(?:\s+(.+))?$/i);
    if (!m) return;
    const q = m[1]?.trim();
    if (q && readable(q)) openCodex(q); else openCodex(null, { search: q ?? "" });
    return false;
  });

  // A Codex button in the Journal sidebar for everyone.
  Hooks.on("renderJournalDirectory", (app, html) => {
    const root = html instanceof HTMLElement ? html : html?.[0];
    if (!root || root.querySelector(".fs-codex-btn")) return;
    const btn = document.createElement("button");
    btn.type = "button"; btn.className = "fs-codex-btn";
    btn.innerHTML = `<i class="fa-solid fa-book-open"></i> Codex`;
    btn.addEventListener("click", () => openCodex());
    (root.querySelector(".header-actions") ?? root.querySelector(".directory-header") ?? root).append(btn);
  });

  // Chat cards: a card about an ability, spell, Mode or rule ("Hero — Whirlwind") gets a book icon to its page.
  Hooks.on("renderChatMessageHTML", (message, html) => {
    for (const t of html?.querySelectorAll?.(".flowstate-card .fs-card-title") ?? []) {
      if (t.querySelector("[data-codex]")) continue;
      const text = (t.textContent ?? "").trim();
      const tries = [...text.split(/\s[—–]\s/).reverse(), text].map(x => x.replace(/\s*\([^)]*\)\s*$/, "").trim()).filter(Boolean);
      const id = tries.map(x => idForName(x)).find(x => x && !x.startsWith("item:"));
      if (id) t.insertAdjacentHTML("beforeend", ` ${codexLink(id)}`);
    }
  });

  Hooks.once("ready", () => { setStatuses(CONFIG.statusEffects); game.flowstate.codex = { open: openCodex, link: codexLink, id: codexId }; });
}
