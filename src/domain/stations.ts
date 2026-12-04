interface StationTemplate {
  id: string;
  name: string;
  icon: string;
  maxEnergy: number;
  kind: "consumer" | "source" | "battery";
}

export const STATION_CATALOG: readonly StationTemplate[] = [
  { id: "piloting", name: "Pilotage", icon: "fa-solid fa-compass", maxEnergy: 0, kind: "consumer" },
  { id: "reactor", name: "Réacteur", icon: "fa-solid fa-atom", maxEnergy: 0, kind: "source" },
  { id: "engines", name: "Moteurs", icon: "fa-solid fa-rocket", maxEnergy: 3, kind: "consumer" },
  { id: "shields", name: "Boucliers", icon: "fa-solid fa-shield", maxEnergy: 4, kind: "consumer" },
  {
    id: "weapons",
    name: "Armement",
    icon: "fa-solid fa-crosshairs",
    maxEnergy: 4,
    kind: "consumer"
  },
  {
    id: "life-support",
    name: "Support vital",
    icon: "fa-solid fa-lungs",
    maxEnergy: 2,
    kind: "consumer"
  },
  {
    id: "medbay",
    name: "Infirmerie",
    icon: "fa-solid fa-kit-medical",
    maxEnergy: 2,
    kind: "consumer"
  },
  {
    id: "veil-reader",
    name: "Lecteur du Voile",
    icon: "fa-solid fa-eye",
    maxEnergy: 3,
    kind: "consumer"
  },
  {
    id: "sensors",
    name: "Capteurs",
    icon: "fa-solid fa-satellite-dish",
    maxEnergy: 2,
    kind: "consumer"
  },
  {
    id: "doors",
    name: "Contrôle des portes",
    icon: "fa-solid fa-door-closed",
    maxEnergy: 2,
    kind: "consumer"
  },
  {
    id: "comms",
    name: "Communications",
    icon: "fa-solid fa-tower-broadcast",
    maxEnergy: 1,
    kind: "consumer"
  },
  {
    id: "computer",
    name: "Informatique",
    icon: "fa-solid fa-computer",
    maxEnergy: 2,
    kind: "consumer"
  },
  {
    id: "surveillance",
    name: "Surveillance",
    icon: "fa-solid fa-video",
    maxEnergy: 1,
    kind: "consumer"
  },
  { id: "cargo", name: "Soute", icon: "fa-solid fa-boxes-stacked", maxEnergy: 0, kind: "consumer" },
  { id: "drones", name: "Drones", icon: "fa-solid fa-robot", maxEnergy: 3, kind: "consumer" },
  {
    id: "cloaking",
    name: "Camouflage",
    icon: "fa-solid fa-eye-slash",
    maxEnergy: 2,
    kind: "consumer"
  },
  { id: "hacking", name: "Piratage", icon: "fa-solid fa-terminal", maxEnergy: 2, kind: "consumer" },
  {
    id: "backup-battery",
    name: "Batterie de secours",
    icon: "fa-solid fa-car-battery",
    maxEnergy: 0,
    kind: "battery"
  },
  {
    id: "crew-quarters",
    name: "Quartiers d'équipage",
    icon: "fa-solid fa-bed",
    maxEnergy: 0,
    kind: "consumer"
  }
];

export const findStationTemplate = (typeId: string): StationTemplate | undefined =>
  STATION_CATALOG.find(({ id }) => id === typeId);

export const stationIconPath = (typeId: string): string | null =>
  findStationTemplate(typeId) ? `modules/nexus-ship-command/icons/stations/${typeId}.png` : null;
