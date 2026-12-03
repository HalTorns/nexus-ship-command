# WO-0.1-B — Repository et service de commandes (lot 0.1)

Branche `claude/lot-0.1-foundation`, après WO-0.1-A. Ne pas committer.
Références : spec §5.2, §14 ; `docs/P0-REPORT.md` (décisions P0-A) ; prototypes `src/prototypes/storage.ts` (à reprendre, pas à importer).
Vérifier toute API Foundry dans `node_modules/fvtt-types`.

## À faire

1. `src/repository/ship-repository.ts` : contrat indépendant du support :
   `list(): ShipSummary[]`, `get(id): Ship | null`, `create(ship)`, `save(ship, expectedRevision)` (refus si révision
   différente, incrémente `revision`), `delete(id)`, `onChange(cb): () => void`.
2. `src/repository/journal-repository.ts` : implémentation : un JournalEntry par vaisseau, `ownership.default = NONE`,
   données dans `flags["nexus-ship-command"].ship`, lecture via `migrateShip` (vaisseau illisible → diagnostic, lecture
   seule, jamais supprimé). Écrire seulement si l'utilisateur est le MJ actif (`game.users.activeGM?.isSelf`).
   Migration au `ready` par le MJ actif : réécrit les vaisseaux dont `schemaVersion` est ancien (idempotent).
   `delete` supprime seulement le JournalEntry du vaisseau, jamais Actors/Items/scènes/tokens.
3. `src/domain/commands.ts` (pur, testé) : `applyCommand(ship, command)` pour les commandes du lot 0.1
   (rename, setImage, setFaction, addResource, renameResource, moveResource, updateResource, removeResource,
   setEnergyCapacity) en s'appuyant sur `resources.ts`/`energy.ts` ; résultat `{ok, ship} | {ok:false, error}`.
   Étendre `parseIntent` (requests.ts) ou ajouter `parseCommand` pour valider la forme à la frontière.
4. `src/services/command-service.ts` : socket `module.nexus-ship-command` ; l'expéditeur est le DERNIER argument ajouté
   par le serveur (jamais un champ du message) ; seul le MJ actif traite ; file sérialisée ; dédup `RequestDeduper` ;
   contrôle de révision ; réponse au seul demandeur (`{ recipients: [senderId] }`). En 0.1 toutes les commandes sont
   réservées aux MJ : un expéditeur non-MJ est refusé avec motif. Le MJ actif applique localement sans passer par le socket ;
   un autre MJ passe par le socket. API interne `execute(command): Promise<Reply>` avec délai max et motif lisible
   (« aucun MJ actif » si `activeGM` est nul).
5. Brancher dans `src/main.ts` (init/ready) sans casser les prototypes dev. Tests Vitest pour `commands.ts` et
   l'extension de validation. Le code Foundry (repository, service) n'a pas besoin de test unitaire mais doit être fin.

## Acceptation

Preuve verte : `npm run typecheck && npm run lint && npm run format:check && npm test && npm run build`.
Rapport court : fichiers, commandes + résultat, écarts, incertitudes.
