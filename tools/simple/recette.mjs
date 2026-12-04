import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { login, open } from "../p0/fvtt.mjs";

const MODULE = "nexus-ship-command";
const ITEM = "Caisse de rations";
const SHIP = "Odyssée";
const IMAGE = "nexus-ship-command/vaisseau-exemple.png";
const screenshots = new URL("../../docs/img/", import.meta.url);
const fab = (page) => page.locator("button.nsc-fab");
const consoleOf = (page) => page.locator("#nsc-ship-console");
const action = (page, name) => consoleOf(page).locator(`[data-action="${name}"]`);
// Le bandeau « accélération matérielle » du navigateur de test ne doit pas intercepter les clics.
const ignoreBanners = (page) =>
  page.addStyleTag({
    content: "#notifications, #notifications * { pointer-events: none !important; }"
  });
const shield = (page, delta) =>
  consoleOf(page).locator(`[data-type-id="shields"] [data-delta="${delta}"]`);

async function prepareWorld(gm) {
  await gm.evaluate(
    async ({ moduleId, itemName }) => {
      if (game.world.id !== "ship-command-test") throw new Error("Monde de recette incorrect");
      const player = game.users.find((user) => user.name === "Joueur1");
      if (!player) throw new Error("Joueur1 introuvable");
      for (const journal of game.journal.contents) {
        if (journal.getFlag(moduleId, "ship")) await journal.delete();
      }

      const character =
        player.character ??
        (await Actor.create({
          name: "Personnage de Joueur1",
          type: "character",
          ownership: { [player.id]: 3 }
        }));
      if (!character) throw new Error("Création du personnage impossible");
      if (!character.testUserPermission(player, "OWNER"))
        await character.update({ [`ownership.${player.id}`]: 3 });
      if (player.character?.id !== character.id) await player.update({ character: character.id });

      const [item, ...duplicates] = character.items.filter(
        (entry) => entry.type === "object" && entry.name === itemName
      );
      if (duplicates.length)
        await character.deleteEmbeddedDocuments(
          "Item",
          duplicates.map((entry) => entry.id)
        );
      if (item) await item.update({ "system.quantity": 3 });
      else
        await character.createEmbeddedDocuments("Item", [
          { type: "object", name: itemName, system: { quantity: 3 } }
        ]);
    },
    { moduleId: MODULE, itemName: ITEM }
  );
}

async function waitForShip(page, expected) {
  await page.waitForFunction(
    ({ moduleId, name, expected }) => {
      const ship = game.journal.contents
        .map((doc) => doc.getFlag(moduleId, "ship"))
        .find((ship) => ship?.name === name);
      if (!ship) return false;
      return Object.entries(expected).every(
        ([key, value]) => foundry.utils.getProperty(ship, key) === value
      );
    },
    { moduleId: MODULE, name: SHIP, expected }
  );
}

async function capture(page, name) {
  // Bandeaux (accélération matérielle…) et infobulles masqueraient la console.
  await page.evaluate(() => {
    document.querySelectorAll("#notifications li, #tooltip").forEach((el) => el.remove());
    game.tooltip?.deactivate?.();
  });
  await page.mouse.move(0, 0);
  await consoleOf(page).screenshot({ path: fileURLToPath(new URL(name, screenshots)) });
}

async function unavailable(player) {
  await consoleOf(player).getByText("Indisponible", { exact: true }).waitFor();
  assert.equal(await action(player, "selectShip").count(), 0);
  assert.equal(await consoleOf(player).locator("[data-cargo-drop]").count(), 0);
}

async function createShip(gm) {
  await fab(gm).click();
  await action(gm, "toggleEdit").click();
  await action(gm, "createShip").click();
  const dialog = gm.getByRole("dialog").filter({ has: gm.locator('input[name="name"]') });
  await dialog.locator('input[name="name"]').fill(SHIP);
  await dialog.getByRole("button", { name: "Créer", exact: true }).click();
  await action(gm, "selectShip").filter({ hasText: SHIP }).waitFor();

  const image = await gm.evaluate(
    async ({ moduleId, name, img }) => {
      const ship = game.journal.contents
        .map((doc) => doc.getFlag(moduleId, "ship"))
        .find((ship) => ship?.name === name);
      const { commandService } = await import(`/modules/${moduleId}/main.js`);
      const reply = await commandService.execute({
        action: "setImage",
        img,
        requestId: foundry.utils.randomID(),
        shipId: ship.id,
        revision: ship.revision
      });
      if (!reply.ok) throw new Error(reply.reason);
      return img;
    },
    { moduleId: MODULE, name: SHIP, img: IMAGE }
  );
  const capacity = consoleOf(gm).locator('[data-field="capacity"]');
  await capacity.fill("11");
  await capacity.press("Tab");
  await waitForShip(gm, { "energy.capacity": 11 });
  await capacity.fill("10");
  await capacity.press("Tab");
  await waitForShip(gm, { "energy.capacity": 10 });
  await consoleOf(gm).getByRole("switch", { name: "Visible par les joueurs" }).check();
  await waitForShip(gm, { visible: true });
  await action(gm, "toggleLock").click();
  await waitForShip(gm, { "energy.locked": false });
  await gm.waitForFunction((image) => {
    const portrait = document.querySelector(
      '#nsc-ship-console [aria-pressed="true"] .nsc-tab-image img'
    );
    return portrait?.getAttribute("src") === image && portrait.naturalWidth > 0;
  }, image);
}

async function waitForRations(player, inventory, cargo) {
  await player.waitForFunction(
    ({ moduleId, itemName, inventory, cargo }) => {
      const items = game.user.character.items.filter((item) => item.name === itemName);
      const stock = items.reduce((total, item) => total + item.system.quantity, 0);
      const row = [...document.querySelectorAll("#nsc-ship-console [data-cargo-id]")].find(
        (row) => row.querySelector("summary")?.textContent.trim() === itemName
      );
      const ship = game.journal.contents
        .map((doc) => doc.getFlag(moduleId, "ship"))
        .find((ship) => ship?.visible);
      return (
        stock === inventory &&
        ship?.cargo.find((line) => line.nameSnapshot === itemName)?.quantity === cargo &&
        row?.querySelector(".nsc-quantity")?.textContent.trim() === String(cargo)
      );
    },
    { moduleId: MODULE, itemName: ITEM, inventory, cargo }
  );
}

async function transferRations(player) {
  const cargo = consoleOf(player).locator("[data-cargo-drop]");
  if ((await cargo.getAttribute("data-open")) === null)
    await cargo.locator(".nsc-cargo-heading").click();
  const drop = cargo.locator(".nsc-dropzone");
  await drop.scrollIntoViewIfNeeded();

  await player.evaluate(async () => {
    const sheet = game.user.character.sheet;
    await sheet.render({ force: true, position: { left: 8, top: 72, width: 650, height: 740 } });
  });
  const inventory = player.locator(".nexus-inventory");
  const toggle = inventory.locator(".nexus-inventory__toggle");
  await toggle.waitFor();
  if ((await toggle.getAttribute("aria-expanded")) === "false") await toggle.click();
  const item = inventory.locator(".nexus-inventory__row").filter({ hasText: ITEM });
  const dropBox = await drop.boundingBox();
  assert.ok(dropBox);
  await item.dragTo(drop, { targetPosition: { x: dropBox.width - 24, y: dropBox.height / 2 } });
  const quantity = player.locator('input[name="quantity"]');
  await quantity.waitFor();
  assert.equal(await quantity.inputValue(), "3");
  await quantity.fill("2");
  await player.getByRole("button", { name: "Transférer", exact: true }).click();
  await waitForRations(player, 1, 2);
  await player.evaluate(() => game.user.character.sheet.close());
  await action(player, "retrieveCargo").click();
  await waitForRations(player, 2, 1);
}

async function createCargoItem(page, name, quantity) {
  await action(page, "createCargo").click();
  const dialog = page.locator(".application.dialog").filter({ hasText: "Créer un objet" }).last();
  await dialog.locator('input[name="name"]').fill(name);
  await dialog.locator('input[name="quantity"]').fill(String(quantity));
  await dialog.locator('textarea[name="description"]').fill("Créé depuis la console");
  await dialog.locator('button[data-action="ok"]').click();
  const row = consoleOf(page)
    .locator("[data-cargo-drop][data-open] .nsc-cargo-row")
    .filter({ hasText: name });
  await row.waitFor();
  assert.equal((await row.locator(".nsc-quantity").textContent())?.trim(), String(quantity));
  assert.equal((await row.locator('[data-action="retrieveCargo"]').count()) <= 1, true);
}

async function testButtonPosition(player) {
  await consoleOf(player).locator('header.window-header [data-action="close"]').click();
  await consoleOf(player).waitFor({ state: "hidden" });
  const before = await fab(player).boundingBox();
  assert.ok(before);
  const center = { x: before.x + before.width / 2, y: before.y + before.height / 2 };
  await player.mouse.move(center.x, center.y);
  await player.mouse.down();
  await player.mouse.move(center.x + 120, center.y + 60, { steps: 10 });
  await player.mouse.up();
  assert.equal(await consoleOf(player).isVisible(), false);
  const after = await fab(player).boundingBox();
  assert.ok(after && (after.x !== before.x || after.y !== before.y));
  await player.waitForFunction(
    ({ moduleId, left, top }) => {
      const saved = game.settings.get(moduleId, "buttonPosition")[game.user.id];
      return saved?.left === left && saved?.top === top;
    },
    { moduleId: MODULE, left: after.x, top: after.y }
  );
  await player.reload();
  await ignoreBanners(player);
  await fab(player).waitFor();
  const restored = await fab(player).boundingBox();
  assert.equal(restored?.x, after.x);
  assert.equal(restored?.y, after.y);
  return { left: after.x, top: after.y };
}

let browser;
let result;
try {
  await mkdir(screenshots, { recursive: true });
  browser = await open();
  const gm = await login(browser, "Gamemaster", { deviceScaleFactor: 2 });
  await ignoreBanners(gm);
  await prepareWorld(gm);
  const player = await login(browser, "Joueur1", { deviceScaleFactor: 2 });
  await ignoreBanners(player);
  await fab(player).click();
  await unavailable(player);
  await createShip(gm);
  await consoleOf(gm).locator('[data-field="stationName"]').first().waitFor();
  assert.equal(await action(gm, "adjustEnergy").count(), 0);
  await action(gm, "addStation").scrollIntoViewIfNeeded();
  await capture(gm, "console-mj-edition.png");

  await player.reload();
  await ignoreBanners(player);
  await fab(player).click();
  await action(player, "selectShip").filter({ hasText: SHIP }).waitFor();
  assert.equal(await action(player, "selectShip").count(), 1);
  for (const amount of [1, 2]) {
    await shield(player, 1).click();
    await consoleOf(player)
      .locator(`[data-type-id="shields"] [aria-valuenow="${amount}"]`)
      .waitFor();
  }
  await transferRations(player);
  await createCargoItem(player, "Médikit", 2);
  await capture(player, "console-joueur.png");

  await action(gm, "toggleLock").click();
  await shield(player, -1).and(player.locator(":disabled")).waitFor();
  await shield(player, 1).and(player.locator(":disabled")).waitFor();
  const buttonPosition = await testButtonPosition(player);
  await fab(player).click();
  await action(player, "selectShip").filter({ hasText: SHIP }).waitFor();
  await consoleOf(player).locator("[data-cargo-drop][data-open] .nsc-dropzone").waitFor();
  await consoleOf(gm).getByRole("switch", { name: "Visible par les joueurs" }).uncheck();
  await unavailable(player);
  await capture(player, "console-indisponible.png");
  await createCargoItem(gm, "Pièces détachées", 5);
  await action(gm, "toggleEdit").click();
  await action(gm, "adjustEnergy").first().waitFor();
  await consoleOf(gm)
    .locator(".nsc-console__body")
    .evaluate((el) => (el.scrollTop = 0));
  await capture(gm, "console-mj.png");
  result = { ok: true, shields: 2, inventory: 2, cargo: 1, created: 2, buttonPosition };
} catch (error) {
  result = { ok: false, error: error.message };
  process.exitCode = 1;
} finally {
  await browser?.close();
  console.log(JSON.stringify(result));
}
