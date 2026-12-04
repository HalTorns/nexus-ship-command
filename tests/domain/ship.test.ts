import { expect, it } from "vitest";
import { createShip, SHIP_SCHEMA_VERSION, STATION_CATALOG, validateShip } from "../../src/domain";

it("crée des vaisseaux valides et indépendants avec une identité injectée", () => {
  let sequence = 0;
  const newId = () => `ship-${++sequence}`;
  const first = createShip("Premier", newId);
  const second = createShip("Second", newId);
  expect(first).toMatchObject({
    id: "ship-1",
    name: "Premier",
    schemaVersion: SHIP_SCHEMA_VERSION,
    revision: 0,
    description: "",
    energy: { capacity: 10, locked: true },
    visible: false
  });
  expect(validateShip(first)).toEqual([]);
  expect(first.equipment).toHaveLength(16);
  expect(first.equipment).toEqual(
    STATION_CATALOG.map(({ id, name, icon, maxEnergy }) => ({
      id: expect.any(String),
      typeId: id,
      name,
      icon,
      maxEnergy,
      allocatedEnergy: 0
    }))
  );
  expect(first.id).not.toBe(second.id);
  expect(first.cargo).not.toBe(second.cargo);
  expect(first.energy).not.toBe(second.energy);
  expect(first.equipment[0]).not.toBe(second.equipment[0]);
});
