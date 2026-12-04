import { createShip, MODULE_ID, RequestDeduper, type Ship } from "../domain";
import {
  applyCommand,
  authorizePlayerCommand,
  parseCommand,
  type Command
} from "../domain/commands";
import { prepareCargoRetrieval, prepareItemTransfer } from "../foundry/actor-items";
import { isActiveGM } from "../repository/journal-repository";
import type { ShipRepository } from "../repository/ship-repository";

export interface Reply {
  requestId: string;
  ok: boolean;
  reason: string;
  revision?: number;
}
const CHANNEL = `module.${MODULE_ID}`;
const TIMEOUT_MS = 10_000;
const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export class CommandService {
  #queue: Promise<unknown> = Promise.resolve();
  readonly #deduper = new RequestDeduper();
  readonly #pending = new Map<string, { authorityId: string; finish: (reply: Reply) => void }>();
  #started = false;

  constructor(readonly repository: ShipRepository) {}

  createShip(name: string): Promise<Ship> {
    return this.#schedule(() =>
      this.repository.create(createShip(name, () => foundry.utils.randomID()))
    );
  }

  deleteShip(shipId: string): Promise<void> {
    return this.#schedule(() => this.repository.delete(shipId));
  }

  #schedule<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.#queue.then(operation);
    this.#queue = result.catch(() => undefined);
    return result;
  }

  start(): void {
    if (this.#started) return;
    game.socket?.on(CHANNEL, this.#receive);
    this.#started = true;
  }

  stop(): void {
    game.socket?.off(CHANNEL, this.#receive);
    this.#started = false;
    for (const [requestId, pending] of this.#pending)
      pending.finish({ requestId, ok: false, reason: "Service arrêté" });
  }

  readonly #receive = (...args: unknown[]): void => {
    const raw = args[0];
    const senderId = args.at(-1);
    if (!record(raw) || typeof senderId !== "string") return;
    if (raw.type === "commandReply" && typeof raw.requestId === "string") {
      const pending = this.#pending.get(raw.requestId);
      if (!pending || senderId !== pending.authorityId || senderId !== game.users?.activeGM?.id)
        return;
      if (
        typeof raw.ok !== "boolean" ||
        typeof raw.reason !== "string" ||
        (raw.revision !== undefined &&
          (!Number.isSafeInteger(raw.revision) || (raw.revision as number) < 0))
      )
        return;
      pending.finish({
        requestId: raw.requestId,
        ok: raw.ok,
        reason: raw.reason,
        revision: raw.revision as number | undefined
      });
    }
    if (raw.type !== "command" || !isActiveGM()) return;
    void this.#enqueue(raw.command, senderId)
      .then((reply) => {
        game.socket?.emit(CHANNEL, { type: "commandReply", ...reply }, { recipients: [senderId] });
      })
      .catch((error) => console.error(`${MODULE_ID} | Réponse socket impossible`, error));
  };

  execute(command: Command): Promise<Reply> {
    const parsed = parseCommand(command);
    const failure = (reason: string): Reply => ({
      requestId: command.requestId,
      ok: false,
      reason
    });
    if (!parsed) return Promise.resolve(failure("Forme de commande invalide"));
    const authority = game.users?.activeGM;
    if (!authority) return Promise.resolve(failure("Aucun MJ actif"));
    if (this.#pending.has(parsed.requestId))
      return Promise.resolve(failure("Requête déjà en cours"));
    return new Promise((resolve) => {
      const timer = setTimeout(
        () =>
          finish(
            failure(
              game.users?.activeGM
                ? "Délai de réponse dépassé ; vérifier la révision avant de réessayer"
                : "Aucun MJ actif"
            )
          ),
        TIMEOUT_MS
      );
      const finish = (reply: Reply) => {
        clearTimeout(timer);
        this.#pending.delete(parsed.requestId);
        resolve(reply);
      };
      this.#pending.set(parsed.requestId, { authorityId: authority.id!, finish });
      if (authority.isSelf) {
        void this.#enqueue(parsed, game.user!.id).then(finish);
        return;
      }
      this.start();
      try {
        game.socket?.emit(
          CHANNEL,
          { type: "command", command: parsed },
          { recipients: [authority.id!] }
        );
      } catch {
        finish(failure("Envoi de la commande impossible"));
      }
    });
  }

  #enqueue(raw: unknown, senderId: string): Promise<Reply> {
    return this.#schedule(() => this.#handle(raw, senderId)).catch((error: unknown): Reply => ({
      requestId: record(raw) && typeof raw.requestId === "string" ? raw.requestId : "",
      ok: false,
      reason: error instanceof Error ? error.message : "Écriture impossible"
    }));
  }

  async #handle(raw: unknown, senderId: string): Promise<Reply> {
    let command = parseCommand(raw);
    const reply = (ok: boolean, reason: string, revision?: number): Reply => ({
      requestId:
        command?.requestId ??
        (record(raw) && typeof raw.requestId === "string" ? raw.requestId : ""),
      ok,
      reason,
      revision
    });
    if (!isActiveGM()) return reply(false, "Le MJ actif a changé");
    const sender = game.users?.get(senderId);
    if (!sender) return reply(false, "Émetteur inconnu");
    if (!command) return reply(false, "Forme de commande invalide");
    if (!this.#deduper.claim(`${senderId}:${command.requestId}`))
      return reply(false, "Requête déjà traitée");
    const ship = this.repository.get(command.shipId);
    if (!ship) return reply(false, "Vaisseau indisponible");
    if (!sender.isGM) {
      const refusal = authorizePlayerCommand(ship, command);
      if (refusal) return reply(false, refusal);
    }
    if (ship.revision !== command.revision) return reply(false, "Révision périmée", ship.revision);
    let commitActor: (() => Promise<void>) | undefined;
    if (command.action === "transferItem") {
      const transfer = await prepareItemTransfer(command, sender);
      command = { ...command, line: transfer.line };
      commitActor = transfer.commit;
    }
    const result = applyCommand(ship, command);
    if (!result.ok) return reply(false, `Commande refusée : ${result.error.code}`);
    if (command.action === "retrieveCargo") {
      const { actorUuid, cargoId, quantity } = command;
      const line = ship.cargo.find(({ id }) => id === cargoId);
      if (!line) return reply(false, "Objet introuvable dans la cargaison");
      commitActor = await prepareCargoRetrieval(actorUuid, sender, line, quantity);
    }
    if (commitActor && !Number.isSafeInteger(ship.revision + 2))
      return reply(false, "Révision maximale atteinte");
    const saved = await this.repository.save(result.ship, command.revision);
    if (commitActor) {
      try {
        await commitActor();
      } catch (error) {
        const restored = await this.#restoreShip(ship, saved.revision);
        const reason =
          error instanceof Error ? error.message : "Écriture de l’inventaire impossible";
        return reply(
          false,
          restored ? reason : `${reason}. Rétablissement de la cargaison impossible`,
          restored?.revision
        );
      }
    }
    return reply(true, "Commande appliquée", saved.revision);
  }

  async #restoreShip(ship: Ship, revision: number): Promise<Ship | null> {
    try {
      // L’état précédent restaure aussi la ligne et ses données après une fusion ou un retrait complet.
      return await this.repository.save(ship, revision);
    } catch (error) {
      console.error(`${MODULE_ID} | Rétablissement de la cargaison impossible`, error);
      return null;
    }
  }
}
