# Recette lot 0.2 — Builder

Foundry 14.371, Nexus 0.5.0, monde `ship-command-test`, build de production, 4 décembre 2026.
Script : `node tools/lot02/recette.mjs` (vaisseaux, Regions marquées et scènes « NSC Recette » supprimés au départ).
Clics réels dans le Ship Manager et le Ship Builder. La coque est dessinée **à la souris** avec l'outil rectangle natif.
Les salles sont créées par `createEmbeddedDocuments` pendant une capture armée : mêmes hooks que l'outil polygone natif.

| Critère | Résultat |
| --- | --- |
| Outil MJ « Ship Builder » + bouton dans le Ship Manager | visibles et fonctionnels pour le MJ |
| Association salle ↔ 2 équipements (cases à cocher) | enregistrée |
| Coque dessinée à la souris (outil rectangle natif) | 1 Region marquée, 1 représentation |
| AC03 salle valide (polygone en L) | Region créée et placement enregistré |
| AC03 nœud papillon | refusé : « le contour se croise lui-même », aucune Region créée |
| Salle hors coque / chevauchante | refusées (« doit rester dans la coque » / « chevauche « Passerelle » ») |
| Salle à mur commun | acceptée |
| Édition native rendant la salle auto-intersectée | refusée, forme inchangée ; édition native valide acceptée |
| Icônes (vrais clics canvas) | clic hors salle refusé ; 2 icônes placées dans la salle |
| Suppression native d'une Region du vaisseau | refusée (« supprimez-la depuis le Ship Builder ») |
| Copie collée d'une Region marquée (non référencée) | supprimable nativement |
| AC12 2ᵉ représentation (scène B) activée | seule `activeRepresentationId` change ; ressources identiques ; tokens non déplacés ; badges « inactive » / « active » |
| Vaisseau Beta actif superposé à Alpha (même scène, même niveau) | activation refusée |
| Rechargement du client | 2 représentations, active conservée, 2 salles, 2 icônes |
| AC26 scène B supprimée | diagnostic « scène supprimée » sur la représentation B ; représentation A sans diagnostic ; salles et équipements intacts |
| Suppression d'une représentation (confirmation) | ses Regions marquées sont supprimées ; token, Actors (3) et Items (1) intacts |
| Joueur1 | aucun outil, `api.openShipBuilder()` refusé, aucune fenêtre |

Défauts trouvés par la recette et corrigés :
- La commande `setMarker` était refusée (« Forme de commande invalide ») : le champ `kind` de la capture était transmis.
- Le clic sur un token n'atteignait pas la capture d'icône : l'écoute passe en phase de capture (`pointerdowncapture`).
- Une copie collée d'une Region marquée ne pouvait plus être supprimée : seules les Regions **référencées** par un vaisseau sont protégées.

Rejouée après les corrections du round Codex 1 : verte, avec en plus :
- 2 rectangles créés d'un coup pendant une capture : 1 seule représentation, la seconde Region non marquée ;
- flag retiré d'une salle puis suppression native : refusée (protection par UUID) ;
- marqueur armé puis Échap : rien n'est placé (Échap ferme aussi la fenêtre, comportement natif de Foundry) ;
- l'activation superposée est maintenant refusée par le MJ actif (« Commande refusée : superposition… »).

Limites :
- Le dessin polygonal à la souris n'est pas rejoué par le script : la création passe par les mêmes hooks, mais le geste natif (clic droit, double-clic) n'est pas exercé.
- Deux MJ simultanés : un MJ peut déplacer une coque active pendant qu'un autre active une représentation. Ce cas de course n'est pas couvert, car les modifications de Regions ne passent pas par la file des commandes.
- Supprimer un vaisseau dans le Ship Manager laisse ses Regions sur les scènes. Elles ne sont plus protégées : on peut les supprimer à la main.
- Un seul niveau par scène a été testé (niveau par défaut). Le multi-ponts est prévu au lot 0.6.
