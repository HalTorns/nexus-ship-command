import { open, login } from "./fvtt.mjs";
const browser = await open();
const results = {};
let gm;
let original;
try {
  gm = await login(browser, "Gamemaster");
  const player = await login(browser, "Joueur1");
  original = await gm.evaluate(async () => {
    const scene = game.scenes.getName("Pont principal");
    const token = scene.tokens.find((t) => t.name.startsWith("Lyra"));
    const saved = { sceneId: scene.id, tokenId: token.id, x: token.x, y: token.y };
    await token.update({ x: 300, y: 300, "sight.enabled": true });
    const ship = game.journal.find(
      (j) => j.getFlag("nexus-ship-command", "ship")?.name === "Sillage"
    );
    const flags = ship.getFlag("nexus-ship-command", "ship");
    if (!flags.sceneId) await ship.update({ "flags.nexus-ship-command.ship.sceneId": scene.id });
    const projection = game.modules
      .get("nexus-ship-command")
      .api.__p0.storage.findProjection(ship.id);
    await projection.update({
      "flags.nexus-ship-command.projection.sceneId": flags.sceneId ?? scene.id
    });
    await scene.activate();
    await game.togglePause(false, { broadcast: true });
    return saved;
  });
  await player.waitForFunction((id) => canvas.ready && canvas.scene.id === id, original.sceneId);
  await player.evaluate(() => game.modules.get("nexus-ship-command").api.__p0.overlay.redraw());
  const requestId = `p0c-${Date.now()}`;
  await player.evaluate((requestId) => {
    const ship = game.journal.find((j) => j.getFlag("nexus-ship-command", "projection"));
    const projection = ship.getFlag("nexus-ship-command", "projection");
    game.modules.get("nexus-ship-command").api.__p0.storage.sendIntentSocket({
      requestId,
      action: "allocate",
      shipId: projection.shipId,
      revision: -1,
      tokenId: canvas.scene.tokens.find((t) => t.name.startsWith("Lyra")).id,
      consumerId: "engines",
      amount: 0
    });
  }, requestId);
  await player.waitForFunction(
    (id) =>
      game.modules
        .get("nexus-ship-command")
        .api.__p0.storage.replies.some((r) => r.requestId === id),
    requestId
  );
  const inspect = () =>
    player.evaluate(() => {
      const containers = canvas.interface.children.filter((c) => c.name === "nsc-overlay");
      const hasSecret = (value) =>
        /\bleak\b|Fuite \(secret\)|Fuite de plasma en soute/i.test(value);
      const pixiSecrets = [];
      const visit = (object) => {
        if (hasSecret([object.name, object.text].join(" ")))
          pixiSecrets.push({ name: object.name, text: object.text });
        for (const child of object.children ?? []) visit(child);
      };
      visit(canvas.stage);
      return {
        pixiSecrets,
        secretInDOM: hasSecret(document.body.outerHTML),
        secretInChat: game.messages.contents.some((m) => hasSecret(m.content)),
        secretInSocket: hasSecret(
          JSON.stringify(game.modules.get("nexus-ship-command").api.__p0.storage.socketLog)
        ),
        socketMessages: game.modules.get("nexus-ship-command").api.__p0.storage.socketLog.length,
        containers: containers.length,
        icons: containers.flatMap((c) =>
          c.children.map((i) => ({ name: i.name, visible: i.worldVisible, x: i.x, y: i.y }))
        ),
        clicks: [...game.modules.get("nexus-ship-command").api.__p0.overlay.clicks],
        secretInDocuments: game.journal.contents.some((j) =>
          JSON.stringify(j.toObject()).includes('"leak"')
        ),
        leakedDocuments: game.journal.contents
          .filter((j) => JSON.stringify(j.toObject()).includes('"leak"'))
          .map((j) => ({ name: j.name, ownership: j.ownership }))
      };
    });
  const screenPoint = (x, y) =>
    player.evaluate(
      ({ x, y }) => {
        const point = canvas.stage.worldTransform.apply({ x, y });
        const rect = canvas.app.view.getBoundingClientRect();
        return { x: rect.left + point.x, y: rect.top + point.y };
      },
      { x, y }
    );
  await player.evaluate(() => canvas.animatePan({ x: 700, y: 450, scale: 0.8, duration: 100 }));
  results.before = await inspect();
  let point = await screenPoint(500, 400);
  await player.mouse.click(point.x, point.y);
  results.afterClick = await inspect();
  await player.evaluate(() => canvas.animatePan({ x: 600, y: 450, scale: 1.1, duration: 100 }));
  point = await screenPoint(500, 400);
  await player.mouse.click(point.x, point.y);
  results.afterPanClick = await inspect();
  await gm.evaluate(async () =>
    canvas.scene.tokens.find((t) => t.name.startsWith("Lyra")).update({ x: 300, y: 300 })
  );
  await player.waitForTimeout(500);
  await player.evaluate(() => canvas.tokens.activate());
  point = await screenPoint(350, 350);
  await player.mouse.click(point.x, point.y);
  results.selection = await player.evaluate(() => canvas.tokens.controlled.map((t) => t.name));
  await player.waitForTimeout(600);
  const end = await screenPoint(350, 650);
  await player.mouse.move(point.x, point.y);
  await player.mouse.down();
  await player.waitForTimeout(150);
  await player.mouse.move(end.x, end.y, { steps: 15 });
  await player.waitForTimeout(300);
  await player.mouse.up();
  await player.waitForTimeout(700);
  results.drag = await player.evaluate(() => {
    const t = canvas.scene.tokens.find((t) => t.name.startsWith("Lyra"));
    return { x: t.x, y: t.y };
  });
  results.tokenVisibility = await player.evaluate(() => {
    const t = canvas.tokens.placeables.find((t) => t.name.startsWith("Lyra"));
    return {
      visible: t.visible,
      isVisible: t.isVisible,
      owner: t.isOwner,
      sight: t.document.sight.enabled
    };
  });
  const scenes = await gm.evaluate(async () => {
    const original = canvas.scene.id;
    const other =
      game.scenes.getName("P0-C retour") ??
      (await Scene.create({ name: "P0-C retour", width: 2000, height: 1500 }));
    await other.activate();
    return { original, other: other.id };
  });
  await player.waitForFunction((id) => canvas.ready && canvas.scene.id === id, scenes.other);
  results.otherScene = await inspect();
  await gm.evaluate(async (id) => game.scenes.get(id).activate(), scenes.original);
  await player.waitForFunction((id) => canvas.ready && canvas.scene.id === id, scenes.original);
  results.returned = await inspect();
  results.checks = {
    visible: results.before.icons.some((i) => i.name === "engines" && i.visible),
    clicked: results.afterClick.clicks.length === results.before.clicks.length + 1,
    clickedAfterPan: results.afterPanClick.clicks.length === results.afterClick.clicks.length + 1,
    noSecret: [
      results.before,
      results.afterClick,
      results.afterPanClick,
      results.otherScene,
      results.returned
    ].every(
      (snapshot) =>
        snapshot.pixiSecrets.length === 0 &&
        !snapshot.secretInDOM &&
        !snapshot.secretInChat &&
        !snapshot.secretInSocket
    ),
    selected: results.selection.includes("Lyra (PJ1)"),
    dragged: results.drag.x === 300 && results.drag.y === 600,
    absentOnOtherScene: results.otherScene.icons.length === 0,
    noDuplicate: results.otherScene.containers === 1 && results.returned.containers === 1
  };
} catch (error) {
  results.error = error.message;
  process.exitCode = 1;
} finally {
  if (gm && original) {
    try {
      await gm.evaluate(async (saved) => {
        const scene = game.scenes.get(saved.sceneId);
        await scene.tokens.get(saved.tokenId).update({ x: saved.x, y: saved.y });
        await scene.activate();
      }, original);
      results.restored = true;
    } catch (error) {
      results.restoreError = error.message;
      process.exitCode = 1;
    }
  }
  console.log(JSON.stringify(results, null, 2));
  await browser.close();
}
