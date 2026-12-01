# Rendu WebGPU et scène 3D

Moteur WebGPU sans repli WebGL, scène, boucle de rendu, terrain, joueurs, ballon et couches 3D qui suivent le tableau tactique.

**Commencer par** [`webgpu.mjs`](webgpu.mjs).

**Comment les modules s'articulent.** `scene.mjs` crée le moteur (`webgpu.mjs`) et la caméra ; `render-loop.mjs` dessine chaque image, en 3D comme en AR ; `tactical-view.mjs` observe `src/tactics/tactics-board.mjs` et met à jour joueurs (`players.mjs`, `player-model.mjs`), ballon et flèches (`tactical-arrows.mjs`) ; les couches (`*-layer.mjs`) observent aussi le tableau.

| Module | Rôle |
| --- | --- |
| [`webgpu.mjs`](webgpu.mjs) | Moteur de rendu **WebGPU sans repli WebGL** (`WebGpuOnlyRenderer`) et causes d'échec affichées. |
| [`scene.mjs`](scene.mjs) | Scène de la vue 3D : moteur, caméra, lumières, contrôles d'orbite, cadrage autour des commandes. |
| [`render-loop.mjs`](render-loop.mjs) | Boucle de rendu commune à la vue 3D et à la session AR, tâches avant et après chaque image. |
| [`render-suspension.mjs`](render-suspension.mjs) | Rendu suspendu quand l'onglet est masqué, repris sans perte d'état. |
| [`pitch.mjs`](pitch.mjs) | Plateau, gazon et lignes tracées sur un canvas, buts, drapeaux de corner. |
| [`players.mjs`](players.mjs) | Fabrique des joueurs (patron Factory) et maillages instanciés de chaque équipe. |
| [`player-model.mjs`](player-model.mjs) | Géométrie du footballeur 3D, partagée par les 22 joueurs. |
| [`player-rig.mjs`](player-rig.mjs) | Squelette du footballeur : poids de peau de chaque sommet, mise en pose, cinématique inverse des jambes et des bras levés. |
| [`player-figure.mjs`](player-figure.mjs) | Corps articulé d'un joueur, superposé exactement à son pion au repos. |
| [`selected-player-animation.mjs`](selected-player-animation.mjs) | Anime le joueur sélectionné (observateur de l'interaction) : échange du pion et du corps articulé, retour au repos. |
| [`player-appearance-view.mjs`](player-appearance-view.mjs) | Applique coupe, couleur des cheveux et teint aux joueurs en 3D, aperçu compris. |
| [`team.mjs`](team.mjs) | Composition d'une équipe : 11 joueurs placés selon la formation, poste de chaque numéro. |
| [`ball.mjs`](ball.mjs) | Ballon et sa zone de sélection invisible. |
| [`team-kits-view.mjs`](team-kits-view.mjs) | Recolore maillots et pastilles quand l'identité d'une équipe change (Observer). |
| [`point-of-view.mjs`](point-of-view.mjs) | Vue à la première personne du joueur sélectionné, sans toucher au tableau tactique. |
| [`tactical-view.mjs`](tactical-view.mjs) | La scène suit le tableau tactique (Observer) : joueurs, ballon, flèches, anneau de sélection, aperçus. |
| [`tactical-arrows.mjs`](tactical-arrows.mjs) | Flèches de passe et de course en 3D, dans le repère du terrain. |
| [`marking-layer.mjs`](marking-layer.mjs) | Traits de marquage individuel, du défenseur vers l'attaquant. |
| [`offside-layer.mjs`](offside-layer.mjs) | Lignes de hors-jeu en 3D. |
| [`pitch-zones-layer.mjs`](pitch-zones-layer.mjs) | Calques de lecture du terrain : tiers, demi-espaces, couloirs, zone 14. |
| [`zone-layer.mjs`](zone-layer.mjs) | Zones rectangulaires surlignées par l'entraîneur. |

**Tests.** unitaires `webgpu`, `webgpu-only`, `render-loop`, `render-suspension`, `tactical-view`, `team-meshes`, `point-of-view`, `marking`, `offside`, `pitch-zones`, `zones` ; rendu réel vérifié dans Chrome par `tests/run-tests.mjs`.

Vue d'ensemble : [guide du code](../../docs/guide-du-code.md) et [architecture](../../docs/architecture.md). Auteurs et assistance : en-têtes `@responsable` de chaque fonction et [ATTRIBUTION.md](../../ATTRIBUTION.md).
