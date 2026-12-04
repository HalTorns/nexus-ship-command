import { describe, expect, it } from "vitest";
import {
  addResource,
  moveResource,
  removeResource,
  renameResource,
  RESOURCE_TEMPLATES,
  updateResource
} from "../../src/domain/resources";
import { createShip, type Resource } from "../../src/domain/ship";
import { populatedShip } from "./ship-fixture";

const temperature = (): Resource => ({
  id: "temperature",
  name: "Température",
  icon: "fa-temperature-half",
  value: -40,
  min: -100,
  precision: 1,
  unit: "°C",
  showInSummary: true
});

describe("resources", () => {
  it("AC02 accepte -40 sans maximum et refuse -101", () => {
    let sequence = 0;
    const ship = createShip("Test", () => `id-${++sequence}`);
    const result = addResource(ship, temperature());
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("Échec de création");
    expect(result.ship.resources[0].value).toBe(-40);
    expect(updateResource(result.ship, "temperature", { value: -101 })).toMatchObject({
      ok: false,
      error: { code: "resourceOutOfBounds" }
    });
    expect(ship.resources).toEqual([]);
  });
  it("arrondit à la précision demandée et permet de retirer une borne", () => {
    const ship = populatedShip();
    const result = updateResource(ship, "fuel", {
      value: 1.23456789,
      precision: 6,
      min: undefined,
      unit: "L",
      icon: "fa-solid fa-droplet",
      showInSummary: false
    });
    expect(result).toMatchObject({
      ok: true,
      ship: {
        resources: [
          {
            value: 1.234568,
            precision: 6,
            min: undefined,
            unit: "L",
            icon: "fa-solid fa-droplet",
            showInSummary: false
          }
        ]
      }
    });
    expect(ship.resources[0].value).toBe(10);
  });
  it.each([
    [{ precision: -1 }, "resourcePrecisionInvalid"],
    [{ precision: 7 }, "resourcePrecisionInvalid"],
    [{ precision: 1.5 }, "resourcePrecisionInvalid"],
    [{ precision: NaN }, "resourcePrecisionInvalid"],
    [{ min: 20, max: 10 }, "resourceBoundsInvalid"],
    [{ max: 9 }, "resourceOutOfBounds"],
    [{ value: Infinity }, "numberNotFinite"],
    [{ min: NaN }, "numberNotFinite"],
    [{ icon: "<script>" }, "resourceIconInvalid"],
    [{ icon: "fa-solid  fa-x" }, "resourceIconInvalid"],
    [{ value: -0.01 }, "resourceOutOfBounds"],
    [{ value: 0.99, precision: 0, max: 0.99 }, "resourceOutOfBounds"]
  ] as const)("refuse une mise à jour invalide %j", (update, code) => {
    expect(updateResource(populatedShip(), "fuel", update)).toMatchObject({
      ok: false,
      error: { code }
    });
  });
  it("renomme, réordonne et supprime sans modifier l'original", () => {
    const ship = populatedShip();
    ship.resources.push(temperature());
    const before = structuredClone(ship);
    expect(renameResource(ship, "fuel", "Réserve")).toMatchObject({
      ok: true,
      ship: { resources: [{ name: "Réserve" }, {}] }
    });
    const moved = moveResource(ship, "temperature", 0);
    expect(moved.ok && moved.ship.resources.map(({ id }) => id)).toEqual(["temperature", "fuel"]);
    const removed = removeResource(ship, "temperature");
    expect(removed.ok && removed.ship.resources.map(({ id }) => id)).toEqual(["fuel"]);
    expect(ship).toEqual(before);
  });
  it("refuse les identités inconnues, doublons et suppressions utilisées", () => {
    const ship = populatedShip();
    for (const result of [
      updateResource(ship, "unknown", {}),
      renameResource(ship, "unknown", "X"),
      moveResource(ship, "unknown", 0),
      removeResource(ship, "unknown")
    ]) {
      expect(result).toMatchObject({ ok: false, error: { code: "resourceNotFound" } });
    }
    expect(addResource(ship, ship.resources[0])).toMatchObject({
      ok: false,
      error: { code: "duplicateId" }
    });
    expect(removeResource(ship, "fuel")).toMatchObject({
      ok: false,
      error: { code: "resourceInUse" }
    });
    for (const index of [-1, 1, 0.5, NaN])
      expect(moveResource(ship, "fuel", index)).toMatchObject({
        ok: false,
        error: { code: "resourceIndexInvalid" }
      });
  });
  it("propose les six modèles localisables sans ressource énergie", () => {
    expect(RESOURCE_TEMPLATES.map(({ id }) => id)).toEqual([
      "hull",
      "fuel",
      "oxygen",
      "ammo",
      "temperature",
      "shields"
    ]);
    for (const template of RESOURCE_TEMPLATES)
      expect(template.labelKey).toBe(`NSC.ResourceTemplate.${template.id}`);
  });
});
