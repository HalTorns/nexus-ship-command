# WO-R1-A — Domaine du lot R1 (postes, énergie, description, inventaire)

Branche `claude/refonte-r1`. Ne pas committer. Référence : `docs/REFONTE-UX.md` (prime sur la spec). Code pur dans `src/domain/`,
sans global Foundry, testé par Vitest. Français uniquement. Ne touche pas à `src/applications/`, `src/foundry/`, `public/`.

## 1. Catalogue — `src/domain/stations.ts`

`STATION_CATALOG` (ordre = ordre d'affichage), entrées `{ id, name, icon, maxEnergy, kind }` avec `kind` =
`"consumer" | "source" | "battery"` et `icon` = classes Font Awesome de repli. Ids et énergie max :

`piloting` Pilotage 0 · `reactor` Réacteur 0 (`source`) · `engines` Moteurs 3 · `shields` Boucliers 4 · `weapons` Armement 4 ·
`life-support` Support vital 2 · `medbay` Infirmerie 2 · `veil-reader` Lecteur du Voile 3 · `sensors` Capteurs 2 ·
`doors` Contrôle des portes 2 · `comms` Communications 1 · `computer` Informatique 2 · `surveillance` Surveillance 1 ·
`cargo` Soute 0 · `drones` Drones 3 · `cloaking` Camouflage 2 · `hacking` Piratage 2 · `backup-battery` Batterie de secours 0
(`battery`) · `crew-quarters` Quartiers d'équipage 0. Choisis des icônes FA 6 gratuites pertinentes (`fa-solid fa-…`).
`stationIconPath(typeId)` → `modules/nexus-ship-command/icons/stations/<id>.png` pour un id du catalogue, sinon `null`.

## 2. Modèle (schéma v2) — `ship.ts`, `migrations.ts`, `invariants.ts`, `duplicate.ts`

- `Ship.description: string` ; `Ship.energy = { capacity: number; locked: boolean }` ; `Equipment.radius: number` (rayon
  d'interaction en cases, > 0, défaut 1) ; `CargoLine.descriptionSnapshot?: string`.
- `SHIP_SCHEMA_VERSION = 2` ; migration v1 → v2 : `description: ""`, `energy.locked: true`, `radius: 1` sur chaque équipement ;
  le reste inchangé. Les formes strictes de `migrations.ts` acceptent les nouveaux champs (et refusent toujours l'inconnu).
- `createShip` : capacité **10**, `locked: true`, `description: ""`, et **un équipement par poste du catalogue**
  (`typeId` = id du catalogue, nom, icône, énergie max, `allocatedEnergy 0`, `canManageEnergy` = `kind === "consumer"` et
  `maxEnergy > 0`, `status "functional"`, `actions []`, `radius 1`).
- Invariant : `radius` fini > 0 ; `descriptionSnapshot` chaîne si présent. `duplicateShip` copie les nouveaux champs.

## 3. Commandes (dans `commands.ts` ou un nouveau `ship-sheet.ts`, branchées dans `applyCommand`/`parseCommand`)

Refus typés comme l'existant ; `parseCommand` reconstruit champ par champ et refuse les champs en trop.

| Action | Champs | Règles |
| --- | --- | --- |
| `setDescription` | `description` | chaîne ≤ 20 000 caractères |
| `addStation` | `station: { id, typeId, name, icon, maxEnergy, radius }` | id unique ; `typeId` du catalogue ou `"custom"` ; `maxEnergy` entier ≥ 0 ; `radius` > 0 |
| `updateStation` | `equipmentId, update: { name?, icon?, maxEnergy?, radius? }` | `maxEnergy` via `setMaxEnergy` de `energy.ts` (refus si allocation au-dessus) |
| `removeStation` | `equipmentId` | même effet que `removeEquipment` existant (salles et marqueurs nettoyés) |
| `allocateEnergy` | `equipmentId, amount` | valeur absolue via `allocate` de `energy.ts` (entier, ≤ max, somme ≤ capacité) |
| `setEnergyLocked` | `locked` | booléen |
| `addCargo` | `line: { id, itemUuid?, nameSnapshot, imgSnapshot?, descriptionSnapshot?, quantity }` | id unique ; quantité entière ≥ 0 |
| `setCargoQuantity` | `cargoId, quantity` | entier ≥ 0 |
| `removeCargo` | `cargoId` | |

`setEnergyCapacity` existe déjà : le garder.

## 4. Tests

Catalogue (19 postes, pas de téléporteur, ids uniques) ; `createShip` (capacité 10, verrouillé, 19 postes, invariants OK) ;
migration v1 → v2 (fixture v1 existante) ; chaque commande et chaque refus ; `parseCommand` (champs en trop, types).
Adapter les tests existants touchés par le schéma v2 sans affaiblir leurs assertions.

## Acceptation

Preuve verte : `npm run typecheck && npm run lint && npm run format:check && npm test && npm run build`.
Rapport court : fichiers, commandes + résultat, écarts, incertitudes.
