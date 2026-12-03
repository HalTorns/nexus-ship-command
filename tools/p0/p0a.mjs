import { open, login } from "./fvtt.mjs";
const b = await open();
const [gm, p1, p2] = await Promise.all([
  login(b, "Gamemaster"),
  login(b, "Joueur1"),
  login(b, "Joueur2")
]);
const ev = (p, f, a) => p.evaluate(f, a);
const R = {};
// Espions socket côté joueurs : tout ce qui arrive.
for (const p of [p1, p2])
  await ev(p, () => {
    window.__in = [];
    game.socket.onAny((e, ...a) => window.__in.push([e, JSON.stringify(a)]));
  });
const ctx = await ev(gm, () => {
  const s = game.scenes.active,
    J = (n) => game.journal.getName(n);
  return {
    shipId: J("NSC · Sillage").id,
    projId: J("NSC · Sillage (équipage)").id,
    box1: J("NSC · boîte Joueur1").id,
    box2: J("NSC · boîte Joueur2").id,
    lyra: s.tokens.find((t) => t.name.startsWith("Lyra")).id,
    kess: s.tokens.find((t) => t.name.startsWith("Kess")).id,
    machines: s.regions.getName("Salle des machines").id,
    activeGM: game.users.activeGM?.name
  };
});
R.ctx = ctx;
// 1. Visibilité initiale
R.visibility = {};
for (const [n, p] of [
  ["J1", p1],
  ["J2", p2]
])
  R.visibility[n] = await ev(
    p,
    (c) => ({
      journal: game.journal.map((j) => j.name),
      shipKnown: !!game.journal.get(c.shipId),
      projection: game.journal.get(c.projId)?.flags["nexus-ship-command"]?.projection,
      worldDataHasShip: JSON.stringify(game.data.journal ?? []).includes("SECRET")
    }),
    ctx
  );
// 2. MJ modifie le secret du vaisseau privé : un joueur reçoit-il quelque chose ?
await ev(
  gm,
  (c) =>
    game.journal
      .get(c.shipId)
      .setFlag("nexus-ship-command", "ship.secret.incidents", ["NOUVEAU SECRET 42"]),
  ctx
);
await gm.waitForTimeout(1500);
for (const [n, p] of [
  ["J1", p1],
  ["J2", p2]
])
  R[`socketAfterSecret_${n}`] = await ev(
    p,
    () =>
      window.__in.filter(([, a]) => /SECRET 42|HelX|NSC · Sillage"/.test(a)).length +
      " / " +
      window.__in.length +
      " évts : " +
      window.__in.map(([e]) => e).join(",")
  );
// 3. Intentions
const send = (p, intent) =>
  ev(
    p,
    async (i) => {
      try {
        await game.modules.get("nexus-ship-command").api.__p0.storage.sendIntent(i);
        return "envoyé";
      } catch (e) {
        return "erreur : " + e.message;
      }
    },
    intent
  );
const replyOf = async (p, box) => {
  await p.waitForTimeout(1200);
  return ev(p, (id) => game.journal.get(id).flags["nexus-ship-command"]?.reply, box);
};
const base = { action: "allocate", shipId: ctx.shipId, consumerId: "engines", tokenId: ctx.lyra };
R.a_valid = [
  await send(p1, { ...base, requestId: "q1", amount: 1, revision: 0 }),
  await replyOf(p1, ctx.box1)
];
R.a_projAfter = await ev(
  p1,
  (c) => game.journal.get(c.projId).flags["nexus-ship-command"].projection,
  ctx
);
R.b_duplicate = [
  await send(p1, { ...base, requestId: "q1", amount: 0, revision: 1, n: 2 }),
  await replyOf(p1, ctx.box1)
];
R.c_stale = [
  await send(p1, { ...base, requestId: "q2", amount: 0, revision: 0 }),
  await replyOf(p1, ctx.box1)
];
R.d_otherToken = [
  await send(p1, { ...base, requestId: "q3", amount: 0, revision: 1, tokenId: ctx.kess }),
  await replyOf(p1, ctx.box1)
];
R.e_outside = [
  await send(p2, { ...base, requestId: "q4", amount: 0, revision: 1, tokenId: ctx.kess }),
  await replyOf(p2, ctx.box2)
];
R.f_badShape = [
  await send(p1, { ...base, requestId: "q5", amount: "beaucoup", revision: 1 }),
  await replyOf(p1, ctx.box1)
];
// 4. Attaques ACL
const tryIt = (p, f, a) =>
  ev(
    p,
    async ([src, a]) => {
      try {
        await eval(src)(a);
        return "ACCEPTÉ";
      } catch (e) {
        return "refusé : " + e.message.slice(0, 160);
      }
    },
    [f.toString(), a]
  );
R.g_writeOtherBox = await tryIt(
  p2,
  (c) =>
    game.journal.get(c.box1).update({ "flags.nexus-ship-command.request": { action: "allocate" } }),
  ctx
);
R.g_writeOtherBoxVisible = await ev(p2, (c) => !!game.journal.get(c.box1), ctx);
R.h_changeOwnOwnership = await tryIt(
  p1,
  (c) => game.journal.get(c.box1).update({ ownership: { default: 3 } }),
  ctx
);
R.h_ownershipAfter = await ev(gm, (c) => game.journal.get(c.box1).ownership, ctx);
R.i_writeProjection = await tryIt(
  p1,
  (c) =>
    game.journal
      .get(c.projId)
      .update({ "flags.nexus-ship-command.projection.energy.capacity": 99 }),
  ctx
);
R.j_createJournal = await tryIt(
  p1,
  () =>
    JournalEntry.create({
      name: "pirate",
      flags: { "nexus-ship-command": { mailbox: { userId: game.users.getName("Gamemaster").id } } }
    }),
  ctx
);
// 5. Usurpation : options.userId / données userId dans la requête
await ev(
  p1,
  (c) =>
    game.journal.get(c.box1).update(
      {
        "flags.nexus-ship-command.request": {
          action: "allocate",
          shipId: c.shipId,
          consumerId: "engines",
          amount: 0,
          revision: 1,
          tokenId: c.lyra,
          requestId: "q6",
          userId: "FORGE"
        }
      },
      { userId: game.users.getName("Joueur2").id }
    ),
  ctx
);
await p1.waitForTimeout(1200);
R.k_spoofLog = await ev(gm, () =>
  game.modules.get("nexus-ship-command").api.__p0.storage.log.slice(-1)
);
// 6. Socket module : le serveur atteste-t-il l'expéditeur ?
await ev(p1, () =>
  game.modules
    .get("nexus-ship-command")
    .api.__p0.storage.emitSocket({ hello: "de J1", userId: "FORGE" })
);
await p1.waitForTimeout(1000);
R.l_socketAtGM = await ev(
  gm,
  () => game.modules.get("nexus-ship-command").api.__p0.storage.socketLog
);
R.l_socketAtJ2 = await ev(
  p2,
  () => game.modules.get("nexus-ship-command").api.__p0.storage.socketLog
);
// 7. AC09 : deux joueurs demandent la dernière unité (capacité 6, total 2+3 → 1 libre ; Kess entre en salle des machines)
await ev(gm, (c) => game.scenes.active.tokens.get(c.kess).update({ x: 600, y: 300 }), ctx);
await gm.waitForTimeout(800);
const rev = await ev(
  gm,
  (c) => game.journal.get(c.shipId).flags["nexus-ship-command"].ship.revision,
  ctx
);
const free = await ev(
  gm,
  (c) => {
    const e = game.journal.get(c.shipId).flags["nexus-ship-command"].ship.energy;
    return e.capacity - e.consumers.reduce((s, x) => s + x.allocated, 0);
  },
  ctx
);
R.m_beforeRace = { rev, free };
await Promise.all([
  send(p1, { ...base, consumerId: "shields", requestId: "r1", amount: 4, revision: rev }),
  send(p2, {
    ...base,
    consumerId: "engines",
    requestId: "r2",
    amount: 2 + free,
    revision: rev,
    tokenId: ctx.kess
  })
]);
await gm.waitForTimeout(2000);
R.m_race = {
  j1: await replyOf(p1, ctx.box1),
  j2: await replyOf(p2, ctx.box2),
  energy: await ev(
    gm,
    (c) => game.journal.get(c.shipId).flags["nexus-ship-command"].ship.energy,
    ctx
  )
};
R.n_log = await ev(gm, () =>
  game.modules
    .get("nexus-ship-command")
    .api.__p0.storage.log.map(
      (l) =>
        `${l.hookUserId === l.owner ? "auteur=propriétaire" : "auteur≠propriétaire"} → ${l.result}`
    )
);
console.log(JSON.stringify(R, null, 1));
await b.close();
