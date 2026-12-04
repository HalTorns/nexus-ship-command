import { expect, it } from "vitest";
import { stationIconPath, STATION_CATALOG } from "../../src/domain";

it("définit les 16 postes dans l'ordre d'affichage, sans téléporteur", () => {
  expect(STATION_CATALOG.map(({ id, maxEnergy }) => [id, maxEnergy])).toEqual([
    ["piloting", 0],
    ["reactor", 3],
    ["shields", 4],
    ["weapons", 4],
    ["life-support", 2],
    ["medbay", 2],
    ["veil-reader", 3],
    ["comms", 2],
    ["doors", 2],
    ["computer", 2],
    ["surveillance", 1],
    ["cargo", 0],
    ["drones", 3],
    ["cloaking", 2],
    ["power-system", 2],
    ["crew-quarters", 0]
  ]);
  expect(new Set(STATION_CATALOG.map(({ id }) => id)).size).toBe(16);
});

it("fournit le chemin PNG et une icône Font Awesome de repli pour chaque poste", () => {
  for (const { id, icon } of STATION_CATALOG) {
    expect(stationIconPath(id)).toBe(`modules/nexus-ship-command/icons/stations/${id}.png`);
    expect(icon).toMatch(/^fa-solid fa-[a-z0-9-]+$/);
  }
  expect(stationIconPath("teleporter")).toBeNull();
  expect(stationIconPath("custom")).toBeNull();
});
