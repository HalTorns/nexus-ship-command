import {
  DEFAULT_STATION_RADIUS,
  freeEnergy,
  RESOURCE_TEMPLATES,
  shipEnergyState,
  STATION_CATALOG,
  stationIconPath,
  type Resource,
  type Ship
} from "../domain";
import type { CommandAction } from "../domain/commands";
import type { ShipRepository } from "../repository/ship-repository";
import type { CommandService } from "../services/command-service";
import { confirmRemoval, esc, loc, newId, notifyError } from "./sheet-controls";

const { ApplicationV2, HandlebarsApplicationMixin, DialogV2 } = foundry.applications.api;
const sheetFields = "input[data-field], textarea[data-field], select[name]";

/** Valeurs de départ des modèles suggérés ; rien n'est obligatoire (spec §10.1). */
const TEMPLATE_DEFAULTS: Record<string, Partial<Resource>> = {
  hull: { icon: "fa-solid fa-shield-halved", value: 100, min: 0, max: 100, unit: "%" },
  fuel: { icon: "fa-solid fa-gas-pump", value: 100, min: 0, max: 100, unit: "u" },
  oxygen: { icon: "fa-solid fa-lungs", value: 100, min: 0, max: 100, unit: "%" },
  ammo: { icon: "fa-solid fa-burst", value: 0, min: 0 },
  temperature: { icon: "fa-solid fa-temperature-half", value: 20, min: -100, unit: "°C" },
  shields: { icon: "fa-solid fa-shield", value: 100, min: 0, max: 100, unit: "%" }
};

function plainText(html: string): string {
  const template = document.createElement("template");
  template.innerHTML = html;
  template.content.querySelectorAll("script, style").forEach((node) => node.remove());
  template.content.querySelectorAll("br, p, li").forEach((node) => node.after("\n"));
  return template.content.textContent?.trim() ?? "";
}

function fieldSelector(field: HTMLElement): string {
  const row = field.closest<HTMLElement>("[data-station-id], [data-resource-id]");
  const scope = row?.dataset.stationId
    ? `[data-station-id="${CSS.escape(row.dataset.stationId)}"] `
    : row?.dataset.resourceId
      ? `[data-resource-id="${CSS.escape(row.dataset.resourceId)}"] `
      : "";
  const key = field.dataset.field;
  return key
    ? `${scope}[data-field="${CSS.escape(key)}"]`
    : `select[name="${CSS.escape(field.getAttribute("name") ?? "")}"]`;
}

export class ShipSheet extends HandlebarsApplicationMixin(ApplicationV2) {
  #unsubscribe: (() => void) | null = null;
  #renderedRevision: number | undefined;
  #pending: Promise<void> = Promise.resolve();
  #deferredField: HTMLElement | null = null;

  constructor(
    readonly shipId: string,
    readonly repository: ShipRepository,
    readonly commands: CommandService,
    readonly openBuilder?: (shipId: string) => void
  ) {
    super({ id: `nsc-ship-sheet-${shipId}` });
  }

  static override DEFAULT_OPTIONS = {
    classes: ["nsc", "nsc-ship-sheet"],
    window: { title: "NSC.Sheet.Title", icon: "fa-solid fa-shuttle-space", resizable: true },
    position: { width: 1000, height: 720 },
    actions: {
      pickImage: ShipSheet.#onPickImage,
      openBuilder: ShipSheet.#onOpenBuilder,
      adjustCargo: ShipSheet.#onAdjustCargo,
      removeCargo: ShipSheet.#onRemoveCargo,
      adjustEnergy: ShipSheet.#onAdjustEnergy,
      toggleLock: ShipSheet.#onToggleLock,
      addStation: ShipSheet.#onAddStation,
      removeStation: ShipSheet.#onRemoveStation,
      addResource: ShipSheet.#onAddResource,
      moveResource: ShipSheet.#onMoveResource,
      removeResource: ShipSheet.#onRemoveResource
    }
  };

  static override PARTS = {
    main: {
      template: "modules/nexus-ship-command/templates/ship-sheet.hbs",
      scrollable: [".nsc-sheet__panels", ".nsc-resource-table"]
    }
  };

  get ship() {
    return this.repository.get(this.shipId);
  }

  protected override _canRender() {
    return game.user?.isGM === true && this.ship !== null;
  }

  override async _prepareContext({ isFirstRender }: { isFirstRender: boolean }) {
    const ship = this.ship;
    if (!ship) return {};
    this.#renderedRevision = ship.revision;
    const details = new Map(
      isFirstRender
        ? []
        : Array.from(
            this.element.querySelectorAll<HTMLDetailsElement>("details[data-disclosure]"),
            (el) => [el.dataset.disclosure, el.open] as const
          )
    );
    const free = freeEnergy(shipEnergyState(ship));
    const stations = ship.equipment.map((station) => ({
      ...station,
      logo: stationIconPath(station.typeId)
    }));
    return {
      ship,
      free,
      stations,
      canOpenBuilder: !!this.openBuilder,
      panels: {
        description: details.get("description") ?? true,
        cargo: details.get("cargo") ?? true,
        energy: details.get("energy") ?? true,
        stations: details.get("stations") ?? false,
        resources: details.get("resources") ?? false
      },
      cargo: ship.cargo.map((line) => ({
        ...line,
        sourceUnavailable: !!line.itemUuid && !fromUuidSync(line.itemUuid, { strict: false }),
        description: plainText(line.descriptionSnapshot ?? ""),
        open: details.get(`cargo-${line.id}`) ?? false
      })),
      consumers: stations
        .filter((station) => station.maxEnergy > 0)
        .map((station) => ({
          ...station,
          unit: 100 / station.maxEnergy,
          filled: 100 * (station.allocatedEnergy / station.maxEnergy),
          canIncrease: free > 0 && station.allocatedEnergy < station.maxEnergy
        })),
      availableStations: STATION_CATALOG.filter(
        ({ id }) => !stations.some(({ typeId }) => typeId === id)
      ),
      templates: RESOURCE_TEMPLATES.map((t) => ({ id: t.id, label: loc(t.labelKey) })),
      lockHint: loc(ship.energy.locked ? "NSC.Sheet.Locked" : "NSC.Sheet.Unlocked")
    } as never;
  }

  override async _onFirstRender(context: never, options: never) {
    await super._onFirstRender(context, options);
    this.#unsubscribe = this.repository.onChange(() => {
      const ship = this.ship;
      if (!ship) void this.close();
      else if (ship.revision !== this.#renderedRevision) this.#refresh();
    });
  }

  override _onClose(options: never) {
    this.#unsubscribe?.();
    this.#unsubscribe = null;
    this.#deferredField = null;
    super._onClose(options);
  }

  #refresh() {
    const root = this.element;
    if (!root || this.#deferredField) return;
    const doc = root.ownerDocument;
    const field = doc.activeElement;
    if (!(field instanceof HTMLElement) || !root.contains(field) || !field.matches(sheetFields)) {
      void this.render().catch(notifyError);
      return;
    }

    this.#deferredField = field;
    field.addEventListener(
      "focusout",
      (event) => {
        if (this.#deferredField !== field) return;
        this.#deferredField = null;
        const next = event.relatedTarget ?? field;
        const selector =
          next instanceof HTMLElement && root.contains(next) && next.matches(sheetFields)
            ? fieldSelector(next)
            : null;
        void this.render()
          .then(() => {
            if (
              selector &&
              this.rendered &&
              (doc.activeElement === doc.body || doc.activeElement === this.element)
            )
              this.element.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true });
          })
          .catch(notifyError);
      },
      { once: true }
    );
  }

  override async _onRender(context: never, options: never) {
    await super._onRender(context, options);
    if (this.#deferredField && !this.element.contains(this.#deferredField))
      this.#deferredField = null;
    this.element
      .querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("[data-field]")
      .forEach((el) => el.addEventListener("change", () => void this.#onField(el)));
    const cargo = this.element.querySelector<HTMLElement>("[data-disclosure=cargo]");
    cargo?.addEventListener("dragover", (event) => event.preventDefault());
    cargo?.addEventListener("drop", (event) => void this.#onDrop(event));
    this.element.querySelectorAll<HTMLImageElement>("[data-station-logo]").forEach((img) => {
      const hide = () => {
        img.hidden = true;
      };
      img.addEventListener("error", hide, { once: true });
      if (img.complete && img.naturalWidth === 0) hide();
    });
  }

  run(intent: CommandAction | ((ship: Ship) => CommandAction | undefined)) {
    this.#pending = this.#pending
      .then(async () => {
        const ship = this.ship;
        if (!ship || !game.user?.isGM) return;
        const action = typeof intent === "function" ? intent(ship) : intent;
        if (!action) return;
        const reply = await this.commands.execute({
          ...action,
          requestId: newId(),
          shipId: ship.id,
          revision: ship.revision
        });
        if (reply.ok) return;
        const reason = reply.reason.replace(/^Commande refusée : (\w+)$/, (full, code: string) => {
          const key = `NSC.Sheet.Errors.${code}`;
          return game.i18n?.has(key) ? loc(key) : full;
        });
        ui.notifications?.error(`${loc("NSC.Manager.Refused")} : ${reason}`);
        this.#refresh();
      })
      .catch((error: unknown) => {
        notifyError(error);
        this.#refresh();
      });
    return this.#pending;
  }

  #onField(el: HTMLInputElement | HTMLTextAreaElement) {
    const field = el.dataset.field;
    const raw = el.value;
    if (field === "name") return this.run({ action: "rename", name: raw.trim() });
    if (field === "factionLabel") return this.run({ action: "setFaction", factionLabel: raw });
    if (field === "description") return this.run({ action: "setDescription", description: raw });
    if (el instanceof HTMLInputElement && field === "capacity")
      return this.run({ action: "setEnergyCapacity", capacity: el.valueAsNumber });
    const equipmentId = el.closest<HTMLElement>("[data-station-id]")?.dataset.stationId;
    if (el instanceof HTMLInputElement && equipmentId) {
      if (field === "stationName")
        return this.run({ action: "updateStation", equipmentId, update: { name: raw.trim() } });
      if (field === "maxEnergy" || field === "radius")
        return this.run({
          action: "updateStation",
          equipmentId,
          update: { [field]: el.valueAsNumber }
        });
    }
    const resourceId = el.closest<HTMLElement>("[data-resource-id]")?.dataset.resourceId;
    if (el instanceof HTMLInputElement && field && resourceId)
      return this.#updateResource(el, field, resourceId);
  }

  #updateResource(el: HTMLInputElement, field: string, resourceId: string) {
    const raw = el.type === "checkbox" ? el.checked : el.value;
    if (field === "resName")
      return this.run({ action: "renameResource", resourceId, name: String(raw) });
    const numeric = ["value", "min", "max", "precision"].includes(field);
    // Une borne vide est transmise par null.
    const value = numeric ? (raw === "" ? null : Number(raw)) : raw;
    if (numeric && value !== null && !Number.isFinite(value)) {
      ui.notifications?.error(loc("NSC.Manager.NotANumber"));
      return this.#refresh();
    }
    return this.run({ action: "updateResource", resourceId, update: { [field]: value } });
  }

  async #onDrop(event: DragEvent) {
    event.preventDefault();
    try {
      const data = foundry.applications.ux.TextEditor.implementation.getDragEventData(event);
      if (
        !data ||
        typeof data !== "object" ||
        !("type" in data) ||
        data.type !== "Item" ||
        !("uuid" in data) ||
        typeof data.uuid !== "string"
      )
        return;
      const item = await fromUuid(data.uuid);
      if (!(item instanceof foundry.documents.Item) || !item.uuid)
        throw new Error(loc("NSC.Sheet.ItemMissing"));
      const itemUuid = item.uuid;
      const description: unknown = foundry.utils.getProperty(item.system, "description");
      const line = {
        id: newId(),
        itemUuid,
        nameSnapshot: item.name,
        imgSnapshot: item.img ?? undefined,
        descriptionSnapshot: typeof description === "string" ? description : "",
        quantity: 1
      };
      await this.run((ship) => {
        const existing = ship.cargo.find((entry) => entry.itemUuid === itemUuid);
        return existing
          ? { action: "setCargoQuantity", cargoId: existing.id, quantity: existing.quantity + 1 }
          : { action: "addCargo", line };
      });
    } catch (error) {
      notifyError(error);
    }
  }

  static async #onPickImage(this: ShipSheet) {
    const ship = this.ship;
    if (!ship) return;
    const FilePicker = foundry.applications.apps.FilePicker.implementation;
    await new FilePicker({
      type: "image",
      current: ship.img ?? "",
      callback: (img: string) => void this.run({ action: "setImage", img })
    }).render(true);
  }

  static #onOpenBuilder(this: ShipSheet) {
    this.openBuilder?.(this.shipId);
  }

  static async #onAdjustCargo(this: ShipSheet, _event: PointerEvent, target: HTMLElement) {
    const cargoId = target.closest<HTMLElement>("[data-cargo-id]")?.dataset.cargoId;
    const delta = Number(target.dataset.delta);
    await this.run((ship) => {
      const line = ship.cargo.find(({ id }) => id === cargoId);
      if (!line || line.quantity + delta < 0) return;
      return { action: "setCargoQuantity", cargoId: line.id, quantity: line.quantity + delta };
    });
  }

  static async #onRemoveCargo(this: ShipSheet, _event: PointerEvent, target: HTMLButtonElement) {
    const cargoId = target.closest<HTMLElement>("[data-cargo-id]")?.dataset.cargoId;
    if (!cargoId || !confirmRemoval(target, loc("NSC.Manager.ConfirmDelete"))) return;
    target.disabled = true;
    await this.run({ action: "removeCargo", cargoId });
  }

  static async #onAdjustEnergy(this: ShipSheet, _event: PointerEvent, target: HTMLElement) {
    const equipmentId = target.closest<HTMLElement>("[data-energy-id]")?.dataset.energyId;
    const delta = Number(target.dataset.delta);
    await this.run((ship) => {
      const station = ship.equipment.find(({ id }) => id === equipmentId);
      if (!station) return;
      return {
        action: "allocateEnergy",
        equipmentId: station.id,
        amount: station.allocatedEnergy + delta
      };
    });
  }

  static async #onToggleLock(this: ShipSheet) {
    await this.run((ship) => ({ action: "setEnergyLocked", locked: !ship.energy.locked }));
  }

  static async #onAddStation(this: ShipSheet) {
    const select = this.element.querySelector<HTMLSelectElement>("select[name=station]");
    const panel = select?.closest("details");
    if (!select || !panel) return;
    if (!panel.open) {
      panel.open = true;
      select.focus();
      return;
    }
    const typeId = select.value;
    const template = STATION_CATALOG.find(({ id }) => id === typeId);
    if (template) {
      const { id, name, icon, maxEnergy } = template;
      await this.run((ship) =>
        ship.equipment.some((entry) => entry.typeId === id)
          ? undefined
          : {
              action: "addStation",
              station: {
                id: newId(),
                typeId: id,
                name,
                icon,
                maxEnergy,
                radius: DEFAULT_STATION_RADIUS
              }
            }
      );
    } else if (typeId === "custom") {
      await this.#addCustomStation();
    }
  }

  async #addCustomStation() {
    const data = await DialogV2.input({
      window: { title: "NSC.Sheet.CustomStation" },
      rejectClose: false,
      content: `<label>${esc(loc("NSC.Manager.Name"))} <input name="name" required autofocus></label>
        <label>${esc(loc("NSC.Builder.Icon"))} <input name="icon" value="fa-solid fa-circle" required></label>
        <label>${esc(loc("NSC.Sheet.MaxEnergy"))} <input type="number" name="maxEnergy" min="0" step="1" value="0" required></label>`
    });
    if (typeof data?.name !== "string" || !data.name.trim()) return;
    const name = data.name.trim();
    const icon = typeof data.icon === "string" ? data.icon.trim() : "";
    await this.run({
      action: "addStation",
      station: {
        id: newId(),
        typeId: "custom",
        name,
        icon: icon || "fa-solid fa-circle",
        maxEnergy: Number(data.maxEnergy),
        radius: DEFAULT_STATION_RADIUS
      }
    });
  }

  static async #onRemoveStation(this: ShipSheet, _event: PointerEvent, target: HTMLButtonElement) {
    const equipmentId = target.closest<HTMLElement>("[data-station-id]")?.dataset.stationId;
    if (!equipmentId || !confirmRemoval(target, loc("NSC.Manager.ConfirmDelete"))) return;
    target.disabled = true;
    await this.run({ action: "removeStation", equipmentId });
  }

  static async #onAddResource(this: ShipSheet) {
    const select = this.element.querySelector<HTMLSelectElement>("select[name=template]");
    const template = select?.value ?? "";
    const preset = TEMPLATE_DEFAULTS[template];
    const resource: Resource = {
      id: newId(),
      name: preset ? loc(`NSC.ResourceTemplate.${template}`) : loc("NSC.Manager.NewResource"),
      icon: "fa-solid fa-circle",
      value: 0,
      precision: 0,
      showInSummary: true,
      ...preset
    };
    await this.run({ action: "addResource", resource });
  }

  static async #onMoveResource(this: ShipSheet, _e: PointerEvent, target: HTMLElement) {
    const ship = this.ship;
    const resourceId = target.closest<HTMLElement>("[data-resource-id]")?.dataset.resourceId;
    if (!ship || !resourceId) return;
    const index = ship.resources.findIndex((r) => r.id === resourceId);
    const toIndex = index + Number(target.dataset.delta);
    if (index < 0 || toIndex < 0 || toIndex >= ship.resources.length) return;
    await this.run({ action: "moveResource", resourceId, toIndex });
  }

  static async #onRemoveResource(this: ShipSheet, _e: PointerEvent, target: HTMLElement) {
    const resourceId = target.closest<HTMLElement>("[data-resource-id]")?.dataset.resourceId;
    if (resourceId) await this.run({ action: "removeResource", resourceId });
  }
}
