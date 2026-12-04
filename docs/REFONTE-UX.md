# Refonte UX — référence (remplacée)

> **Remplacé par [`SPEC-SIMPLIFIEE.md`](SPEC-SIMPLIFIEE.md)** le 4 décembre 2026. Conservé pour l’historique.

Décidée avec HalTorns le 4 décembre 2026. **Ce document prime sur `NEXUS_SHIP_COMMAND_SPEC.md`** là où ils diffèrent (écarts
listés en fin de page). Langue : français uniquement.

## 1. Vaisseau = gabarit natif

- Chaque vaisseau a une **scène modèle** (l'image du vaisseau en fond). Le MJ y construit murs, portes, fenêtres, lumières et
  sons avec les outils natifs de Foundry : le module ne dessine aucun mur.
- **Déployer dans la scène courante** copie ces éléments (`createEmbeddedDocuments` + translation des coordonnées) avec les flags
  `{ shipId, deploymentId }`. **Mettre à jour** supprime puis recopie (tokens intacts) ; **Retirer** supprime les éléments marqués.
- V1 : translation seule ; même taille de case exigée entre scène modèle et scène cible (sinon refus explicite).
- Un déploiement remplace la « représentation » : un seul déploiement actif par vaisseau.

## 2. Postes (plus de salles dessinées)

- Un **poste** est une fonction du vaisseau (pilotage, réacteur…) représentée par un ou plusieurs **logos** posés librement sur la
  scène modèle, copiés au déploiement. Logos masquables.
- **Présence** : centre du token à une distance ≤ au rayon du logo (1 case par défaut, réglable par logo) **et** aucun mur entre
  le token et le logo (test de collision natif). Une Region native en cercle autour du logo peut servir si utile.
- Incidents : logos aussi, découverts quand un membre d'équipage est à portée.
- Énergie : chaque poste a un maximum ; la réserve se répartit entre les postes.
- Retirés : dessin de coque et de polygones du lot 0.2. Conservés : protection des éléments déployés, diagnostic des références
  cassées (AC26), `pointInPolygon` si encore utile.

## 3. Catalogue de postes

Tous proposés à la création d'un vaisseau ; le MJ retire ce qu'il veut et peut créer des postes personnalisés (nom, icône,
énergie max). Énergie max par défaut entre parenthèses.

Pilotage (0) · Réacteur (source de la réserve) · Moteurs (3) · Boucliers (4) · Armement (4) · Support vital / oxygène (2) ·
Infirmerie (2) · Lecteur du Voile (3) · Capteurs (2) · Contrôle des portes (2, bascule l'état des portes natives) ·
Communications (1) · Informatique (2, futur lien mini-jeux) · Surveillance (1) · Soute (0) · Drones (3) · Camouflage (2) ·
Piratage (2) · Batterie de secours (énergie temporaire) · Quartiers d'équipage (0). **Pas de téléporteur.**

Icônes : PNG générés (`public/icons/stations/<id>.png`), repli Font Awesome.

## 4. Fenêtre de gestion

Parcours : bouton « Ship Management » → liste (choisir ou créer) → la fenêtre du vaisseau s'ouvre.

- Charte de la fiche de personnage Nexus, recopiée dans le module (tokens `--nsc-*` sous `.nsc`, sans dépendre du CSS du
  système) : cartes à coin coupé et liseré accent, libellés et chiffres en monospace, volets repliables, suppression en 2 clics.
- À gauche, en grand : l'image du vaisseau (FilePicker, libre). En haut : le nom.
- À droite, volets : **Description** · **Inventaire** (liste comme la fiche : image, nom, quantité −/+, description, dépôt d'un
  Item par glisser-déposer) · **Réserve d'énergie** (défaut 10, répartition par poste en barres unitaires −/+, verrou MJ :
  déverrouillé = les joueurs au poste peuvent répartir) · **Postes** (liste, ajout depuis le catalogue ou personnalisé, énergie
  max, rayon).
- En bas : « Déployer dans la scène courante ».

L'Inventaire remplace le volet Ressources dans la fiche et les données existantes restent stockées dans `Ship.resources`
sans migration, avec leurs commandes disponibles pour l'API et les futures actions de terminal.

## 5. Lots

| Lot | Contenu |
| --- | --- |
| R1 | Charte, fenêtre de gestion, catalogue de postes et migration (bouton Déployer présent mais désactivé « bientôt ») |
| R2 | Scène modèle, pose des logos, présence au rayon |
| R3 | Déploiement, mise à jour, retrait |
| R4 | Équipage, terminaux, incidents |
| Puis | Intégration (API, mini-jeux), release |

Idées retenues pour plus tard : aperçu fantôme au déploiement, rotation de 90°, alerte rouge (teinte des lumières marquées).

## 6. Écarts avec la spec d'origine

- §7.2/§7.3 (rectangle, polygones de salles, représentations sur des scènes préparées) → remplacés par scène modèle + déploiement.
- §6 `RoomDefinition`/`RoomPlacement` → postes et logos ; `Representation` → déploiement (R2/R3).
- AC03 (polygone auto-intersecté) : obsolète. AC04–AC06, AC10, AC13 : « salle » se lit « portée d'un logo du poste ».
- §1.1 « murs… restent natifs » : respecté (copie d'éléments natifs, aucun éditeur maison).
- Langue : `en.json` supprimé, l'entrée `en` du manifeste pointe vers `fr.json`.
