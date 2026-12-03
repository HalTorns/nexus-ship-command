// Présence (spec §8.2) : un token est dans une salle si son centre y est. Salles disjointes :
// plusieurs candidates = géométrie invalide, on ne donne aucun accès et on signale le conflit.

export type RoomResolution =
  { kind: "none" } | { kind: "room"; roomId: string } | { kind: "conflict"; roomIds: string[] };

export const resolveRoom = (candidateRoomIds: readonly string[]): RoomResolution => {
  const unique = [...new Set(candidateRoomIds)];
  if (unique.length === 0) return { kind: "none" };
  if (unique.length === 1) return { kind: "room", roomId: unique[0] as string };
  return { kind: "conflict", roomIds: unique.sort() };
};
