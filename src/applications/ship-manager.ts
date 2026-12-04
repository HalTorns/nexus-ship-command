// Liste des vaisseaux. Leur cycle de vie passe par le repository du MJ actif.
import { createShip, duplicateShip } from "../domain";
import type { ShipRepository } from "../repository/ship-repository";
import type { CommandService } from "../services/command-service";
import { confirmRemoval, esc, loc, newId, notifyError } from "./sheet-controls";
import { ShipSheet } from "./ship-sheet";

const { ApplicationV2, HandlebarsApplicationMixin, DialogV2 } = foundry.applications.api;

export class ShipManager extends HandlebarsApplicationMixin(ApplicationV2) {
  #search = "";
  #unsubscribe: (() => void) | null = null;
  readonly #sheets = new Map<string, ShipSheet>();

  constructor(
    readonly repository: ShipRepository,
    readonly commands: CommandService,
    readonly openBuilder?: (shipId: string) => void
  ) {
    super({});
  }

  static override DEFAULT_OPTIONS = {
    id: "nsc-ship-manager",
    classes: ["nsc", "nsc-ship-manager"],
    window: { title: "NSC.Manager.Title", icon: "fa-solid fa-shuttle-space", resizable: true },
    position: { width: 420, height: 480 },
    actions: {
      openShip: ShipManager.#onOpen,
      create: ShipManager.#onCreate,
      duplicate: ShipManager.#onDuplicate,
      remove: ShipManager.#onRemove
    }
  };

  static override PARTS = {
    main: {
      template: "modules/nexus-ship-command/templates/ship-manager.hbs",
      scrollable: [".nsc-ship-list"]
    }
  };

  protected override _canRender() {
    return game.user?.isGM === true;
  }

  override async _prepareContext() {
    return { ships: this.repository.list(), search: this.#search } as never;
  }

  override async _onFirstRender(context: never, options: never) {
    await super._onFirstRender(context, options);
    this.#unsubscribe = this.repository.onChange(() => void this.render());
  }

  override _onClose(options: never) {
    this.#unsubscribe?.();
    this.#unsubscribe = null;
    super._onClose(options);
  }

  override async _onRender(context: never, options: never) {
    await super._onRender(context, options);
    const search = this.element.querySelector<HTMLInputElement>("input[name=search]");
    if (!search) return;
    const rows = Array.from(this.element.querySelectorAll<HTMLElement>("[data-ship-id]"));
    const empty = this.element.querySelector<HTMLElement>(".nsc-empty");
    const filter = () => {
      this.#search = search.value;
      const query = this.#search.trim().toLocaleLowerCase();
      for (const row of rows) {
        row.hidden = !row
          .querySelector(".nsc-ship-label")
          ?.textContent?.toLocaleLowerCase()
          .includes(query);
      }
      if (empty) empty.hidden = rows.some((row) => !row.hidden);
    };
    search.addEventListener("input", filter);
    filter();
  }

  async #openSheet(shipId: string) {
    if (!game.user?.isGM) return;
    let sheet = this.#sheets.get(shipId);
    if (!sheet) {
      sheet = new ShipSheet(shipId, this.repository, this.commands, this.openBuilder);
      const instance = sheet;
      sheet.addEventListener(
        "close",
        () => {
          if (this.#sheets.get(shipId) === instance) this.#sheets.delete(shipId);
        },
        { once: true }
      );
      this.#sheets.set(shipId, sheet);
    }
    let opened = false;
    try {
      await sheet.render({ force: true });
      if (sheet.rendered) {
        sheet.bringToFront();
        opened = true;
      }
    } finally {
      if (!opened && this.#sheets.get(shipId) === sheet) this.#sheets.delete(shipId);
    }
  }

  static async #onOpen(this: ShipManager, _event: PointerEvent, target: HTMLElement) {
    const shipId = target.closest<HTMLElement>("[data-ship-id]")?.dataset.shipId;
    if (shipId) await this.#openSheet(shipId);
  }

  static async #onCreate(this: ShipManager) {
    const data = await DialogV2.input({
      window: { title: "NSC.Manager.Create" },
      rejectClose: false,
      content: `<label>${esc(loc("NSC.Manager.Name"))} <input name="name" required autofocus></label>`
    });
    if (typeof data?.name !== "string" || !data.name.trim()) return;
    const name = data.name.trim();
    try {
      const ship = await this.repository.create(createShip(name, newId));
      await this.#openSheet(ship.id);
    } catch (error) {
      notifyError(error);
    }
  }

  static async #onDuplicate(this: ShipManager, _event: PointerEvent, target: HTMLElement) {
    const shipId = target.closest<HTMLElement>("[data-ship-id]")?.dataset.shipId;
    const ship = shipId && this.repository.get(shipId);
    if (!ship) return;
    const data = await DialogV2.input({
      window: { title: "NSC.Manager.Duplicate" },
      rejectClose: false,
      content: `<label>${esc(loc("NSC.Manager.Name"))} <input name="name" value="${esc(ship.name)} (2)" required></label>
        <label><input type="checkbox" name="keepCrew"> ${esc(loc("NSC.Manager.KeepCrew"))}</label>
        <label><input type="checkbox" name="keepCargo"> ${esc(loc("NSC.Manager.KeepCargo"))}</label>`
    });
    if (typeof data?.name !== "string" || !data.name.trim()) return;
    const name = data.name.trim();
    try {
      const clone = duplicateShip(
        ship,
        { name, keepCrew: !!data.keepCrew, keepCargo: !!data.keepCargo },
        newId
      );
      const created = await this.repository.create(clone);
      await this.#openSheet(created.id);
    } catch (error) {
      notifyError(error);
    }
  }

  static async #onRemove(this: ShipManager, _event: PointerEvent, target: HTMLButtonElement) {
    const shipId = target.closest<HTMLElement>("[data-ship-id]")?.dataset.shipId;
    if (!shipId || !confirmRemoval(target, loc("NSC.Manager.ConfirmDelete"))) return;
    target.disabled = true;
    try {
      await this.repository.delete(shipId);
    } catch (error) {
      notifyError(error);
      await this.render();
    }
  }
}
