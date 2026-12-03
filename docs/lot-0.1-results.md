# Recette lot 0.1 — Foundation

Foundry 14.371, Nexus 0.5.0, monde `ship-command-test`, build de production (`npm run build`), 3 décembre 2026.
Script : `node tools/lot01/recette.mjs` (clics réels dans le Ship Manager ; journaux P0 supprimés au départ).

| Critère | Résultat |
| --- | --- |
| Bouton MJ (contrôles de scène, groupe Tokens) | visible pour le MJ |
| AC01 deux vaisseaux persistants | après rechargement : « Alpha » (-40) et « Alpha clone » (15), indépendants |
| AC02 température min -100 sans max | -40 accepté ; -101 refusé, notification « Commande refusée : resourceOutOfBounds », valeur restée à -40 |
| AC25 duplication | clone : nouvel id de vaisseau et de ressource, sans représentation ; clone modifié à 15, original resté à -40 |
| Suppression (confirmation) | Actors 3, Items 1, scènes 5 avant et après |
| Joueur1 | bouton invisible, `api.openShipManager()` refusé (avertissement), aucun nom de vaisseau dans son interface |

Défaut trouvé par la recette et corrigé : le domaine refusait les icônes au format Font Awesome complet
(`fa-solid fa-…`) ; la validation accepte maintenant une liste de classes `fa-*` (test ajouté).

Limites :
- un seul MJ connecté (le chemin « MJ non actif → socket » est couvert par P0-A, pas rejoué ici) ;
- les motifs de refus du service sont en français dans une interface anglaise (à localiser au lot 0.3) ;
- l'image (FilePicker) n'est pas exercée par le script.
