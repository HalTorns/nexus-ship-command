import { open, login } from "./fvtt.mjs";
const b = await open();
const gm = await login(b, "Gamemaster");
const out = await gm.evaluate(async () => {
  const U = foundry.CONST.USER_ROLES,
    O = foundry.CONST.DOCUMENT_OWNERSHIP_LEVELS;
  for (const name of ["Joueur1", "Joueur2"])
    if (!game.users.getName(name)) await User.create({ name, role: U.PLAYER });
  const j1 = game.users.getName("Joueur1"),
    j2 = game.users.getName("Joueur2");
  const mk = async (name, owner) =>
    game.actors.getName(name) ??
    Actor.create({
      name,
      type: "character",
      ownership: owner ? { default: O.NONE, [owner.id]: O.OWNER } : { default: O.NONE }
    });
  const a1 = await mk("Lyra (PJ1)", j1),
    a2 = await mk("Kess (PJ2)", j2);
  await mk("Robot (PNJ)", null);
  await j1.update({ character: a1.id });
  await j2.update({ character: a2.id });
  if (!game.items.getName("Caisse de rations"))
    await Item.create({ name: "Caisse de rations", type: "object" });
  let scene = game.scenes.getName("Pont principal");
  if (!scene)
    scene = await Scene.create({
      name: "Pont principal",
      width: 3000,
      height: 2000,
      grid: { size: 100 },
      padding: 0
    });
  await scene.activate();
  const mods = game.settings.get("core", "moduleConfiguration");
  await game.settings.set("core", "moduleConfiguration", { ...mods, "nexus-ship-command": true });
  return {
    users: game.users.map((u) => [u.name, u.role, u.id]),
    actors: game.actors.map((a) => a.name),
    scene: scene.id,
    levels: scene.levels?.size,
    itemSys: game.items.contents[0]?.system?.toObject?.()
  };
});
console.log(JSON.stringify(out, null, 1));
await b.close();
