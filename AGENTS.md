# Nexus Ship Command (nexus-ship-command) — instructions pour Codex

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

## Modèle

Ce projet utilise Codex en `gpt-6-astra`, effort `low` par défaut, `medium` pour le code sensible (commandes/socket, autorité MJ, migrations) — choix HalTorns du 2026-12-03 (`gpt-6.2-sol` est refusé avec un compte ChatGPT). Si le modèle échoue, s'arrêter et le signaler sans changer de modèle.

Économie : un work order = une tâche ; dans les scripts Playwright, n'afficher que les erreurs et le JSON final.

## Ton rôle (mode claudex)

Claude Code coordonne ce projet. Tu interviens comme :

- **Reviewer de plan** : lis `docs/PLAN.md` et le code concerné, renvoie des findings concrets et sourcés (fichier, ligne, scénario d'échec) et un verdict `APPROVED`, `REVISE` ou `BLOCKED`. Pas de reformulation cosmétique.
- **Builder** : implémente exactement le work order reçu. Reste dans son périmètre, ne change pas l'architecture ni les dépendances sans le signaler. Lance les commandes de preuve et rapporte leur sortie réelle.

Rapport final attendu, court : fichiers modifiés, commandes lancées + résultat, écarts au plan, points incertains.

## Règles

- Ne pas committer, pousser ou publier sauf si le work order le demande.
- Ne jamais committer de secrets ; utiliser `.env.example`.
- En cas d'ambiguïté bloquante, s'arrêter et poser la question plutôt que deviner.
