/**
 * What a player's client may ask the GM's client to do over the socket (the GM relay in `actions.mjs`, `GM_ACTIONS`). The relay exists so that a player
 * can affect a creature or item they don't own (damage, conditions, Durability); it must not become a way to edit anything. Every request is checked
 * here: only the fields the system itself writes are accepted, and nothing that changes what a creature *is* (stats, Skill Points, trees, ownership).
 * Pure: no Foundry globals.
 */

/** Fields the system writes on a creature it doesn't own: health, the pools, conditions, and the system's own flags. */
const ACTOR_PATH = /^(system\.(hp\.(value|lost)|ap\.value|rp\.value|energy\.(value|bonus)|conditions\.[A-Za-z]+)|flags\.flowstate\.[\w.]+)$/;
/** ...on an item: Durability, a Carapace, where a Ward is placed, a Shroud's Alexandrite/Diamond memory, conditions on it, and the system's own flags. */
const ITEM_PATH = /^(system\.(wear|carapace|placedOn|lastType|hitSources|conditions\.[A-Za-z]+)|flags\.flowstate\.[\w.]+)$/;
/** ...on an Active Effect the system made: its numbers, its name and its description. */
const EFFECT_PATH = /^(flags\.flowstate\.spellEffect\.[\w.]+|flags\.flowstate\.ritual\.freeCasts|name|description)$/;

/** Statuses only the GM sets (Half / Full Stealth). */
const GM_ONLY = new Set(["halfStealth", "fullStealth"]);

const isObject = v => !!v && typeof v === "object" && !Array.isArray(v);
const onlyPaths = (data, re) => isObject(data) && Object.keys(data).length > 0 && Object.keys(data).every(k => re.test(k));
const finite = v => typeof v === "number" && Number.isFinite(v);
const str = v => typeof v === "string" && v.length > 0;
/** A plain item to create: a known kind with a name. */
const ITEM_KINDS = new Set(["weapon", "armor", "foci", "shroud", "affix", "icon", "gear"]);
const itemData = i => isObject(i) && ITEM_KINDS.has(i.type) && str(i.name);
/** A Summon or an Animation to create: a name, a picture, its numbers and the system's own flags (the summon flag names its caster). */
const CREATION_KEYS = new Set(["name", "img", "system", "flags"]);
/** What a spell may write on its own area Region (Amplify, the anti-magic Ritual). */
const TPL_FLAGS = new Set(["spell", "ritualOf", "casterUuid", "power", "health", "limit", "amplified"]);
/** A terrain square: one rectangle, the system's own flags, nothing else (no behaviors). */
const TERRAIN_KEYS = new Set(["name", "color", "visibility", "shapes", "flags"]);
const terrainData = d => isObject(d) && Object.keys(d).every(k => TERRAIN_KEYS.has(k)) && Array.isArray(d.shapes) && d.shapes.length === 1 && d.shapes[0]?.type === "rectangle"
  && ["x", "y", "width", "height"].every(k => finite(d.shapes[0][k])) && isObject(d.flags) && Object.keys(d.flags).every(k => k === "flowstate");
const word = v => typeof v === "string" && /^[\w.]+$/.test(v) && !/(^|\.)(__proto__|constructor|prototype)(\.|$)/.test(v);

/** Per-action checks for the requests whose payload carries data to write. Actions not listed here take only ids and numbers the GM side looks up itself. */
const CHECKS = {
  updateActor: p => onlyPaths(p.data, ACTOR_PATH),
  updateItem: p => onlyPaths(p.data, ITEM_PATH),
  changeEffect: p => p.data === null || p.data === undefined || onlyPaths(p.data, EFFECT_PATH),
  setActorFlag: p => word(p.key),
  setStatus: p => typeof p.status === "string" && !GM_ONLY.has(p.status) && typeof p.active === "boolean",
  setInitiative: p => typeof p.actor === "string" && finite(p.initiative) && p.initiative >= 0,
  moveToken: p => finite(p.x) && finite(p.y),
  wearItem: p => finite(p.amount),
  shopBuy: p => typeof p.target === "string" && typeof p.buyer === "string" && typeof p.item === "string" && Number.isInteger(p.quantity) && p.quantity >= 1 && p.quantity <= 1000,
  omenCreate: p => ["user", "wonder", "form"].every(k => typeof p[k] === "string") && Number.isInteger(p.depth) && p.depth >= 1 && p.depth <= 4 && (p.conc === null || typeof p.conc === "string") && (p.rend === null || typeof p.rend === "string"),
  omenState: p => typeof p.omen === "string" && ["hostile", "free", "ally", "bind", "dismiss", "unbind", "rebound", "count"].includes(p.op),
  shopRegrade: p => typeof p.target === "string" && typeof p.owner === "string" && typeof p.item === "string" && Number.isInteger(p.grade) && p.grade >= 0 && p.grade <= 1000,
  shopSell: p => typeof p.target === "string" && typeof p.seller === "string" && typeof p.item === "string" && Number.isInteger(p.quantity) && p.quantity >= 1 && p.quantity <= 1000,
  shopRepair: p => typeof p.target === "string" && typeof p.owner === "string" && typeof p.item === "string",
  shopOrder: p => typeof p.target === "string" && typeof p.buyer === "string" && str(p.key) && Number.isInteger(p.grade) && p.grade >= 1 && p.grade <= 1000 && Number.isInteger(p.quantity) && p.quantity >= 1 && p.quantity <= 1000,
  createTerrain: p => str(p.sceneId) && terrainData(p.data),
  tplFlags: p => str(p.sceneId) && str(p.id) && isObject(p.flags) && Object.keys(p.flags).every(k => TPL_FLAGS.has(k)),
  takeControl: p => str(p.actor) && str(p.caster),
  createCreation: p => isObject(p.data) && Object.keys(p.data).every(k => CREATION_KEYS.has(k)) && str(p.data.name) && isObject(p.data.system)
    && isObject(p.data.flags) && Object.keys(p.data.flags).every(k => k === "flowstate") && str(p.data.flags.flowstate?.summon?.owner)
    && (p.items === undefined || p.items === null || (Array.isArray(p.items) && p.items.length <= 50 && p.items.every(itemData)))
    && finite(p.x) && finite(p.y) && (p.initiative === undefined || p.initiative === null || finite(p.initiative)),
  deleteCreation: p => str(p.actorId),
  deleteMade: p => Array.isArray(p.uuids) && p.uuids.every(str),
  giveItems: p => str(p.actor) && Array.isArray(p.items) && p.items.length <= 50 && p.items.every(itemData),
  createPile: p => str(p.sceneId) && finite(p.x) && finite(p.y) && itemData(p.item),
  createWalls: p => str(p.sceneId) && Array.isArray(p.walls) && p.walls.length <= 200 && p.walls.every(w => isObject(w) && Array.isArray(w.c) && w.c.length === 4 && w.c.every(finite) && str(w.flags?.flowstate?.barrierOf)),
  createCharacter: p => isObject(p.choice),
  spiritCreate: p => str(p.actor) && str(p.sceneId) && finite(p.x) && finite(p.y),
  castChange: p => (p.power === undefined || finite(p.power)) && (p.hpLeft === undefined || finite(p.hpLeft)) && (p.damage === undefined || typeof p.damage === "string")
};

/** Is this relayed request one the GM side may carry out? */
export function relayAllowed(action, payload, actions) {
  if (typeof action !== "string" || !Object.prototype.hasOwnProperty.call(actions, action)) return false;
  if (!isObject(payload)) return false;
  const check = CHECKS[action];
  return check ? !!check(payload) : true;
}

/**
 * The document a relayed request writes to: the creature (an item or effect of it counts as the creature), the token or scene, or the chat message.
 * Requests that name nothing return null. Pure.
 */
export function relayKey(payload) {
  const raw = payload?.target ?? payload?.uuid ?? payload?.actor ?? payload?.actorId ?? payload?.sceneId ?? payload?.id ?? null;
  if (typeof raw !== "string") return null;
  return raw.replace(/\.(Item|ActiveEffect)\..*$/, "");
}

/**
 * A second document a request reads and writes besides its own (a trade: the shop is the request's key, the customer's purse and bag are the other).
 * The GM side waits for both, the request's own first, so two trades of one customer at two shops can't both spend the same money. Pure.
 */
const CUSTOMER = { shopBuy: "buyer", shopSell: "seller", shopRegrade: "owner", shopRepair: "owner", shopOrder: "buyer" };
export function relaySecondKey(action, payload) {
  const raw = payload?.[CUSTOMER[action]];
  return typeof raw === "string" && raw ? raw.replace(/\.(Item|ActiveEffect)\..*$/, "") : null;
}

/**
 * Run tasks one after another per key, different keys side by side. Two relayed requests for the same creature used to read its health (or RP, or an item's
 * wear) at the same moment and write back from the same stale number, so one of them was lost; queued, the second reads what the first wrote.
 * A task that fails never blocks the ones behind it. Returns `run(key, task) → Promise`.
 */
export function makeQueue() {
  const tails = new Map();
  return (key, task) => {
    if (key === null || key === undefined) return Promise.resolve().then(task);
    const run = (tails.get(key) ?? Promise.resolve()).then(task, task);
    const tail = run.then(() => {}, () => {});
    tails.set(key, tail);
    tail.then(() => { if (tails.get(key) === tail) tails.delete(key); });
    return run;
  };
}
