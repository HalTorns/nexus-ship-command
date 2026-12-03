# Journal de relecture

Une entrée par round : date, lot, relecteur (Codex `gpt-6.2-sol` medium ou Claude), verdict (`APPROVED` / `REVISE` / `BLOCKED`), findings retenus, décisions.

## 2026-12-03 — 0.0 Squelette

- Pas de relecture croisée (squelette sans logique métier hors `domain/energy.ts`, couvert par tests).

## 2026-12-03 — P0-A décisions

- Mesuré : JournalEntry `default: NONE` et compendium `PLAYER: NONE` lisibles par un joueur (données initiales, `getDocuments`, diffusion `modifyDocument`).
- **Décision HalTorns (« option 1 confirmée », 2026-12-03)** : secrets MJ lisibles en console acceptés, jamais affichés côté joueur ; pas de chiffrement.
- **Transport retenu** : socket module, expéditeur ajouté par le serveur (argument forgé ignoré), réponses ciblées `recipients` ; écriture canonique par `game.users.activeGM`. Boîtes JournalEntry : variante valide (ACL serveur vérifiées) gardée en repli.

## 2026-12-03 — P0 relectures (Claude seul pour la relecture ; implémentation Codex `gpt-6-astra`)

- Round 1 (relecture des sorties WO-P0-BCDE) : `REVISE`.
  - P0-C : gate `noSecret` à relire selon l'option 1.
  - Le drag J1 n'était pas testable, faute de vision sur le token de test.
  - Les icônes étaient dessinées sur toutes les scènes.
  - Corrigé par WO-P0-C2.
- Round 2 (relecture du diff WO-P0-C2, de `presence.ts` et des sorties) : `APPROVED`.
  - Le centre est lu sur la source plutôt que sur PIXI : correction pertinente, couverte par un test.
  - Le filtrage par `sceneId` est minimal.
  - Pas de patch ni de nouvelle dépendance.

## 2026-12-03 — Lot 0.1 (Codex astra pour A et B, Claude pour C : quota Codex épuisé)

- Round 1 (relecture du diff WO-0.1-A, domaine) : `APPROVED`. Les formes de migration sont strictes, la duplication remappe les ids, 100 tests.
- Round 2 (relecture de WO-0.1-B et du code C, puis recette Foundry) : `REVISE`, puis corrigé.
  - Typage des flags (B).
  - Une borne ne pouvait pas être retirée via le socket : `null` est désormais accepté et vaut « pas de borne ».
  - Les icônes `fa-solid fa-…` étaient refusées.
  - Après corrections, la recette est verte : `docs/lot-0.1-results.md`.
