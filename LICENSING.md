# Licences de Football Simulator

Le dépôt rassemble le code du visualiseur, l’application académique et des contenus tiers. La correspondance exacte, fichier par
fichier, est dans [REUSE.toml](REUSE.toml) : `reuse lint` la vérifie (spécification REUSE 3.3).
Les textes des licences sont dans [LICENSES/](LICENSES/).

| Ensemble | Licence | Titulaire des droits |
| --- | --- | --- |
| **Visualiseur de match et serveur d'analyse par IA** : `analysis/`, `src/visualizer/`, `visualizer.html`, `demo/`, leurs tests et leur documentation | [GNU AGPL-3.0-only](LICENSES/AGPL-3.0-only.txt) | Bilel Khlif, 2026 |
| **SoccerTrack v2, match M7** — extrait vidéo, affiche, vignette, annotations de référence et captures dérivées | [CC BY 4.0](LICENSES/CC-BY-4.0.txt) | Atom Scott, Ikuma Uchida, Kento Kuroda, Yufi Kim et Keisuke Fujii. Adaptations préparées pour Football Simulator |
| **Application académique** en sept espaces, PWA, AR et documents de l'équipe : tous les autres fichiers | Aucune licence pour l'instant : [tous droits réservés](LICENSES/LicenseRef-Equipe-Droits-Reserves.txt), en attente de l'accord des coauteurs | Équipe : Iyed Rachdi, Bilel Khlif, Ghassen Dalleji |
| **Three.js r187 WebGPU**, `vendor/three-r187-webgpu/` | [MIT](vendor/three-r187-webgpu/LICENSE) | Auteurs de Three.js |
| **Earcut 3.0.2**, inclus dans Three.js | [ISC](LICENSES/ISC.txt) | Mapbox, 2024 |
| **IWER 2.7.0 WebGPU et gl-matrix 3.4.4**, `src/vendor/iwer-webgpu/` | MIT ([IWER](src/vendor/iwer-webgpu/LICENSE-IWER.txt), [gl-matrix](src/vendor/iwer-webgpu/LICENSE-gl-matrix.txt)) | Meta Platforms, Inc. and affiliates, Brandon Jones et Colin MacKenzie IV |

Les composants installés à part (Ultralytics, PyTorch et les autres paquets Python) et les modèles
téléchargés par l'utilisateur ne sont pas dans le dépôt. Ils sont inventoriés dans
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

**Exception médias réels.** Les six vidéos réelles des essais historiques, leurs affiches et leurs vignettes
restent dans le dépôt source sous **CC BY-SA 4.0**, la licence choisie par les spectateurs qui les ont filmées :
France–Allemagne 2018 de Like tears in rain ([notice](demo/matches/france-allemagne-2018/SOURCE.md)),
Brésil–Afrique du Sud 2016 de Rodrigogomesonetwo ([notice](demo/matches/bresil-afrique-du-sud-2016/SOURCE.md)),
et quatre vidéos de 𐰇𐱅𐰚𐰤 : Samsunspor–Altınordu 2023 ([notice](demo/matches/samsunspor-altinordu-2023/SOURCE.md)),
Samsunspor–Trabzonspor 2025 ([notice](demo/matches/samsunspor-trabzonspor-2025/SOURCE.md)),
Samsunspor–Rizespor 2024 ([notice](demo/matches/samsunspor-rizespor-2024/SOURCE.md)) et
Samsunspor–Fenerbahçe 2025 ([notice](demo/matches/samsunspor-fenerbahce-2025/SOURCE.md)).
Les captures historiques du visualiseur de `docs/images/glass/` montrent des images de ces vidéos : elles suivent la
même licence. Rien de cela n'est relicencié sous AGPL. La correspondance REUSE les distingue du code ; le
texte CC est dans `LICENSES/CC-BY-SA-4.0.txt`.

**Démonstration réelle de référence.** Le paquet du visualiseur de cette branche utilise l’extrait du
match universitaire M7 de SoccerTrack v2. La licence des données autorise la redistribution et
l’adaptation avec attribution. Le texte CC BY 4.0 et la notice qui détaille le crédit, les modifications
et les empreintes accompagnent le fichier vidéo. Les médias synthétiques sont des fixtures de test.
[Notice du match M7](demo/matches/soccertrack-m7/SOURCE.md) · [Licence des données](https://github.com/AtomScott/SoccerTrack-v2/blob/a752d294df2a0e816e827b70f284980698f5a50e/LICENSE-DATA)

## Pourquoi l'AGPL-3.0 pour l'IA

Le serveur d'analyse importe Ultralytics, publié sous AGPL-3.0. Sa
[page de licence](https://www.ultralytics.com/license), consultée le 25 novembre 2026, propose deux
voies :

- la voie libre, « open-sourcing your entire project under AGPL-3.0 ». Elle cite « Academic research and university coursework » ;
- une licence Enterprise, nécessaire pour utiliser Ultralytics « without open-sourcing your entire project ».

Le projet suit la voie libre. Aucune licence Enterprise n'est donc nécessaire pour cette publication.

Ce que la licence demande ici :

- **Code source.** Le code source complet du visualiseur et du serveur est public dans ce dépôt, avec le texte de la licence et les avis de droits.
- **Interface.** L'interface du visualiseur affiche son avis de licence et le lien vers ce code (section 5 d de l'AGPL).
- **Réseau.** Le serveur indique sa licence et l'adresse de son code dans `/api/health`. S'il était un jour offert à d'autres par le réseau, il devrait proposer le code de sa version exacte à ses utilisateurs (section 13).
- **Modifications.** Elles restent sous AGPL-3.0 et doivent porter la mention de leurs changements.

La version « only » n'accorde rien sous une version future de la licence ; elle reste compatible
avec Ultralytics (AGPL-3.0 et versions ultérieures).

## Pourquoi l'application académique attend

Selon l'historique Git, Bilel Khlif est l'auteur de tous les commits. Mais [ATTRIBUTION.md](ATTRIBUTION.md)
déclare deux choses :

- le cahier des charges est collectif ;
- certains assets (terrain, pions et ballon) sont des créations de l'équipe Football Simulator.

Le rapport final et la présentation sont aussi signés par les trois membres, et la présentation
reprend le logo de SUP'COM. Une licence sur ces fichiers ne peut donc pas être accordée par un seul
coauteur. La demande d'accord est prête : [docs/academic/demande-accord-licence.md](docs/academic/demande-accord-licence.md).

Une fois l'accord écrit d'Iyed Rachdi et de Ghassen Dalleji obtenu, il suffit de remplacer, dans le
premier bloc de `REUSE.toml`, `LicenseRef-Equipe-Droits-Reserves` par `AGPL-3.0-only`. Le texte de la
licence peut alors aussi être copié dans un fichier `LICENSE` à la racine. Ce fichier n'est pas
ajouté avant : GitHub présenterait alors tout le dépôt comme déjà sous AGPL.

Le logo de SUP'COM reste la propriété de SUP'COM, quel que soit l'accord. Les captures d'outils
tiers du rapport d'état de l'art restent soumises aux droits de leurs éditeurs.

## Ce que fait cette licence, et ce qu'elle ne fait pas

- Elle s'applique au code et aux documents du projet listés dans `REUSE.toml`, pas aux composants tiers.
- Elle ne donne aucun droit sur les poids de Roboflow Sports, ni sur SigLIP ou CLIP. Le projet ne les distribue pas ; chacun les télécharge depuis la source officielle ([docs/academic/licences-et-distribution.md](docs/academic/licences-et-distribution.md)).
- Ce document décrit une mise en conformité technique, d'après des sources officielles. Ce n'est pas un avis juridique.
