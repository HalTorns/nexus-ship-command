# Nexus Ship Command — Plan

Source : spec §15 et §16. Chaque lot = une branche/PR, preuve verte avant commit, **2 rounds de relecture** (Codex `--model gpt-6-astra` si quota disponible, sinon Claude seul), consignés dans [`PLAN-REVIEW-LOG.md`](PLAN-REVIEW-LOG.md).

## 0.0 Squelette — fait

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

## Lots

| Lot | Livrable | Recette (spec §16) |
| --- | --- | --- |
| 0.1 Foundation | Manifeste, `ShipRepository`, modèles, migrations, Ship Manager, ressources personnalisables. | AC01, AC02, AC25 |
| 0.2 Builder | Placement rectangle, polygones, associations, représentations actives, contrôle des géométries. | AC03, AC12, AC26 |
| 0.3 Crew & Terminals | Affectations, Crew Monitor, marqueurs, permissions, terminaux génériques. | AC04–AC06, AC22, AC23 |
| 0.4 Engineering | Allocation énergétique (UI sur `domain/energy.ts`), états des équipements, consommations confirmées, cargaison Nexus. | AC07–AC11, AC16 |
| 0.5 Incidents | Icônes, découverte, projections équipage, révélations MJ. | AC14, AC15 |
| 0.6 Integration | API v1, provider de démonstration (Nexus Mini Games en cadrage), multi-ponts si P0-D réussi. | AC13, AC17–AC19 |
| 1.0 Release | Tests V14 multiclients, documentation MJ/joueurs, zip et manifeste de distribution. | AC20, AC21, AC24 + recette complète |

## Relecture par lot

1. Round 1 : relecture du plan du lot (work order) avant implémentation.
2. Round 2 : relecture du diff final + sortie des commandes de preuve.

Divergence persistante après 2 allers-retours : Claude tranche et note la décision dans le journal.
