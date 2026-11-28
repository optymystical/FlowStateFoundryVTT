/**
 * Movement cost in combat: moving a token on its creature's turn is charged to its AP by the rules in movement-rules.mjs.
 * The AP isn't paid when you move: a step stays pending, and is paid only if you move past it (or settled for free by AP spent on an action: strafing).
 *  - World setting "Movement cost": Enforce (default: a player's move is cut short where their AP runs out; the GM may overspend), Warn (always
 *    allowed, AP just goes to 0) or Off.
 *  - The distance is Foundry's own measure of the path the token takes (every waypoint, around walls), not a straight line.
 *  - Undoing a move (Ctrl+Z) on your turn gives back what it cost, as long as you haven't spent AP on anything since.
 *  - Free and forced moves aren't charged and don't touch the ledger (throws, knockback, Force, pulls, teleports, scripted moves...). A free move
 *    (Dip, Dash) is cut short at your speed.
 *    Terrain counts as it was where the move started.
 */
import { planMove, maxMove, cutPath, stepCostAlong } from "./movement-rules.mjs";
import { levelAt, ignoredTerrain } from "./terrain.mjs";
import { spiritOwner } from "./spirit.mjs";
import { movementMode, movementTracked, moveParams, moveLedger, turnKey, inActiveCombat } from "./actions.mjs";
import { notCreature } from "./kinds.mjs";
import { blockerOnPath, hostileDispositions } from "./passage.mjs";
import { tierOf } from "./skills.mjs";

/**
 * Moves planned on this client whose update hasn't landed yet (actor uuid → { key, ledger, owed, n, at, sure }), so a quick second move (the arrow
 * keys) starts from where the first one left the ledger and AP instead of the stale values. A move is `sure` once the other token checks let it
 * through (preUpdateToken); one they turned down is forgotten quickly.
 */
const inFlight = new Map();
const FLIGHT_MS = 5000, UNSURE_MS = 300;
function current(actor) {
  const f = inFlight.get(actor.uuid), age = f ? Date.now() - f.at : 0;
  if (f && f.key === turnKey() && age < (f.sure ? FLIGHT_MS : UNSURE_MS)) return { ledger: f.ledger, ap: Math.max(0, actor.system.ap.value - f.owed), f };
  if (f) inFlight.delete(actor.uuid);
  return { ledger: moveLedger(actor), ap: actor.system.ap.value, f: null };
}
/** Forget the moves on their way (tests). */
export const forgetMoves = () => inFlight.clear();

/**
 * Is this token update forced or free rather than the creature walking? Everything the system moves (throws, knockback, Force, pulls, Palisade, Redirect,
 * dragging a held creature) is marked; so is a teleport, and a move Foundry says came from a script or macro ("api"), the token's configuration, a paste
 * or an undo. Only a player dragging the token or using the keys is a creature moving.
 */
function isForcedMove(options, method) {
  if (options?.flowstateThrow || options?.flowstateDrag || options?.flowstateNoCost || options?.teleport) return true;
  return method !== undefined && method !== "dragging" && method !== "keyboard";
}

/** Keep only what a new move needs of Foundry's waypoints (the in-between grid spaces are filled in again). */
const cleanWaypoints = pts => pts.filter((w, i) => !w.intermediate || i === pts.length - 1)
  .map(({ x, y, elevation, action, snapped, explicit, checkpoint }) => ({ x, y, elevation, action, snapped, explicit, checkpoint }));

/**
 * The part of a move that fits in `maxFt`: the start of the path Foundry passed us, measured the way Foundry measures it. Gridless scenes can stop
 * part of the way between two waypoints.
 */
function cutMove(token, movement, maxFt) {
  // Foundry measures between the waypoints it is given: the first one is the start, so the move's origin goes in front (as core does with `passed`).
  const start = movement.origin ?? token._source ?? { x: token.x, y: token.y };
  const measure = pts => { try { return token.measureMovementPath([start, ...pts]).distance; } catch (err) { return Infinity; } };
  const gridless = !!token.parent?.grid?.isGridless;
  const between = gridless ? (a, b, t) => ({ ...b, x: Math.round(a.x + (b.x - a.x) * t), y: Math.round(a.y + (b.y - a.y) * t), intermediate: false }) : null;
  return cutPath(movement.passed?.waypoints ?? [], maxFt, measure, { between, origin: movement.origin });
}

/** Stop the move and make the part of it that fits instead (after Foundry has finished turning the first one down). */
function redoShorter(token, movement, cut) {
  const waypoints = cleanWaypoints(cut);
  setTimeout(() => token.move(waypoints, { method: movement.method, autoRotate: movement.autoRotate, showRuler: movement.showRuler,
    constrainOptions: movement.constrainOptions, flowstateCapped: true }).catch(err => console.error("flowstate | movement cost", err)), 0);
  return false;
}

/**
 * The cost of standing at each point of a move (by the terrain regions there), as [{ d, cost }] from the start: a step costs the worst terrain it
 * passes through (stepCostAlong). Null when nothing on the path is terrain (the plain cost then).
 */
function pathCosts(token, movement, actor) {
  const costAt = actor.system?.movement?.costAt;
  const scene = token.parent, size = scene?.grid?.size ?? 100;
  if (typeof costAt !== "function" || !scene?.regions?.some?.(r => r.flags?.flowstate?.terrain)) return null;
  const pts = movement.passed?.waypoints ?? [];
  const centre = p => ({ x: p.x + ((p.width ?? token.width ?? 1) * size) / 2, y: p.y + ((p.height ?? token.height ?? 1) * size) / 2 });
  const origin = movement.origin ?? token._source;
  const measure = k => { try { return token.measureMovementPath([origin, ...pts.slice(0, k)]).distance; } catch (err) { return NaN; } };          // from the move's start (see cutMove)
  const skip = ignoredTerrain(actor);                     // Overgrowth / Wild Heart (Orc)
  const out = [{ d: 0, cost: costAt(levelAt(scene, centre(origin), origin.elevation ?? token.elevation ?? 0, skip)) }];
  for (let k = 0; k < pts.length; k++) {
    const d = measure(k + 1);
    if (!Number.isFinite(d)) return null;
    out.push({ d, cost: costAt(levelAt(scene, centre(pts[k]), pts[k].elevation ?? token.elevation ?? 0, skip)) });
  }
  return out;
}

/** The hostile creature a walk would pass through, or null (the token's footprint along every waypoint; tokens it already overlaps don't count). */
function hostileInTheWay(token, movement, actor) {
  const scene = token.parent, size = scene?.grid?.size ?? 100;
  const slip = tierOf(actor.system?.trees, "ancestry-smallfolk") >= 1, mySize = actor.system?.size ?? 3;
  const others = (scene?.tokens?.contents ?? Array.from(scene?.tokens ?? [])).filter(t => t.id !== token.id && t.actor && !notCreature(t.actor) && !t.hidden
    && !t.actor.statuses?.has?.("dead") && hostileDispositions(token.disposition, t.disposition)
    && !(slip && (t.actor.system?.size ?? 3) >= mySize + 1))
    .map(t => ({ id: t.id, name: t.name, x: t.x, y: t.y, w: t.width, h: t.height }));
  if (!others.length) return null;
  const origin = movement.origin ?? token._source;
  const path = [{ x: origin.x, y: origin.y }, ...(movement.passed?.waypoints ?? []).map(p => ({ x: p.x, y: p.y }))];
  return blockerOnPath(path, { w: token.width, h: token.height, size, round: !!scene?.grid?.isHexagonal }, others);
}

/** preMoveToken: price the path the token is about to take, cut it short if the AP can't pay for all of it, and stash the plan for updateToken. */
function preMove(token, movement, options) {
  try {
    // A Shadow Spirit (Dusken Shadow T3) moves with its body's movement, within 30 ft of it (100 ft with Mastered Tether).
    const body = spiritOwner(token);
    if (body && !isForcedMove(options, movement.method)) {
      const me = body.getActiveTokens?.()[0], last = movement.passed?.waypoints?.at?.(-1) ?? movement.destination;
      const range = (Number(body.system?.trees?.["ancestry-dusken-shadow"]) || 0) >= 5 ? 100 : 30;
      const size = token.parent?.grid?.size ?? 100, ft = token.parent?.grid?.distance ?? 5;
      if (me && last && Math.hypot(last.x - me.document.x, last.y - me.document.y) / size * ft > range + 1) {
        ui.notifications.warn(`${token.name} can't go more than ${range} ft from ${body.name}.`);
        if (!game.user.isGM) return false;
      }
    }
    const actor = body ?? token.actor;
    if (!actor || notCreature(actor) || isForcedMove(options, movement.method)) return;
    const feet = Number(movement.passed?.distance) || 0;
    if (!(feet > 0)) return;
    // Carrying (Athletics Tier 0): with more Load than you can move with, you can't move (players are stopped; the GM is only warned).
    if (actor.system.load?.state === "immobile") {
      ui.notifications.warn(`${token.name} is carrying ${actor.system.load.value} Load (over ${actor.system.load.limit}) and can't move.`);
      if (!game.user.isGM) return false;
    }
    // You can't move through a hostile creature's space (Generic Groups, Movement); Slip Through (Smallfolk T1) passes creatures a Size or more larger.
    // Players are always stopped; the GM only in combat (setting up a scene stays free).
    const block = body ? null : hostileInTheWay(token, movement, actor);        // a spirit passes through
    if (block) {
      ui.notifications.warn(`${token.name} can't move through ${block.name}'s space.`);
      if (!game.user.isGM || inActiveCombat(actor)) return false;
    }
    const enforce = movementMode() === "enforce" && !game.user.isGM;
    // Dip and Dash: one free move of up to your speed, even off-turn (flowstate.mjs uses the flag up).
    if (actor.getFlag("flowstate", "freeMove")) {
      const speed = Number(actor.system.movement?.speed) || 0;
      if (!enforce || !(speed > 0) || feet <= speed + 1e-6) return;
      if (options.flowstateCapped) return false;
      const cut = cutMove(token, movement, speed);
      ui.notifications.warn(`${token.name}'s free move goes up to ${speed} ft, so it stops there.`);
      return cut.length ? redoShorter(token, movement, cut) : false;
    }
    if (movementMode() === "off" || !movementTracked(actor)) return;
    // Each step costs the worst terrain it passes through on this path (plus the extra AP of dragging someone, already in params.cost).
    const samples = pathCosts(token, movement, actor);
    const extra = params0 => params0.cost - (actor.system?.movement?.ap ?? params0.cost);          // dragging a grappled creature: +1 a step
    const p0 = moveParams(actor);
    const params = samples ? { ...p0, between: (a, b) => stepCostAlong(samples, a, b, p0.cost) + extra(p0) } : p0, now = current(actor);
    let plan = planMove(now.ledger, feet, { ...params, ap: now.ap });
    if (!plan.ok) {
      const max = maxMove(now.ledger, { ...params, ap: now.ap, limit: feet });
      if (enforce) {
        const cut = !options.flowstateCapped && max > 0 ? cutMove(token, movement, max) : [];
        if (!cut.length) {
          ui.notifications.warn(`${token.name} can't move any farther this turn (${now.ap} AP left${max > 0 ? `: only ${Math.floor(max)} ft more` : ""}).`);
          return false;
        }
        ui.notifications.warn(`${token.name} has the AP for only ${Math.floor(max)} of the ${Math.round(feet)} ft, so the move stops there.`);
        return redoShorter(token, movement, cut);
      }
      const full = planMove(now.ledger, feet, { ...params, ap: Infinity });            // what it would cost with all the AP it needs
      ui.notifications.warn(`${token.name} moves ${Math.round(feet)} ft without the AP for it: ${full.apCost} AP, only ${now.ap} left (it goes to 0).`);
      plan = full;
    }
    // Remember the move so Ctrl+Z can give it back.
    const before = { bank: now.ledger.bank, ft: now.ledger.ft, pending: now.ledger.pending, step: now.ledger.step ?? 0, due: now.ledger.due ?? 0 };
    const moves = [...(now.ledger.moves ?? []), { id: movement.id, before, ap: Math.min(plan.apCost, now.ap) }].slice(-30);
    const ledger = { bank: plan.ledger.bank, ft: plan.ledger.ft, pending: plan.ledger.pending, step: plan.ledger.step, due: plan.ledger.due, moves };
    options.flowstateMove = { ledger, apCost: plan.apCost, feet, key: turnKey() };
    const f = now.f ?? { owed: 0, n: 0 };
    inFlight.set(actor.uuid, { key: turnKey(), ledger, owed: f.owed + plan.apCost, n: f.n + 1, at: Date.now(), sure: false });
  } catch (err) { console.error("flowstate | movement cost", err); }
}

/**
 * preUpdateToken (after the other token checks): a planned move got through them. An undo (Ctrl+Z) on the creature's turn gives back the moves it
 * takes back, if nothing has been spent since (they are the last on the ledger).
 */
function preUpdate(token, changes, options) {
  try {
    const payer = spiritOwner(token) ?? token.actor;
    if (options?.flowstateMove && !options.flowstateMove.undo) { const f = payer && inFlight.get(payer.uuid); if (f) { f.sure = true; f.at = Date.now(); } }
    if (!options?.isUndo || !Array.isArray(changes._movementHistory)) return;
    const actor = spiritOwner(token) ?? token.actor;
    if (!actor || movementMode() === "off" || !movementTracked(actor)) return;
    const kept = new Set(changes._movementHistory.map(w => w.movementId));
    const undone = new Set((token._source?._movementHistory ?? []).map(w => w.movementId).filter(id => id && !kept.has(id)));
    const moves = moveLedger(actor).moves ?? [];
    let i = moves.length;
    while (i > 0 && undone.has(moves[i - 1].id)) i--;
    if (i === moves.length) return;
    const back = moves.slice(i), ap = back.reduce((n, m) => n + (m.ap || 0), 0);
    options.flowstateMove = { ledger: { ...back[0].before, moves: moves.slice(0, i) }, apCost: -ap, feet: 0, undo: true, key: turnKey() };
  } catch (err) { console.error("flowstate | movement cost", err); }
}

/** updateToken on the client that made the move: pay the AP and write the ledger in one update. */
async function afterMove(token, changes, options, userId) {
  const mv = options?.flowstateMove;
  const actor = spiritOwner(token) ?? token.actor;                                    // a Shadow Spirit's moves are paid by its body
  if (!mv || userId !== game.user.id || !actor) return;
  try {
    if (mv.key !== turnKey()) return;                                                  // the turn changed while the move was on its way
    const ap = actor.system.ap.value, max = actor.system.ap.max ?? ap;
    const value = mv.apCost >= 0 ? Math.max(0, ap - mv.apCost) : Math.min(max, ap - mv.apCost);
    const data = { "flags.flowstate.moveLedger": { ...mv.ledger, key: mv.key } };
    if (value !== ap) data["system.ap.value"] = value;
    await actor.update(data);
    if (mv.undo) { if (mv.apCost < 0) ui.notifications.info(`${token.name}'s move is undone: ${-mv.apCost} AP back.`); }
    else if (mv.apCost > 0) ui.notifications.info(`${token.name} moved ${Math.round(mv.feet)} ft: ${mv.apCost} AP.`);
  } catch (err) { console.error("flowstate | movement cost", err); }
  finally {
    const f = inFlight.get(actor.uuid);
    if (f && !mv.undo) { f.owed = Math.max(0, f.owed - Math.max(0, mv.apCost)); if (--f.n <= 0) inFlight.delete(actor.uuid); }
    else if (mv.undo) inFlight.delete(actor.uuid);
  }
}

export function register() {
  Hooks.on("preMoveToken", preMove);
  Hooks.on("preUpdateToken", preUpdate);
  Hooks.on("updateToken", afterMove);
}
