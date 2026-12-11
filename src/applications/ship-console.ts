import {
  freeEnergy,
  MODULE_ID,
  shipEnergyState,
  STATION_CATALOG,
  stationIconPath,
  type Ship
} from "../domain";
import type { CommandAction } from "../domain/commands";
import { findStationTemplate } from "../domain/stations";
import type { ShipRepository } from "../repository/ship-repository";
import type { CommandService } from "../services/command-service";
import { confirmRemoval, loc, newId, notifyError } from "./sheet-controls";
import { t } from "../i18n";
import { playerTransferAllowed } from "./module-settings";

const { ApplicationV2, HandlebarsApplicationMixin, DialogV2 } = foundry.applications.api;
const CARGO_EXPANDED_SETTING = "cargoExpanded";

declare global {
  interface SettingConfig {
    "nexus-ship-command.cargoExpanded": Partial<Record<string, boolean>>;
  }
}

export function registerCargoExpanded() {
  game.settings?.register(MODULE_ID, CARGO_EXPANDED_SETTING, {
    scope: "client",
    config: false,
    type: Object,
    default: {}
  });
}

type Intent = CommandAction | ((ship: Ship) => CommandAction | undefined);
const targetId = (target: HTMLElement, key: "cargo" | "station") =>
  target.closest<HTMLElement>(`[data-${key}-id]`)?.getAttribute(`data-${key}-id`) ?? undefined;

function ownedCharacter() {
  const user = game.user;
  const actor = user?.character;
  return actor?.uuid && user && actor.testUserPermission(user, "OWNER") ? actor.uuid : null;
}

function cargoSnapshot(item: Item.Implementation, quantity: number) {
  const description: unknown = foundry.utils.getProperty(item.system, "description");
  const itemData: Record<string, unknown> = { ...item.toObject() };
  delete itemData._id;
  return {
    id: newId(),
    nameSnapshot: item.name,
    imgSnapshot: item.img ?? undefined,
    descriptionSnapshot: typeof description === "string" ? description : "",
    quantity,
    itemData
  };
}

async function transferQuantity(item: Item.Implementation) {
  const quantityValue: unknown = foundry.utils.getProperty(item.system, "quantity");
  const stock = quantityValue === undefined ? 1 : quantityValue;
  if (typeof stock !== "number" || !Number.isSafeInteger(stock) || stock < 1)
    throw new Error(t("Cet objet n’a pas de quantité disponible."));
  if (stock === 1) return 1;
  const data = await DialogV2.input({
    window: { title: t("Transférer un objet") },
    modal: true,
    rejectClose: false,
    ok: { label: t("Transférer") },
    content: `<label>${t("Quantité")} <input type="number" name="quantity" min="1" max="${stock}"
      step="1" value="${stock}" required autofocus></label>`
  });
  if (!data) return;
  const quantity = Number(data.quantity);
  if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > stock)
    throw new Error(t("Saisissez une quantité entière comprise dans le stock disponible."));
  return quantity;
}

export class ShipConsole extends HandlebarsApplicationMixin(ApplicationV2) {
  #activeId: string | undefined;
  #editing = false;
  #cargoExpanded = false;
  #unsubscribe: (() => void) | null = null;
  #pending = Promise.resolve(false);
  #deferredField: HTMLInputElement | HTMLSelectElement | null = null;
  #pointerHeld = false;
  #pointerListeners: AbortController | null = null;

  constructor(
    readonly repository: ShipRepository,
    readonly commands: CommandService
  ) {
    super({
      position: {
        width: Math.min(460, window.innerWidth - 40),
        height: Math.min(920, window.innerHeight - 40)
      }
    });
    const userId = game.user?.id;
    if (userId)
      this.#cargoExpanded = game.settings?.get(MODULE_ID, CARGO_EXPANDED_SETTING)[userId] ?? false;
  }

  override get title() {
    return t("Console du vaisseau");
  }

  static override DEFAULT_OPTIONS = {
    id: "nsc-ship-console",
    classes: ["nsc", "nsc-ship-console"],
    window: { title: "Console du vaisseau", icon: "fa-solid fa-shuttle-space", resizable: true },
    actions: {
      selectShip: ShipConsole.#onSelectShip,
      toggleEdit: ShipConsole.#onToggleEdit,
      createShip: ShipConsole.#onCreateShip,
      removeShip: ShipConsole.#onRemoveShip,
      pickImage: ShipConsole.#onPickImage,
      adjustEnergy: ShipConsole.#onAdjustEnergy,
      toggleLock: ShipConsole.#onToggleLock,
      addStation: ShipConsole.#onAddStation,
      removeStation: ShipConsole.#onRemoveStation,
      adjustCargo: ShipConsole.#onAdjustCargo,
      removeCargo: ShipConsole.#onRemoveCargo,
      retrieveCargo: ShipConsole.#onRetrieveCargo,
      createCargo: ShipConsole.#onCreateCargo,
      toggleCargo: ShipConsole.#onToggleCargo
    }
  };

  static override PARTS = {
    main: {
      template: "modules/nexus-ship-command/templates/ship-console.hbs",
      scrollable: [".nsc-console__body", ".nsc-console__tabs"]
    }
  };

  /** Choisit l'onglet affiché (ouverture automatique sur le vaisseau révélé). */
  selectShip(shipId: string) {
    this.#activeId = shipId;
  }

  /** Réglage « transferts » modifié : recalculer les boutons. */
  refreshIfOpen() {
    if (this.rendered) void this.render().catch(notifyError);
  }

  get #canEdit() {
    return this.#editing && game.user?.isGM === true;
  }

  override async _prepareContext({ isFirstRender }: { isFirstRender: boolean }) {
    const isGM = game.user?.isGM === true;
    const ships = this.repository.list().filter((ship) => isGM || ship.visible);
    const active = ships.find(({ id }) => id === this.#activeId) ?? ships[0];
    this.#activeId = active?.id;
    const ship = active && this.repository.get(active.id);
    return {
      isGM,
      showHeader: isGM || ships.length > 0,
      editing: this.#canEdit,
      ships: ships.map((entry) => ({ ...entry, active: entry.id === active?.id })),
      ...(ship && this.#shipContext(ship, isGM, isFirstRender))
    } as never;
  }

  #shipContext(ship: Ship, isGM: boolean, isFirstRender: boolean) {
    const free = freeEnergy(shipEnergyState(ship));
    const canAdjustEnergy = isGM || !ship.energy.locked;
    const openCargo = new Set(
      isFirstRender
        ? []
        : Array.from(
            this.element.querySelectorAll<HTMLDetailsElement>("[data-ship-body] details[open]"),
            (element) => element.closest<HTMLElement>("[data-cargo-id]")?.dataset.cargoId
          )
    );
    const canRetrieve = (isGM || playerTransferAllowed()) && !!ownedCharacter();
    return {
      ship,
      free,
      cargoExpanded: this.#cargoExpanded,
      lockHint: loc(ship.energy.locked ? "NSC.Console.Locked" : "NSC.Console.Unlocked"),
      stations: ship.equipment.map((station) => ({
        ...station,
        // Nom du catalogue non modifié : affiché dans la langue choisie.
        name:
          findStationTemplate(station.typeId)?.name === station.name
            ? t(station.name)
            : station.name,
        logo: stationIconPath(station.typeId),
        unit: station.maxEnergy > 0 ? 100 / station.maxEnergy : 0,
        filled: station.maxEnergy > 0 ? (100 * station.allocatedEnergy) / station.maxEnergy : 0,
        canDecrease: canAdjustEnergy && station.allocatedEnergy > 0,
        canIncrease: canAdjustEnergy && free > 0 && station.allocatedEnergy < station.maxEnergy
      })),
      availableStations: STATION_CATALOG.filter(
        ({ id }) => !ship.equipment.some(({ typeId }) => typeId === id)
      ).map((station) => ({ ...station, name: t(station.name) })),
      cargo: ship.cargo.map((line) => ({
        ...line,
        // Descriptions Nexus en texte simple : affichées échappées, sans interprétation HTML.
        description: line.descriptionSnapshot ?? "",
        open: openCargo.has(line.id),
        canRetrieve: canRetrieve && !!line.itemData && line.quantity > 0
      }))
    };
  }

  override async _onFirstRender(context: never, options: never) {
    await super._onFirstRender(context, options);
    this.#unsubscribe = this.repository.onChange(() => this.#refresh());
    this.#pointerListeners = new AbortController();
    const optionsForPointer = { capture: true, signal: this.#pointerListeners.signal };
    const doc = this.element.ownerDocument;
    doc.addEventListener("pointerdown", () => (this.#pointerHeld = true), optionsForPointer);
    const release = () => {
      this.#pointerHeld = false;
      const field = this.#deferredField;
      if (field && doc.activeElement !== field) setTimeout(() => this.#resumeRefresh(field));
    };
    doc.addEventListener("pointerup", release, optionsForPointer);
    doc.addEventListener("pointercancel", release, optionsForPointer);
  }

  override _onClose(options: never) {
    this.#unsubscribe?.();
    this.#unsubscribe = null;
    this.#deferredField = null;
    this.#pointerListeners?.abort();
    this.#pointerHeld = false;
    super._onClose(options);
  }

  #refresh() {
    if (!this.rendered || this.#deferredField) return;
    const root = this.element;
    const field = root.ownerDocument.activeElement;
    if (
      !(field instanceof HTMLInputElement || field instanceof HTMLSelectElement) ||
      !root.contains(field) ||
      (field instanceof HTMLInputElement && field.type === "checkbox")
    ) {
      void this.render().catch(notifyError);
      return;
    }
    this.#deferredField = field;
    field.addEventListener(
      "focusout",
      () => {
        // Un clic qui quitte le champ doit atteindre sa cible avant le rendu.
        if (!this.#pointerHeld) queueMicrotask(() => this.#resumeRefresh(field));
      },
      { once: true }
    );
  }

  #resumeRefresh(field: HTMLInputElement | HTMLSelectElement) {
    if (this.#deferredField !== field) return;
    this.#deferredField = null;
    this.#refresh();
  }

  override async _onRender(context: never, options: never) {
    await super._onRender(context, options);
    if (this.#deferredField && !this.element.contains(this.#deferredField))
      this.#deferredField = null;
    this.element.querySelectorAll<HTMLInputElement>("input[data-field]").forEach((input) => {
      input.addEventListener("change", () => this.#onField(input));
    });
    const cargo = this.element.querySelector<HTMLElement>("[data-cargo-drop]");
    cargo?.addEventListener("dragover", (event) => event.preventDefault());
    cargo?.addEventListener("drop", (event) => void this.#onDrop(event).catch(notifyError));
    this.element.querySelectorAll<HTMLImageElement>("[data-station-logo]").forEach((image) => {
      const hide = () => (image.hidden = true);
      image.addEventListener("error", hide, { once: true });
      if (image.complete && !image.naturalWidth) hide();
    });
  }

  #setCargoExpanded(expanded: boolean) {
    if (this.#cargoExpanded === expanded) return;
    this.#cargoExpanded = expanded;
    const cargo = this.rendered && this.element.querySelector<HTMLElement>("[data-cargo-drop]");
    if (cargo) {
      cargo.toggleAttribute("data-open", expanded);
      cargo.querySelector(".nsc-cargo-heading")?.setAttribute("aria-expanded", String(expanded));
      cargo.querySelector<HTMLElement>(".nsc-cargo-content")?.toggleAttribute("hidden", !expanded);
    }
    const userId = game.user?.id;
    const settings = game.settings;
    if (userId && settings) {
      const saved = settings.get(MODULE_ID, CARGO_EXPANDED_SETTING);
      void settings
        .set(MODULE_ID, CARGO_EXPANDED_SETTING, { ...saved, [userId]: expanded })
        .catch(notifyError);
    }
  }

  #run(intent: Intent, shipId = this.#activeId) {
    this.#pending = this.#pending
      .then(async () => {
        const ship = shipId && this.repository.get(shipId);
        if (!ship) throw new Error(t("Vaisseau indisponible."));
        const action = typeof intent === "function" ? intent(ship) : intent;
        if (!action) return false;
        const reply = await this.commands.execute({
          ...action,
          requestId: newId(),
          shipId: ship.id,
          revision: ship.revision
        });
        if (!reply.ok) {
          const code = /^Commande refusée : (\w+)$/.exec(reply.reason)?.[1];
          const key = `NSC.Console.Errors.${code}`;
          const reason = code && loc(key) !== key ? loc(key) : reply.reason;
          throw new Error(reason);
        }
        return true;
      })
      .catch((error: unknown) => {
        notifyError(error);
        this.#refresh();
        return false;
      });
    return this.#pending;
  }

  #onField(input: HTMLInputElement) {
    if (!this.#canEdit) return;
    if (!input.reportValidity() || (input.type === "text" && !input.value.trim())) {
      if (input.validity.valid) notifyError(t("Saisissez un nom."));
      this.#refresh();
      return;
    }
    const field = input.dataset.field;
    if (field === "name") return this.#run({ action: "rename", name: input.value.trim() });
    if (field === "visible") return this.#run({ action: "setVisible", visible: input.checked });
    if (field === "capacity")
      return this.#run({ action: "setEnergyCapacity", capacity: input.valueAsNumber });
    const equipmentId = targetId(input, "station");
    if (!equipmentId) return;
    const update =
      field === "stationName" ? { name: input.value.trim() } : { maxEnergy: input.valueAsNumber };
    return this.#run({ action: "updateStation", equipmentId, update });
  }

  async #onDrop(event: DragEvent) {
    event.preventDefault();
    const shipId = this.#activeId;
    const data = foundry.applications.ux.TextEditor.implementation.getDragEventData(event);
    if (!shipId || !data || typeof data !== "object" || !("type" in data) || data.type !== "Item")
      return;
    const item = "uuid" in data && typeof data.uuid === "string" ? await fromUuid(data.uuid) : null;
    if (!(item instanceof foundry.documents.Item) || !item.id || !item.uuid)
      throw new Error(loc("NSC.Console.ItemMissing"));
    const itemUuid = item.uuid;
    const user = game.user;
    if (!user) return;
    const actor = item.parent;
    let intent: Intent;
    if (actor instanceof foundry.documents.Actor && actor.items.get(item.id) === item) {
      if (!user.isGM && !playerTransferAllowed())
        throw new Error(t("Le MJ a désactivé les transferts de cargaison."));
      const actorUuid = actor.uuid;
      if (!actorUuid || !actor.testUserPermission(user, "OWNER"))
        throw new Error(t("Vous devez posséder cet acteur pour transférer son objet."));
      const quantity = await transferQuantity(item);
      if (quantity === undefined) return;
      intent = {
        action: "transferItem",
        actorUuid,
        itemId: item.id,
        quantity,
        line: cargoSnapshot(item, quantity)
      };
    } else if (user.isGM && !item.parent && !item.pack) {
      intent = (ship) => {
        const existing = ship.cargo.find((line) => line.itemUuid === itemUuid && line.itemData);
        return existing
          ? { action: "setCargoQuantity", cargoId: existing.id, quantity: existing.quantity + 1 }
          : { action: "addCargo", line: { ...cargoSnapshot(item, 1), itemUuid } };
      };
    } else {
      throw new Error(t("Glissez un objet de l’inventaire d’un acteur que vous possédez."));
    }
    if (!(await this.#run(intent, shipId)) || this.#activeId !== shipId) return;
    this.#setCargoExpanded(true);
  }

  static async #onSelectShip(this: ShipConsole, _event: PointerEvent, target: HTMLElement) {
    this.#activeId = target.dataset.shipId;
    await this.render();
  }

  static async #onToggleEdit(this: ShipConsole) {
    if (!game.user?.isGM) return;
    this.#editing = !this.#editing;
    await this.render();
  }

  static async #onCreateShip(this: ShipConsole) {
    if (!this.#canEdit) return;
    try {
      const data = await DialogV2.input({
        window: { title: t("Créer un vaisseau") },
        modal: true,
        rejectClose: false,
        ok: { label: t("Créer") },
        content: `<label>${t("Nom")} <input name="name" required autofocus></label>`
      });
      if (typeof data?.name !== "string" || !data.name.trim()) return;
      const ship = await this.commands.createShip(data.name.trim());
      this.#activeId = ship.id;
      await this.render();
    } catch (error) {
      notifyError(error);
    }
  }

  static async #onRemoveShip(this: ShipConsole, _event: PointerEvent, target: HTMLButtonElement) {
    const shipId = this.#activeId;
    if (!this.#canEdit || !shipId || !confirmRemoval(target, t("Confirmer la suppression"))) return;
    target.disabled = true;
    try {
      await this.commands.deleteShip(shipId);
    } catch (error) {
      notifyError(error);
      this.#refresh();
    }
  }

  static async #onPickImage(this: ShipConsole) {
    const ship = this.#activeId && this.repository.get(this.#activeId);
    if (!this.#canEdit || !ship) return;
    const FilePicker = foundry.applications.apps.FilePicker.implementation;
    try {
      await new FilePicker({
        type: "image",
        current: ship.img ?? "",
        callback: (img: string) => void this.#run({ action: "setImage", img }, ship.id)
      }).render(true);
    } catch (error) {
      notifyError(error);
    }
  }

  static async #onAdjustEnergy(this: ShipConsole, _event: PointerEvent, target: HTMLElement) {
    const equipmentId = targetId(target, "station");
    const delta = Number(target.dataset.delta);
    await this.#run((ship) => {
      const station = ship.equipment.find(({ id }) => id === equipmentId);
      if (!station) return;
      const amount = station.allocatedEnergy + delta;
      if (amount < 0 || amount > station.maxEnergy || delta > freeEnergy(shipEnergyState(ship)))
        return;
      return { action: "allocateEnergy", equipmentId: station.id, amount };
    });
  }

  static async #onToggleLock(this: ShipConsole) {
    if (!game.user?.isGM) return;
    await this.#run((ship) => ({ action: "setEnergyLocked", locked: !ship.energy.locked }));
  }

  static async #onAddStation(this: ShipConsole) {
    const shipId = this.#activeId;
    if (!this.#canEdit || !shipId) return;
    const typeId = this.element.querySelector<HTMLSelectElement>("select[name=station]")?.value;
    const template = STATION_CATALOG.find(({ id }) => id === typeId);
    if (template) {
      await this.#run(
        (ship) =>
          ship.equipment.some((entry) => entry.typeId === template.id)
            ? undefined
            : { action: "addStation", station: { ...template, typeId: template.id, id: newId() } },
        shipId
      );
    } else if (typeId === "custom") {
      await this.#addCustomStation(shipId).catch(notifyError);
    }
  }

  async #addCustomStation(shipId: string) {
    const data = await DialogV2.input({
      window: { title: t("Fonction personnalisée") },
      modal: true,
      rejectClose: false,
      ok: { label: t("Ajouter") },
      content: `<label>${t("Nom")} <input name="name" required autofocus></label>
        <label>${t("Icône Font Awesome")} <input name="icon" value="fa-solid fa-circle" required></label>
        <label>${t("Énergie max.")} <input type="number" name="maxEnergy" min="0" step="1" value="0" required></label>`
    });
    if (typeof data?.name !== "string" || !data.name.trim()) return;
    const icon = typeof data.icon === "string" ? data.icon.trim() : "";
    await this.#run(
      {
        action: "addStation",
        station: {
          id: newId(),
          typeId: "custom",
          name: data.name.trim(),
          icon: icon || "fa-solid fa-circle",
          maxEnergy: Number(data.maxEnergy)
        }
      },
      shipId
    );
  }

  static async #onRemoveStation(
    this: ShipConsole,
    _event: PointerEvent,
    target: HTMLButtonElement
  ) {
    const equipmentId = targetId(target, "station");
    if (!this.#canEdit || !equipmentId || !confirmRemoval(target, t("Confirmer la suppression")))
      return;
    target.disabled = true;
    await this.#run({ action: "removeStation", equipmentId });
  }

  static async #onAdjustCargo(this: ShipConsole, _event: PointerEvent, target: HTMLElement) {
    if (!game.user?.isGM) return;
    const cargoId = targetId(target, "cargo");
    const delta = Number(target.dataset.delta);
    await this.#run((ship) => {
      const line = ship.cargo.find(({ id }) => id === cargoId);
      if (!line || line.quantity + delta < 0) return;
      return { action: "setCargoQuantity", cargoId: line.id, quantity: line.quantity + delta };
    });
  }

  static async #onRemoveCargo(this: ShipConsole, _event: PointerEvent, target: HTMLButtonElement) {
    const cargoId = targetId(target, "cargo");
    if (!game.user?.isGM || !cargoId || !confirmRemoval(target, t("Confirmer la suppression")))
      return;
    target.disabled = true;
    await this.#run({ action: "removeCargo", cargoId });
  }

  static #onToggleCargo(this: ShipConsole) {
    this.#setCargoExpanded(!this.#cargoExpanded);
  }

  static async #onCreateCargo(this: ShipConsole) {
    const shipId = this.#activeId;
    if (!shipId) return;
    const data = (await DialogV2.input({
      window: { title: t("Créer un objet") },
      modal: true,
      rejectClose: false,
      ok: { label: t("Créer") },
      content: `<div class="nsc-create-cargo">
        <label>${t("Nom")} <input type="text" name="name" maxlength="200" required autofocus></label>
        <label>${t("Image")} <file-picker name="img" type="image"></file-picker></label>
        <label>${t("Quantité")} <input type="number" name="quantity" min="1" step="1" value="1" required></label>
        <label>${t("Description")} <textarea name="description" rows="4" maxlength="20000"></textarea></label>
      </div>`
    })) as Record<string, unknown> | null;
    if (!data) return;
    const img = typeof data.img === "string" ? data.img.trim() : "";
    const created = await this.#run(
      {
        action: "createCargo",
        cargo: {
          id: newId(),
          name: String(data.name ?? ""),
          description: String(data.description ?? ""),
          quantity: Number(data.quantity),
          ...(img && { img })
        }
      },
      shipId
    );
    if (created && this.#activeId === shipId) this.#setCargoExpanded(true);
  }

  static async #onRetrieveCargo(this: ShipConsole, _event: PointerEvent, target: HTMLElement) {
    const cargoId = targetId(target, "cargo");
    const actorUuid = ownedCharacter();
    if (!cargoId || !actorUuid) return;
    await this.#run({ action: "retrieveCargo", cargoId, actorUuid, quantity: 1 });
  }
}
