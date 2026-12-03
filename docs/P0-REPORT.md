# Rapport des prototypes P0 (spec §15.1)

- **Date** : 3 décembre 2026
- **Foundry** : V14 Stable, build 14.371 (serveur headless `node main.js`, Node 24.16)
- **Système** : Nexus 0.5.0 (seul système testé, décision « Nexus uniquement »)
- **Module** : nexus-ship-command 0.0.1, build de développement (`npm run build:dev`)
- **Monde** : `ship-command-test` : Gamemaster et MJ2 (MJ), Joueur1, Joueur2, trois acteurs (2 PJ, 1 PNJ)
- **Clients** : 2 à 4 navigateurs Chromium en parallèle (Playwright), scripts dans `tools/p0/`
- **Sorties brutes** : [`p0-results.md`](p0-results.md)

Code prototype : `src/prototypes/`, chargé uniquement par le build de développement et exposé sous
`api.__p0`. Le build de production n'en contient rien (vérifié : `dist/main.js` fait 0,30 kB).

## Synthèse des décisions

| Gate | Résultat | Décision technique |
| --- | --- | --- |
| P0-A stockage | Aucun stockage natif privé | Les secrets du MJ peuvent être lisibles en console (**option 1, confirmée par HalTorns**). Ils ne sont jamais affichés côté joueur. |
| P0-A transport | Socket du module, expéditeur attesté par le serveur | Les intentions des joueurs passent par `module.nexus-ship-command`. Les réponses ciblent le demandeur (`recipients`). Les boîtes JournalEntry restent en repli. |
| P0-A autorité | `game.users.activeGM` désigne un seul écrivain, avec bascule automatique | Une file sérialisée par MJ actif, plus `revision`, plus dédoublonnage `requestId`. Sans MJ actif, les écritures sont suspendues. |
| P0-B présence | Validée | Le calcul du module se fait sur le **centre source** du token (`_source.x/y` + `getSize`), plus `testPoint` et `includedInLevel`. On ne se fie ni à `token.regions` ni à `_regions`. |
| P0-C overlay | Voir §P0-C | Un `PIXI.Container` dans `canvas.interface`, créé au `canvasReady` et détruit au `canvasTearDown`, sans patch. |
| P0-D niveaux | Validée (MJ, deux niveaux) | Le support multi-niveaux est possible en 0.x : le champ `levels` des régions et le `level` du token suffisent. |
| P0-E cargaison | Validée sur Nexus | Le module stocke des références par UUID, avec sa propre quantité et un instantané nom/image comme repli. L'Item source reste intact. |

## P0-A : stockage, autorité, transport

**Protocole** : `tools/p0/p0a.mjs`, `p0a2.mjs`, `p0a3.mjs`. Vaisseau dans un JournalEntry avec `ownership.default = NONE`.
Projection pour l'équipage dans un autre JournalEntry (OBSERVER pour J1 et J2). Une boîte par joueur (OWNER pour ce joueur seul).
Espion `game.socket.onAny` côté joueurs. Compendium monde avec `PLAYER: NONE`.

**Résultats** :
- **Confidentialité : échec du stockage natif.** Le JournalEntry `default: NONE` est présent dans `game.journal` et dans
  `game.data` chez les joueurs. Chaque modification par le MJ leur est diffusée (`modifyDocument`) avec le contenu secret.
  Un compendium avec `PLAYER: NONE` est invisible dans l'interface, mais `getDocuments()` (et une requête socket brute)
  renvoie son contenu, et ses mises à jour sont diffusées. C'est le même constat que dans le système Nexus.
- **ACL des boîtes : vérifiées côté serveur.**
  - Écrire dans la boîte d'un autre joueur est refusé, y compris par une requête socket brute.
  - Modifier l'`ownership` de sa propre boîte est refusé (« ownership may only be modified by a GM or Assistant GM user »).
  - Créer un JournalEntry est refusé. Écrire dans la projection (OBSERVER) est refusé.
- **Identité** : le `userId` passé au hook `updateJournalEntry` vient du serveur. Un `options.userId` forgé et un champ
  `userId` dans la donnée sont ignorés.
- **Socket du module** (`"socket": true`) : l'écouteur reçoit `(payload, senderId)`, et le serveur ajoute l'id réel de
  l'expéditeur. Un argument supplémentaire forgé (`"FAUX_USER_ID"`) est supprimé. L'option `{recipients: []}` est
  filtrée côté serveur, et le message n'est livré à personne.
- **Contrôles côté MJ, tous observés** :
  - Intention valide acceptée, avec projection mise à jour.
  - Doublon `requestId` ignoré. Révision périmée refusée.
  - Token d'un autre joueur refusé. Token hors du poste d'énergie refusé. Forme invalide refusée.
- **AC09** : deux joueurs demandent en même temps la dernière unité sur la même révision. Une seule demande est acceptée,
  l'autre est refusée pour révision périmée, et le total ne dépasse jamais la capacité.
- **Autorité** : avec deux MJ connectés, tous les clients désignent le même `activeGM` (MJ2), qui est le seul à traiter.
  Quand il se déconnecte, l'autre MJ prend le relais et traite la demande suivante. Sans MJ, `activeGM = null` et aucune
  réponse n'arrive.

**Limites** :
- Dédoublonnage en mémoire : il est perdu lors d'une bascule. Un rejeu tardif reste bloqué par `revision`.
- Pas de test de coupure du MJ au milieu d'une écriture.
- L'attestation de l'expéditeur par le socket n'est pas documentée par Foundry : elle est à re-tester à chaque mise à
  jour, et un test de non-régression est à prévoir au lot 0.3.

**Décisions** :
1. Secrets du MJ, **option 1, confirmée par HalTorns le 2026-12-03**. Les incidents cachés et les fiches ennemies peuvent
   être lisibles en console par un joueur. Ils ne figurent jamais dans l'interface joueur, le chat, le canvas, ni les
   messages socket adressés aux joueurs. Pas de chiffrement. Écart documenté par rapport à la spec §5.1 et §5.3 :
   voir `BRIEF.md`.
2. Stockage canonique : un JournalEntry par vaisseau (flags du module), écrit par le seul MJ actif. Les projections
   restent utiles pour le rendu joueur, mais ne sont plus une barrière de sécurité.
3. Transport : socket du module, avec la validation déjà prototypée (`parseIntent`, `RequestDeduper`, révision,
   contrôle du token et de la présence).

## P0-B : régions et présence

**Protocole** : `tools/p0/p0b.mjs`, avec deux clients (MJ et J1). Un rectangle et un polygone sont créés par
`createEmbeddedDocuments("Region")`.

**Résultats** :
- Pour le déplacement, la téléportation, le grand token, le rechargement et la vue depuis l'autre client, la salle
  calculée par le module est la même chez le MJ et chez J1.
- **Écart avec le natif** : `token.regions` utilise plusieurs points d'appartenance. Un token 2×2 à cheval appartient
  donc aux deux salles, et un centre exactement sur la bordure compte dans la salle. Le module retient « le centre et une
  seule salle ».
- Un joueur peut **écrire lui-même `_regions`** sur son token : le serveur l'accepte et le diffuse. C'est pourquoi le
  calcul du module ignore `_regions`.
- Un défaut corrigé : le centre PIXI (`token.object.center`) est interpolé pendant l'animation, ce qui faisait différer
  la présence entre clients. On utilise maintenant les coordonnées source.
- Hooks à observer : `createToken`, `updateToken` (x, y, width, height, level, elevation), `deleteToken`,
  `createRegion`, `updateRegion`, `deleteRegion`.

**Limites** : grille carrée seulement, pas de rotation de région, pas d'hexagones.

**Décision** : présence = centre source du token, plus `region.testPoint` et `includedInLevel`. Les salles doivent
être disjointes, et un conflit ne donne aucun accès (`resolveRoom`). La règle « bordure » est la suivante : un centre
exactement sur le bord est **hors** de la salle.

## P0-C : overlay canvas

**Protocole** : `tools/p0/p0c.mjs`, avec deux clients (MJ et J1), une seconde scène « P0-C retour », et des clics et drags de souris réels.

**Résultats (après WO-P0-C2)** : les huit critères sont vrais.
- L'icône est visible et cliquable chez J1, y compris après un zoom/pan.
- L'icône secrète est absente du canvas, du DOM, du chat et du socket chez J1.
- J1 peut sélectionner son token et le déplacer à la souris, hors de l'icône, avec l'overlay actif. Il a fallu
  `sight.enabled: true` sur le token de test : c'est une donnée du monde, pas un patch de vision.
- Aucune icône n'apparaît sur une autre scène. Après un aller-retour entre scènes, il n'y a qu'un seul conteneur `nsc-overlay`.

**Limites** :
- Contrôles ponctuels sur des marqueurs connus.
- `secretInDocuments: true` est attendu avec l'option 1.

**Décision** : un `PIXI.Container` nommé, ajouté à `canvas.interface` au `canvasReady` et détruit au `canvasTearDown`.
Les icônes sont filtrées par `sceneId` et par audience (MJ : vaisseau ; joueur : projection). Les clics sont arrêtés
sur l'icône (`stopPropagation`), sans patch ni modification de la vision.

## P0-D : niveaux

**Protocole** : `tools/p0/p0d.mjs`. Deux `Level` natifs (Bas 0–10, Haut 10–20), deux régions aux mêmes XY,
chacune restreinte à son niveau.

**Résultats** : changer seulement le `level` du token change la salle, à la fois dans le calcul du module et dans
`token.regions`. Tout est cohérent à l'aller et au retour.

**Limites** : testé côté MJ avec un seul token. La navigation d'un joueur entre niveaux n'est pas couverte.

**Décision** : le multi-ponts est faisable. Le modèle garde un niveau par salle, et l'interface multi-ponts reste
prévue au lot 0.6, comme dans le plan.

## P0-E : cargaison

**Protocole** : `tools/p0/p0e.mjs`. Une fenêtre `CargoWindow` (ApplicationV2 + Handlebars) reçoit des drops simulés
(`DragEvent` + `DataTransfer`) de trois sources : un Item monde, un Item porté par un acteur, et un Item de compendium.

**Résultats** :
- La quantité gérée par le module s'incrémente.
- La source est strictement inchangée (`toObject()` identique avant et après).
- Quand la source est supprimée, l'entrée est conservée et marquée « source supprimée ».
- Le template est servi en HTTP 200.

**Limites** : Nexus seulement (le gate multi-systèmes de la spec reste ouvert). Pas de test des droits de cargaison
d'un joueur ni des drops concurrents.

**Décision** : une référence UUID, la quantité gérée par le module et un instantané nom/image. Pas de transfert natif
en 0.x.

## Changements de manifeste

- `"socket": true` ajouté, car le transport retenu en a besoin.
- `templates/` est servi depuis `public/templates/`.
