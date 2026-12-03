# Résultats bruts — WO-P0-BCDE

Exécution le 3 décembre 2026, Foundry 14.371, système Nexus 0.5.0, monde
`ship-command-test`, serveur existant `http://localhost:30001`.
Serveur non redémarré ; monde `le-voile-test` non utilisé. Aucun commit/push.
Les scripts utilisent le harnais Playwright existant et impriment un JSON final,
précédé des messages de console Foundry. Les booléens `checks` sont des observations :
un gate faux ne provoque pas un échec technique du script ; une exception produit
`error` et un code de sortie 1.

## P0-A — autorité : validé dans le scénario exécuté

Commande : `node tools/p0/p0a3.mjs` (code 0).

Le plantage initial a été reproduit : lecture de `.result` sur un journal vide
chez Gamemaster. Le script choisit maintenant le client `activeGM` pour lire le
journal et déconnecter l'autorité effective. Lyra et Kess sont replacés en salle.

Protocole : quatre clients, capacité 6, allocations 2 + 3, révision 10 ; demandes
concurrentes pour la dernière unité, répétition de `s1`, fermeture du MJ actif,
nouvelle demande au successeur, puis fermeture du dernier MJ et nouvelle demande.

Résultats observés :

- `activeGM = MJ2` sur les clients interrogés.
- Une demande acceptée à la révision 11 ; l'autre refusée « révision périmée ».
  L'ordre gagnant varie entre exécutions. Total après course : 6, jamais 7.
- Doublon : « ignoré : requestId déjà traité ».
- Après déconnexion de MJ2 : Gamemaster devient autorité et traite `s3` (« accepté »).
- Sans MJ : `activeGM = null`, aucune nouvelle réponse pendant les 2 secondes observées.
- Les quatre contrôles du JSON sont vrais.

Limites : absence de MJ observée sur une fenêtre bornée ; pas de crash pendant une
écriture en vol ni de preuve de persistance du dédoublonnage après bascule.
Cette sonde ne revalide pas la confidentialité du stockage : voir P0-C.

## P0-B — présence : validé après correction

Commande : `node tools/p0/p0b.mjs` (code 0).

Rectangle « Salle des machines » : (200,200), 600×400. Polygone « Soute » :
(1000,200), (1600,200), (1600,700), (1300,900), (1000,700).
Le script recrée les régions si absentes, sinon réapplique leurs formes via API.
Un token temporaire lié à Lyra est comparé sur Gamemaster et Joueur1.

| Cas | `roomOfToken` | `token.regions` natif |
| --- | --- | --- |
| Update x/y vers (300,300), drag simulé | Machines | Machines |
| Update x/y vers (1200,400), téléportation simulée | Soute | Soute |
| (750,300), centre exactement sur x=800 | Aucune | Machines |
| Token 2×2 en (650,300), voisin rectangle dès x=800 | Machines | Machines + voisine |
| Rechargement de Joueur1 avec le grand token | Machines | Machines + voisine |
| Hors salle en (1800,1000) | Aucune | Aucune |
| Joueur1 écrit `_regions: [machinesId]` hors salle | Aucune | Machines, valeur falsifiée |

La falsification est **acceptée** et répliquée chez le MJ. Le calcul du centre
ne fait pas confiance à `_regions`. Les instantanés MJ/J1 sont identiques dans
tous les cas ; les quatre contrôles du JSON sont vrais.

Défaut initial constaté : le centre PIXI était interpolé pendant l'animation,
avec des positions différentes sur les deux clients. Une téléportation pouvait
donc encore résoudre l'ancienne salle alors que le document était déjà déplacé.
`src/prototypes/presence.ts` utilise désormais les coordonnées source et
`getSize(token._source)`, puis les tests natifs de niveau et de géométrie.
Un test de régression vérifie que le centre animé et `_regions` falsifié ne
remplacent pas la position source. Aucune logique pure ajoutée dans `src/domain/`.

Hooks observés : `updateToken` (dont x/y, taille et `_regions`), `createToken`,
`deleteToken`, `createRegion`, `updateRegion`, `deleteRegion`. Le JSON conserve
leur ordre et les clés de changement. La première collecte brute contenait les
options circulaires Foundry ; elle a été remplacée par une collecte des clés.

Limites : grille carrée 100 pixels ; pas de validation hexagonale, de tous les
bords d'un polygone ou de toutes les rotations. Les déplacements B sont des
updates x/y ; le vrai geste souris est testé en C. L'écart sur la bordure et le
grand token est constaté, pas assimilé à une égalité des deux sémantiques.

## P0-C — overlay : validé après WO-P0-C2

Commande : `node tools/p0/p0c.mjs` (code 0, huit critères vrais).

Décision confirmée par HalTorns : le secret peut rester accessible en console
via les documents ; il doit être absent de l'interface joueur, du chat, du
canvas et des messages socket module destinés aux joueurs. `secretInDocuments`
reste informatif et vaut `true` ; il ne fait plus échouer `noSecret`.

Le vaisseau et sa projection portent maintenant `sceneId`, recopié lors de la
projection. Le setup renseigne celui du « Pont principal » ; la sonde complète
le vaisseau existant si nécessaire et synchronise sa projection. L'overlay
filtre les données sur la scène affichée pour les MJ comme pour les joueurs.

Joueur1 : icône `engines` visible, clic en (500,400), zoom/pan puis second clic
réussi. Lyra reçoit `sight.enabled: true` sur son TokenDocument de test, sans
patch du moteur de vision. Sélection puis vrai drag souris de (300,300) vers
(300,600), hors icône, overlay actif. `visible`, `isVisible`, `owner` et `sight`
valent tous `true`. La position initiale est restaurée dans `finally`
(`restored: true`) ; la vision activée reste une donnée du monde de test.

Sur « P0-C retour » : zéro icône et un conteneur `nsc-overlay`. Après retour
au pont : une icône `engines` et un conteneur, sans doublon.

```json
{
  "visible": true,
  "clicked": true,
  "clickedAfterPan": true,
  "noSecret": true,
  "selected": true,
  "dragged": true,
  "absentOnOtherScene": true,
  "noDuplicate": true
}
```

Aux cinq instantanés : `pixiSecrets: []`, `secretInDOM: false`,
`secretInChat: false`, `secretInSocket: false`, `secretInDocuments: true`.
La sonde recherche les marqueurs du secret de cette fixture dans les noms/textes
PIXI récursivement, le HTML du DOM, les contenus du chat et `storage.socketLog`.
Limites : contrôles ponctuels et marqueurs connus, pas une preuve exhaustive de
confidentialité. Dernière exécution C2 : `socketMessages: 1`, réponse reçue après
une intention avec révision périmée (`revision: -1`), sans mutation d'énergie.
Cette réponse ne contient aucun marqueur secret. Le contrôle porte sur le socket
module ; il ne revalide pas tous les transports P0-A ni les documents natifs.

Premier passage : sélection réussie mais drag sans déplacement ; la recherche
générique « SECRET » correspondait aussi au DOM natif. Après ciblage des marqueurs
de la fixture et délai entre sélection et drag (évite un double clic), le second
passage donne les résultats ci-dessus. Aucun contrôle avec overlay désactivé.

Preuve C2 : typecheck, lint, format:check, 15 tests dans 4 fichiers, build
production (7 modules, JS 0,30 kB), puis build:dev (12 modules, JS 10,02 kB) :
tous code 0. Le build dev reste installé. Aucun commit/push, aucune dépendance
ajoutée, serveur non redémarré. Fichiers C2 : `src/prototypes/overlay.ts`,
`src/prototypes/storage.ts`, `tools/p0/setup-scene.mjs`, `tools/p0/p0c.mjs`
et ce rapport.
## P0-D — niveaux : validé sur la scène dédiée

Commande : `node tools/p0/p0d.mjs` (code 0).

Création de « P0-D niveaux », deux documents embarqués `Level` Bas (0–10) et
Haut (10–20), puis deux régions rectangulaires identiques en XY avec `levels`
restreint à leur niveau respectif. Token en (300,300).

- Bas, élévation 0 : salle Bas uniquement, calcul module et régions natives.
- Changement du seul `level` vers Haut, élévation toujours 0 : salle Haut uniquement
  dans les deux calculs. Le champ `level` discrimine donc effectivement les salles.
- Haut, élévation 10 : salle Haut uniquement.
- Retour Bas, élévation 0 : salle Bas uniquement.
- Contrôles `low`, `high`, `back` vrais ; vue du MJ rétablie sur le pont.

Pas de nécessité de déclarer ce scénario inconcluant. Limites : test MJ, un
token et deux niveaux ; pas de preuve générale sur navigation joueur, escaliers,
vision ou régions avec contraintes d'élévation supplémentaires. Les scènes de
sonde restent dans le monde de test pour inspection.

## P0-E — cargaison : validé sur Nexus

Commande : `node tools/p0/p0e.mjs` (code 0).

Ouverture réelle de `CargoWindow` sur Sillage, six `DragEvent` avec
`DataTransfer` `text/plain` contenant type Item et UUID : deux drops de chaque
source (monde « Caisse de rations », Item embarqué sur Robot, Item du pack monde
`world.p0-cargo`). Quantité module observée dans le DOM : 1 puis 2 à chaque fois.

Comparaison complète `toObject()` avant/après les drops : inchangée pour les
trois sources ; `system.quantity` reste 1. Suppression des deux sources créées
par la sonde (Actor et compendium), nouveau rendu : chaque entrée garde son UUID,
son nom, sa quantité 2 et porte la classe `missing` avec « source supprimée ».
L'Item monde préexistant est conservé.

Template : rendu effectif et réponse HTTP 200 pour
`modules/nexus-ship-command/templates/p0-cargo.hbs`, fetch complémentaire 200 avec
le contenu attendu. Aucun 404 de template observé. Les trois contrôles finaux
(`sourceUnchanged`, `retainedMissing`, `templateLoaded`) sont vrais.

Limites : seul Nexus testé, conformément au work order ; le gate multisystème
plus large de la spec §15.1 reste ouvert. Pas de test des drops concurrents,
des droits joueur de cargaison, ni de suppression de l'Item monde préexistant.
Les entrées manquantes et le pack de test sont conservés pour inspection.

## Preuve et réserves communes

Les API ont été vérifiées dans `node_modules/fvtt-types` : documents Token
(`getSize`), Region (`testPoint`), Level (création embarquée), CompendiumCollection
(`createCompendium`, `importDocument`). La lecture du dossier d'installation
Foundry demandé a été refusée par le sandbox ; les API ont ensuite été exercées
contre le serveur 14.371 existant.

Chromium utilise SwiftShader : avertissements d'accélération matérielle et de
performance WebGL. Les joueurs signalent aussi l'absence de token donnant la
vision. Ces avertissements ne sont pas masqués dans les sorties.

Validation finale, exécutée séquentiellement avec arrêt au premier échec :

| Commande | Sortie réelle |
| --- | --- |
| `npm run typecheck` | Code 0, aucune erreur TypeScript |
| `npm run lint` | Code 0, aucune erreur ESLint |
| `npm run format:check` | Code 0, tous les fichiers conformes |
| `npm test` | Code 0, 4 fichiers et 15 tests réussis |
| `npm run build` | Code 0, 7 modules, JS production 0,30 kB |
| `npm run build:dev` | Code 0, 12 modules, JS développement 9,94 kB |

Le build de développement est celui laissé dans `dist/`. Une incompatibilité
de type d'une tentative avec `getCenterPoint` a été éliminée en utilisant
`getSize` sur la source. Une première vérification de format avait signalé B ;
le format a été corrigé avant la chaîne verte ci-dessus.

Périmètre des modifications : `src/prototypes/presence.ts`, test de régression,
scripts A3/B/C/D/E et ce rapport. Aucune dépendance ou architecture ajoutée.
Les changements concurrents de `docs/BRIEF.md` et `docs/PLAN-REVIEW-LOG.md`
n'ont pas été modifiés par cette intervention.
