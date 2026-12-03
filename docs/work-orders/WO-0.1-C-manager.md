# WO-0.1-C — Ship Manager et ressources (lot 0.1)

Branche `claude/lot-0.1-foundation`, après WO-0.1-A et B. Ne pas committer.
Références : spec §7.1, §9.1, §10.1, §14 ; `src/prototypes/cargo.ts` (exemple ApplicationV2 + HandlebarsApplicationMixin qui fonctionne en 14.371).

## À faire

1. `src/applications/ship-manager.ts` + `public/templates/ship-manager.hbs` : fenêtre MJ seulement.
   Liste + recherche par nom ; créer ; éditer nom, image (FilePicker natif), faction ; dupliquer (dialogue :
   nom, « copier l'équipage », « copier la cargaison ») ; supprimer avec confirmation (DialogV2) — le texte dit que les
   Actors/Items/scènes ne sont pas touchés. Toutes les mutations passent par `command-service`/repository ; les erreurs
   s'affichent en notification lisible. Rafraîchir via `repository.onChange`.
2. Onglet/section « Ressources » d'un vaisseau : liste ordonnée (monter/descendre), ajouter (vide ou depuis un modèle
   RESOURCE_TEMPLATES), renommer, modifier valeur/unité/icône Font Awesome (texte `fa-solid fa-…`)/précision/min/max
   (champs vides = pas de borne)/showInSummary, supprimer ; capacité d'énergie (entier ≥ 0) séparée.
   Échapper tout texte configurable (Handlebars `{{ }}`, jamais `{{{ }}}`).
3. Bouton d'ouverture réservé au MJ : contrôle dans les Scene Controls via le hook natif (vérifier le hook et la forme V14
   des contrôles dans fvtt-types), icône `fa-solid fa-shuttle-space` ; plus `api.openShipManager()` (MJ seulement).
4. Localisation : toutes les chaînes dans `public/lang/fr.json` et `en.json` (clés `NSC.*`, mêmes clés dans les deux).
   Styles dans `src/styles/main.css`, tout sous `.nsc`, tokens `--nsc-*` existants.
5. Recette dans Foundry : `tools/lot01/recette.mjs` réutilisant `tools/p0/fvtt.mjs`. N'afficher QUE les erreurs de page
   et le JSON final (pas les logs WebGL). Le serveur est lancé par Claude sur http://localhost:30001 (monde
   `ship-command-test`) ; ne pas le lancer ni l'arrêter. Après `npm run build`, recharger en ouvrant de nouveaux clients.
   Scénarios via l'interface (clics réels) quand c'est raisonnable, sinon via l'API, et vérifier :
   - AC01 : créer deux vaisseaux, recharger le client → données indépendantes et persistantes.
   - AC02 : ressource température min -100 sans max ; -40 accepté, -101 refusé avec message.
   - AC25 : dupliquer, modifier une ressource du clone → original inchangé.
   - Joueur1 : pas de bouton, `api.openShipManager()` refusé, aucune donnée de vaisseau affichée dans son interface.
   - Supprimer un vaisseau : Actors/Items/scènes intacts.
   Écrire les résultats dans `docs/lot-0.1-results.md` (sorties réelles, limites).

## Acceptation

Recette JSON tous critères vrais (ou échec documenté honnêtement) ; preuve verte :
`npm run typecheck && npm run lint && npm run format:check && npm test && npm run build`.
Rapport court : fichiers, commandes + résultat, écarts, incertitudes.
