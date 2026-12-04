# WO-0.2-B — Ship Builder dans Foundry (lot 0.2)

Branche `claude/lot-0.2-builder`, après WO-0.2-A (domaine `geometry.ts` + commandes du builder). Ne pas committer.
Références : spec §7.2, §7.3, §16 (AC03, AC12, AC26) ; `src/applications/ship-manager.ts` (modèle de fenêtre),
`src/prototypes/presence.ts` (Regions/niveaux), `tools/lot01/recette.mjs` + `tools/p0/fvtt.mjs` (recette).
Langue : **français uniquement** : nouvelles clés dans `public/lang/fr.json` seulement, rien dans `en.json`.
API Foundry : vérifier chaque appel dans `node_modules/fvtt-types` (V14) ; ne rien patcher, ne pas recoder l'éditeur de Regions.

## Principe

Les géométries sont des **Regions natives** dessinées avec les outils natifs (rectangle, polygone point par point, annulation
native du dernier point, fermeture native). Le module « arme » une capture : la prochaine Region créée par ce MJ sur la
scène est contrôlée avant création, marquée d'un flag non sensible, puis rattachée au vaisseau par une commande.
Toutes les mutations du vaisseau passent par `commandService` (commandes du WO-A).

Flag : `flags["nexus-ship-command"] = { kind: "hull" | "room", shipId, representationId, roomId? }` (ids seulement).
Nom de Region neutre (« Nexus — coque » / « Nexus — salle »), visibilité « calque seulement » (constante V14 à vérifier),
`levels` = niveau courant de la vue si la scène a des niveaux. `levelId` du modèle = l'unique niveau de la Region, sinon absent.

## 1. `src/foundry/builder-guards.ts`

- `armCapture({ kind, shipId, representationId?, roomId? })` : active le calque et l'outil natif des Regions (rectangle pour la
  coque, polygone pour une salle ; vérifier la forme V14 de `ui.controls.activate`). Une seule capture armée ; `disarm()`.
- `preCreateRegion` (capture armée, utilisateur courant) : forme via `regionPolygon` ; coque = rectangle ; salle =
  `validatePolygon`, contenue dans la coque de même niveau de la représentation (`polygonInside`), sans chevauchement
  (`polygonsOverlap`) avec les autres salles de la représentation de même niveau. Refus : `return false` + notification
  française explicite (aucune Region créée). Sinon `updateSource` (flag, nom, visibilité, niveau).
- `createRegion` (même utilisateur, capture armée) : `addRepresentation` (coque, `sceneUuid` = scène) ou `placeRoom`, puis
  désarmer. Si la commande échoue : supprimer la Region créée et notifier.
- `preUpdateRegion` sur une Region marquée quand `shapes` ou `levels` changent (éditeur natif) : mêmes contrôles sur la
  nouvelle géométrie ; salle : marqueurs toujours dedans ; coque : contient toutes ses salles. Refus = `return false` + notification.
- `preDeleteRegion` sur une Region marquée : refuser (« supprimer depuis le Ship Builder ») sauf option `{ nscBuilder: true }`.
- Superposition de vaisseaux actifs : à l'activation (`setActiveRepresentation`) et à la modification d'une coque active,
  refuser si la coque recouvre (`polygonsOverlap`) la coque active d'un **autre** vaisseau sur la même scène et le même niveau.
- Marqueur : `armMarker({ shipId, representationId, roomId, equipmentId })` : prochain clic gauche sur le canvas →
  position monde ; refus si hors du polygone de la salle ; sinon `setMarker`. Échap / fermeture du builder désarme.
- Diagnostic (AC26) : `diagnose(ship)` liste les représentations dont la scène, la coque ou une salle n'existe plus.

## 2. `src/applications/ship-builder.ts` + `public/templates/ship-builder.hbs` (MJ seulement)

- Choix du vaisseau (liste déroulante) ; ouverture : bouton « Ship Builder » par vaisseau dans le Ship Manager, outil de
  contrôle de scène MJ (`fa-solid fa-compass-drafting`) et `api.openShipBuilder(shipId?)` (MJ seulement, comme `openShipManager`).
- Équipements : ajouter (nom, icône `fa-*`), renommer, supprimer (confirmation DialogV2).
- Salles logiques : ajouter, renommer, supprimer (confirmation), cases à cocher des équipements associés (`setRoomEquipment`).
- Représentations : liste (nom de scène, badge « active »/« inactive », diagnostic en rouge) ; « Nouvelle représentation sur la
  scène affichée » (arme la coque) ; « Activer » / « Désactiver » ; « Supprimer » (confirmation ; supprime ses Regions marquées
  avec `{ nscBuilder: true }` puis la représentation).
- Représentation sélectionnée : pour chaque salle logique, « Dessiner » (arme le polygone) ou « Supprimer le placement »
  (confirmation, supprime la Region) ; pour chaque équipement de la salle, « Placer l'icône » (arme le marqueur) et position actuelle.
- Texte d'aide court quand une capture est armée (ex. « Dessinez la salle : clic par sommet, double-clic pour fermer, clic
  droit pour annuler le dernier point » — vérifier le comportement natif réel de V14 et l'écrire exactement).
- Rafraîchir via `repository.onChange`. Échapper tout texte (`{{ }}` seulement). Styles sous `.nsc`, tokens `--nsc-*`.
- Enregistrer les hooks des gardes au `ready` (MJ) ; aucun listener multiplié à la réouverture.

## 3. Recette `tools/lot02/recette.mjs`

Serveur lancé par Claude sur http://localhost:30001, monde `ship-command-test` ; ne pas le lancer ni l'arrêter. Après
`npm run build`, ouvrir de nouveaux clients. N'imprimer QUE les erreurs de page et le JSON final. État de départ : supprimer
les vaisseaux et les Regions marquées de recettes précédentes. Utiliser deux scènes de test (créer « NSC Recette A/B » si absentes).
Clics réels dans le builder ; pour les géométries, créer la Region par `createEmbeddedDocuments` **pendant une capture armée**
(mêmes hooks que l'outil natif ; essayer d'abord un vrai dessin au rectangle sur le canvas et documenter si impossible).

- AC03 : coque 1000×600 ; salle polygonale valide → Region créée + placement ; nœud papillon → refusé, aucune Region ;
  salle hors coque refusée ; salle chevauchante refusée ; salle à mur commun acceptée ; édition native rendant une salle
  auto-intersectée → refusée, forme inchangée.
- Associations : 2 équipements dans une salle, marqueur dedans accepté, dehors refusé (vrai clic canvas si possible).
- AC12 : 2ᵉ représentation sur la scène B, activer ; ressources identiques, positions des tokens inchangées, une seule
  active, ancienne affichée inactive. Second vaisseau actif superposé sur la même scène → refusé.
- AC26 : suppression native d'une Region marquée refusée ; suppression de la scène B → diagnostic affiché, reste du vaisseau intact.
- Rechargement : tout persiste.
Écrire `docs/lot-0.2-results.md` (sorties réelles, limites, défauts trouvés).

## Acceptation

Recette JSON tous critères vrais (ou échec documenté honnêtement) ; preuve verte :
`npm run typecheck && npm run lint && npm run format:check && npm test && npm run build`.
Rapport court : fichiers, commandes + résultat, écarts, incertitudes.
