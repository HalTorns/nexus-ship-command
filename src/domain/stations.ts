interface StationTemplate {
  id: string;
  name: string;
  icon: string;
  maxEnergy: number;
}

// Décisions HalTorns 2026-12-04 : Réacteur = moteurs ; Communication = capteurs + comms ;
// Informatique = informatique + piratage ; Système électrique remplace la batterie de secours.
export const STATION_CATALOG: readonly StationTemplate[] = [
  { id: "piloting", name: "Pilotage", icon: "fa-solid fa-compass", maxEnergy: 0 },
  { id: "reactor", name: "Réacteur", icon: "fa-solid fa-rocket", maxEnergy: 3 },
  { id: "shields", name: "Boucliers", icon: "fa-solid fa-shield", maxEnergy: 4 },
  { id: "weapons", name: "Armement", icon: "fa-solid fa-crosshairs", maxEnergy: 4 },
  { id: "life-support", name: "Support vital", icon: "fa-solid fa-lungs", maxEnergy: 2 },
  { id: "medbay", name: "Infirmerie", icon: "fa-solid fa-kit-medical", maxEnergy: 2 },
  { id: "veil-reader", name: "Lecteur du Voile", icon: "fa-solid fa-eye", maxEnergy: 3 },
  { id: "comms", name: "Communication", icon: "fa-solid fa-satellite-dish", maxEnergy: 2 },
  { id: "doors", name: "Contrôle des portes", icon: "fa-solid fa-door-closed", maxEnergy: 2 },
  { id: "computer", name: "Informatique", icon: "fa-solid fa-laptop-code", maxEnergy: 2 },
  { id: "surveillance", name: "Surveillance", icon: "fa-solid fa-video", maxEnergy: 1 },
  { id: "cargo", name: "Soute", icon: "fa-solid fa-boxes-stacked", maxEnergy: 0 },
  { id: "drones", name: "Drones", icon: "fa-solid fa-robot", maxEnergy: 3 },
  { id: "cloaking", name: "Camouflage", icon: "fa-solid fa-user-secret", maxEnergy: 2 },
  { id: "power-system", name: "Système électrique", icon: "fa-solid fa-bolt", maxEnergy: 2 },
  { id: "crew-quarters", name: "Quartiers d'équipage", icon: "fa-solid fa-bed", maxEnergy: 0 }
];

export const findStationTemplate = (typeId: string): StationTemplate | undefined =>
  STATION_CATALOG.find(({ id }) => id === typeId);

export const stationIconPath = (typeId: string): string | null =>
  findStationTemplate(typeId) ? `modules/nexus-ship-command/icons/stations/${typeId}.png` : null;
