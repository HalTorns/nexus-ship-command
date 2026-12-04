# WO-S-B — Console du vaisseau et bouton flottant

Branche `claude/simplification`, après WO-S-A (schéma v3, commandes joueur). Ne pas committer. **Référence : `docs/SPEC-SIMPLIFIEE.md`.**
ApplicationV2 + HandlebarsApplicationMixin, pas de React. Charte : tokens `--nsc-*` et composants `nsc-*` déjà dans
`src/styles/main.css` (carte à coin coupé, mono, volets, 2 clics). Français uniquement. Toutes les mutations via `commandService`.

## 1. Console — `src/applications/ship-console.ts` + `public/templates/ship-console.hbs`

Remplace `ShipManager` et `ShipSheet` (supprimer ces fichiers, leurs templates et le CSS mort ; reprendre ce qui sert : dépôt
d'Item, barres d'énergie, liste de cargaison, 2 clics, rafraîchissement différé quand un champ a le focus). Une instance
(`id: nsc-ship-console`), ≈ 1000×700, redimensionnable, rafraîchie par `repository.onChange` ; onglet actif conservé.

- Barre d'onglets en haut : un onglet par vaisseau (nom, miniature) ; MJ : tous, icône œil ouvert/barré selon `visible`, et un
  onglet « + » en mode édition pour créer (dialogue nom). Joueur sans vaisseau visible : seul le texte « Indisponible » (grand,
  centré, style mono) remplace tout le contenu.
- Corps : **illustration** au centre (grande, `object-fit: contain`, coin coupé ; sans image : icône + texte) ; **colonne de
  droite** : « Énergie » `libre / total` en haut (+ cadenas : bouton pour le MJ, simple indicateur pour le joueur), puis les
  fonctions (logo PNG `stationIconPath`, sinon icône FA ; nom ; barres unitaires ; −/+ si autorisé, désactivés aux bornes).
- **Cargaison** sous le tout (pleine largeur) : liste comme la fiche Nexus (image, nom, quantité en mono, description
  dépliable au clic). Zone de dépôt « Glissez un objet ici ».
  - Dépôt d'un Item **possédé par un acteur** du joueur → `transferItem` (si `system.quantity` > 1 : petit dialogue quantité,
    défaut = tout). Dépôt d'un Item du monde par le MJ → `addCargo` (copie, comme avant).
  - Bouton « Récupérer » sur une ligne (si `itemData` et `game.user.character` possédé) → `retrieveCargo` (quantité 1 par clic,
    ou dialogue si > 1 : choisis le plus simple et note-le).
  - MJ : −/+ et suppression 2 clics.
- **Roue crantée** (MJ seulement, en haut à droite) : bascule le mode édition. En édition : champ nom, bouton FilePicker de
  l'illustration, capacité d'énergie, interrupteur « Visible par les joueurs », suppression du vaisseau (2 clics), et dans la
  liste des fonctions : nom et énergie max éditables, suppression (2 clics), ajout depuis le catalogue (absentes) ou fonction
  personnalisée (dialogue nom, icône FA, énergie max). Hors édition, aucun de ces contrôles n'apparaît.
- Les refus de commande s'affichent en notification lisible ; échapper tout texte (`{{ }}`).

## 2. Bouton flottant — `src/applications/floating-button.ts`

Élément `button.nsc-fab` ajouté à `document.body` au `ready` pour tous les utilisateurs : 48×48, coin coupé, fond `--nsc-panel`,
liseré `--nsc-accent`, icône `fa-solid fa-shuttle-space` en accent, ombre légère, `z-index` au-dessus du canvas mais sous les
fenêtres. Glisser (pointer events + `setPointerCapture`) le déplace, borné à la fenêtre ; au relâchement la position est
enregistrée dans un setting **client** `buttonPosition` `{ left, top }` (défaut : à droite des contrôles de scène, en haut).
Un clic sans déplacement (< 4 px) ouvre la console. Accessible : `aria-label`, Entrée/Espace ouvrent. Repositionner si la
fenêtre rétrécit. Supprimer les boutons des contrôles de scène dans `main.ts` ; l'API publique expose `openShipConsole()`.

## 3. Recette — `tools/simple/recette.mjs` (reprendre `tools/p0/fvtt.mjs`)

Serveur lancé par Claude sur http://localhost:30001 (monde `ship-command-test`) : ne pas le lancer, ne pas exécuter la recette.
N'imprimer que les erreurs de page et le JSON final. Départ : supprimer les vaisseaux ; s'assurer que Joueur1 a un personnage
(`game.user.character`, créé par le MJ si absent, propriétaire Joueur1) avec un Item `object` « Caisse de rations »
`system.quantity: 3`.

Clics réels : Joueur1 ouvre via le bouton flottant → « Indisponible ». MJ : bouton → roue → « + » crée « Odyssée », illustration
`nexus-ship-command/vaisseau-exemple.png` (setting via commande `setImage` acceptable), capacité 10, rend visible, déverrouille.
Joueur1 (recharger) : un onglet « Odyssée », répartit 2 énergie sur Boucliers ; glisse « Caisse de rations » (quantité 2) sur la
cargaison → personnage garde 1, cargaison 2 ; « Récupérer » → personnage 2, cargaison 1. MJ reverrouille → les −/+ joueur
sont désactivés. Bouton flottant déplacé par glisser puis position conservée après rechargement. MJ masque le vaisseau →
Joueur1 voit « Indisponible ». Captures (deviceScaleFactor 2) : `docs/img/console-mj-edition.png`, `docs/img/console-joueur.png`,
`docs/img/console-indisponible.png`.

## Acceptation

Preuve verte : `npm run typecheck && npm run lint && npm run format:check && npm test && npm run build`.
Rapport court : fichiers, commandes + résultat, écarts, incertitudes.
