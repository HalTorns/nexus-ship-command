// Ship Builder côté Foundry (spec §7.2, §7.3) : les géométries sont des Regions natives, dessinées avec
// les outils natifs. Ce module arme une capture, contrôle chaque forme (création et éditeur natif) avec
// domain/geometry.ts, marque la Region d'un flag non sensible et rattache le tout au vaisseau par commande.
import {
  MODULE_ID,
  polygonInside,
  polygonsOverlap,
  pointInPolygon,
  regionPolygon,
  type Polygon,
  type Representation,
  type ShapeSource,
  type Ship
} from "../domain";
import type { CommandAction } from "../domain/commands";
import type { ShipRepository } from "../repository/ship-repository";
import type { CommandService } from "../services/command-service";

type Region = RegionDocument.Implementation;
export interface RegionFlag {
  kind: "hull" | "room";
  shipId: string;
  representationId: string;
  roomId?: string;
}
export type Capture =
  | { kind: "hull"; shipId: string }
  | { kind: "room"; shipId: string; representationId: string; roomId: string }
  | {
      kind: "marker";
      shipId: string;
      representationId: string;
      roomId: string;
      equipmentId: string;
    };

const newId = () => foundry.utils.randomID();
const flagOf = (region: Region) =>
  (region.flags as Record<string, unknown>)[MODULE_ID] as RegionFlag | undefined;
const levelOf = (levels: Iterable<string> | undefined) => {
  const list = [...(levels ?? [])];
  return list.length === 1 ? list[0] : undefined;
};
const sortedLevels = (levels: Iterable<string> | undefined) => [...new Set(levels)].sort();
const regionAt = (uuid: string) => fromUuidSync(uuid) as Region | null;
const polygonOfRegion = (region: Region | null): Polygon | null => {
  const result = region && regionPolygon(region._source.shapes as unknown as ShapeSource[]);
  return result?.ok ? result.polygon : null;
};
const GEOMETRY_REASONS: Record<string, string> = {
  tooFewVertices: "il faut au moins trois sommets distincts",
  zeroArea: "la surface est nulle",
  selfIntersecting: "le contour se croise lui-même",
  notFinite: "coordonnées invalides",
  unsupportedShape: "une seule forme pleine, rectangle ou polygone"
};

/** Contrôle une salle (nouvelle ou modifiée) ; renvoie le motif de refus. */
export function checkRoom(
  ship: Ship,
  rep: Representation,
  roomId: string,
  polygon: Polygon,
  levelId: string | undefined
): string | null {
  const hull = rep.footprints.find((f) => f.levelId === levelId);
  const hullPolygon = hull && polygonOfRegion(regionAt(hull.regionUuid));
  if (!hullPolygon) return "aucune coque de cette représentation à ce niveau";
  if (!polygonInside(polygon, hullPolygon)) return "la salle doit rester dans la coque";
  for (const other of rep.roomPlacements) {
    if (other.roomId === roomId || other.levelId !== levelId) continue;
    const otherPolygon = polygonOfRegion(regionAt(other.regionUuid));
    if (otherPolygon && polygonsOverlap(polygon, otherPolygon)) {
      const name = ship.roomDefinitions.find((r) => r.id === other.roomId)?.name ?? other.roomId;
      return `la salle chevauche « ${name} »`;
    }
  }
  const markers = rep.roomPlacements.find((p) => p.roomId === roomId)?.markers ?? [];
  if (markers.some((m) => !pointInPolygon(m, polygon)))
    return "une icône placée sortirait de la salle";
  return null;
}

/** Refuse la superposition avec la coque active d'un autre vaisseau, même scène et même niveau. */
export function checkActiveOverlap(
  repository: ShipRepository,
  ship: Ship,
  sceneUuid: string,
  hulls: { polygon: Polygon; levelId?: string }[]
): string | null {
  for (const summary of repository.list()) {
    const other = summary.id === ship.id ? null : repository.get(summary.id);
    if (!other) continue;
    const active = other.representations.find((r) => r.id === other.activeRepresentationId);
    if (!active || active.sceneUuid !== sceneUuid) continue;
    for (const footprint of active.footprints) {
      const polygon = polygonOfRegion(regionAt(footprint.regionUuid));
      if (
        polygon &&
        hulls.some((h) => h.levelId === footprint.levelId && polygonsOverlap(h.polygon, polygon))
      )
        return `superposition avec le vaisseau actif « ${other.name} »`;
    }
  }
  return null;
}

function checkHull(
  repository: ShipRepository,
  ship: Ship,
  rep: Representation | undefined,
  sceneUuid: string,
  polygon: Polygon,
  levelId: string | undefined
): string | null {
  for (const placement of rep?.roomPlacements ?? []) {
    if (placement.levelId !== levelId) continue;
    const room = polygonOfRegion(regionAt(placement.regionUuid));
    if (room && !polygonInside(room, polygon)) return "la coque doit contenir toutes ses salles";
  }
  if (rep && ship.activeRepresentationId === rep.id)
    return checkActiveOverlap(repository, ship, sceneUuid, [{ polygon, levelId }]);
  return null;
}

/** Problèmes de références d'un vaisseau (AC26) : scène ou Region disparue. */
export function diagnose(ship: Ship): Record<string, string[]> {
  const result: Record<string, string[]> = {};
  for (const rep of ship.representations) {
    const issues: string[] = [];
    if (!fromUuidSync(rep.sceneUuid)) issues.push("scène supprimée");
    else {
      if (rep.footprints.some((f) => !regionAt(f.regionUuid))) issues.push("coque supprimée");
      for (const p of rep.roomPlacements)
        if (!regionAt(p.regionUuid)) {
          const name = ship.roomDefinitions.find((r) => r.id === p.roomId)?.name ?? p.roomId;
          issues.push(`région de la salle « ${name} » supprimée`);
        }
    }
    if (issues.length) result[rep.id] = issues;
  }
  return result;
}

export class BuilderGuards {
  #capture: Capture | null = null;
  #pending: RegionFlag | null = null;
  #markerHandler: ((event: PIXI.FederatedPointerEvent) => void) | null = null;
  readonly #listeners = new Set<() => void>();

  constructor(
    readonly repository: ShipRepository,
    readonly commands: CommandService
  ) {}

  get capture(): Capture | null {
    return this.#capture;
  }

  onChange(listener: () => void): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  #emit() {
    for (const listener of this.#listeners) listener();
  }

  /** Une commande sur la révision courante ; notifie le refus. */
  async run(shipId: string, action: CommandAction) {
    const ship = this.repository.get(shipId);
    if (!ship) return { ok: false, reason: "Vaisseau introuvable" };
    const reply = await this.commands.execute({
      ...action,
      requestId: newId(),
      shipId,
      revision: ship.revision
    } as never);
    if (!reply.ok) ui.notifications?.error(`Commande refusée : ${reply.reason}`);
    return reply;
  }

  register() {
    this.commands.addValidator((ship, command) => {
      if (command.action !== "setActiveRepresentation" || command.representationId === null)
        return null;
      const rep = ship.representations.find((r) => r.id === command.representationId)!;
      const hulls = rep.footprints.flatMap((f) => {
        const polygon = polygonOfRegion(regionAt(f.regionUuid));
        return polygon ? [{ polygon, levelId: f.levelId }] : [];
      });
      return checkActiveOverlap(this.repository, ship, rep.sceneUuid, hulls);
    });
    Hooks.on("preCreateRegion", this.#preCreate as never);
    Hooks.on("createRegion", this.#afterCreate as never);
    Hooks.on("preUpdateRegion", this.#preUpdate as never);
    Hooks.on("preDeleteRegion", this.#preDelete as never);
    Hooks.on("canvasTearDown", () => this.disarm());
  }

  async arm(capture: Capture) {
    this.disarm();
    if (!canvas?.ready) return void ui.notifications?.warn("Aucune scène affichée");
    this.#capture = capture;
    document.addEventListener("keydown", this.#onKeyDown, true);
    if (capture.kind === "marker") {
      this.#markerHandler = (event) => {
        if (event.button !== 0) return;
        const point = event.getLocalPosition(canvas!.stage!);
        void this.#placeMarker(capture, { x: Math.round(point.x), y: Math.round(point.y) });
      };
      canvas.stage!.on("pointerdowncapture", this.#markerHandler);
    } else {
      // Une Region contrôlée recevrait la forme au lieu d'en créer une nouvelle.
      canvas.regions?.releaseAll();
      await ui.controls?.activate({
        control: "regions",
        tool: capture.kind === "hull" ? "rectangle" : "polygon"
      } as never);
    }
    this.#emit();
  }

  disarm() {
    document.removeEventListener("keydown", this.#onKeyDown, true);
    if (this.#markerHandler) canvas?.stage?.off("pointerdowncapture", this.#markerHandler);
    this.#markerHandler = null;
    if (!this.#capture) return;
    this.#capture = null;
    this.#emit();
  }

  readonly #onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape") this.disarm();
  };

  async #placeMarker(
    capture: Extract<Capture, { kind: "marker" }>,
    point: { x: number; y: number }
  ) {
    const rep = this.repository
      .get(capture.shipId)
      ?.representations.find((r) => r.id === capture.representationId);
    const placement = rep?.roomPlacements.find((p) => p.roomId === capture.roomId);
    const polygon = placement && polygonOfRegion(regionAt(placement.regionUuid));
    if (!rep || canvas?.scene?.uuid !== rep.sceneUuid || !polygon)
      return void ui.notifications?.error("Affichez la scène de la représentation");
    if (!pointInPolygon(point, polygon))
      return void ui.notifications?.error("Icône refusée : cliquez à l'intérieur de la salle");
    this.disarm();
    const { representationId, roomId, equipmentId } = capture;
    await this.run(capture.shipId, {
      action: "setMarker",
      representationId,
      roomId,
      equipmentId,
      ...point
    });
  }

  readonly #preCreate = (region: Region, _data: unknown, _options: unknown, userId: string) => {
    const capture = this.#capture;
    if (userId !== game.user?.id || !capture || capture.kind === "marker") return;
    const ship = this.repository.get(capture.shipId);
    const scene = region.parent;
    if (!ship || !scene) return;
    const refuse = (reason: string) => {
      ui.notifications?.error(`Forme refusée : ${reason}`);
      return false;
    };
    const result = regionPolygon(region._source.shapes as unknown as ShapeSource[]);
    if (!result.ok) return refuse(GEOMETRY_REASONS[result.code]!);
    const levels = canvas?.level?.id ? [canvas.level.id] : [...(region._source.levels ?? [])];
    const levelId = levelOf(levels);
    let flag: RegionFlag;
    if (capture.kind === "hull") {
      if (region._source.shapes[0]?.type !== "rectangle")
        return refuse("la coque se dessine avec l'outil rectangle");
      flag = { kind: "hull", shipId: ship.id, representationId: newId() };
    } else {
      const rep = ship.representations.find((r) => r.id === capture.representationId);
      if (!rep || rep.sceneUuid !== scene.uuid)
        return refuse("affichez la scène de la représentation");
      const reason = checkRoom(ship, rep, capture.roomId, result.polygon, levelId);
      if (reason) return refuse(reason);
      flag = { ...capture };
    }
    const name = capture.kind === "hull" ? "Nexus — coque" : "Nexus — salle";
    region.updateSource({
      name,
      levels,
      visibility: CONST.REGION_VISIBILITY.LAYER,
      flags: { [MODULE_ID]: flag }
    } as never);
    this.#pending = flag;
    this.disarm();
    return undefined;
  };

  readonly #afterCreate = async (region: Region, _options: unknown, userId: string) => {
    const flag = flagOf(region);
    const pending = this.#pending;
    if (
      userId !== game.user?.id ||
      !flag ||
      !pending ||
      flag.kind !== pending.kind ||
      flag.shipId !== pending.shipId ||
      flag.representationId !== pending.representationId ||
      flag.roomId !== pending.roomId
    )
      return;
    this.#pending = null;
    const levelId = levelOf(region._source.levels);
    const reply =
      flag.kind === "hull"
        ? await this.run(flag.shipId, {
            action: "addRepresentation",
            representation: {
              id: flag.representationId,
              sceneUuid: region.parent!.uuid!,
              footprint: { regionUuid: region.uuid!, levelId }
            }
          })
        : await this.run(flag.shipId, {
            action: "placeRoom",
            representationId: flag.representationId,
            roomId: flag.roomId!,
            regionUuid: region.uuid!,
            levelId
          });
    if (!reply.ok) await region.delete({ nscBuilder: true } as never);
  };

  #findReference(region: Region) {
    for (const { id } of this.repository.list()) {
      const ship = this.repository.get(id);
      if (!ship) continue;
      for (const rep of ship.representations) {
        if (rep.footprints.some((f) => f.regionUuid === region.uuid))
          return { kind: "hull", ship, rep } as const;
        const room = rep.roomPlacements.find((p) => p.regionUuid === region.uuid);
        if (room) return { kind: "room", ship, rep, roomId: room.roomId } as const;
      }
    }
    return null;
  }

  readonly #preUpdate = (region: Region, changes: Record<string, unknown>) => {
    if (!("shapes" in changes || "levels" in changes)) return;
    const reference = this.#findReference(region);
    if (!reference) return;
    const { ship, rep } = reference;
    const refuse = (reason: string) => {
      ui.notifications?.error(`Modification refusée : ${reason}`);
      return false;
    };
    if (
      "levels" in changes &&
      JSON.stringify(sortedLevels(changes.levels as string[] | undefined)) !==
        JSON.stringify(sortedLevels(region._source.levels))
    )
      return refuse("changer le niveau d'une région du vaisseau n'est pas pris en charge");
    const result = regionPolygon(
      (changes.shapes ?? region._source.shapes) as unknown as ShapeSource[]
    );
    if (!result.ok) return refuse(GEOMETRY_REASONS[result.code]!);
    const levelId = levelOf(region._source.levels);
    const reason =
      reference.kind === "hull"
        ? (changes.shapes as ShapeSource[] | undefined)?.[0]?.type !== "rectangle" &&
          "shapes" in changes
          ? "la coque doit rester un rectangle"
          : checkHull(this.repository, ship, rep, rep.sceneUuid, result.polygon, levelId)
        : checkRoom(ship, rep, reference.roomId, result.polygon, levelId);
    return reason ? refuse(reason) : undefined;
  };

  readonly #preDelete = (region: Region, options: { nscBuilder?: boolean }) => {
    if (options.nscBuilder || !this.#findReference(region)) return;
    ui.notifications?.error(
      "Cette région appartient à un vaisseau : supprimez-la depuis le Ship Builder"
    );
    return false;
  };

  async activate(shipId: string, representationId: string | null) {
    return this.run(shipId, { action: "setActiveRepresentation", representationId });
  }

  /** Supprime les Regions marquées (commande d'abord : en cas d'échec rien n'est perdu). */
  async removeRepresentation(shipId: string, representationId: string) {
    const rep = this.repository.get(shipId)?.representations.find((r) => r.id === representationId);
    if (!rep) return;
    const reply = await this.run(shipId, { action: "removeRepresentation", representationId });
    if (!reply.ok) return;
    const uuids = [
      ...rep.roomPlacements.map((p) => p.regionUuid),
      ...rep.footprints.map((f) => f.regionUuid)
    ];
    for (const uuid of uuids) await regionAt(uuid)?.delete({ nscBuilder: true } as never);
  }

  async removePlacement(shipId: string, representationId: string, roomId: string) {
    const placement = this.repository
      .get(shipId)
      ?.representations.find((r) => r.id === representationId)
      ?.roomPlacements.find((p) => p.roomId === roomId);
    if (!placement) return;
    const reply = await this.run(shipId, {
      action: "removeRoomPlacement",
      representationId,
      roomId
    });
    if (reply.ok) await regionAt(placement.regionUuid)?.delete({ nscBuilder: true } as never);
  }
}
