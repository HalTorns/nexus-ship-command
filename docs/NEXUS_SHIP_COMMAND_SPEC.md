# Nexus Ship Command

> Cahier des charges fonctionnel et technique / document de lancement du développement

- **Version du document :** 1.0 — 3 décembre 2026
- **Plateforme :** Foundry Virtual Tabletop V14 exclusivement
- **Type :** module indépendant (`nexus-ship-command`)
- **Langue initiale :** français ; architecture prête pour l'anglais
- **Statut :** périmètre fonctionnel validé ; architecture technique proposée, à prototyper

## 0. Instructions pour le développeur

Construire un module Foundry V14 installable, indépendant du système de jeu actif. Ce document constitue la référence fonctionnelle du projet. Les décisions validées ne doivent pas être remplacées par une simulation plus complexe. Les choix techniques identifiés comme propositions peuvent évoluer si les tests V14 révèlent une meilleure solution, en documentant les écarts.

Commencer par les prototypes P0 de la section 15, puis réaliser les lots dans l'ordre. Produire un code TypeScript strict, modulaire, testé et documenté, avec manifeste installable, localisation, migrations et documentation MJ/joueurs. Ne pas inventer d'API Foundry : vérifier les signatures de la version V14 réellement installée. Les exemples de types et d'API ci-dessous sont des contrats internes proposés, non du code Foundry prêt à exécuter.

## 1. Vision du produit

Nexus Ship Command est une surcouche immersive des scènes Foundry, inspirée de la vue tactique de FTL: Faster Than Light. Le vaisseau est la base mobile des joueurs ; le MJ peut aussi gérer des vaisseaux alliés, neutres ou ennemis.

Le module représente les ressources, les équipements, l'équipage, les incidents et les interactions contextuelles d'un vaisseau. Il ne simule pas le combat spatial ni ses conséquences. Les actions importantes, les jets de dés et les réparations restent résolus en RP par le MJ et le système de jeu actif.

**Foundry gère la scène ; Nexus Ship Command gère le vaisseau ; le MJ gère la fiction.**

### 1.1 Principes non négociables

- Module compatible avec différents systèmes de jeu, sans dépendance obligatoire à Nexus Core ou à Nexus Mini Games.
- Vue 2D du dessus directement sur une scène Foundry existante, et non dans une battlemap propriétaire.
- Déplacements natifs par glisser-déposer, sans coût temporel ou tour supplémentaire ajouté par le module.
- Murs, portes, fenêtres, éclairage, vision, fog of war, combats d'abordage et tokens restent natifs.
- Les compartiments donnent accès aux équipements ; ils ne modifient pas les attributs ou les jets Nexus.
- Gestion essentiellement manuelle ; seules les interactions d'interface, les permissions, la présence et la découverte d'incidents sont automatisées. Certaines consommations explicites peuvent être confirmées par un utilisateur autorisé.
- Aucun effet mécanique automatique d'un manque d'énergie ou d'un résultat de mini-jeu.
- Pas de plafond d'occupation d'une salle imposé par le module.
- Un vaisseau peut être représenté sur plusieurs scènes, mais une seule représentation peut être active à la fois.

### 1.2 Hors périmètre

Moteur de combat spatial, ciblage automatisé, propagation des incendies, simulation de pression/oxygène/température, IA de l'équipage, pathfinding, modification du moteur de vision, éditeur de murs et portes, système de progression ou d'amélioration des vaisseaux, calcul de trajectoires interstellaires, mini-jeux intégrés, historique métier des modifications.

Le MJ peut modifier un vaisseau ou en dupliquer un pour représenter une amélioration. Aucun arbre technologique n'est nécessaire.

## 2. Acteurs et parcours utilisateur

| Rôle | Capacités |
|---|---|
| MJ | Créer, dupliquer, configurer, placer, activer les vaisseaux ; gérer ressources, équipages, équipements, incidents et révélations. |
| Joueur membre d'équipage | Consulter la fiche et le moniteur autorisés ; interagir avec les équipements accessibles depuis ses tokens autorisés. |
| PNJ / robot / drone | Actor et token Foundry ordinaires. Affectés à l'équipage par le MJ ; activation des effets passifs des PNJ manuelle. |
| Intrus / ennemi | Token Foundry ordinaire ; ne peut pas utiliser les équipements du vaisseau sans être autorisé comme membre d'équipage. |
| Observateur extérieur | Accès uniquement aux informations explicitement révélées par le MJ. |

Un même utilisateur peut contrôler plusieurs Actors et un Actor peut être assigné à plusieurs vaisseaux. L'autorisation d'un équipement est toujours évaluée pour un token précis sur la représentation active du vaisseau concerné.

## 3. Architecture fonctionnelle

| Composant | Responsabilité |
|---|---|
| Ship Manager | Catalogue, création, duplication, suppression et configuration des vaisseaux. |
| Ship Builder | Placement rectangulaire, dessin des compartiments, positionnement des icônes et liens équipements. |
| Ship Control | Fiche du vaisseau, ressources, énergie, équipements, cargaison ; commandes MJ. |
| Crew Monitor | Liste permanente de l'équipage et des affectations déduites des tokens. |
| Ship Terminals | Interactions contextuelles et interfaces des postes. |
| Ship Incidents | Création, visibilité, découverte et suppression des marqueurs d'incident. |
| Integration API | Contrats d'intégration facultatifs, notamment pour Nexus Mini Games. |

```mermaid
flowchart TD
  GM[Ship Manager / MJ] --> Repo[Ship Repository]
  Repo --> Ship[État persistant du vaisseau]
  Builder[Ship Builder] --> Regions[Régions natives Foundry]
  Regions --> Presence[Service de présence]
  Tokens[Tokens / niveaux Foundry] --> Presence
  Ship --> Access[Permissions et projections]
  Presence --> Access
  Access --> UI[Ship Control / Crew Monitor / Terminaux]
  UI --> Commands[Commandes validées]
  Commands --> Repo
  UI -. API facultative .-> Games[Nexus Mini Games]
```

Les données du vaisseau sont indépendantes de la scène. Les régions et les tokens sont les sources de vérité spatiales ; ne pas persister une seconde carte de leurs coordonnées ni une liste d'affectations manuelle concurrente.

## 4. Stack et organisation technique (proposition)

- TypeScript strict, modules ES, Vite ou esbuild pour produire des fichiers JS/CSS autonomes.
- `ApplicationV2` et `HandlebarsApplicationMixin` pour les fenêtres ; styles CSS isolés sous un namespace module.
- APIs publiques Foundry V14, régions natives, hooks de documents et de cycle de vie du canvas.
- Surcouche graphique légère sur le canvas, sans remplacer le moteur de rendu, les contrôles de déplacement ni les couches de vision. Éviter les monkey patches globaux.
- Vitest pour la logique pure ; scénarios manuels multiclients dans une vraie instance Foundry V14, puis automatisation d'intégration lorsque possible.
- Pas de dépendance à React, Next.js, serveur externe ou bibliothèque de sockets imposée. L'usage de React reste possible si justifié par un besoin réel, pas une exigence.
- Localisation via `game.i18n`, fichiers `fr.json` et `en.json`. Identifiants techniques stables en anglais.

```text
nexus-ship-command/
  module.json
  package.json
  tsconfig.json
  vite.config.ts
  src/
    main.ts
    domain/           # types, invariants, règles pures
    repository/       # stockage, projections, migrations
    services/         # présence, permissions, commandes, énergie, incidents
    foundry/          # adaptateurs documents, régions, canvas, hooks
    cargo/            # interface et adaptateurs d'inventaire
    applications/     # Manager, Builder, Control, Monitor, terminaux
    integrations/     # API publique et provider mini-jeux
    styles/
  templates/
  lang/
  assets/icons/
  tests/
  docs/
  dist/
```

Exemple de manifeste minimal, à compléter avec les URLs réelles de distribution et les versions testées :

```json
{
  "id": "nexus-ship-command",
  "title": "Nexus Ship Command",
  "description": "Gestion immersive des vaisseaux et équipages sur les scènes Foundry.",
  "version": "0.1.0",
  "compatibility": { "minimum": "14", "maximum": "14" },
  "esmodules": ["dist/main.js"],
  "styles": ["dist/main.css"],
  "languages": [
    { "lang": "fr", "name": "Français", "path": "lang/fr.json" },
    { "lang": "en", "name": "English", "path": "lang/en.json" }
  ]
}
```

Ne renseigner `verified` qu'après un test sur un build V14 réel. Aucun système requis dans `relationships`. Ajouter une configuration de sockets ou dépendance facultative uniquement si le transport choisi en a besoin.

## 5. Persistance et sécurité des données

### 5.1 Choix de stockage recommandé (à valider en P0)

Employer un `JournalEntry` privé par vaisseau, avec données structurées dans les flags `nexus-ship-command` et une fiche module dédiée. Ne pas imposer un Actor de type `ship` : Foundry permet aux modules d'ajouter des sous-types, mais les systèmes actifs ne sont pas tenus de les prendre en charge. La documentation officielle recommande la prudence pour les sous-types Actor/Item inter-systèmes [R3].

Le document canonique ne doit être lisible et modifiable que par le MJ (ou les rôles MJ autorisés). Les joueurs reçoivent des projections minimales par audience, par exemple des documents JournalEntry distincts avec permissions de lecture Foundry. Les projections ne contiennent jamais les informations encore cachées. Ne pas stocker les incidents secrets dans des flags d'une scène accessible aux joueurs, ni publier l'intégralité des données du vaisseau dans un réglage monde ou un message socket filtré uniquement par l'interface.

Le stockage peut changer après prototype ; conserver un contrat `ShipRepository` indépendant du support concret. Ne pas exposer les flags privés dans l'API publique destinée aux joueurs.

### 5.2 Autorité des écritures

- Un MJ actif constitue l'autorité logique des écritures canoniques ; avec plusieurs MJ, élire un seul écrivain et prévoir le changement d'autorité.
- Le joueur transmet une intention minimale (action, identifiant du vaisseau/équipement/token, quantité, révision, identifiant de requête). Le MJ autoritaire recharge l'état et vérifie l'identité, les permissions, la présence et les invariants avant d'écrire.
- Ne pas considérer un `userId` fourni par un client ni une bibliothèque socket comme une preuve d'identité. Le transport doit établir l'identité de manière fiable ou s'appuyer sur des documents de requête dont les ACL natives sont vérifiées. Prototype obligatoire. Un exemple à évaluer : boîte de requêtes par utilisateur, accessible en écriture uniquement à cet utilisateur et au MJ, sans donnée secrète ; tester notamment l'impossibilité de changer les ACL et d'écrire dans la boîte d'autrui.
- Si aucun transport satisfaisant n'est disponible, utiliser une validation manuelle par le MJ depuis son interface et désactiver les écritures distantes non sûres ; ne pas simuler une garantie de sécurité.
- Sérialiser les mutations par vaisseau, contrôler `revision`, dédupliquer `requestId`, refuser les opérations périmées, retourner un motif lisible et rafraîchir l'interface. Pas d'historique métier ; un cache technique borné de déduplication est acceptable.
- Sans MJ autoritaire disponible, lecture des dernières projections autorisées ; mutations joueurs suspendues, avec indication explicite.

### 5.3 Visibilité et audiences

Séparer les audiences MJ, équipage, et tiers individuellement autorisés. Les tiers n'obtiennent que les champs révélés (par exemple coque d'un ennemi) ; jamais la fiche entière par défaut. Les données envoyées pour les icônes et le moniteur doivent respecter cette même règle. La révocation retire l'accès futur ; elle ne peut pas effacer ce qu'un joueur a déjà vu.

## 6. Modèle de données (contrats TypeScript proposés)

Les identifiants internes sont stables et uniques ; les références Foundry utilisent des UUID lorsque possible. Les nombres doivent être finis ; la validation métier ne repose pas sur le DOM.

```ts
type ID = string;
type UUID = string;
type EquipmentStatus = 'functional' | 'damaged' | 'offline';
type CrewKind = 'player' | 'npc';

interface Ship {
  id: ID;
  schemaVersion: number;
  revision: number;
  name: string;
  img?: string;
  factionLabel?: string;
  resources: Resource[];
  energy: { capacity: number };
  crew: CrewMember[];
  equipment: Equipment[];
  roomDefinitions: RoomDefinition[];
  cargo: CargoLine[];
  representations: Representation[];
  activeRepresentationId: ID | null;
  incidents: Incident[];
  disclosures: Disclosure[];
}
interface Resource {
  id: ID;
  name: string;
  icon: string;
  value: number;
  min?: number;
  max?: number;
  unit?: string;
  precision: number;
  showInSummary: boolean;
}
interface CrewMember {
  id: ID;
  actorUuid: UUID;
  kind: CrewKind;
  label?: string;
  // Facultatif : distinguer des PNJ issus du même Actor non lié.
  tokenUuid?: UUID;
}
interface Equipment {
  id: ID;
  name: string;
  typeId: ID;
  icon: string;
  status: EquipmentStatus;
  maxEnergy: number;
  allocatedEnergy: number;
  canManageEnergy: boolean;
  actions: TerminalAction[];
  passive?: { label: string; enabled: boolean };
}
interface TerminalAction {
  id: ID;
  label: string;
  kind: 'information' | 'request' | 'consume' | 'external';
  resourceCost?: { resourceId: ID; amount: number };
  externalActionId?: string;
  description?: string;
}
interface RoomDefinition {
  id: ID;
  name: string;
  typeId: ID;
  icon: string;
  equipmentIds: ID[];
}
interface Representation {
  id: ID;
  sceneUuid: UUID;
  // Un rectangle par pont si plusieurs niveaux natifs existent.
  footprints: { regionUuid: UUID; levelId?: ID }[];
  roomPlacements: RoomPlacement[];
}
interface RoomPlacement {
  roomId: ID;
  regionUuid: UUID;
  levelId?: ID;
  markers: { equipmentId: ID; x: number; y: number }[];
}
interface CargoLine {
  id: ID;
  itemUuid?: UUID;
  nameSnapshot: string;
  imgSnapshot?: string;
  quantity: number;
  adapterData?: Record<string, unknown>;
}
interface Incident {
  id: ID;
  roomId: ID;
  typeId: ID;
  icon: string;
  visibility: 'hidden' | 'crew';
}
interface Disclosure {
  id: ID;
  userIds: ID[];
  fields: string[];
}
```

Les `RoomDefinition` représentent des salles logiques communes aux représentations. Leurs géométries, niveaux et icônes placées sont locaux à chaque représentation. Un incident appartient à une salle logique et survit donc à un changement de scène ; il n'est affiché que là où cette salle est représentée. Les données de types de salles, d'équipements et d'incidents sont configurables dans un catalogue monde, avec nom/icône/propriétés ; aucune logique métier ne doit dépendre d'un libellé traduit.

### 6.1 Invariants

- `activeRepresentationId` est nul ou référence une représentation existante ; au plus une active.
- Toute salle placée référence une salle logique existante et une région de la bonne scène et du bon niveau ; un équipement est associé à une seule salle logique dans le MVP (les doubles exemplaires ont des IDs distincts).
- Toute icône interactive référence un équipement de sa salle ; toute référence supprimée est diagnostiquée.
- `capacity`, `maxEnergy`, `allocatedEnergy` sont des entiers >= 0 ; allocation individuelle <= maximum ; somme des allocations <= capacité.
- Les ressources respectent les bornes configurées et leur précision. Les températures négatives sont possibles. Pas de pourcentage ou maximum imposé aux ressources génériques.
- Les quantités de cargaison sont des entiers >= 0 dans le MVP ; pas d'objets négatifs.
- `schemaVersion` pilote les migrations ; `revision` évolue à chaque mutation canonique.

## 7. Ship Manager et Ship Builder

### 7.1 Création et configuration

Le MJ ouvre Ship Manager depuis un bouton Foundry. Liste/recherche des vaisseaux, création, édition, duplication, suppression avec confirmation. Un vaisseau peut exister sans scène ni image propre. Les vaisseaux ne sont pas limités à celui des PJ.

La duplication crée une nouvelle identité et remappe les références internes. Par défaut (proposition), elle copie les ressources, la configuration et les équipements, mais pas les affectations spatiales ni les incidents actifs ; choix explicites pour l'équipage et la cargaison. La suppression ne supprime jamais les Actors, les Items sources, les scènes, murs ou tokens d'origine.

### 7.2 Placement sur la scène

1. Le MJ prépare le plan 2D avec les fonctions Foundry classiques.
2. Il sélectionne un vaisseau dans Ship Builder et dessine un rectangle libre sur la scène, sans contrainte de grille imposée par le module.
3. Le rectangle est matérialisé par une Region native identifiée par un flag non sensible.
4. Il crée les salles par clics successifs, point par point, puis ferme le polygone. Minimum trois sommets distincts, surface non nulle, pas d'auto-intersection. Annulation possible avant sauvegarde.
5. Il associe une salle logique, ses équipements et les positions des icônes interactives.
6. Il valide puis active la représentation. Les limites des salles disparaissent en mode jeu normal ; seuls les marqueurs autorisés restent.

Édition : déplacer les sommets, renommer, modifier l'association des équipements, repositionner les icônes, supprimer une salle ou représentation avec confirmation. Utiliser autant que possible l'éditeur de Regions natif, complété par un panneau d'association ; ne pas reconstruire son moteur géométrique.

**Règles proposées :** les salles restent dans leur rectangle et ne se chevauchent pas avec d'autres salles sur le même pont ; rejeter les superpositions de vaisseaux actifs sur le même niveau. Les zones de circulation non attribuées sont permises. Des marqueurs sont placés à l'intérieur de leur salle. Contrôler aussi les modifications effectuées via l'éditeur natif.

### 7.3 Représentations multiples et ponts

Un vaisseau peut être lié à plusieurs scènes. Le MJ sélectionne explicitement la représentation active ; le changement est atomique et ne déplace aucun token. L'ancienne représentation ne déclenche plus de présence, découverte ou interaction ; elle peut afficher une fiche en lecture seule aux utilisateurs autorisés, avec badge inactif.

La représentation active du module est distincte de la scène active globale ou de la scène consultée par un utilisateur dans Foundry. Ne pas activer automatiquement un vaisseau au simple changement de vue.

Prévoir les IDs de niveaux dès le modèle initial. MVP : un plan 2D par représentation. Après prototype, prendre en charge plusieurs ponts **dans la même scène** via les Levels natifs V14 : un rectangle par pont, géométrie filtrée par niveau/élévation, transition native. Aucun moteur d'étages maison. Les salles de deux ponts peuvent avoir les mêmes coordonnées XY sans être confondues. Si la compatibilité n'est pas validée, conserver le mode 2D et des représentations alternatives sur plusieurs scènes (une active à la fois).

## 8. Équipage, présence et permissions

### 8.1 Équipage

Le MJ ajoute des Actors Foundry existants (PJ, PNJ, robots, drones). Aucun modèle de personnage spécifique. Une relation d'alliance ou disposition de token n'accorde pas automatiquement l'accès : elle peut aider au filtrage/suggestion dans l'éditeur, mais l'assignation explicite par le MJ est la source de vérité. Cela respecte la dernière précision de cadrage.

### 8.2 Détection spatiale

Utiliser `RegionDocument` et `TokenDocument` (appartenance aux régions, géométrie et événements) [R4–R6]. Prototype : choisir la sémantique du point de présence, recommandation centre du token et niveau compatible, pour éviter qu'un grand token à cheval sur deux salles active plusieurs postes. Si l'API native de membership utilise une autre convention, encapsuler cette différence dans l'adaptateur de présence et tester les frontières.

Recalculer lors du déplacement, création, suppression, téléportation, changement de niveau, changement d'équipage, modification/suppression de région, changement de représentation active et chargement de scène. Reconstituer depuis les documents persistants ; ne pas dépendre exclusivement d'un événement canvas local. Un token dans un couloir non zoné reste à bord, mais n'occupe aucun poste. Les tokens de l'ancienne représentation sont ignorés.

Les PJ activent automatiquement l'indication de présence et les actions contextuelles. Pour les PNJ, le MJ active manuellement les éventuels effets passifs ; leur présence seule ne déclenche pas ces effets. Les effets passifs sont descriptifs ou explicitement intégrés ; ne pas créer d'ActiveEffect de système, ni modifier la vision, ni ajouter des bonus de jets. La découverte d'incident est une règle distincte (section 12).

### 8.3 Autorisation d'un terminal

```ts
// Pseudo-code métier : le MJ autoritaire vérifie les faits réels.
canUse = userControlsToken
  && tokenBelongsToAssignedCrew
  && tokenIsOnActiveRepresentation
  && tokenIsInsideEquipmentRoomOnCorrectLevel
  && equipment.status !== 'offline';
```

- Le contrôle du token repose sur les permissions natives ; ne pas se fier seulement au token sélectionné dans le navigateur. Un joueur avec plusieurs tokens choisit explicitement celui utilisé si nécessaire.
- Fonctionnel : interaction normale. Endommagé : interaction possible avec avertissement. Hors service : icône rouge, interaction bloquée.
- L'énergie à zéro ne bloque pas automatiquement les interactions. Aucun test Nexus ajouté.
- Les joueurs peuvent tous utiliser les systèmes s'ils satisfont ces conditions ; aucune restriction d'archétype/spécialisation.
- Le MJ dispose d'outils d'administration directs, mais ne peut pas contourner les conditions pour lancer un mini-jeu comme action de personnage. Il peut agir pour un token d'équipage autorisé qu'il contrôle.
- Revalider à l'ouverture et à la mutation ; une fenêtre de contrôle ordinaire devient en lecture seule si le token sort, change de pont ou perd ses droits. Exception : un mini-jeu déjà lancé peut être terminé (section 13).

## 9. Interfaces utilisateur

### 9.1 Direction artistique

Inspiration FTL : schématique, sobre, technique, lisible, légèrement rétrofuturiste. Fond sombre ardoise, accents cyan/teal, ambre pour les avertissements, rouge pour le hors service. Pas de surcharge holographique ni de style magique. Les icônes doivent avoir un libellé accessible ; ne pas communiquer les états uniquement par la couleur. Styles isolés pour ne pas modifier la charte du système actif.

### 9.2 Mode jeu sur le canvas

Les salles sont invisibles en mode jeu ; les icônes des systèmes apparaissent aux positions définies. Interaction par clic, avec indication de disponibilité/refus et infobulle. Ne pas afficher d'icône secrète ou de surcouche révélant une salle non autorisée ; respecter autant que possible les contraintes natives de visibilité. Tester ce point sans toucher au fog of war. Les icônes ne bloquent pas la sélection ou le déplacement des tokens hors de leur cible de clic ; les contrôles natifs restent disponibles.

```text
+----------------- SCÈNE FOUNDRY ------------------------+
|  [Réacteur]       [Surveillance]     [Pilotage]        |
|     ⚡   PNJ            ◉ PJ           ◉  PJ           |
|  [Moteurs]        [Soute]            [Armement]        |
|     ⚙  !                ▣                 ◎           |
|                                        +-------------+|
|  Plan, murs et tokens natifs           | ÉQUIPAGE    ||
|                                        | Vega Réact. ||
|  [Ouvrir la fiche du vaisseau]         | Nova Sécu.  ||
|                                        +-------------+|
+--------------------------------------------------------+
```

### 9.3 Fiche Ship Control

Accessible depuis un bouton permanent dans l'interface Foundry et une icône sur le plan. Si plusieurs vaisseaux sont disponibles, proposer un sélecteur filtré par permissions. Fenêtre à la demande ; pas de HUD permanent de ressources. Onglets : aperçu (nom, image, ressources), énergie, équipements, équipage, cargaison, incidents. Les joueurs consultent les données autorisées ; le MJ édite les données. Les mutations joueurs passent par les terminaux autorisés ou actions explicitement permises, pas par l'édition libre de la fiche.

### 9.4 Crew Monitor

Liste permanente pour l'équipage : portrait, nom, salle, pont, systèmes occupés, ou « hors du vaisseau / non placé ». Panneau compact, repliable et indépendant de la sélection du token. Afficher plusieurs membres dans une même salle. Ne pas afficher les positions d'intrus ou les informations cachées du vaisseau ennemi. Le moniteur ne révèle pas de tokens dans la scène et ne modifie pas la vision native.

## 10. Ressources et énergie

### 10.1 Ressources personnalisables

Le MJ peut créer, renommer, ordonner, modifier et supprimer des ressources librement. Valeur, unité, icône, précision et bornes optionnelles. Modèles suggérés au moment de la création : intégrité de coque, carburant, oxygène, munitions, température, boucliers. Aucun n'est obligatoire ; l'énergie possède un modèle spécialisé séparé (une seule source de vérité, pas de ressource générique dupliquée).

Exemples : coque 78/100 %, carburant 64/100 unités, oxygène 94 %, munitions 24, température 21 °C. Toutes les valeurs sont narratives et manuelles par défaut. Pas de décrément automatique lors d'un déplacement, d'un tir RP ou d'un changement d'oxygène.

Une action `consume` explicite affiche la quantité et demande confirmation. Revalider les permissions, la quantité disponible, la révision ; déduire une seule fois après acceptation. Le MJ peut ajuster manuellement toute ressource. Aucune consommation liée au résultat d'un mini-jeu.

### 10.2 Allocation énergétique inspirée de FTL

Capacité entière configurable du réacteur et maximum entier par équipement. Contrôles +/- par équipement, barres unitaires, compteur total alloué/disponible. La redistribution est accessible depuis les équipements configurés `canManageEnergy`, potentiellement dans plusieurs salles, et depuis l'administration MJ.

```text
RÉACTEUR           10 / 14 ALLOUÉS   4 LIBRES
Moteurs       [-]  ■ ■ □ □  [+]  2/4
Boucliers     [-]  ■ ■ ■ □  [+]  3/4
Armement      [-]  ■ ■ □ □  [+]  2/4
Oxygène       [-]  ■ □      [+]  1/2
Capteurs      [-]  ■ □      [+]  1/2
Surveillance  [-]  ■ □      [+]  1/2
Lecteur Voile [-]  □ □ □ □ □[+]  0/5
```

Le moteur empêche les allocations négatives ou supérieures à la capacité. Réduire la capacité sous le total alloué est refusé avec demande de redistribution explicite (pas de coupure arbitraire automatique). Même règle lors de la réduction du maximum d'un équipement. Un équipement hors service peut conserver son allocation, sans effet automatique ; le MJ ou un poste autorisé la réattribue. Une absence d'énergie, une panne ou un manque d'oxygène ne produit aucun effet de jeu automatique.

## 11. Équipements et cargaison

### 11.1 Catalogue initial

| Type | Interface ou action RP envisagée |
|---|---|
| Pilotage | Terminal de navigation et état du poste. |
| Moteurs | Diagnostic et état technique. |
| Réacteur | Allocation énergétique si autorisée. |
| Boucliers | Consultation et contrôle narratif des protections. |
| Armement | Consultation des armes et munitions ; ciblage RP. |
| Capteurs | Informations révélées par le MJ. |
| Oxygène | Consultation des ressources atmosphériques. |
| Infirmerie | Terminal médical narratif, sans soins automatisés. |
| Informatique | Terminal et point d'intégration mini-jeux. |
| Communications | Informations et transmissions RP. |
| Soute / stockage | Accès à la cargaison. |
| Support de vie | Température et conditions de vie. |
| Surveillance / caméras | Terminal RP ; visibilité gérée manuellement par le MJ. |
| Lecteur du Voile | Terminal lié au voyage à travers le Voile, sans moteur de voyage. |

Ce catalogue constitue des modèles configurables, pas quatorze simulations spécifiques. Le MVP offre des interfaces génériques (texte, état, ressources, énergie, demande, consommation, action externe). Plusieurs équipements identiques peuvent coexister, chacun avec son propre identifiant, état, allocation et actions. Chaque salle peut contenir plusieurs systèmes. Le MJ peut créer ses propres types de salles et équipements.

### 11.2 Surveillance et brouillard de guerre (décision)

Ne pas développer de reveal automatique ni de sources de vision artificielles. Foundry V14 gère nativement l'exploration partagée, mais exploration et visibilité courante ne sont pas équivalentes. Le MJ choisit la configuration de vision/fog de la scène et gère les révélations ou leur retrait avec ses outils natifs ou un module externe. La présence dans la salle des caméras peut afficher « surveillance occupée » ; elle ne modifie aucun paramètre de vision. La sortie ne masque donc rien automatiquement. Lorsque le MJ accorde une information de surveillance au groupe, elle est destinée à l'ensemble de l'équipage.

### 11.3 Cargaison

Exigence : inventaire basé sur des Items Foundry avec quantités. Difficulté : les champs de quantité et les types d'Items varient selon le système actif.

Proposition : accepter le drag-and-drop d'un Item natif (monde, compendium ou Actor lorsque accessible), résoudre son UUID et conserver une entrée de cargaison avec quantité gérée par le module, référence et nom/image de secours. L'ajout n'enlève ni ne modifie l'Item d'origine. Si la référence disparaît, signaler « source indisponible » et conserver la ligne. Le MJ peut remplacer la source. Une entrée de cargaison n'est pas présentée comme un Item natif autonome si ce n'est qu'une référence.

Pour un véritable stockage d'Items possédés ou un transfert vers l'inventaire d'un personnage, prévoir `CargoAdapter` par système (lecture/création/quantité/transfert), avec contrôle des droits et opérations confirmées. Ne pas supposer `system.quantity`. Le prototype doit valider la solution de stockage d'Items natifs dans au moins deux systèmes ; le mode générique de références + quantités reste utilisable sans adaptateur. Aucun transfert automatique ou poids/capacité maximale imposé dans le MVP. Cette distinction est une limite technique explicite, à confirmer avant d'étendre l'inventaire.

## 12. Incidents et informations du MJ

Le MJ sélectionne une salle et ajoute une ou plusieurs icônes d'incident. Catalogue personnalisable, avec modèles : incendie, brèche de coque, dépressurisation, panne électrique, équipement détruit, abordage/intrusion, piratage, blessure. Pas de description ni de gravité obligatoire, pas de simulation.

- Visible : l'icône est immédiatement disponible à tous les membres autorisés de l'équipage (en respectant les règles de rendu du canvas).
- Caché : le marqueur et ses données ne sont transmis à aucun joueur avant découverte.
- Découverte : l'entrée d'un membre d'équipage dans la salle de la représentation active fait passer l'incident à `crew`. Si le MJ crée un incident caché dans une salle déjà occupée, proposition : révélation dès la prochaine évaluation autoritaire de présence. Cela évite d'imposer une sortie/rentrée artificielle.
- Les PNJ d'équipage peuvent découvrir des incidents ; leur activation manuelle des effets passifs est une règle distincte. Un intrus n'entraîne pas de révélation à l'équipage.
- Une fois découvert, l'incident reste connu de tout l'équipage jusqu'à suppression ou masquage explicite du MJ. Le MJ peut toujours le révéler directement.
- Marqueurs : position par défaut au centre visuel de la salle (point intérieur valide pour un polygone concave), empilement lisible si plusieurs incidents. Pas de marqueur dans une scène inactive pour déclencher une découverte.
- Les incidents ne modifient pas l'état des équipements ni les ressources ; le MJ le fait séparément.

Pas de tableau de bord global de tous les incidents ; gestion depuis la fiche de chaque vaisseau. Pas de journal métier persistant. Les incidents ennemis et autres informations sensibles ne sont visibles aux tiers que par révélation explicite.

## 13. Intégration externe : Nexus Mini Games

Les mini-jeux appartiennent à un module séparé, facultatif et utilisable ailleurs dans le monde. Nexus Ship Command ne fournit ni puzzles, ni timers, ni moteur de synchronisation de jeu. Il fournit un contexte et une autorisation de lancement.

### 13.1 Flux

1. Un joueur autorisé clique sur une action externe d'un équipement.
2. Ship Command vérifie les droits et la présence au moment du lancement ; le MJ choisit la difficulté avant démarrage.
3. Le provider externe lance le mini-jeu et retourne un identifiant de session. Si le module externe n'est pas installé, l'interface affiche « mini-jeu indisponible » ; le RP reste possible.
4. Le joueur peut terminer une session déjà autorisée s'il quitte la salle. Cette exception ne permet pas de lancer une autre session ni de modifier les ressources à distance.
5. Le provider gère le temps, la progression, les spectateurs et la restitution du résultat. Le MJ doit pouvoir suivre la progression lorsque le provider le permet ; visibilité de la partie pour tous souhaitée mais reportée à ce module externe.
6. Le résultat est transmis au MJ, sans effet automatique sur ressources, équipements, attributs ou incidents. Le MJ décide des conséquences en RP.

### 13.2 API publique proposée (v1)

Exposer après `ready` une API documentée via `game.modules.get('nexus-ship-command').api`. Ne pas exposer le repository privé ou de méthode contournant les permissions.

```ts
interface ShipCommandAPI {
  readonly apiVersion: 1;
  getShipView(shipId: ID): Promise<ShipView | null>;
  getAvailableActions(tokenUuid: UUID): Promise<ActionView[]>;
  requestAction(input: ActionRequest): Promise<ActionResult>;
  registerExternalProvider(provider: ExternalProvider): () => void;
}
interface ActionRequest {
  requestId: ID;
  shipId: ID;
  equipmentId: ID;
  actionId: ID;
  tokenUuid: UUID;
  expectedRevision: number;
}
interface ExternalContext {
  sessionId: ID;
  shipId: ID;
  roomId: ID;
  equipmentId: ID;
  tokenUuid: UUID;
  externalActionId: string;
}
interface ExternalProvider {
  id: string;
  apiVersion: 1;
  launch(context: ExternalContext): Promise<{ sessionId: ID }>;
}
```

`ShipView`, `ActionView` et `ActionResult` sont des DTO filtrés à définir ; `ActionResult` renvoie un succès ou un code de refus explicite. Le provider reçoit uniquement les données nécessaires, jamais le contenu caché du vaisseau. Les fonctions publiques ne constituent pas une frontière de confiance : toutes les mutations restent soumises à l'autorité MJ. Prévoir des événements informatifs et namespacés (changement de vaisseau, de présence, d'incident visible), avec désabonnement ; aucun hook global contenant des données secrètes. La coordination des résultats, des spectateurs et des chronomètres est du ressort du provider.

## 14. Cycle de vie, robustesse et performances

- `init` : réglages, localisation, schémas/manifestes nécessaires ; `ready` : chargement, migrations par MJ, publication de l'API ; `canvasReady` : création des marqueurs et du moniteur pour la scène consultée. Nettoyer marqueurs, listeners et abonnements lors du teardown/changement de scène. Vérifier les noms et signatures exacts des hooks V14 dans la documentation.
- Observer les opérations de documents Token, Region, Scene, niveau, Actor, Item et les changements de permissions pertinents. Invalider les caches ciblés, recalculer la présence à partir des documents, synchroniser les vues.
- Ne pas balayer tous les tokens de toutes les scènes à chaque frame ; indexer les régions par scène/niveau et recalculer les tokens concernés. Regrouper les événements rapprochés sans perdre l'état final. Ne pas modifier le rendu de vision.
- Gérer UUID manquants, suppression d'un Actor/Item/Region/Scene, désactivation du module, perte du MJ actif, rechargement, concurrence entre utilisateurs. Afficher un diagnostic au MJ plutôt que supprimer silencieusement les données.
- Migrations versionnées, idempotentes, validées, sauvegarde préalable recommandée. Échec de migration : lecture seule et diagnostic. La désactivation du module laisse les scènes jouables nativement ; aucune destruction automatique des données.
- Permissions : ne pas se fier à la couleur ou l'état d'un bouton, au client, à la disposition du token ou à la visibilité du canvas comme autorisation métier. Échapper les noms/notes configurables ; interdire JavaScript arbitraire dans les actions du MVP.

## 15. Plan de développement et prototypes obligatoires

| Lot | Livrable |
|---|---|
| P0 | Prototypes V14 : stockage/ACL et transport, régions & membership, overlay, niveaux, Items inter-systèmes. |
| 0.1 Foundation | Manifeste, repository, modèles, migrations, Manager, ressources personnalisables. |
| 0.2 Builder | Placement rectangle, polygones, associations, représentations actives, contrôle des géométries. |
| 0.3 Crew & Terminals | Affectations, moniteur, marqueurs, permissions, terminaux génériques. |
| 0.4 Engineering | Allocation énergétique, états des équipements, consommations confirmées, cargaison générique. |
| 0.5 Incidents | Icônes, découverte, projections équipage et révélations MJ. |
| 0.6 Integration | API v1, provider de démonstration sans mini-jeu réel, validation multi-ponts si prototype réussi. |
| 1.0 Release | Tests V14 multiclients et multi-systèmes, documentation, package zip et manifeste de distribution. |

### 15.1 Tests de faisabilité P0 (gates)

- **P0-A Stockage / autorité :** créer un vaisseau privé et une projection ; vérifier avec deux joueurs via les documents clients que l'état caché n'est pas reçu ; tenter une mutation non autorisée, vérifier les ACL et le transport. Sans preuve suffisante, conserver écriture MJ uniquement.
- **P0-B Régions :** créer un rectangle et un polygone via API native ; déplacer un token (drag-and-drop, téléportation, bordure, grand token), vérifier le niveau et la présence après rechargement et depuis une autre vue.
- **P0-C Canvas :** ajouter une icône cliquable, zoom/pan, sélection de token, masquer une icône non autorisée sans fuite de position, teardown propre. Ne pas patcher la vision pour y parvenir.
- **P0-D Étages :** deux niveaux natifs avec mêmes XY, changement de niveau et présence correcte ; si non validé, mode 2D seulement dans la première version.
- **P0-E Cargaison :** drag-and-drop et UUID d'Items provenant de deux systèmes (par exemple D&D5e et un autre système disponible sur V14) ; vérifier les données indépendantes de quantité et les possibilités de stockage/transfert natif. Aucun système ne devient une dépendance obligatoire.

Documenter build Foundry, versions des systèmes, résultat, limites et décision technique pour chaque prototype. Les prototypes ne sont pas considérés comme réalisés par ce cahier des charges.

## 16. Critères d'acceptation (recette)

| ID | Scénario | Résultat attendu |
|---|---|---|
| AC01 | Créer deux vaisseaux dans un monde | Données indépendantes et persistantes après redémarrage. |
| AC02 | Créer une ressource température min -100, sans max | Valeurs négatives autorisées dans les bornes. |
| AC03 | Dessiner une salle valide puis un polygone auto-intersecté | Salle valide sauvegardée ; géométrie invalide refusée. |
| AC04 | Déplacer un PJ autorisé dans une salle à deux équipements | Les deux interactions deviennent accessibles ; sortie = accès ordinaire retiré. |
| AC05 | Déplacer un token non membre / hostile dans la même salle | Aucun accès aux équipements ; jeu natif inchangé. |
| AC06 | Deux PJ et un PNJ dans une salle | Aucune limite module ; moniteur correct ; passif PNJ non déclenché seul. |
| AC07 | Équipement endommagé puis hors service | Utilisable avec avertissement, puis rouge et bloqué. |
| AC08 | Équipement à 0 énergie | Pas de blocage automatique. |
| AC09 | Deux joueurs demandent la dernière unité d'énergie | Une seule allocation acceptée, pas de dépassement. |
| AC10 | Déplacer un PJ hors du poste d'énergie après ouverture | Toute mutation ultérieure refusée. |
| AC11 | Confirmer une consommation et renvoyer la même requête | Une seule déduction ; ressources non négatives si borne configurée. |
| AC12 | Activer une autre représentation du même vaisseau | Ressources conservées ; anciens tokens ignorés ; ancienne vue inactive. |
| AC13 | Deux ponts aux mêmes XY (si support validé) | Pas de confusion de salle ; changement de niveau actualise la présence. |
| AC14 | Créer un incident caché puis faire entrer un membre d'équipage | Aucune donnée transmise avant découverte ; icône connue de tout l'équipage ensuite. |
| AC15 | Révéler uniquement la coque d'un ennemi à un joueur | Aucun autre champ ni incident secret accessible au client. |
| AC16 | Ajouter un Item natif à la cargaison | Quantité persistante, Item source inchangé ; fallback en cas de suppression source. |
| AC17 | Lancer une action externe sans provider | Message explicite, aucun crash ni consommation. |
| AC18 | Quitter la salle pendant une session externe autorisée | Session en cours terminable ; nouveau lancement refusé. |
| AC19 | Réussir un mini-jeu | Résultat destiné au MJ ; aucun changement automatique du vaisseau. |
| AC20 | Activer/occuper les caméras | Aucun changement de fog, vision, murs ou tokens par le module. |
| AC21 | Désactiver le module | Les scènes, murs, portes, tokens et combats natifs restent jouables. |
| AC22 | Joueur falsifie un tokenId, userId ou une révision | Mutation refusée ou soumise à une validation MJ sûre ; aucune fuite de données. |
| AC23 | Fermer/recharger plusieurs scènes | Pas de marqueurs orphelins ni listeners multipliés. |
| AC24 | Perdre le MJ actif puis le reconnecter | Écritures distantes suspendues puis reprise contrôlée, sans double mutation. |
| AC25 | Dupliquer un vaisseau, modifier une ressource du clone | Original inchangé, références internes cohérentes. |
| AC26 | Supprimer une région ou un Actor référencé | Diagnostic MJ, absence d'accès fantôme, autres données conservées. |

La recette inclut au minimum un MJ, deux clients joueurs distincts, deux vaisseaux, deux scènes, des tokens liés et non liés et deux systèmes de jeu. Tester le mode niveaux si livré. Les tests unitaires couvrent notamment les invariants, le filtrage des projections, la déduplication, les permissions et la géométrie métier.

## 17. Décisions techniques proposées et points ouverts

Les règles de jeu sont cadrées. Les points ci-dessous ne sont pas présentés comme des validations du commanditaire :

- JournalEntry privé + projections : choix de persistance recommandé, à confirmer par P0. Les anciens échanges évoquaient un Actor Ship, mais cette option risque de compromettre l'indépendance inter-systèmes.
- Authentification et autorité des commandes joueurs : valider sur Foundry réel ; l'écriture MJ seule est le repli sûr.
- Inventaire générique : références d'Items avec quantité module au MVP ; le stockage natif possédé et les transferts nécessitent un adaptateur ou une autre solution confirmée.
- Ponts : modèle prêt dès le départ, interface et détection multi-niveaux livrées seulement après prototype.
- Règles de frontière des salles, non-chevauchement, comportement de duplication et de découverte en salle déjà occupée : conventions proposées pour supprimer les ambiguïtés.
- Équipage : liste explicite prioritaire sur la disposition alliée d'un token, conformément à la dernière précision utilisateur.
- Mini-jeux : difficulté, spectateurs et suivi en direct à spécifier dans Nexus Mini Games, non dans ce module.
- Stack, ID de module, noms des interfaces, catalogue de modèles et découpage des versions : propositions de développement modifiables sans changer les règles validées.

Aucun test d'exécution Foundry n'a été effectué pour ce document. Les capacités natives ont été vérifiées dans les références officielles ; les choix d'implémentation, notamment la confidentialité multiclient, restent à prouver.

## 18. Références techniques officielles

Consultées pour le cadrage V14 le 3 décembre 2026. Vérifier les signatures exactes dans le build ciblé avant implémentation.

- [R1] [Foundry VTT API V14](https://foundryvtt.com/api/v14/) — index général.
- [R2] [Introduction to Module Development](https://foundryvtt.com/article/module-development/) — manifeste et structure de module.
- [R3] [Introduction to Module Sub-Types](https://foundryvtt.com/article/module-sub-types/) — possibilités et limites de compatibilité des sous-types.
- [R4] [Scene Regions](https://foundryvtt.com/article/scene-regions/) — régions, formes et comportements.
- [R5] [RegionDocument V14](https://foundryvtt.com/api/classes/foundry.documents.RegionDocument.html) — géométrie, tokens et flags.
- [R6] [TokenDocument V14](https://foundryvtt.com/api/v14/classes/foundry.documents.TokenDocument.html) — membership et position.
- [R7] [Foundry V14 stable 14.359](https://foundryvtt.com/releases/14.359) — niveaux natifs et fonctionnalités V14.
- [R8] [Scene V14](https://foundryvtt.com/api/v14/classes/foundry.documents.Scene.html) et [Scenes](https://foundryvtt.com/article/scenes/) — niveaux, scène active et scène consultée.
- [R9] [Applications V14](https://foundryvtt.com/api/modules/foundry.applications.html) — ApplicationV2 et templates.
- [R10] [Documents V14](https://foundryvtt.com/api/v14/modules/foundry.documents.html) — création, persistance, types et UUID.
- [R11] [JournalEntry V14](https://foundryvtt.com/api/v14/classes/foundry.documents.JournalEntry.html) — flags et permissions.
- [R12] [Item V14](https://foundryvtt.com/api/v14/classes/foundry.documents.Item.html) — documents Items et permissions.

---

**Objectif de la première livraison jouable :** un MJ peut placer un vaisseau sur une scène, dessiner ses salles, affecter l'équipage et configurer ses équipements ; les joueurs déplacent leurs tokens, accèdent aux bons postes et redistribuent l'énergie ; le MJ contrôle les ressources, incidents et révélations, sans changer le fonctionnement natif de Foundry.
