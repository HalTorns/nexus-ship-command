import { expect, it } from "vitest";
import { createShip, SHIP_SCHEMA_VERSION, validateShip } from "../../src/domain";

it("crée des vaisseaux vides valides et indépendants avec une identité injectée", () => {
  let sequence = 0;
  const newId = () => `ship-${++sequence}`;
  const first = createShip("Premier", newId);
  const second = createShip("Second", newId);
  expect(first).toMatchObject({
    id: "ship-1",
    name: "Premier",
    schemaVersion: SHIP_SCHEMA_VERSION,
    revision: 0,
    energy: { capacity: 0 },
    activeRepresentationId: null
  });
  expect(validateShip(first)).toEqual([]);
  expect(first.id).not.toBe(second.id);
  expect(first.resources).not.toBe(second.resources);
  expect(first.energy).not.toBe(second.energy);
});
