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
