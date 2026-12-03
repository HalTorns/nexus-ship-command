import type { Ship } from "./ship";

export interface DuplicateShipOptions {
  name: string;
  keepCrew: boolean;
  keepCargo: boolean;
}

/** Attend un vaisseau validé et un générateur d'identifiants uniques. */
export const duplicateShip = (
  ship: Ship,
  options: DuplicateShipOptions,
  newId: () => string
): Ship => {
  const clone = structuredClone(ship);
  const resourceIds = new Map(ship.resources.map(({ id }) => [id, newId()]));
  const equipmentIds = new Map(ship.equipment.map(({ id }) => [id, newId()]));
  clone.id = newId();
  clone.name = options.name;
  clone.revision = 0;
  clone.resources.forEach((resource) => {
    resource.id = resourceIds.get(resource.id)!;
  });
  clone.equipment.forEach((equipment) => {
    equipment.id = equipmentIds.get(equipment.id)!;
    equipment.actions.forEach((action) => {
      action.id = newId();
      if (action.resourceCost)
        action.resourceCost.resourceId = resourceIds.get(action.resourceCost.resourceId)!;
    });
  });
  clone.roomDefinitions.forEach((room) => {
    room.id = newId();
    room.equipmentIds = room.equipmentIds.map((id) => equipmentIds.get(id)!);
  });
  clone.crew = options.keepCrew ? clone.crew.map((member) => ({ ...member, id: newId() })) : [];
  clone.cargo = options.keepCargo ? clone.cargo.map((line) => ({ ...line, id: newId() })) : [];
  clone.representations = [];
  clone.activeRepresentationId = null;
  clone.incidents = [];
  clone.disclosures = [];
  return clone;
};
