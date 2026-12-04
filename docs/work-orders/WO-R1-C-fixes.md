# WO-R1-C — Corrections du round Codex 1 (lot R1)

Branche `claude/refonte-r1`. Ne pas committer. Décisions de Claude : les 6 findings du round 1 sont **tous retenus**.

1. **Saisie perdue au rafraîchissement** (`ship-sheet.ts`) : quand `repository.onChange` arrive alors qu'un champ de la fiche a
   le focus, différer le rendu jusqu'au `focusout` de ce champ (un seul rendu différé), puis restaurer le focus si l'élément
   existe encore. Pas de cache de valeurs.
2. **Migration v1 tolérante** (`migrations.ts`) : un vaisseau v1 portant des champs inconnus (racine ou sous-objets) est
   migré en **retirant** ces champs avant la validation stricte v2 (le v2 reste strict). Test avec la fixture v1 + un champ
   d'import en trop à la racine et dans une ressource.
3. **Source d'inventaire disparue** : si `itemUuid` est présent et que `fromUuidSync` ne le résout pas (monde ou index de
   compendium), afficher sur la ligne un badge « source indisponible » (classe danger, texte en `fr.json`) ; l'instantané et la
   quantité restent utilisables.
4. **Entiers sûrs** : énergie (capacité, max, allocation) et quantités de cargaison exigent `Number.isSafeInteger` dans les
   commandes, `energy.ts` et les invariants. Tests aux bornes (`2**53`).
5. **Champs exacts partout** : `parseCommand` refuse les champs en trop pour **toutes** les actions, y compris celles du lot 0.1
   (`rename`, `setImage`, `setFaction`, ressources, `setEnergyCapacity`). Tests.
6. **Cache des fiches** (`ship-manager.ts`) : retirer l'instance du cache si son ouverture échoue ou se termine sans rendu
   (vaisseau supprimé entre-temps).

Ne pas lancer Foundry ni la recette. Preuve verte : `npm run typecheck && npm run lint && npm run format:check && npm test && npm run build`.
Rapport court : fichiers, commandes + résultat, écarts.
