import { SHIP_SCHEMA_VERSION, type Ship } from "../../src/domain/ship";

export const legacyShip = () => ({
  id: "ship",
  name: "Voile",
  schemaVersion: 1,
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
      adapterData: { name: "Caisse", type: "gear", system: { quantity: 2 } }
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

export const shipV2 = () => {
  const ship = legacyShip();
  return {
    ...ship,
    schemaVersion: 2,
    description: "Vaisseau d'exploration",
    energy: { ...ship.energy, locked: false },
    equipment: ship.equipment.map((equipment) => ({ ...equipment, radius: 2 })),
    cargo: ship.cargo.map((line) => ({
      ...line,
      descriptionSnapshot: "Contient des pièces détachées"
    }))
  };
};

export const populatedShip = (): Ship => ({
  id: "ship",
  name: "Voile",
  schemaVersion: SHIP_SCHEMA_VERSION,
  revision: 12,
  description: "Vaisseau d'exploration",
  img: "ship.webp",
  visible: true,
  energy: { capacity: 4, locked: false },
  equipment: [
    {
      id: "engine",
      name: "Moteur",
      typeId: "engines",
      icon: "fa-rocket",
      maxEnergy: 4,
      allocatedEnergy: 2
    }
  ],
  cargo: [
    {
      id: "cargo",
      itemUuid: "Item.crate",
      nameSnapshot: "Caisse",
      descriptionSnapshot: "Contient des pièces détachées",
      quantity: 2,
      itemData: { name: "Caisse", type: "gear", system: { quantity: 2 } }
    }
  ]
});
