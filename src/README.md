# Modules partagés et point d'entrée

Quatre modules à la racine de `src/` : le point d'entrée et ce que tous les dossiers partagent.

**Commencer par** [`main.mjs`](main.mjs).

**Comment les modules s'articulent.** `index.html` charge `main.mjs`, qui importe les dossiers ci-dessous et les relie. `config.mjs` et `events.mjs` sont importés partout ; `pwa.mjs` enregistre le Service Worker (`sw.mjs`, à la racine du dépôt).

| Module | Rôle |
| --- | --- |
| [`main.mjs`](main.mjs) | Point d'entrée : crée la scène, les équipes, le tableau tactique et l'historique, branche l'interface, l'AR et la PWA, puis lance la boucle de rendu. |
| [`config.mjs`](config.mjs) | Constantes partagées : dimensions du terrain et du plateau, échelle, équipes, couleurs de départ. |
| [`events.mjs`](events.mjs) | Émetteur d'événements minimal, base du patron Observer (abonnement, désabonnement, notification). |
| [`pwa.mjs`](pwa.mjs) | Application installable : enregistrement du Service Worker, installation, avis de nouvelle version, état du réseau. |

| Dossier | Contenu |
| --- | --- |
| [`ar/`](ar/) | Session `immersive-ar`, pose du terrain sur une surface réelle, saisie en AR, taille et rotation du terrain posé, émulation sur PC. |
| [`renderer/`](renderer/) | Moteur WebGPU, le seul de l'application (aucun repli ni mode test), scène, boucle de rendu, terrain, joueurs, ballon et couches 3D qui suivent le tableau tactique. |
| [`tactics/`](tactics/) | État tactique, formations, règles des flèches, commandes annulables, interaction, sauvegarde et partage des tactiques. |
| [`animation/`](animation/) | Séquence animée image clé par image clé, et déplacement des joueurs lors d'un changement de formation. |
| [`scenarios/`](scenarios/) | Bibliothèque de situations (contre-attaque, pressing, corner, coup franc…) : un module de chargement et des fichiers JSON de données. |
| [`ui/`](ui/) | Sept espaces de coaching, panneaux, barre d'outils, thème, aide, raccourcis, mode présentation et mode diagnostic. |
| [`visualizer/`](visualizer/) | Extension distincte du tableau AR : vidéo de match et terrain 3D synchronisés, d'après des démonstrations publiées ou une analyse locale par le serveur Python (`analysis/`). |
| [`vendor/iwer-webgpu/`](vendor/iwer-webgpu/) | IWER 2.7.0, émulateur WebXR (`?iwer`), reconstruit pour WebGPU par `tools/iwer/` (licence MIT). |
| [`../vendor/three-r187-webgpu/`](../vendor/three-r187-webgpu/) | three.js r187, distribution WebGPU reconstruite par `tools/three-webgpu/`, sans backend WebGL ni repli (licence MIT). |

**Tests.** `tests/unit/webgpu-only.test.mjs` (aucun chemin WebGL dans `src/`, hors bibliothèques tierces), `tests/unit/events.test.mjs`, `tests/unit/pwa.test.mjs`, `tests/unit/migration-mjs.test.mjs` ; parcours complets dans `tests/run-tests.mjs`.

Vue d'ensemble : [guide du code](../docs/guide-du-code.md) et [architecture](../docs/architecture.md). Auteurs et assistance : en-têtes `@responsable` de chaque fonction et [ATTRIBUTION.md](../ATTRIBUTION.md).
