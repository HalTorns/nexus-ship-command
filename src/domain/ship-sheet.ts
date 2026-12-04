import { isPlainObject } from "./invariants";
import { allocate, setMaxEnergy, shipEnergyState, type EnergyError } from "./energy";
import { createStation, type CargoLine, type Ship, type StationInput } from "./ship";
import { findStationTemplate } from "./stations";

/** Objet créé depuis la console (sans Item source). */
export interface NewCargo {
  id: string;
  name: string;
  img?: string;
  description: string;
  quantity: number;
}
/** Type d’Item recréé à la récupération : l’objet du système Nexus. */
export const CARGO_ITEM_TYPE = "object";
const CARGO_NAME_MAX = 200;
const CARGO_DESCRIPTION_MAX = 20_000;
/** Chemin d’asset Foundry relatif : pas d’URL externe imposée aux autres clients. */
const validCargoImage = (img: string): boolean =>
  img.length <= 1024 && !img.includes(":") && !img.startsWith("//") && !img.includes("\\");

type StationUpdate = Partial<Pick<StationInput, "name" | "icon" | "maxEnergy">>;

export type ShipSheetAction =
  | { action: "setDescription"; description: string }
  | { action: "addStation"; station: StationInput }
  | { action: "updateStation"; equipmentId: string; update: StationUpdate }
  | { action: "removeStation"; equipmentId: string }
  | { action: "allocateEnergy"; equipmentId: string; amount: number }
  | { action: "setEnergyLocked"; locked: boolean }
  | { action: "addCargo"; line: CargoLine }
  | { action: "setCargoQuantity"; cargoId: string; quantity: number }
  | { action: "removeCargo"; cargoId: string }
  | { action: "createCargo"; cargo: NewCargo }
  | { action: "transferItem"; actorUuid: string; itemId: string; quantity: number; line: CargoLine }
  | { action: "retrieveCargo"; cargoId: string; actorUuid: string; quantity: number };

export type ShipSheetError =
  | { code: "descriptionInvalid" | "energyLockInvalid" }
  | {
      code: "stationTypeInvalid" | "equipmentNotFound" | "duplicateId" | "cargoNotFound";
      id: string;
    }
  | {
      code:
        | "cargoQuantityInvalid"
        | "cargoNameInvalid"
        | "cargoImageInvalid"
        | "cargoDescriptionInvalid"
        | "cargoItemDataInvalid"
        | "cargoItemDataMissing"
        | "cargoStockInsufficient";
      id: string;
    };

type SheetResult = { ok: true; ship: Ship } | { ok: false; error: ShipSheetError | EnergyError };

const validQuantity = (quantity: number): boolean =>
  Number.isSafeInteger(quantity) && quantity >= 0;
const done = (ship: Ship): SheetResult => ({ ok: true, ship });

function addStation(ship: Ship, station: StationInput): SheetResult {
  const { id, typeId, maxEnergy } = station;
  const template = findStationTemplate(typeId);
  if (!template && typeId !== "custom")
    return { ok: false, error: { code: "stationTypeInvalid", id } };
  if (ship.equipment.some((entry) => entry.id === id))
    return { ok: false, error: { code: "duplicateId", id } };
  if (!Number.isSafeInteger(maxEnergy))
    return { ok: false, error: { code: "notInteger", field: `${id}.maxEnergy` } };
  if (maxEnergy < 0) return { ok: false, error: { code: "negative", field: `${id}.maxEnergy` } };
  const equipment = createStation(station);
  return done({ ...ship, equipment: [...ship.equipment, equipment] });
}

function updateStation(ship: Ship, id: string, update: StationUpdate): SheetResult {
  if (!ship.equipment.some((entry) => entry.id === id))
    return { ok: false, error: { code: "equipmentNotFound", id } };
  const { name, icon, maxEnergy } = update;
  if (maxEnergy !== undefined) {
    const result = setMaxEnergy(shipEnergyState(ship), id, maxEnergy);
    if (!result.ok) return result;
  }
  const equipment = ship.equipment.map((entry) =>
    entry.id === id
      ? {
          ...entry,
          name: name ?? entry.name,
          icon: icon ?? entry.icon,
          maxEnergy: maxEnergy ?? entry.maxEnergy
        }
      : entry
  );
  return done({ ...ship, equipment });
}

function allocateEnergy(ship: Ship, equipmentId: string, amount: number): SheetResult {
  const result = allocate(shipEnergyState(ship), equipmentId, amount);
  if (!result.ok) return result;
  return done({
    ...ship,
    equipment: ship.equipment.map((entry) =>
      entry.id === equipmentId ? { ...entry, allocatedEnergy: amount } : entry
    )
  });
}

function addCargo(ship: Ship, line: CargoLine): SheetResult {
  const { id, quantity, descriptionSnapshot } = line;
  if (ship.cargo.some((entry) => entry.id === id))
    return { ok: false, error: { code: "duplicateId", id } };
  if (!validQuantity(quantity)) return { ok: false, error: { code: "cargoQuantityInvalid", id } };
  if (descriptionSnapshot !== undefined && typeof descriptionSnapshot !== "string")
    return { ok: false, error: { code: "cargoDescriptionInvalid", id } };
  if (line.itemData !== undefined && !isPlainObject(line.itemData))
    return { ok: false, error: { code: "cargoItemDataInvalid", id } };
  return done({ ...ship, cargo: [...ship.cargo, { ...line }] });
}

function createCargo(ship: Ship, cargo: NewCargo): SheetResult {
  const { id, img, quantity } = cargo;
  const name = cargo.name.trim();
  const description = cargo.description.trim();
  if (!name || name.length > CARGO_NAME_MAX)
    return { ok: false, error: { code: "cargoNameInvalid", id } };
  if (img !== undefined && img !== "" && !validCargoImage(img))
    return { ok: false, error: { code: "cargoImageInvalid", id } };
  if (description.length > CARGO_DESCRIPTION_MAX)
    return { ok: false, error: { code: "cargoDescriptionInvalid", id } };
  if (!validQuantity(quantity) || quantity === 0)
    return { ok: false, error: { code: "cargoQuantityInvalid", id } };
  const line: CargoLine = {
    id,
    nameSnapshot: name,
    quantity,
    itemData: {
      name,
      type: CARGO_ITEM_TYPE,
      ...(img && { img }),
      system: { quantity, description }
    }
  };
  if (img) line.imgSnapshot = img;
  if (description) line.descriptionSnapshot = description;
  return addCargo(ship, line);
}

function itemDataForComparison(data: Record<string, unknown>): Record<string, unknown> {
  const copy = { ...data };
  delete copy._id;
  if (isPlainObject(copy.system)) {
    const system = { ...copy.system };
    delete system.quantity;
    copy.system = system;
  }
  return copy;
}

function equalItemValues(left: unknown, right: unknown): boolean {
  if (left === right) return true;
  if (Array.isArray(left) && Array.isArray(right))
    return (
      left.length === right.length && left.every((value, i) => equalItemValues(value, right[i]))
    );
  if (!isPlainObject(left) || !isPlainObject(right)) return false;
  const entries = Object.entries(left);
  return (
    entries.length === Object.keys(right).length &&
    entries.every(([key, value]) => Object.hasOwn(right, key) && equalItemValues(value, right[key]))
  );
}

function transferItem(ship: Ship, line: CargoLine, quantity: number): SheetResult {
  if (!validQuantity(quantity) || quantity === 0)
    return { ok: false, error: { code: "cargoQuantityInvalid", id: line.id } };
  if (!isPlainObject(line.itemData))
    return { ok: false, error: { code: "cargoItemDataInvalid", id: line.id } };
  const data = itemDataForComparison(line.itemData);
  const existing = ship.cargo.find(
    (entry) =>
      entry.nameSnapshot === line.nameSnapshot &&
      entry.imgSnapshot === line.imgSnapshot &&
      entry.itemData &&
      equalItemValues(itemDataForComparison(entry.itemData), data)
  );
  if (!existing) return addCargo(ship, { ...line, quantity });
  const total = existing.quantity + quantity;
  if (!validQuantity(total))
    return { ok: false, error: { code: "cargoQuantityInvalid", id: existing.id } };
  const cargo = ship.cargo.map((entry) =>
    entry === existing ? { ...entry, quantity: total } : entry
  );
  return done({ ...ship, cargo });
}

function retrieveCargo(ship: Ship, id: string, quantity: number): SheetResult {
  if (!validQuantity(quantity) || quantity === 0)
    return { ok: false, error: { code: "cargoQuantityInvalid", id } };
  const line = ship.cargo.find((entry) => entry.id === id);
  if (!line) return { ok: false, error: { code: "cargoNotFound", id } };
  if (!line.itemData) return { ok: false, error: { code: "cargoItemDataMissing", id } };
  if (quantity > line.quantity) return { ok: false, error: { code: "cargoStockInsufficient", id } };
  return applyShipSheetAction(
    ship,
    quantity === line.quantity
      ? { action: "removeCargo", cargoId: id }
      : { action: "setCargoQuantity", cargoId: id, quantity: line.quantity - quantity }
  );
}

export function applyShipSheetAction(ship: Ship, command: ShipSheetAction): SheetResult {
  switch (command.action) {
    case "setDescription":
      return typeof command.description === "string" && command.description.length <= 20_000
        ? done({ ...ship, description: command.description })
        : { ok: false, error: { code: "descriptionInvalid" } };
    case "addStation":
      return addStation(ship, command.station);
    case "updateStation":
      return updateStation(ship, command.equipmentId, command.update);
    case "removeStation":
      if (!ship.equipment.some(({ id }) => id === command.equipmentId))
        return { ok: false, error: { code: "equipmentNotFound", id: command.equipmentId } };
      return done({
        ...ship,
        equipment: ship.equipment.filter(({ id }) => id !== command.equipmentId)
      });
    case "allocateEnergy":
      return allocateEnergy(ship, command.equipmentId, command.amount);
    case "setEnergyLocked":
      return typeof command.locked === "boolean"
        ? done({ ...ship, energy: { ...ship.energy, locked: command.locked } })
        : { ok: false, error: { code: "energyLockInvalid" } };
    case "addCargo":
      return addCargo(ship, command.line);
    case "createCargo":
      return createCargo(ship, command.cargo);
    case "transferItem":
      return transferItem(ship, command.line, command.quantity);
    case "retrieveCargo":
      return retrieveCargo(ship, command.cargoId, command.quantity);
    case "setCargoQuantity":
    case "removeCargo": {
      const { cargoId: id } = command;
      if (!ship.cargo.some((entry) => entry.id === id))
        return { ok: false, error: { code: "cargoNotFound", id } };
      if (command.action === "removeCargo")
        return done({ ...ship, cargo: ship.cargo.filter((entry) => entry.id !== id) });
      if (!validQuantity(command.quantity))
        return { ok: false, error: { code: "cargoQuantityInvalid", id } };
      return done({
        ...ship,
        cargo: ship.cargo.map((entry) =>
          entry.id === id ? { ...entry, quantity: command.quantity } : entry
        )
      });
    }
  }
}
