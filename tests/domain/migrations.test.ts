import { describe, expect, it } from "vitest";
import { migrateShip } from "../../src/domain/migrations";
import { legacyShip, populatedShip, shipV2 } from "./ship-fixture";

describe("migrateShip", () => {
  it("complète la version 0 sans muter la source", () => {
    const raw = { id: "legacy", name: "Ancien" };
    expect(migrateShip(raw)).toEqual({
      ok: true,
      from: 0,
      ship: {
        ...raw,
        schemaVersion: 3,
        revision: 0,
        description: "",
        visible: false,
        energy: { capacity: 0, locked: true },
        equipment: [],
        cargo: []
      }
    });
    expect(raw).toEqual({ id: "legacy", name: "Ancien" });
  });

  it("complète la capacité manquante d’une importation v0", () => {
    const raw = { ...legacyShip(), schemaVersion: 0, energy: {} };
    raw.equipment[0].allocatedEnergy = 0;
    expect(migrateShip(raw)).toMatchObject({
      ok: true,
      from: 0,
      ship: { revision: 12, schemaVersion: 3, energy: { capacity: 0, locked: true } }
    });
  });

  it("migre la v1 en conservant les données du vaisseau et les imports existants", () => {
    const raw = legacyShip();
    const before = structuredClone(raw);
    const expected = populatedShip();
    const { descriptionSnapshot, ...cargo } = expected.cargo[0];
    expect(descriptionSnapshot).toBeTruthy();
    expect(migrateShip(raw)).toEqual({
      ok: true,
      from: 1,
      ship: {
        ...expected,
        description: "",
        visible: false,
        energy: { capacity: 4, locked: true },
        cargo: [cargo]
      }
    });
    expect(raw).toEqual(before);
    expect(
      migrateShip({
        ...raw,
        importSource: "v1",
        resources: [{ ...raw.resources[0], importIndex: 0 }],
        equipment: [{ ...raw.equipment[0], unexpected: true }]
      })
    ).toEqual(migrateShip(raw));
  });

  it("préserve les champs utiles de la v2 et masque le vaisseau sans muter la source", () => {
    const raw = shipV2();
    const before = structuredClone(raw);
    expect(migrateShip(raw)).toEqual({
      ok: true,
      from: 2,
      ship: { ...populatedShip(), visible: false }
    });
    expect(raw).toEqual(before);
  });

  it("conserve l'identité et la visibilité d'un vaisseau à jour", () => {
    const ship = populatedShip();
    const result = migrateShip(ship);
    expect(result).toEqual({ ok: true, from: 3, ship });
    expect(result.ok && result.ship).toBe(ship);
  });

  it("refuse une version future", () => {
    expect(migrateShip({ ...populatedShip(), schemaVersion: 4 })).toEqual({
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
    { id: "x", name: "X", energy: null },
    { id: "x", name: "X", extra: true }
  ])("refuse la forme brute invalide %j", (raw) => {
    expect(migrateShip(raw)).toMatchObject({ ok: false, error: { code: "invalidShape" } });
  });

  it.each([
    { resources: [{}] },
    { equipment: [{ ...shipV2().equipment[0], extra: true }] },
    { cargo: [{ ...shipV2().cargo[0], extra: true }] },
    { energy: { capacity: 4, locked: true, extra: 1 } },
    { extra: true }
  ])("refuse les champs inconnus ou incomplets de la v2 %j", (patch) => {
    expect(migrateShip({ ...shipV2(), ...patch })).toMatchObject({
      ok: false,
      error: { code: "invalidShape" }
    });
  });

  it.each([
    { equipment: new Array(1) },
    { revision: NaN },
    { img: 3 },
    { visible: null },
    { description: null },
    { energy: { capacity: 4, locked: "true" } },
    { energy: { capacity: 4 } },
    { energy: { capacity: 4, locked: true, extra: 1 } },
    { equipment: [{ ...populatedShip().equipment[0], radius: 1 }] },
    { cargo: [{ ...populatedShip().cargo[0], descriptionSnapshot: 2 }] },
    { cargo: [{ ...populatedShip().cargo[0], itemData: [] }] },
    { cargo: [{ ...populatedShip().cargo[0], itemData: new Date(0) }] },
    { cargo: [{ ...populatedShip().cargo[0], extra: true }] },
    { extra: true }
  ])("valide les formes imbriquées de la v3 %j", (patch) => {
    expect(migrateShip({ ...populatedShip(), ...patch })).toMatchObject({
      ok: false,
      error: { code: "invalidShape" }
    });
  });

  it.each([
    { ...legacyShip(), energy: { capacity: 1 } },
    { ...shipV2(), energy: { capacity: 1, locked: false } },
    { ...populatedShip(), energy: { capacity: 1, locked: false } }
  ])("refuse une allocation trop élevée quelle que soit la version", (raw) => {
    expect(migrateShip(raw)).toMatchObject({
      ok: false,
      error: {
        code: "invalidShip",
        issues: [{ code: "energyInvalid", energyError: { code: "overCapacity" } }]
      }
    });
  });
});
