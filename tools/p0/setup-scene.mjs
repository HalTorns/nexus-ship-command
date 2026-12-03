// MJ : MJ2 (second MJ), salles, tokens, vaisseau, boîtes. Idempotent à peu près (repart d'une scène propre).
import { open, login } from "./fvtt.mjs";
const b = await open();
const gm = await login(b, "Gamemaster");
console.log(
  JSON.stringify(
    await gm.evaluate(async () => {
      const P = game.modules.get("nexus-ship-command").api.__p0;
      if (!P) return "P0 absent";
      const U = foundry.CONST.USER_ROLES;
      if (!game.users.getName("MJ2")) await User.create({ name: "MJ2", role: U.GAMEMASTER });
      const scene = game.scenes.getName("Pont principal");
      await scene.deleteEmbeddedDocuments(
        "Token",
        scene.tokens.map((t) => t.id)
      );
      await scene.deleteEmbeddedDocuments(
        "Region",
        scene.regions.map((r) => r.id)
      );
      for (const j of game.journal.filter((j) => j.flags["nexus-ship-command"])) await j.delete();
      const F = (room) => ({ "nexus-ship-command": { room } });
      const [machines, soute] = await scene.createEmbeddedDocuments("Region", [
        {
          name: "Salle des machines",
          shapes: [{ type: "rectangle", x: 200, y: 200, width: 600, height: 400 }],
          flags: F({ kind: "energy" })
        },
        {
          name: "Soute (polygone)",
          shapes: [
            { type: "polygon", points: [1000, 200, 1600, 200, 1600, 700, 1300, 900, 1000, 700] }
          ],
          flags: F({ kind: "cargo" })
        }
      ]);
      const mk = async (name, x, y, extra = {}) => {
        const a = game.actors.getName(name);
        const td = await a.getTokenDocument({ x, y, ...extra });
        return (await scene.createEmbeddedDocuments("Token", [td.toObject()]))[0];
      };
      const lyra = await mk("Lyra (PJ1)", 300, 300);
      const kess = await mk("Kess (PJ2)", 1800, 1200);
      const robot = await mk("Robot (PNJ)", 1100, 300);
      const j1 = game.users.getName("Joueur1"),
        j2 = game.users.getName("Joueur2");
      const shipId = await P.storage.createShip(
        {
          name: "Sillage",
          sceneId: scene.id,
          revision: 0,
          energy: {
            capacity: 6,
            consumers: [
              { id: "engines", maxEnergy: 4, allocated: 2 },
              { id: "shields", maxEnergy: 4, allocated: 3 }
            ]
          },
          energyRooms: [machines.id],
          crew: [lyra.actor.id, kess.actor.id, robot.actor.id],
          icons: [
            { id: "engines", x: 500, y: 400, label: "Moteurs" },
            { id: "leak", x: 1300, y: 500, label: "Fuite (secret)", secret: true }
          ],
          secret: { incidents: ["Fuite de plasma en soute (SECRET)"] }
        },
        [j1.id, j2.id]
      );
      await P.storage.ensureMailbox(j1.id);
      await P.storage.ensureMailbox(j2.id);
      await scene.activate();
      return {
        shipId,
        machines: machines.id,
        soute: soute.id,
        tokens: { lyra: lyra.id, kess: kess.id, robot: robot.id },
        journal: game.journal.map((j) => [j.name, j.ownership])
      };
    }),
    null,
    1
  )
);
await b.close();
