import { describe, expect, it } from "vitest";
import { duplicateShip } from "../../src/domain/duplicate";
import { validateShip } from "../../src/domain/invariants";
import { updateResource } from "../../src/domain/resources";
import { populatedShip } from "./ship-fixture";

describe("duplicateShip", () => {
  it("AC25 remappe les références et isole toutes les données du clone", () => {
    const ship = populatedShip();
    const before = structuredClone(ship);
    let sequence = 0;
    const clone = duplicateShip(
      ship,
      { name: "Copie", keepCrew: true, keepCargo: true },
      () => `new-${++sequence}`
    );
    expect(validateShip(clone)).toEqual([]);
    expect(clone).toMatchObject({
      name: "Copie",
      revision: 0,
      description: ship.description,
      energy: { capacity: 4, locked: false },
      img: ship.img,
      factionLabel: ship.factionLabel,
      representations: [],
      activeRepresentationId: null,
      incidents: [],
      disclosures: []
    });
    const ids = [
      clone.id,
      clone.resources[0].id,
      clone.equipment[0].id,
      clone.equipment[0].actions[0].id,
      clone.roomDefinitions[0].id,
      clone.crew[0].id,
      clone.cargo[0].id
    ];
    expect(new Set(ids).size).toBe(7);
    expect(ids.every((id) => id.startsWith("new-"))).toBe(true);
    expect(clone.roomDefinitions[0].equipmentIds).toEqual([clone.equipment[0].id]);
    expect(clone.equipment[0].actions[0].resourceCost?.resourceId).toBe(clone.resources[0].id);
    expect(clone.crew[0].actorUuid).toBe(ship.crew[0].actorUuid);
    expect(clone.cargo[0].itemUuid).toBe(ship.cargo[0].itemUuid);
    expect(clone.cargo[0].descriptionSnapshot).toBe(ship.cargo[0].descriptionSnapshot);
    expect(clone.equipment[0].typeId).toBe(ship.equipment[0].typeId);
    expect(clone.equipment[0].radius).toBe(ship.equipment[0].radius);
    const changed = updateResource(clone, clone.resources[0].id, { value: 3 });
    expect(changed.ok && changed.ship.resources[0].value).toBe(3);
    clone.resources[0].value = 4;
    clone.energy.capacity = 100;
    clone.energy.locked = true;
    clone.equipment[0].radius = 3;
    clone.equipment[0].passive!.enabled = false;
    clone.equipment[0].actions[0].resourceCost!.amount = 9;
    (clone.cargo[0].adapterData!.nested as { value: number }).value = 99;
    clone.crew[0].label = "Autre";
    expect(ship).toEqual(before);
  });
  it.each([
    [false, false],
    [true, false],
    [false, true],
    [true, true]
  ])("respecte les options équipage=%s cargaison=%s", (keepCrew, keepCargo) => {
    let sequence = 0;
    const clone = duplicateShip(
      populatedShip(),
      { name: "Copie", keepCrew, keepCargo },
      () => `new-${++sequence}`
    );
    expect(clone.crew).toHaveLength(keepCrew ? 1 : 0);
    expect(clone.cargo).toHaveLength(keepCargo ? 1 : 0);
    expect(validateShip(clone)).toEqual([]);
  });
});
