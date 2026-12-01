# Composants tiers de Football Simulator

Inventaire du paquet de soutenance. Les licences propres au projet sont décrites dans
[LICENSING.md](https://github.com/bilelkhlif/footballsimulator/blob/main/LICENSING.md). Chaque
composant ci-dessous reste sous sa propre licence. Les liens pointent vers les sources officielles.

## Livré dans le site (GitHub Pages)

La démonstration réelle de cette branche utilise un extrait du match universitaire M7 du jeu de
données SoccerTrack v2. L’extrait, l’affiche et la vignette sont fournis sous CC BY 4.0. Le paquet
livre le suivi calculé par Football Simulator avec ses limites documentées. Les fichiers de
référence de l’évaluation restent dans le dépôt source. [Source et modifications du média](demo/matches/soccertrack-m7/SOURCE.md)

Les six clips Wikimedia Commons restent dans le dépôt source comme jeux historiques de validation ;
les notices par clip et leurs licences CC BY-SA 4.0 sont recensées dans [LICENSING.md](LICENSING.md).

| Composant | Version | Licence et titulaire | Emplacement |
| --- | --- | --- | --- |
| Three.js, distribution WebGPU avec `OrbitControls` | r187 | MIT, « Copyright © 2010-2026 three.js authors » | `vendor/three-r187-webgpu/` |
| Earcut, inclus dans Three.js | 3.0.2 | ISC, « Copyright (c) 2024, Mapbox » | `vendor/three-r187-webgpu/LICENSE-earcut` |
| IWER, émulateur WebXR WebGPU | 2.7.0 | MIT, Meta Platforms, Inc. and affiliates | `src/vendor/iwer-webgpu/` |
| gl-matrix, inclus dans IWER | 3.4.4 | MIT, Brandon Jones et Colin MacKenzie IV | `src/vendor/iwer-webgpu/LICENSE-gl-matrix.txt` |

IWER s’active avec `?iwer` et sert à l’émulation sur PC. Le code peut être chargé hors ligne depuis
la coquille. Playwright 1.64.1 (Apache-2.0) est réservé aux tests du dépôt.

## Installé séparément : serveur d'analyse facultatif

Le projet ne redistribue aucun paquet Python. L'utilisateur les installe depuis PyPI et l'index de
PyTorch, selon [analysis/requirements.txt](https://github.com/bilelkhlif/footballsimulator/blob/main/analysis/requirements.txt).
Les principaux :

| Composant | Version | Licence |
| --- | --- | --- |
| [Ultralytics](https://github.com/ultralytics/ultralytics/blob/v8.4.215/LICENSE), avec ultralytics-thop et ultralytics-platform | 8.4.215 | AGPL-3.0 |
| [PyTorch](https://github.com/pytorch/pytorch/blob/v2.14.1/LICENSE) et torchvision | 2.14.1, 0.29.1 | BSD-3-Clause (avec les notices de leurs composants) |
| [Roboflow Sports](https://github.com/roboflow/sports/blob/42c80c06b6b65a7f89455b89fe31cdf4c38ba227/LICENSE) (`sports`) | commit `42c80c0` | MIT |
| supervision, trackers (ByteTrack), PySceneDetect | 0.31.7, 2.7.0, 0.7.3 | MIT, Apache-2.0, BSD-3-Clause |
| transformers, OpenCV, scikit-learn, umap-learn, NumPy | 5.13.0, 4.14.0.94, 1.6.1, 0.6.0, 2.4.6 | Apache-2.0, Apache-2.0, BSD-3-Clause, BSD-3-Clause, BSD-3-Clause |
| gdown | 5.2.2 | MIT |

L'inventaire des 88 paquets de l'environnement validé, dépendances transitives comprises, est dans
[docs/visualiseur/inventaire-licences-python.md](https://github.com/bilelkhlif/footballsimulator/blob/main/docs/visualiseur/inventaire-licences-python.md).
Aucune licence incompatible avec l'AGPL-3.0, propriétaire ou non commerciale n'y figure. Les codecs
FFmpeg embarqués par `opencv-python` et `av` sont sous LGPL.

## Modèles : jamais distribués par le projet

Chaque utilisateur les télécharge depuis la source officielle avec
`python -m football_analysis models --download`. Leurs octets sont vérifiés contre
[analysis/models.lock.json](https://github.com/bilelkhlif/footballsimulator/blob/main/analysis/models.lock.json).

| Modèle | Source | Droits établis | Décision |
| --- | --- | --- | --- |
| `football-player-detection.pt`, `football-ball-detection.pt`, `football-pitch-detection.pt` | Liens Google Drive de [`setup.sh`](https://github.com/roboflow/sports/blob/42c80c06b6b65a7f89455b89fe31cdf4c38ba227/examples/soccer/setup.sh) de Roboflow Sports | Roboflow ne publie aucune licence pour ces poids ; le MIT du dépôt couvre son code. Selon [Ultralytics](https://www.ultralytics.com/license), les modèles entraînés avec son logiciel relèvent de l'AGPL-3.0 par défaut. Les licences de leurs jeux d'entraînement (Roboflow Universe) n'ont pas pu être lues : pages refusées (HTTP 403) | Non redistribués ; téléchargement par l'utilisateur, empreinte vérifiée |
| SigLIP base, `google/siglip-base-patch16-224`, révision `7fd15f0` | Hugging Face | Apache-2.0, déclaré dans la fiche du modèle | Modèle par défaut des équipes ; non redistribué |
| CLIP ViT-L/14, `openai/clip-vit-large-patch14`, révision `32bd642` | Hugging Face | Fiche sans licence ; elle déclare « Any deployed use case of the model […] is currently out of scope » | Réservé à la recherche (`--teams clip`), jamais par défaut ni dans la démo |

## Données

- **SoccerTrack v2**. Vidéo et données de référence du match M7, par Atom Scott, Ikuma Uchida, Kento Kuroda, Yufi Kim et Keisuke Fujii. La licence CC BY 4.0 couvre les vidéos et les annotations du jeu de données. Le visualiseur affiche l’extrait adapté et les sorties de son propre pipeline. [Licence des données](https://github.com/AtomScott/SoccerTrack-v2/blob/a752d294df2a0e816e827b70f284980698f5a50e/LICENSE-DATA)
- **Fixtures de test synthétiques**. Les vidéos et trajectoires générées par le code du projet restent disponibles pour les régressions.
- **Archives des essais réels**. Les six vidéos de spectateurs restent dans le dépôt source sous CC BY-SA 4.0. [Inventaire par média](LICENSING.md)
- **Logo de SUP'COM** (`docs/academic/presentation/`) : propriété de SUP'COM.
