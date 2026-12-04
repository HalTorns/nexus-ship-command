import { describe, expect, it } from "vitest";
import {
  applyCommand,
  authorizePlayerCommand,
  parseCommand,
  type CommandAction
} from "../../src/domain/commands";
import type { Ship } from "../../src/domain/ship";
import { populatedShip } from "./ship-fixture";

const base = { requestId: "r1", shipId: "ship", revision: 12 };
const actorUuid = "Actor.pilote";
const transfer = {
  action: "transferItem",
  actorUuid,
  itemId: "item",
  quantity: 3,
  line: { ...populatedShip().cargo[0], id: "nouveau", quantity: 9 }
} as const;
const retrieve = { action: "retrieveCargo", actorUuid, cargoId: "cargo", quantity: 1 } as const;

function run(ship: Ship, command: CommandAction): Ship {
  const result = applyCommand(ship, command);
  if (!result.ok) throw new Error(result.error.code);
  return result.ship;
}

describe("commandes du vaisseau", () => {
  it("renomme, change l’image et la visibilité sans muter la source", () => {
    const ship = populatedShip();
    const before = structuredClone(ship);
    const renamed = run(ship, { action: "rename", name: "Aube" });
    const illustrated = run(renamed, { action: "setImage", img: "aube.webp" });
    const hidden = run(illustrated, { action: "setVisible", visible: false });
    expect(hidden).toEqual({ ...before, name: "Aube", img: "aube.webp", visible: false });
    expect(ship).toEqual(before);
  });

  it("refuse une capacité négative ou insuffisante", () => {
    const ship = populatedShip();
    expect(applyCommand(ship, { action: "setEnergyCapacity", capacity: -1 })).toMatchObject({
      ok: false,
      error: { code: "negative" }
    });
    expect(applyCommand(ship, { action: "setEnergyCapacity", capacity: 1 })).toMatchObject({
      ok: false,
      error: { code: "overCapacity" }
    });
  });

  it("garde deux lignes si les instantanés diffèrent malgré des données d'objet équivalentes", () => {
    const ship = populatedShip();
    const before = structuredClone(ship);
    const merged = run(ship, transfer);
    expect(merged.cargo).toEqual([{ ...ship.cargo[0], quantity: 5 }]);
    const line = { ...transfer.line, imgSnapshot: "autre.webp" };
    const separate = run(ship, { ...transfer, line });
    expect(separate.cargo).toEqual([...ship.cargo, { ...line, quantity: transfer.quantity }]);
    expect(ship).toEqual(before);
  });

  it("limite la fusion à une quantité sûre", () => {
    const ship = populatedShip();
    ship.cargo[0].quantity = Number.MAX_SAFE_INTEGER;
    expect(applyCommand(ship, transfer)).toMatchObject({
      ok: false,
      error: { code: "cargoQuantityInvalid" }
    });
  });

  it("retire la ligne quand le dernier objet a été récupéré", () => {
    const ship = populatedShip();
    const partial = run(ship, retrieve);
    expect(partial.cargo).toEqual([{ ...ship.cargo[0], quantity: 1 }]);
    expect(run(partial, retrieve).cargo).toEqual([]);
    expect(run(ship, { ...retrieve, quantity: 2 }).cargo).toEqual([]);
    expect(ship.cargo[0].quantity).toBe(2);
  });

  it("refuse une récupération sans données, hors stock ou hors cargaison", () => {
    const ship = populatedShip();
    expect(applyCommand(ship, { ...retrieve, quantity: 3 })).toMatchObject({
      ok: false,
      error: { code: "cargoStockInsufficient" }
    });
    expect(applyCommand(ship, { ...retrieve, cargoId: "absent" })).toMatchObject({
      ok: false,
      error: { code: "cargoNotFound" }
    });
    delete ship.cargo[0].itemData;
    expect(applyCommand(ship, retrieve)).toMatchObject({
      ok: false,
      error: { code: "cargoItemDataMissing" }
    });
  });

  it.each([transfer, retrieve])("refuse une quantité nulle pour $action", (command) => {
    expect(applyCommand(populatedShip(), { ...command, quantity: 0 })).toMatchObject({
      ok: false,
      error: { code: "cargoQuantityInvalid" }
    });
  });
});

describe("parseCommand", () => {
  it.each([
    { ...base, action: "rename", name: "Aube", userId: "forgé" },
    { ...base, action: "setVisible", visible: "false" },
    { ...base, action: "drop" },
    { ...base, action: "rename" },
    { action: "rename", name: "x" },
    { ...base, ...retrieve, actorUuid: "" },
    { ...base, ...retrieve, quantity: 0 },
    { ...base, ...retrieve, quantity: 2 ** 53 },
    { ...base, ...transfer, quantity: -1 },
    { ...base, ...transfer, itemId: 7 },
    { ...base, ...transfer, line: { ...transfer.line, itemData: undefined } },
    { ...base, ...transfer, line: { ...transfer.line, itemData: [] } },
    { ...base, ...transfer, line: { ...transfer.line, extra: true } },
    { ...base, ...transfer, revision: 2 ** 53 }
  ])("refuse la charge utile invalide %#", (raw) => expect(parseCommand(raw)).toBeNull());

  const validCommands: CommandAction[] = [
    { action: "rename", name: "Aube" },
    { action: "setImage", img: "ship.webp" },
    { action: "setVisible", visible: false },
    { action: "setEnergyCapacity", capacity: Number.MAX_SAFE_INTEGER },
    { action: "addCargo", line: transfer.line },
    transfer,
    retrieve
  ];
  it.each(validCommands)("accepte $action et refuse les champs supplémentaires", (command) => {
    const raw = { ...base, ...command };
    expect(parseCommand(raw)).toEqual(raw);
    expect(parseCommand({ ...raw, extra: true })).toBeNull();
  });
});

describe("authorizePlayerCommand", () => {
  const allocate = { action: "allocateEnergy", equipmentId: "engine", amount: 1 } as const;
  const create = {
    action: "createCargo",
    cargo: { id: "neuf", name: "Médikit", description: "", quantity: 1 }
  } as const;
  it.each([allocate, transfer, retrieve, create])(
    "exige un vaisseau visible pour $action",
    (command) => {
      const ship = populatedShip();
      expect(authorizePlayerCommand(ship, command)).toBeNull();
      expect(authorizePlayerCommand({ ...ship, visible: false }, command)).toBe("Vaisseau masqué");
    }
  );

  it("réserve les réglages au MJ et bloque seulement l’allocation lorsque l’énergie est verrouillée", () => {
    const ship = populatedShip();
    ship.energy.locked = true;
    expect(authorizePlayerCommand(ship, allocate)).toBe("Répartition de l’énergie verrouillée");
    expect(authorizePlayerCommand(ship, transfer)).toBeNull();
    expect(authorizePlayerCommand(ship, retrieve)).toBeNull();
    expect(authorizePlayerCommand(ship, { action: "setVisible", visible: false })).toBe(
      "Commande réservée au MJ"
    );
  });
});
