# Visualiseur de match (extension IA)

Extension du tableau AR. Le visualiseur lit l’extrait de 29,04 s du match M7 de SoccerTrack v2
et ses résultats d’analyse, ou une vidéo analysée sur le serveur Python local. Le jeu synthétique sert
aux tests. [Extrait SoccerTrack, droits et validation](../../docs/visualiseur/visualiseur-reference-soccertrack.md)

**Commencer par** [`visualizer-main.mjs`](visualizer-main.mjs).

**Comment les modules s'articulent.** `visualizer.html` charge `visualizer-main.mjs`, qui choisit une source (`static-source.mjs` pour `demo/`, `local-source.mjs` et `api-client.mjs` pour le serveur local), lit le suivi (`tracking-store.mjs`, `paged-tracking-store.mjs`) et l'affiche sur la vidéo (`video-annotations.mjs`) et dans le terrain 3D (`overlay-pitch.mjs`).

La vidéo reste au premier plan. Le terrain 3D WebGPU est placé à côté ou en dessous selon la largeur
d’écran et le format source. La barre du terrain donne accès à l’incrustation, à la réduction et au
menu des autres commandes, dont le verrouillage et le placement automatique. Le visualiseur signale
les images non calibrées et masque leurs positions et mesures.

Après une perte de périphérique WebGPU, le visualiseur tente une restauration automatique par page.
La vidéo, son instant, les annotations et la sélection restent disponibles. Si la restauration
échoue ou dépasse dix secondes, **Réessayer le rendu 3D** permet de relancer le terrain. Une
initialisation terminée trop tard est libérée. Deux demandes natives peuvent rester en attente au
maximum.

| Module | Rôle |
| --- | --- |
| [`visualizer-main.mjs`](visualizer-main.mjs) | Point d'entrée du visualiseur (`visualizer.html`) : vidéo, terrain 3D, sources, galerie, qualité. |
| [`static-source.mjs`](static-source.mjs) | Source « démonstration » : exports statiques de `demo/`, vérifiés à la lecture. |
| [`local-source.mjs`](local-source.mjs) | Source « analyse locale » : vidéo de l'utilisateur, analysée par le serveur Python de la machine. |
| [`api-client.mjs`](api-client.mjs) | Client de l'API du serveur d'analyse (`analysis/football_analysis/server.py`). |
| [`tracking-store.mjs`](tracking-store.mjs) | Données de suivi en mémoire, interpolation à un instant de la vidéo. |
| [`paged-tracking-store.mjs`](paged-tracking-store.mjs) | Lecture horodatée des longues analyses, segment par segment. |
| [`overlay-pitch.mjs`](overlay-pitch.mjs) | Terrain 3D WebGPU synchronisé à la vidéo. |
| [`overlay-frame.mjs`](overlay-frame.mjs) | Déplacement, redimensionnement, réduction et verrouillage du panneau 3D. |
| [`auto-placement.mjs`](auto-placement.mjs) | Placement automatique quand le panneau 3D est incrusté. |
| [`video-annotations.mjs`](video-annotations.mjs) | Annotations dessinées sur la vidéo (boîtes, identifiants, équipes). |
| [`demo-gallery.mjs`](demo-gallery.mjs) | Galerie des démonstrations, verdicts de contrôle et masquage d'une calibration rejetée. |
| [`analytics.mjs`](analytics.mjs) | Indicateurs tactiques estimés à partir des positions projetées. |
| [`format.mjs`](format.mjs) | Mise en forme des valeurs affichées (durées, distances, vitesses). |

**Tests.** unitaires `visualizer`, `visualizer-sources`, `paged-tracking`, `theme-gallery` ; navigateur : `tests/visualizer-*.mjs` ; serveur : `analysis/tests/`.

Vue d'ensemble : [guide du code](../../docs/guide-du-code.md) et [architecture](../../docs/architecture.md). Auteurs et assistance : en-têtes `@responsable` de chaque fonction et [ATTRIBUTION.md](../../ATTRIBUTION.md).
