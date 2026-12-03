// P0-A : stockage privé, projection équipage, boîtes de requêtes par utilisateur, sonde socket.
// Prototype : pas d'API publique, exposé seulement en build de développement (api.__p0).
import { allocate, MODULE_ID, parseIntent, RequestDeduper, type EnergyState } from "../domain";
import type { IconData } from "./overlay";
import { roomOfToken } from "./presence";

const O = CONST.DOCUMENT_OWNERSHIP_LEVELS;

export interface ShipFlags {
  name: string;
  sceneId: string;
  revision: number;
  energy: EnergyState;
  /** Salles (Region ids) donnant accès au poste d'énergie. */
  energyRooms: string[];
  crew: string[]; // Actor ids
  icons: IconData[];
  secret: { incidents: string[] };
}

export interface ProjectionFlags {
  shipId: string;
  sceneId: string;
  name: string;
  revision: number;
  energy: EnergyState;
  icons: IconData[];
}

type Journal = JournalEntry.Implementation;

const flagOf = <T>(doc: Journal, key: string): T | undefined =>
  doc.getFlag(MODULE_ID as never, key as never) as T | undefined;

const setFlags = (doc: Journal, data: Record<string, unknown>) =>
  doc.update({ flags: { [MODULE_ID]: data } } as never);

export const findShip = (shipId: string): Journal | undefined => {
  const doc = game.journal?.get(shipId);
  return doc && flagOf<ShipFlags>(doc, "ship") ? doc : undefined;
};

export const findProjection = (shipId: string): Journal | undefined =>
  game.journal?.find((j) => flagOf<ProjectionFlags>(j, "projection")?.shipId === shipId);

export const findMailbox = (userId: string): Journal | undefined =>
  game.journal?.find((j) => flagOf<{ userId: string }>(j, "mailbox")?.userId === userId);

/** MJ : vaisseau canonique privé (ownership default NONE) + projection lisible par l'équipage. */
export async function createShip(ship: ShipFlags, crewUserIds: string[]) {
  const entry = (await JournalEntry.create({
    name: `NSC · ${ship.name}`,
    ownership: { default: O.NONE },
    flags: { [MODULE_ID]: { ship } }
  } as never)) as Journal;
  const ownership: Record<string, number> = { default: O.NONE };
  for (const id of crewUserIds) ownership[id] = O.OBSERVER;
  await JournalEntry.create({
    name: `NSC · ${ship.name} (équipage)`,
    ownership,
    flags: { [MODULE_ID]: { projection: project(entry.id!, ship) } }
  } as never);
  return entry.id!;
}

/** Ce que l'équipage voit : jamais `secret`. */
const project = (shipId: string, ship: ShipFlags): ProjectionFlags => ({
  shipId,
  sceneId: ship.sceneId,
  name: ship.name,
  revision: ship.revision,
  energy: ship.energy,
  icons: ship.icons.filter((i) => !i.secret)
});

/** MJ : une boîte par joueur, écrivable par ce joueur seul (et le MJ). */
export async function ensureMailbox(userId: string) {
  return (
    findMailbox(userId) ??
    ((await JournalEntry.create({
      name: `NSC · boîte ${game.users?.get(userId)?.name ?? userId}`,
      ownership: { default: O.NONE, [userId]: O.OWNER },
      flags: { [MODULE_ID]: { mailbox: { userId } } }
    } as never)) as Journal)
  );
}

/** Joueur : dépose une intention dans sa propre boîte. */
export async function sendIntent(intent: Record<string, unknown>) {
  const box = findMailbox(game.user!.id);
  if (!box) throw new Error("boîte introuvable");
  await setFlags(box, { request: intent });
}

export type Reply = { requestId: string; ok: boolean; reason: string; revision?: number };
export const log: Array<Record<string, unknown>> = [];
const deduper = new RequestDeduper();

/** MJ autoritaire : un seul écrivain, le MJ désigné par Foundry. */
export const isAuthority = () => game.users?.activeGM?.isSelf === true;

const reply = (box: Journal, r: Reply) => setFlags(box, { reply: r });

/** Transport 1 : boîte JournalEntry. L'auteur attesté est le userId du hook (fourni par le serveur). */
function handleMailbox(box: Journal, userId: string) {
  const owner = flagOf<{ userId: string }>(box, "mailbox")?.userId;
  const entry: Record<string, unknown> = { via: "mailbox", owner, hookUserId: userId };
  log.push(entry);
  if (userId !== owner) return (entry.result = "refus : auteur ≠ propriétaire de la boîte");
  return handle(flagOf<unknown>(box, "request"), userId, entry, (r) => reply(box, r));
}

/** Transport 2 : socket module. Le serveur ajoute l'id de l'expéditeur en dernier argument. */
function handleSocket(raw: unknown, senderId: string) {
  const entry: Record<string, unknown> = { via: "socket", senderId };
  log.push(entry);
  return handle(raw, senderId, entry, async (r) => {
    // Réponse adressée au seul demandeur (filtrage côté serveur).
    game.socket?.emit(`module.${MODULE_ID}`, { type: "reply", ...r }, { recipients: [senderId] });
  });
}

async function handle(
  raw: unknown,
  userId: string,
  entry: Record<string, unknown>,
  send: (r: Reply) => unknown
) {
  const intent = parseIntent(raw);
  if (!intent) return (entry.result = "refus : forme invalide");
  if (!deduper.claim(intent.requestId)) return (entry.result = "ignoré : requestId déjà traité");
  const done = (r: Omit<Reply, "requestId">) => {
    entry.result = r.reason;
    return send({ requestId: intent.requestId, ...r });
  };
  const shipDoc = findShip(intent.shipId);
  const ship = shipDoc && flagOf<ShipFlags>(shipDoc, "ship");
  if (!shipDoc || !ship) return done({ ok: false, reason: "vaisseau inconnu" });
  if (intent.revision !== ship.revision) {
    return done({ ok: false, reason: "révision périmée", revision: ship.revision });
  }
  const user = game.users!.get(userId)!;
  const token = canvas?.scene?.tokens.get(intent.tokenId);
  if (!token?.actor || !token.actor.testUserPermission(user, "OWNER")) {
    return done({ ok: false, reason: "token non contrôlé par l'auteur" });
  }
  if (!ship.crew.includes(token.actor.id!)) return done({ ok: false, reason: "pas d'équipage" });
  const room = roomOfToken(token);
  if (room.kind !== "room" || !ship.energyRooms.includes(room.roomId)) {
    return done({ ok: false, reason: "token hors d'un poste d'énergie" });
  }
  const res = allocate(ship.energy, intent.consumerId, intent.amount);
  if (!res.ok) return done({ ok: false, reason: `refusé : ${res.error.code}` });
  const next: ShipFlags = { ...ship, energy: res.state, revision: ship.revision + 1 };
  await setFlags(shipDoc, { ship: next });
  const proj = findProjection(shipDoc.id!);
  if (proj) await setFlags(proj, { projection: project(shipDoc.id!, next) });
  return done({ ok: true, reason: "accepté", revision: next.revision });
}

// Sérialisation des mutations : une file unique côté MJ.
let queue: Promise<unknown> = Promise.resolve();

export function registerAuthority() {
  Hooks.on("updateJournalEntry", (doc, changed, _options, userId) => {
    const req = (changed as { flags?: Record<string, { request?: unknown }> }).flags?.[MODULE_ID]
      ?.request;
    if (!isAuthority() || req === undefined) return;
    queue = queue.then(() => handleMailbox(doc as Journal, userId)).catch((e) => console.error(e));
  });
}

/** Sonde : que reçoit un écouteur `module.<id>` ? (nécessite "socket": true au manifeste). */
export const socketLog: unknown[][] = [];
export const replies: unknown[] = [];
export function registerSocketProbe() {
  game.socket?.on(`module.${MODULE_ID}`, (...args: unknown[]) => {
    socketLog.push(args);
    const payload = args[0] as { type?: string; intent?: unknown } | undefined;
    const senderId = args.at(-1);
    if (payload?.type === "reply") replies.push(payload);
    if (payload?.type !== "intent" || !isAuthority() || typeof senderId !== "string") return;
    queue = queue.then(() => handleSocket(payload.intent, senderId)).catch((e) => console.error(e));
  });
}
export const emitSocket = (payload: unknown) => game.socket?.emit(`module.${MODULE_ID}`, payload);
export const sendIntentSocket = (intent: Record<string, unknown>) =>
  emitSocket({ type: "intent", intent });
