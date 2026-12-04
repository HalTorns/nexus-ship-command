// Ship Manager (spec §7.1, §10.1) : fenêtre MJ. Création/duplication/suppression via le repository
// (MJ actif), modifications d'un vaisseau via le service de commandes (révision + dédup).
import { createShip, duplicateShip, RESOURCE_TEMPLATES, type Resource, type Ship } from "../domain";
import type { CommandAction } from "../domain/commands";
import type { ShipRepository } from "../repository/ship-repository";
import type { CommandService } from "../services/command-service";

const { ApplicationV2, HandlebarsApplicationMixin, DialogV2 } = foundry.applications.api;
const loc = (key: string) => game.i18n?.localize(key) ?? key;
const newId = () => foundry.utils.randomID();
const esc = (s: string) => foundry.utils.escapeHTML(s);

/** Valeurs de départ des modèles suggérés ; rien n'est obligatoire (spec §10.1). */
const TEMPLATE_DEFAULTS: Record<string, Partial<Resource>> = {
  hull: { icon: "fa-solid fa-shield-halved", value: 100, min: 0, max: 100, unit: "%" },
  fuel: { icon: "fa-solid fa-gas-pump", value: 100, min: 0, max: 100, unit: "u" },
  oxygen: { icon: "fa-solid fa-lungs", value: 100, min: 0, max: 100, unit: "%" },
  ammo: { icon: "fa-solid fa-burst", value: 0, min: 0 },
  temperature: { icon: "fa-solid fa-temperature-half", value: 20, min: -100, unit: "°C" },
  shields: { icon: "fa-solid fa-shield", value: 100, min: 0, max: 100, unit: "%" }
};

export class ShipManager extends HandlebarsApplicationMixin(ApplicationV2) {
  #selected: string | null = null;
  #search = "";
  #unsubscribe: (() => void) | null = null;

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
    position: { width: 760, height: 620 },
    actions: {
      select: ShipManager.#onSelect,
      create: ShipManager.#onCreate,
      duplicate: ShipManager.#onDuplicate,
      remove: ShipManager.#onRemove,
      openBuilder: ShipManager.#onOpenBuilder,
      pickImage: ShipManager.#onPickImage,
      addResource: ShipManager.#onAddResource,
      moveResource: ShipManager.#onMoveResource,
      removeResource: ShipManager.#onRemoveResource
    }
  };

  static override PARTS = {
    main: { template: "modules/nexus-ship-command/templates/ship-manager.hbs" }
  };

  get ship(): Ship | null {
    return this.#selected ? this.repository.get(this.#selected) : null;
  }

  override async _prepareContext() {
    const ships = this.repository
      .list()
      .filter((s) => s.name.toLowerCase().includes(this.#search.toLowerCase()))
      .map((s) => ({ ...s, selected: s.id === this.#selected }));
    return {
      ships,
      search: this.#search,
      ship: this.ship,
      templates: RESOURCE_TEMPLATES.map((t) => ({ id: t.id, label: loc(t.labelKey) }))
    } as never;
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
    search?.addEventListener("input", () => {
      this.#search = search.value;
      void this.render().then(() => {
        const el = this.element.querySelector<HTMLInputElement>("input[name=search]");
        el?.focus();
        el?.setSelectionRange(el.value.length, el.value.length);
      });
    });
    this.element
      .querySelectorAll<HTMLInputElement>("[data-field]")
      .forEach((el) => el.addEventListener("change", () => void this.#onField(el)));
  }

  /** Envoie une commande pour le vaisseau sélectionné ; notifie le motif en cas de refus. */
  async run(action: CommandAction) {
    const ship = this.ship;
    if (!ship) return;
    const reply = await this.commands.execute({
      ...action,
      requestId: newId(),
      shipId: ship.id,
      revision: ship.revision
    } as never);
    if (!reply.ok) ui.notifications?.error(`${loc("NSC.Manager.Refused")} : ${reply.reason}`);
    void this.render();
    return reply;
  }

  async #onField(el: HTMLInputElement) {
    const field = el.dataset.field!;
    const raw = el.type === "checkbox" ? el.checked : el.value;
    const resourceId = el.closest<HTMLElement>("[data-resource-id]")?.dataset.resourceId;
    if (field === "name") return this.run({ action: "rename", name: String(raw).trim() });
    if (field === "factionLabel")
      return this.run({ action: "setFaction", factionLabel: String(raw) });
    if (field === "img") return this.run({ action: "setImage", img: String(raw) });
    if (field === "capacity")
      return this.run({ action: "setEnergyCapacity", capacity: Number(raw) });
    if (!resourceId) return;
    if (field === "resName")
      return this.run({ action: "renameResource", resourceId, name: String(raw) });
    const numeric = ["value", "min", "max", "precision"].includes(field);
    // Champ de borne vide = pas de borne (null traverse le socket, voir parseCommand).
    const value = numeric ? (raw === "" ? null : Number(raw)) : raw;
    if (numeric && value !== null && !Number.isFinite(value)) {
      ui.notifications?.error(loc("NSC.Manager.NotANumber"));
      return void this.render();
    }
    return this.run({ action: "updateResource", resourceId, update: { [field]: value } as never });
  }

  static async #onSelect(this: ShipManager, _e: PointerEvent, target: HTMLElement) {
    this.#selected = target.dataset.shipId ?? null;
    await this.render();
  }

  static async #onCreate(this: ShipManager) {
    const data = (await DialogV2.input({
      window: { title: "NSC.Manager.Create" },
      content: `<label>${esc(loc("NSC.Manager.Name"))} <input name="name" required autofocus></label>`
    } as never)) as { name?: string } | null;
    const name = data?.name?.trim();
    if (!name) return;
    try {
      const ship = await this.repository.create(createShip(name, newId));
      this.#selected = ship.id;
      await this.render();
    } catch (e) {
      ui.notifications?.error(e instanceof Error ? e.message : String(e));
    }
  }

  static async #onDuplicate(this: ShipManager) {
    const ship = this.ship;
    if (!ship) return;
    const data = (await DialogV2.input({
      window: { title: "NSC.Manager.Duplicate" },
      content: `<label>${esc(loc("NSC.Manager.Name"))} <input name="name" value="${esc(ship.name)} (2)" required></label>
        <label><input type="checkbox" name="keepCrew"> ${esc(loc("NSC.Manager.KeepCrew"))}</label>
        <label><input type="checkbox" name="keepCargo"> ${esc(loc("NSC.Manager.KeepCargo"))}</label>`
    } as never)) as { name?: string; keepCrew?: boolean; keepCargo?: boolean } | null;
    if (!data?.name?.trim()) return;
    try {
      const clone = duplicateShip(
        ship,
        { name: data.name.trim(), keepCrew: !!data.keepCrew, keepCargo: !!data.keepCargo },
        newId
      );
      this.#selected = (await this.repository.create(clone)).id;
      await this.render();
    } catch (e) {
      ui.notifications?.error(e instanceof Error ? e.message : String(e));
    }
  }

  static #onOpenBuilder(this: ShipManager) {
    if (this.#selected) this.openBuilder?.(this.#selected);
  }

  static async #onRemove(this: ShipManager) {
    const ship = this.ship;
    if (!ship) return;
    const ok = await DialogV2.confirm({
      window: { title: "NSC.Manager.Delete" },
      content: `<p>${esc(game.i18n!.format("NSC.Manager.DeleteConfirm", { name: ship.name }))}</p>`
    } as never);
    if (!ok) return;
    try {
      await this.repository.delete(ship.id);
      this.#selected = null;
      await this.render();
    } catch (e) {
      ui.notifications?.error(e instanceof Error ? e.message : String(e));
    }
  }

  static async #onPickImage(this: ShipManager) {
    const ship = this.ship;
    if (!ship) return;
    const FP = foundry.applications.apps.FilePicker.implementation;
    await new FP({
      type: "image",
      current: ship.img ?? "",
      callback: (path: string) => void this.run({ action: "setImage", img: path })
    } as never).render(true);
  }

  static async #onAddResource(this: ShipManager) {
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

  static async #onMoveResource(this: ShipManager, _e: PointerEvent, target: HTMLElement) {
    const ship = this.ship;
    const resourceId = target.closest<HTMLElement>("[data-resource-id]")?.dataset.resourceId;
    if (!ship || !resourceId) return;
    const index = ship.resources.findIndex((r) => r.id === resourceId);
    const toIndex = index + Number(target.dataset.delta);
    if (toIndex < 0 || toIndex >= ship.resources.length) return;
    await this.run({ action: "moveResource", resourceId, toIndex });
  }

  static async #onRemoveResource(this: ShipManager, _e: PointerEvent, target: HTMLElement) {
    const resourceId = target.closest<HTMLElement>("[data-resource-id]")?.dataset.resourceId;
    if (resourceId) await this.run({ action: "removeResource", resourceId });
  }
}
