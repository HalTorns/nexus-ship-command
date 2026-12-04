// Commandes du Ship Builder (spec §7.2, §7.3) : cohérence des références seulement.
// La géométrie vit dans les Regions natives et est contrôlée côté Foundry avec geometry.ts.
import {
  createStation,
  DEFAULT_STATION_RADIUS,
  type Equipment,
  type ID,
  type Representation,
  type RoomDefinition,
  type Ship,
  type UUID
} from "./ship";

export type BuilderErrorCode =
  | "duplicateId"
  | "roomNotFound"
  | "roomPlaced"
  | "roomHasIncidents"
  | "roomAlreadyPlaced"
  | "roomNotPlaced"
  | "equipmentNotFound"
  | "equipmentNotInRoom"
  | "markerInvalid"
  | "representationNotFound"
  | "footprintMissing"
  | "regionInUse";
export type BuilderError = { code: BuilderErrorCode; id?: string };
export type BuilderResult = { ok: true; ship: Ship } | { ok: false; error: BuilderError };

export type BuilderAction =
  | { action: "addRoom"; room: Omit<RoomDefinition, "equipmentIds"> }
  | { action: "renameRoom"; roomId: ID; name: string }
  | { action: "removeRoom"; roomId: ID }
  | { action: "addEquipment"; equipment: Pick<Equipment, "id" | "name" | "icon"> }
  | { action: "renameEquipment"; equipmentId: ID; name: string }
  | { action: "removeEquipment"; equipmentId: ID }
  | { action: "setRoomEquipment"; roomId: ID; equipmentIds: ID[] }
  | {
      action: "addRepresentation";
      representation: { id: ID; sceneUuid: UUID; footprint: { regionUuid: UUID; levelId?: ID } };
    }
  | { action: "removeRepresentation"; representationId: ID }
  | { action: "setActiveRepresentation"; representationId: ID | null }
  | {
      action: "placeRoom";
      representationId: ID;
      roomId: ID;
      regionUuid: UUID;
      levelId?: ID;
    }
  | { action: "removeRoomPlacement"; representationId: ID; roomId: ID }
  | {
      action: "setMarker";
      representationId: ID;
      roomId: ID;
      equipmentId: ID;
      x: number;
      y: number;
    }
  | { action: "removeMarker"; representationId: ID; roomId: ID; equipmentId: ID };

export const BUILDER_ACTIONS = new Set<string>([
  "addRoom",
  "renameRoom",
  "removeRoom",
  "addEquipment",
  "renameEquipment",
  "removeEquipment",
  "setRoomEquipment",
  "addRepresentation",
  "removeRepresentation",
  "setActiveRepresentation",
  "placeRoom",
  "removeRoomPlacement",
  "setMarker",
  "removeMarker"
]);

const fail = (code: BuilderErrorCode, id?: string): BuilderResult => ({
  ok: false,
  error: { code, id }
});
const done = (ship: Ship): BuilderResult => ({ ok: true, ship });

const usedRegions = (ship: Ship) =>
  new Set(
    ship.representations.flatMap((r) => [
      ...r.footprints.map((f) => f.regionUuid),
      ...r.roomPlacements.map((p) => p.regionUuid)
    ])
  );

const withRepresentation = (
  ship: Ship,
  representationId: ID,
  change: (r: Representation) => Representation | BuilderResult
): BuilderResult => {
  const current = ship.representations.find((r) => r.id === representationId);
  if (!current) return fail("representationNotFound", representationId);
  const next = change(current);
  if ("ok" in next) return next;
  return done({
    ...ship,
    representations: ship.representations.map((r) => (r.id === representationId ? next : r))
  });
};

/** Retire les marqueurs dont l'équipement n'est plus dans la salle. */
const pruneMarkers = (ship: Ship): Ship => {
  const rooms = new Map(ship.roomDefinitions.map((room) => [room.id, room.equipmentIds]));
  return {
    ...ship,
    representations: ship.representations.map((r) => ({
      ...r,
      roomPlacements: r.roomPlacements.map((p) => ({
        ...p,
        markers: p.markers.filter((m) => rooms.get(p.roomId)?.includes(m.equipmentId))
      }))
    }))
  };
};

export function applyBuilder(ship: Ship, command: BuilderAction): BuilderResult {
  const room = (id: ID) => ship.roomDefinitions.find((r) => r.id === id);
  switch (command.action) {
    case "addRoom":
      if (room(command.room.id)) return fail("duplicateId", command.room.id);
      return done({
        ...ship,
        roomDefinitions: [...ship.roomDefinitions, { ...command.room, equipmentIds: [] }]
      });
    case "renameRoom":
      if (!room(command.roomId)) return fail("roomNotFound", command.roomId);
      return done({
        ...ship,
        roomDefinitions: ship.roomDefinitions.map((r) =>
          r.id === command.roomId ? { ...r, name: command.name } : r
        )
      });
    case "removeRoom":
      if (!room(command.roomId)) return fail("roomNotFound", command.roomId);
      if (
        ship.representations.some((r) => r.roomPlacements.some((p) => p.roomId === command.roomId))
      )
        return fail("roomPlaced", command.roomId);
      if (ship.incidents.some((i) => i.roomId === command.roomId))
        return fail("roomHasIncidents", command.roomId);
      return done({
        ...ship,
        roomDefinitions: ship.roomDefinitions.filter((r) => r.id !== command.roomId)
      });
    case "addEquipment":
      if (ship.equipment.some((e) => e.id === command.equipment.id))
        return fail("duplicateId", command.equipment.id);
      return done({
        ...ship,
        equipment: [
          ...ship.equipment,
          createStation(
            {
              ...command.equipment,
              typeId: "generic",
              maxEnergy: 0,
              radius: DEFAULT_STATION_RADIUS
            },
            false
          )
        ]
      });
    case "renameEquipment":
      if (!ship.equipment.some((e) => e.id === command.equipmentId))
        return fail("equipmentNotFound", command.equipmentId);
      return done({
        ...ship,
        equipment: ship.equipment.map((e) =>
          e.id === command.equipmentId ? { ...e, name: command.name } : e
        )
      });
    case "removeEquipment":
      if (!ship.equipment.some((e) => e.id === command.equipmentId))
        return fail("equipmentNotFound", command.equipmentId);
      return done(
        pruneMarkers({
          ...ship,
          equipment: ship.equipment.filter((e) => e.id !== command.equipmentId),
          roomDefinitions: ship.roomDefinitions.map((r) => ({
            ...r,
            equipmentIds: r.equipmentIds.filter((id) => id !== command.equipmentId)
          }))
        })
      );
    case "setRoomEquipment": {
      if (!room(command.roomId)) return fail("roomNotFound", command.roomId);
      const ids = [...new Set(command.equipmentIds)];
      const missing = ids.find((id) => !ship.equipment.some((e) => e.id === id));
      if (missing) return fail("equipmentNotFound", missing);
      return done(
        pruneMarkers({
          ...ship,
          roomDefinitions: ship.roomDefinitions.map((r) =>
            r.id === command.roomId
              ? { ...r, equipmentIds: ids }
              : { ...r, equipmentIds: r.equipmentIds.filter((id) => !ids.includes(id)) }
          )
        })
      );
    }
    case "addRepresentation": {
      const { id, sceneUuid, footprint } = command.representation;
      if (ship.representations.some((r) => r.id === id)) return fail("duplicateId", id);
      if (usedRegions(ship).has(footprint.regionUuid))
        return fail("regionInUse", footprint.regionUuid);
      return done({
        ...ship,
        representations: [
          ...ship.representations,
          { id, sceneUuid, footprints: [footprint], roomPlacements: [] }
        ]
      });
    }
    case "removeRepresentation":
      if (!ship.representations.some((r) => r.id === command.representationId))
        return fail("representationNotFound", command.representationId);
      return done({
        ...ship,
        representations: ship.representations.filter((r) => r.id !== command.representationId),
        activeRepresentationId:
          ship.activeRepresentationId === command.representationId
            ? null
            : ship.activeRepresentationId
      });
    case "setActiveRepresentation":
      if (
        command.representationId !== null &&
        !ship.representations.some((r) => r.id === command.representationId)
      )
        return fail("representationNotFound", command.representationId);
      return done({ ...ship, activeRepresentationId: command.representationId });
    case "placeRoom": {
      if (!room(command.roomId)) return fail("roomNotFound", command.roomId);
      if (usedRegions(ship).has(command.regionUuid)) return fail("regionInUse", command.regionUuid);
      return withRepresentation(ship, command.representationId, (r) => {
        if (r.roomPlacements.some((p) => p.roomId === command.roomId))
          return fail("roomAlreadyPlaced", command.roomId);
        if (!r.footprints.some((f) => f.levelId === command.levelId))
          return fail("footprintMissing", command.levelId);
        const placement = { roomId: command.roomId, regionUuid: command.regionUuid, markers: [] };
        return {
          ...r,
          roomPlacements: [
            ...r.roomPlacements,
            command.levelId === undefined ? placement : { ...placement, levelId: command.levelId }
          ]
        };
      });
    }
    case "removeRoomPlacement":
      return withRepresentation(ship, command.representationId, (r) =>
        r.roomPlacements.some((p) => p.roomId === command.roomId)
          ? { ...r, roomPlacements: r.roomPlacements.filter((p) => p.roomId !== command.roomId) }
          : fail("roomNotPlaced", command.roomId)
      );
    case "setMarker":
    case "removeMarker": {
      if (
        command.action === "setMarker" &&
        (!Number.isFinite(command.x) || !Number.isFinite(command.y))
      )
        return fail("markerInvalid");
      if (!room(command.roomId)?.equipmentIds.includes(command.equipmentId))
        return fail("equipmentNotInRoom", command.equipmentId);
      return withRepresentation(ship, command.representationId, (r) => {
        if (!r.roomPlacements.some((p) => p.roomId === command.roomId))
          return fail("roomNotPlaced", command.roomId);
        return {
          ...r,
          roomPlacements: r.roomPlacements.map((p) => {
            if (p.roomId !== command.roomId) return p;
            const markers = p.markers.filter((m) => m.equipmentId !== command.equipmentId);
            if (command.action === "setMarker")
              markers.push({ equipmentId: command.equipmentId, x: command.x, y: command.y });
            return { ...p, markers };
          })
        };
      });
    }
  }
}

// --- Validation de forme (socket) ---------------------------------------------------------------
const record = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const id = (v: unknown): v is string => typeof v === "string" && /^[\w.-]{1,64}$/.test(v);
const uuid = (v: unknown): v is string => typeof v === "string" && /^[\w.-]{1,200}$/.test(v);
const text = (v: unknown): v is string => typeof v === "string" && v.length <= 200;
const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const exact = (raw: Record<string, unknown>, keys: string[]) =>
  Object.keys(raw).every((k) => keys.includes(k));
const optionalId = (v: unknown) => v === undefined || id(v);

/** Reconstruit une action du builder champ par champ ; null si la forme est invalide. */
export function parseBuilderAction(raw: Record<string, unknown>): BuilderAction | null {
  const base = ["action", "requestId", "shipId", "revision"];
  const fields = (...keys: string[]) => exact(raw, [...base, ...keys]);
  switch (raw.action) {
    case "addRoom": {
      const r = raw.room;
      return fields("room") &&
        record(r) &&
        exact(r, ["id", "name", "typeId", "icon"]) &&
        id(r.id) &&
        text(r.name) &&
        id(r.typeId) &&
        text(r.icon)
        ? { action: "addRoom", room: { id: r.id, name: r.name, typeId: r.typeId, icon: r.icon } }
        : null;
    }
    case "renameRoom":
      return fields("roomId", "name") && id(raw.roomId) && text(raw.name)
        ? { action: "renameRoom", roomId: raw.roomId, name: raw.name }
        : null;
    case "removeRoom":
      return fields("roomId") && id(raw.roomId)
        ? { action: "removeRoom", roomId: raw.roomId }
        : null;
    case "addEquipment": {
      const e = raw.equipment;
      return fields("equipment") &&
        record(e) &&
        exact(e, ["id", "name", "icon"]) &&
        id(e.id) &&
        text(e.name) &&
        text(e.icon)
        ? { action: "addEquipment", equipment: { id: e.id, name: e.name, icon: e.icon } }
        : null;
    }
    case "renameEquipment":
      return fields("equipmentId", "name") && id(raw.equipmentId) && text(raw.name)
        ? { action: "renameEquipment", equipmentId: raw.equipmentId, name: raw.name }
        : null;
    case "removeEquipment":
      return fields("equipmentId") && id(raw.equipmentId)
        ? { action: "removeEquipment", equipmentId: raw.equipmentId }
        : null;
    case "setRoomEquipment":
      return fields("roomId", "equipmentIds") &&
        id(raw.roomId) &&
        Array.isArray(raw.equipmentIds) &&
        raw.equipmentIds.length <= 100 &&
        raw.equipmentIds.every(id)
        ? { action: "setRoomEquipment", roomId: raw.roomId, equipmentIds: [...raw.equipmentIds] }
        : null;
    case "addRepresentation": {
      const r = raw.representation;
      const f = record(r) ? r.footprint : undefined;
      if (
        !fields("representation") ||
        !record(r) ||
        !exact(r, ["id", "sceneUuid", "footprint"]) ||
        !id(r.id) ||
        !uuid(r.sceneUuid) ||
        !record(f) ||
        !exact(f, ["regionUuid", "levelId"]) ||
        !uuid(f.regionUuid) ||
        !optionalId(f.levelId)
      )
        return null;
      const footprint =
        f.levelId === undefined
          ? { regionUuid: f.regionUuid }
          : { regionUuid: f.regionUuid, levelId: f.levelId as string };
      return {
        action: "addRepresentation",
        representation: { id: r.id, sceneUuid: r.sceneUuid, footprint }
      };
    }
    case "removeRepresentation":
      return fields("representationId") && id(raw.representationId)
        ? { action: "removeRepresentation", representationId: raw.representationId }
        : null;
    case "setActiveRepresentation":
      return fields("representationId") &&
        (raw.representationId === null || id(raw.representationId))
        ? { action: "setActiveRepresentation", representationId: raw.representationId }
        : null;
    case "placeRoom": {
      if (
        !fields("representationId", "roomId", "regionUuid", "levelId") ||
        !id(raw.representationId) ||
        !id(raw.roomId) ||
        !uuid(raw.regionUuid) ||
        !optionalId(raw.levelId)
      )
        return null;
      const placement = {
        action: "placeRoom" as const,
        representationId: raw.representationId,
        roomId: raw.roomId,
        regionUuid: raw.regionUuid
      };
      return raw.levelId === undefined
        ? placement
        : { ...placement, levelId: raw.levelId as string };
    }
    case "removeRoomPlacement":
      return fields("representationId", "roomId") && id(raw.representationId) && id(raw.roomId)
        ? {
            action: "removeRoomPlacement",
            representationId: raw.representationId,
            roomId: raw.roomId
          }
        : null;
    case "setMarker":
      return fields("representationId", "roomId", "equipmentId", "x", "y") &&
        id(raw.representationId) &&
        id(raw.roomId) &&
        id(raw.equipmentId) &&
        finite(raw.x) &&
        finite(raw.y)
        ? {
            action: "setMarker",
            representationId: raw.representationId,
            roomId: raw.roomId,
            equipmentId: raw.equipmentId,
            x: raw.x,
            y: raw.y
          }
        : null;
    case "removeMarker":
      return fields("representationId", "roomId", "equipmentId") &&
        id(raw.representationId) &&
        id(raw.roomId) &&
        id(raw.equipmentId)
        ? {
            action: "removeMarker",
            representationId: raw.representationId,
            roomId: raw.roomId,
            equipmentId: raw.equipmentId
          }
        : null;
    default:
      return null;
  }
}
