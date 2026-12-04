# WO-S-C — Correctifs de la relecture (simplification)

Branche `claude/simplification`. Ne pas committer. Référence : `docs/SPEC-SIMPLIFIEE.md`. Corrige exactement ceci :

1. **Ownership** (`src/repository/journal-repository.ts`) : à chaque écriture et à la migration (y compris les journaux déjà
   en v3), la table `ownership` du journal doit devenir exactement `{ default: OBSERVER | NONE }` : toute entrée par
   utilisateur est retirée (syntaxe de suppression Foundry `-=<userId>` ou équivalent vérifié dans fvtt-types). Test unitaire
   du calcul de la mise à jour (fonction pure).
2. **Fusion de cargaison** (`src/domain/ship-sheet.ts`, `transferItem`) : ne fusionner avec une ligne existante que si
   `itemData` est équivalent (comparaison profonde, hors `_id` et `system.quantity`) ; sinon nouvelle ligne. Tests.
3. **Dépôt d'un Item du monde par le MJ** (`src/applications/ship-console.ts`) : renseigner aussi `itemData` (`toObject()`
   sans `_id`) pour que la ligne soit récupérable.
4. **Bouton flottant** : la position mémorisée (setting client) est indexée par id utilisateur (`{ [userId]: { left, top } }`).
   Adapter `tools/simple/recette.mjs` si besoin.
5. Ajouter dans `docs/SPEC-SIMPLIFIEE.md` une section « Limites connues » : un client MJ fermé entre l'écriture du vaisseau et
   celle de l'inventaire peut dupliquer (transfert) ou perdre (récupération) un objet ; un second MJ connecté ne peut pas
   créer/supprimer de vaisseau (seul le MJ actif écrit) ; les lignes de cargaison antérieures sans données d'objet ne sont pas
   récupérables.

## Acceptation

Preuve verte : `npm run typecheck && npm run lint && npm run format:check && npm test && npm run build`. Rapport court.
