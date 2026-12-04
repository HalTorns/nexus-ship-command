# WO-R1-B — Charte et fenêtre de gestion du vaisseau (lot R1)

Branche `claude/refonte-r1`, après WO-R1-A (catalogue `src/domain/stations.ts`, schéma v2, commandes `setDescription`,
`addStation`, `updateStation`, `removeStation`, `allocateEnergy`, `setEnergyLocked`, `addCargo`, `setCargoQuantity`,
`removeCargo`) et WO-LOGOS (`public/icons/stations/<id>.png`). Ne pas committer. Référence : `docs/REFONTE-UX.md` §4.
Français uniquement (`public/lang/fr.json`, clés `NSC.*`). ApplicationV2 + HandlebarsApplicationMixin, pas de React. API
Foundry : vérifier dans `node_modules/fvtt-types`. Toutes les mutations via `commandService` (comme `ship-manager.ts`).

## 1. Charte — `src/styles/main.css`

Recopier la charte de la fiche de personnage du système Nexus (lire
`../Holysheet-Nexus-System/src/styles/theme.css` et `src/ui/Inventory.tsx`) **sans importer** ce CSS : le module reste
indépendant du système. Tokens `--nsc-*` sous `.nsc` : bg `#0b131e`, surface `#111923`, panel `#1d2c3a`, interactive `#233442`,
border `#304251`, primary `#8ac4d5`, accent `#7fc5d4`, text `#e2eef5`, muted `#91a5b7`, inactive `#293848`, warning `#f0a06a`,
danger `#ff5e76`, success `#66e4b7`. Composants équivalents préfixés `nsc-` : carte à coin coupé avec liseré gauche accent,
`nsc-mono` (labels/chiffres, majuscules, espacés), `nsc-icon-button` carré, `nsc-primary`, `nsc-danger`, image à coin coupé,
volet repliable (en-tête chevron + titre mono + bouton +, comme l'inventaire), ligne de liste (fond surface, liseré accent),
champ (`nsc-field`), focus visible. Remplacer l'ancien style du Ship Manager et du Ship Builder par ces tokens.

## 2. Liste des vaisseaux — `ShipManager` (fenêtre `#nsc-ship-manager`, ~420 px)

Bouton de contrôle de scène existant (libellé « Ship Management ») → liste : recherche, une ligne par vaisseau (image miniature,
nom, faction), clic = ouvre la fenêtre du vaisseau ; « Créer un vaisseau » (dialogue nom) crée **puis ouvre** sa fenêtre ;
dupliquer (dialogue existant) ; supprimer avec suppression en 2 clics (la corbeille devient une coche danger). Le formulaire
d'édition et les ressources quittent cette fenêtre.

## 3. Fenêtre du vaisseau — `src/applications/ship-sheet.ts` + `public/templates/ship-sheet.hbs`

Une instance par vaisseau (`id: nsc-ship-sheet-<shipId>`), MJ seulement, ~1000×720, redimensionnable, rafraîchie par
`repository.onChange`, état des volets ouverts conservé entre deux rendus. Mise en page :

- En haut : le **nom** (champ large, majuscules, style « nom » de la fiche) et la faction.
- À gauche (≈ 45 %) : **l'image du vaisseau** en grand (`object-fit: contain`, coin coupé), bouton FilePicker natif ; sans
  image : zone vide avec icône et texte « Choisir l'image du vaisseau ».
- À droite, volets repliables :
  1. **Description** : zone de texte simple, enregistrée au `change` (`setDescription`).
  2. **Inventaire** : liste comme la fiche (image, nom, quantité en mono avec −/+, suppression 2 clics), clic sur le nom =
     déplie la description (texte, HTML retiré). Dépôt d'un **Item** par glisser-déposer sur le volet (données de glisser
     natives `TextEditor.getDragEventData` ou équivalent V14 à vérifier ; `fromUuid` → instantané nom/image/description ;
     même source déjà présente = +1). Message vide « Glissez un objet ici ».
  3. **Réserve d'énergie** : capacité (entier ≥ 0, `setEnergyCapacity`), « libre / total » en mono, bouton cadenas
     (`setEnergyLocked`, infobulle : verrouillé = seul le MJ répartit). Pour chaque poste qui consomme (`maxEnergy > 0`) : logo,
     nom, **barres unitaires** (une case par unité de `maxEnergy`, pleines = allouées, couleur accent), boutons −/+
     (`allocateEnergy`), désactivés aux bornes ou si plus d'énergie libre.
  4. **Postes** : liste (logo PNG `stationIconPath`, sinon icône FA ; nom éditable ; énergie max ; rayon en cases ; suppression
     2 clics). Ajout : liste déroulante des postes du catalogue absents + « Poste personnalisé » (dialogue : nom, icône FA,
     énergie max) → `addStation` (id `foundry.utils.randomID()`).
  5. **Ressources** (replié par défaut) : l'édition des ressources du lot 0.1, déplacée ici sans changer son comportement.
- En bas : bouton principal « Déployer dans la scène courante » **désactivé**, mention « bientôt ».
- Échapper tout texte (`{{ }}`, jamais `{{{ }}}`) ; les refus de commande s'affichent en notification lisible.

## 4. Recette — `tools/r1/recette.mjs` (reprendre `tools/p0/fvtt.mjs` et le style de `tools/lot02/recette.mjs`)

Serveur lancé par Claude sur http://localhost:30001 (monde `ship-command-test`) : ne pas le lancer ni l'arrêter, ne pas
exécuter la recette. N'imprimer que les erreurs de page et le JSON final. État de départ : supprimer les vaisseaux. Clics réels :
créer « Odyssée » depuis la liste → la fenêtre s'ouvre ; 19 postes, capacité 10, cadenas fermé ; description enregistrée ;
déposer un Item du monde (événement `drop` avec `DataTransfer`) puis +, −, suppression 2 clics ; répartir 4+3+3 puis + refusé
(désactivé) ; − libère ; changer la capacité ; ajouter un poste personnalisé, supprimer un poste (2 clics) ; recharger : tout
persiste ; Joueur1 : pas de bouton ni de fenêtre. Capture d'écran de la fenêtre (deviceScaleFactor 2) dans
`docs/img/r1-ship-sheet.png`.

## Acceptation

Preuve verte : `npm run typecheck && npm run lint && npm run format:check && npm test && npm run build`.
Rapport court : fichiers, commandes + résultat, écarts, incertitudes.
