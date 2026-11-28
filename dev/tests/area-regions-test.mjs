// Areas as Regions (Foundry v14 merged Measured Templates into Regions): an area shape in feet goes to Region data in pixels and back unchanged.
import assert from "node:assert/strict";
const A = await import("../../module/areas.mjs");
const grid = { size: 100, distance: 5 };          // 20 px per foot
for (const shape of ["radius", "cone", "line"]) {
  for (const scale of [1, 2]) {
    const tpl = A.areaTemplate(shape, { x: 300, y: 400, direction: 45, scale });
    const data = A.areaRegionData(tpl, { grid, userId: "U1", flags: { areaOf: "Actor.a" } });
    assert.equal(data.shapes.length, 1);
    assert.equal(data.shapes[0].gridBased, false);
    assert.equal(data.ownership.U1, 3);
    assert.equal(data.flags.flowstate.areaOf, "Actor.a");
    const back = A.regionTpl(data, grid);
    for (const k of ["t", "x", "y", "distance"]) assert.equal(back[k], tpl[k], `${shape} ×${scale}: ${k}`);
    if (shape !== "radius") assert.equal(back.direction, 45);
    if (shape === "cone") assert.equal(back.angle, 90);
    if (shape === "line") assert.equal(back.width, 5 * scale, "a line's width comes back in feet (the old template path read it in pixels)");
  }
}
// Pixels: a 10 ft radius is 200 px; a 30 ft line is 600 px long and 100 px wide.
assert.equal(A.areaRegionData(A.areaTemplate("radius", {}), { grid }).shapes[0].radius, 200);
const line = A.areaRegionData(A.areaTemplate("line", {}), { grid }).shapes[0];
assert.deepEqual([line.type, line.length, line.width], ["line", 600, 100]);
// The same tokens are inside before and after the trip.
const toks = [{ x: 280, y: 380, width: 1, height: 1, id: "near" }, { x: 2000, y: 2000, width: 1, height: 1, id: "far" }];
const tpl = A.areaTemplate("radius", { x: 300, y: 400 });
assert.deepEqual(A.tokensInArea(A.regionTpl(A.areaRegionData(tpl, { grid }), grid), toks, grid).map(t => t.id), A.tokensInArea(tpl, toks, grid).map(t => t.id));
// Only the system's Regions count as areas (an ordinary terrain or GM Region doesn't).
const scene = { regions: [{ id: "a", flags: { flowstate: { areaOf: "x" } } }, { id: "b", flags: { flowstate: { terrain: 1 } } }, { id: "c", flags: {} }, { id: "d", flags: { flowstate: { spell: "emplace" } } }] };
assert.deepEqual(A.areaRegions(scene).map(r => r.id), ["a", "d"]);
assert.equal(A.areaRegion(scene, "d").id, "d");
console.log("area regions tests passed");
// Foundry v13 has no cone or line Region shapes: they are drawn as polygons, and the shape comes back from the flags and the points (even after a drag).
for (const shape of ["cone", "line"]) {
  const t13 = A.areaTemplate(shape, { x: 300, y: 400, direction: 30 });
  const d13 = A.areaRegionData(t13, { grid, polygons: true, flags: { areaOf: "Actor.a" } });
  assert.equal(d13.shapes[0].type, "polygon", `${shape}: a polygon on v13`);
  assert.equal(d13.flags.flowstate.areaOf, "Actor.a", "the area's own flags are kept beside the shape");
  const b13 = A.regionTpl(d13, grid);
  assert.equal(b13.t, t13.t);
  assert.ok(Math.abs(b13.x - 300) <= 1 && Math.abs(b13.y - 400) <= 1, `${shape}: its origin comes back from the points`);
  assert.equal(b13.direction, 30);
  assert.equal(b13.distance, t13.distance);
  // Every point of the outline lies inside (or on the edge of) the area it stands for.
  const pts = d13.shapes[0].points;
  const cx = pts.filter((v, i) => i % 2 === 0).reduce((a, b) => a + b, 0) / (pts.length / 2), cy = pts.filter((v, i) => i % 2).reduce((a, b) => a + b, 0) / (pts.length / 2);          // nudged toward the middle (rounding)
  for (let i = 0; i < pts.length; i += 2) assert.ok(A.pointInArea(t13, pts[i] + (cx - pts[i]) * 0.02, pts[i + 1] + (cy - pts[i + 1]) * 0.02, grid), `${shape}: outline point ${i / 2} is on the area`);
  // Dragged 100 px right: the area moved with it.
  const moved = { ...d13, shapes: [{ ...d13.shapes[0], points: pts.map((v, i) => (i % 2 ? v : v + 100)) }] };
  assert.ok(Math.abs(A.regionTpl(moved, grid).x - 400) <= 1, `${shape}: a dragged polygon moves the area`);
}
assert.equal(A.areaRegionData(A.areaTemplate("radius", {}), { grid, polygons: true }).shapes[0].type, "circle", "a circle is a circle on every version");
console.log("area regions: ok");
