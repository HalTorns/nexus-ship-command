# Nexus Ship Command — Brief

Référence fonctionnelle : [`NEXUS_SHIP_COMMAND_SPEC.md`](NEXUS_SHIP_COMMAND_SPEC.md) (v1.0, 3 décembre 2026).

## Vision

Surcouche immersive des scènes Foundry V14, inspirée de la vue tactique de FTL : le vaisseau est la base mobile des joueurs. Le module représente ressources, énergie, équipements, équipage, incidents et interactions contextuelles. Il ne simule ni le combat spatial ni ses conséquences : **Foundry gère la scène ; Nexus Ship Command gère le vaisseau ; le MJ gère la fiction.**

## Décisions utilisateur (3 décembre 2026)

| Sujet | Décision |
| --- | --- |
| Dépôt | Repo dédié privé `HalTorns/nexus-ship-command`. |
| Outillage | Celui du système Nexus (Vite 7, TS strict, Vitest 4, fvtt-types 14 beta, ESLint 9, Prettier, link/package) **sans React** : fenêtres natives `ApplicationV2` + `HandlebarsApplicationMixin`, conformément à la spec §4. |
| Systèmes | **Nexus uniquement pour l'instant** : `relationships.systems = [nexus]`. L'adaptation multi-systèmes viendra plus tard. |
| Visuels | Icônes Font Awesome (fournies par Foundry) pour les versions 0.x ; visuels générés (ChatGPT) plus tard. |
| Nexus Mini Games | En cadrage : provider de démonstration seulement (spec §13, lot 0.6). |
| Secrets MJ (P0-A) | **Option 1, confirmée par HalTorns le 2026-12-03** (« option 1 confirmée ») : incidents cachés et fiches ennemies peuvent être lisibles en console par un joueur (aucun stockage natif Foundry n'est privé, mesuré sur 14.371) ; ils restent absents de toute interface joueur, du chat et du canvas. Pas de chiffrement. |
| Transport (P0-A) | Socket du module (`module.nexus-ship-command`, expéditeur attesté par le serveur) ; écriture canonique par le MJ actif (`game.users.activeGM`). |
| Installation | Locale : jonction `<User Data>/Data/modules/nexus-ship-command` → `dist/` (`npm run link`). Pas de manifeste de distribution pour l'instant. |

## Écarts assumés avec la spec

- **§1.1 / §4 « indépendant du système » et « aucun système requis dans relationships »** : remplacé temporairement par la dépendance à Nexus (décision ci-dessus). Le code garde la séparation `cargo/` (interface + adaptateur) pour que l'ouverture multi-systèmes ne soit qu'un ajout d'adaptateur et le retrait de la relation.
- **P0-E Cargaison** : testé avec les Items Nexus seulement (pas de second système pour l'instant).
- **Manifeste** : `esmodules: ["main.js"]` (et non `dist/main.js`) car `dist/` est la racine du paquet installé.

- **§5.1 / §5.3 confidentialité** : la spec exige que projections et transport ne contiennent jamais d'information cachée. Sur Foundry 14.371 tout document monde (et compendium) est transmis aux clients ; l'exigence devient « jamais affichée côté joueur » (option 1). AC14/AC15 se lisent : aucune donnée cachée dans l'interface, le chat, le canvas ni les messages socket adressés aux joueurs.

## Hypothèses

- Foundry installé : V14 build 14.371 ; User Data `C:\Users\Hal\AppData\Local\FoundryVTT`.
- `compatibility.verified` reste absent tant qu'aucun test réel sur 14.371 n'est fait (spec §4).
- Pas de socket déclaré tant que P0-A n'a pas choisi un transport.
- Stockage proposé (JournalEntry privé + projections) à confirmer par P0-A ; repli sûr : écriture MJ seule.
