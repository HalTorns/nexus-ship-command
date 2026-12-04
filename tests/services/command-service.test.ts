import { afterEach, describe, expect, it, vi } from "vitest";
import type { Command } from "../../src/domain/commands";
import type { Ship } from "../../src/domain/ship";
import { CommandService } from "../../src/services/command-service";
import { populatedShip } from "../domain/ship-fixture";

const joueur = { id: "joueur", isGM: false };
const owner = "joueur";

class Acteur {
  readonly items = new Map<string, Objet>();
  readonly testUserPermission = vi.fn(
    (user: typeof joueur, level: string) => user.id === owner && level === "OWNER"
  );
  readonly createEmbeddedDocuments = vi.fn(async () => [{ id: "nouveau" }]);
}

class Objet {
  readonly id = "objet";
  readonly name = "Vivres";
  readonly img = "vivres.webp";

  readonly update = vi.fn(async () => this);
  readonly delete = vi.fn(async () => this);

  constructor(readonly system: Record<string, unknown> = {}) {}

  toObject() {
    return {
      _id: this.id,
      name: this.name,
      type: "gear",
      img: this.img,
      system: { ...this.system }
    };
  }
}

function setup(initial = populatedShip()) {
  const actor = new Acteur();
  let current = structuredClone(initial);
  const repository = {
    get: () => structuredClone(current),
    save: vi.fn(async (ship: Ship, revision: number) => {
      if (current.revision !== revision) throw new Error("Révision périmée");
      current = { ...structuredClone(ship), revision: revision + 1 };
      return current;
    }),
    list: vi.fn(),
    create: vi.fn(),
    delete: vi.fn(),
    onChange: vi.fn()
  };
  const emit = vi.fn();
  let receive: (...args: unknown[]) => void = () => {
    throw new Error("Socket indisponible");
  };
  vi.stubGlobal("game", {
    users: { activeGM: { isSelf: true }, get: () => joueur },
    documentTypes: { Item: ["gear"] },
    socket: { on: (_channel: string, handler: typeof receive) => (receive = handler), emit }
  });
  vi.stubGlobal("fromUuid", vi.fn().mockResolvedValue(actor));
  vi.stubGlobal("foundry", {
    documents: { Actor: Acteur },
    utils: {
      getProperty: (value: Record<string, unknown>, key: string) => value[key],
      randomID: () => "ligne-mj",
      equals: (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
    }
  });
  const commands = new CommandService(repository);
  commands.start();
  async function send(command: Command) {
    receive({ type: "command", command }, joueur.id);
    await vi.waitFor(
      () => {
        expect(emit).toHaveBeenCalledWith(
          "module.nexus-ship-command",
          expect.objectContaining({ requestId: command.requestId }),
          { recipients: [joueur.id] }
        );
      },
      { interval: 1 }
    );
    return emit.mock.calls.at(-1)?.[1] as unknown;
  }
  return { actor, repository, send };
}

const base = { requestId: "requete", shipId: "ship", revision: 12, actorUuid: "Actor.pilote" };
const transfer = {
  ...base,
  action: "transferItem",
  itemId: "objet",
  quantity: 2,
  line: { id: "client", nameSnapshot: "Client", quantity: 6, itemData: { name: "Client" } }
} as const;
const retrieve = { ...base, action: "retrieveCargo", cargoId: "cargo", quantity: 2 } as const;

afterEach(() => vi.unstubAllGlobals());

describe("CommandService avec l’inventaire d’un joueur", () => {
  it("enregistre les données réelles puis réduit le stock", async () => {
    const { actor, repository, send } = setup();
    const item = new Objet({ quantity: 5 });
    actor.items.set(item.id, item);
    expect(await send(transfer)).toMatchObject({ ok: true, revision: 13 });
    expect(repository.get().cargo[1]).toEqual({
      id: "ligne-mj",
      nameSnapshot: "Vivres",
      imgSnapshot: "vivres.webp",
      descriptionSnapshot: undefined,
      quantity: 2,
      itemData: { name: "Vivres", img: "vivres.webp", type: "gear", system: { quantity: 5 } }
    });
    expect(item.update).toHaveBeenCalledWith({ system: { quantity: 3 } });
    expect(repository.save.mock.invocationCallOrder[0]).toBeLessThan(
      item.update.mock.invocationCallOrder[0]
    );
  });

  it("traite un objet sans quantité comme une unité et le supprime", async () => {
    const { actor, repository, send } = setup();
    const item = new Objet();
    actor.items.set(item.id, item);
    expect(await send({ ...transfer, quantity: 1 })).toMatchObject({ ok: true });
    expect(repository.get().cargo[1].quantity).toBe(1);
    expect(item.delete).toHaveBeenCalledOnce();
    expect(item.update).not.toHaveBeenCalled();
  });

  it("refuse les commandes d’inventaire lorsque le joueur ne possède pas l’acteur", async () => {
    const { actor, repository, send } = setup();
    actor.testUserPermission.mockReturnValue(false);
    expect(await send(transfer)).toMatchObject({
      ok: false,
      reason: "Cet acteur doit être possédé"
    });
    expect(actor.testUserPermission).toHaveBeenCalledWith(joueur, "OWNER");
    expect(repository.save).not.toHaveBeenCalled();
  });

  it("refuse un objet absent ou en quantité insuffisante", async () => {
    const { actor, repository, send } = setup();
    expect(await send(transfer)).toMatchObject({
      ok: false,
      reason: "Objet introuvable sur cet acteur"
    });
    actor.items.set("objet", new Objet({ quantity: 1 }));
    expect(await send({ ...transfer, requestId: "autre" })).toMatchObject({
      ok: false,
      reason: expect.stringContaining("stock")
    });
    expect(repository.save).not.toHaveBeenCalled();
  });

  it("recrée l’objet embarqué après retrait de la cargaison", async () => {
    const { actor, repository, send } = setup();
    expect(await send(retrieve)).toMatchObject({ ok: true, revision: 13 });
    expect(repository.get().cargo).toEqual([]);
    expect(actor.createEmbeddedDocuments).toHaveBeenCalledWith("Item", [
      { name: "Caisse", type: "gear", system: { quantity: 2 } }
    ]);
    expect(repository.save.mock.invocationCallOrder[0]).toBeLessThan(
      actor.createEmbeddedDocuments.mock.invocationCallOrder[0]
    );
  });

  it("rétablit la ligne supprimée si la création Foundry est annulée", async () => {
    const { actor, repository, send } = setup();
    actor.createEmbeddedDocuments.mockResolvedValue([]);
    expect(await send(retrieve)).toMatchObject({ ok: false, revision: 14 });
    expect(repository.save.mock.calls[0][0].cargo).toEqual([]);
    expect(repository.get()).toEqual({ ...populatedShip(), revision: 14 });
  });

  it("rétablit le vaisseau si la modification de l’objet échoue", async () => {
    const { actor, repository, send } = setup();
    const item = new Objet({ quantity: 3 });
    item.update.mockRejectedValue(new Error("Modification impossible"));
    actor.items.set(item.id, item);
    expect(await send(transfer)).toMatchObject({
      ok: false,
      reason: "Modification impossible",
      revision: 14
    });
    expect(repository.get()).toEqual({ ...populatedShip(), revision: 14 });
  });

  it("laisse l’objet en place lorsque l’écriture du journal échoue", async () => {
    const { actor, repository, send } = setup();
    const item = new Objet({ quantity: 3 });
    actor.items.set(item.id, item);
    repository.save.mockRejectedValueOnce(new Error("Journal indisponible"));
    expect(await send(transfer)).toMatchObject({ ok: false, reason: "Journal indisponible" });
    expect(item.update).not.toHaveBeenCalled();
    expect(item.delete).not.toHaveBeenCalled();
  });
});
