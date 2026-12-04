# WO-LOGOS — Logos des postes (génération d'images)

Branche `claude/refonte-r1`. Ne pas committer. Utilise ton outil de **génération d'image**. Livrable : 19 PNG dans
`public/icons/stations/<id>.png`, et une planche de contrôle `tools/logos/preview.html` (non distribuée). Ne touche à rien d'autre.

## Style commun (à répéter dans chaque prompt)

Icône de poste de vaisseau pour une interface de jeu de rôle science-fiction, rétrofuturiste façon FTL. Pictogramme schématique
**plat, à ligne fine et régulière**, sobre, symétrique quand c'est possible. **Une seule couleur : cyan/teal `#7fc5d4`**, sans
dégradé, ombre, relief ni texture. **Fond transparent**. Carré 512×512, pictogramme centré avec une marge d'environ 12 %.
**Aucun texte, lettre ni chiffre.** Lisible à 32 px : 3 à 6 formes, silhouettes bien distinctes d'un poste à l'autre.
Si l'outil ne produit pas de vraie transparence, demander un fond noir uni puis le rendre transparent (script Node/Python local
sans nouvelle dépendance si possible ; sinon signaler).

## Postes (id → rôle et détails visuels)

| id | Poste | Rôle / détails visuels |
| --- | --- | --- |
| `piloting` | Pilotage | diriger le vaisseau : manche ou barre de pilotage vue de face, petite flèche de cap au-dessus |
| `reactor` | Réacteur | source d'énergie : noyau rond au centre, anneau orbital ouvert, rayons courts |
| `engines` | Moteurs | propulsion : tuyère de profil avec trois traits de poussée |
| `shields` | Boucliers | protection : deux arcs ou hexagones concentriques (couches) |
| `weapons` | Armement | tir : réticule de visée (cercle, 4 graduations, point central) |
| `life-support` | Support vital / oxygène | air respirable : poumons stylisés ou bulle avec deux petits cercles liés |
| `medbay` | Infirmerie | soins : croix médicale à angles coupés |
| `veil-reader` | Lecteur du Voile | percevoir le « Voile » (dimension mystérieuse de l'univers) : œil stylisé derrière un voile ondulé ou un rideau de lignes fines |
| `sensors` | Capteurs | détection : antenne parabolique avec ondes |
| `doors` | Contrôle des portes | portes : deux vantaux coulissants entrouverts et un petit verrou |
| `comms` | Communications | émission : mât d'antenne avec ondes symétriques |
| `computer` | Informatique | ordinateur de bord : écran avec lignes de code ou chevrons |
| `surveillance` | Surveillance | caméra de sécurité orientable sur son support |
| `cargo` | Soute | stockage : caisses empilées ou conteneur |
| `drones` | Drones | quadrirotor vu de dessus |
| `cloaking` | Camouflage | invisibilité : silhouette de vaisseau en pointillés |
| `hacking` | Piratage | intrusion : puce électronique traversée par un éclair ou une pointe |
| `backup-battery` | Batterie de secours | énergie temporaire : batterie à angles coupés avec un éclair |
| `crew-quarters` | Quartiers d'équipage | repos : couchette ou lit superposé simple |

## Planche `tools/logos/preview.html`

Page statique (fond `#0b131e`) qui affiche chaque PNG à 32, 64 et 128 px avec son nom (chemins relatifs `../../public/icons/stations/`).

## Acceptation

19 PNG 512×512 à fond transparent, présents et lisibles ; `npm run format:check` vert (ajouter la planche à `.prettierignore` si
besoin). Rapport court : fichiers, méthode de transparence, postes à refaire selon toi.
