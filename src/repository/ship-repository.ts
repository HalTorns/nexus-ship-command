import type { Ship } from "../domain/ship";

export type ShipSummary = Pick<Ship, "id" | "name" | "img" | "factionLabel" | "revision">;

/** Les mutations rejettent leur promesse en cas de refus ou d'échec de persistance. */
export interface ShipRepository {
  list(): ShipSummary[];
  get(id: string): Ship | null;
  create(ship: Ship): Promise<Ship>;
  save(ship: Ship, expectedRevision: number): Promise<Ship>;
  delete(id: string): Promise<void>;
  onChange(callback: () => void): () => void;
}
