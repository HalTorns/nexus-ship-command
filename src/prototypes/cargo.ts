// P0-E : fenêtre ApplicationV2 + Handlebars ; dépôt d'un Item par UUID, quantité gérée par le module.
import { MODULE_ID } from "../domain";

export interface CargoEntry {
  uuid: string;
  name: string; // instantané pour le repli si la source disparaît
  img: string;
  quantity: number;
}

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

const cargoOf = (ship: JournalEntry.Implementation) =>
  (ship.getFlag(MODULE_ID as never, "cargo" as never) as CargoEntry[] | undefined) ?? [];

export async function addToCargo(ship: JournalEntry.Implementation, uuid: string, quantity = 1) {
  const item = (await fromUuid(uuid)) as Item.Implementation | null;
  if (!item || item.documentName !== "Item") throw new Error(`pas un Item : ${uuid}`);
  const cargo = cargoOf(ship);
  const found = cargo.find((c) => c.uuid === uuid);
  const next = found
    ? cargo.map((c) => (c === found ? { ...c, quantity: c.quantity + quantity } : c))
    : [...cargo, { uuid, name: item.name, img: item.img ?? "", quantity }];
  await ship.update({ flags: { [MODULE_ID]: { cargo: next } } } as never);
  return next;
}

/** Résout chaque entrée ; une source supprimée garde son instantané et est signalée. */
export const resolveCargo = (ship: JournalEntry.Implementation) =>
  cargoOf(ship).map((c) => ({ ...c, missing: fromUuidSync(c.uuid) === null }));

export class CargoWindow extends HandlebarsApplicationMixin(ApplicationV2) {
  constructor(readonly ship: JournalEntry.Implementation) {
    super({ id: `nsc-p0-cargo-${ship.id}` });
  }

  static override DEFAULT_OPTIONS = {
    classes: ["nsc"],
    window: { title: "NSC · Cargaison (P0)" },
    position: { width: 360 }
  };

  static override PARTS = {
    main: { template: `modules/${MODULE_ID}/templates/p0-cargo.hbs` }
  };

  override async _prepareContext() {
    return { entries: resolveCargo(this.ship) } as never;
  }

  override async _onRender(context: never, options: never) {
    await super._onRender(context, options);
    this.element.addEventListener("dragover", (e) => e.preventDefault());
    this.element.addEventListener("drop", async (e) => {
      const data = foundry.applications.ux.TextEditor.implementation.getDragEventData(e) as {
        type?: string;
        uuid?: string;
      };
      if (data.type !== "Item" || !data.uuid) return;
      await addToCargo(this.ship, data.uuid);
      void this.render();
    });
  }
}
