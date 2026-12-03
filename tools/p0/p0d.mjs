import { open, login } from "./fvtt.mjs";
const browser = await open();
const results = {};
try {
  const gm = await login(browser, "Gamemaster");
  results.observations = await gm.evaluate(async () => {
    const scene = await Scene.create({
      name: "P0-D niveaux",
      width: 2000,
      height: 1500,
      grid: { size: 100 }
    });
    const levels = await scene.createEmbeddedDocuments("Level", [
      { name: "Bas", elevation: { bottom: 0, top: 10 } },
      { name: "Haut", elevation: { bottom: 10, top: 20 } }
    ]);
    const regions = await scene.createEmbeddedDocuments(
      "Region",
      levels.map((level) => ({
        name: `Salle ${level.name}`,
        levels: [level.id],
        shapes: [{ type: "rectangle", x: 200, y: 200, width: 600, height: 400 }],
        flags: { "nexus-ship-command": { room: { kind: "energy" } } }
      }))
    );
    await scene.view();
    const [token] = await scene.createEmbeddedDocuments("Token", [
      { name: "P0-D token", x: 300, y: 300, level: levels[0].id, elevation: 0 }
    ]);
    const capture = () => ({
      level: token.level,
      elevation: token.elevation,
      room: game.modules.get("nexus-ship-command").api.__p0.presence.roomOfToken(token),
      native: [...token.regions].map((r) => r.id)
    });
    const low = capture();
    await token.update({ level: levels[1].id });
    const levelOnly = capture();
    await token.update({ level: levels[1].id, elevation: 10 });
    const high = capture();
    await token.update({ level: levels[0].id, elevation: 0 });
    const back = capture();
    await game.scenes.getName("Pont principal").view();
    return {
      scene: scene.id,
      levels: levels.map((l) => ({ id: l.id, name: l.name, elevation: l.elevation })),
      regions: regions.map((r) => ({ id: r.id, levels: [...r.levels] })),
      low,
      levelOnly,
      high,
      back,
      checks: {
        low:
          low.room.roomId === regions[0].id &&
          low.native.includes(regions[0].id) &&
          !low.native.includes(regions[1].id),
        high:
          high.room.roomId === regions[1].id &&
          high.native.includes(regions[1].id) &&
          !high.native.includes(regions[0].id),
        back: back.room.roomId === regions[0].id
      }
    };
  });
} catch (error) {
  results.error = error.message;
  process.exitCode = 1;
} finally {
  console.log(JSON.stringify(results, null, 2));
  await browser.close();
}
