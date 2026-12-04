import { shipEnergyState, validateEnergy, type EnergyError } from "./energy";
import { SHIP_SCHEMA_VERSION, type Ship } from "./ship";

export interface ShipIssue {
  code:
    | "energyInvalid"
    | "cargoQuantityInvalid"
    | "cargoDescriptionInvalid"
    | "cargoItemDataInvalid"
    | "duplicateId"
    | "numberNotFinite"
    | "schemaVersionInvalid"
    | "revisionInvalid";
  path: string;
  energyError?: EnergyError;
}

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function checkFiniteNumbers(value: unknown, path: string, issues: ShipIssue[], seen: Set<object>) {
  if (typeof value === "number" && !Number.isFinite(value))
    issues.push({ code: "numberNotFinite", path });
  if (typeof value !== "object" || value === null || seen.has(value)) return;
  seen.add(value);
  for (const [key, entry] of Object.entries(value))
    checkFiniteNumbers(entry, `${path}.${key}`, issues, seen);
}

function checkIds(entries: readonly { id: string }[], path: string, issues: ShipIssue[]): void {
  const seen = new Set<string>();
  entries.forEach(({ id }, index) => {
    if (seen.has(id)) issues.push({ code: "duplicateId", path: `${path}.${index}.id` });
    seen.add(id);
  });
}

export const validateShip = (ship: Ship): ShipIssue[] => {
  const issues: ShipIssue[] = [];
  if (ship.schemaVersion !== SHIP_SCHEMA_VERSION)
    issues.push({ code: "schemaVersionInvalid", path: "schemaVersion" });
  if (!Number.isSafeInteger(ship.revision) || ship.revision < 0)
    issues.push({ code: "revisionInvalid", path: "revision" });
  checkIds(ship.equipment, "equipment", issues);
  checkIds(ship.cargo, "cargo", issues);
  const energyError = validateEnergy(shipEnergyState(ship));
  if (energyError) issues.push({ code: "energyInvalid", path: "energy", energyError });
  ship.cargo.forEach((line, index) => {
    const path = `cargo.${index}`;
    if (!Number.isSafeInteger(line.quantity) || line.quantity < 0)
      issues.push({ code: "cargoQuantityInvalid", path: `${path}.quantity` });
    if (line.descriptionSnapshot !== undefined && typeof line.descriptionSnapshot !== "string")
      issues.push({ code: "cargoDescriptionInvalid", path: `${path}.descriptionSnapshot` });
    if (line.itemData !== undefined) {
      if (!isPlainObject(line.itemData))
        issues.push({ code: "cargoItemDataInvalid", path: `${path}.itemData` });
      else checkFiniteNumbers(line.itemData, `${path}.itemData`, issues, new Set());
    }
  });
  return issues;
};
