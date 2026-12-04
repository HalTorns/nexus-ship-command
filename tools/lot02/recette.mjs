// Recette lot 0.2 (AC03, AC12, AC26 côté builder) dans Foundry ; imprime seulement les erreurs et un JSON.
import { login, open } from "../p0/fvtt.mjs";

const b = await open();
const R = {};
const MOD = "nexus-ship-command";
let gm = await login(b, "Gamemaster");
const B = "#nsc-ship-builder";

// --- État de départ : vaisseaux, Regions marquées et scènes de recette supprimés ---
R.counts0 = await gm.evaluate(async (MOD) => {
  for (const j of game.journal.filter((j) => j.flags[MOD])) await j.delete();
  for (const s of game.scenes.filter((s) => s.name.startsWith("NSC Recette"))) await s.delete();
  for (const s of game.scenes)
    for (const r of s.regions.filter((r) => r.flags[MOD])) await r.delete({ nscBuilder: true });
  const [a, bScene] = await Scene.createDocuments([
    { name: "NSC Recette A", width: 2000, height: 1400, padding: 0 },
    { name: "NSC Recette B", width: 2000, height: 1400, padding: 0 }
  ]);
  await a.createEmbeddedDocuments("Token", [{ name: "Témoin A", x: 300, y: 300 }]);
  await bScene.createEmbeddedDocuments("Token", [{ name: "Témoin B", x: 500, y: 500 }]);
  await a.view();
  return { actors: game.actors.size, items: game.items.size, scenes: game.scenes.size };
}, MOD);
await gm.waitForFunction(() => canvas.ready && canvas.scene?.name === "NSC Recette A");

const shipOf = (page, name) =>
  page.evaluate(
    ([MOD, name]) =>
      game.journal.find((j) => j.flags[MOD]?.ship?.name === name)?.flags[MOD].ship ?? null,
    [MOD, name]
  );
const tokens = (page) =>
  page.evaluate(() =>
    game.scenes
      .filter((s) => s.name.startsWith("NSC Recette"))
      .flatMap((s) => s.tokens.map((t) => `${s.name}:${t.name}:${t.x},${t.y}`))
  );
const lastNotice = (page) =>
  page.evaluate(
    () =>
      [...document.querySelectorAll("#notifications li")]
        .map((li) => li.innerText)
        .filter((t) => !/hardware acceleration/.test(t))
        .at(0) ?? ""
  );
const dialog = async (page, values) => {
  await page.waitForSelector("dialog[open] input[name=name]");
  for (const [k, v] of Object.entries(values)) await page.fill(`dialog[open] input[name=${k}]`, v);
  await page.click("dialog[open] button[data-action=ok], dialog[open] button[type=submit]");
  await page.waitForSelector("dialog[open]", { state: "detached" });
};
const confirm = async (page) => {
  await page.click("dialog[open] button[data-action=yes]");
  await page.waitForSelector("dialog[open]", { state: "detached" });
};
const settle = () => gm.waitForTimeout(400);

// --- Création des vaisseaux par le Ship Manager ---
R.builderButton = await gm.evaluate(
  () => !!ui.controls.controls.tokens?.tools?.nscShipBuilder?.visible
);
await gm.evaluate((MOD) => game.modules.get(MOD).api.openShipManager(), MOD);
for (const name of ["Alpha", "Beta"]) {
  await gm.click("#nsc-ship-manager [data-action=create]");
  await dialog(gm, { name });
  await gm.waitForFunction(
    ([MOD, name]) => game.journal.some((j) => j.flags[MOD]?.ship?.name === name),
    [MOD, name]
  );
  await gm.click(".nsc-ship-sheet .window-header [data-action=close]");
  await gm.waitForSelector(".nsc-ship-sheet", { state: "detached" });
}
// Ouverture du builder depuis la fiche d’Alpha.
await gm.click("#nsc-ship-manager [data-action=openShip] >> text=Alpha");
await gm.locator(".nsc-ship-sheet [data-action=openBuilder]").click();
await gm.waitForSelector(B);
await gm.evaluate(async () => {
  for (const app of foundry.applications.instances.values())
    if (app.id === "nsc-ship-manager" || app.id.startsWith("nsc-ship-sheet-")) await app.close();
});
// Fenêtre à droite : les clics canvas des marqueurs restent sur la moitié gauche.
await gm.evaluate(() =>
  foundry.applications.instances
    .get("nsc-ship-builder")
    .setPosition({ left: 700, top: 0, width: 640 })
);

// Équipements et salles logiques
for (const name of ["Navigation", "Comms"]) {
  await gm.click(`${B} [data-action=addEquipment]`);
  await dialog(gm, { name });
}
for (const name of ["Passerelle", "Soute", "Infirmerie"]) {
  await gm.click(`${B} [data-action=addRoom]`);
  await dialog(gm, { name });
}
await settle();
let alpha = await shipOf(gm, "Alpha");
const roomId = (n) => alpha.roomDefinitions.find((r) => r.name === n).id;
const equipId = (n) => alpha.equipment.find((e) => e.name === n).id;
for (const e of ["Navigation", "Comms"]) {
  await gm.check(
    `${B} input[data-room-equipment="${roomId("Passerelle")}"][value="${equipId(e)}"]`
  );
  await settle();
}
alpha = await shipOf(gm, "Alpha");
R.association =
  alpha.roomDefinitions.find((r) => r.name === "Passerelle").equipmentIds.length === 2;

// --- Coque : vrai dessin au rectangle si possible ---
const regionCount = () =>
  gm.evaluate((MOD) => canvas.scene.regions.filter((r) => r.flags[MOD]).length, MOD);
const toScreen = (x, y) =>
  gm.evaluate(
    ([x, y]) => {
      const p = canvas.stage.worldTransform.apply({ x, y });
      const r = canvas.app.view.getBoundingClientRect();
      return { x: p.x + r.left, y: p.y + r.top };
    },
    [x, y]
  );
await gm.evaluate(() => canvas.animatePan({ x: 1000, y: 700, scale: 0.5, duration: 0 }));
await gm.click(`${B} [data-action=newRepresentation]`);
await gm.waitForFunction(
  () => ui.controls.control?.name === "regions" && ui.controls.tool?.name === "rectangle"
);
R.hintShown = (await gm.textContent(`${B} .nsc-builder__capture`))?.includes("rectangle") ?? false;
{
  const a = await toScreen(200, 200);
  const c = await toScreen(1200, 800);
  await gm.mouse.move(a.x, a.y);
  await gm.mouse.down();
  await gm.mouse.move((a.x + c.x) / 2, (a.y + c.y) / 2, { steps: 5 });
  await gm.mouse.move(c.x, c.y, { steps: 5 });
  await gm.mouse.up();
  await settle();
}
R.hullDrawnWithMouse = (await regionCount()) === 1;
if (!R.hullDrawnWithMouse)
  await gm.evaluate(() =>
    canvas.scene.createEmbeddedDocuments("Region", [
      { name: "Dessin", shapes: [{ type: "rectangle", x: 200, y: 200, width: 1000, height: 600 }] }
    ])
  );
await settle();
alpha = await shipOf(gm, "Alpha");
const repA = alpha.representations[0]?.id;
R.hull = { representations: alpha.representations.length, regions: await regionCount() };

// --- AC03 : salles ---
const drawRoom = async (name, points) => {
  await gm.click(`${B} li[data-id="${roomId(name)}"] [data-action=drawRoom]`);
  await gm.waitForFunction(() => ui.controls.tool?.name === "polygon");
  const created = await gm.evaluate(
    (points) =>
      canvas.scene
        .createEmbeddedDocuments("Region", [
          { name: "Dessin", shapes: [{ type: "polygon", points }] }
        ])
        .then((r) => r.length),
    points
  );
  await settle();
  const notice = await lastNotice(gm);
  await gm.evaluate(() =>
    foundry.applications.instances.get("nsc-ship-builder")?.guards?.disarm?.()
  );
  return { created, notice };
};
// Polygone valide (L), entièrement dans la coque.
R.validRoom = await drawRoom(
  "Passerelle",
  [200, 200, 600, 200, 600, 400, 400, 400, 400, 600, 200, 600]
);
// Nœud papillon.
R.bowtie = await drawRoom("Soute", [700, 300, 900, 500, 900, 300, 700, 500]);
// Hors coque.
R.outside = await drawRoom("Soute", [1100, 300, 1300, 300, 1300, 500, 1100, 500]);
// Chevauchement avec la passerelle.
R.overlap = await drawRoom("Soute", [500, 300, 700, 300, 700, 500, 500, 500]);
// Mur commun avec la passerelle (x = 600, y 200→400).
R.sharedWall = await drawRoom("Soute", [600, 200, 800, 200, 800, 400, 600, 400]);
alpha = await shipOf(gm, "Alpha");
const placements = alpha.representations[0].roomPlacements;
R.placements = placements.length;

// Édition native rendant la passerelle auto-intersectée : refusée, forme inchangée.
R.nativeEdit = await gm.evaluate(
  async ([MOD, uuid]) => {
    const region = fromUuidSync(uuid);
    const before = JSON.stringify(region._source.shapes);
    await region.update({
      shapes: [{ type: "polygon", points: [200, 200, 600, 600, 600, 200, 200, 600] }]
    });
    const after = JSON.stringify(fromUuidSync(uuid)._source.shapes);
    return { unchanged: before === after, flag: !!region.flags[MOD] };
  },
  [MOD, placements.find((p) => p.roomId === roomId("Passerelle")).regionUuid]
);
R.nativeEditNotice = await lastNotice(gm);
// Édition native valide (agrandir la soute vers la droite) : acceptée.
R.nativeEditValid = await gm.evaluate(
  async (uuid) => {
    const region = fromUuidSync(uuid);
    await region.update({
      shapes: [{ type: "polygon", points: [600, 200, 900, 200, 900, 400, 600, 400] }]
    });
    return fromUuidSync(uuid)._source.shapes[0].points[2] === 900;
  },
  placements.find((p) => p.roomId === roomId("Soute")).regionUuid
);

// --- Marqueurs : vrais clics canvas ---
await gm.evaluate(() => canvas.tokens.activate());
const armMarker = async (equipment) => {
  await gm.click(
    `${B} li[data-id="${roomId("Passerelle")}"] li[data-equipment-id="${equipId(equipment)}"] [data-action=placeMarker]`
  );
};
const clickCanvas = async (x, y) => {
  const s = await toScreen(x, y);
  await gm.mouse.click(s.x, s.y);
  await settle();
};
const placeMarker = async (equipment, x, y) => {
  await armMarker(equipment);
  await clickCanvas(x, y);
};
await armMarker("Navigation");
await gm.keyboard.press("Escape");
await clickCanvas(300, 300);
// Échap ferme aussi les fenêtres Foundry : rouvrir le builder si besoin.
R.escapeClosedBuilder = !(await gm.$(B));
if (R.escapeClosedBuilder) {
  await gm.evaluate(([MOD, id]) => game.modules.get(MOD).api.openShipBuilder(id), [MOD, alpha.id]);
  await gm.waitForSelector(B);
  await gm.evaluate(() =>
    foundry.applications.instances
      .get("nsc-ship-builder")
      .setPosition({ left: 700, top: 0, width: 640 })
  );
}
R.markerEscape = !(await shipOf(gm, "Alpha")).representations[0].roomPlacements
  .find((p) => p.roomId === roomId("Passerelle"))
  .markers.some((m) => m.equipmentId === equipId("Navigation"));
await placeMarker("Navigation", 100, 100); // hors salle : refusé
R.markerOutsideNotice = await lastNotice(gm);
await gm.evaluate(() => foundry.applications.instances.get("nsc-ship-builder")?.guards?.disarm?.());
await placeMarker("Navigation", 300, 300);
R.markerNotice1 = await lastNotice(gm);
await placeMarker("Comms", 300, 500);
alpha = await shipOf(gm, "Alpha");
R.markers = alpha.representations[0].roomPlacements
  .find((p) => p.roomId === roomId("Passerelle"))
  .markers.map((m) => `${m.x},${m.y}`);

// --- AC26 : suppression native d'une Region marquée refusée ---
R.nativeDelete = await gm.evaluate(async (MOD) => {
  const region = canvas.scene.regions.find((r) => r.flags[MOD]?.kind === "room");
  await region.delete();
  return !!canvas.scene.regions.get(region.id);
}, MOD);

// Copie collée d'une Region marquée : non référencée, donc supprimable nativement.
R.orphanDeletable = await gm.evaluate(async (MOD) => {
  const source = canvas.scene.regions.find((r) => r.flags[MOD]?.kind === "room");
  const data = source.toObject();
  delete data._id;
  const [copy] = await canvas.scene.createEmbeddedDocuments("Region", [data]);
  await copy.delete();
  return !!copy.flags[MOD] && !canvas.scene.regions.get(copy.id);
}, MOD);

R.nativeDeleteWithoutFlag = await gm.evaluate(
  async ([MOD, uuid]) => {
    const region = fromUuidSync(uuid);
    for (const key of ["kind", "shipId", "representationId", "roomId"]) {
      await region.unsetFlag(MOD, key);
    }
    await region.delete();
    const remaining = canvas.scene.regions.get(region.id);
    return !!remaining && Object.keys(remaining.flags[MOD] ?? {}).length === 0;
  },
  [MOD, placements.find((p) => p.roomId === roomId("Passerelle")).regionUuid]
);

// --- AC12 : deux représentations, une active ---
const tokens0 = await tokens(gm);
await gm.click(`${B} li[data-representation-id="${repA}"] [data-action=activate]`);
await settle();
await gm.evaluate(() => game.scenes.getName("NSC Recette B").view());
await gm.waitForFunction(() => canvas.ready && canvas.scene?.name === "NSC Recette B");
await gm.click(`${B} [data-action=newRepresentation]`);
const batch = await gm.evaluate(
  async (MOD) =>
    (
      await canvas.scene.createEmbeddedDocuments("Region", [
        {
          name: "Dessin",
          shapes: [{ type: "rectangle", x: 400, y: 400, width: 800, height: 500 }]
        },
        { name: "Dessin", shapes: [{ type: "rectangle", x: 100, y: 100, width: 100, height: 100 }] }
      ])
    ).map((r) => ({ uuid: r.uuid, marked: !!r.flags[MOD] })),
  MOD
);
await settle();
const before = await shipOf(gm, "Alpha");
const repB = before.representations.find((r) => r.id !== repA)?.id;
R.singleHullCapture =
  batch.length === 2 &&
  batch[0].marked &&
  !batch[1].marked &&
  before.representations.length === alpha.representations.length + 1 &&
  before.representations.find((r) => r.id === repB)?.footprints[0]?.regionUuid === batch[0].uuid;
await gm.click(`${B} li[data-representation-id="${repB}"] [data-action=activate]`);
await settle();
const after = await shipOf(gm, "Alpha");
const strip = (s) => ({ ...s, revision: 0, activeRepresentationId: null });
R.ac12 = {
  activeIsB: after.activeRepresentationId === repB,
  onlyActiveChanged: JSON.stringify(strip(before)) === JSON.stringify(strip(after)),
  resources: JSON.stringify(before.resources) === JSON.stringify(after.resources),
  tokensUnchanged: JSON.stringify(tokens0) === JSON.stringify(await tokens(gm)),
  badgeA: (await gm.textContent(`${B} li[data-representation-id="${repA}"] .nsc-badge`))?.trim(),
  badgeB: (await gm.textContent(`${B} li[data-representation-id="${repB}"] .nsc-badge`))?.trim()
};

// Second vaisseau actif superposé sur la même scène et le même niveau : refusé.
await gm.selectOption(`${B} select[name=ship]`, { label: "Beta" });
await settle();
await gm.click(`${B} [data-action=newRepresentation]`);
await gm.evaluate(() =>
  canvas.scene.createEmbeddedDocuments("Region", [
    { name: "Dessin", shapes: [{ type: "rectangle", x: 1000, y: 600, width: 600, height: 400 }] }
  ])
);
await settle();
let beta = await shipOf(gm, "Beta");
await gm.click(
  `${B} li[data-representation-id="${beta.representations[0].id}"] [data-action=activate]`
);
await settle();
R.overlapActive = {
  notice: await lastNotice(gm),
  betaActive: (await shipOf(gm, "Beta")).activeRepresentationId
};

// --- Rechargement : persistance ---
await gm.context().close();
gm = await login(b, "Gamemaster");
const reloaded = await shipOf(gm, "Alpha");
R.persisted = {
  representations: reloaded.representations.length,
  active: reloaded.activeRepresentationId === repB,
  rooms: reloaded.representations.find((r) => r.id === repA).roomPlacements.length,
  markers: reloaded.representations
    .find((r) => r.id === repA)
    .roomPlacements.flatMap((p) => p.markers).length
};

// --- AC26 : suppression de la scène B → diagnostic, reste intact ---
await gm.evaluate(async () => {
  await game.scenes.getName("NSC Recette A").view();
  await game.scenes.getName("NSC Recette B").delete();
});
await gm.evaluate(
  (MOD) =>
    game.modules
      .get(MOD)
      .api.openShipBuilder(
        game.journal.find((j) => j.flags[MOD]?.ship?.name === "Alpha").flags[MOD].ship.id
      ),
  MOD
);
await gm.waitForSelector(B);
R.ac26 = {
  diagnostic: await gm
    .textContent(`${B} li[data-representation-id="${repB}"] .nsc-issue`)
    .catch(() => null),
  repAIntact: !(await gm.$(`${B} li[data-representation-id="${repA}"] .nsc-issue`)),
  ship: await shipOf(gm, "Alpha").then((s) => ({
    reps: s.representations.length,
    rooms: s.roomDefinitions.length,
    equipment: s.equipment.length
  }))
};

// --- Suppression d'une représentation (confirmation) : Regions marquées supprimées, tokens intacts ---
await gm.click(`${B} li[data-representation-id="${repA}"] [data-action=removeRepresentation]`);
await confirm(gm);
await settle();
R.removeRepresentation = {
  regionsLeft: await gm.evaluate(
    (MOD) => game.scenes.getName("NSC Recette A").regions.filter((r) => r.flags[MOD]).length,
    MOD
  ),
  tokens: await gm.evaluate(() => game.scenes.getName("NSC Recette A").tokens.size)
};
R.counts1 = await gm.evaluate(() => ({
  actors: game.actors.size,
  items: game.items.size
}));

// --- Joueur1 : aucun outil, API refusée ---
const p1 = await login(b, "Joueur1");
R.player = await p1.evaluate((MOD) => {
  game.modules.get(MOD).api.openShipBuilder();
  return {
    button: !!ui.controls.controls.tokens?.tools?.nscShipBuilder?.visible,
    window: !!document.querySelector("#nsc-ship-builder")
  };
}, MOD);

console.log(JSON.stringify(R, null, 1));
await b.close();
