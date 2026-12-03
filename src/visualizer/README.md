# Visualiseur de match (extension IA)

Extension du tableau AR. Le visualiseur lit les extraits publiés dans le catalogue ou une vidéo
analysée sur le serveur Python local. Le match M7 de SoccerTrack v2 est la démonstration de référence.
Le jeu synthétique sert aux tests. [Galerie, droits et validation](../../docs/visualiseur/visualiseur-galerie.md)

**Commencer par** [`visualizer-main.mjs`](visualizer-main.mjs).

**Comment les modules s'articulent.** `visualizer.html` charge `visualizer-main.mjs`, qui choisit une source (`static-source.mjs` pour `demo/`, `local-source.mjs` et `api-client.mjs` pour le serveur local), lit le suivi (`tracking-store.mjs`, `paged-tracking-store.mjs`) et l'affiche sur la vidéo (`video-annotations.mjs`) et dans le terrain 3D (`overlay-pitch.mjs`).

Le sélecteur **Matchs** et les vignettes utilisent le catalogue. Un changement annule les requêtes en
cours et prépare le manifeste et le premier segment du nouvel extrait avant d’y attacher la vidéo.
La lecture commence à zéro en pause, avec la sélection précédente effacée et le point de vue du
terrain conservé. Le panneau 3D reste opérationnel dans le même moteur WebGPU, qui retrouve les
couleurs du match actif. Les autres segments arrivent à la demande. En cas d’échec, **Réessayer le
match** et le sélecteur restent accessibles.

La vidéo reste au premier plan. Le terrain 3D WebGPU est placé à côté ou en dessous selon la largeur
d’écran et le format source. La barre du terrain donne accès à l’incrustation, à la réduction et au
menu des autres commandes, dont le verrouillage et le placement automatique. Le visualiseur signale
les images non calibrées et masque leurs positions et mesures. Les moments clés ouvrent une
image, une preuve et le tracé de la même période. L'analyse locale demande son rapport après la
fin de la publication des segments. [Moments, rejeu et validation](../../docs/visualiseur/visualiseur-moments.md)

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
| [`tactical-report.mjs`](tactical-report.mjs) | Contrôle du rapport horodaté et des conditions d'affichage. |
| [`tactical-overlay.mjs`](tactical-overlay.mjs) | Comparaison avant et après, flèche collective et surbrillance. |
| [`overlay-frame.mjs`](overlay-frame.mjs) | Déplacement, redimensionnement, réduction et verrouillage du panneau 3D. |
| [`auto-placement.mjs`](auto-placement.mjs) | Placement automatique quand le panneau 3D est incrusté. |
| [`video-annotations.mjs`](video-annotations.mjs) | Annotations dessinées sur la vidéo (boîtes, identifiants, équipes). |
| [`demo-gallery.mjs`](demo-gallery.mjs) | Vignettes défilantes, navigation circulaire, verdicts et masquage d'une calibration rejetée. |
| [`analytics.mjs`](analytics.mjs) | Indicateurs tactiques estimés à partir des positions projetées. |
| [`format.mjs`](format.mjs) | Mise en forme des valeurs affichées (durées, distances, vitesses). |

**Tests.** Les tests unitaires couvrent les sources, les segments, le rendu et les états du catalogue.
Les parcours Chrome vérifient la navigation et les changements de match, y compris avec des requêtes
retardées. [Navigation dans la galerie](../../tests/visualizer-gallery-tests.mjs) · [Changement de match](../../tests/visualizer-switching-tests.mjs)

Vue d'ensemble : [guide du code](../../docs/guide-du-code.md) et [architecture](../../docs/architecture.md). Auteurs et assistance : en-têtes `@responsable` de chaque fonction et [ATTRIBUTION.md](../../ATTRIBUTION.md).
