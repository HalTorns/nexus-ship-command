# Recette lot R1 — charte et fiche du vaisseau

Foundry 14.371, monde `ship-command-test`, build de production, 4 décembre 2026. Script : `node tools/r1/recette.mjs`.
Clics réels ; capture : [`img/r1-ship-sheet.png`](img/r1-ship-sheet.png).

| Critère | Résultat |
| --- | --- |
| Liste → « Créer un vaisseau » | la fiche d'« Odyssée » s'ouvre ; 16 postes, réserve 10, cadenas fermé |
| Description | enregistrée et relue |
| Inventaire | dépôt d'un Item du monde (glisser-déposer), +, −, suppression en 2 clics |
| Énergie | répartition 4 + 3 + 3, « + » désactivé à 0 libre, « − » libère, capacité modifiée |
| Postes | poste personnalisé ajouté, poste supprimé en 2 clics |
| Rechargement | tout persiste |
| Joueur1 | ni bouton ni fiche |

Rejouée verte après les corrections du round Codex 1.

Limites :
- le badge « source indisponible » (Item source supprimé) n'est pas exercé par le script, seulement le code ;
- les recettes des lots 0.1 et 0.2 ont été adaptées au nouveau parcours mais pas rejouées ;
- le Ship Builder du lot 0.2 reste accessible (bouton « Constructeur de vaisseaux ») jusqu'au lot R2 qui le remplace.
