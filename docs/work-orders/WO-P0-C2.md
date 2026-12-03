# Work order WO-P0-C2 — corrections après relecture Claude (round 1)

Même environnement et mêmes règles que `WO-P0-BCDE.md` (serveur 30001 déjà lancé, ne pas committer).

## Décision déjà prise (ne pas rediscuter)

HalTorns a confirmé l'option 1 : les données secrètes du MJ peuvent être lisibles en console par un joueur ;
elles doivent rester absentes de l'interface joueur, du chat, du canvas et des messages socket adressés aux joueurs.
Le gate P0-C « noSecret » se lit donc : aucun objet PIXI ni élément DOM ni message socket joueur contenant le secret.

## Tâches

1. `tools/p0/p0c.mjs` : remplacer le contrôle `noSecret` par la lecture ci-dessus (garder une ligne d'info
   `secretInDocuments` pour mémoire). Pour la sélection/drag côté Joueur1 : le token de test n'a pas de vision
   (`sight.enabled = false`) ; activer `sight.enabled: true` sur le token Lyra (donnée de test du monde, pas de patch
   du moteur de vision), puis valider sélection et vrai drag souris par J1 hors icône, avec l'overlay actif. Remettre Lyra en place.
2. `src/prototypes/overlay.ts` : ne dessiner que les icônes du vaisseau dont la représentation est sur la scène affichée.
   Ajouter `sceneId` aux données du vaisseau (`ShipFlags.sceneId`, recopié dans la projection) et filtrer sur
   `canvas.scene.id`. Mettre `tools/p0/setup-scene.mjs` à jour (sceneId = scène « Pont principal ») et ré-appliquer
   le sceneId au vaisseau existant dans p0c.mjs si absent. Vérifier : icône absente sur la scène « P0-C retour ».
3. Mettre à jour la section P0-C de `docs/p0-results.md` avec les nouvelles sorties réelles.

## Critères d'acceptation

- `node tools/p0/p0c.mjs` : `visible`, `clicked`, `clickedAfterPan`, `noSecret`, `selected`, `dragged`, `noDuplicate`,
  `absentOnOtherScene` vrais (ou échec documenté honnêtement).
- Preuve verte : `npm run typecheck && npm run lint && npm run format:check && npm test && npm run build`, puis `npm run build:dev`.

Rapport final court : fichiers modifiés, commandes + résultats, écarts.
