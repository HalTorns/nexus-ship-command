import { describe, expect, it } from "vitest";
import { applyCommand, parseCommand, type CommandAction } from "../../src/domain/commands";
import { validateShip } from "../../src/domain/invariants";
import { createShip, type Ship } from "../../src/domain/ship";
import { populatedShip } from "./ship-fixture";

const run = (ship: Ship, ...commands: CommandAction[]) =>
  commands.reduce((current, command) => {
    const result = applyCommand(current, command);
    if (!result.ok) throw new Error(result.error.code);
    expect(validateShip(result.ship)).toEqual([]);
    return result.ship;
  }, ship);
const refuse = (ship: Ship, command: CommandAction) => {
  const result = applyCommand(ship, command);
  return result.ok ? "ok" : result.error.code;
};

const built = () => {
  let sequence = 0;
  return run(
    createShip("Voile", () => `id-${++sequence}`),
    { action: "addEquipment", equipment: { id: "nav", name: "Navigation", icon: "fa-compass" } },
    { action: "addEquipment", equipment: { id: "com", name: "Comms", icon: "fa-tower-broadcast" } },
    {
      action: "addRoom",
      room: { id: "bridge", name: "Passerelle", typeId: "bridge", icon: "fa-star" }
    },
    { action: "addRoom", room: { id: "hold", name: "Soute", typeId: "hold", icon: "fa-box" } },
    { action: "setRoomEquipment", roomId: "bridge", equipmentIds: ["nav", "com"] },
    {
      action: "addRepresentation",
      representation: {
        id: "a",
        sceneUuid: "Scene.A",
        footprint: { regionUuid: "Scene.A.Region.hull" }
      }
    },
    {
      action: "placeRoom",
      representationId: "a",
      roomId: "bridge",
      regionUuid: "Scene.A.Region.b"
    },
    {
      action: "setMarker",
      representationId: "a",
      roomId: "bridge",
      equipmentId: "nav",
      x: 5,
      y: 6
    },
    { action: "setMarker", representationId: "a", roomId: "bridge", equipmentId: "com", x: 7, y: 8 }
  );
};

describe("commandes du builder", () => {
  it("séquence complète sans problème d'invariant", () => {
    const ship = built();
    expect(ship.representations[0]!.roomPlacements[0]!.markers).toHaveLength(2);
  });

  it("refuse les coordonnées de marqueur non finies", () => {
    const ship = built();
    for (const point of [
      { x: NaN, y: 6 },
      { x: 5, y: Infinity }
    ]) {
      expect(
        refuse(ship, {
          action: "setMarker",
          representationId: "a",
          roomId: "bridge",
          equipmentId: "nav",
          ...point
        })
      ).toBe("markerInvalid");
    }
  });

  it("refus typés", () => {
    const ship = built();
    expect(
      refuse(ship, { action: "addRoom", room: { id: "hold", name: "x", typeId: "t", icon: "i" } })
    ).toBe("duplicateId");
    expect(refuse(ship, { action: "removeRoom", roomId: "bridge" })).toBe("roomPlaced");
    expect(refuse(ship, { action: "removeRoom", roomId: "nope" })).toBe("roomNotFound");
    expect(
      refuse(
        {
          ...ship,
          incidents: [
            { id: "i", roomId: "hold", typeId: "fire", icon: "fa-fire", visibility: "hidden" }
          ]
        },
        { action: "removeRoom", roomId: "hold" }
      )
    ).toBe("roomHasIncidents");
    expect(
      refuse(ship, { action: "setRoomEquipment", roomId: "hold", equipmentIds: ["ghost"] })
    ).toBe("equipmentNotFound");
    expect(
      refuse(ship, {
        action: "placeRoom",
        representationId: "a",
        roomId: "bridge",
        regionUuid: "Scene.A.Region.z"
      })
    ).toBe("roomAlreadyPlaced");
    expect(
      refuse(ship, {
        action: "placeRoom",
        representationId: "a",
        roomId: "hold",
        regionUuid: "Scene.A.Region.b"
      })
    ).toBe("regionInUse");
    expect(
      refuse(ship, {
        action: "placeRoom",
        representationId: "a",
        roomId: "hold",
        regionUuid: "Scene.A.Region.h",
        levelId: "deck2"
      })
    ).toBe("footprintMissing");
    expect(
      refuse(ship, {
        action: "placeRoom",
        representationId: "x",
        roomId: "hold",
        regionUuid: "Scene.A.Region.h"
      })
    ).toBe("representationNotFound");
    expect(
      refuse(ship, {
        action: "setMarker",
        representationId: "a",
        roomId: "hold",
        equipmentId: "nav",
        x: 0,
        y: 0
      })
    ).toBe("equipmentNotInRoom");
    expect(
      refuse(ship, { action: "removeRoomPlacement", representationId: "a", roomId: "hold" })
    ).toBe("roomNotPlaced");
    expect(refuse(ship, { action: "setActiveRepresentation", representationId: "x" })).toBe(
      "representationNotFound"
    );
  });

  it("déplacer un équipement le retire de l'ancienne salle et de ses marqueurs", () => {
    const ship = run(built(), {
      action: "setRoomEquipment",
      roomId: "hold",
      equipmentIds: ["nav"]
    });
    expect(ship.roomDefinitions.find((r) => r.id === "bridge")!.equipmentIds).toEqual(["com"]);
    expect(ship.representations[0]!.roomPlacements[0]!.markers.map((m) => m.equipmentId)).toEqual([
      "com"
    ]);
  });

  it("supprimer un équipement nettoie salles et marqueurs", () => {
    const ship = run(built(), { action: "removeEquipment", equipmentId: "com" });
    expect(ship.roomDefinitions[0]!.equipmentIds).toEqual(["nav"]);
    expect(ship.representations[0]!.roomPlacements[0]!.markers).toHaveLength(1);
  });

  it("changer de représentation active ne touche qu'un champ (AC12)", () => {
    const ship = populatedShip();
    const withB = run(ship, {
      action: "addRepresentation",
      representation: {
        id: "b",
        sceneUuid: "Scene.B",
        footprint: { regionUuid: "Scene.B.Region.hull" }
      }
    });
    const active = run(withB, { action: "setActiveRepresentation", representationId: "b" });
    expect({ ...active, activeRepresentationId: withB.activeRepresentationId }).toEqual(withB);
    expect(active.resources).toEqual(ship.resources);
    const removed = run(active, { action: "removeRepresentation", representationId: "b" });
    expect(removed.activeRepresentationId).toBeNull();
  });
});

describe("parseCommand du builder", () => {
  const base = { requestId: "r1", shipId: "ship", revision: 0 };
  it("reconstruit une commande valide", () =>
    expect(
      parseCommand({
        ...base,
        action: "placeRoom",
        representationId: "a",
        roomId: "b",
        regionUuid: "Scene.A.Region.x",
        levelId: "l1"
      })
    ).toEqual({
      ...base,
      action: "placeRoom",
      representationId: "a",
      roomId: "b",
      regionUuid: "Scene.A.Region.x",
      levelId: "l1"
    }));
  it("refuse champs en trop ou mal typés", () => {
    expect(parseCommand({ ...base, action: "removeRoom", roomId: "a", extra: 1 })).toBeNull();
    expect(
      parseCommand({
        ...base,
        action: "setMarker",
        representationId: "a",
        roomId: "b",
        equipmentId: "c",
        x: "1",
        y: 2
      })
    ).toBeNull();
    expect(
      parseCommand({
        ...base,
        action: "setMarker",
        representationId: "a",
        roomId: "b",
        equipmentId: "c",
        x: Infinity,
        y: 2
      })
    ).toBeNull();
    expect(
      parseCommand({
        ...base,
        action: "addRoom",
        room: { id: "a", name: "n", typeId: "t", icon: "i", equipmentIds: ["x"] }
      })
    ).toBeNull();
    expect(
      parseCommand({
        ...base,
        action: "setRoomEquipment",
        roomId: "a",
        equipmentIds: ["ok", "pas ok"]
      })
    ).toBeNull();
  });
  it("accepte null pour désactiver", () =>
    expect(
      parseCommand({ ...base, action: "setActiveRepresentation", representationId: null })
    ).not.toBeNull());
});
