import { describe, expect, it } from "vitest";
import { migrateShip } from "../../src/domain/migrations";
import { createShip } from "../../src/domain/ship";
import { populatedShip } from "./ship-fixture";

describe("migrateShip", () => {
  it("complète la version 0 sans muter la source", () => {
    const raw = { id: "legacy", name: "Ancien" };
    expect(migrateShip(raw)).toEqual({
      ok: true,
      from: 0,
      ship: createShip("Ancien", () => "legacy")
    });
    expect(raw).toEqual({ id: "legacy", name: "Ancien" });
  });
  it("préserve les champs existants et complète la capacité manquante", () => {
    const raw = { ...populatedShip(), schemaVersion: 0, energy: {} };
    raw.equipment[0].allocatedEnergy = 0;
    const before = structuredClone(raw);
    const result = migrateShip(raw);
    expect(result).toMatchObject({
      ok: true,
      from: 0,
      ship: { revision: 12, schemaVersion: 1, energy: { capacity: 0 }, resources: raw.resources }
    });
    expect(raw).toEqual(before);
  });
  it("est idempotente et conserve l'identité d'un vaisseau à jour", () => {
    const ship = populatedShip();
    const result = migrateShip(ship);
    expect(result).toEqual({ ok: true, from: 1, ship });
    if (!result.ok) throw new Error("Échec de migration");
    expect(result.ship).toBe(ship);
    expect(migrateShip(result.ship)).toEqual(result);
    const legacy = migrateShip({ id: "old", name: "Ancien" });
    if (!legacy.ok) throw new Error("Échec de migration");
    const again = migrateShip(legacy.ship);
    expect(again.ok && again.ship).toBe(legacy.ship);
  });
  it("refuse une version future", () => {
    expect(migrateShip({ ...populatedShip(), schemaVersion: 2 })).toEqual({
      ok: false,
      error: { code: "futureVersion" }
    });
  });
  it.each([
    null,
    [],
    "ship",
    {},
    { name: "Sans ID" },
    { id: "", name: "Vide" },
    { id: "x", name: 7 },
    { id: "x", name: "X", schemaVersion: -1 },
    { id: "x", name: "X", schemaVersion: 0.5 },
    { id: "x", name: "X", schemaVersion: "1" },
    { id: "x", name: "X", schemaVersion: Infinity },
    { id: "x", name: "X", schemaVersion: 1 },
    { id: "x", name: "X", resources: null },
    { id: "x", name: "X", energy: null }
  ])("refuse la forme brute invalide %j", (raw) => {
    expect(migrateShip(raw)).toMatchObject({ ok: false, error: { code: "invalidShape" } });
  });
  it.each([
    { resources: [{}] },
    { crew: [{ id: "crew", actorUuid: "Actor.x", kind: "intruder" }] },
    { equipment: [{ ...populatedShip().equipment[0], actions: [null] }] },
    { roomDefinitions: [{ ...populatedShip().roomDefinitions[0], equipmentIds: [3] }] },
    {
      representations: [
        { ...populatedShip().representations[0], roomPlacements: [{ roomId: "room" }] }
      ]
    },
    { cargo: [{ ...populatedShip().cargo[0], quantity: "2" }] },
    { incidents: [{ ...populatedShip().incidents[0], visibility: "everyone" }] },
    { disclosures: [{ ...populatedShip().disclosures[0], userIds: [null] }] },
    { resources: new Array(1) },
    { activeRepresentationId: 3 },
    { revision: NaN },
    { img: 3 }
  ])("valide les formes imbriquées %j", (patch) => {
    expect(migrateShip({ ...populatedShip(), ...patch })).toMatchObject({
      ok: false,
      error: { code: "invalidShape" }
    });
  });
  it("refuse les invariants invalides après migration", () => {
    const raw = { ...populatedShip(), schemaVersion: 0, activeRepresentationId: "missing" };
    expect(migrateShip(raw)).toMatchObject({
      ok: false,
      error: {
        code: "invalidShip",
        issues: [expect.objectContaining({ code: "activeRepresentationMissing" })]
      }
    });
  });
});
