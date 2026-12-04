import { describe, expect, it } from "vitest";
import { validateShip, type ShipIssueCode } from "../../src/domain/invariants";
import type { Ship } from "../../src/domain/ship";
import { populatedShip } from "./ship-fixture";

const invalidCases: Record<ShipIssueCode, (ship: Ship) => void> = {
  activeRepresentationMissing: (s) => {
    s.activeRepresentationId = "missing";
  },
  roomMissing: (s) => {
    s.representations[0].roomPlacements[0].roomId = "missing";
  },
  equipmentMissing: (s) => {
    s.roomDefinitions[0].equipmentIds = ["missing"];
  },
  markerEquipmentMismatch: (s) => {
    s.roomDefinitions[0].equipmentIds = [];
  },
  equipmentInMultipleRooms: (s) => {
    s.roomDefinitions.push({ ...s.roomDefinitions[0], id: "other" });
  },
  resourceMissing: (s) => {
    s.resources = [];
  },
  energyInvalid: (s) => {
    s.equipment[0].allocatedEnergy = 5;
  },
  resourcePrecisionInvalid: (s) => {
    s.resources[0].precision = 7;
  },
  resourceBoundsInvalid: (s) => {
    s.resources[0].min = 11;
    s.resources[0].max = 10;
  },
  resourceOutOfBounds: (s) => {
    s.resources[0].value = -1;
  },
  resourceValuePrecision: (s) => {
    s.resources[0].value = 0.1;
  },
  resourceIconInvalid: (s) => {
    s.resources[0].icon = "bad";
  },
  cargoQuantityInvalid: (s) => {
    s.cargo[0].quantity = 0.5;
  },
  cargoDescriptionInvalid: (s) => {
    Object.assign(s.cargo[0], { descriptionSnapshot: 42 });
  },
  stationRadiusInvalid: (s) => {
    s.equipment[0].radius = 0;
  },
  duplicateId: (s) => {
    s.resources.push({ ...s.resources[0] });
  },
  numberNotFinite: (s) => {
    s.representations[0].roomPlacements[0].markers[0].x = Infinity;
  },
  schemaVersionInvalid: (s) => {
    s.schemaVersion = 1;
  },
  revisionInvalid: (s) => {
    s.revision = -1;
  }
};

describe("validateShip", () => {
  it("accepte un vaisseau complet sans le modifier", () => {
    const ship = populatedShip();
    const before = structuredClone(ship);
    expect(validateShip(ship)).toEqual([]);
    expect(ship).toEqual(before);
  });
  it.each(Object.entries(invalidCases))("diagnostique %s", (code, invalidate) => {
    const ship = populatedShip();
    invalidate(ship);
    expect(validateShip(ship)).toContainEqual(expect.objectContaining({ code }));
  });
  it.each([-1, NaN, Infinity])("refuse le rayon %s", (radius) => {
    const ship = populatedShip();
    ship.equipment[0].radius = radius;
    expect(validateShip(ship)).toContainEqual({
      code: "stationRadiusInvalid",
      path: "equipment.0.radius"
    });
  });
  it.each([
    "resources",
    "crew",
    "equipment",
    "roomDefinitions",
    "cargo",
    "representations",
    "incidents",
    "disclosures"
  ] as const)("contrôle les ids de %s", (key) => {
    const ship = populatedShip();
    const entries: { id: string }[] = ship[key];
    entries.push(entries[0]);
    expect(validateShip(ship)).toContainEqual(expect.objectContaining({ code: "duplicateId" }));
  });
  it("contrôle les ids d'actions entre équipements et les incidents orphelins", () => {
    const ship = populatedShip();
    ship.equipment.push({ ...ship.equipment[0], id: "second" });
    ship.incidents[0].roomId = "deleted";
    expect(validateShip(ship)).toContainEqual(
      expect.objectContaining({ code: "duplicateId", path: "actions.1.id" })
    );
    expect(validateShip(ship)).toContainEqual(
      expect.objectContaining({ code: "roomMissing", path: "incidents.incident.roomId" })
    );
  });
  it.each([
    [
      "notInteger",
      (s: Ship) => {
        s.energy.capacity = 1.5;
      }
    ],
    [
      "negative",
      (s: Ship) => {
        s.equipment[0].maxEnergy = -1;
      }
    ],
    [
      "aboveMax",
      (s: Ship) => {
        s.equipment[0].allocatedEnergy = 5;
      }
    ],
    [
      "overCapacity",
      (s: Ship) => {
        s.energy.capacity = 1;
      }
    ]
  ] as const)("réutilise l'erreur énergétique %s", (code, invalidate) => {
    const ship = populatedShip();
    invalidate(ship);
    expect(validateShip(ship)).toContainEqual(
      expect.objectContaining({
        code: "energyInvalid",
        energyError: expect.objectContaining({ code })
      })
    );
  });
  it("détecte les nombres non finis dans les coûts et données adaptateur", () => {
    const ship = populatedShip();
    ship.equipment[0].actions[0].resourceCost!.amount = NaN;
    ship.cargo[0].adapterData = { nested: { amount: Infinity } };
    expect(validateShip(ship).filter(({ code }) => code === "numberNotFinite")).toHaveLength(2);
  });

  it("refuse les entiers non sûrs pour l'énergie et la cargaison", () => {
    const ship = populatedShip();
    ship.cargo[0].quantity = Number.MAX_SAFE_INTEGER;
    expect(validateShip(ship)).toEqual([]);
    ship.energy.capacity = 2 ** 53;
    ship.cargo[0].quantity = 2 ** 53;
    expect(validateShip(ship)).toEqual([
      {
        code: "energyInvalid",
        path: "energy",
        energyError: { code: "notInteger", field: "capacity" }
      },
      { code: "cargoQuantityInvalid", path: "cargo.0.quantity" }
    ]);
  });
});
