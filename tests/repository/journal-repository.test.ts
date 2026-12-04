import { afterEach, expect, it, vi } from "vitest";
import { JournalRepository, ownershipUpdate } from "../../src/repository/journal-repository";
import { populatedShip, shipV2 } from "../domain/ship-fixture";

const ownership = { NONE: 0, OBSERVER: 2 };
const flag = "flags.nexus-ship-command.ship";
const joueur = { isGM: false };
const mj = { isGM: true };

function journal(raw: () => unknown, initialLevel: number, overrides: Record<string, number> = {}) {
  return {
    id: "journal",
    ownership: { default: initialLevel, ...overrides },
    getFlag: vi.fn(raw),
    testUserPermission: vi.fn(function (
      this: { ownership: { default: number } },
      user: typeof joueur,
      permission: string
    ) {
      return (
        user.isGM || (permission === "OBSERVER" && this.ownership.default >= ownership.OBSERVER)
      );
    }),
    update: vi.fn(async function (
      this: { ownership: { default: number } },
      changes: { ownership?: { value: { default: number } } }
    ) {
      if (changes.ownership) this.ownership = changes.ownership.value;
      return {};
    })
  };
}

function setup(doc: ReturnType<typeof journal>, user = mj) {
  vi.stubGlobal("game", {
    user,
    journal: { contents: [doc], filter: [doc].filter.bind([doc]) },
    users: { activeGM: { isSelf: user.isGM } }
  });
  vi.stubGlobal("CONST", { DOCUMENT_OWNERSHIP_LEVELS: ownership });
  vi.stubGlobal("_replace", (value: unknown) => ({ value }));
  return new JournalRepository();
}

afterEach(() => vi.unstubAllGlobals());

it("calcule le remplacement exact de la table des permissions sans modifier la source", () => {
  const overrides = { default: ownership.OBSERVER, joueur: 3, autre: 0 };
  expect(ownershipUpdate(overrides, ownership.OBSERVER)).toEqual({ default: ownership.OBSERVER });
  expect(ownershipUpdate(overrides, ownership.NONE)).toEqual({ default: ownership.NONE });
  expect(overrides).toEqual({ default: ownership.OBSERVER, joueur: 3, autre: 0 });
  expect(ownershipUpdate({ default: ownership.NONE }, ownership.NONE)).toBeUndefined();
});

it("donne accès en lecture au joueur selon la permission de chaque journal", () => {
  const visible = populatedShip();
  const doc = journal(() => visible, ownership.OBSERVER);
  const repository = setup(doc, joueur);
  expect(repository.get(visible.id)).toEqual(visible);
  expect(repository.list()).toEqual([
    {
      id: visible.id,
      name: visible.name,
      img: visible.img,
      visible: true,
      revision: visible.revision
    }
  ]);
  doc.testUserPermission.mockReturnValue(false);
  expect(repository.get(visible.id)).toBeNull();
  expect(repository.list()).toEqual([]);
});

it("applique la permission par défaut et retire les exceptions à la sauvegarde", async () => {
  const visible = populatedShip();
  const doc = journal(() => visible, ownership.OBSERVER, { joueur: 3 });
  const repository = setup(doc);
  const create = vi.fn().mockResolvedValue(doc);
  vi.stubGlobal("JournalEntry", { create });
  await repository.create({ ...visible, id: "autre" });
  expect(create).toHaveBeenCalledWith(
    expect.objectContaining({ ownership: { default: ownership.OBSERVER } })
  );
  const hidden = await repository.save({ ...visible, visible: false }, visible.revision);
  expect(hidden.revision).toBe(visible.revision + 1);
  expect(doc.update).toHaveBeenCalledWith({
    name: hidden.name,
    ownership: { value: { default: ownership.NONE } },
    [flag]: { value: hidden }
  });
  expect(doc.ownership).toEqual({ default: ownership.NONE });
});

it("remplace intégralement le flag v2 pendant la migration et masque le journal", async () => {
  const doc = journal(shipV2, ownership.OBSERVER);
  const repository = setup(doc);
  const migrated = { ...populatedShip(), visible: false };
  await repository.migrate();
  expect(doc.update).toHaveBeenCalledOnce();
  expect(doc.update).toHaveBeenCalledWith({
    name: migrated.name,
    ownership: { value: { default: ownership.NONE } },
    [flag]: { value: migrated }
  });
});

it("normalise aussi un journal déjà en v3, sans réécriture à la migration suivante", async () => {
  const ship = populatedShip();
  const doc = journal(() => ship, ownership.OBSERVER, { joueur: 0 });
  const repository = setup(doc);
  await repository.migrate();
  expect(doc.ownership).toEqual({ default: ownership.OBSERVER });
  await repository.migrate();
  expect(doc.update).toHaveBeenCalledOnce();
});
