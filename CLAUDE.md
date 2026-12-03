# Nexus Ship Command (nexus-ship-command)

Brief : `docs/BRIEF.md` · Plan : `docs/PLAN.md` · Journal de review : `docs/PLAN-REVIEW-LOG.md`

## Projet

Module Foundry VTT (id `nexus-ship-command`, cible V14, installé : 14.371, User Data `%LOCALAPPDATA%\FoundryVTT`). Requiert le système `nexus` pour l'instant. Source de vérité : `docs/NEXUS_SHIP_COMMAND_SPEC.md` (ne pas inventer de règles ni d'API Foundry : vérifier dans `node_modules/fvtt-types`).

Stack : TypeScript strict · Vite 7 (lib ESM, un seul `dist/main.js` + `dist/main.css`) · Vitest · fvtt-types 14 (beta) · ESLint + Prettier. **Pas de React** : fenêtres `ApplicationV2` + `HandlebarsApplicationMixin`. Outillage repris du système Nexus, basé sur `Nyukhu/fvtt-ts-react-boilerplate` (MIT, voir `LICENSE-boilerplate.txt`).

Structure : `src/domain/` (règles pures, testées, sans global Foundry) · `src/repository/` · `src/services/` · `src/foundry/` · `src/cargo/` · `src/applications/` · `src/integrations/` (API publique) · `src/styles/main.css` (tokens `--nsc-*`, tout sous `.nsc`) · `public/` (`module.json`, `lang/`, copiés tels quels dans `dist/`) · `tests/`.

`dist/` **est** le paquet Foundry (module.json à sa racine) ; `<User Data>/Data/modules/nexus-ship-command` est une jonction vers `dist/` (`npm run link`).

- Dev : `npm run dev` (build en watch, puis F5 dans Foundry)
- Build : `npm run build`
- Test : `npm test` · Typecheck : `npm run typecheck`
- Lint : `npm run lint` · Format : `npm run format:check`
- Preuve avant commit : `npm run typecheck && npm run lint && npm run format:check && npm test && npm run build`

## Mode de travail : claudex

<!-- claudex:start -->

Claude est le **contrôleur**, Codex l'**exécutant**. But : qualité maximale pour un minimum de tokens Claude.

| Rôle                                | Qui                   | Outil                                         |
| ----------------------------------- | --------------------- | --------------------------------------------- |
| Cadrage, plan, arbitrage, décisions | Claude                | session courante                              |
| Review indépendante du plan         | Codex                 | `claudex-loop`                                |
| Implémentation (work orders bornés) | Codex                 | `claudex-loop builder=codex` / `codex-build`  |
| Inspection finale, validation       | Claude                | session courante (diff + commandes de preuve) |
| Second avis ponctuel / déblocage    | selon `claudex-route` | `claudex-route`                               |

Règles d'économie :

- Claude ne réécrit pas ce que Codex peut faire : il rédige un **work order** précis (fichiers, critères d'acceptation, commandes de preuve) et délègue.
- Claude lit les diffs et les résultats de tests, pas des fichiers entiers sans raison.
- Rounds de review bornés (2 par lot, Codex `gpt-6-astra` si quota, sinon Claude seul). Si Codex et Claude divergent après 2 allers-retours, Claude tranche et note la décision dans le journal.
- Codex : `codex exec -m gpt-6-astra -c model_reasoning_effort=low ... < /dev/null` par défaut ; `medium` seulement pour le code sensible (commandes/socket, autorité MJ, migrations). Choix HalTorns du 2026-12-03 (« astra low, medium pour le sensible » ; `gpt-6.2-sol` refusé avec un compte ChatGPT). stdin fermé, sinon Codex attend une entrée.
- Un work order par tâche (un prototype, une fonctionnalité), dans `docs/work-orders/`. Les scripts du harnais `tools/p0/` n'impriment que les erreurs et le JSON final (logs WebGL et hooks filtrés) pour limiter les tokens.
- Tâches triviales (typo, renommage, 1 fichier) : faites directement, sans boucle.
- Chaque tâche finit par les commandes de preuve vertes avant commit.

<!-- claudex:end -->

## Conventions

- Commits petits et descriptifs ; une fonctionnalité du plan = une branche/PR quand le projet grossit.
- Ne jamais committer de secrets : `.env` est ignoré, documenter les variables dans `.env.example`.
