# WO-S-A — Simplification : nettoyage, schéma v3, commandes joueur

Branche `claude/simplification`. Ne pas committer. **Référence qui fait foi : `docs/SPEC-SIMPLIFIEE.md`** (lis-la d'abord).
API Foundry : vérifier dans `node_modules/fvtt-types`. Français uniquement.

## 1. Supprimer le code mort (supprimer, pas commenter)

`src/domain/builder.ts`, `geometry.ts`, `presence.ts`, `resources.ts`, `duplicate.ts`, l'intention `AllocateIntent`/`parseIntent`
de `requests.ts` (garder `RequestDeduper`), `src/foundry/` (builder-guards), `src/prototypes/`, `src/applications/ship-builder.ts`,
`public/templates/ship-builder.hbs`, `public/templates/p0-cargo.hbs`, leurs tests, `tools/p0/*` **sauf `fvtt.mjs`**,
`tools/lot01/`, `tools/lot02/`, `tools/r1/`, `CommandService.addValidator`, l'ouverture du builder dans `main.ts` et l'API
(`openShipBuilder`), les clés `NSC.*` devenues inutiles. Ne touche pas encore à `ship-manager.ts`, `ship-sheet.ts`,
`ship-sheet.hbs` au-delà de ce qu'il faut pour compiler (WO-S-B les remplace) — tu peux les supprimer si c'est plus simple
et laisser `main.ts` sans fenêtre, WO-S-B la rajoute.

## 2. Schéma v3 — `ship.ts`, `migrations.ts`, `invariants.ts`, `ship-sheet.ts`, `commands.ts`

Selon la spec §Données. `createShip(name, newId)` : `visible: false`, capacité 10, verrouillé, une fonction par entrée du
catalogue. Migration v1 → v2 → v3 (fixtures v1 et v2 testées, champs inconnus toujours refusés là où ils l'étaient, données
gardées intactes). Invariants : entiers sûrs, `allocatedEnergy ≤ maxEnergy`, somme ≤ capacité, quantités entières ≥ 0,
`itemData` objet simple si présent.

Commandes (`parseCommand` reconstruit champ par champ, refuse le superflu) : `rename`, `setImage`, `setDescription`,
`setVisible { visible }`, `setEnergyCapacity`, `setEnergyLocked`, `allocateEnergy`, `addStation`, `updateStation`
(`name?`, `icon?`, `maxEnergy?`), `removeStation`, `addCargo` (avec `itemData?`), `setCargoQuantity`, `removeCargo`, et deux
nouvelles **commandes joueur** :

| Action | Champs | Effet dans le domaine |
| --- | --- | --- |
| `transferItem` | `actorUuid, itemId, quantity, line` (`line` = ligne de cargaison préparée par le client : snapshots + `itemData`) | ajoute `quantity` à une ligne existante de même `nameSnapshot`+`imgSnapshot`, sinon crée la ligne |
| `retrieveCargo` | `cargoId, actorUuid, quantity` | retire `quantity` de la ligne (supprimée à 0) ; refus si `itemData` absent ou quantité > stock |

## 3. Service — `command-service.ts` et un nouvel adaptateur `src/foundry/actor-items.ts`

- Émetteur non MJ : seules `allocateEnergy`, `transferItem`, `retrieveCargo` sont acceptées, et seulement si le vaisseau est
  `visible` (et `!energy.locked` pour `allocateEnergy`). Sinon refus explicite.
- `transferItem` / `retrieveCargo` : le MJ actif vérifie que l'émetteur est **OWNER** de l'acteur (`fromUuid`,
  `testUserPermission`), que l'Item existe sur cet acteur et que `quantity` (entier ≥ 1) ≤ `system.quantity` (1 si absent).
  **Le MJ reconstruit lui-même `line` depuis l'Item réel** (nom, image, description texte, `item.toObject()` sans `_id` dans
  `itemData`) : ne jamais faire confiance aux snapshots du client. Ordre : enregistrer le vaisseau, puis décrémenter ou
  supprimer l'Item (transfert) / créer l'Item avec `system.quantity` (récupération, ou incrémenter un Item identique déjà
  présent si simple). Si l'étape acteur échoue : rétablir le vaisseau (commande inverse) et renvoyer un refus.
- Repository : à chaque écriture, `ownership.default` = `OBSERVER` si `visible`, sinon `NONE`. `list()`/`get()` marchent
  côté joueur pour les journaux lisibles.

## 4. Tests

Migration v1/v2 → v3, chaque commande et refus, `parseCommand`, règles d'autorisation joueur (extraire une fonction pure
`authorizePlayerCommand(ship, command)` testable). Adapter `tests/domain/ship-fixture.ts`.

## Acceptation

Preuve verte : `npm run typecheck && npm run lint && npm run format:check && npm test && npm run build`.
Rapport court : fichiers supprimés/modifiés, commandes + résultat, écarts, incertitudes (notamment l'API V14 des Items).
