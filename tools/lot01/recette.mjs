// Recette lot 0.1 (AC01, AC02, AC25 + accès joueur) dans Foundry ; imprime seulement les erreurs et un JSON.
import { login, open } from "../p0/fvtt.mjs";

const b = await open();
const R = {};
const repo = "game.modules.get('nexus-ship-command')";
const sheet = ".nsc-ship-sheet";
let gm = await login(b, "Gamemaster");
const shipsBy = (page) =>
  page.evaluate(() =>
    game.journal
      .filter((j) => j.flags["nexus-ship-command"]?.ship?.schemaVersion)
      .map((j) => j.flags["nexus-ship-command"].ship)
  );
// État de départ : retirer les journaux des prototypes P0 et les vaisseaux de recettes précédentes.
R.counts0 = await gm.evaluate(async () => {
  for (const j of game.journal.filter((j) => j.flags["nexus-ship-command"])) await j.delete();
  return { actors: game.actors.size, items: game.items.size, scenes: game.scenes.size };
});
R.gmButton = await gm.evaluate(() => !!ui.controls.controls.tokens?.tools?.nscShipManager?.visible);
await gm.evaluate((r) => eval(r).api.openShipManager(), repo);
await gm.waitForSelector("#nsc-ship-manager");
const dialogOk = async (page, values) => {
  await page.waitForSelector("dialog[open] input[name=name]");
  if (values.name !== undefined) await page.fill("dialog[open] input[name=name]", values.name);
  await page.click("dialog[open] button[data-action=ok], dialog[open] button[type=submit]");
};
for (const name of ["Alpha", "Beta"]) {
  await gm.click("#nsc-ship-manager [data-action=create]");
  await dialogOk(gm, { name });
  await gm.waitForFunction(
    (n) => game.journal.some((j) => j.flags["nexus-ship-command"]?.ship?.name === n),
    name
  );
  await gm.waitForSelector(sheet);
  await gm.click(`${sheet} .window-header [data-action=close]`);
  await gm.waitForSelector(sheet, { state: "detached" });
}
// AC02 : température min -100 sans max.
const openResources = () => gm.click(`${sheet} [data-disclosure=resources] > summary`);
await gm.click("#nsc-ship-manager [data-action=openShip] >> text=Alpha");
await openResources();
await gm.selectOption(`${sheet} select[name=template]`, "temperature");
await gm.click(`${sheet} [data-action=addResource]`);
await gm.waitForSelector(`${sheet} [data-resource-id]`);
const setValue = async (page, v) => {
  await page.fill(`${sheet} [data-resource-id] input[data-field=value]`, String(v));
  await page.press(`${sheet} [data-resource-id] input[data-field=value]`, "Tab");
  await page.waitForTimeout(700);
};
const temp = async (page, name) =>
  (await shipsBy(page)).find((s) => s.name === name)?.resources.find((r) => r.min === -100);
await setValue(gm, -40);
R.ac02_accept = await temp(gm, "Alpha");
await setValue(gm, -101);
R.ac02_refuse = {
  value: (await temp(gm, "Alpha"))?.value,
  notice: await gm.evaluate(() =>
    [...document.querySelectorAll("#notifications .notification")]
      .map((n) => n.textContent.trim())
      .find((t) => /refus/i.test(t))
  )
};
// AC25 : dupliquer, modifier le clone.
await gm.click(`${sheet} .window-header [data-action=close]`);
await gm
  .locator("#nsc-ship-manager [data-ship-id]")
  .filter({ hasText: "Alpha" })
  .locator("[data-action=duplicate]")
  .click();
await dialogOk(gm, { name: "Alpha clone" });
await gm.waitForFunction(() =>
  game.journal.some((j) => j.flags["nexus-ship-command"]?.ship?.name === "Alpha clone")
);
await openResources();
await setValue(gm, 15);
const ships = await shipsBy(gm);
const alpha = ships.find((s) => s.name === "Alpha"),
  clone = ships.find((s) => s.name === "Alpha clone");
R.ac25 = {
  originalValue: alpha.resources[0].value,
  cloneValue: clone.resources[0].value,
  newShipId: alpha.id !== clone.id,
  newResourceId: alpha.resources[0].id !== clone.resources[0].id,
  noSpatial: clone.representations.length === 0 && clone.activeRepresentationId === null
};
// Suppression de Beta via confirmation.
await gm.click(`${sheet} .window-header [data-action=close]`);
const removeBeta = gm
  .locator("#nsc-ship-manager [data-ship-id]")
  .filter({ hasText: "Beta" })
  .locator("[data-action=remove]");
await removeBeta.click();
await removeBeta.locator(".fa-check").waitFor();
await removeBeta.click();
await gm.waitForTimeout(800);
R.delete = await gm.evaluate(() => ({
  actors: game.actors.size,
  items: game.items.size,
  scenes: game.scenes.size
}));
// AC01 : persistance après rechargement.
await gm.context().close();
gm = await login(b, "Gamemaster");
R.ac01 = (await shipsBy(gm))
  .map((s) => `${s.name}:${s.resources.map((r) => r.value).join(",")}`)
  .sort();
// Joueur : pas de bouton, ouverture refusée, rien d'affiché.
const p1 = await login(b, "Joueur1");
R.player = await p1.evaluate(async (r) => {
  const tool = ui.controls.controls.tokens?.tools?.nscShipManager;
  eval(r).api.openShipManager();
  await new Promise((res) => setTimeout(res, 500));
  return {
    buttonVisible: !!tool?.visible,
    window: !!document.getElementById("nsc-ship-manager"),
    shipNamesInDom: /Alpha/.test(document.body.innerText)
  };
}, repo);
R.checks = {
  gmButton: R.gmButton,
  ac01: R.ac01.join("|") === "Alpha clone:15|Alpha:-40",
  ac02: R.ac02_accept?.value === -40 && R.ac02_refuse.value === -40 && !!R.ac02_refuse.notice,
  ac25:
    R.ac25.originalValue === -40 &&
    R.ac25.cloneValue === 15 &&
    R.ac25.newShipId &&
    R.ac25.newResourceId &&
    R.ac25.noSpatial,
  deleteKeepsDocs: JSON.stringify(R.delete) === JSON.stringify(R.counts0),
  playerBlocked: !R.player.buttonVisible && !R.player.window && !R.player.shipNamesInDom
};
console.log(JSON.stringify(R, null, 1));
await b.close();
