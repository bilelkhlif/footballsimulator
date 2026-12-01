# Tests

Trois familles de tests, plus des contrôles du dépôt. Les nombres de tests du jour sont dans le
[dossier d'évaluation](../docs/dossier-evaluation.md#3-résultats-vérifiables).

| Suite | Commande | Ce qui est vérifié | Où |
| --- | --- | --- | --- |
| Tests unitaires JavaScript | `npm run test:unit` | fonctions et classes de `src/`, sans navigateur (lanceur de Node.js) ; contrôles du dépôt ci-dessous | [`unit/`](unit/) |
| Vérifications dans Chrome | `npm run test:e2e` | l'application réelle en WebGPU : chargement, 7 espaces, formations, flèches, séquences, AR **émulée** (IWER), PWA et mise à jour, visualiseur | [`run-tests.mjs`](run-tests.mjs) et les modules `*-tests.mjs` qu'il appelle |
| Tests Python | `python -m unittest discover -s tests` dans `analysis/` | serveur d'analyse : API, sécurité, suivi, équipes, calibration, export | [`../analysis/tests/`](../analysis/tests/) |

Contrôles du dépôt, lancés par les tests unitaires et par la CI ([`tests.yml`](../.github/workflows/tests.yml)) :

| Contrôle | Fichier |
| --- | --- |
| En-têtes `@responsable`, `@date`, `@role` de chaque fonction | [`unit/documentation.test.mjs`](unit/documentation.test.mjs) |
| Liens, chemins cités, anciens noms `.js`, accès en trois clics | [`navigation-check.mjs`](navigation-check.mjs) et [`unit/navigation.test.mjs`](unit/navigation.test.mjs) |
| Attribution : chaque contribution fusionnée est déclarée dans `ATTRIBUTION.md` | [`unit/attribution.test.mjs`](unit/attribution.test.mjs) |
| Empreinte de la coquille hors ligne (`SHELL_VERSION` de `sw.mjs`) | [`shell-version.mjs`](shell-version.mjs) |
| Site publié : contenu et droits des vidéos | [`prepare-pages.mjs`](prepare-pages.mjs) et [`unit/pages-package.test.mjs`](unit/pages-package.test.mjs) |
| Modules `.mjs` et imports relatifs | [`unit/migration-mjs.test.mjs`](unit/migration-mjs.test.mjs) |
| WebGPU uniquement : aucun chemin WebGL dans le code de l'équipe, seules distributions WebGPU dans le dépôt | [`unit/webgpu-only.test.mjs`](unit/webgpu-only.test.mjs) |

Contrôles du site préparé, lancés à la main sur un PC avec GPU (`node tests/prepare-pages.mjs _site` d'abord) :

| Contrôle | Commande |
| --- | --- |
| Audit strict du JavaScript livré, des cartes d'import, des empreintes et de la coquille | `node tools/three-webgpu/audit-pages.mjs _site` |
| Rendu WebGPU, visualiseur, cinq sessions AR, aucune requête externe | `node tests/three-webgpu-distribution.mjs _site` ([fichier](three-webgpu-distribution.mjs)) |
| Installation neuve, mise à jour depuis les versions précédentes, IWER hors ligne | `node tests/pages-webgpu-upgrade.mjs _site` ([fichier](pages-webgpu-upgrade.mjs)) |
| Preuve GPU de l'AR émulée | `node tests/iwer-webgpu-poc.mjs _site` ([fichier](iwer-webgpu-poc.mjs)) |


**Ce que les tests ne remplacent pas.** L'AR des vérifications dans Chrome est émulée (IWER) : elle ne
mesure ni une vraie caméra, ni le suivi d'un téléphone, ni le confort des gestes. Les essais sur
téléphone suivent le protocole de la [recette](../docs/validation/recette.md) et restent à faire par l'équipe.
Les vérifications dans Chrome exigent un GPU compatible WebGPU : elles se lancent sur un PC, pas dans la
CI de GitHub, qui n'a pas de GPU.

Outils : [`serve.mjs`](serve.mjs) (serveur statique des tests), [`service-worker-helpers.mjs`](service-worker-helpers.mjs) (attente bornée du Service Worker), [`workspace-test-helpers.mjs`](workspace-test-helpers.mjs)
(visée et touchers), [`benchmark.mjs`](benchmark.mjs) (mesures de rendu), [`capture-workspaces.mjs`](capture-workspaces.mjs)
(captures de la documentation), [`visualizer-local-ai.mjs`](visualizer-local-ai.mjs) (parcours réel du serveur
d'analyse sur GPU, lancé à la main).
