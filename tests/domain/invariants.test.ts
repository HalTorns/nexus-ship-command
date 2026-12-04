import { describe, expect, it } from "vitest";
import { validateShip } from "../../src/domain/invariants";
import { populatedShip } from "./ship-fixture";

describe("validateShip", () => {
  it("accepte un vaisseau valide", () => expect(validateShip(populatedShip())).toEqual([]));

  it.each([
    ["equipment", "equipment.1.id"],
    ["cargo", "cargo.1.id"]
  ] as const)("refuse les identifiants en double dans %s", (key, path) => {
    const ship = populatedShip();
    const copy = { ...ship, [key]: [...ship[key], ship[key][0]] };
    expect(validateShip(copy)).toContainEqual({ code: "duplicateId", path });
  });

  it.each([-1, 0.5, 2 ** 53])("refuse une révision invalide (%d)", (revision) => {
    expect(validateShip({ ...populatedShip(), revision })).toContainEqual({
      code: "revisionInvalid",
      path: "revision"
    });
  });

  it.each([-1, 0.5, 2 ** 53])("refuse une quantité invalide (%d)", (quantity) => {
    const ship = populatedShip();
    ship.cargo[0].quantity = quantity;
    expect(validateShip(ship)).toContainEqual({
      code: "cargoQuantityInvalid",
      path: "cargo.0.quantity"
    });
  });

  it("refuse les objets non simples et les nombres imbriqués non finis dans la source d’objet", () => {
    const ship = populatedShip();
    ship.cargo[0].itemData = Object.create({ custom: true }) as Record<string, unknown>;
    expect(validateShip(ship)).toContainEqual({
      code: "cargoItemDataInvalid",
      path: "cargo.0.itemData"
    });
    ship.cargo[0].itemData = { system: { quantity: Infinity } };
    expect(validateShip(ship)).toContainEqual({
      code: "numberNotFinite",
      path: "cargo.0.itemData.system.quantity"
    });
  });
});
