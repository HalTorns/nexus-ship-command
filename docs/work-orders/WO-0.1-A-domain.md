# WO-0.1-A — Domaine pur du vaisseau (lot 0.1)

Branche `claude/lot-0.1-foundation`. Ne pas committer. Aucun global Foundry dans `src/domain/`.
Références : spec `docs/NEXUS_SHIP_COMMAND_SPEC.md` §6, §6.1, §7.1, §10.1 ; code existant `src/domain/energy.ts`, `requests.ts`.

## À faire

1. `src/domain/ship.ts` : types du §6 (Ship, Resource, CrewMember, Equipment, TerminalAction, RoomDefinition,
   Representation, RoomPlacement, CargoLine, Incident, Disclosure), `SHIP_SCHEMA_VERSION = 1`,
   `createShip(name, newId)` (vaisseau vide valide, revision 0, capacité 0), où `newId: () => string` est injecté.
2. `src/domain/invariants.ts` : `validateShip(ship): ShipIssue[]` couvrant le §6.1 (activeRepresentationId,
   salles placées → salle logique existante, marqueurs → équipement de la salle, équipement dans une seule salle,
   énergie via `validateEnergy` existant en adaptant Equipment → EnergyConsumer, ressources dans bornes/précision,
   cargo entiers ≥ 0, ids uniques par collection, nombres finis). Codes d'erreur stables (pas de libellés traduits).
3. `src/domain/resources.ts` : `addResource`, `renameResource`, `moveResource(id, toIndex)`, `updateResource`
   (valeur, unité, icône `fa-…`, précision entier 0–6, min/max optionnels, `showInSummary`), `removeResource`,
   `RESOURCE_TEMPLATES` (hull, fuel, oxygen, ammo, temperature, shields ; ids de modèle en anglais, libellés via
   clés i18n `NSC.ResourceTemplate.<id>`). Valeur arrondie à la précision ; refus si hors bornes ou min > max.
   L'énergie n'est pas une ressource. Toutes les fonctions sont immuables et renvoient `{ ok, ship } | { ok:false, error }`.
4. `src/domain/duplicate.ts` : `duplicateShip(ship, { name, keepCrew, keepCargo }, newId)` : nouvel id, revision 0,
   remap de tous les ids internes (ressources, équipements, salles, actions, cargo) avec références internes cohérentes
   (equipmentIds des salles, resourceCost.resourceId), sans représentations, sans `activeRepresentationId`,
   sans incidents ni disclosures ; crew/cargo copiés seulement si demandé. L'original n'est jamais muté.
5. `src/domain/migrations.ts` : `migrateShip(raw: unknown): { ok, ship, from } | { ok:false, error }` — registre
   ordonné de migrations par version, idempotent (migrer un vaisseau à jour = identité), refus si version future
   ou forme invalide ; migration 0→1 : objet sans `schemaVersion` complété par les champs par défaut.
6. Exporter depuis `src/domain/index.ts`. Tests Vitest dans `tests/domain/` pour chaque fichier : invariants
   (un cas valide + un cas par code d'erreur), ressources (AC02 : température min -100 sans max accepte -40,
   refuse -101 ; précision), duplication (AC25 : modifier une ressource du clone ne change pas l'original,
   références remappées, pas de spatial/incident), migrations (idempotence, version future refusée).

## Acceptation

`npm run typecheck && npm run lint && npm run format:check && npm test && npm run build` vert.
Rapport court : fichiers, commandes + résultat, écarts, points incertains (signaler toute ambiguïté de la spec).
