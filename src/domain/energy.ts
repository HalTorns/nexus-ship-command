// Allocation énergétique (spec §10.2) : validation pure, aucune coupure automatique.
import type { Ship } from "./ship";

export interface EnergyConsumer {
  id: string;
  maxEnergy: number;
  allocated: number;
}

export interface EnergyState {
  capacity: number;
  consumers: EnergyConsumer[];
}

export const shipEnergyState = (ship: Ship): EnergyState => ({
  capacity: ship.energy.capacity,
  consumers: ship.equipment.map(({ id, maxEnergy, allocatedEnergy }) => ({
    id,
    maxEnergy,
    allocated: allocatedEnergy
  }))
});

export type EnergyError =
  | { code: "notInteger"; field: string }
  | { code: "negative"; field: string }
  | { code: "aboveMax"; consumerId: string }
  | { code: "overCapacity"; total: number; capacity: number }
  | { code: "unknownConsumer"; consumerId: string };

export type EnergyResult = { ok: true; state: EnergyState } | { ok: false; error: EnergyError };

const totalAllocated = (state: EnergyState): number =>
  state.consumers.reduce((sum, c) => sum + c.allocated, 0);

const checkCount = (value: number, field: string): EnergyError | null => {
  if (!Number.isSafeInteger(value)) return { code: "notInteger", field };
  if (value < 0) return { code: "negative", field };
  return null;
};

/** Vérifie tous les invariants ; renvoie la première erreur ou null. */
export const validateEnergy = (state: EnergyState): EnergyError | null => {
  const capErr = checkCount(state.capacity, "capacity");
  if (capErr) return capErr;
  for (const c of state.consumers) {
    const err =
      checkCount(c.maxEnergy, `${c.id}.maxEnergy`) ?? checkCount(c.allocated, `${c.id}.allocated`);
    if (err) return err;
    if (c.allocated > c.maxEnergy) return { code: "aboveMax", consumerId: c.id };
  }
  const total = totalAllocated(state);
  if (total > state.capacity) return { code: "overCapacity", total, capacity: state.capacity };
  return null;
};

const result = (state: EnergyState): EnergyResult => {
  const error = validateEnergy(state);
  return error ? { ok: false, error } : { ok: true, state };
};

/** Fixe l'allocation d'un équipement ; refusée si elle viole un invariant. */
export const allocate = (state: EnergyState, consumerId: string, amount: number): EnergyResult => {
  if (!state.consumers.some((c) => c.id === consumerId)) {
    return { ok: false, error: { code: "unknownConsumer", consumerId } };
  }
  return result({
    ...state,
    consumers: state.consumers.map((c) => (c.id === consumerId ? { ...c, allocated: amount } : c))
  });
};

/** Change la capacité du réacteur ; sous le total alloué, refus (redistribution explicite exigée). */
export const setCapacity = (state: EnergyState, capacity: number): EnergyResult =>
  result({ ...state, capacity });

/** Change le maximum d'un équipement ; sous son allocation, refus. */
export const setMaxEnergy = (
  state: EnergyState,
  consumerId: string,
  maxEnergy: number
): EnergyResult => {
  if (!state.consumers.some((c) => c.id === consumerId)) {
    return { ok: false, error: { code: "unknownConsumer", consumerId } };
  }
  return result({
    ...state,
    consumers: state.consumers.map((c) => (c.id === consumerId ? { ...c, maxEnergy } : c))
  });
};

export const freeEnergy = (state: EnergyState): number => state.capacity - totalAllocated(state);
