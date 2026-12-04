import {
  applyBuilder,
  parseBuilderAction,
  BUILDER_ACTIONS,
  type BuilderAction,
  type BuilderError
} from "./builder";
import { setCapacity, shipEnergyState, type EnergyError } from "./energy";
import {
  addResource,
  moveResource,
  removeResource,
  renameResource,
  updateResource,
  type ResourceError,
  type ResourceUpdate
} from "./resources";
import { applyShipSheetAction, type ShipSheetAction, type ShipSheetError } from "./ship-sheet";
import type { Resource, Ship } from "./ship";

export type CommandAction =
  | { action: "rename"; name: string }
  | { action: "setImage"; img: string }
  | { action: "setFaction"; factionLabel: string }
  | { action: "addResource"; resource: Resource }
  | { action: "renameResource"; resourceId: string; name: string }
  | { action: "moveResource"; resourceId: string; toIndex: number }
  | { action: "updateResource"; resourceId: string; update: ResourceUpdate }
  | { action: "removeResource"; resourceId: string }
  | { action: "setEnergyCapacity"; capacity: number }
  | BuilderAction
  | ShipSheetAction;

export type Command = CommandAction & { requestId: string; shipId: string; revision: number };
export type CommandResult =
  | { ok: true; ship: Ship }
  | { ok: false; error: ResourceError | EnergyError | BuilderError | ShipSheetError };

/** Ne modifie ni la source ni sa révision ; celle-ci appartient au repository. */
export function applyCommand(ship: Ship, command: CommandAction): CommandResult {
  switch (command.action) {
    case "rename":
      return { ok: true, ship: { ...ship, name: command.name } };
    case "setImage":
      return { ok: true, ship: { ...ship, img: command.img } };
    case "setFaction":
      return { ok: true, ship: { ...ship, factionLabel: command.factionLabel } };
    case "addResource":
      return addResource(ship, command.resource);
    case "renameResource":
      return renameResource(ship, command.resourceId, command.name);
    case "moveResource":
      return moveResource(ship, command.resourceId, command.toIndex);
    case "updateResource":
      return updateResource(ship, command.resourceId, command.update);
    case "removeResource":
      return removeResource(ship, command.resourceId);
    case "setEnergyCapacity": {
      const result = setCapacity(shipEnergyState(ship), command.capacity);
      return result.ok
        ? {
            ok: true,
            ship: { ...ship, energy: { ...ship.energy, capacity: result.state.capacity } }
          }
        : result;
    }
    case "setDescription":
    case "addStation":
    case "updateStation":
    case "removeStation":
    case "allocateEnergy":
    case "setEnergyLocked":
    case "addCargo":
    case "setCargoQuantity":
    case "removeCargo":
      return applyShipSheetAction(ship, command);
    default:
      return applyBuilder(ship, command);
  }
}

const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const id = (value: unknown): value is string =>
  typeof value === "string" && /^[\w.-]{1,64}$/.test(value);
const finite = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);
const safeInteger = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value);
const exact = (raw: Record<string, unknown>, keys: string[]) =>
  Object.keys(raw).every((key) => keys.includes(key));
const commandFields = (raw: Record<string, unknown>, ...keys: string[]) =>
  exact(raw, ["action", "requestId", "shipId", "revision", ...keys]);
const resourceFields = {
  name: (v: unknown) => typeof v === "string",
  icon: (v: unknown) => typeof v === "string",
  value: finite,
  // null = retirer la borne (survit au JSON du socket, contrairement à undefined)
  min: (v: unknown) => v === null || finite(v),
  max: (v: unknown) => v === null || finite(v),
  unit: (v: unknown) => typeof v === "string",
  precision: finite,
  showInSummary: (v: unknown) => typeof v === "boolean"
};

function parseResource(raw: unknown, partial: boolean): Resource | ResourceUpdate | null {
  if (!record(raw)) return null;
  if (
    !partial &&
    (!id(raw.id) ||
      !["name", "icon", "value", "precision", "showInSummary"].every((key) =>
        Object.hasOwn(raw, key)
      ))
  )
    return null;
  const result: Record<string, unknown> = partial ? {} : { id: raw.id };
  for (const [key, value] of Object.entries(raw)) {
    if (!partial && key === "id") continue;
    const check = resourceFields[key as keyof typeof resourceFields];
    if (!Object.hasOwn(resourceFields, key) || !check(value)) return null;
    result[key] = value === null ? undefined : value;
  }
  return result as Resource | ResourceUpdate;
}

function parseStation(raw: unknown): Extract<ShipSheetAction, { action: "addStation" }> | null {
  if (!record(raw) || !exact(raw, ["id", "typeId", "name", "icon", "maxEnergy", "radius"]))
    return null;
  const { id: stationId, typeId, name, icon, maxEnergy, radius } = raw;
  if (
    !id(stationId) ||
    !id(typeId) ||
    typeof name !== "string" ||
    typeof icon !== "string" ||
    !safeInteger(maxEnergy) ||
    !finite(radius)
  )
    return null;
  return {
    action: "addStation",
    station: { id: stationId, typeId, name, icon, maxEnergy, radius }
  };
}

function parseStationUpdate(
  equipmentId: unknown,
  raw: unknown
): Extract<ShipSheetAction, { action: "updateStation" }> | null {
  if (!id(equipmentId) || !record(raw) || !exact(raw, ["name", "icon", "maxEnergy", "radius"]))
    return null;
  const { name, icon, maxEnergy, radius } = raw;
  if (
    (name !== undefined && typeof name !== "string") ||
    (icon !== undefined && typeof icon !== "string") ||
    (maxEnergy !== undefined && !safeInteger(maxEnergy)) ||
    (radius !== undefined && !finite(radius))
  )
    return null;
  const update: Extract<ShipSheetAction, { action: "updateStation" }>["update"] = {};
  if (name !== undefined) update.name = name;
  if (icon !== undefined) update.icon = icon;
  if (maxEnergy !== undefined) update.maxEnergy = maxEnergy;
  if (radius !== undefined) update.radius = radius;
  return { action: "updateStation", equipmentId, update };
}

function parseCargo(raw: unknown): Extract<ShipSheetAction, { action: "addCargo" }> | null {
  if (
    !record(raw) ||
    !exact(raw, [
      "id",
      "itemUuid",
      "nameSnapshot",
      "imgSnapshot",
      "descriptionSnapshot",
      "quantity"
    ])
  )
    return null;
  const { id: cargoId, itemUuid, nameSnapshot, imgSnapshot, descriptionSnapshot, quantity } = raw;
  if (
    !id(cargoId) ||
    typeof nameSnapshot !== "string" ||
    !safeInteger(quantity) ||
    (itemUuid !== undefined && (typeof itemUuid !== "string" || itemUuid.length === 0)) ||
    (imgSnapshot !== undefined && typeof imgSnapshot !== "string") ||
    (descriptionSnapshot !== undefined && typeof descriptionSnapshot !== "string")
  )
    return null;
  const line: Extract<ShipSheetAction, { action: "addCargo" }>["line"] = {
    id: cargoId,
    nameSnapshot,
    quantity
  };
  if (itemUuid !== undefined) line.itemUuid = itemUuid;
  if (imgSnapshot !== undefined) line.imgSnapshot = imgSnapshot;
  if (descriptionSnapshot !== undefined) line.descriptionSnapshot = descriptionSnapshot;
  return { action: "addCargo", line };
}

function parseShipSheetAction(raw: Record<string, unknown>): ShipSheetAction | null {
  const fields = (...keys: string[]) => commandFields(raw, ...keys);
  const { action, description, equipmentId, amount, locked, cargoId, quantity } = raw;
  switch (action) {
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
    case "addCargo":
      return fields("line") ? parseCargo(raw.line) : null;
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

/** Reconstruit une commande minimale : aucun champ d'identité client n'est transmis. */
export function parseCommand(raw: unknown): Command | null {
  if (
    !record(raw) ||
    !id(raw.requestId) ||
    !id(raw.shipId) ||
    !safeInteger(raw.revision) ||
    raw.revision < 0
  )
    return null;
  const base = { requestId: raw.requestId, shipId: raw.shipId, revision: raw.revision };
  if (typeof raw.action === "string" && BUILDER_ACTIONS.has(raw.action)) {
    const action = parseBuilderAction(raw);
    return action ? { ...base, ...action } : null;
  }
  const fields = (...keys: string[]) => commandFields(raw, ...keys);
  switch (raw.action) {
    case "rename":
      return fields("name") && typeof raw.name === "string"
        ? { ...base, action: raw.action, name: raw.name }
        : null;
    case "setImage":
      return fields("img") && typeof raw.img === "string"
        ? { ...base, action: raw.action, img: raw.img }
        : null;
    case "setFaction":
      return fields("factionLabel") && typeof raw.factionLabel === "string"
        ? { ...base, action: raw.action, factionLabel: raw.factionLabel }
        : null;
    case "setEnergyCapacity":
      return fields("capacity") && safeInteger(raw.capacity)
        ? { ...base, action: raw.action, capacity: raw.capacity }
        : null;
    case "addResource": {
      if (!fields("resource")) return null;
      const resource = parseResource(raw.resource, false);
      return resource ? { ...base, action: raw.action, resource: resource as Resource } : null;
    }
    case "renameResource":
      return fields("resourceId", "name") && id(raw.resourceId) && typeof raw.name === "string"
        ? { ...base, action: raw.action, resourceId: raw.resourceId, name: raw.name }
        : null;
    case "moveResource":
      return fields("resourceId", "toIndex") && id(raw.resourceId) && safeInteger(raw.toIndex)
        ? {
            ...base,
            action: raw.action,
            resourceId: raw.resourceId,
            toIndex: raw.toIndex
          }
        : null;
    case "updateResource": {
      if (!fields("resourceId", "update")) return null;
      const update = parseResource(raw.update, true);
      return id(raw.resourceId) && update
        ? { ...base, action: raw.action, resourceId: raw.resourceId, update }
        : null;
    }
    case "removeResource":
      return fields("resourceId") && id(raw.resourceId)
        ? { ...base, action: raw.action, resourceId: raw.resourceId }
        : null;
    default: {
      const action = parseShipSheetAction(raw);
      return action ? { ...base, ...action } : null;
    }
  }
}
