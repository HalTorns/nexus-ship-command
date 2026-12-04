import { applyBuilder, type BuilderError } from "./builder";
import { allocate, setMaxEnergy, shipEnergyState, type EnergyError } from "./energy";
import { createStation, type CargoLine, type Ship, type StationInput } from "./ship";
import { findStationTemplate } from "./stations";

type StationUpdate = Partial<Pick<StationInput, "name" | "icon" | "maxEnergy" | "radius">>;
type CargoInput = Omit<CargoLine, "adapterData">;

export type ShipSheetAction =
  | { action: "setDescription"; description: string }
  | { action: "addStation"; station: StationInput }
  | { action: "updateStation"; equipmentId: string; update: StationUpdate }
  | { action: "removeStation"; equipmentId: string }
  | { action: "allocateEnergy"; equipmentId: string; amount: number }
  | { action: "setEnergyLocked"; locked: boolean }
  | { action: "addCargo"; line: CargoInput }
  | { action: "setCargoQuantity"; cargoId: string; quantity: number }
  | { action: "removeCargo"; cargoId: string };

export type ShipSheetError =
  | { code: "descriptionInvalid" | "energyLockInvalid" }
  | { code: "stationTypeInvalid" | "stationRadiusInvalid" | "cargoNotFound"; id: string }
  | { code: "cargoQuantityInvalid" | "cargoDescriptionInvalid"; id: string };

type SheetResult =
  { ok: true; ship: Ship } | { ok: false; error: ShipSheetError | BuilderError | EnergyError };

const validRadius = (radius: number): boolean => Number.isFinite(radius) && radius > 0;
const validQuantity = (quantity: number): boolean => Number.isInteger(quantity) && quantity >= 0;
const done = (ship: Ship): SheetResult => ({ ok: true, ship });

function addStation(ship: Ship, station: StationInput): SheetResult {
  const { id, typeId, maxEnergy, radius } = station;
  const template = findStationTemplate(typeId);
  if (!template && typeId !== "custom")
    return { ok: false, error: { code: "stationTypeInvalid", id } };
  if (ship.equipment.some((entry) => entry.id === id))
    return { ok: false, error: { code: "duplicateId", id } };
  if (!validRadius(radius)) return { ok: false, error: { code: "stationRadiusInvalid", id } };
  if (!Number.isInteger(maxEnergy))
    return { ok: false, error: { code: "notInteger", field: `${id}.maxEnergy` } };
  if (maxEnergy < 0) return { ok: false, error: { code: "negative", field: `${id}.maxEnergy` } };
  const equipment = createStation(
    station,
    (template?.kind ?? "consumer") === "consumer" && maxEnergy > 0
  );
  return done({ ...ship, equipment: [...ship.equipment, equipment] });
}

function updateStation(ship: Ship, id: string, update: StationUpdate): SheetResult {
  if (!ship.equipment.some((entry) => entry.id === id))
    return { ok: false, error: { code: "equipmentNotFound", id } };
  const { name, icon, maxEnergy, radius } = update;
  if (radius !== undefined && !validRadius(radius))
    return { ok: false, error: { code: "stationRadiusInvalid", id } };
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
          maxEnergy: maxEnergy ?? entry.maxEnergy,
          radius: radius ?? entry.radius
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

function addCargo(ship: Ship, line: CargoInput): SheetResult {
  const { id, quantity, descriptionSnapshot } = line;
  if (ship.cargo.some((entry) => entry.id === id))
    return { ok: false, error: { code: "duplicateId", id } };
  if (!validQuantity(quantity)) return { ok: false, error: { code: "cargoQuantityInvalid", id } };
  if (descriptionSnapshot !== undefined && typeof descriptionSnapshot !== "string")
    return { ok: false, error: { code: "cargoDescriptionInvalid", id } };
  return done({ ...ship, cargo: [...ship.cargo, { ...line }] });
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
      return applyBuilder(ship, { action: "removeEquipment", equipmentId: command.equipmentId });
    case "allocateEnergy":
      return allocateEnergy(ship, command.equipmentId, command.amount);
    case "setEnergyLocked":
      return typeof command.locked === "boolean"
        ? done({ ...ship, energy: { ...ship.energy, locked: command.locked } })
        : { ok: false, error: { code: "energyLockInvalid" } };
    case "addCargo":
      return addCargo(ship, command.line);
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
