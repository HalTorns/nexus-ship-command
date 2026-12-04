// Ship Builder (spec §7.2, §7.3) : fenêtre MJ. Les géométries se dessinent avec les outils natifs des
// Regions ; BuilderGuards arme la capture, contrôle les formes et envoie les commandes.
import type { CommandAction } from "../domain/commands";
import { diagnose, type BuilderGuards } from "../foundry/builder-guards";
import type { ShipRepository } from "../repository/ship-repository";

const { ApplicationV2, HandlebarsApplicationMixin, DialogV2 } = foundry.applications.api;
const loc = (key: string) => game.i18n?.localize(key) ?? key;
const newId = () => foundry.utils.randomID();
const esc = (s: string) => foundry.utils.escapeHTML(s);
const data = (target: HTMLElement, key: string) =>
  target.closest<HTMLElement>(`[data-${key}]`)?.dataset[
    key.replace(/-(\w)/g, (_, c) => c.toUpperCase())
  ] ?? "";

const HINTS = {
  hull: "NSC.Builder.HintHull",
  room: "NSC.Builder.HintRoom",
  marker: "NSC.Builder.HintMarker"
} as const;

export class ShipBuilder extends HandlebarsApplicationMixin(ApplicationV2) {
  #shipId: string | null = null;
  #representationId: string | null = null;
  #unsubscribe: Array<() => void> = [];

  constructor(
    readonly repository: ShipRepository,
    readonly guards: BuilderGuards
  ) {
    super({});
  }

  static override DEFAULT_OPTIONS = {
    id: "nsc-ship-builder",
    classes: ["nsc", "nsc-ship-builder"],
    window: { title: "NSC.Builder.Title", icon: "fa-solid fa-compass-drafting", resizable: true },
    position: { width: 720, height: 680 },
    actions: {
      addEquipment: ShipBuilder.#onAddEquipment,
      removeEquipment: ShipBuilder.#onRemoveEquipment,
      addRoom: ShipBuilder.#onAddRoom,
      removeRoom: ShipBuilder.#onRemoveRoom,
      newRepresentation: ShipBuilder.#onNewRepresentation,
      selectRepresentation: ShipBuilder.#onSelectRepresentation,
      activate: ShipBuilder.#onActivate,
      deactivate: ShipBuilder.#onDeactivate,
      removeRepresentation: ShipBuilder.#onRemoveRepresentation,
      drawRoom: ShipBuilder.#onDrawRoom,
      removePlacement: ShipBuilder.#onRemovePlacement,
      placeMarker: ShipBuilder.#onPlaceMarker,
      cancelCapture: ShipBuilder.#onCancelCapture
    }
  };

  static override PARTS = {
    main: { template: "modules/nexus-ship-command/templates/ship-builder.hbs" }
  };

  /** Ouvre sur un vaisseau donné (ou garde la sélection courante). */
  open(shipId?: string) {
    if (shipId) this.#shipId = shipId;
    return this.render({ force: true });
  }

  override async _prepareContext() {
    const ships = this.repository
      .list()
      .map((s) => ({ id: s.id, name: s.name, selected: s.id === this.#shipId }));
    const ship = this.#shipId ? this.repository.get(this.#shipId) : null;
    if (!ship) return { ships, ship: null } as never;
    if (!ship.representations.some((r) => r.id === this.#representationId))
      this.#representationId = ship.activeRepresentationId ?? ship.representations[0]?.id ?? null;
    const issues = diagnose(ship);
    const equipmentName = new Map(ship.equipment.map((e) => [e.id, e.name]));
    const rep = ship.representations.find((r) => r.id === this.#representationId);
    const capture = this.guards.capture;
    return {
      ships,
      ship,
      capture: capture && capture.shipId === ship.id ? loc(HINTS[capture.kind]) : null,
      rooms: ship.roomDefinitions.map((room) => ({
        ...room,
        equipment: ship.equipment.map((e) => ({
          id: e.id,
          name: e.name,
          checked: room.equipmentIds.includes(e.id)
        }))
      })),
      representations: ship.representations.map((r) => ({
        id: r.id,
        scene: (fromUuidSync(r.sceneUuid) as { name?: string } | null)?.name ?? r.sceneUuid,
        active: r.id === ship.activeRepresentationId,
        selected: r.id === this.#representationId,
        issues: issues[r.id] ?? []
      })),
      placements: rep
        ? ship.roomDefinitions.map((room) => {
            const placement = rep.roomPlacements.find((p) => p.roomId === room.id);
            return {
              id: room.id,
              name: room.name,
              placed: !!placement,
              markers: room.equipmentIds.map((equipmentId) => {
                const marker = placement?.markers.find((m) => m.equipmentId === equipmentId);
                return {
                  equipmentId,
                  name: equipmentName.get(equipmentId) ?? equipmentId,
                  position: marker ? `${marker.x}, ${marker.y}` : null
                };
              })
            };
          })
        : []
    } as never;
  }

  override async _onFirstRender(context: never, options: never) {
    await super._onFirstRender(context, options);
    const refresh = () => void this.render();
    this.#unsubscribe = [this.repository.onChange(refresh), this.guards.onChange(refresh)];
  }

  override _onClose(options: never) {
    this.#unsubscribe.forEach((off) => off());
    this.#unsubscribe = [];
    this.guards.disarm();
    super._onClose(options);
  }

  override async _onRender(context: never, options: never) {
    await super._onRender(context, options);
    const select = this.element.querySelector<HTMLSelectElement>("select[name=ship]");
    select?.addEventListener("change", () => {
      this.guards.disarm();
      this.#shipId = select.value || null;
      this.#representationId = null;
      void this.render();
    });
    this.element.querySelectorAll<HTMLInputElement>("input[data-rename]").forEach((input) =>
      input.addEventListener("change", () => {
        const name = input.value.trim();
        if (!name) return void this.render();
        const id = input.dataset.id!;
        void this.#run(
          input.dataset.rename === "room"
            ? { action: "renameRoom", roomId: id, name }
            : { action: "renameEquipment", equipmentId: id, name }
        );
      })
    );
    this.element.querySelectorAll<HTMLInputElement>("input[data-room-equipment]").forEach((box) =>
      box.addEventListener("change", () => {
        const roomId = box.dataset.roomEquipment!;
        const ids = Array.from(
          this.element.querySelectorAll<HTMLInputElement>(
            `input[data-room-equipment="${roomId}"]:checked`
          ),
          (b) => b.value
        );
        void this.#run({ action: "setRoomEquipment", roomId, equipmentIds: ids });
      })
    );
  }

  async #run(action: CommandAction) {
    if (!this.#shipId) return;
    await this.guards.run(this.#shipId, action);
    void this.render();
  }

  #confirm(text: string) {
    return DialogV2.confirm({
      window: { title: "NSC.Builder.Title" },
      content: `<p>${esc(text)}</p>`
    } as never) as Promise<boolean>;
  }

  async #ask(title: string, withIcon: boolean) {
    const result = (await DialogV2.input({
      window: { title },
      content: `<label>${esc(loc("NSC.Builder.Name"))} <input name="name" required autofocus></label>${
        withIcon
          ? `<label>${esc(loc("NSC.Builder.Icon"))} <input name="icon" value="fa-solid fa-gear"></label>`
          : ""
      }`
    } as never)) as { name?: string; icon?: string } | null;
    const name = result?.name?.trim();
    return name ? { name, icon: result?.icon?.trim() || "fa-solid fa-gear" } : null;
  }

  static async #onAddEquipment(this: ShipBuilder) {
    const input = await this.#ask("NSC.Builder.AddEquipment", true);
    if (input) await this.#run({ action: "addEquipment", equipment: { id: newId(), ...input } });
  }

  static async #onRemoveEquipment(this: ShipBuilder, _e: Event, target: HTMLElement) {
    if (await this.#confirm(loc("NSC.Builder.RemoveEquipmentConfirm")))
      await this.#run({ action: "removeEquipment", equipmentId: data(target, "id") });
  }

  static async #onAddRoom(this: ShipBuilder) {
    const input = await this.#ask("NSC.Builder.AddRoom", false);
    if (input)
      await this.#run({
        action: "addRoom",
        room: { id: newId(), name: input.name, typeId: "generic", icon: "fa-solid fa-door-open" }
      });
  }

  static async #onRemoveRoom(this: ShipBuilder, _e: Event, target: HTMLElement) {
    if (await this.#confirm(loc("NSC.Builder.RemoveRoomConfirm")))
      await this.#run({ action: "removeRoom", roomId: data(target, "id") });
  }

  static async #onNewRepresentation(this: ShipBuilder) {
    if (this.#shipId) await this.guards.arm({ kind: "hull", shipId: this.#shipId });
  }

  static #onSelectRepresentation(this: ShipBuilder, _e: Event, target: HTMLElement) {
    this.guards.disarm();
    this.#representationId = data(target, "representation-id");
    void this.render();
  }

  static async #onActivate(this: ShipBuilder, _e: Event, target: HTMLElement) {
    if (!this.#shipId) return;
    await this.guards.activate(this.#shipId, data(target, "representation-id"));
    void this.render();
  }

  static async #onDeactivate(this: ShipBuilder) {
    await this.#run({ action: "setActiveRepresentation", representationId: null });
  }

  static async #onRemoveRepresentation(this: ShipBuilder, _e: Event, target: HTMLElement) {
    if (!this.#shipId || !(await this.#confirm(loc("NSC.Builder.RemoveRepresentationConfirm"))))
      return;
    await this.guards.removeRepresentation(this.#shipId, data(target, "representation-id"));
    void this.render();
  }

  static async #onDrawRoom(this: ShipBuilder, _e: Event, target: HTMLElement) {
    if (!this.#shipId || !this.#representationId) return;
    await this.guards.arm({
      kind: "room",
      shipId: this.#shipId,
      representationId: this.#representationId,
      roomId: data(target, "id")
    });
  }

  static async #onRemovePlacement(this: ShipBuilder, _e: Event, target: HTMLElement) {
    if (!this.#shipId || !this.#representationId) return;
    if (!(await this.#confirm(loc("NSC.Builder.RemovePlacementConfirm")))) return;
    await this.guards.removePlacement(this.#shipId, this.#representationId, data(target, "id"));
    void this.render();
  }

  static async #onPlaceMarker(this: ShipBuilder, _e: Event, target: HTMLElement) {
    if (!this.#shipId || !this.#representationId) return;
    await this.guards.arm({
      kind: "marker",
      shipId: this.#shipId,
      representationId: this.#representationId,
      roomId: data(target, "id"),
      equipmentId: data(target, "equipment-id")
    });
  }

  static #onCancelCapture(this: ShipBuilder) {
    this.guards.disarm();
  }
}
