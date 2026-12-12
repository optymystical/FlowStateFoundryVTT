/**
 * Consumables (pure, no Foundry globals): potions, the Festival Token, and the bonus Energy pool an Energy potion fills.
 *  - A **Health potion** restores its potency × the health an 8 hour rest restores (`restHeal`: the Con, Will and Build minimums), up to max HP.
 *  - An **Energy potion** puts its potency × max Energy into a separate bonus pool that can take you past your maximum. It lasts 1 minute (10 rounds)
 *    or until used, and is spent before your own Energy.
 *  - One potion per rest, Health and Energy alike (flag `potionUsed`, cleared by an 8 hour rest). Drinking one, or giving one to a creature within your
 *    reach, costs 1 AP in combat; the effect (and the one-per-rest use) is the drinker's.
 *  - A **Festival Token** has 3 uses and is of one kind (`TOKEN_KINDS`: each kind is an item of its own). A use gives Advantage on the holder's next
 *    roll of that kind; the Damage token a Strengthened stack on their next damage roll, the Protection token a Weakened stack on the next damage
 *    they take. At 0 uses it stays as a keepsake.
 */

/** The potions (the store's `potions` collection): kind, potency (× the rest heal or × max Energy), price in the world's first currency. */
export const POTIONS = {
  healthLesser: { label: "Lesser Health Potion", kind: "health", potency: 0.5, price: 200, rarity: "common", img: "icons/consumables/potions/potion-tube-corked-red.webp" },
  health: { label: "Health Potion", kind: "health", potency: 1, price: 500, rarity: "common", img: "icons/consumables/potions/bottle-round-corked-red.webp" },
  healthGreater: { label: "Greater Health Potion", kind: "health", potency: 2, price: 1200, rarity: "common", img: "icons/consumables/potions/potion-flask-corked-shiny-red.webp" },
  energyLesser: { label: "Lesser Energy Potion", kind: "energy", potency: 0.5, price: 200, rarity: "common", img: "icons/consumables/potions/potion-tube-corked-blue.webp" },
  energy: { label: "Energy Potion", kind: "energy", potency: 1, price: 500, rarity: "common", img: "icons/consumables/potions/bottle-round-corked-blue.webp" },
  energyGreater: { label: "Greater Energy Potion", kind: "energy", potency: 2, price: 1200, rarity: "common", img: "icons/consumables/potions/potion-flask-corked-blue.webp" }
};
export const POTION_AP = 1;

/** The Festival Token. */
export const TOKEN = { label: "Festival Token", uses: 3, img: "icons/commodities/currency/coin-engraved-sun-smile-copper.webp" };
/**
 * The kinds of Festival Token (an item's `checkType`). Each is an item of its own (catalog key `token.<kind>`): `name` goes in the item's name,
 * `roll` names what a use is for, `next` finishes "...your next ___". `effect`: "advantage" on that roll (the default), a "strengthened" stack on
 * the holder's next damage roll, or a "weakened" stack on the next damage they take.
 */
export const TOKEN_KINDS = {
  perception: { name: "Perception", roll: "Spot (Perception)", next: "Spot (Perception) check", img: "icons/commodities/currency/coin-inset-compass-silver.webp" },
  athletics: { name: "Athletics", roll: "Athletics", next: "Athletics check", img: "icons/commodities/currency/coin-embossed-gold-stag.webp" },
  deception: { name: "Deception", roll: "Deception", next: "Deception check", img: "icons/commodities/currency/coin-embossed-cobra-gold.webp" },
  persuasion: { name: "Persuasion", roll: "Persuasion", next: "Persuasion check", img: "icons/commodities/currency/coin-embossed-crown-gold.webp" },
  stealth: { name: "Stealth", roll: "Stealth", next: "Stealth check", img: "icons/commodities/currency/coin-engraved-moon-silver.webp" },
  initiative: { name: "Initiative", roll: "Initiative", next: "initiative roll", img: "icons/commodities/currency/coin-inset-lightning-silver.webp" },
  fear: { name: "Courage", roll: "Resisting Fear", next: "roll to resist Fear", img: "icons/commodities/currency/coin-embossed-skull-silver.webp" },
  con: { name: "Constitution", roll: "Constitution check", next: "Constitution check", img: "icons/commodities/currency/coin-embossed-ruby-gold.webp" },
  str: { name: "Strength", roll: "Strength check", next: "Strength check", img: "icons/commodities/currency/coin-engraved-oval-steel.webp" },
  attack: { name: "Attack", roll: "Attack roll", next: "attack roll", img: "icons/commodities/currency/coin-embossed-sword-copper.webp" },
  damage: { name: "Damage", roll: "Damage roll (Strengthened)", next: "damage roll", effect: "strengthened", img: "icons/commodities/currency/coin-inset-copper-axe.webp" },
  protection: { name: "Protection", roll: "Damage taken (Weakened)", next: "damage taken", effect: "weakened", img: "icons/commodities/currency/coins-shield-sword-stack-silver.webp" }
};
/** The kinds by what they're for (`checkType` → label), as modules and pickers read them. */
export const TOKEN_CHECKS = Object.fromEntries(Object.entries(TOKEN_KINDS).map(([k, t]) => [k, t.roll]));
/** What one use of a token of this kind does, as a phrase. `name`: whose it is ("Ana"), or nothing for "your". */
export function tokenLine(kind, name = null) {
  const t = TOKEN_KINDS[kind];
  if (!t) return "";
  const whose = name ? `${name}'s` : "your";
  if (t.effect === "strengthened") return `A Strengthened stack on ${whose} next damage roll`;
  if (t.effect === "weakened") return `A Weakened stack on the next damage ${name ? `${name} takes` : "you take"}`;
  return `Advantage on ${whose} next ${t.next}`;
}
/** What is armed for a creature's next roll (the `edge` flag's kinds), as a phrase: a token's kind, or anything else that arms Advantage (Lucky). */
export function armedLabel(kind) {
  const t = TOKEN_KINDS[kind];
  if (!t) return `Advantage on the next ${kind}`;
  return t.effect === "strengthened" ? "Strengthened on the next damage roll" : t.effect === "weakened" ? "Weakened on the next damage taken" : `Advantage on the next ${t.next}`;
}

/** The bonus pool lasts 1 minute: 10 rounds in combat. */
export const BONUS_SECONDS = 60;
export const BONUS_ROUNDS = 10;

/** What a potion gives: health (× the rest heal) or bonus Energy (× max Energy), rounded down. */
export function potionAmount(potion, { restHeal = 0, energyMax = 0 } = {}) {
  if (!potion) return 0;
  const base = potion.kind === "energy" ? energyMax : restHeal;
  return Math.max(0, Math.floor((Number(base) || 0) * (Number(potion.potency) || 0)));
}

/** All the Energy a creature can spend: its own and its bonus pool. */
export const energyHave = actor => (Number(actor?.system?.energy?.value) || 0) + (Number(actor?.system?.energy?.bonus) || 0);

/**
 * An update that lowers Energy from `from` to `to` spends the bonus pool first: what comes off the pool doesn't come off your own Energy.
 * Returns the stored { value, bonus }.
 */
export function spendBonusFirst(from, to, bonus) {
  const drop = Math.max(0, (Number(from) || 0) - (Number(to) || 0));
  const b = Math.max(0, Number(bonus) || 0);
  const fromPool = Math.min(b, drop);
  return { value: (Number(to) || 0) + fromPool, bonus: b - fromPool };
}

/**
 * Has a bonus pool run out? `state` = { time, combat, round } from when it was filled (`time` is the world time it ends at; `combat`/`round` the combat
 * and the round it ends in, at the drinker's turn). In that combat the rounds decide, anywhere else the world time.
 */
export function bonusExpired(state, { time = 0, combatId = null, round = 0 } = {}) {
  if (!state) return true;
  if (state.combat && combatId && state.combat === combatId) return round >= state.round;
  return time >= (Number(state.time) || 0);
}

/** A Festival Token's uses left (a new one is full). */
export const tokenUses = sys => (sys?.charges === null || sys?.charges === undefined ? TOKEN.uses : Math.max(0, Number(sys.charges) || 0));

/** The Lesser potions (the lowest potency of each kind, Health and Energy): what a new character can take for a starting item slot. */
export function lesserPotions() {
  const list = Object.entries(POTIONS).filter(([, p]) => !p.hidden);
  const low = {};
  for (const [, p] of list) low[p.kind] = Math.min(low[p.kind] ?? Infinity, Number(p.potency) || 0);
  return Object.fromEntries(list.filter(([, p]) => (Number(p.potency) || 0) === low[p.kind]).map(([k, p]) => [k, p.label]));
}

/** The catalog key of a potion, and back. */
export const potionKey = key => `potion.${key}`;
/** The unmarked Festival Token (its holder picks its kind on first use), and the token of each kind. */
export const TOKEN_KEY = "gear.festivalToken";
export const tokenKey = kind => `token.${kind}`;
export const tokenName = kind => `${TOKEN.label} (${TOKEN_KINDS[kind]?.name ?? kind})`;
/**
 * The entry a token of this kind should be linked to, when it isn't already: one made from the unmarked token with a kind set (a module's prize,
 * a kind picked on first use), or one whose kind was changed. Null when there's nothing to change (a named entry keeps its link).
 */
export function tokenBase(base, kind) {
  if (!TOKEN_KINDS[kind] || base === tokenKey(kind)) return null;
  return base === TOKEN_KEY || (typeof base === "string" && base.startsWith("token.")) ? tokenKey(kind) : null;
}
