import { MODULE_ID, migrateShip, SHIP_SCHEMA_VERSION, type Ship } from "../domain";
import type { ShipRepository, ShipSummary } from "./ship-repository";

type Journal = JournalEntry.Implementation;
const rawShip = (doc: Journal): unknown => doc.getFlag(MODULE_ID as never, "ship" as never);
export const isActiveGM = (): boolean => game.users?.activeGM?.isSelf === true;

function requireAuthority(): void {
  if (!isActiveGM()) throw new Error("Écriture réservée au MJ actif");
}

/** Aucun cache de vaisseau : chaque lecture repart des documents synchronisés par Foundry. */
export class JournalRepository implements ShipRepository {
  readonly diagnostics = new Map<string, string>();
  #queue: Promise<unknown> = Promise.resolve();

  #serialize<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.#queue.then(operation);
    this.#queue = result.catch(() => undefined);
    return result;
  }

  #read(doc: Journal): Ship | null {
    const raw = rawShip(doc);
    if (raw === undefined) return null;
    const result = migrateShip(raw);
    if (!result.ok) {
      const message = `Vaisseau illisible (${doc.id}) : ${result.error.code}. Journal conservé en lecture seule.`;
      if (this.diagnostics.get(doc.id!) !== message) {
        console.warn(`${MODULE_ID} | ${message}`, result.error);
        if (game.user?.isGM) ui.notifications?.warn(message);
      }
      this.diagnostics.set(doc.id!, message);
      return null;
    }
    this.diagnostics.delete(doc.id!);
    return structuredClone(result.ship);
  }

  #find(id: string): Journal | undefined {
    const matches =
      game.journal?.filter((doc) => {
        const raw = rawShip(doc);
        return typeof raw === "object" && raw !== null && "id" in raw && raw.id === id;
      }) ?? [];
    if (matches.length > 1)
      throw new Error("Identifiant de vaisseau dupliqué : écriture impossible");
    return matches[0];
  }

  list(): ShipSummary[] {
    return (game.journal?.contents ?? []).flatMap((doc) => {
      const ship = this.#read(doc);
      return ship
        ? [
            {
              id: ship.id,
              name: ship.name,
              img: ship.img,
              factionLabel: ship.factionLabel,
              revision: ship.revision
            }
          ]
        : [];
    });
  }

  get(id: string): Ship | null {
    const doc = this.#find(id);
    return doc ? this.#read(doc) : null;
  }

  create(ship: Ship): Promise<Ship> {
    const snapshot = structuredClone(ship);
    return this.#serialize(async () => {
      requireAuthority();
      const result = migrateShip(snapshot);
      if (!result.ok) throw new Error("Vaisseau invalide");
      if (this.#find(snapshot.id)) throw new Error("Identifiant de vaisseau déjà utilisé");
      const doc = await JournalEntry.create({
        name: snapshot.name,
        ownership: { default: CONST.DOCUMENT_OWNERSHIP_LEVELS.NONE },
        flags: { [MODULE_ID]: { ship: result.ship } }
      } as never);
      if (!doc) throw new Error("Création du journal annulée");
      return result.ship;
    });
  }

  save(ship: Ship, expectedRevision: number): Promise<Ship> {
    const snapshot = structuredClone(ship);
    return this.#serialize(async () => {
      requireAuthority();
      const doc = this.#find(snapshot.id);
      const current = doc && this.#read(doc);
      if (!doc || !current) throw new Error("Vaisseau absent ou illisible (lecture seule)");
      if (current.revision !== expectedRevision) throw new Error("Révision périmée");
      const next = { ...snapshot, revision: current.revision + 1 };
      if (!Number.isSafeInteger(next.revision) || !migrateShip(next).ok)
        throw new Error("Vaisseau invalide");
      await this.#write(doc, next);
      return next;
    });
  }

  async #write(doc: Journal, ship: Ship): Promise<void> {
    requireAuthority();
    const updated = await doc.update({
      name: ship.name,
      [`flags.${MODULE_ID}.ship`]: ship
    } as never);
    if (!updated) throw new Error("Écriture du journal annulée");
  }

  delete(id: string): Promise<void> {
    return this.#serialize(async () => {
      requireAuthority();
      const doc = this.#find(id);
      if (!doc) throw new Error("Vaisseau inconnu");
      if (!this.#read(doc)) throw new Error("Vaisseau illisible : suppression interdite");
      if (!(await doc.delete())) throw new Error("Suppression du journal annulée");
      this.diagnostics.delete(doc.id!);
    });
  }

  migrate(): Promise<void> {
    return this.#serialize(async () => {
      for (const doc of game.journal?.contents ?? []) {
        const ship = this.#read(doc);
        if (!ship || !isActiveGM()) continue;
        const result = migrateShip(rawShip(doc));
        if (!result.ok || result.from === SHIP_SCHEMA_VERSION) continue;
        try {
          await this.#write(doc, ship);
        } catch (error) {
          console.error(`${MODULE_ID} | Migration du journal ${doc.id} impossible`, error);
          ui.notifications?.warn(
            `Migration du vaisseau ${ship.name} impossible : journal conservé.`
          );
        }
      }
    });
  }

  onChange(callback: () => void): () => void {
    const changed = (doc: Journal) => {
      if (rawShip(doc) !== undefined) callback();
    };
    const hooks = ["createJournalEntry", "updateJournalEntry", "deleteJournalEntry"] as const;
    const ids = hooks.map((hook) => Hooks.on(hook, changed));
    return () => hooks.forEach((hook, index) => Hooks.off(hook, ids[index]));
  }
}
