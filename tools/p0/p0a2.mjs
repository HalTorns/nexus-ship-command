import { open, login } from "./fvtt.mjs";
const b = await open();
const gm = await login(b, "Gamemaster");
const R = {};
// Compendium monde privé (PLAYER: NONE) contenant un JournalEntry secret.
R.pack = await gm.evaluate(async () => {
  let pack = game.packs.get("world.nsc-private");
  if (!pack)
    pack = await foundry.documents.collections.CompendiumCollection.createCompendium({
      type: "JournalEntry",
      label: "NSC private",
      name: "nsc-private",
      ownership: { PLAYER: "NONE", TRUSTED: "NONE", ASSISTANT: "OWNER" }
    });
  const docs = await pack.getDocuments();
  if (!docs.length)
    await JournalEntry.create(
      {
        name: "Vaisseau privé (pack)",
        flags: { "nexus-ship-command": { secret: "PACK SECRET 7" } }
      },
      { pack: pack.collection }
    );
  return { id: pack.collection, ownership: pack.ownership, size: (await pack.getIndex()).size };
});
const [p1, p2] = await Promise.all([login(b, "Joueur1"), login(b, "Joueur2")]);
for (const p of [p1, p2])
  await p.evaluate(() => {
    window.__in = [];
    game.socket.onAny((e, ...a) => window.__in.push([e, JSON.stringify(a)]));
  });
R.packFromPlayer = await p1.evaluate(async () => {
  const pack = game.packs.get("world.nsc-private");
  const out = {
    visible: pack?.visible,
    indexHasName: pack ? JSON.stringify([...pack.index.values()]).slice(0, 200) : null
  };
  try {
    const d = await pack.getDocuments();
    out.getDocuments = JSON.stringify(d.map((x) => x.toObject().flags)).slice(0, 200);
  } catch (e) {
    out.getDocuments = "refusé : " + e.message.slice(0, 120);
  }
  // Contournement du client : requête brute
  try {
    const r = await new Promise((res) =>
      game.socket.emit(
        "modifyDocument",
        {
          type: "JournalEntry",
          action: "get",
          operation: { pack: "world.nsc-private", query: {}, index: false }
        },
        res
      )
    );
    out.rawGet = JSON.stringify(r).slice(0, 300);
  } catch (e) {
    out.rawGet = "erreur " + e.message;
  }
  return out;
});
// Le MJ modifie le document du pack : diffusion aux joueurs ?
await gm.evaluate(async () => {
  const pack = game.packs.get("world.nsc-private");
  const [d] = await pack.getDocuments();
  await d.setFlag("nexus-ship-command", "secret", "PACK SECRET 8");
});
await gm.waitForTimeout(1500);
R.packBroadcast = await p1.evaluate(() =>
  window.__in.map(([e, a]) => e + (/PACK SECRET/.test(a) ? " (CONTIENT LE SECRET)" : ""))
);
// Contournement : J2 écrit dans la boîte de J1 via le socket brut.
R.rawWriteOtherBox = await p2.evaluate(async () => {
  const box1 = game.journal.getName("NSC · boîte Joueur1");
  return new Promise((res) =>
    game.socket.emit(
      "modifyDocument",
      {
        type: "JournalEntry",
        action: "update",
        operation: { updates: [{ _id: box1.id, "flags.nexus-ship-command.request": { hack: 1 } }] }
      },
      (r) => res(JSON.stringify(r).slice(0, 300))
    )
  );
});
R.box1After = await gm.evaluate(
  () => game.journal.getName("NSC · boîte Joueur1").flags["nexus-ship-command"].request
);
// Socket module : un 2e argument forgé ?
await p1.evaluate(() => game.socket.emit("module.nexus-ship-command", { hi: 1 }, "FAUX_USER_ID"));
await p1.evaluate(() =>
  game.socket.emit("module.nexus-ship-command", { hi: 2 }, { recipients: [] })
);
await p1.waitForTimeout(1000);
R.socketForge = await gm.evaluate(() =>
  game.modules.get("nexus-ship-command").api.__p0.storage.socketLog.slice(-2)
);
console.log(JSON.stringify(R, null, 1));
await b.close();
