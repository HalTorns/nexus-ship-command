// Géométrie métier des plans de vaisseau (spec §7.2) : polygones simples, sans global Foundry.
export type Point = { x: number; y: number };
export type Polygon = Point[];
export type GeometryCode =
  "tooFewVertices" | "zeroArea" | "selfIntersecting" | "notFinite" | "unsupportedShape";
export type PolygonResult = { ok: true; polygon: Polygon } | { ok: false; code: GeometryCode };

const EPSILON = 1e-9;
const same = (a: Point, b: Point) => Math.abs(a.x - b.x) < EPSILON && Math.abs(a.y - b.y) < EPSILON;
const cross = (o: Point, a: Point, b: Point) =>
  (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
const sign = (v: number) => (Math.abs(v) < EPSILON ? 0 : Math.sign(v));
const edges = (poly: Polygon): [Point, Point][] =>
  poly.map((p, i) => [p, poly[(i + 1) % poly.length]!]);

// Distance à la droite (en pixels) plutôt que produit vectoriel brut : tolérance indépendante de l'échelle.
const DISTANCE_EPSILON = 1e-6;
const onSegment = (p: Point, a: Point, b: Point) =>
  Math.abs(cross(a, b, p)) <= DISTANCE_EPSILON * Math.max(Math.hypot(b.x - a.x, b.y - a.y), 1) &&
  p.x >= Math.min(a.x, b.x) - EPSILON &&
  p.x <= Math.max(a.x, b.x) + EPSILON &&
  p.y >= Math.min(a.y, b.y) - EPSILON &&
  p.y <= Math.max(a.y, b.y) + EPSILON;

/** Contact compris (extrémité ou recouvrement colinéaire). */
const segmentsTouch = (a: Point, b: Point, c: Point, d: Point) => {
  const d1 = sign(cross(c, d, a));
  const d2 = sign(cross(c, d, b));
  const d3 = sign(cross(a, b, c));
  const d4 = sign(cross(a, b, d));
  if (d1 * d2 < 0 && d3 * d4 < 0) return true;
  return onSegment(a, c, d) || onSegment(b, c, d) || onSegment(c, a, b) || onSegment(d, a, b);
};

/** Croisement strict : les intérieurs des deux segments se coupent en un point. */
const segmentsCross = (a: Point, b: Point, c: Point, d: Point) =>
  sign(cross(c, d, a)) * sign(cross(c, d, b)) < 0 &&
  sign(cross(a, b, c)) * sign(cross(a, b, d)) < 0;

export function normalizePolygon(points: readonly Point[]): Polygon {
  const result: Polygon = [];
  for (const p of points) if (!result.length || !same(result.at(-1)!, p)) result.push(p);
  while (result.length > 1 && same(result[0]!, result.at(-1)!)) result.pop();
  return result;
}

export const polygonArea = (poly: Polygon) =>
  Math.abs(edges(poly).reduce((sum, [a, b]) => sum + a.x * b.y - b.x * a.y, 0)) / 2;

export function validatePolygon(points: readonly Point[]): PolygonResult {
  if (!points.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y)))
    return { ok: false, code: "notFinite" };
  const polygon = normalizePolygon(points);
  if (polygon.length < 3) return { ok: false, code: "tooFewVertices" };
  if (polygon.every((p) => sign(cross(polygon[0]!, polygon[1]!, p)) === 0))
    return { ok: false, code: "zeroArea" };
  const list = edges(polygon);
  const n = list.length;
  for (let i = 0; i < n; i++) {
    const [a, b] = list[i]!;
    const [, c] = list[(i + 1) % n]!;
    // Arêtes adjacentes : seul un demi-tour colinéaire (pointe) les fait se recouvrir.
    if (sign(cross(a, b, c)) === 0 && (b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y) < 0)
      return { ok: false, code: "selfIntersecting" };
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      const [c1, d1] = list[j]!;
      if (segmentsTouch(a, b, c1, d1)) return { ok: false, code: "selfIntersecting" };
    }
  }
  // Après le test d'auto-intersection : un nœud papillon symétrique a une aire signée nulle.
  if (polygonArea(polygon) <= 1e-6) return { ok: false, code: "zeroArea" };
  return { ok: true, polygon };
}

const onBoundary = (p: Point, poly: Polygon) => edges(poly).some(([a, b]) => onSegment(p, a, b));

/** Le bord compte comme dedans. */
export function pointInPolygon(p: Point, poly: Polygon): boolean {
  if (onBoundary(p, poly)) return true;
  let inside = false;
  for (const [a, b] of edges(poly))
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x)
      inside = !inside;
  return inside;
}

const strictlyInside = (p: Point, poly: Polygon) => !onBoundary(p, poly) && pointInPolygon(p, poly);

function* pieceMidpoints(poly: Polygon, cutter: Polygon): Generator<Point> {
  const cutterEdges = edges(cutter);
  for (const [a, b] of edges(poly)) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const cuts = new Set([0, 1]);
    for (const [c, d] of cutterEdges) {
      if (onSegment(c, a, b)) {
        const t = Math.abs(dx) >= Math.abs(dy) ? (c.x - a.x) / dx : (c.y - a.y) / dy;
        if (t > 0 && t < 1) cuts.add(t);
      }
      if (segmentsCross(a, b, c, d)) {
        const start = cross(c, d, a);
        cuts.add(start / (start - cross(c, d, b)));
      }
    }
    const sorted = [...cuts].sort((x, y) => x - y);
    for (let i = 1; i < sorted.length; i++) {
      const t = (sorted[i - 1]! + sorted[i]!) / 2;
      yield { x: a.x + t * dx, y: a.y + t * dy };
    }
  }
}

/** Un point strictement intérieur (centroïde, sinon milieu d'une diagonale intérieure). */
function interiorPoint(poly: Polygon): Point | null {
  const area = edges(poly).reduce((sum, [a, b]) => sum + a.x * b.y - b.x * a.y, 0) / 2;
  if (Math.abs(area) > EPSILON) {
    const c = edges(poly).reduce(
      (acc, [a, b]) => {
        const f = a.x * b.y - b.x * a.y;
        return { x: acc.x + (a.x + b.x) * f, y: acc.y + (a.y + b.y) * f };
      },
      { x: 0, y: 0 }
    );
    const centroid = { x: c.x / (6 * area), y: c.y / (6 * area) };
    if (strictlyInside(centroid, poly)) return centroid;
  }
  for (let i = 0; i < poly.length; i++)
    for (let j = i + 2; j < poly.length; j++) {
      const m = { x: (poly[i]!.x + poly[j]!.x) / 2, y: (poly[i]!.y + poly[j]!.y) / 2 };
      if (strictlyInside(m, poly)) return m;
    }
  return null;
}

/** `inner` entièrement dans `outer` (contact avec le bord permis). */
export const polygonInside = (inner: Polygon, outer: Polygon) =>
  inner.every((p) => pointInPolygon(p, outer)) &&
  [...pieceMidpoints(inner, outer)].every((p) => pointInPolygon(p, outer));

/** Recouvrement des intérieurs ; un mur ou un coin commun n'en est pas un. */
export function polygonsOverlap(a: Polygon, b: Polygon): boolean {
  for (const [x, y] of [
    [a, b],
    [b, a]
  ] as const) {
    for (const midpoint of pieceMidpoints(x, y)) if (strictlyInside(midpoint, y)) return true;
    const inner = interiorPoint(x);
    if (inner && strictlyInside(inner, y)) return true;
  }
  return false;
}

export interface ShapeSource {
  type: string;
  hole?: boolean;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  anchorX?: number;
  anchorY?: number;
  rotation?: number;
  gridBased?: boolean;
  points?: number[];
}

/** Forme d'une Region V14 → polygone (rectangle et polygone seulement). */
export function shapeToPolygon(shape: ShapeSource): PolygonResult {
  if (shape.type === "polygon" && Array.isArray(shape.points) && shape.points.length % 2 === 0) {
    const pts = shape.points;
    return validatePolygon(
      Array.from({ length: pts.length / 2 }, (_, i) => ({ x: pts[2 * i]!, y: pts[2 * i + 1]! }))
    );
  }
  if (shape.type === "rectangle" && !shape.gridBased) {
    const { x = NaN, y = NaN, width = NaN, height = NaN, anchorX = 0, anchorY = 0 } = shape;
    // Comme RectangleShapeData : rotation autour de l'origine, ancres en fraction des côtés.
    const r = ((shape.rotation ?? 0) * Math.PI) / 180;
    const ex = { x: Math.cos(r), y: Math.sin(r) };
    const ey = { x: -Math.sin(r), y: Math.cos(r) };
    const corner = (u: number, v: number) => ({
      x: x + ex.x * (u - anchorX) * width + ey.x * (v - anchorY) * height,
      y: y + ex.y * (u - anchorX) * width + ey.y * (v - anchorY) * height
    });
    return validatePolygon([corner(0, 0), corner(1, 0), corner(1, 1), corner(0, 1)]);
  }
  return { ok: false, code: "unsupportedShape" };
}

/** Une Region du vaisseau = exactement une forme pleine, rectangle ou polygone. */
export const regionPolygon = (shapes: readonly ShapeSource[]): PolygonResult =>
  shapes.length === 1 && !shapes[0]!.hole
    ? shapeToPolygon(shapes[0]!)
    : { ok: false, code: "unsupportedShape" };
