# Journal de relecture

Une entrée par round : date, lot, relecteur (Codex `gpt-6.2-sol` medium ou Claude), verdict (`APPROVED` / `REVISE` / `BLOCKED`), findings retenus, décisions.

## 2026-12-03 — 0.0 Squelette

- Pas de relecture croisée (squelette sans logique métier hors `domain/energy.ts`, couvert par tests).

## 2026-12-03 — P0-A décisions

- Mesuré : JournalEntry `default: NONE` et compendium `PLAYER: NONE` lisibles par un joueur (données initiales, `getDocuments`, diffusion `modifyDocument`).
- **Décision HalTorns (« option 1 confirmée », 2026-12-03)** : secrets MJ lisibles en console acceptés, jamais affichés côté joueur ; pas de chiffrement.
- **Transport retenu** : socket module, expéditeur ajouté par le serveur (argument forgé ignoré), réponses ciblées `recipients` ; écriture canonique par `game.users.activeGM`. Boîtes JournalEntry : variante valide (ACL serveur vérifiées) gardée en repli.

## 2026-12-03 — P0 relectures (Claude seul pour la relecture ; implémentation Codex `gpt-6-astra`)

- Round 1 (relecture des sorties WO-P0-BCDE) : `REVISE`.
  - P0-C : gate `noSecret` à relire selon l'option 1.
  - Le drag J1 n'était pas testable, faute de vision sur le token de test.
  - Les icônes étaient dessinées sur toutes les scènes.
  - Corrigé par WO-P0-C2.
- Round 2 (relecture du diff WO-P0-C2, de `presence.ts` et des sorties) : `APPROVED`.
  - Le centre est lu sur la source plutôt que sur PIXI : correction pertinente, couverte par un test.
  - Le filtrage par `sceneId` est minimal.
  - Pas de patch ni de nouvelle dépendance.

## 2026-12-03 — Lot 0.1 (Codex astra pour A et B, Claude pour C : quota Codex épuisé)

- Round 1 (relecture du diff WO-0.1-A, domaine) : `APPROVED`. Les formes de migration sont strictes, la duplication remappe les ids, 100 tests.
- Round 2 (relecture de WO-0.1-B et du code C, puis recette Foundry) : `REVISE`, puis corrigé.
  - Typage des flags (B).
  - Une borne ne pouvait pas être retirée via le socket : `null` est désormais accepté et vaut « pas de borne ».
  - Les icônes `fa-solid fa-…` étaient refusées.
  - Après corrections, la recette est verte : `docs/lot-0.1-results.md`.

## 2026-12-04 — Lot 0.2 Builder (Claude seul : `gpt-6.2-sol` refusé avec le compte ChatGPT, option 3 choisie par HalTorns)

- Round 1 (relecture du diff après la première recette) : `REVISE`.
  - `setMarker` transmettait le champ `kind` de la capture : refusé par `parseCommand`.
  - Le clic sur un token n'atteignait pas la capture d'icône.
  - Une copie collée d'une Region marquée était protégée à tort : seules les Regions référencées le sont désormais.
- Round 2 (relecture du diff final et de la recette complète) : `APPROVED`.
  - Limites acceptées : contrôle de superposition dans le builder seulement ; Regions laissées sur les scènes quand on supprime un vaisseau.
- **Décision (langue)** : le module est en français uniquement (décision HalTorns du 2026-12-03). `en.json` est supprimé et l'entrée `en` du manifeste pointe vers `fr.json`, pour qu'un Foundry en anglais affiche le texte français plutôt que les clés.

## 2026-12-04 — Lot 0.2, rounds Codex (`gpt-6.2-sol` medium, de nouveau disponible)

- Round Codex 1 (relecture de la PR #3) : `REVISE`, 8 findings, tous retenus. Ils sont corrigés par Codex (WO-0.2-C) et le diff a été relu par Claude :
  - l'activation était contrôlée côté client : le contrôle passe dans la file du MJ actif (`CommandService.addValidator`) ;
  - la géométrie était fausse sur des polygones concaves (chevauchement et inclusion) : les arêtes sont maintenant découpées aux intersections ;
  - une coque pouvait couvrir plusieurs niveaux : un seul niveau est imposé ;
  - une seule capture pouvait marquer plusieurs Regions : elle est consommée une seule fois ;
  - retirer le flag d'une Region suffisait à la débloquer : la protection passe par l'UUID ;
  - Échap ne désarmait pas la capture : c'est corrigé ;
  - un marqueur à coordonnées non finies était accepté : il est refusé (`markerInvalid`).
- La recette Foundry a été rejouée : verte, avec 4 nouveaux contrôles (capture unique, suppression sans flag refusée, Échap, copie orpheline).
- Round Codex 2 : `REVISE`, 3 findings.
  - Retenu et corrigé par Claude : la tolérance de colinéarité dépendait de l'échelle. Elle est maintenant une distance en pixels ; test ajouté.
  - **Écartés, limites acceptées** (fenêtres de course de quelques millisecondes ou entre deux MJ simultanés) :
    - réarmer et dessiner une seconde coque avant le retour de `createRegion` ;
    - un autre MJ qui modifie une coque active pendant une activation concurrente (les modifications de Regions ne passent pas par la file des commandes).

## 2026-12-04 — Refonte R1 (Codex `gpt-6.2-sol` medium : domaine, logos, interface et corrections ; Claude : cadrage, relecture, recette)

- Décisions HalTorns (fil du projet) : postes à la place des salles, scène modèle et déploiement (lots R2 et R3).
  Le catalogue est ramené à 16 postes :
  - Réacteur = moteurs ;
  - Communication = capteurs + communications ;
  - Informatique = informatique + piratage ;
  - Système électrique à la place de la batterie de secours.
  Le logo du Lecteur du Voile est refait sans œil (cristal traversé par une onde).
- Round Codex 1 : `REVISE`, 6 findings, tous retenus et corrigés par Codex (WO-R1-C) :
  - saisie perdue au rafraîchissement ;
  - migration v1 qui doit tolérer les champs inconnus ;
  - source d'inventaire disparue non signalée ;
  - entiers non sûrs acceptés ;
  - champs en trop acceptés par les commandes du lot 0.1 ;
  - cache des fiches mal vidé.
- Round 2 (Claude, relecture du diff et recette rejouée) : `APPROVED`. Le rafraîchissement différé est vérifié par lecture
  (l'ordre `change` → `focusout` conserve la saisie suivante).

## Lot S — simplification (4 décembre 2026)

- Round 1 (Claude) : domaine v3 et commandes joueur relus, rien de bloquant.
- Round 2 (Codex) : REVISE, 6 points. Corrigés : ownership réduit à `default` (bloquant), fusion de cargaison seulement si données équivalentes, `itemData` sur dépôt MJ, position du bouton par utilisateur. Acceptés et documentés (Limites connues) : interruption du client MJ entre deux écritures, second MJ sans création/suppression.
- Recette Playwright verte (MJ + Joueur1), 183 tests.

## Lot S — retours HalTorns (4 décembre 2026)

- Code : Claude (reprise du brouillon Codex). Relecture : Codex, REVISE 2 points. Corrigé : volet Cargaison synchronisé sur l’événement `toggle` (ouverture native par Ctrl+F). Accepté : au-delà d’environ 20 unités d’énergie max, les cases deviennent très fines.
- Preuves vertes (183 tests), recette Playwright verte.

## Lot S — format liste et création d’objet (4 décembre 2026)

- Code : Claude. Relecture : Codex, REVISE 4 points, tous traités : image d’un objet créé limitée à un chemin Foundry relatif (pas d’URL externe), seul le corps de la console défile (onglets fixes), bouton « Créer un objet » sorti du contrôle de repli (volet en bouton `aria-expanded`), descriptions affichées en texte simple.
- Preuves vertes (195 tests), recette Playwright verte (création d’objet MJ et Joueur1).
