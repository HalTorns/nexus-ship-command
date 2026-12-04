import {
  applyBuilder,
  parseBuilderAction,
  BUILDER_ACTIONS,
  type BuilderAction,
  type BuilderError
} from "./builder";
import { setCapacity, type EnergyError } from "./energy";
import {
  addResource,
  moveResource,
  removeResource,
  renameResource,
  updateResource,
  type ResourceError,
  type ResourceUpdate
} from "./resources";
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
  | BuilderAction;

export type Command = CommandAction & { requestId: string; shipId: string; revision: number };
export type CommandResult =
  { ok: true; ship: Ship } | { ok: false; error: ResourceError | EnergyError | BuilderError };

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
      const result = setCapacity(
        {
          capacity: ship.energy.capacity,
          consumers: ship.equipment.map((e) => ({
            id: e.id,
            maxEnergy: e.maxEnergy,
            allocated: e.allocatedEnergy
          }))
        },
        command.capacity
      );
      return result.ok
        ? { ok: true, ship: { ...ship, energy: { capacity: result.state.capacity } } }
        : result;
    }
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

/** Reconstruit une commande minimale : aucun champ d'identité client n'est transmis. */
export function parseCommand(raw: unknown): Command | null {
  if (
    !record(raw) ||
    !id(raw.requestId) ||
    !id(raw.shipId) ||
    !Number.isSafeInteger(raw.revision) ||
    (raw.revision as number) < 0
  )
    return null;
  const base = { requestId: raw.requestId, shipId: raw.shipId, revision: raw.revision as number };
  if (typeof raw.action === "string" && BUILDER_ACTIONS.has(raw.action)) {
    const action = parseBuilderAction(raw);
    return action ? { ...base, ...action } : null;
  }
  switch (raw.action) {
    case "rename":
      return typeof raw.name === "string" ? { ...base, action: raw.action, name: raw.name } : null;
    case "setImage":
      return typeof raw.img === "string" ? { ...base, action: raw.action, img: raw.img } : null;
    case "setFaction":
      return typeof raw.factionLabel === "string"
        ? { ...base, action: raw.action, factionLabel: raw.factionLabel }
        : null;
    case "setEnergyCapacity":
      return finite(raw.capacity) ? { ...base, action: raw.action, capacity: raw.capacity } : null;
    case "addResource": {
      const resource = parseResource(raw.resource, false);
      return resource ? { ...base, action: raw.action, resource: resource as Resource } : null;
    }
    case "renameResource":
      return id(raw.resourceId) && typeof raw.name === "string"
        ? { ...base, action: raw.action, resourceId: raw.resourceId, name: raw.name }
        : null;
    case "moveResource":
      return id(raw.resourceId) && Number.isSafeInteger(raw.toIndex)
        ? {
            ...base,
            action: raw.action,
            resourceId: raw.resourceId,
            toIndex: raw.toIndex as number
          }
        : null;
    case "updateResource": {
      const update = parseResource(raw.update, true);
      return id(raw.resourceId) && update
        ? { ...base, action: raw.action, resourceId: raw.resourceId, update }
        : null;
    }
    case "removeResource":
      return id(raw.resourceId)
        ? { ...base, action: raw.action, resourceId: raw.resourceId }
        : null;
    default:
      return null;
  }
}
