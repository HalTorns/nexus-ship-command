import { STATION_CATALOG } from "./stations";

export type ID = string;
export type UUID = string;
export type EquipmentStatus = "functional" | "damaged" | "offline";
export type CrewKind = "player" | "npc";

export interface Ship {
  id: ID;
  schemaVersion: number;
  revision: number;
  name: string;
  description: string;
  img?: string;
  factionLabel?: string;
  resources: Resource[];
  energy: { capacity: number; locked: boolean };
  crew: CrewMember[];
  equipment: Equipment[];
  roomDefinitions: RoomDefinition[];
  cargo: CargoLine[];
  representations: Representation[];
  activeRepresentationId: ID | null;
  incidents: Incident[];
  disclosures: Disclosure[];
}
export interface Resource {
  id: ID;
  name: string;
  icon: string;
  value: number;
  min?: number;
  max?: number;
  unit?: string;
  precision: number;
  showInSummary: boolean;
}
export interface CrewMember {
  id: ID;
  actorUuid: UUID;
  kind: CrewKind;
  label?: string;
  // Facultatif : distinguer des PNJ issus du même Actor non lié.
  tokenUuid?: UUID;
}
export interface Equipment {
  id: ID;
  name: string;
  typeId: ID;
  icon: string;
  status: EquipmentStatus;
  maxEnergy: number;
  allocatedEnergy: number;
  canManageEnergy: boolean;
  radius: number;
  actions: TerminalAction[];
  passive?: { label: string; enabled: boolean };
}
export interface TerminalAction {
  id: ID;
  label: string;
  kind: "information" | "request" | "consume" | "external";
  resourceCost?: { resourceId: ID; amount: number };
  externalActionId?: string;
  description?: string;
}
export interface RoomDefinition {
  id: ID;
  name: string;
  typeId: ID;
  icon: string;
  equipmentIds: ID[];
}
export interface Representation {
  id: ID;
  sceneUuid: UUID;
  // Un rectangle par pont si plusieurs niveaux natifs existent.
  footprints: { regionUuid: UUID; levelId?: ID }[];
  roomPlacements: RoomPlacement[];
}
export interface RoomPlacement {
  roomId: ID;
  regionUuid: UUID;
  levelId?: ID;
  markers: { equipmentId: ID; x: number; y: number }[];
}
export interface CargoLine {
  id: ID;
  itemUuid?: UUID;
  nameSnapshot: string;
  imgSnapshot?: string;
  descriptionSnapshot?: string;
  quantity: number;
  adapterData?: Record<string, unknown>;
}
export interface Incident {
  id: ID;
  roomId: ID;
  typeId: ID;
  icon: string;
  visibility: "hidden" | "crew";
}
export interface Disclosure {
  id: ID;
  userIds: ID[];
  fields: string[];
}

export const SHIP_SCHEMA_VERSION = 2;
export const DEFAULT_STATION_RADIUS = 1;

export type StationInput = Pick<
  Equipment,
  "id" | "typeId" | "name" | "icon" | "maxEnergy" | "radius"
>;

export const createStation = (station: StationInput, canManageEnergy: boolean): Equipment => ({
  ...station,
  status: "functional",
  allocatedEnergy: 0,
  canManageEnergy,
  actions: []
});

export const createShip = (name: string, newId: () => string): Ship => ({
  id: newId(),
  schemaVersion: SHIP_SCHEMA_VERSION,
  revision: 0,
  name,
  description: "",
  resources: [],
  energy: { capacity: 10, locked: true },
  crew: [],
  equipment: STATION_CATALOG.map(({ id: typeId, name, icon, maxEnergy, kind }) =>
    createStation(
      { id: newId(), typeId, name, icon, maxEnergy, radius: DEFAULT_STATION_RADIUS },
      kind === "consumer" && maxEnergy > 0
    )
  ),
  roomDefinitions: [],
  cargo: [],
  representations: [],
  activeRepresentationId: null,
  incidents: [],
  disclosures: []
});
