# WO-0.2-C — Corrections du round Codex 1 (lot 0.2)

Branche `claude/lot-0.2-builder` (PR #3). Ne pas committer. Français uniquement (aucune clé `en.json`, fichier supprimé).
Décisions de Claude sur les 8 findings du round 1 (voir `docs/PLAN-REVIEW-LOG.md`) :

1. **Superposition à l'activation dans la file du MJ actif** : ajouter à `CommandService` un point d'extension minimal
   `addValidator(fn: (ship: Ship, command: Command) => string | null)` appelé dans `#handle` après `applyCommand` et avant
   `repository.save` (refus = `reply(false, motif)`). `BuilderGuards` enregistre un validateur pour `setActiveRepresentation`
   (non nul) reprenant `checkActiveOverlap`. Retirer le contrôle client de `BuilderGuards.activate` (garder la notification du motif
   renvoyé). Couvre aussi la commande envoyée directement par socket.
2. et 7. **Géométrie robuste** dans `src/domain/geometry.ts` : découper chaque arête de P aux sommets de Q situés dessus et aux
   croisements avec les arêtes de Q, puis tester le milieu de chaque morceau.
   - `polygonInside(inner, outer)` = sommets de `inner` dans `outer` (bord inclus) **et** milieux des morceaux de `inner` (découpés par `outer`) dans `outer`.
   - `polygonsOverlap(a, b)` = un milieu de morceau de `a` strictement dans `b` (ou l'inverse), sinon point intérieur de `a` strictement dans `b` (ou l'inverse, cas des polygones identiques).
   - Tests : les deux contre-exemples du round (L concaves qui se recouvrent sur une aire 2 ; carré « inclus » dans le même carré entaillé de `y=10` à `y=2` entre `x=2` et `x=4`) + les tests existants restent verts.
3. **Niveau unique imposé** : dans `preCreateRegion` armé, `levels = [canvas.level.id]` si un niveau est affiché (écraser la valeur
   native). Dans `preUpdateRegion`, refuser tout changement de l'**ensemble** des niveaux (comparaison triée), pas seulement de `levelOf`.
4. **Capture consommée une seule fois** : au premier `preCreateRegion` accepté, déplacer la capture vers `#pending` (le flag accordé)
   et mettre `#capture = null` ; les créations suivantes ne sont ni marquées ni rattachées. `createRegion` ne rattache que la Region
   dont le flag égale `#pending` (kind, shipId, representationId, roomId).
5. **Protection par UUID** : `preUpdateRegion`/`preDeleteRegion` retrouvent le rôle d'une Region en cherchant `region.uuid` dans les
   représentations de **tous** les vaisseaux (coque ou salle, représentation, roomId), sans dépendre du flag.
6. **Échap désarme** : pendant une capture (toutes sortes), un `keydown` Escape sur `document` appelle `disarm()` ; l'écouteur est
   retiré au désarmement.
8. **`setMarker` non fini** : `applyBuilder` refuse `x`/`y` non finis avec un code typé `markerInvalid` (test ajouté).

Recette : ajouter dans `tools/lot02/recette.mjs`, sans casser l'existant :
- capture de coque → créer 2 rectangles en un seul `createEmbeddedDocuments` → 1 seule représentation ajoutée, l'autre Region non marquée ;
- retirer le flag d'une salle (`unsetFlag`) puis la supprimer nativement → refusé ;
- marqueur armé puis Escape → un clic dans la salle ne place rien.
Ne pas lancer le serveur Foundry (Claude le fait) ; ne pas exécuter la recette.

## Acceptation

Preuve verte : `npm run typecheck && npm run lint && npm run format:check && npm test && npm run build`.
Rapport court : fichiers, commandes + résultat, écarts, incertitudes.
