# WO-0.2-A — Domaine du Ship Builder (lot 0.2)

Branche `claude/lot-0.2-builder`. Ne pas committer. Code pur sans global Foundry, testé par Vitest.
Références : spec §6, §6.1, §7.2, §7.3 ; `src/domain/commands.ts`, `src/domain/invariants.ts`, `src/domain/ship.ts`.
Langue : **français uniquement** (décision HalTorns 2026-12-03) ; ne rien ajouter à `public/lang/en.json`.

## 1. `src/domain/geometry.ts` (+ export dans `src/domain/index.ts`)

Types `Point = { x: number; y: number }`, `Polygon = Point[]` (ordre quelconque, non fermé).

- `normalizePolygon(points)` : retire les doublons consécutifs et le dernier point s'il répète le premier.
- `validatePolygon(points)` → `{ ok: true; polygon } | { ok: false; code: "tooFewVertices" | "zeroArea" | "selfIntersecting" | "notFinite" }`.
  ≥ 3 sommets distincts après normalisation ; aire |shoelace| > 1e-6 ; aucune intersection entre arêtes non adjacentes
  (y compris contact en un point et recouvrement colinéaire) ; un sommet répété non consécutif = auto-intersection.
- `polygonArea`, `pointInPolygon(p, poly)` (le bord compte comme dedans).
- `polygonInside(inner, outer)` : tous les sommets de `inner` dans `outer` (bord inclus) et aucun croisement propre d'arêtes
  (un intérieur strictement inclus ou collé au bord est accepté).
- `polygonsOverlap(a, b)` : vrai si les **intérieurs** se recouvrent. Un mur commun (arête partagée, totale ou partielle)
  ou un coin commun n'est **pas** un recouvrement ; inclusion, croisement, polygones identiques en sont.
- `shapeToPolygon(shape)` : depuis la forme d'une Region V14 (`{ type, x, y, width, height, rotation?, points?, hole? }`,
  vérifier dans `node_modules/fvtt-types` les champs réels de `rectangle` et `polygon`) → `{ ok, polygon } | { ok: false, code: "unsupportedShape" }`.
  `rectangle` (rotation en degrés autour du centre) et `polygon` (`points` = tableau plat x,y) seulement.
- `regionPolygon(shapes)` : exactement une forme, non `hole`, supportée ; sinon `unsupportedShape`.

Tests `tests/domain/geometry.test.ts` : carré valide ; 2 sommets ; 3 points colinéaires (aire nulle) ; nœud papillon
(auto-intersection, cas AC03) ; sommet répété ; mur commun et coin commun non chevauchants ; inclusion, croisement,
identiques chevauchants ; salle collée au bord intérieur du rectangle acceptée ; rectangle tourné de 90° ; forme ellipse refusée.

## 2. Commandes du builder (`src/domain/builder.ts`, branchées dans `applyCommand` / `parseCommand`)

Pures, refus typés (`{ ok: false, error: { code } }` comme `resources.ts`). Les géométries vivent dans les Regions ; le
domaine vérifie seulement la cohérence des références (la géométrie est contrôlée côté Foundry avec `geometry.ts`).

| Action | Champs | Règles |
| --- | --- | --- |
| `addRoom` | `room: { id, name, typeId, icon }` | id unique ; `equipmentIds: []` |
| `renameRoom` | `roomId, name` | |
| `removeRoom` | `roomId` | refus `roomPlaced` si placée dans une représentation, `roomHasIncidents` si incident |
| `addEquipment` | `equipment: { id, name, icon }` | défauts : `typeId "generic"`, `functional`, énergie 0/0, `canManageEnergy false`, `actions []` |
| `renameEquipment` | `equipmentId, name` | |
| `removeEquipment` | `equipmentId` | retire l'id des salles et les marqueurs associés |
| `setRoomEquipment` | `roomId, equipmentIds` | équipements existants, sans doublon ; un équipement déplacé quitte son ancienne salle ; les marqueurs devenus invalides sont retirés |
| `addRepresentation` | `representation: { id, sceneUuid, footprint: { regionUuid, levelId? } }` | id unique ; une Region ne sert qu'une fois dans le vaisseau |
| `removeRepresentation` | `representationId` | si active → `activeRepresentationId = null` |
| `setActiveRepresentation` | `representationId` (ou `null`) | existante ; un seul champ changé (atomique) |
| `placeRoom` | `representationId, roomId, regionUuid, levelId?` | salle existante, une fois par représentation (`roomAlreadyPlaced`) ; un footprint de même `levelId` existe ; Region unique |
| `removeRoomPlacement` | `representationId, roomId` | |
| `setMarker` | `representationId, roomId, equipmentId, x, y` | placement existant, équipement de cette salle, nombres finis ; remplace le marqueur existant |
| `removeMarker` | `representationId, roomId, equipmentId` | |

`parseCommand` : reconstruire chaque commande champ par champ (comme l'existant) ; ids `[\w.-]{1,64}` ; UUID Foundry
`[\w.-]{1,200}` ; texte borné. Après chaque commande acceptée, `checkInvariants` (existant) ne doit signaler aucun problème
nouveau : ajouter un test qui le vérifie pour une séquence complète. Tests `tests/domain/builder.test.ts` : chaque refus,
changement de représentation active sans autre champ modifié (AC12, ressources identiques), `parseCommand` refuse champs en trop/mal typés.

## Acceptation

Preuve verte : `npm run typecheck && npm run lint && npm run format:check && npm test && npm run build`.
Rapport court : fichiers, commandes + résultat, écarts, incertitudes (notamment la forme réelle des shapes V14).
