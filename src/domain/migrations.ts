import { validateShip, type ShipIssue } from "./invariants";
import { DEFAULT_STATION_RADIUS, SHIP_SCHEMA_VERSION, type Ship } from "./ship";

type Check = (value: unknown) => boolean;
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const string: Check = (value) => typeof value === "string";
const id: Check = (value) => typeof value === "string" && value.length > 0;
const number: Check = (value) => typeof value === "number" && Number.isFinite(value);
const boolean: Check = (value) => typeof value === "boolean";
const optional =
  (check: Check): Check =>
  (value) =>
    value === undefined || check(value);
const array =
  (check: Check): Check =>
  (value) =>
    Array.isArray(value) && Array.from(value).every(check);
const oneOf =
  (...values: unknown[]): Check =>
  (value) =>
    values.includes(value);
const object =
  (fields: Record<string, Check>): Check =>
  (value) =>
    isRecord(value) &&
    Object.keys(value).every((key) => Object.hasOwn(fields, key)) &&
    Object.entries(fields).every(([key, check]) =>
      check(Object.hasOwn(value, key) ? value[key] : undefined)
    );

const resourceShape = object({
  id,
  name: string,
  icon: string,
  value: number,
  min: optional(number),
  max: optional(number),
  unit: optional(string),
  precision: number,
  showInSummary: boolean
});
const actionShape = object({
  id,
  label: string,
  kind: oneOf("information", "request", "consume", "external"),
  resourceCost: optional(object({ resourceId: id, amount: number })),
  externalActionId: optional(string),
  description: optional(string)
});
const equipmentShape = (v2: boolean) =>
  object({
    id,
    name: string,
    typeId: id,
    icon: string,
    status: oneOf("functional", "damaged", "offline"),
    maxEnergy: number,
    allocatedEnergy: number,
    canManageEnergy: boolean,
    ...(v2 ? { radius: number } : {}),
    actions: array(actionShape),
    passive: optional(object({ label: string, enabled: boolean }))
  });
const representationShape = object({
  id,
  sceneUuid: id,
  footprints: array(object({ regionUuid: id, levelId: optional(id) })),
  roomPlacements: array(
    object({
      roomId: id,
      regionUuid: id,
      levelId: optional(id),
      markers: array(object({ equipmentId: id, x: number, y: number }))
    })
  )
});
const shipShape = (v2: boolean) =>
  object({
    id,
    schemaVersion: number,
    revision: number,
    name: string,
    ...(v2 ? { description: string } : {}),
    img: optional(string),
    factionLabel: optional(string),
    resources: array(resourceShape),
    energy: object({ capacity: number, ...(v2 ? { locked: boolean } : {}) }),
    crew: array(
      object({
        id,
        actorUuid: id,
        kind: oneOf("player", "npc"),
        label: optional(string),
        tokenUuid: optional(id)
      })
    ),
    equipment: array(equipmentShape(v2)),
    roomDefinitions: array(
      object({ id, name: string, typeId: id, icon: string, equipmentIds: array(id) })
    ),
    cargo: array(
      object({
        id,
        itemUuid: optional(id),
        nameSnapshot: string,
        imgSnapshot: optional(string),
        ...(v2 ? { descriptionSnapshot: optional(string) } : {}),
        quantity: number,
        adapterData: optional(isRecord)
      })
    ),
    representations: array(representationShape),
    activeRepresentationId: (value) => value === null || id(value),
    incidents: array(
      object({ id, roomId: id, typeId: id, icon: string, visibility: oneOf("hidden", "crew") })
    ),
    disclosures: array(object({ id, userIds: array(id), fields: array(string) }))
  });

const shipV1Shape = shipShape(false);
const shipV2Shape = shipShape(true);

export type MigrationError =
  | { code: "invalidShape" | "futureVersion" | "unsupportedVersion" }
  | { code: "invalidShip"; issues: ShipIssue[] };
export type MigrationResult =
  { ok: true; ship: Ship; from: number } | { ok: false; error: MigrationError };

// Chaque entrée transforme la version d'indice n en n + 1, sans modifier la source.
const migrations: readonly ((raw: Record<string, unknown>) => Record<string, unknown> | null)[] = [
  (raw) => ({
    revision: 0,
    resources: [],
    crew: [],
    equipment: [],
    roomDefinitions: [],
    cargo: [],
    representations: [],
    activeRepresentationId: null,
    incidents: [],
    disclosures: [],
    ...raw,
    energy: isRecord(raw.energy)
      ? { capacity: 0, ...raw.energy }
      : raw.energy === undefined
        ? { capacity: 0 }
        : raw.energy,
    schemaVersion: 1
  }),
  (raw) => {
    if (!shipV1Shape(raw)) return null;
    return {
      ...raw,
      schemaVersion: 2,
      description: "",
      energy: { ...(raw.energy as Record<string, unknown>), locked: true },
      equipment: (raw.equipment as Record<string, unknown>[]).map((equipment) => ({
        ...equipment,
        radius: DEFAULT_STATION_RADIUS
      }))
    };
  }
];

export const migrateShip = (raw: unknown): MigrationResult => {
  if (!isRecord(raw) || !id(raw.id) || !string(raw.name))
    return { ok: false, error: { code: "invalidShape" } };
  const from = raw.schemaVersion === undefined ? 0 : raw.schemaVersion;
  if (typeof from !== "number" || !Number.isInteger(from) || from < 0)
    return { ok: false, error: { code: "invalidShape" } };
  if (from > SHIP_SCHEMA_VERSION) return { ok: false, error: { code: "futureVersion" } };
  let migrated = raw;
  for (let version = from; version < SHIP_SCHEMA_VERSION; version++) {
    const migrate = migrations[version];
    if (!migrate) return { ok: false, error: { code: "unsupportedVersion" } };
    const next = migrate(migrated);
    if (!next) return { ok: false, error: { code: "invalidShape" } };
    migrated = next;
  }
  if (!shipV2Shape(migrated)) return { ok: false, error: { code: "invalidShape" } };
  // Tous les champs, y compris les collections imbriquées, ont été contrôlés ci-dessus.
  const ship = migrated as unknown as Ship;
  const issues = validateShip(ship);
  return issues.length
    ? { ok: false, error: { code: "invalidShip", issues } }
    : { ok: true, ship, from };
};
