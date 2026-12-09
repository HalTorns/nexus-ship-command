# Nexus Ship Command

Module Foundry VTT V14 : gestion immersive des vaisseaux et équipages pour le JDR Le Voile (système `nexus`).

```bash
npm install
npm run build   # dist/ = paquet du module
npm run link    # jonction <User Data>/Data/modules/nexus-ship-command -> dist/
```

Voir `docs/BRIEF.md`, `docs/PLAN.md` et la spec `docs/NEXUS_SHIP_COMMAND_SPEC.md`.

## Installation dans Foundry (lien de manifeste)

Dans Foundry VTT : **Add-on Modules › Install Module**, coller dans « Manifest URL » :

```text
https://github.com/HalTorns/nexus-ship-command/releases/latest/download/module.json
```

Publier une version : mettre à jour `version` dans `public/module.json`, puis créer une release GitHub
avec le tag `v<version>`. Le workflow `Release` construit le zip et attache `module.json` et le zip à la release.

## Réglages (Paramètres > Configurer les paramètres > Nexus Ship Command)

| Réglage                                             | Portée      | Défaut                                                               |
| --------------------------------------------------- | ----------- | -------------------------------------------------------------------- |
| Langue / Language                                   | utilisateur | Automatique (langue de Foundry, anglais si ce n'est pas le français) |
| Afficher le bouton flottant                         | utilisateur | oui                                                                  |
| Taille du bouton flottant (48, 64, 80 px)           | utilisateur | 64 px                                                                |
| Position du bouton flottant : Réinitialiser         | utilisateur | bouton                                                               |
| Ouvrir la console quand un vaisseau devient visible | monde       | non                                                                  |
| Les joueurs peuvent transférer la cargaison         | monde       | oui                                                                  |

## Traduction

Français et anglais. `t("Texte français")` traduit avec `src/i18n/en-strings.json` (le texte français sert de clé) ;
les messages qui passent par le réseau sont marqués `N_("…")` et traduits à l'affichage. Le helper Handlebars
`{{nscT "…"}}` fait de même dans les templates. Un test vérifie que chaque texte a sa traduction anglaise.
