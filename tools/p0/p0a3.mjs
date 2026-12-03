import { open, login } from "./fvtt.mjs";
const b = await open();
const P = "game.modules.get('nexus-ship-command').api.__p0.storage";
const R = {};
try {
  const [gm, mj2, p1, p2] = await Promise.all(
    ["Gamemaster", "MJ2", "Joueur1", "Joueur2"].map((u) => login(b, u))
  );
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
    await s.tokens.find((t) => t.name.startsWith("Lyra")).update({ x: 300, y: 300 });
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
  const authority = R.activeGM.gm === "Gamemaster" ? gm : mj2;
  const successor = authority === gm ? mj2 : gm;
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
    authorityLog: await authority.evaluate(
      (src) =>
        eval(src)
          .log.filter((l) => l.via === "socket")
          .map((l) => `${l.senderId}:${l.result}`),
      P
    ),
    passiveGMLogCount: await successor.evaluate((src) => eval(src).log.length, P)
  };
  // Doublon socket
  await send(p1, { ...base, requestId: "s1", consumerId: "shields", amount: 4, tokenId: ids.lyra });
  await gm.waitForTimeout(800);
  R.dupSocket = await authority.evaluate((src) => eval(src).log.slice(-1)[0]?.result, P);
  // Bascule d'autorité : le MJ principal se déconnecte.
  await authority.context().close();
  await successor.waitForTimeout(2500);
  R.afterGmLeft = {
    successor: await successor.evaluate(() => game.users.activeGM?.name),
    j1: await p1.evaluate(() => game.users.activeGM?.name)
  };
  const rev = await successor.evaluate(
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
  await successor.waitForTimeout(1500);
  R.successorHandled = await successor.evaluate(
    (src) => eval(src).log.map((l) => `${l.via}:${l.result}`),
    P
  );
  // Plus aucun MJ
  await successor.context().close();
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
  R.checks = {
    oneAccepted: [...R.race.j1Replies, ...R.race.j2Replies].filter((r) => r.ok).length === 1,
    duplicateIgnored: R.dupSocket?.includes("déjà traité") === true,
    authorityTransferred: R.successorHandled.includes("socket:accepté"),
    noGMNoReply: R.noGM.activeGM === null && R.noGM.newReplies === 0
  };
} catch (error) {
  R.error = error.message;
  process.exitCode = 1;
} finally {
  console.log(JSON.stringify(R, null, 2));
  await b.close();
}
