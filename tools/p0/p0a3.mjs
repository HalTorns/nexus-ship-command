import { open, login } from "./fvtt.mjs";
const b = await open();
const [gm, mj2, p1, p2] = await Promise.all(
  ["Gamemaster", "MJ2", "Joueur1", "Joueur2"].map((u) => login(b, u))
);
const P = "game.modules.get('nexus-ship-command').api.__p0.storage";
const R = {};
const ids = await gm.evaluate(async () => {
  const s = game.scenes.active,
    ship = game.journal.getName("NSC · Sillage");
  const cur = ship.flags["nexus-ship-command"].ship;
  await ship.setFlag("nexus-ship-command", "ship", {
    ...cur,
    revision: 10,
    energy: {
      capacity: 6,
      consumers: [
        { id: "engines", maxEnergy: 4, allocated: 2 },
        { id: "shields", maxEnergy: 4, allocated: 3 }
      ]
    }
  });
  await s.tokens.find((t) => t.name.startsWith("Kess")).update({ x: 600, y: 300 });
  return {
    shipId: ship.id,
    lyra: s.tokens.find((t) => t.name.startsWith("Lyra")).id,
    kess: s.tokens.find((t) => t.name.startsWith("Kess")).id
  };
});
await gm.waitForTimeout(800);
R.activeGM = {
  gm: await gm.evaluate(() => game.users.activeGM?.name),
  mj2: await mj2.evaluate(() => game.users.activeGM?.name),
  j1: await p1.evaluate(() => game.users.activeGM?.name)
};
const send = (p, i) => p.evaluate(([src, i]) => eval(src).sendIntentSocket(i), [P, i]);
const base = { action: "allocate", shipId: ids.shipId, revision: 10 };
// AC09 via socket : 1 unité libre, deux joueurs en même temps sur la même révision.
await Promise.all([
  send(p1, { ...base, requestId: "s1", consumerId: "shields", amount: 4, tokenId: ids.lyra }),
  send(p2, { ...base, requestId: "s2", consumerId: "engines", amount: 3, tokenId: ids.kess })
]);
await gm.waitForTimeout(2000);
R.race = {
  j1Replies: await p1.evaluate((src) => eval(src).replies, P),
  j2Replies: await p2.evaluate((src) => eval(src).replies, P),
  energy: await gm.evaluate(
    (id) =>
      game.journal
        .get(id)
        .flags["nexus-ship-command"].ship.energy.consumers.map((c) => `${c.id}=${c.allocated}`)
        .join(" "),
    ids.shipId
  ),
  gmLog: await gm.evaluate(
    (src) =>
      eval(src)
        .log.filter((l) => l.via === "socket")
        .map((l) => `${l.senderId}:${l.result}`),
    P
  ),
  mj2Log: await mj2.evaluate((src) => eval(src).log.length, P)
};
// Doublon socket
await send(p1, { ...base, requestId: "s1", consumerId: "shields", amount: 4, tokenId: ids.lyra });
await gm.waitForTimeout(800);
R.dupSocket = await gm.evaluate((src) => eval(src).log.slice(-1)[0].result, P);
// Bascule d'autorité : le MJ principal se déconnecte.
await gm.context().close();
await mj2.waitForTimeout(2500);
R.afterGmLeft = {
  mj2: await mj2.evaluate(() => game.users.activeGM?.name),
  j1: await p1.evaluate(() => game.users.activeGM?.name)
};
const rev = await mj2.evaluate(
  (id) => game.journal.get(id).flags["nexus-ship-command"].ship.revision,
  ids.shipId
);
await send(p1, {
  ...base,
  requestId: "s3",
  consumerId: "shields",
  amount: 3,
  tokenId: ids.lyra,
  revision: rev
});
await mj2.waitForTimeout(1500);
R.mj2Handled = await mj2.evaluate((src) => eval(src).log.map((l) => `${l.via}:${l.result}`), P);
// Plus aucun MJ
await mj2.context().close();
await p1.waitForTimeout(2500);
R.noGM = { activeGM: await p1.evaluate(() => game.users.activeGM?.name ?? null) };
const before = await p1.evaluate((src) => eval(src).replies.length, P);
await send(p1, {
  ...base,
  requestId: "s4",
  consumerId: "shields",
  amount: 2,
  tokenId: ids.lyra,
  revision: rev + 1
});
await p1.waitForTimeout(2000);
R.noGM.newReplies = (await p1.evaluate((src) => eval(src).replies.length, P)) - before;
console.log(JSON.stringify(R, null, 1));
await b.close();
