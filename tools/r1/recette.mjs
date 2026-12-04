import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { login, open } from "../p0/fvtt.mjs";

const MOD = "nexus-ship-command";
const NAME = "Odyssée";
const DESCRIPTION = "Cartographie des routes du Voile.";
const CUSTOM = "Cartographie";
const MANAGER = "#nsc-ship-manager";
const TOOL = '#scene-controls [data-tool="nscShipManager"]';
const IMAGE = new URL("../../docs/img/r1-ship-sheet.png", import.meta.url);
const results = {};
const browser = await open();

async function submitDialog(page, fields) {
  const dialog = page.locator("dialog[open]");
  for (const [name, value] of Object.entries(fields))
    await dialog.locator(`input[name="${name}"]`).fill(value);
  await dialog.locator('button[data-action="ok"], button[type="submit"]').first().click();
  await dialog.waitFor({ state: "hidden" });
}

async function change(field, value) {
  await field.fill(value);
  await field.press("Tab");
}

async function waitForRevision(page, id, revision) {
  await page.waitForFunction(
    ([mod, shipId, expected]) =>
      game.journal.some((doc) => {
        const ship = doc.flags[mod]?.ship;
        return ship?.id === shipId && ship.revision === expected;
      }),
    [MOD, id, revision]
  );
}

async function removeInTwoClicks(button, row) {
  await button.click();
  assert.equal(await row.count(), 1);
  await button.locator(".fa-check").waitFor();
  await button.click();
  await row.waitFor({ state: "detached" });
}

try {
  let gm = await login(browser, "Gamemaster", { deviceScaleFactor: 2 });
  const itemUuid = await gm.evaluate(async (mod) => {
    if (game.world.id !== "ship-command-test") throw new Error("Monde de recette requis");
    for (const doc of game.journal.filter((entry) => entry.flags[mod]?.ship)) await doc.delete();
    const name = "Médikit de recette R1";
    const item =
      game.items.getName(name) ??
      (await Item.create({
        name,
        type: "object",
        system: { description: "<p><strong>Pansements</strong> stériles</p>" }
      }));
    return item.uuid;
  }, MOD);

  await gm.locator(TOOL).click();
  const manager = gm.locator(MANAGER);
  await manager.locator('[data-action="create"]').click();
  await submitDialog(gm, { name: NAME });
  let sheet = gm.locator('.nsc-ship-sheet[id^="nsc-ship-sheet-"]');
  await sheet.waitFor();
  const id = (await sheet.getAttribute("id")).replace("nsc-ship-sheet-", "");
  const getShip = (page) =>
    page.evaluate(
      ([mod, shipId]) =>
        game.journal.find((entry) => entry.flags[mod]?.ship?.id === shipId).flags[mod].ship,
      [MOD, id]
    );
  const initial = await getShip(gm);
  assert.equal(initial.equipment.length, 16);
  assert.equal(await sheet.locator("[data-station-id]").count(), 16);
  assert.equal(await sheet.locator('[data-field="capacity"]').inputValue(), "10");
  assert.equal(
    await sheet.locator('[data-action="toggleLock"]').getAttribute("aria-pressed"),
    "true"
  );
  assert.equal(await sheet.locator(".nsc-sheet__footer .nsc-primary").isDisabled(), true);
  results.creation = true;

  let revision = initial.revision;
  const saved = () => waitForRevision(gm, id, ++revision);
  await change(sheet.locator('[data-field="description"]'), DESCRIPTION);
  await saved();
  assert.equal((await getShip(gm)).description, DESCRIPTION);
  results.description = true;

  const cargo = sheet.locator('[data-disclosure="cargo"]');
  const row = cargo.locator("[data-cargo-id]");
  const dropItem = async () => {
    const transfer = await gm.evaluateHandle((uuid) => {
      const data = new DataTransfer();
      data.setData("text/plain", JSON.stringify({ type: "Item", uuid }));
      return data;
    }, itemUuid);
    try {
      await cargo.dispatchEvent("drop", { dataTransfer: transfer });
      await saved();
    } finally {
      await transfer.dispose();
    }
  };
  await dropItem();
  await row.locator("summary").click();
  assert.equal(await row.locator(".nsc-cargo-description").innerText(), "Pansements stériles");
  const quantity = (amount) =>
    row.locator(".nsc-quantity").getByText(String(amount), { exact: true }).waitFor();
  await dropItem();
  await quantity(2);
  assert.equal(await row.locator(".nsc-cargo-description").isVisible(), true);
  await row.locator('[data-action="adjustCargo"][data-delta="1"]').click();
  await saved();
  await quantity(3);
  await row.locator('[data-action="adjustCargo"][data-delta="-1"]').click();
  await saved();
  await quantity(2);
  await removeInTwoClicks(row.locator('[data-action="removeCargo"]'), row);
  await saved();
  assert.equal((await getShip(gm)).cargo.length, 0);
  await dropItem();
  results.inventaire = true;

  const energyRow = (type) => sheet.locator(`[data-energy-id][data-type-id="${type}"]`);
  const energyButton = (type, delta) => energyRow(type).locator(`[data-delta="${delta}"]`);
  for (const [type, units] of [
    ["shields", 4],
    ["reactor", 3],
    ["weapons", 3]
  ]) {
    for (let amount = 1; amount <= units; amount++) {
      await energyButton(type, 1).click();
      await saved();
      await energyRow(type).locator(`[role="meter"][aria-valuenow="${amount}"]`).waitFor();
    }
  }
  assert.equal(await energyButton("weapons", 1).isDisabled(), true);
  assert.match(await sheet.locator("[data-energy-free]").innerText(), /0\s*\/\s*10/);
  await energyButton("shields", -1).click();
  await saved();
  await energyRow("shields").locator('[role="meter"][aria-valuenow="3"]').waitFor();
  assert.equal(await energyButton("weapons", 1).isEnabled(), true);
  await change(sheet.locator('[data-field="capacity"]'), "12");
  await saved();
  results.energie = true;

  const stations = sheet.locator('[data-disclosure="stations"]');
  await stations.locator(":scope > summary").click();
  await stations.locator('select[name="station"]').selectOption("custom");
  await sheet.locator('[data-action="addStation"]').click();
  await submitDialog(gm, { name: CUSTOM, icon: "fa-solid fa-map", maxEnergy: "2" });
  await saved();
  await stations.locator('[data-station-id][data-type-id="custom"]').waitFor();
  const piloting = stations.locator('[data-station-id][data-type-id="piloting"]');
  await removeInTwoClicks(piloting.locator('[data-action="removeStation"]'), piloting);
  await saved();
  assert.equal(await stations.getAttribute("open"), "");
  results.postes = true;

  const before = await getShip(gm);
  await gm.context().close();
  gm = await login(browser, "Gamemaster", { deviceScaleFactor: 2 });
  await gm.locator(TOOL).click();
  await gm.locator(MANAGER).getByRole("button", { name: NAME }).click();
  sheet = gm.locator(`#nsc-ship-sheet-${id}`);
  await sheet.waitFor();
  const after = await getShip(gm);
  assert.deepEqual(after, before);
  assert.equal(after.energy.capacity, 12);
  assert.equal(after.energy.locked, true);
  assert.equal(after.description, DESCRIPTION);
  assert.equal(after.cargo[0].quantity, 1);
  assert.deepEqual(
    after.equipment
      .filter((station) => station.allocatedEnergy)
      .map((station) => station.allocatedEnergy),
    [3, 3, 3]
  );
  assert.equal(
    after.equipment.some((station) => station.typeId === "piloting"),
    false
  );
  assert.equal(after.equipment.find((station) => station.typeId === "custom")?.name, CUSTOM);
  results.persistance = true;

  await mkdir(new URL(".", IMAGE), { recursive: true });
  await gm.evaluate(() =>
    document.querySelectorAll("#notifications li").forEach((li) => li.remove())
  );
  await sheet.screenshot({ path: fileURLToPath(IMAGE) });
  results.capture = "docs/img/r1-ship-sheet.png";
  await gm.context().close();

  const player = await login(browser, "Joueur1");
  const visible = await player.evaluate((mod) => {
    game.modules.get(mod).api.openShipManager();
    return !!ui.controls.controls.tokens?.tools?.nscShipManager?.visible;
  }, MOD);
  assert.equal(visible, false);
  assert.equal(await player.locator(TOOL).isVisible(), false);
  assert.equal(await player.locator(`${MANAGER}, .nsc-ship-sheet`).count(), 0);
  results.joueur = true;
} catch (error) {
  results.erreur = error instanceof Error ? error.message : String(error);
  process.exitCode = 1;
} finally {
  await browser.close();
  console.log(JSON.stringify(results, null, 2));
}
