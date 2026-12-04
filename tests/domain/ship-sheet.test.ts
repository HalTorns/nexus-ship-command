import { describe, expect, it } from "vitest";
import { applyCommand, parseCommand, type CommandAction } from "../../src/domain/commands";
import { validateShip } from "../../src/domain/invariants";
import type { CargoLine, Ship } from "../../src/domain/ship";
import { populatedShip } from "./ship-fixture";

const station = {
  id: "comms-1",
  typeId: "comms",
  name: "Communication",
  icon: "fa-solid fa-satellite-dish",
  maxEnergy: 2
};
const line = {
  id: "new-cargo",
  itemUuid: "Item.supplies",
  nameSnapshot: "Vivres",
  imgSnapshot: "vivres.webp",
  descriptionSnapshot: "Rations",
  quantity: 0
};
const base = { requestId: "r1", shipId: "ship", revision: 12 };
const transfer = {
  action: "transferItem",
  actorUuid: "Actor.crew",
  itemId: "item",
  quantity: 3
} as const;
const existingLine: CargoLine = {
  ...line,
  id: "cargo",
  quantity: 2,
  itemData: {
    _id: "original",
    name: "Vivres",
    type: "gear",
    system: { quantity: 2, tags: [{ name: "ration", quality: "fresh" }, "food"] }
  }
};
const incomingLine: CargoLine = {
  ...line,
  itemData: {
    type: "gear",
    _id: "incoming",
    name: "Vivres",
    system: { tags: [{ quality: "fresh", name: "ration" }, "food"], quantity: 9 }
  }
};

function run(ship: Ship, command: CommandAction): Ship {
  const parsed = parseCommand({ ...base, ...command });
  if (!parsed) throw new Error("Forme de commande invalide");
  expect(parsed).toEqual({ ...base, ...command });
  const result = applyCommand(ship, parsed);
  if (!result.ok) throw new Error(result.error.code);
  expect(result.ship.revision).toBe(ship.revision);
  expect(validateShip(result.ship)).toEqual([]);
  return result.ship;
}

describe("commandes de la fiche du vaisseau", () => {
  it("modifie la description et verrouille l'énergie sans changer la source", () => {
    const ship = populatedShip();
    const before = structuredClone(ship);
    const description = "é".repeat(20_000);
    const described = run(ship, { action: "setDescription", description });
    expect(described.description).toBe(description);
    const locked = run(described, { action: "setEnergyLocked", locked: true });
    expect(locked.energy).toEqual({ capacity: 4, locked: true });
    const expanded = run(locked, { action: "setEnergyCapacity", capacity: 6 });
    expect(expanded.energy).toEqual({ capacity: 6, locked: true });
    expect(run(expanded, { action: "setEnergyLocked", locked: false }).energy.locked).toBe(false);
    expect(run(described, { action: "setDescription", description: "" }).description).toBe("");
    expect(ship).toEqual(before);
  });

  it.each(["comms", "custom", "reactor"])("ajoute et modifie un poste de type %s", (typeId) => {
    const ship = populatedShip();
    const added = run(ship, { action: "addStation", station: { ...station, typeId } });
    const created = added.equipment[1];
    expect(created).toEqual({
      ...station,
      typeId,
      allocatedEnergy: 0
    });
    const update = { name: "Nouveau nom", icon: "fa-solid fa-star", maxEnergy: 3 };
    const updated = run(added, { action: "updateStation", equipmentId: created.id, update });
    expect(updated.equipment[1]).toEqual({ ...created, ...update });
    const partial = run(updated, {
      action: "updateStation",
      equipmentId: created.id,
      update: { name: "Radio" }
    });
    expect(partial.equipment[1]).toEqual({ ...updated.equipment[1], name: "Radio" });
    expect(added.equipment[1].name).toBe(station.name);
    expect(ship.equipment).toHaveLength(1);
  });

  it("supprime un poste et libère son énergie", () => {
    const ship = populatedShip();
    const removed = run(ship, { action: "removeStation", equipmentId: "engine" });
    expect(removed.equipment).toEqual([]);
    expect(ship.equipment[0].allocatedEnergy).toBe(2);
  });

  it("fixe une allocation absolue et peut la remettre à zéro", () => {
    const ship = populatedShip();
    const allocated = run(ship, { action: "allocateEnergy", equipmentId: "engine", amount: 4 });
    expect(allocated.equipment[0].allocatedEnergy).toBe(4);
    const released = run(allocated, { action: "allocateEnergy", equipmentId: "engine", amount: 0 });
    expect(released.equipment[0].allocatedEnergy).toBe(0);
    expect(ship.equipment[0].allocatedEnergy).toBe(2);
  });

  it("ajoute, réapprovisionne, vide et retire une ligne de cargaison", () => {
    const ship = populatedShip();
    const added = run(ship, { action: "addCargo", line });
    expect(added.cargo).toEqual([...ship.cargo, line]);
    const filled = run(added, { action: "setCargoQuantity", cargoId: line.id, quantity: 4 });
    expect(filled.cargo[1]).toEqual({ ...line, quantity: 4 });
    const emptied = run(filled, { action: "setCargoQuantity", cargoId: line.id, quantity: 0 });
    expect(emptied.cargo[1]).toEqual(line);
    const removed = run(emptied, { action: "removeCargo", cargoId: line.id });
    expect(removed.cargo).toEqual(ship.cargo);
    expect(ship.cargo).toHaveLength(1);
  });

  it("fusionne des données d'objet équivalentes malgré l'identifiant, la quantité et l'ordre des clés", () => {
    const ship = { ...populatedShip(), cargo: [existingLine] };
    const result = run(ship, { ...transfer, line: incomingLine });
    expect(result.cargo).toEqual([{ ...existingLine, quantity: 5 }]);
    expect(ship.cargo).toEqual([existingLine]);
  });

  it.each([
    undefined,
    { ...existingLine.itemData, type: "other" },
    { ...existingLine.itemData, system: { tags: [{ name: "ration", quality: "stale" }, "food"] } },
    { ...existingLine.itemData, system: { tags: ["food", { name: "ration", quality: "fresh" }] } }
  ])("crée une ligne distincte si les données d'objet diffèrent (%#)", (itemData) => {
    const existing = { ...existingLine, itemData };
    const ship = { ...populatedShip(), cargo: [existing] };
    const result = run(ship, { ...transfer, line: incomingLine });
    expect(result.cargo).toEqual([existing, { ...incomingLine, quantity: 3 }]);
  });

  const refusals: [CommandAction, string][] = [
    [{ action: "setDescription", description: "x".repeat(20_001) }, "descriptionInvalid"],
    [
      Object.assign({ action: "setDescription" as const, description: "" }, { description: 5 }),
      "descriptionInvalid"
    ],
    [{ action: "addStation", station: { ...station, id: "engine" } }, "duplicateId"],
    [{ action: "addStation", station: { ...station, typeId: "unknown" } }, "stationTypeInvalid"],
    [{ action: "addStation", station: { ...station, maxEnergy: -1 } }, "negative"],
    [{ action: "addStation", station: { ...station, maxEnergy: 1.5 } }, "notInteger"],
    [{ action: "updateStation", equipmentId: "absent", update: {} }, "equipmentNotFound"],
    [
      { action: "updateStation", equipmentId: "engine", update: { maxEnergy: 1, name: "Autre" } },
      "aboveMax"
    ],
    [{ action: "updateStation", equipmentId: "engine", update: { maxEnergy: -1 } }, "negative"],
    [{ action: "updateStation", equipmentId: "engine", update: { maxEnergy: 1.5 } }, "notInteger"],
    [{ action: "removeStation", equipmentId: "absent" }, "equipmentNotFound"],
    [{ action: "allocateEnergy", equipmentId: "absent", amount: 1 }, "unknownConsumer"],
    [{ action: "allocateEnergy", equipmentId: "engine", amount: 5 }, "aboveMax"],
    [{ action: "allocateEnergy", equipmentId: "engine", amount: 1.5 }, "notInteger"],
    [{ action: "allocateEnergy", equipmentId: "engine", amount: -1 }, "negative"],
    [
      Object.assign({ action: "setEnergyLocked" as const, locked: true }, { locked: "true" }),
      "energyLockInvalid"
    ],
    [{ action: "addCargo", line: { ...line, id: "cargo" } }, "duplicateId"],
    [{ action: "addCargo", line: { ...line, quantity: -1 } }, "cargoQuantityInvalid"],
    [{ action: "addCargo", line: { ...line, quantity: 0.5 } }, "cargoQuantityInvalid"],
    [
      { action: "addCargo", line: Object.assign({ ...line }, { descriptionSnapshot: 5 }) },
      "cargoDescriptionInvalid"
    ],
    [{ action: "setCargoQuantity", cargoId: "cargo", quantity: -1 }, "cargoQuantityInvalid"],
    [{ action: "setCargoQuantity", cargoId: "cargo", quantity: 0.5 }, "cargoQuantityInvalid"],
    [{ action: "setCargoQuantity", cargoId: "absent", quantity: 1 }, "cargoNotFound"],
    [{ action: "removeCargo", cargoId: "absent" }, "cargoNotFound"]
  ];
  it.each(refusals.map(([command, code]) => ({ command, code })))(
    "refuse $command.action avec $code sans modifier le vaisseau",
    ({ command, code }) => {
      const ship = populatedShip();
      const before = structuredClone(ship);
      expect(applyCommand(ship, command)).toMatchObject({ ok: false, error: { code } });
      expect(ship).toEqual(before);
    }
  );

  it("refuse une allocation quand le total dépasserait la capacité", () => {
    const ship = run(populatedShip(), {
      action: "addStation",
      station: { ...station, maxEnergy: 3 }
    });
    expect(
      applyCommand(ship, { action: "allocateEnergy", equipmentId: station.id, amount: 3 })
    ).toEqual({ ok: false, error: { code: "overCapacity", total: 5, capacity: 4 } });
  });

  it.each<CommandAction>([
    { action: "setEnergyCapacity", capacity: 2 ** 53 },
    { action: "addStation", station: { ...station, maxEnergy: 2 ** 53 } },
    { action: "updateStation", equipmentId: "engine", update: { maxEnergy: 2 ** 53 } },
    { action: "allocateEnergy", equipmentId: "engine", amount: 2 ** 53 },
    { action: "addCargo", line: { ...line, quantity: 2 ** 53 } },
    { action: "setCargoQuantity", cargoId: "cargo", quantity: 2 ** 53 }
  ])("rejette les entiers non sûrs pour %j au parseur et à l'application", (command) => {
    expect(parseCommand({ ...base, ...command })).toBeNull();
    expect(applyCommand(populatedShip(), command)).toMatchObject({ ok: false });
  });

  it("accepte la quantité maximale sûre à l'ajout et à la mise à jour", () => {
    const quantity = Number.MAX_SAFE_INTEGER;
    const ship = run(populatedShip(), { action: "addCargo", line: { ...line, quantity } });
    const updated = run(ship, { action: "setCargoQuantity", cargoId: "cargo", quantity });
    expect(updated.cargo.map((entry) => entry.quantity)).toEqual([quantity, quantity]);
  });
});

describe("forme des commandes de la fiche", () => {
  it.each([
    { action: "setDescription", description: 1 },
    { action: "addStation", station: { ...station, typeId: undefined } },
    { action: "addStation", station: { ...station, maxEnergy: "2" } },
    { action: "addStation", station: { ...station, canManageEnergy: true } },
    { action: "updateStation", equipmentId: "engine", update: { radius: null } },
    { action: "updateStation", equipmentId: "engine", update: { typeId: "custom" } },
    { action: "updateStation", equipmentId: "engine", update: { name: 7 } },
    { action: "removeStation", equipmentId: 7 },
    { action: "allocateEnergy", equipmentId: "engine", amount: NaN },
    { action: "setEnergyLocked", locked: "false" },
    { action: "addCargo", line: { ...line, descriptionSnapshot: 7 } },
    { action: "addCargo", line: { ...line, itemUuid: 7 } },
    { action: "addCargo", line: { ...line, imgSnapshot: null } },
    { action: "addCargo", line: { ...line, adapterData: {} } },
    { action: "setCargoQuantity", cargoId: "cargo", quantity: "1" },
    { action: "removeCargo", cargoId: null }
  ])("rejette la forme invalide %#", (command) => {
    expect(parseCommand({ ...base, ...command })).toBeNull();
  });

  it.each<CommandAction>([
    { action: "setDescription", description: "" },
    { action: "addStation", station },
    { action: "updateStation", equipmentId: "engine", update: { maxEnergy: 2 } },
    { action: "removeStation", equipmentId: "engine" },
    { action: "allocateEnergy", equipmentId: "engine", amount: 2 },
    { action: "setEnergyLocked", locked: false },
    { action: "addCargo", line: { id: line.id, nameSnapshot: line.nameSnapshot, quantity: 0 } },
    { action: "setCargoQuantity", cargoId: "cargo", quantity: 1 },
    { action: "removeCargo", cargoId: "cargo" }
  ])("reconstruit %j et refuse un champ supplémentaire", (command) => {
    const raw = { ...base, ...command };
    const parsed = parseCommand(raw);
    expect(parsed).toEqual(raw);
    expect(parsed).not.toBe(raw);
    expect(parseCommand({ ...raw, extra: true })).toBeNull();
  });
});

describe("createCargo", () => {
  const cargo = {
    id: "neuf",
    name: "  Médikit ",
    img: "medikit.webp",
    description: "Soins",
    quantity: 2
  };
  const create = (overrides: object = {}) =>
    applyCommand(populatedShip(), {
      action: "createCargo",
      cargo: { ...cargo, ...overrides }
    } as CommandAction);

  it("crée une ligne récupérable comme objet Nexus", () => {
    const result = create();
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const added = result.ship.cargo.find(({ id }) => id === "neuf");
    expect(added).toEqual({
      id: "neuf",
      nameSnapshot: "Médikit",
      imgSnapshot: "medikit.webp",
      descriptionSnapshot: "Soins",
      quantity: 2,
      itemData: {
        name: "Médikit",
        type: "object",
        img: "medikit.webp",
        system: { quantity: 2, description: "Soins" }
      }
    });
    expect(validateShip(result.ship)).toEqual([]);
  });

  it.each([
    [{ name: "   " }, "cargoNameInvalid"],
    [{ name: "x".repeat(201) }, "cargoNameInvalid"],
    [{ quantity: 0 }, "cargoQuantityInvalid"],
    [{ img: "https://exemple.test/pixel.png" }, "cargoImageInvalid"],
    [{ img: "//exemple.test/pixel.png" }, "cargoImageInvalid"],
    [{ img: "data:image/png;base64,AAAA" }, "cargoImageInvalid"],
    [{ quantity: 1.5 }, "cargoQuantityInvalid"],
    [{ description: "x".repeat(20_001) }, "cargoDescriptionInvalid"],
    [{ id: "cargo" }, "duplicateId"]
  ])("refuse %o", (overrides, code) => {
    const result = create(overrides);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe(code);
  });

  it("refuse les champs inattendus au parsing", () => {
    const raw = { ...base, action: "createCargo", cargo: { ...cargo } };
    expect(parseCommand(raw)).toMatchObject({ action: "createCargo" });
    expect(parseCommand({ ...raw, cargo: { ...cargo, itemData: {} } })).toBeNull();
    expect(parseCommand({ ...raw, cargo: { ...cargo, quantity: "2" } })).toBeNull();
  });
});
