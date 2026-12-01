# Animation

Séquence animée image clé par image clé, et déplacement des joueurs lors d'un changement de formation.

**Commencer par** [`tactical-sequence.mjs`](tactical-sequence.mjs).

**Comment les modules s'articulent.** `tactical-sequence.mjs` garde les images clés (ajoutées par des commandes de `src/tactics/commands.mjs`) ; `sequence-player.mjs` les joue en interpolant les places montrées par `src/renderer/tactical-view.mjs`, sans toucher au tableau ; `formation-transition.mjs` anime le passage d'une formation à l'autre.

| Module | Rôle |
| --- | --- |
| [`tactical-sequence.mjs`](tactical-sequence.mjs) | Images clés de la séquence animée (sujet Observer), 12 au plus. |
| [`sequence-player.mjs`](sequence-player.mjs) | Lecture de la séquence : interpolation, pause, vitesse, arrêt à tout changement. |
| [`formation-transition.mjs`](formation-transition.mjs) | Places cibles d'une formation et déplacement des joueurs, image par image. |
| [`player-warmup.mjs`](player-warmup.mjs) | Échauffement du joueur sélectionné : saut balistique, flexion, étirement, respiration ; sans three.js. |

**Tests.** unitaires `sequence`, `formation-transition`, `phases`, `player-animation` ; lecture vérifiée dans Chrome et en AR émulée (`tests/run-tests.mjs`).

Vue d'ensemble : [guide du code](../../docs/guide-du-code.md) et [architecture](../../docs/architecture.md). Auteurs et assistance : en-têtes `@responsable` de chaque fonction et [ATTRIBUTION.md](../../ATTRIBUTION.md).
