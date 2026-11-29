# Situations de jeu

Bibliothèque de situations (contre-attaque, pressing, corner, coup franc…) : un module de chargement et des fichiers JSON de données.

**Commencer par** [`scenarios.mjs`](scenarios.mjs).

**Comment les modules s'articulent.** `scenarios.mjs` lit `index.json`, puis chaque fichier qu'il liste, refuse ceux qui sortent du dossier ou violent les règles des flèches, et construit l'état chargé par `src/ui/scenario-panel.mjs`.

| Module | Rôle |
| --- | --- |
| [`scenarios.mjs`](scenarios.mjs) | Chargement et validation des situations de jeu (fichiers JSON du même dossier). |

**Tests.** unitaires `tests/unit/scenarios.test.mjs` et `tests/unit/scenario-library.test.mjs`.

Vue d'ensemble : [guide du code](../../docs/guide-du-code.md) et [architecture](../../docs/architecture.md). Auteurs et assistance : en-têtes `@responsable` de chaque fonction et [ATTRIBUTION.md](../../ATTRIBUTION.md).
