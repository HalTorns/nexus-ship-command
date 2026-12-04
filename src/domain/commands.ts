import { setCapacity, shipEnergyState, type EnergyError } from "./energy";
import { isPlainObject } from "./invariants";
import type { CargoLine, Ship } from "./ship";
import {
  applyShipSheetAction,
  type NewCargo,
  type ShipSheetAction,
  type ShipSheetError
} from "./ship-sheet";

export type CommandAction =
  | { action: "rename"; name: string }
  | { action: "setImage"; img: string }
  | { action: "setVisible"; visible: boolean }
  | { action: "setEnergyCapacity"; capacity: number }
  | ShipSheetAction;

export type Command = CommandAction & { requestId: string; shipId: string; revision: number };
export type CommandResult =
  { ok: true; ship: Ship } | { ok: false; error: EnergyError | ShipSheetError };

export function authorizePlayerCommand(ship: Ship, command: CommandAction): string | null {
  if (
    command.action !== "allocateEnergy" &&
    command.action !== "createCargo" &&
    command.action !== "transferItem" &&
    command.action !== "retrieveCargo"
  )
    return "Commande réservée au MJ";
  if (!ship.visible) return "Vaisseau masqué";
  if (command.action === "allocateEnergy" && ship.energy.locked)
    return "Répartition de l’énergie verrouillée";
  return null;
}

/** Le repository incrémente la révision lors de l’écriture. */
export function applyCommand(ship: Ship, command: CommandAction): CommandResult {
  switch (command.action) {
    case "rename":
      return { ok: true, ship: { ...ship, name: command.name } };
    case "setImage":
      return { ok: true, ship: { ...ship, img: command.img } };
    case "setVisible":
      return { ok: true, ship: { ...ship, visible: command.visible } };
    case "setEnergyCapacity": {
      const result = setCapacity(shipEnergyState(ship), command.capacity);
      return result.ok
        ? {
            ok: true,
            ship: { ...ship, energy: { ...ship.energy, capacity: result.state.capacity } }
          }
        : result;
    }
    default:
      return applyShipSheetAction(ship, command);
  }
}
const id = (value: unknown): value is string =>
  typeof value === "string" && /^[\w.-]{1,64}$/.test(value);
const uuid = (value: unknown): value is string =>
  typeof value === "string" && value.trim().length > 0;
const safeInteger = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value);
const exact = (raw: Record<string, unknown>, keys: string[]) =>
  Object.keys(raw).every((key) => keys.includes(key));
const commandFields = (raw: Record<string, unknown>, ...keys: string[]) =>
  exact(raw, ["action", "requestId", "shipId", "revision", ...keys]);
function parseStation(raw: unknown): Extract<ShipSheetAction, { action: "addStation" }> | null {
  if (!isPlainObject(raw) || !exact(raw, ["id", "typeId", "name", "icon", "maxEnergy"]))
    return null;
  const { id: stationId, typeId, name, icon, maxEnergy } = raw;
  if (
    !id(stationId) ||
    !id(typeId) ||
    typeof name !== "string" ||
    typeof icon !== "string" ||
    !safeInteger(maxEnergy)
  )
    return null;
  return {
    action: "addStation",
    station: { id: stationId, typeId, name, icon, maxEnergy }
  };
}

function parseStationUpdate(
  equipmentId: unknown,
  raw: unknown
): Extract<ShipSheetAction, { action: "updateStation" }> | null {
  if (!id(equipmentId) || !isPlainObject(raw) || !exact(raw, ["name", "icon", "maxEnergy"]))
    return null;
  const { name, icon, maxEnergy } = raw;
  if (
    (name !== undefined && typeof name !== "string") ||
    (icon !== undefined && typeof icon !== "string") ||
    (maxEnergy !== undefined && !safeInteger(maxEnergy))
  )
    return null;
  const update: Extract<ShipSheetAction, { action: "updateStation" }>["update"] = {};
  if (name !== undefined) update.name = name;
  if (icon !== undefined) update.icon = icon;
  if (maxEnergy !== undefined) update.maxEnergy = maxEnergy;
  return { action: "updateStation", equipmentId, update };
}

function parseCargo(raw: unknown): CargoLine | null {
  if (
    !isPlainObject(raw) ||
    !exact(raw, [
      "id",
      "itemUuid",
      "nameSnapshot",
      "imgSnapshot",
      "descriptionSnapshot",
      "quantity",
      "itemData"
    ])
  )
    return null;
  const {
    id: cargoId,
    itemUuid,
    nameSnapshot,
    imgSnapshot,
    descriptionSnapshot,
    quantity,
    itemData
  } = raw;
  if (
    !id(cargoId) ||
    typeof nameSnapshot !== "string" ||
    !safeInteger(quantity) ||
    (itemUuid !== undefined && (typeof itemUuid !== "string" || itemUuid.length === 0)) ||
    (imgSnapshot !== undefined && typeof imgSnapshot !== "string") ||
    (descriptionSnapshot !== undefined && typeof descriptionSnapshot !== "string") ||
    (itemData !== undefined && !isPlainObject(itemData))
  )
    return null;
  const line: CargoLine = {
    id: cargoId,
    nameSnapshot,
    quantity
  };
  if (itemUuid !== undefined) line.itemUuid = itemUuid;
  if (imgSnapshot !== undefined) line.imgSnapshot = imgSnapshot;
  if (descriptionSnapshot !== undefined) line.descriptionSnapshot = descriptionSnapshot;
  if (itemData !== undefined) line.itemData = itemData;
  return line;
}

function parseNewCargo(raw: unknown): NewCargo | null {
  if (!isPlainObject(raw) || !exact(raw, ["id", "name", "img", "description", "quantity"]))
    return null;
  const { id: cargoId, name, img, description, quantity } = raw;
  if (
    !id(cargoId) ||
    typeof name !== "string" ||
    typeof description !== "string" ||
    !safeInteger(quantity) ||
    (img !== undefined && typeof img !== "string")
  )
    return null;
  return { id: cargoId, name, description, quantity, ...(img !== undefined && { img }) };
}

function parseAction(raw: Record<string, unknown>): CommandAction | null {
  const fields = (...keys: string[]) => commandFields(raw, ...keys);
  const {
    action,
    description,
    equipmentId,
    amount,
    locked,
    cargoId,
    quantity,
    actorUuid,
    itemId,
    visible,
    name,
    img,
    capacity
  } = raw;
  switch (action) {
    case "rename":
      return fields("name") && typeof name === "string" ? { action, name } : null;
    case "setImage":
      return fields("img") && typeof img === "string" ? { action, img } : null;
    case "setVisible":
      return fields("visible") && typeof visible === "boolean" ? { action, visible } : null;
    case "setEnergyCapacity":
      return fields("capacity") && safeInteger(capacity) ? { action, capacity } : null;
    case "setDescription":
      return fields("description") && typeof description === "string"
        ? { action, description }
        : null;
    case "addStation":
      return fields("station") ? parseStation(raw.station) : null;
    case "updateStation":
      return fields("equipmentId", "update") ? parseStationUpdate(equipmentId, raw.update) : null;
    case "removeStation":
      return fields("equipmentId") && id(equipmentId) ? { action, equipmentId } : null;
    case "allocateEnergy":
      return fields("equipmentId", "amount") && id(equipmentId) && safeInteger(amount)
        ? { action, equipmentId, amount }
        : null;
    case "setEnergyLocked":
      return fields("locked") && typeof locked === "boolean" ? { action, locked } : null;
    case "addCargo": {
      const line = fields("line") ? parseCargo(raw.line) : null;
      return line ? { action, line } : null;
    }
    case "createCargo": {
      const cargo = fields("cargo") ? parseNewCargo(raw.cargo) : null;
      return cargo ? { action, cargo } : null;
    }
    case "transferItem": {
      if (
        !fields("actorUuid", "itemId", "quantity", "line") ||
        !uuid(actorUuid) ||
        !id(itemId) ||
        !safeInteger(quantity) ||
        quantity < 1
      )
        return null;
      const line = parseCargo(raw.line);
      return line?.itemData ? { action, actorUuid, itemId, quantity, line } : null;
    }
    case "retrieveCargo":
      return fields("cargoId", "actorUuid", "quantity") &&
        id(cargoId) &&
        uuid(actorUuid) &&
        safeInteger(quantity) &&
        quantity > 0
        ? { action, cargoId, actorUuid, quantity }
        : null;
    case "setCargoQuantity":
      return fields("cargoId", "quantity") && id(cargoId) && safeInteger(quantity)
        ? { action, cargoId, quantity }
        : null;
    case "removeCargo":
      return fields("cargoId") && id(cargoId) ? { action, cargoId } : null;
    default:
      return null;
  }
}

/** Reconstruit une commande minimale depuis la charge utile du client. */
export function parseCommand(raw: unknown): Command | null {
  if (
    !isPlainObject(raw) ||
    !id(raw.requestId) ||
    !id(raw.shipId) ||
    !safeInteger(raw.revision) ||
    raw.revision < 0
  )
    return null;
  const action = parseAction(raw);
  return action
    ? { ...action, requestId: raw.requestId, shipId: raw.shipId, revision: raw.revision }
    : null;
}
