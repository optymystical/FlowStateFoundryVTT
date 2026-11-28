/**
 * Area spells (Magic Theory: Spell Attack Types): pick an Area shape, place it on the scene, and everything inside it is targeted
 *  (the caster only if they tick Include yourself).
 *  - 10 ft radius, 20 ft 90° cone, or 30 ft × 5 ft line. Snipe doubles the dimensions and Agate adds 50%.
 *  - The geometry is pure (unit-tested). Placement drops a Region on the scene (Foundry v14 merged Measured Templates into Regions) that the
 *    caster drags into position, then confirms; with no scene (or no canvas) the caller falls back to the current targets.
 *  - The math works on a template-like shape in feet (`tpl`: { t: circle|cone|ray, x, y, direction, distance, angle, width }); `areaRegionData`
 *    turns one into Region data and `regionTpl` reads it back. The system's Regions are the ones with `flags.flowstate` (areaOf / spell), which
 *    also covers templates placed before (v14 stored those as Regions with the same flags).
 */
import { notCreature } from "./kinds.mjs";
import { tokenPos, tokenCentre } from "./distance.mjs";
import { esc, DialogV2 } from "./html.mjs";

export const AREA_SHAPES = {
  radius: { label: "10 ft radius", t: "circle", distance: 10, angle: 360, width: 0 },
  cone: { label: "20 ft cone (90°)", t: "cone", distance: 20, angle: 90, width: 0 },
  line: { label: "30 ft line (5 ft wide)", t: "ray", distance: 30, angle: 0, width: 5 }
};

/** Template data for a shape at a point, scaled (Snipe ×2, Agate ×1.5). `direction` is degrees clockwise from east. */
export function areaTemplate(shape, { x = 0, y = 0, direction = 0, scale = 1 } = {}) {
  const s = AREA_SHAPES[shape] ?? AREA_SHAPES.radius;
  return { t: s.t, x, y, direction, distance: s.distance * scale, angle: s.angle, width: s.width * scale };
}

/* -------------------------------------------- */
/*  Areas as Regions                            */
/* -------------------------------------------- */

const REGION_SHAPE = { circle: "circle", cone: "cone", ray: "line" };
const TPL_SHAPE = { circle: "circle", cone: "cone", line: "ray" };

/**
 * Region data for an area shape (feet) on a grid: one circle, cone or line shape in pixels, not grid-based (a true circle, cone or line), plus the
 * Region's look and who owns it (`userId`, so a player can drag and delete their own). Pure.
 */
export function areaRegionData(tpl, { grid = { size: 100, distance: 5 }, name = "Area", color = "#a050ff", flags = {}, userId = null, visibility = 2, elevation = 0, polygons = false } = {}) {
  const ppf = grid.size / grid.distance;
  const x = Math.round(tpl.x || 0), y = Math.round(tpl.y || 0), rotation = ((Number(tpl.direction) || 0) % 360 + 360) % 360;
  const kind = REGION_SHAPE[tpl.t] ?? "circle";
  const ownership = { default: 0, ...(userId ? { [userId]: 3 } : {}) };
  const data = shape => ({ name, color, shapes: [shape], elevation: { bottom: elevation, top: null }, visibility, displayMeasurements: true, highlightMode: "coverage", ownership, flags: { flowstate: flags } });
  if (kind === "circle") return data({ type: "circle", x, y, radius: tpl.distance * ppf, gridBased: false });
  // Foundry v13 has no cone or line shapes: the same outline as a polygon, with the shape it stands for kept in the flags (`regionTpl` reads it back).
  if (polygons) return { ...data({ type: "polygon", points: outlinePoints(kind, { x, y, rotation, tpl, ppf }), hole: false }),
    flags: { flowstate: { ...flags, shape: { t: tpl.t, direction: rotation, distance: tpl.distance, angle: tpl.angle || 90, width: tpl.width || 5 } } } };
  return data(kind === "cone" ? { type: "cone", x, y, radius: tpl.distance * ppf, angle: tpl.angle || 90, rotation, curvature: "round", gridBased: false }
    : { type: "line", x, y, length: tpl.distance * ppf, width: (tpl.width || 5) * ppf, rotation, gridBased: false });
}
/**
 * The outline of a cone or a line as polygon points [x0, y0, x1, y1, ...] in pixels. A cone starts at its tip; a line's first two points are the corners
 * of the end it starts from (the origin lies midway between them).
 */
function outlinePoints(kind, { x, y, rotation, tpl, ppf }) {
  const rad = d => (d * Math.PI) / 180, pts = [];
  const put = (px, py) => pts.push(Math.round(px), Math.round(py));
  if (kind === "cone") {
    const r = tpl.distance * ppf, half = (tpl.angle || 90) / 2, steps = Math.max(2, Math.ceil((tpl.angle || 90) / 7.5));
    put(x, y);
    for (let i = 0; i <= steps; i++) { const a = rad(rotation - half + (i * 2 * half) / steps); put(x + r * Math.cos(a), y + r * Math.sin(a)); }
    return pts;
  }
  const len = tpl.distance * ppf, w = ((tpl.width || 5) * ppf) / 2, a = rad(rotation);
  const ux = Math.cos(a), uy = Math.sin(a), nx = -uy, ny = ux;
  put(x + nx * w, y + ny * w); put(x - nx * w, y - ny * w); put(x - nx * w + ux * len, y - ny * w + uy * len); put(x + nx * w + ux * len, y + ny * w + uy * len);
  return pts;
}
/** Does this Foundry lack cone and line Region shapes (v13: circles, rectangles, ellipses and polygons only)? */
export const needsPolygons = () => (Number(globalThis.game?.release?.generation) || 14) < 14;

/** The area shape (feet) of one of our Regions, from its first shape (pixels). Null if it has none we understand. Pure. */
export function regionTpl(region, grid = { size: 100, distance: 5 }) {
  const s = region?.shapes?.[0] ?? region?.shapes?.contents?.[0] ?? null;
  // A cone or a line drawn as a polygon (Foundry v13): what it stands for is in the flags; where it is now comes from its points (it may have been dragged).
  const kept = region?.flags?.flowstate?.shape;
  if (s?.type === "polygon" && kept && (s.points?.length ?? 0) >= 4) {
    const [x0, y0, x1, y1] = s.points;
    const at = kept.t === "cone" ? { x: x0, y: y0 } : { x: (x0 + x1) / 2, y: (y0 + y1) / 2 };
    return { t: kept.t, x: at.x, y: at.y, direction: kept.direction ?? 0, distance: kept.distance, angle: kept.t === "cone" ? kept.angle ?? 90 : 0, width: kept.t === "cone" ? 0 : kept.width ?? 5 };
  }
  const t = s && TPL_SHAPE[s.type];
  if (!t) return null;
  const ppf = grid.size / grid.distance;
  if (t === "circle") return { t, x: s.x, y: s.y, direction: 0, distance: s.radius / ppf, angle: 360, width: 0 };
  if (t === "cone") return { t, x: s.x, y: s.y, direction: s.rotation ?? 0, distance: s.radius / ppf, angle: s.angle ?? 90, width: 0 };
  return { t, x: s.x, y: s.y, direction: s.rotation ?? 0, distance: s.length / ppf, angle: 0, width: s.width / ppf };
}

/** The system's area Regions on a scene (Area spells and Manifests, Emplace barriers, anti-magic fields): the ones carrying `flags.flowstate`. */
export function areaRegions(scene) {
  const all = scene?.regions?.contents ?? Array.from(scene?.regions ?? []);
  return all.filter(r => { const f = r.flags?.flowstate; return !!f && !!(f.areaOf || f.spell); });
}
/** One of them by id. */
export const areaRegion = (scene, id) => (scene?.regions?.get?.(id) ?? areaRegions(scene).find(r => r.id === id) ?? null);
const gridOf = scene => { const g = scene?.grid ?? globalThis.canvas?.grid; return { size: g?.size ?? 100, distance: g?.distance ?? 5 }; };

/**
 * Is a point inside a template? Everything in pixels except `distance`/`width` (feet): `grid` = { size, distance } converts.
 */
export function pointInArea(tpl, px, py, grid = { size: 100, distance: 5 }) {
  const ft = grid.size / grid.distance;                       // pixels per foot
  const dx = px - tpl.x, dy = py - tpl.y;
  const dist = Math.hypot(dx, dy);
  const reach = tpl.distance * ft;
  if (tpl.t === "circle") return dist <= reach;
  const rad = (tpl.direction * Math.PI) / 180;
  if (tpl.t === "cone") {
    if (dist > reach) return false;
    if (dist === 0) return true;
    let diff = Math.abs(((Math.atan2(dy, dx) * 180) / Math.PI - tpl.direction + 540) % 360 - 180);
    return diff <= (tpl.angle || 90) / 2 + 1e-9;
  }
  // ray: a rectangle along the direction
  const along = dx * Math.cos(rad) + dy * Math.sin(rad);
  const across = Math.abs(-dx * Math.sin(rad) + dy * Math.cos(rad));
  return along >= -1e-6 && along <= reach + 1e-6 && across <= ((tpl.width || 5) * ft) / 2 + 1e-6;
}

/** Tokens (anything with document x/y/width/height, in grid squares) touched by the area: any corner, edge midpoint or the centre inside it. */
export function tokensInArea(tpl, tokens, grid = { size: 100, distance: 5 }) {
  return tokens.filter(t => {
    const d = t.document ?? t;
    const w = (d.width ?? 1) * grid.size, h = (d.height ?? 1) * grid.size;
    const { x, y } = tokenPos(t);
    const pts = [[0, 0], [w / 2, 0], [w, 0], [0, h / 2], [w / 2, h / 2], [w, h / 2], [0, h], [w / 2, h], [w, h]];
    return pts.some(([ox, oy]) => pointInArea(tpl, x + ox, y + oy, grid));
  });
}

/**
 * The creatures an area targets, from the tokens it touches (one entry per actor). The caster is left out unless they chose to be
 * included (the docs: "This Area can include yourself if desired"; the user's ruling: not by default). Pure.
 */
export function areaTargets(tokens, caster, { self = false } = {}) {
  const actors = [...new Map(tokens.filter(t => t.actor).map(t => [t.actor.uuid, t.actor])).values()];
  return self ? actors : actors.filter(a => a.uuid !== caster?.uuid);
}

/** How an area is put down: "interactive" (Foundry's Region placement at the mouse) or "drop" (on the caster, then a Confirm dialog; the sim). */
let placement = "interactive";
export const setAreaPlacement = mode => { placement = mode === "drop" ? "drop" : "interactive"; };

/**
 * Let the caster choose a shape (and whether they're in it), place the area (a Region), and confirm. Returns
 * { actors, shape, templateId } (the caster only if they ticked Include yourself), or null if cancelled, or undefined when there's no scene to place on.
 */
export async function placeArea(actor, { title = "Area", scale = 1, aim = null, flags = {}, facing = false, origin = null } = {}) {
  const scene = globalThis.canvas?.scene;
  const grid = globalThis.canvas?.grid;
  if (!scene || !grid) return undefined;
  const picked = await DialogV2().prompt({
    window: { title: `${title}: shape` },
    content: `<div class="fs-field"><label>Area</label><select name="shape">${Object.entries(AREA_SHAPES).map(([k, s]) =>
      `<option value="${k}">${esc(s.label)}${scale !== 1 ? ` (×${scale} → ${s.distance * scale} ft)` : ""}</option>`).join("")}</select></div>
      <div class="fs-field"><label>Include yourself</label><input type="checkbox" name="self"></div>`,
    ok: { label: "Place it", callback: (event, button) => ({ shape: button.form.elements.shape.value, self: !!button.form.elements.self?.checked }) }, rejectClose: false
  });
  if (!picked) return null;
  const { shape: pick, self } = picked;
  // Start on the caster, pointing at the first target if there is one.
  const src = globalThis.canvas.tokens?.controlled?.find(t => t.actor?.uuid === actor.uuid) ?? actor.getActiveTokens?.()[0];
  // Lob / Explode: the area starts where the ranged part lands (the `origin` token), not on the caster.
  const start = origin ?? src ? tokenCentre(origin ?? src) : { x: 0, y: 0 }, x = start.x, y = start.y;
  const aimC = aim ? tokenCentre(aim) : null, srcC = src ? tokenCentre(src) : null, originC = origin ? tokenCentre(origin) : null;
  const direction = aim && src && !origin ? (Math.atan2(aimC.y - y, aimC.x - x) * 180) / Math.PI : src && origin ? (Math.atan2(originC.y - srcC.y, originC.x - srcC.x) * 180) / Math.PI : 0;
  const g = { size: grid.size, distance: grid.distance };
  const data = areaRegionData(areaTemplate(pick, { x, y, direction, scale }), { grid: g, name: `${title} (${actor.name})`, color: game.user.color?.css ?? "#a050ff",
    userId: game.user.id, visibility: globalThis.CONST?.REGION_VISIBILITY?.ALWAYS ?? 2, flags: { areaOf: actor.uuid, casterX: x, casterY: y, ...flags }, polygons: needsPolygons() });
  let placed = null;
  if (placement === "interactive" && typeof globalThis.canvas.regions?.placeRegion === "function") {
    // Foundry v14's own Region placement: the area follows the mouse, the wheel turns it, a left click places it, Esc cancels.
    globalThis.ui?.notifications?.info?.(`${title}: move the area with the mouse (Ctrl or Shift + the mouse wheel turns it), left-click to place it, Esc to cancel. Everything it touches is targeted.`);
    try { placed = await globalThis.canvas.regions.placeRegion(data, { create: true }); } catch (err) { console.error("flowstate | area placement", err); placed = null; }
    if (!placed) return null;
  } else {
    // Drop and confirm (the combat sim, tests, or a Foundry without placeRegion): the area starts on the caster, aimed at the target.
    const [doc] = await scene.createEmbeddedDocuments("Region", [data]);
    try { globalThis.canvas.regions?.activate?.(); } catch (err) { /* layer switch is a convenience only */ }
    const ok = await DialogV2().confirm({
      window: { title: `${title}: place the area` },
      content: `<p>Drag the area into place on the Regions layer, then press <strong>Confirm</strong>. Everything it touches is targeted.</p>`,
      yes: { label: "Confirm" }, no: { label: "Cancel" }, rejectClose: false
    });
    placed = scene.regions?.get?.(doc?.id) ?? doc;
    if (!ok || !placed) { await placed?.delete?.(); return null; }
  }
  const tpl = regionTpl(placed, g) ?? areaTemplate(pick, { x, y, direction, scale });
  // A barrier line also needs a facing: which side attacks and movement are blocked from.
  let front = null;
  if (facing && tpl.t === "ray") {
    const pickFace = await DialogV2().prompt({
      window: { title: `${title}: facing` },
      content: `<p>Which side does it block things coming from?</p><div class="fs-field"><label>Faces</label><select name="face">${Object.entries(FACINGS).map(([k, f]) => `<option value="${k}">${f.label}</option>`).join("")}</select></div>`,
      ok: { label: "Set", callback: (event, button) => button.form.elements.face.value }, rejectClose: false
    });
    front = lineFront(tpl, FACINGS[pickFace ?? "away"], { x, y });
    await placed.update({ "flags.flowstate.frontX": front.x, "flags.flowstate.frontY": front.y });
  }
  const inside = tokensInArea(tpl, globalThis.canvas.tokens.placeables.filter(t => t.actor && !notCreature(t.actor)), { size: grid.size, distance: grid.distance });
  return { actors: areaTargets(inside, actor, { self }), shape: pick, templateId: placed.id, tpl, front, grid: { size: grid.size, distance: grid.distance }, sceneId: scene.id };
}

/** Drop the caster's spell templates (they last until the start of the caster's next turn). */
export async function clearAreas(caster, { all = false } = {}) {
  const scene = globalThis.canvas?.scene;
  if (!scene) return;
  const mine = areaRegions(scene).filter(t => t.flags?.flowstate?.areaOf === caster.uuid && (all || !t.flags.flowstate.ritualOf));
  for (const t of mine) {
    const walls = scene.walls?.filter(w => w.flags?.flowstate?.barrierOf === t.id).map(w => w.id) ?? [];
    if (walls.length) await scene.deleteEmbeddedDocuments("Wall", walls).catch(() => null);
    // Another turn start (or a broken barrier) may have removed it already: a double delete is harmless, not an error.
    if (!scene.regions?.has || scene.regions.has(t.id)) await t.delete().catch(() => null);
  }
}

/* -------------------------------------------- */
/*  Facing and walls (pure)                     */
/* -------------------------------------------- */

/** Compass facings for a line barrier: the direction attacks are blocked FROM (screen space: +y is down). */
export const FACINGS = {
  away: { label: "Away from me (blocks what comes from the far side)", x: 0, y: 0 },
  n: { label: "North", x: 0, y: -1 }, ne: { label: "North-east", x: 1, y: -1 }, e: { label: "East", x: 1, y: 0 }, se: { label: "South-east", x: 1, y: 1 },
  s: { label: "South", x: 0, y: 1 }, sw: { label: "South-west", x: -1, y: 1 }, w: { label: "West", x: -1, y: 0 }, nw: { label: "North-west", x: -1, y: -1 }
};

/** The unit normal of a ray template that points toward `face` (the side attacks come from). `face` = { x, y } (any length), or null for away from `caster`. */
export function lineFront(tpl, face, caster) {
  const rad = (tpl.direction * Math.PI) / 180;
  let n = { x: -Math.sin(rad), y: Math.cos(rad) };
  const toward = face && (face.x || face.y) ? face : { x: tpl.x - (caster?.x ?? tpl.x), y: tpl.y - (caster?.y ?? tpl.y) };
  if (n.x * toward.x + n.y * toward.y < 0) n = { x: -n.x, y: -n.y };
  return n;
}

/**
 * Wall segments for a barrier template, each with the outward ("front") normal that attacks and movement are blocked from.
 * Line: one segment facing `front`. Radius / cone: a polygon of segments facing outward (a dome).
 */
export function wallSegments(tpl, front = null, grid = { size: 100, distance: 5 }) {
  const ft = grid.size / grid.distance, reach = tpl.distance * ft;
  const rad = d => (d * Math.PI) / 180;
  if (tpl.t === "ray") {
    const e = { x: tpl.x + Math.cos(rad(tpl.direction)) * reach, y: tpl.y + Math.sin(rad(tpl.direction)) * reach };
    return [{ c: [tpl.x, tpl.y, e.x, e.y], front: front ?? lineFront(tpl, null, null) }];
  }
  const pts = [];
  const half = tpl.t === "cone" ? (tpl.angle || 90) / 2 : 180;
  const steps = tpl.t === "cone" ? 6 : 16;
  const start = tpl.t === "cone" ? tpl.direction - half : 0, span = tpl.t === "cone" ? half * 2 : 360;
  for (let i = 0; i <= steps; i++) pts.push({ x: tpl.x + Math.cos(rad(start + (span * i) / steps)) * reach, y: tpl.y + Math.sin(rad(start + (span * i) / steps)) * reach });
  const segs = [];
  for (let i = 0; i < steps; i++) {
    const a = pts[i], b = pts[i + 1], mx = (a.x + b.x) / 2 - tpl.x, my = (a.y + b.y) / 2 - tpl.y, len = Math.hypot(mx, my) || 1;
    segs.push({ c: [a.x, a.y, b.x, b.y], front: { x: mx / len, y: my / len } });
  }
  if (tpl.t === "cone") {                                      // the two straight edges close the wedge; their fronts point away from the wedge
    const a = pts[0], b = pts.at(-1), mid = rad(tpl.direction);
    const out = (p, q) => { const dx = q.x - p.x, dy = q.y - p.y, l = Math.hypot(dx, dy) || 1; let n = { x: -dy / l, y: dx / l }; if (n.x * Math.cos(mid) + n.y * Math.sin(mid) > 0) n = { x: -n.x, y: -n.y }; return n; };
    segs.push({ c: [tpl.x, tpl.y, a.x, a.y], front: out({ x: tpl.x, y: tpl.y }, a) }, { c: [b.x, b.y, tpl.x, tpl.y], front: out(b, { x: tpl.x, y: tpl.y }) });
  }
  return segs;
}

/**
 * Foundry's one-way `dir` for a wall segment so that it blocks from the `front` side. Foundry's convention (which of LEFT/RIGHT
 * means "blocks from the positive side") couldn't be checked here, so it's one constant: flip POSITIVE_SIDE_DIR if arrows come out reversed.
 */
const POSITIVE_SIDE_DIR = 2;     // CONST.WALL_DIRECTIONS.RIGHT
export function wallDir(c, front) {
  const [x1, y1, x2, y2] = c;
  const mx = (x1 + x2) / 2 + front.x * 10, my = (y1 + y2) / 2 + front.y * 10;
  const orient = (x2 - x1) * (my - y1) - (y2 - y1) * (mx - x1);
  return orient > 0 ? POSITIVE_SIDE_DIR : 3 - POSITIVE_SIDE_DIR;
}

/** Wall documents for a barrier: blocks movement only (not sight, light or sound), one-way toward each segment's front. */
export function wallData(tpl, front, grid, flags = {}) {
  return wallSegments(tpl, front, grid).map(seg => ({ c: seg.c.map(Math.round), move: 20, sense: 0, light: 0, sound: 0, dir: wallDir(seg.c, seg.front), flags: { flowstate: flags } }));
}

/* -------------------------------------------- */
/*  Emplace barriers                            */
/* -------------------------------------------- */

/** Samples along a segment (a quarter square apart): is any of it inside the area? */
function segmentTouchesArea(tpl, a, b, grid = { size: 100, distance: 5 }) {
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  const steps = Math.max(1, Math.ceil(len / (grid.size / 4)));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    if (pointInArea(tpl, a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, grid)) return true;
  }
  return false;
}

/** Which side of a barrier a point is on: a line has a left and a right; a radius or cone has an inside and an outside. */
function barrierSide(tpl, p, grid) {
  if (tpl.t === "ray") {
    const rad = (tpl.direction * Math.PI) / 180;
    return Math.sign(-(p.x - tpl.x) * Math.sin(rad) + (p.y - tpl.y) * Math.cos(rad)) || 1;
  }
  return pointInArea(tpl, p.x, p.y, grid) ? 1 : -1;
}

/**
 * Does an Emplace barrier stop an attack from `attacker` at `target`? It's one-way. A line blocks attacks that start on its
 * front side (`front` = the unit normal toward the side attacks come from); a radius or cone is a dome that blocks attacks from
 * outside at what's inside. `caster` is only used for a dome the caster stands outside of. Pure.
 */
export function barrierBlocks(tpl, caster, attacker, target, grid = { size: 100, distance: 5 }, front = null) {
  if (!segmentTouchesArea(tpl, attacker, target, grid)) return false;
  if (tpl.t === "ray" && front) return (attacker.x - tpl.x) * front.x + (attacker.y - tpl.y) * front.y > 0;
  const protectedSide = barrierSide(tpl, caster, grid);
  return barrierSide(tpl, attacker, grid) !== protectedSide;
}

/** Emplace barriers on the scene that stand between an attacker's and a target's tokens: [{ id, sceneId, hp }]. */
export function barriersBetween(attackerToken, targetToken) {
  const scene = globalThis.canvas?.scene, grid = globalThis.canvas?.grid;
  if (!scene || !grid || !attackerToken || !targetToken) return [];
  const g = { size: grid.size, distance: grid.distance };
  const a = tokenCentre(attackerToken), t = tokenCentre(targetToken);
  const out = [];
  for (const d of areaRegions(scene)) {
    const f = d.flags?.flowstate;
    const tpl = regionTpl(d, g);
    if (f?.spell !== "emplace" || !(f.health > 0) || !tpl) continue;
    if (barrierBlocks(tpl, { x: f.casterX ?? tpl.x, y: f.casterY ?? tpl.y }, a, t, g, f.frontX !== undefined ? { x: f.frontX, y: f.frontY } : null)) out.push({ id: d.id, sceneId: scene.id, hp: f.health, limit: f.limit ?? f.health, reactive: !!f.reactive, caster: f.casterUuid ?? null });
  }
  return out;
}

/** Set a barrier's remaining health (or remove it at 0). The scene's templates belong to whoever placed them, so the GM does this. */
export async function setBarrierHealth(sceneId, id, hp) {
  const d = areaRegion(globalThis.game?.scenes?.get?.(sceneId), id);
  if (!d) return;
  if (hp <= 0) {
    const scene = globalThis.game.scenes.get(sceneId);
    const walls = scene.walls.filter(w => w.flags?.flowstate?.barrierOf === id).map(w => w.id);
    if (walls.length) await scene.deleteEmbeddedDocuments("Wall", walls).catch(() => null);
    if (!scene.regions?.has || scene.regions.has(d.id)) await d.delete().catch(() => null);
  } else await d.update({ "flags.flowstate.health": hp });
}

/** (GM) Put the barrier's real Walls on the scene. */
export async function createBarrierWalls(sceneId, walls) {
  const scene = globalThis.game.scenes.get(sceneId);
  if (scene && walls?.length) await scene.createEmbeddedDocuments("Wall", walls);
}

/** (GM) Flip a barrier: which side it blocks from, for its Walls and for the damage check. */
export async function flipBarrier(sceneId, templateId) {
  const scene = globalThis.game.scenes.get(sceneId);
  const d = areaRegion(scene, templateId);
  if (!d) return;
  const f = d.flags?.flowstate ?? {};
  if (f.frontX !== undefined) await d.update({ "flags.flowstate.frontX": -f.frontX, "flags.flowstate.frontY": -f.frontY });
  const walls = scene.walls.filter(w => w.flags?.flowstate?.barrierOf === templateId);
  if (walls.length) await scene.updateEmbeddedDocuments("Wall", walls.map(w => ({ _id: w.id, dir: w.dir ? 3 - w.dir : w.dir })));
}

/* -------------------------------------------- */
/*  Thrown creatures and barriers (Force Damage) */
/* -------------------------------------------- */

/**
 * Plan a creature's flight (Force) along a unit direction through Emplace barriers and ordinary walls. Pure.
 * A creature that hits a barrier takes 3 × the untraveled feet as Force damage and the barrier takes the same; each side only takes
 * what the other has left to give. A barrier that survives stops it. One that breaks lets it carry on with the leftover distance
 * (the feet the broken barrier "used up" are its remaining health ÷ 3).
 * @param p.start,p.dir,p.feet   centre point (px), unit direction, distance (ft)
 * @param p.barriers  [{ id, tpl, caster, front, hp }]  (only ones that block this direction are hit)
 * @param p.wallAt    (a, b) => { x, y } | null   the first ordinary wall on the way (the Emplace walls are ignored by distance)
 * @param p.creatureHp  HP the creature can still lose
 * @returns { end, traveled, events: [{ kind: "barrier"|"wall", id?, untraveled, creature, barrier?, broke?, ft }] }
 */
export function planFlight({ start, dir, feet, barriers = [], wallAt = () => null, grid = { size: 100, distance: 5 }, creatureHp = Infinity }) {
  const ppf = grid.size / grid.distance;
  const events = [];
  const done = new Set();
  let pos = { ...start }, remaining = feet, traveled = 0, hp = creatureHp;
  const stopShort = (p, ftBack) => ({ x: p.x - dir.x * ftBack * ppf, y: p.y - dir.y * ftBack * ppf });
  for (let guard = 0; guard < 10 && remaining > 0; guard++) {
    const end = { x: pos.x + dir.x * remaining * ppf, y: pos.y + dir.y * remaining * ppf };
    // The nearest barrier on the path (sampled a quarter square at a time).
    let hit = null;
    for (const b of barriers) {
      if (done.has(b.id)) continue;
      if (!barrierBlocks(b.tpl, b.caster, pos, end, grid, b.front)) continue;
      const steps = Math.max(1, Math.ceil(remaining * ppf / (grid.size / 4)));
      for (let i = 0; i <= steps; i++) {
        const t = i / steps, q = { x: pos.x + (end.x - pos.x) * t, y: pos.y + (end.y - pos.y) * t };
        if (pointInArea(b.tpl, q.x, q.y, grid)) { const d = t * remaining; if (!hit || d < hit.d) hit = { b, d, q }; break; }
      }
    }
    const w = wallAt(pos, end);
    const wd = w ? Math.hypot(w.x - pos.x, w.y - pos.y) / ppf : null;
    if (!hit && wd === null) { pos = end; traveled += remaining; remaining = 0; break; }
    if (wd !== null && (!hit || wd < hit.d - 1.25)) {                      // an ordinary wall stops it first
      const untraveled = remaining - wd;
      events.push({ kind: "wall", untraveled, creature: Math.min(3 * Math.floor(Math.max(0, untraveled)), Math.max(0, hp)), ft: wd });
      pos = stopShort(w, grid.distance / 2); traveled += wd; remaining = 0; break;
    }
    const U = remaining - hit.d, D = 3 * Math.floor(Math.max(0, U));        // whole untraveled feet only: Force damage rounds down
    const creature = Math.min(D, hit.b.hp, Math.max(0, hp));                // it takes what the barrier can give, and no more than it has
    const barrier = Math.min(D, Math.max(0, hp));                            // the barrier takes what the creature can give
    const broke = barrier >= hit.b.hp;
    events.push({ kind: "barrier", id: hit.b.id, untraveled: U, creature, barrier: Math.min(barrier, hit.b.hp), broke, ft: hit.d, left: hit.b.hp - Math.min(barrier, hit.b.hp) });
    done.add(hit.b.id);
    hp -= creature;
    traveled += hit.d;
    if (!broke) { pos = stopShort(hit.q, grid.distance / 2); remaining = 0; break; }
    // Broke through: carry on with the distance the barrier didn't use up.
    remaining = Math.max(0, U - hit.b.hp / 3);
    pos = { x: hit.q.x + dir.x * (grid.size / 4), y: hit.q.y + dir.y * (grid.size / 4) };
  }
  if (remaining > 0 && !events.length) traveled += remaining;
  return { end: pos, traveled, events };
}

/** Every standing Emplace barrier on the scene, in the shape planFlight wants. */
export function emplaceBarriers() {
  const scene = globalThis.canvas?.scene;
  if (!scene) return [];
  const out = [], g = gridOf(scene);
  for (const d of areaRegions(scene)) {
    const f = d.flags?.flowstate, tpl = regionTpl(d, g);
    if (f?.spell !== "emplace" || !(f.health > 0) || !tpl) continue;
    out.push({ id: d.id, sceneId: scene.id, hp: f.health, caster: { x: f.casterX ?? tpl.x, y: f.casterY ?? tpl.y },
      front: f.frontX !== undefined ? { x: f.frontX, y: f.frontY } : null, tpl });
  }
  return out;
}
