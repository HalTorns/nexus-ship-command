# WO-S-D — Retours de HalTorns sur la console

Branche `claude/simplification`. Ne pas committer. Image jointe : capture du bug en mode édition (colonne Énergie).

1. **Bug d'affichage en mode édition** (liste des fonctions) : la ligne −/barres/+ passe sous les champs, mal alignée (barres
   décalées vers le +), et la dernière fonction paraît coupée en bas de la liste. Correctif : **en mode édition, ne pas afficher
   la répartition** (−/barres/+) ; chaque fonction tient sur **une seule ligne** : logo, champ nom (flexible), champ énergie max
   (étroit, ≈ 5 rem), corbeille, alignés verticalement au centre. Vérifier que la dernière ligne et le sélecteur d'ajout
   restent entièrement visibles en bas du défilement (marge basse). Hors édition, rien ne change.
2. **Bouton flottant plus gros** : 48 → **64 px**, icône proportionnelle (≈ 1.9rem). Défaut toujours à droite de la barre de
   macros, aligné sur son bas (`top = hotbar.bottom - 64`).
3. **Fenêtre plus haute** : hauteur par défaut ≈ **920 px** bornée à `window.innerHeight - 40` (et largeur 1000 bornée à
   `window.innerWidth - 40`), pour voir plus de fonctions sans défiler.
4. **Cargaison repliable** : en-tête cliquable (chevron + « Cargaison » + nombre de lignes en mono, comme les volets de la
   charte) ; **repliée par défaut**, état conservé entre deux rendus et mémorisé dans un setting client (par utilisateur, comme
   la position du bouton). Le dépôt d'un objet sur l'en-tête replié fonctionne aussi (et déplie le volet).
5. **Barres d’énergie lisibles** (vue normale, `.nsc-energy-meter`) : cases vides avec une bordure visible (`--nsc-border`
   ou `--nsc-primary` atténué) sur fond `--nsc-inactive`, cases pleines en `--nsc-accent` ; garder une case par unité et
   l’espacement actuel. Plus aucune bande vide sous la liste des fonctions.
6. Adapter `tools/simple/recette.mjs` (déplier la cargaison avant d'y déposer/récupérer ; capture MJ en édition) sans
   l'exécuter.

## Acceptation

Preuve verte : `npm run typecheck && npm run lint && npm run format:check && npm test && npm run build`. Rapport court.
