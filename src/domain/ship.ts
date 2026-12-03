export type ID = string;
export type UUID = string;
export type EquipmentStatus = "functional" | "damaged" | "offline";
export type CrewKind = "player" | "npc";

export interface Ship {
  id: ID;
  schemaVersion: number;
  revision: number;
  name: string;
  img?: string;
  factionLabel?: string;
  resources: Resource[];
  energy: { capacity: number };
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

export const SHIP_SCHEMA_VERSION = 1;

export const createShip = (name: string, newId: () => string): Ship => ({
  id: newId(),
  schemaVersion: SHIP_SCHEMA_VERSION,
  revision: 0,
  name,
  resources: [],
  energy: { capacity: 0 },
  crew: [],
  equipment: [],
  roomDefinitions: [],
  cargo: [],
  representations: [],
  activeRepresentationId: null,
  incidents: [],
  disclosures: []
});
