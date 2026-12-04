# WO-R1-D — Retrait du volet Ressources de la fiche

Branche `claude/refonte-r1`. Ne pas committer. Demande de HalTorns : l'Inventaire remplace les Ressources.

- Retirer le volet **Ressources** de la fenêtre du vaisseau : `public/templates/ship-sheet.hbs`, actions et handlers associés
  de `src/applications/ship-sheet.ts` (ajout, déplacement, suppression, édition, `TEMPLATE_DEFAULTS`, état du volet), CSS
  devenu inutile dans `src/styles/main.css`, clés `NSC.*` de `public/lang/fr.json` qui ne sont plus utilisées nulle part.
- **Données : ne rien migrer.** `Ship.resources` reste dans le schéma et les données existantes restent stockées, simplement
  plus affichées (choix le plus sûr : aucune perte, aucun changement de schéma). Garder le domaine `resources.ts`, ses
  commandes et ses tests (utilisés par l'API et les futures actions de terminal). Ajouter une phrase à ce sujet dans
  `docs/REFONTE-UX.md` §4.
- Adapter `tools/r1/recette.mjs` si elle touche aux ressources (ne pas l'exécuter).

## Acceptation

Preuve verte : `npm run typecheck && npm run lint && npm run format:check && npm test && npm run build`.
`grep -ri "resource" public/templates/ship-sheet.hbs` ne renvoie rien. Rapport court : fichiers, commandes, écarts.
