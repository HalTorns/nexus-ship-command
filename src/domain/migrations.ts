import { isPlainObject, validateShip, type ShipIssue } from "./invariants";
import { SHIP_SCHEMA_VERSION, type CargoLine, type Ship } from "./ship";

const invalid = Symbol("invalid shape");
type Shape = (value: unknown, stripUnknown?: boolean) => unknown;
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const shape =
  (check: (value: unknown) => boolean): Shape =>
  (value) =>
    check(value) ? value : invalid;
const string = shape((value) => typeof value === "string");
const isId = (value: unknown): value is string => typeof value === "string" && value.length > 0;
const id = shape(isId);
const number = shape((value) => typeof value === "number" && Number.isFinite(value));
const boolean = shape((value) => typeof value === "boolean");
const optional =
  (parse: Shape): Shape =>
  (value, stripUnknown) =>
    value === undefined ? undefined : parse(value, stripUnknown);
const array =
  (parse: Shape): Shape =>
  (value, stripUnknown) => {
    if (!Array.isArray(value)) return invalid;
    const entries = Array.from(value, (entry) => parse(entry, stripUnknown));
    if (entries.includes(invalid)) return invalid;
    return stripUnknown ? entries : value;
  };
const oneOf = (...values: unknown[]): Shape => shape((value) => values.includes(value));
const object =
  (fields: Record<string, Shape>): Shape =>
  (value, stripUnknown) => {
    if (!isRecord(value)) return invalid;
    if (!stripUnknown && Object.keys(value).some((key) => !Object.hasOwn(fields, key)))
      return invalid;
    const projected: Record<string, unknown> = {};
    for (const [key, parse] of Object.entries(fields)) {
      const present = Object.hasOwn(value, key);
      const entry = parse(present ? value[key] : undefined, stripUnknown);
      if (entry === invalid) return invalid;
      if (stripUnknown && present) projected[key] = entry;
    }
    return stripUnknown ? projected : value;
  };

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
        adapterData: optional(shape(isRecord))
      })
    ),
    representations: array(representationShape),
    activeRepresentationId: shape((value) => value === null || isId(value)),
    incidents: array(
      object({ id, roomId: id, typeId: id, icon: string, visibility: oneOf("hidden", "crew") })
    ),
    disclosures: array(object({ id, userIds: array(id), fields: array(string) }))
  });

const shipV1Shape = shipShape(false);
const shipV2Shape = shipShape(true);
const shipV3Shape = object({
  id,
  schemaVersion: number,
  revision: number,
  name: string,
  description: string,
  img: optional(string),
  visible: boolean,
  energy: object({ capacity: number, locked: boolean }),
  equipment: array(
    object({
      id,
      typeId: id,
      name: string,
      icon: string,
      maxEnergy: number,
      allocatedEnergy: number
    })
  ),
  cargo: array(
    object({
      id,
      itemUuid: optional(id),
      nameSnapshot: string,
      imgSnapshot: optional(string),
      descriptionSnapshot: optional(string),
      quantity: number,
      itemData: optional(shape(isPlainObject))
    })
  )
});

type ShipV2 = Pick<
  Ship,
  "id" | "revision" | "name" | "description" | "img" | "energy" | "equipment"
> & {
  cargo: (Omit<CargoLine, "itemData"> & { adapterData?: Record<string, unknown> })[];
};

function migrateV2(raw: Record<string, unknown>) {
  if (shipV2Shape(raw) === invalid) return null;
  const { id, revision, name, description, img, energy, equipment, cargo } =
    raw as unknown as ShipV2;
  return {
    id,
    schemaVersion: SHIP_SCHEMA_VERSION,
    revision,
    name,
    description,
    ...(img === undefined ? {} : { img }),
    visible: false,
    energy: { ...energy },
    equipment: equipment.map(({ id, typeId, name, icon, maxEnergy, allocatedEnergy }) => ({
      id,
      typeId,
      name,
      icon,
      maxEnergy,
      allocatedEnergy
    })),
    cargo: cargo.map(({ adapterData, ...line }) =>
      adapterData === undefined ? line : { ...line, itemData: adapterData }
    )
  } satisfies Ship;
}

export type MigrationError =
  | { code: "invalidShape" | "futureVersion" | "unsupportedVersion" }
  | { code: "invalidShip"; issues: ShipIssue[] };
export type MigrationResult =
  { ok: true; ship: Ship; from: number } | { ok: false; error: MigrationError };

// Chaque entrée transforme la version d'indice n en n + 1, sans modifier la source.
const migrations: readonly ((
  raw: Record<string, unknown>,
  from: number
) => Record<string, unknown> | null)[] = [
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
  (raw, from) => {
    const legacy = shipV1Shape(raw, from === 1);
    if (!isRecord(legacy)) return null;
    return {
      ...legacy,
      schemaVersion: 2,
      description: "",
      energy: { ...(legacy.energy as Record<string, unknown>), locked: true },
      equipment: (legacy.equipment as Record<string, unknown>[]).map((equipment) => ({
        ...equipment,
        radius: 1
      }))
    };
  },
  migrateV2
];

export const migrateShip = (raw: unknown): MigrationResult => {
  if (!isRecord(raw) || !isId(raw.id) || typeof raw.name !== "string")
    return { ok: false, error: { code: "invalidShape" } };
  const from = raw.schemaVersion === undefined ? 0 : raw.schemaVersion;
  if (typeof from !== "number" || !Number.isInteger(from) || from < 0)
    return { ok: false, error: { code: "invalidShape" } };
  if (from > SHIP_SCHEMA_VERSION) return { ok: false, error: { code: "futureVersion" } };
  let migrated = raw;
  for (let version = from; version < SHIP_SCHEMA_VERSION; version++) {
    const migrate = migrations[version];
    if (!migrate) return { ok: false, error: { code: "unsupportedVersion" } };
    const next = migrate(migrated, from);
    if (!next) return { ok: false, error: { code: "invalidShape" } };
    migrated = next;
  }
  if (shipV3Shape(migrated) === invalid) return { ok: false, error: { code: "invalidShape" } };
  // Tous les champs, y compris les collections imbriquées, ont été contrôlés ci-dessus.
  const ship = migrated as unknown as Ship;
  const issues = validateShip(ship);
  return issues.length
    ? { ok: false, error: { code: "invalidShip", issues } }
    : { ok: true, ship, from };
};
