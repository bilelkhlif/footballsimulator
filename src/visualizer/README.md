# Visualiseur de match (extension IA)

Extension distincte du tableau AR : vidéo de match et terrain 3D synchronisés, d'après des démonstrations publiées ou une analyse locale par le serveur Python (`analysis/`).

**Commencer par** [`visualizer-main.mjs`](visualizer-main.mjs).

**Comment les modules s'articulent.** `visualizer.html` charge `visualizer-main.mjs`, qui choisit une source (`static-source.mjs` pour `demo/`, `local-source.mjs` et `api-client.mjs` pour le serveur local), lit le suivi (`tracking-store.mjs`, `paged-tracking-store.mjs`) et l'affiche sur la vidéo (`video-annotations.mjs`) et dans le terrain 3D (`overlay-pitch.mjs`).

| Module | Rôle |
| --- | --- |
| [`visualizer-main.mjs`](visualizer-main.mjs) | Point d'entrée du visualiseur (`visualizer.html`) : vidéo, terrain 3D, sources, galerie, qualité. |
| [`static-source.mjs`](static-source.mjs) | Source « démonstration » : exports statiques de `demo/`, vérifiés à la lecture. |
| [`local-source.mjs`](local-source.mjs) | Source « analyse locale » : vidéo de l'utilisateur, analysée par le serveur Python de la machine. |
| [`api-client.mjs`](api-client.mjs) | Client de l'API du serveur d'analyse (`analysis/football_analysis/server.py`). |
| [`tracking-store.mjs`](tracking-store.mjs) | Données de suivi en mémoire, interpolation à un instant de la vidéo. |
| [`paged-tracking-store.mjs`](paged-tracking-store.mjs) | Lecture horodatée des longues analyses, segment par segment. |
| [`overlay-pitch.mjs`](overlay-pitch.mjs) | Terrain 3D WebGPU synchronisé à la vidéo. |
| [`overlay-frame.mjs`](overlay-frame.mjs) | Panneau flottant du terrain 3D, posé sur la vidéo. |
| [`auto-placement.mjs`](auto-placement.mjs) | Placement automatique du panneau 3D dans la vidéo. |
| [`video-annotations.mjs`](video-annotations.mjs) | Annotations dessinées sur la vidéo (boîtes, identifiants, équipes). |
| [`demo-gallery.mjs`](demo-gallery.mjs) | Galerie des démonstrations, verdicts de contrôle et masquage d'une calibration rejetée. |
| [`analytics.mjs`](analytics.mjs) | Mesures tactiques simples sur les positions mesurées d'un joueur. |
| [`format.mjs`](format.mjs) | Mise en forme des valeurs affichées (durées, distances, vitesses). |

**Tests.** unitaires `visualizer`, `visualizer-sources`, `paged-tracking`, `theme-gallery` ; navigateur : `tests/visualizer-*.mjs` ; serveur : `analysis/tests/`.

Vue d'ensemble : [guide du code](../../docs/guide-du-code.md) et [architecture](../../docs/architecture.md). Auteurs et assistance : en-têtes `@responsable` de chaque fonction et [ATTRIBUTION.md](../../ATTRIBUTION.md).
