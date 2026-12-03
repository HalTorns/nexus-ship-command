# Work order WO-P0-BCDE — terminer les prototypes P0 (Codex)

Repo : ce dépôt, branche `claude/p0-prototypes` (ne pas committer, ne pas pousser : Claude s'en charge).
Spec : `docs/NEXUS_SHIP_COMMAND_SPEC.md` §15.1. Ne pas inventer d'API Foundry : vérifier dans
`C:\Users\Hal\AppData\Local\Programs\Foundry Virtual Tabletop\resources\app` (client/, common/) et `node_modules/fvtt-types`.

## Environnement (déjà en place, ne pas recréer)

- Serveur Foundry 14.371 headless déjà lancé sur http://localhost:30001, monde `ship-command-test` chargé
  (système nexus 0.5.0, module `nexus-ship-command` activé via la jonction `Data/modules/nexus-ship-command` → `dist/`).
  NE PAS arrêter/relancer le serveur, NE PAS toucher au monde `le-voile-test`.
- Utilisateurs sans mot de passe : Gamemaster, MJ2 (MJ), Joueur1, Joueur2. Acteurs « Lyra (PJ1) » (J1), « Kess (PJ2) » (J2), « Robot (PNJ) ».
  Scène active « Pont principal » (3000×2000, grille 100) avec régions « Salle des machines » (rect 200,200 600×400, flag room kind energy)
  et « Soute (polygone) », journal « NSC · Sillage » (vaisseau), « NSC · Sillage (équipage) » (projection), boîtes Joueur1/Joueur2.
- Harnais : `tools/p0/fvtt.mjs` (`open()`, `login(browser, user)` → page prête). Scripts existants : `setup-scene.mjs`, `p0a*.mjs`.
  Lancer avec `node tools/p0/<script>.mjs` (Playwright 1.65.2, Chromium déjà installé, chemin dans fvtt.mjs).
- Code prototype : `src/prototypes/` exposé en build dev via `game.modules.get('nexus-ship-command').api.__p0`.
  Après toute modification de `src/` : `npm run build:dev` puis recharger les clients (nouvelle connexion Playwright suffit).
  `npm run build` (prod) retire les prototypes : à ne lancer qu'à la fin pour la preuve, puis relancer `npm run build:dev`.

## Tâches

1. **P0-A (fin)** : `tools/p0/p0a3.mjs` plante (`log` vide côté Gamemaster) — `game.users.activeGM` est probablement MJ2.
   Corriger le script pour lire le journal sur le client qui est `activeGM`, le lancer, consigner le résultat (course AC09,
   doublon, bascule d'autorité à la déconnexion du MJ actif, comportement sans MJ).
2. **P0-B régions & présence** (`tools/p0/p0b.mjs`) : créer via l'API native un rectangle et un polygone (déjà présents, recréables) ;
   vérifier `roomOfToken` (centre du token) vs `token.regions` natif pour : déplacement par update x/y (drag simulé et téléportation),
   token posé sur la bordure, grand token 2×2 à cheval sur deux salles, après rechargement d'un client, et depuis un second client.
   Tester aussi qu'un joueur qui écrit lui-même `_regions` sur son token (update `{_regions: [id]}` hors salle) ne trompe pas `roomOfToken`
   et noter ce que le serveur accepte. Lister les hooks qui se déclenchent (updateToken, createToken, deleteToken, updateRegion…).
3. **P0-C overlay** (`tools/p0/p0c.mjs`) : `src/prototypes/overlay.ts` dessine les icônes dans `canvas.interface`.
   Vérifier : icône visible et cliquable chez J1 (clic sur la position écran calculée via `canvas.stage.worldTransform`),
   icône secrète absente chez J1 (aucun objet PIXI ni donnée), zoom/pan (`canvas.animatePan`) puis re-clic, sélection et drag d'un token
   hors icône non bloqués, changement de scène aller-retour (créer une 2e scène) sans doublon (`canvas.interface.children` filtré sur `nsc-overlay` = 1).
   Corriger overlay.ts si nécessaire (pas de monkey patch, pas de modification de la vision).
4. **P0-D niveaux** (`tools/p0/p0d.mjs`) : sur une scène dédiée, créer deux Levels natifs (Level embedded de Scene, `scene.levels`)
   aux mêmes XY, une région par niveau (champ `levels` de Region), placer un token, changer son `level`, vérifier `roomOfToken`
   et `token.regions`. Si non concluant, le dire franchement (décision repli : 2D seulement en 0.x).
5. **P0-E cargaison** (`tools/p0/p0e.mjs`) : ouvrir `CargoWindow` (src/prototypes/cargo.ts) pour le vaisseau, simuler un drop
   (DragEvent avec DataTransfer `text/plain` = `{"type":"Item","uuid":...}`) d'un Item monde (« Caisse de rations »),
   d'un Item possédé par un Actor (en créer un), et d'un Item de compendium (créer un pack monde Item si besoin).
   Vérifier : quantité module incrémentée au 2e drop, Item source inchangé (quantité système intacte), suppression de la source →
   entrée conservée et marquée « source supprimée ». Vérifier que le template se charge (pas d'erreur 404).
6. **Tests** : toute logique pure ajoutée dans `src/domain/` a ses tests Vitest dans `tests/domain/`.
7. **Rapport brut** : écrire `docs/p0-results.md` : pour chaque tâche, protocole exécuté (script), sortie réelle résumée, limites.

## Critères d'acceptation

- Les scripts `tools/p0/p0a3.mjs`, `p0b.mjs`, `p0c.mjs`, `p0d.mjs`, `p0e.mjs` s'exécutent et impriment un JSON de résultats.
- `docs/p0-results.md` reprend ces résultats sans les embellir (échecs et limites inclus).
- Preuve verte : `npm run typecheck && npm run lint && npm run format:check && npm test && npm run build`, puis `npm run build:dev`.
- Pas de nouvelle dépendance, pas de changement d'architecture hors `src/prototypes/`, `src/domain/`, `tests/`, `tools/p0/`, `public/templates/`, `docs/p0-results.md`.

## Rapport final attendu (court)

Fichiers modifiés, commandes lancées + résultat, écarts au work order, points incertains.
