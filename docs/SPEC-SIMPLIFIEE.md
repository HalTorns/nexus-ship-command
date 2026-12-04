# Spécification simplifiée — fait foi

Décidée avec HalTorns le 4 décembre 2026. **Ce document prime sur `NEXUS_SHIP_COMMAND_SPEC.md` et `REFONTE-UX.md`.**
Langue : français uniquement.

Le module est **uniquement une interface de gestion du vaisseau**. Le MJ crée sa scène, y met l'image du vaisseau et pose ses
murs, portes et lumières avec les outils natifs de Foundry : le module ne touche pas aux scènes. Abandonnés : plan du vaisseau,
scène modèle, déploiement, constructeur (coque, polygones, Regions), logos sur la carte, présence et zones, terminaux,
incidents, équipage, ressources, faction, duplication.

## Accès

Un **bouton flottant** (logo de vaisseau, fond et liseré de la charte Nexus), ≈ 48 px, visible pour le MJ et les joueurs,
**déplaçable par glisser** ; sa position est mémorisée par utilisateur (setting client). Un clic (sans glisser) ouvre la
console. Plus aucun bouton dans les contrôles de scène.

## Console du vaisseau (une seule fenêtre, MJ et joueurs)

- **Onglets** : un par vaisseau. Joueur : seulement les vaisseaux **visibles** ; MJ : tous, avec un indicateur visible/masqué.
- Aucun vaisseau visible (joueur) → la fenêtre affiche « **Indisponible** ».
- **Format liste** (fenêtre étroite ≈ 460 px) : chaque onglet porte une vignette de l’illustration et le nom ; pas de grand portrait.
- **À droite** : énergie totale en haut (« libre / total »), puis la liste des **fonctions** (logo, nom, énergie attribuée en
  barres unitaires sur l'énergie max). Boutons −/+ : MJ toujours ; joueurs seulement si le MJ a **déverrouillé** (cadenas).
- **En dessous : Cargaison**, inventaire comme la fiche de personnage Nexus (image, nom, quantité, description dépliable).
  - **Glisser un objet de l'inventaire de son personnage** sur la cargaison = **transfert** : l'objet quitte le personnage
    (la quantité choisie, tout par défaut) et rejoint la cargaison. Le joueur doit posséder l'acteur.
  - **Récupérer** une ligne vers son personnage (`game.user.character`) : recrée l'objet à partir de ses données conservées.
  - **Créer un objet** (bouton + de l’en-tête, MJ et joueurs) : nom, image (chemin Foundry), quantité, description ; recréé en Item `object` à la récupération.
  - MJ : −/+, suppression en 2 clics, dépôt d'un Item du monde (copie).
- **MJ : roue crantée** → mode édition : nom, illustration (FilePicker), énergie totale, visible/masqué, créer et supprimer
  un vaisseau, ajouter/retirer des fonctions (catalogue de 16 en suggestion + fonction personnalisée) et régler leur nom et
  leur énergie max. Rien d'autre.

## Données (schéma v3, JournalEntry, écrit par le MJ actif)

`Ship { id, schemaVersion: 3, revision, name, description, img?, visible, energy: { capacity, locked }, equipment: Fonction[],
cargo: CargoLine[] }` ; `Fonction { id, typeId, name, icon, maxEnergy, allocatedEnergy }` ;
`CargoLine { id, itemUuid?, nameSnapshot, imgSnapshot?, descriptionSnapshot?, quantity, itemData? }` (`itemData` = données
source de l'Item transféré, sans `_id`, pour le recréer).

Migration v2 → v3 : garde nom, image, description, énergie, fonctions (id, typeId, nom, icône, max, allouée) et cargaison ;
supprime ressources, faction, équipage, salles, représentations, incidents, divulgations, rayon/statut/actions. `visible: false`.

Lecture joueur : la table `ownership` contient uniquement `default`, réglé sur `OBSERVER` pour un vaisseau visible ou `NONE`
pour un vaisseau masqué. Elle est normalisée à la migration et à chaque écriture du MJ. Écritures : commandes socket validées
par le **MJ actif**. Un joueur ne peut envoyer que `allocateEnergy`
(vaisseau visible et déverrouillé), `transferItem` et `retrieveCargo` (vaisseau visible, acteur possédé par l'émetteur).

## Limites connues

- Si le client du MJ actif se ferme entre l'écriture du vaisseau et celle de l'inventaire, un transfert peut dupliquer
  l'objet et une récupération peut le faire disparaître.
- Un second MJ connecté ne peut ni créer ni supprimer de vaisseau. Seul le MJ actif effectue ces écritures.
- Les anciennes lignes de cargaison dépourvues de données d'objet ne peuvent pas être récupérées.
