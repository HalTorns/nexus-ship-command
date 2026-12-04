import { shipEnergyState, validateEnergy, type EnergyError } from "./energy";
import { SHIP_SCHEMA_VERSION, type Resource, type Ship } from "./ship";

export type ShipIssueCode =
  | "activeRepresentationMissing"
  | "roomMissing"
  | "equipmentMissing"
  | "markerEquipmentMismatch"
  | "equipmentInMultipleRooms"
  | "resourceMissing"
  | "energyInvalid"
  | "resourcePrecisionInvalid"
  | "resourceBoundsInvalid"
  | "resourceOutOfBounds"
  | "resourceValuePrecision"
  | "resourceIconInvalid"
  | "cargoQuantityInvalid"
  | "cargoDescriptionInvalid"
  | "stationRadiusInvalid"
  | "duplicateId"
  | "numberNotFinite"
  | "schemaVersionInvalid"
  | "revisionInvalid";

export interface ShipIssue {
  code: ShipIssueCode;
  path: string;
  energyError?: EnergyError;
}

export const roundResourceValue = (value: number, precision: number): number =>
  Number(value.toFixed(precision));

export const validateResource = (resource: Resource, path = "resource"): ShipIssue[] => {
  const issues: ShipIssue[] = [];
  const add = (code: ShipIssueCode) => issues.push({ code, path });
  const { value, min, max, precision, icon } = resource;
  if ([value, min, max].some((n) => n !== undefined && !Number.isFinite(n))) add("numberNotFinite");
  if (!Number.isInteger(precision) || precision < 0 || precision > 6)
    add("resourcePrecisionInvalid");
  else if (Number.isFinite(value) && roundResourceValue(value, precision) !== value)
    add("resourceValuePrecision");
  if (min !== undefined && max !== undefined && min > max) add("resourceBoundsInvalid");
  if ((min !== undefined && value < min) || (max !== undefined && value > max))
    add("resourceOutOfBounds");
  // Classes Font Awesome séparées par des espaces, ex. « fa-solid fa-gas-pump ».
  if (!/^fa-[a-z0-9]+(?:-[a-z0-9]+)*(?: fa-[a-z0-9]+(?:-[a-z0-9]+)*)*$/.test(icon))
    add("resourceIconInvalid");
  return issues;
};

const checkFiniteNumbers = (
  value: unknown,
  path: string,
  issues: ShipIssue[],
  seen = new Set<object>()
): void => {
  if (typeof value === "number" && !Number.isFinite(value))
    issues.push({ code: "numberNotFinite", path });
  if (typeof value !== "object" || value === null || seen.has(value)) return;
  seen.add(value);
  for (const [key, child] of Object.entries(value))
    checkFiniteNumbers(child, `${path}.${key}`, issues, seen);
};

const checkIds = (entries: readonly { id: string }[], path: string, issues: ShipIssue[]): void => {
  const seen = new Set<string>();
  entries.forEach(({ id }, index) => {
    if (seen.has(id)) issues.push({ code: "duplicateId", path: `${path}.${index}.id` });
    seen.add(id);
  });
};

const checkReferences = (ship: Ship, issues: ShipIssue[]): void => {
  const rooms = new Map(ship.roomDefinitions.map((room) => [room.id, room]));
  const equipmentIds = new Set(ship.equipment.map(({ id }) => id));
  const assigned = new Set<string>();
  for (const room of ship.roomDefinitions) {
    for (const id of room.equipmentIds) {
      const path = `roomDefinitions.${room.id}.equipmentIds`;
      if (!equipmentIds.has(id)) issues.push({ code: "equipmentMissing", path });
      if (assigned.has(id)) issues.push({ code: "equipmentInMultipleRooms", path });
      assigned.add(id);
    }
  }
  for (const representation of ship.representations) {
    for (const placement of representation.roomPlacements) {
      const path = `representations.${representation.id}.roomPlacements.${placement.roomId}`;
      const room = rooms.get(placement.roomId);
      if (!room) issues.push({ code: "roomMissing", path });
      for (const marker of placement.markers) {
        if (
          !equipmentIds.has(marker.equipmentId) ||
          !room?.equipmentIds.includes(marker.equipmentId)
        ) {
          issues.push({ code: "markerEquipmentMismatch", path: `${path}.markers` });
        }
      }
    }
  }
  for (const incident of ship.incidents) {
    if (!rooms.has(incident.roomId))
      issues.push({ code: "roomMissing", path: `incidents.${incident.id}.roomId` });
  }
  const resourceIds = new Set(ship.resources.map(({ id }) => id));
  for (const equipment of ship.equipment) {
    for (const action of equipment.actions) {
      if (action.resourceCost && !resourceIds.has(action.resourceCost.resourceId)) {
        issues.push({
          code: "resourceMissing",
          path: `equipment.${equipment.id}.actions.${action.id}.resourceCost`
        });
      }
    }
  }
};

/** Les UUID et niveaux Foundry doivent être résolus par l'adaptateur, hors du domaine pur. */
export const validateShip = (ship: Ship): ShipIssue[] => {
  const issues: ShipIssue[] = [];
  checkFiniteNumbers(ship, "ship", issues);
  if (ship.schemaVersion !== SHIP_SCHEMA_VERSION)
    issues.push({ code: "schemaVersionInvalid", path: "schemaVersion" });
  if (!Number.isInteger(ship.revision) || ship.revision < 0)
    issues.push({ code: "revisionInvalid", path: "revision" });
  if (
    ship.activeRepresentationId !== null &&
    !ship.representations.some(({ id }) => id === ship.activeRepresentationId)
  ) {
    issues.push({ code: "activeRepresentationMissing", path: "activeRepresentationId" });
  }
  const collections = [
    "resources",
    "crew",
    "equipment",
    "roomDefinitions",
    "cargo",
    "representations",
    "incidents",
    "disclosures"
  ] as const;
  for (const key of collections) checkIds(ship[key], key, issues);
  checkIds(
    ship.equipment.flatMap((equipment) => equipment.actions),
    "actions",
    issues
  );
  checkReferences(ship, issues);
  ship.equipment.forEach(({ radius }, index) => {
    if (!Number.isFinite(radius) || radius <= 0)
      issues.push({ code: "stationRadiusInvalid", path: `equipment.${index}.radius` });
  });
  const energyError = validateEnergy(shipEnergyState(ship));
  if (energyError) issues.push({ code: "energyInvalid", path: "energy", energyError });
  ship.resources.forEach((resource, index) =>
    issues.push(...validateResource(resource, `resources.${index}`))
  );
  ship.cargo.forEach((line, index) => {
    if (!Number.isSafeInteger(line.quantity) || line.quantity < 0)
      issues.push({ code: "cargoQuantityInvalid", path: `cargo.${index}.quantity` });
    if (line.descriptionSnapshot !== undefined && typeof line.descriptionSnapshot !== "string")
      issues.push({ code: "cargoDescriptionInvalid", path: `cargo.${index}.descriptionSnapshot` });
  });
  return issues;
};
