import { describe, expect, it } from "vitest";
import {
  allocate,
  freeEnergy,
  setCapacity,
  setMaxEnergy,
  validateEnergy,
  type EnergyState
} from "../../src/domain/energy";

const ship = (): EnergyState => ({
  capacity: 10,
  consumers: [
    { id: "engines", maxEnergy: 4, allocated: 2 },
    { id: "shields", maxEnergy: 4, allocated: 3 },
    { id: "sensors", maxEnergy: 2, allocated: 1 }
  ]
});

describe("energy", () => {
  it("état de départ valide, 4 unités libres", () => {
    expect(validateEnergy(ship())).toBeNull();
    expect(freeEnergy(ship())).toBe(4);
  });

  it("accepte une allocation dans les bornes sans muter l'état d'origine", () => {
    const state = ship();
    const r = allocate(state, "engines", 4);
    expect(r.ok).toBe(true);
    if (r.ok) expect(freeEnergy(r.state)).toBe(2);
    expect(state.consumers[0]?.allocated).toBe(2);
  });

  it("accepte 0 (pas de blocage)", () => {
    expect(allocate(ship(), "shields", 0).ok).toBe(true);
  });

  it("refuse négatif et non entier", () => {
    expect(allocate(ship(), "engines", -1)).toMatchObject({ error: { code: "negative" } });
    expect(allocate(ship(), "engines", 1.5)).toMatchObject({ error: { code: "notInteger" } });
  });

  it("accepte le dernier entier sûr et refuse 2**53 pour chaque champ", () => {
    const max = Number.MAX_SAFE_INTEGER;
    const state = { capacity: max, consumers: [{ id: "engines", maxEnergy: max, allocated: 0 }] };
    expect(allocate(state, "engines", max).ok).toBe(true);
    expect(setCapacity(state, 2 ** 53)).toMatchObject({
      error: { code: "notInteger", field: "capacity" }
    });
    expect(setMaxEnergy(state, "engines", 2 ** 53)).toMatchObject({
      error: { code: "notInteger", field: "engines.maxEnergy" }
    });
    expect(allocate(state, "engines", 2 ** 53)).toMatchObject({
      error: { code: "notInteger", field: "engines.allocated" }
    });
  });

  it("refuse au-delà du maximum de l'équipement", () => {
    expect(allocate(ship(), "sensors", 3)).toMatchObject({
      error: { code: "aboveMax", consumerId: "sensors" }
    });
  });

  it("refuse une somme au-delà de la capacité", () => {
    const full = { ...ship(), capacity: 7 };
    expect(allocate(full, "engines", 4)).toMatchObject({
      error: { code: "overCapacity", total: 8, capacity: 7 }
    });
  });

  it("refuse un équipement inconnu", () => {
    expect(allocate(ship(), "nope", 1)).toMatchObject({ error: { code: "unknownConsumer" } });
  });

  it("refuse de réduire la capacité sous le total alloué, accepte au total exact", () => {
    expect(setCapacity(ship(), 5)).toMatchObject({ error: { code: "overCapacity" } });
    expect(setCapacity(ship(), 6).ok).toBe(true);
    expect(setCapacity(ship(), -1)).toMatchObject({ error: { code: "negative" } });
  });

  it("refuse de réduire le maximum d'un équipement sous son allocation", () => {
    expect(setMaxEnergy(ship(), "shields", 2)).toMatchObject({ error: { code: "aboveMax" } });
    expect(setMaxEnergy(ship(), "shields", 3).ok).toBe(true);
  });
});
