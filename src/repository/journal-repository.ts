import { MODULE_ID, migrateShip, SHIP_SCHEMA_VERSION, type Ship } from "../domain";
import type { ShipRepository, ShipSummary } from "./ship-repository";
import { N_, t } from "../i18n";

type Journal = JournalEntry.Implementation;
const rawShip = (doc: Journal): unknown => doc.getFlag(MODULE_ID as never, "ship" as never);
export const isActiveGM = (): boolean => game.users?.activeGM?.isSelf === true;

const defaultOwnership = (ship: Ship) =>
  ship.visible ? CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER : CONST.DOCUMENT_OWNERSHIP_LEVELS.NONE;

export function ownershipUpdate(ownership: Readonly<Record<string, number>>, level: number) {
  if (
    Object.keys(ownership).length === 1 &&
    Object.hasOwn(ownership, "default") &&
    ownership.default === level
  )
    return undefined;
  return { default: level };
}

const canRead = (doc: Journal): boolean =>
  !!game.user && doc.testUserPermission(game.user, "OBSERVER");

function requireAuthority(): void {
  if (!isActiveGM()) throw new Error(N_("Écriture réservée au MJ actif"));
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
      const message = t("Vaisseau illisible ({id}) : {code}. Journal conservé en lecture seule.", {
        id: doc.id ?? "",
        code: result.error.code
      });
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
      throw new Error(N_("Identifiant de vaisseau dupliqué : écriture impossible"));
    return matches[0];
  }

  list(): ShipSummary[] {
    return (game.journal?.contents ?? []).flatMap((doc) => {
      if (!canRead(doc)) return [];
      const ship = this.#read(doc);
      return ship
        ? [
            {
              id: ship.id,
              name: ship.name,
              img: ship.img,
              visible: ship.visible,
              revision: ship.revision
            }
          ]
        : [];
    });
  }

  get(id: string): Ship | null {
    const doc = this.#find(id);
    return doc && canRead(doc) ? this.#read(doc) : null;
  }

  create(ship: Ship): Promise<Ship> {
    const snapshot = structuredClone(ship);
    return this.#serialize(async () => {
      requireAuthority();
      const result = migrateShip(snapshot);
      if (!result.ok) throw new Error(N_("Vaisseau invalide"));
      if (this.#find(snapshot.id)) throw new Error(N_("Identifiant de vaisseau déjà utilisé"));
      const doc = await JournalEntry.create({
        name: snapshot.name,
        ownership: { default: defaultOwnership(result.ship) },
        flags: { [MODULE_ID]: { ship: result.ship } }
      } as never);
      if (!doc) throw new Error(N_("Création du journal annulée"));
      return result.ship;
    });
  }

  save(ship: Ship, expectedRevision: number): Promise<Ship> {
    const snapshot = structuredClone(ship);
    return this.#serialize(async () => {
      requireAuthority();
      const doc = this.#find(snapshot.id);
      const current = doc && this.#read(doc);
      if (!doc || !current) throw new Error(N_("Vaisseau absent ou illisible (lecture seule)"));
      if (current.revision !== expectedRevision) throw new Error(N_("Révision périmée"));
      const next = { ...snapshot, revision: current.revision + 1 };
      if (!Number.isSafeInteger(next.revision) || !migrateShip(next).ok)
        throw new Error(N_("Vaisseau invalide"));
      await this.#write(doc, next);
      return next;
    });
  }

  async #write(doc: Journal, ship: Ship): Promise<void> {
    requireAuthority();
    const ownership = ownershipUpdate(doc.ownership, defaultOwnership(ship));
    const updated = await doc.update({
      name: ship.name,
      ...(ownership && { ownership: _replace(ownership) }),
      [`flags.${MODULE_ID}.ship`]: _replace(ship)
    } as never);
    if (!updated) throw new Error(N_("Écriture du journal annulée"));
  }

  delete(id: string): Promise<void> {
    return this.#serialize(async () => {
      requireAuthority();
      const doc = this.#find(id);
      if (!doc) throw new Error(N_("Vaisseau inconnu"));
      if (!this.#read(doc)) throw new Error(N_("Vaisseau illisible : suppression interdite"));
      if (!(await doc.delete())) throw new Error(N_("Suppression du journal annulée"));
      this.diagnostics.delete(doc.id!);
    });
  }

  migrate(): Promise<void> {
    return this.#serialize(async () => {
      if (!isActiveGM()) return;
      for (const doc of game.journal?.contents ?? []) {
        if (!isActiveGM()) return;
        const ship = this.#read(doc);
        if (!ship) continue;
        const result = migrateShip(rawShip(doc));
        if (!result.ok) continue;
        if (
          result.from === SHIP_SCHEMA_VERSION &&
          !ownershipUpdate(doc.ownership, defaultOwnership(ship))
        )
          continue;
        try {
          await this.#write(doc, ship);
        } catch (error) {
          console.error(`${MODULE_ID} | Migration du journal ${doc.id} impossible`, error);
          ui.notifications?.warn(
            t("Migration du vaisseau {name} impossible : journal conservé.", { name: ship.name })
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
