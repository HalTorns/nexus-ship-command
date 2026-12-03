// P0-B / P0-D : salle d'un token = Region dont la forme contient son centre, au niveau du token.
import { MODULE_ID, resolveRoom, type RoomResolution } from "../domain";

type Token = TokenDocument.Implementation;

export const isRoom = (region: RegionDocument.Implementation) =>
  region.getFlag(MODULE_ID as never, "room" as never) !== undefined;

export function roomOfToken(token: Token): RoomResolution {
  const scene = token.parent;
  if (!scene) return { kind: "none" };
  const { x, y } = token.object?.center ?? centerFromSource(token);
  const elevation = token._source.elevation;
  const level = token._source.level;
  const hits = scene.regions
    .filter((r) => isRoom(r) && r.includedInLevel(level) && r.testPoint({ x, y, elevation }))
    .map((r) => r.id!);
  return resolveRoom(hits);
}

function centerFromSource(token: Token) {
  // Taille en pixels via l'API native (gère grilles et formes) ; centre = coin + moitié.
  const { width, height } = token.getSize();
  return { x: token._source.x + width / 2, y: token._source.y + height / 2 };
}

/** Journal d'événements observés, pour vérifier quels hooks se déclenchent. */
export const events: Array<Record<string, unknown>> = [];

export function registerPresenceProbe() {
  Hooks.on("updateToken", (token, changed) => {
    const c = changed as Record<string, unknown>;
    if (!["x", "y", "level", "elevation", "width", "height", "_regions"].some((k) => k in c))
      return;
    events.push({
      hook: "updateToken",
      token: token.name,
      room: roomOfToken(token as Token),
      native: [...((token as Token).regions ?? [])].map((r) => r.name)
    });
  });
}
