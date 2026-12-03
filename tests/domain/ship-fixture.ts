import { createShip, type Ship } from "../../src/domain/ship";

export const populatedShip = (): Ship => ({
  ...createShip("Voile", () => "ship"),
  revision: 12,
  img: "ship.webp",
  factionLabel: "Explorateurs",
  energy: { capacity: 4 },
  resources: [
    {
      id: "fuel",
      name: "Carburant",
      icon: "fa-gas-pump",
      value: 10,
      precision: 0,
      min: 0,
      showInSummary: true
    }
  ],
  equipment: [
    {
      id: "engine",
      name: "Moteur",
      typeId: "engines",
      icon: "fa-rocket",
      status: "functional",
      maxEnergy: 4,
      allocatedEnergy: 2,
      canManageEnergy: true,
      passive: { label: "Poussée", enabled: true },
      actions: [
        {
          id: "burn",
          label: "Consommer",
          kind: "consume",
          resourceCost: { resourceId: "fuel", amount: 1 }
        }
      ]
    }
  ],
  roomDefinitions: [
    {
      id: "room",
      name: "Machines",
      typeId: "engineering",
      icon: "fa-gears",
      equipmentIds: ["engine"]
    }
  ],
  crew: [
    {
      id: "crew",
      actorUuid: "Actor.crew",
      tokenUuid: "Scene.scene.Token.crew",
      kind: "npc",
      label: "Pilote"
    }
  ],
  cargo: [
    {
      id: "cargo",
      itemUuid: "Item.crate",
      nameSnapshot: "Caisse",
      quantity: 2,
      adapterData: { nested: { value: 1 } }
    }
  ],
  representations: [
    {
      id: "representation",
      sceneUuid: "Scene.scene",
      footprints: [{ regionUuid: "Scene.scene.Region.footprint", levelId: "deck" }],
      roomPlacements: [
        {
          roomId: "room",
          regionUuid: "Scene.scene.Region.room",
          levelId: "deck",
          markers: [{ equipmentId: "engine", x: 10, y: 20 }]
        }
      ]
    }
  ],
  activeRepresentationId: "representation",
  incidents: [
    { id: "incident", roomId: "room", typeId: "fire", icon: "fa-fire", visibility: "hidden" }
  ],
  disclosures: [{ id: "disclosure", userIds: ["user"], fields: ["name"] }]
});
