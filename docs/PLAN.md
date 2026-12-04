# Nexus Ship Command — Plan

Source : spec §15 et §16. Chaque lot = une branche/PR, preuve verte avant commit, **2 rounds de relecture** (Codex `gpt-6.2-sol` medium si quota disponible, sinon Claude seul), consignés dans [`PLAN-REVIEW-LOG.md`](PLAN-REVIEW-LOG.md).

> **4 décembre 2026 — simplification** : le module se réduit à la console de gestion du vaisseau ([`SPEC-SIMPLIFIEE.md`](SPEC-SIMPLIFIEE.md), fait foi). Les lots ci-dessous au-delà de R1 (scène modèle, déploiement, équipage, terminaux, incidents) sont abandonnés. Lot S (console à onglets, bouton flottant, transfert de cargaison) : fait.

## 0.0 Squelette — fait

## P0 — fait (voir résultat ci-dessous)

Repo, outillage, manifeste, lang fr/en, arborescence `src/`, `domain/energy.ts` testé, jonction Foundry.

## P0 — Prototypes V14 (gates)

Chaque prototype documente : build Foundry, versions système/module, résultat, limites, décision.

| ID | Sujet | Gate de succès | Repli si échec |
| --- | --- | --- | --- |
| P0-A | Stockage / ACL / transport | JournalEntry privé + projection ; 2 joueurs ne reçoivent aucun état caché ; mutation non autorisée refusée (ACL boîte de requêtes par utilisateur). | Écritures MJ seules, demandes joueurs validées manuellement. |
| P0-B | Régions & présence | Rectangle + polygone via API native ; présence correcte après drag-and-drop, téléportation, bordure, grand token, rechargement, autre vue. | — (bloquant) |
| P0-C | Overlay canvas | Icône cliquable, zoom/pan, sélection, icône non autorisée masquée sans fuite de position, teardown propre, sans patcher la vision. | Contrôles via fenêtres seulement. |
| P0-D | Niveaux | Deux niveaux natifs aux mêmes XY ; présence correcte au changement de niveau. | Mode 2D seulement en 0.x. |
| P0-E | Cargaison | Drag-and-drop d'Items **Nexus** par UUID, quantité module indépendante, fallback si source supprimée. | Références simples sans transfert natif. |

### Résultat P0 (3 déc. 2026, détail : [`P0-REPORT.md`](P0-REPORT.md))

- **P0-A** : aucun stockage natif privé → secrets MJ lisibles en console acceptés (option 1, HalTorns), jamais affichés côté joueur. Transport : socket module (expéditeur attesté par le serveur) ; écrivain unique `game.users.activeGM`.
- **P0-B** : présence = centre source du token + `testPoint` + `includedInLevel` ; `token.regions` / `_regions` non fiables (multi-points, falsifiable).
- **P0-C** : conteneur PIXI dans `canvas.interface`, teardown au `canvasTearDown` ; icônes filtrées par scène et audience.
- **P0-D** : niveaux natifs exploitables (multi-ponts possible au lot 0.6).
- **P0-E** : cargaison par UUID + quantité module + instantané (Nexus).

Impact sur les lots : 0.1 stocke le vaisseau dans un JournalEntry écrit par le MJ actif ; 0.3 reprend `presence.ts`, l'overlay et le transport socket (avec un test de non-régression de l'attestation d'expéditeur) ; 0.4 reprend `CargoWindow`.

## Lots

| Lot | Livrable | Recette (spec §16) |
| --- | --- | --- |
| 0.1 Foundation (fait, voir `lot-0.1-results.md`) | Manifeste, `ShipRepository`, modèles, migrations, Ship Manager, ressources personnalisables. | AC01, AC02, AC25 |
| 0.2 Builder (fait, voir `lot-0.2-results.md`) | Placement rectangle, polygones, associations, représentations actives, contrôle des géométries. | AC03, AC12, AC26 |
| 0.3 Crew & Terminals | Affectations, Crew Monitor, marqueurs, permissions, terminaux génériques. | AC04–AC06, AC22, AC23 |
| 0.4 Engineering | Allocation énergétique (UI sur `domain/energy.ts`), états des équipements, consommations confirmées, cargaison Nexus. | AC07–AC11, AC16 |
| 0.5 Incidents | Icônes, découverte, projections équipage, révélations MJ. | AC14, AC15 |
| 0.6 Integration | API v1, provider de démonstration (Nexus Mini Games en cadrage), multi-ponts si P0-D réussi. | AC13, AC17–AC19 |
| 1.0 Release | Tests V14 multiclients, documentation MJ/joueurs, zip et manifeste de distribution. | AC20, AC21, AC24 + recette complète |

## Relecture par lot

1. Round 1 : relecture du plan du lot (work order) avant implémentation.
2. Round 2 : relecture du diff final + sortie des commandes de preuve.

Divergence persistante après 2 allers-retours : Claude tranche et note la décision dans le journal.
