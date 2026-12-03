import { open, login } from "./fvtt.mjs";

const browser = await open();
const results = { cases: {} };
try {
  const gm = await login(browser, "Gamemaster");
  const player = await login(browser, "Joueur1");
  const fixture = await gm.evaluate(async () => {
    const scene = game.scenes.getName("Pont principal");
    await scene.activate();
    const definitions = [
      {
        name: "Salle des machines",
        shapes: [{ type: "rectangle", x: 200, y: 200, width: 600, height: 400 }]
      },
      {
        name: "Soute (polygone)",
        shapes: [
          { type: "polygon", points: [1000, 200, 1600, 200, 1600, 700, 1300, 900, 1000, 700] }
        ]
      }
    ];
    for (const data of definitions) {
      const region = scene.regions.getName(data.name);
      if (region) await region.update(data);
      else
        await scene.createEmbeddedDocuments("Region", [
          { ...data, flags: { "nexus-ship-command": { room: { kind: "energy" } } } }
        ]);
    }
    const actor = game.actors.getName("Lyra (PJ1)");
    const source = (
      await actor.getTokenDocument({ name: "P0-B probe", x: 1800, y: 1000 })
    ).toObject();
    const [token] = await scene.createEmbeddedDocuments("Token", [source]);
    return {
      scene: scene.id,
      token: token.id,
      room: scene.regions.getName("Salle des machines").id
    };
  });
  for (const page of [gm, player]) {
    await page.waitForFunction(() => canvas.ready);
    await page.evaluate(() => {
      globalThis.p0Hooks = [];
      for (const hook of [
        "createToken",
        "updateToken",
        "deleteToken",
        "createRegion",
        "updateRegion",
        "deleteRegion"
      ]) {
        Hooks.on(hook, (doc, change) =>
          globalThis.p0Hooks.push({ hook, name: doc.name, keys: Object.keys(change ?? {}) })
        );
      }
    });
  }
  const snapshot = (page) =>
    page.evaluate(({ scene, token }) => {
      const t = game.scenes.get(scene).tokens.get(token);
      return {
        x: t._source.x,
        y: t._source.y,
        room: game.modules.get("nexus-ship-command").api.__p0.presence.roomOfToken(t),
        native: [...t.regions].map((r) => r.id),
        sourceRegions: t._source._regions
      };
    }, fixture);
  const move = async (label, update) => {
    await gm.evaluate(
      async ({ fixture, update }) =>
        game.scenes.get(fixture.scene).tokens.get(fixture.token).update(update),
      { fixture, update }
    );
    await player.waitForTimeout(600);
    results.cases[label] = { gm: await snapshot(gm), player: await snapshot(player) };
  };
  await move("dragUpdate", { x: 300, y: 300 });
  await move("teleportPolygon", { x: 1200, y: 400 });
  await move("centerOnBorder", { x: 750, y: 300 });
  const adjacent = await gm.evaluate(async ({ scene }) => {
    const [r] = await game.scenes.get(scene).createEmbeddedDocuments("Region", [
      {
        name: "P0-B adjacent",
        shapes: [{ type: "rectangle", x: 800, y: 200, width: 200, height: 400 }],
        flags: { "nexus-ship-command": { room: { kind: "cargo" } } }
      }
    ]);
    await r.update({ name: "P0-B adjacent updated" });
    return r.id;
  }, fixture);
  await move("largeAcrossRooms", { x: 650, y: 300, width: 2, height: 2 });
  await player.reload();
  await player.waitForFunction(() => game.ready && canvas.ready);
  results.afterReload = await snapshot(player);
  await move("outside", { x: 1800, y: 1000, width: 1, height: 1 });
  results.forgery = await player.evaluate(async ({ scene, token, room }) => {
    try {
      await game.scenes
        .get(scene)
        .tokens.get(token)
        .update({ _regions: [room] });
      return { accepted: true };
    } catch (error) {
      return { accepted: false, error: error.message };
    }
  }, fixture);
  await gm.waitForTimeout(500);
  results.forgery.gm = await snapshot(gm);
  results.forgery.player = await snapshot(player);
  await gm.evaluate(
    async ({ fixture, adjacent }) => {
      const scene = game.scenes.get(fixture.scene);
      const [probe] = await scene.createEmbeddedDocuments("Token", [
        { name: "P0-B lifecycle", x: 1800, y: 1200 }
      ]);
      await probe.delete();
      await scene.tokens.get(fixture.token).delete();
      await scene.regions.get(adjacent).delete();
    },
    { fixture, adjacent }
  );
  results.hooks = await gm.evaluate(() => globalThis.p0Hooks);
  results.checks = {
    dragInRoom: results.cases.dragUpdate.gm.room.roomId === fixture.room,
    secondClientMatches: Object.values(results.cases).every(
      (c) => JSON.stringify(c.gm) === JSON.stringify(c.player)
    ),
    reloadMatches:
      JSON.stringify(results.afterReload) === JSON.stringify(results.cases.largeAcrossRooms.gm),
    forgeryCannotFoolRoom:
      results.forgery.gm.room.kind === "none" && results.forgery.player.room.kind === "none"
  };
} catch (error) {
  results.error = error.message;
  process.exitCode = 1;
} finally {
  console.log(JSON.stringify(results, null, 2));
  await browser.close();
}
