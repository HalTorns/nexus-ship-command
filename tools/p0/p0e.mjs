import { open, login } from "./fvtt.mjs";
const browser = await open();
const results = { drops: [] };
try {
  const gm = await login(browser, "Gamemaster");
  const responses = [];
  gm.on("response", (response) => {
    if (response.url().includes("p0-cargo.hbs"))
      responses.push({ url: response.url(), status: response.status() });
  });
  const fixture = await gm.evaluate(async () => {
    const world =
      game.items.getName("Caisse de rations") ??
      (await Item.create({ name: "Caisse de rations", type: "object" }));
    const actor = game.actors.getName("Robot (PNJ)");
    const [owned] = await actor.createEmbeddedDocuments("Item", [
      { ...world.toObject(), _id: undefined, name: "P0-E rations possédées" }
    ]);
    const pack =
      game.packs.get("world.p0-cargo") ??
      (await foundry.documents.collections.CompendiumCollection.createCompendium({
        name: "p0-cargo",
        label: "P0 Cargo",
        type: "Item"
      }));
    await pack.configure({ locked: false });
    const packed = await pack.importDocument(world);
    const ship = game.journal.getName("NSC · Sillage");
    const sources = [world, owned, packed];
    const uuids = sources.map((item) => item.uuid);
    const oldCargo = ship.getFlag("nexus-ship-command", "cargo") ?? [];
    await ship.setFlag(
      "nexus-ship-command",
      "cargo",
      oldCargo.filter((c) => !uuids.includes(c.uuid))
    );
    globalThis.p0Cargo = new (game.modules.get("nexus-ship-command").api.__p0.cargo.CargoWindow)(
      ship
    );
    await globalThis.p0Cargo.render(true);
    return { uuids, originals: sources.map((item) => item.toObject()), ship: ship.id };
  });
  await gm.waitForSelector(".nsc-p0-cargo");
  for (const uuid of fixture.uuids) {
    for (let quantity = 1; quantity <= 2; quantity++) {
      await gm.evaluate((uuid) => {
        const data = new DataTransfer();
        data.setData("text/plain", JSON.stringify({ type: "Item", uuid }));
        document
          .querySelector(".nsc-p0-cargo")
          .dispatchEvent(
            new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: data })
          );
      }, uuid);
      await gm.waitForFunction(
        ({ uuid, quantity }) =>
          [...document.querySelectorAll(".nsc-p0-cargo li")].some(
            (li) => li.dataset.uuid === uuid && li.textContent.includes(`× ${quantity}`)
          ),
        { uuid, quantity }
      );
      results.drops.push({ uuid, quantity });
    }
  }
  results.comparison = await gm.evaluate(
    async ({ uuids, originals }) =>
      Promise.all(
        uuids.map(async (uuid, i) => ({
          uuid,
          unchanged:
            JSON.stringify((await fromUuid(uuid)).toObject()) === JSON.stringify(originals[i]),
          system: (await fromUuid(uuid)).system.toObject()
        }))
      ),
    fixture
  );
  // Supprimer seulement les sources créées par cette sonde ; garder l'Item monde préexistant.
  for (const uuid of fixture.uuids.slice(1))
    await gm.evaluate(async (uuid) => (await fromUuid(uuid)).delete(), uuid);
  await gm.evaluate(async () => globalThis.p0Cargo.render(true));
  results.afterDeletion = await gm.locator(".nsc-p0-cargo").innerText();
  results.deletedRows = await gm.evaluate(
    (uuids) =>
      uuids.map((uuid) => {
        const row = [...document.querySelectorAll(".nsc-p0-cargo li")].find(
          (li) => li.dataset.uuid === uuid
        );
        return {
          uuid,
          retained: !!row,
          missing: row?.classList.contains("missing"),
          text: row?.textContent.trim()
        };
      }),
    fixture.uuids.slice(1)
  );
  results.templateResponses = responses;
  results.templateFetch = await gm.evaluate(async () => {
    const response = await fetch("modules/nexus-ship-command/templates/p0-cargo.hbs");
    return {
      status: response.status,
      containsMarkup: (await response.text()).includes("nsc-p0-cargo")
    };
  });
  results.checks = {
    sourceUnchanged: results.comparison.every((c) => c.unchanged),
    retainedMissing: results.deletedRows.every(
      (row) => row.retained && row.missing && row.text.includes("× 2")
    ),
    templateLoaded: results.templateFetch.status === 200 && results.templateFetch.containsMarkup
  };
} catch (error) {
  results.error = error.message;
  process.exitCode = 1;
} finally {
  console.log(JSON.stringify(results, null, 2));
  await browser.close();
}
