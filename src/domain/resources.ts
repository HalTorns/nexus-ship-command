import { roundResourceValue, validateResource, type ShipIssue } from "./invariants";
import type { Resource, Ship } from "./ship";

export type ResourceError =
  | ShipIssue
  | { code: "resourceNotFound" | "resourceInUse" | "resourceIndexInvalid"; resourceId: string };
export type ResourceResult = { ok: true; ship: Ship } | { ok: false; error: ResourceError };
export type ResourceUpdate = Partial<Omit<Resource, "id">>;

export const RESOURCE_TEMPLATES = ["hull", "fuel", "oxygen", "ammo", "temperature", "shields"].map(
  (id) => ({
    id,
    labelKey: `NSC.ResourceTemplate.${id}`
  })
);

const normalizeResource = (resource: Resource): Resource => ({
  ...resource,
  value:
    Number.isInteger(resource.precision) && resource.precision >= 0 && resource.precision <= 6
      ? roundResourceValue(resource.value, resource.precision)
      : resource.value
});

const saveResource = (ship: Ship, resource: Resource, index: number): ResourceResult => {
  // Vérifier les bornes avant ET après arrondi, sans ramener silencieusement une valeur dans les bornes.
  const rawError = validateResource(resource).find(({ code }) => code !== "resourceValuePrecision");
  if (rawError) return { ok: false, error: rawError };
  const normalized = normalizeResource(resource);
  const error = validateResource(normalized)[0];
  if (error) return { ok: false, error };
  const resources = [...ship.resources];
  resources[index] = normalized;
  return { ok: true, ship: { ...ship, resources } };
};

/** L'appelant fournit l'identité ; la révision est gérée par l'écriture canonique. */
export const addResource = (ship: Ship, resource: Resource): ResourceResult => {
  if (ship.resources.some(({ id }) => id === resource.id))
    return { ok: false, error: { code: "duplicateId", path: "resources" } };
  return saveResource(ship, resource, ship.resources.length);
};

export const updateResource = (ship: Ship, id: string, update: ResourceUpdate): ResourceResult => {
  const index = ship.resources.findIndex((resource) => resource.id === id);
  if (index < 0) return { ok: false, error: { code: "resourceNotFound", resourceId: id } };
  return saveResource(ship, { ...ship.resources[index], ...update, id }, index);
};

export const renameResource = (ship: Ship, id: string, name: string): ResourceResult =>
  updateResource(ship, id, { name });

export const moveResource = (ship: Ship, id: string, toIndex: number): ResourceResult => {
  const index = ship.resources.findIndex((resource) => resource.id === id);
  if (index < 0) return { ok: false, error: { code: "resourceNotFound", resourceId: id } };
  if (!Number.isInteger(toIndex) || toIndex < 0 || toIndex >= ship.resources.length)
    return { ok: false, error: { code: "resourceIndexInvalid", resourceId: id } };
  const resources = [...ship.resources];
  const [resource] = resources.splice(index, 1);
  resources.splice(toIndex, 0, resource);
  return { ok: true, ship: { ...ship, resources } };
};

export const removeResource = (ship: Ship, id: string): ResourceResult => {
  if (!ship.resources.some((resource) => resource.id === id))
    return { ok: false, error: { code: "resourceNotFound", resourceId: id } };
  if (
    ship.equipment.some((equipment) =>
      equipment.actions.some((action) => action.resourceCost?.resourceId === id)
    )
  ) {
    return { ok: false, error: { code: "resourceInUse", resourceId: id } };
  }
  return {
    ok: true,
    ship: { ...ship, resources: ship.resources.filter((resource) => resource.id !== id) }
  };
};
