import { describe, expect, it } from "vitest";
import {
  pointInPolygon,
  polygonInside,
  polygonsOverlap,
  regionPolygon,
  shapeToPolygon,
  validatePolygon,
  type Point
} from "../../src/domain/geometry";

const rect = (x: number, y: number, w: number, h: number): Point[] => [
  { x, y },
  { x: x + w, y },
  { x: x + w, y: y + h },
  { x, y: y + h }
];
const code = (points: Point[]) => {
  const result = validatePolygon(points);
  return result.ok ? "ok" : result.code;
};

describe("validatePolygon", () => {
  it("accepte un carré et normalise les doublons et la fermeture", () => {
    const result = validatePolygon([...rect(0, 0, 10, 10), { x: 0, y: 0 }]);
    expect(result).toEqual({ ok: true, polygon: rect(0, 0, 10, 10) });
  });
  it("refuse moins de trois sommets distincts", () =>
    expect(
      code([
        { x: 0, y: 0 },
        { x: 0, y: 0 },
        { x: 5, y: 5 }
      ])
    ).toBe("tooFewVertices"));
  it("refuse une aire nulle (points colinéaires)", () =>
    expect(
      code([
        { x: 0, y: 0 },
        { x: 5, y: 5 },
        { x: 10, y: 10 }
      ])
    ).toBe("zeroArea"));
  it("refuse le nœud papillon (AC03)", () =>
    expect(
      code([
        { x: 0, y: 0 },
        { x: 10, y: 10 },
        { x: 10, y: 0 },
        { x: 0, y: 10 }
      ])
    ).toBe("selfIntersecting"));
  it("refuse un sommet répété non consécutif", () =>
    expect(
      code([
        { x: 0, y: 0 },
        { x: 10, y: 0 },
        { x: 5, y: 5 },
        { x: 10, y: 10 },
        { x: 0, y: 10 },
        { x: 5, y: 5 }
      ])
    ).toBe("selfIntersecting"));
  it("refuse une pointe colinéaire (aller-retour)", () =>
    expect(
      code([
        { x: 0, y: 0 },
        { x: 10, y: 0 },
        { x: 20, y: 0 },
        { x: 15, y: 0 },
        { x: 10, y: 10 }
      ])
    ).toBe("selfIntersecting"));
  it("refuse les nombres non finis", () =>
    expect(
      code([
        { x: 0, y: 0 },
        { x: NaN, y: 0 },
        { x: 0, y: 1 }
      ])
    ).toBe("notFinite"));
  it("accepte un polygone concave", () =>
    expect(
      code([
        { x: 0, y: 0 },
        { x: 10, y: 0 },
        { x: 10, y: 10 },
        { x: 5, y: 3 },
        { x: 0, y: 10 }
      ])
    ).toBe("ok"));
});

describe("inclusion et chevauchement", () => {
  const hull = rect(0, 0, 1000, 600);
  it("point au bord = dedans", () => expect(pointInPolygon({ x: 0, y: 300 }, hull)).toBe(true));
  it("salle collée au bord intérieur acceptée, salle débordante refusée", () => {
    expect(polygonInside(rect(0, 0, 200, 200), hull)).toBe(true);
    expect(polygonInside(rect(900, 0, 200, 200), hull)).toBe(false);
  });
  it("refuse une salle dont une arête sort d'un rectangle concave", () => {
    const u = [
      { x: 0, y: 0 },
      { x: 30, y: 0 },
      { x: 30, y: 30 },
      { x: 20, y: 30 },
      { x: 20, y: 10 },
      { x: 10, y: 10 },
      { x: 10, y: 30 },
      { x: 0, y: 30 }
    ];
    expect(
      polygonInside(
        [
          { x: 5, y: 20 },
          { x: 25, y: 20 },
          { x: 25, y: 25 },
          { x: 5, y: 25 }
        ],
        u
      )
    ).toBe(false);
  });
  it("mur commun et coin commun ne chevauchent pas", () => {
    expect(polygonsOverlap(rect(0, 0, 10, 10), rect(10, 0, 10, 10))).toBe(false);
    expect(polygonsOverlap(rect(0, 0, 10, 10), rect(10, 2, 10, 5))).toBe(false);
    expect(polygonsOverlap(rect(0, 0, 10, 10), rect(10, 10, 10, 10))).toBe(false);
  });
  it("détecte le chevauchement de deux L concaves sur une aire de 2", () => {
    const a = [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 1, y: 10.5 },
      { x: 6, y: 10.5 },
      { x: 6, y: 11 },
      { x: 0, y: 11 },
      { x: 0, y: 9 }
    ];
    const b = a.map(({ x, y }) => ({ x: 1 - x, y: 20 - y }));
    expect(polygonsOverlap(a, b)).toBe(true);
  });
  it("refuse un carré dont le bord traverse l'ouverture d'une entaille", () => {
    const outer = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
      { x: 4, y: 10 },
      { x: 4, y: 2 },
      { x: 2, y: 2 },
      { x: 2, y: 10 },
      { x: 0, y: 10 }
    ];
    expect(polygonInside(rect(0, 0, 10, 10), outer)).toBe(false);
  });
  it("contact sur un segment à grandes coordonnées : pas de chevauchement (arrondis)", () =>
    expect(
      polygonsOverlap(
        [
          { x: 10, y: 10 },
          { x: 6775, y: 7523 },
          { x: 10, y: 7523 }
        ],
        [
          { x: 1240, y: 1376 },
          { x: 4315, y: 4791 },
          { x: 6775, y: 10 }
        ]
      )
    ).toBe(false));
  it("inclusion, croisement, identiques et recouvrement partiel chevauchent", () => {
    expect(polygonsOverlap(rect(0, 0, 10, 10), rect(2, 2, 3, 3))).toBe(true);
    expect(polygonsOverlap(rect(0, 0, 10, 10), rect(5, -5, 2, 20))).toBe(true);
    expect(polygonsOverlap(rect(0, 0, 10, 10), rect(0, 0, 10, 10))).toBe(true);
    expect(polygonsOverlap(rect(0, 0, 10, 10), rect(0, 0, 10, 5))).toBe(true);
    expect(polygonsOverlap(rect(0, 0, 10, 10), rect(5, 5, 10, 10))).toBe(true);
  });
});

describe("formes de Region", () => {
  it("rectangle tourné de 90° autour de l'origine", () => {
    const result = shapeToPolygon({
      type: "rectangle",
      x: 0,
      y: 0,
      width: 10,
      height: 5,
      rotation: 90
    });
    expect(result.ok && result.polygon.map((p) => [Math.round(p.x), Math.round(p.y)])).toEqual([
      [0, 0],
      [0, 10],
      [-5, 10],
      [-5, 0]
    ]);
  });
  it("polygone à plat", () =>
    expect(shapeToPolygon({ type: "polygon", points: [0, 0, 10, 0, 0, 10] }).ok).toBe(true));
  it("refuse ellipse, trou, plusieurs formes, rectangle en grille", () => {
    expect(regionPolygon([{ type: "ellipse", x: 0, y: 0 }])).toEqual({
      ok: false,
      code: "unsupportedShape"
    });
    expect(regionPolygon([{ type: "polygon", points: [0, 0, 1, 0, 0, 1], hole: true }]).ok).toBe(
      false
    );
    expect(
      regionPolygon([
        { type: "polygon", points: [0, 0, 1, 0, 0, 1] },
        { type: "polygon", points: [0, 0, 1, 0, 0, 1] }
      ]).ok
    ).toBe(false);
    expect(
      regionPolygon([{ type: "rectangle", x: 0, y: 0, width: 1, height: 1, gridBased: true }]).ok
    ).toBe(false);
  });
});
