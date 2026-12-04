import { describe, expect, it } from "vitest";
import { applyCommand, parseCommand, type CommandAction } from "../../src/domain/commands";
import { createShip } from "../../src/domain/ship";
import { populatedShip } from "./ship-fixture";

let n = 0;
const ship = () => createShip("Sillage", () => `id${++n}`);

describe("commands", () => {
  it("renomme et règle la capacité d'énergie sans muter l'original", () => {
    const s = ship();
    const r = applyCommand(s, { action: "rename", name: "Aube" });
    expect(r.ok && r.ship.name).toBe("Aube");
    expect(s.name).toBe("Sillage");
    expect(applyCommand(s, { action: "setEnergyCapacity", capacity: 8 }).ok).toBe(true);
    expect(applyCommand(s, { action: "setEnergyCapacity", capacity: -1 }).ok).toBe(false);
  });

  it("parseCommand refuse action inconnue et champs manquants, garde l'enveloppe", () => {
    const base = { requestId: "r1", shipId: "S1", revision: 0 };
    expect(parseCommand({ ...base, action: "rename", name: "Aube", userId: "forgé" })).toBeNull();
    expect(parseCommand({ ...base, action: "drop" })).toBeNull();
    expect(parseCommand({ ...base, action: "rename" })).toBeNull();
    expect(parseCommand({ action: "rename", name: "x" })).toBeNull();
  });

  it.each<CommandAction>([
    { action: "rename", name: "Aube" },
    { action: "setImage", img: "ship.webp" },
    { action: "setFaction", factionLabel: "Explorateurs" },
    { action: "addResource", resource: populatedShip().resources[0] },
    { action: "renameResource", resourceId: "fuel", name: "Fuel" },
    { action: "moveResource", resourceId: "fuel", toIndex: 0 },
    { action: "updateResource", resourceId: "fuel", update: { value: 3 } },
    { action: "removeResource", resourceId: "fuel" },
    { action: "setEnergyCapacity", capacity: Number.MAX_SAFE_INTEGER }
  ])("accepte %j et refuse les champs supplémentaires", (command) => {
    const raw = { requestId: "r1", shipId: "ship", revision: 12, ...command };
    expect(parseCommand(raw)).toEqual(raw);
    expect(parseCommand({ ...raw, extra: true })).toBeNull();
  });

  it("updateResource : null retire une borne", () => {
    const base = { requestId: "r2", shipId: "S1", revision: 0, resourceId: "res1" };
    const c = parseCommand({ ...base, action: "updateResource", update: { max: null, value: 3 } });
    expect(c).toMatchObject({ action: "updateResource", update: { value: 3 } });
    expect(c && "update" in c && "max" in c.update && c.update.max).toBeUndefined();
  });
});
