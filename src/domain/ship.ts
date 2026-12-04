import { STATION_CATALOG } from "./stations";

export type ID = string;
export type UUID = string;

export const SHIP_SCHEMA_VERSION = 3;

export interface Ship {
  id: ID;
  schemaVersion: typeof SHIP_SCHEMA_VERSION;
  revision: number;
  name: string;
  description: string;
  img?: string;
  visible: boolean;
  energy: { capacity: number; locked: boolean };
  equipment: Equipment[];
  cargo: CargoLine[];
}

export interface Equipment {
  id: ID;
  typeId: ID;
  name: string;
  icon: string;
  maxEnergy: number;
  allocatedEnergy: number;
}

export interface CargoLine {
  id: ID;
  itemUuid?: UUID;
  nameSnapshot: string;
  imgSnapshot?: string;
  descriptionSnapshot?: string;
  quantity: number;
  itemData?: Record<string, unknown>;
}

export type StationInput = Omit<Equipment, "allocatedEnergy">;

export const createStation = (station: StationInput): Equipment => ({
  ...station,
  allocatedEnergy: 0
});

export const createShip = (name: string, newId: () => string): Ship => ({
  id: newId(),
  schemaVersion: SHIP_SCHEMA_VERSION,
  revision: 0,
  name,
  description: "",
  visible: false,
  energy: { capacity: 10, locked: true },
  equipment: STATION_CATALOG.map(({ id: typeId, name, icon, maxEnergy }) =>
    createStation({ id: newId(), typeId, name, icon, maxEnergy })
  ),
  cargo: []
});
