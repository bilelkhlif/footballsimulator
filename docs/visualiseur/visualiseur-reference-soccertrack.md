# Visualiseur · Extrait réel de référence SoccerTrack M7

Le paquet statique ouvre les 29,04 premières secondes du clip MOT de SoccerTrack v2, match universitaire M7 (128057). La caméra panoramique fixe montre les deux équipes, les gardiens, les officiels et les marquages pendant le coup d’envoi et la suite du jeu. Le compteur donne le temps de l’extrait. Le terrain WebGPU se place à côté de la vidéo quand l’espace le permet et sous le panorama sur les autres écrans.

La vidéo et les annotations de référence sont sous CC BY 4.0. Les auteurs sont Atom Scott, Ikuma Uchida, Kento Kuroda, Yufi Kim et Keisuke Fujii. L’extrait est sans audio et son premier instant est ramené à zéro, sans réencodage ni modification des pixels. Les empreintes, les sources exactes et les commandes FFmpeg sont données dans la [notice de l’extrait](../../demo/matches/soccertrack-m7/SOURCE.md).

## Choix de l’extrait

Les [six extraits réels précédents](visualiseur-demos-reelles.md) sont conservés pour les tests et la traçabilité. Altınordu est le seul dont les lignes projetées avaient passé le contrôle visuel simplifié. Ses maillots étaient mal séparés et des non-joueurs se retrouvaient sur le terrain. Sur les cinq autres, le contrôle a rejeté la calibration. Le choix de M7 apporte un plan fixe sans coupure, deux kits distincts et des annotations de référence redistribuables. Les anciens clips et les fixtures synthétiques restent hors du paquet Pages.

## Détection, suivi et projection

Les trois modèles Roboflow et le snapshot SigLIP restent épinglés par le [verrou](../../analysis/models.lock.json). Aucune nouvelle famille de poids ni dépendance d’inférence ne rejoint le site. Le script hors ligne découpe le panorama en trois zones chevauchantes, puis remet les boîtes dans les coordonnées de la vidéo et utilise la même suppression des doublons. Le pipeline existant traite le suivi, les réapparitions et les équipes. Les annotations SoccerTrack restent des références de contrôle et n’alimentent ni le détecteur ni le suivi.

Une correction hors ligne propre à M7 relit les pixels du torse des trajectoires, avec la palette visible sur les images pilotes. Elle distingue le gardien rouge et les officiels en noir ou en rose quand la couleur et la zone sont concordantes. Elle retire les étiquettes d’équipe de ces officiels. Les quatre trajectoires concernées gardent leurs boîtes, identifiants et positions. Cette règle n’est pas un modèle général de reconnaissance des rôles.

Sur six images pilotes (indices 40, 132, 270, 370, 524, 698), la détection plein cadre et la détection par zones apparient chacune 117 des 132 joueurs MOT. Le nombre de détections de joueurs non appariées baisse de 15 à 6. Le pilote mesure 1,28 s et 332 Mio GPU alloués par PyTorch en plein cadre, 7,90 s et 430 Mio avec découpage, une fois les modèles chargés. La comparaison finale des personnes utilise d’autres images.

La correction de l’objectif utilise les paramètres publiés de la caméra, initialement ajustés sur l’ensemble des repères. Une homographie sur 48 repères convertit le panorama rectifié vers le plan du terrain. Une correction résiduelle par spline de plaque mince est ajustée sur les mêmes points. Les 17 autres repères servent à choisir la correction et à mesurer son effet. Le contrôle indépendant GSR compare ensuite les positions des joueurs, sans ajuster la caméra sur leurs données. Chaque image analysée est vérifiée par des zones fixes de l’image. Une coupure ou un déplacement apparent de la caméra fait retirer la projection, avec un avis dans le Visualiseur. Les boîtes, identifiants et horodatages produits par le suivi gardent leur origine.

## Résultats sur des images réelles

Les positions GSR et les boîtes MOT proviennent du jeu de données. Les officiels et les ballons visibles sur un sous-ensemble ont été annotés par l’assistant à partir des images brutes, sans résultats du pipeline affichés. L’équipe n’a pas encore relu ces repères. Les étiquettes GSR et MOT ont été rapprochées par correspondance de leurs trajectoires, avec un écart médian par identité entre 7,60 et 37,67 pixels. Cette association n’est pas une mesure physique.

| Mesure | Protocole et résultat |
|---|---|
| Personnes | 25 images, pieds appariés à moins de 32 px dans le panorama 4096 × 1080. 464 appariements, 35 détections non appariées et 111 manquantes. Précision **92,99 %**, rappel **80,70 %**. Sur les 13 images où des officiels ont aussi été relevés, **95,92 %** et **75,56 %**. Les personnes hors du périmètre des annotations peuvent être comptées comme détections non appariées. |
| Maillots des joueurs de champ | **401 corrects, 2 erreurs, 1 inconnu** sur 404 joueurs de champ appariés. |
| Rôles | Gardiens : **23 → 47 correctement étiquetés** sur 47 appariés (50 relevés). Officiels : **0 → 13 correctement étiquetés** sur 13 appariés (25 relevés). Les 12 autres apparitions d’officiels restent manquantes. |
| Identités | **22 échanges** sur 6 831 transitions entre observations consécutives appariées. Le suivi couvre 6 994 des 7 986 observations MOT sur les 363 images. Les coupures de trajectoire en cas d’occlusion restent visibles. |
| Ballon | **2 sur 8** observations visuelles appariées. Des candidats sont détectés sur 60 des 363 images. Les images avec ballon ambigu ne sont pas des négatifs vérifiés. Le ballon reste sur la vidéo, sa position 3D serait indéterminée. |
| Repères de calibration | Homographie après correction optique, écart médian/p90 de **9,83 / 17,64 px** en image. Correction sélectionnée, **5,59 / 8,31 px** sur les mêmes 17 repères. |
| Positions estimées des joueurs | Écart au GSR sur observations appariées, médian/p90 de **8,75 / 13,66 m** avant correction (450 observations) et **1,03 / 2,15 m** après (451 observations). Contrôle complémentaire sur les pieds GSR, p90 de **4,70 m** et p99 de **12,00 m**. La précision baisse sur des points difficiles et dépend aussi des annotations GSR. |
| Images et temps | **363 acceptées, 0 refusée**. Écart maximal des temps exportés par rapport à l’index source : **0 ms**. Vidéo à 25 images/s, analyse à 12,5 images/s. Sur cinq déplacements testés dans Chrome, le temps de l’image présentée et celui du suivi correspondaient à 0,00 s près. |
| Traitement | RTX 2050, **516,05 s** d’analyse, dont 429,99 s pour les images et 83,94 s pour les équipes. Pic PyTorch **626 Mio** et mémoire vive **2 765 Mio**, hors mémoire GPU réservée par le bureau ou le pilote. |

Les numéros affichés sont des identifiants de suivi. Les positions sont des estimations sur un plan, avec des erreurs sous occlusion et dans certaines zones. Les vitesses, distances, possession et trajectoire 3D du ballon restent désactivées pour cet extrait. Les pions du terrain marquent les positions utilisables, avec les mêmes couleurs que les annotations vidéo.

## Preuves visuelles

![Captures de la vidéo annotée et du terrain WebGPU au même instant, à 24,96 secondes](../images/visualiseur/reference-soccertrack-webgpu.jpg)

Le joueur sélectionné est entouré en jaune sur les deux captures du Visualiseur. Les images côte à côte ont été prises au même instant. Le panorama préfère une disposition verticale dans l’application afin de garder la vidéo large.

[Image source avec les marques des officiels et du ballon](../images/visualiseur/reference-soccertrack-revue.jpg) · [Lignes du terrain reprojetées sur l’image à 22,32 s](../images/visualiseur/reference-soccertrack-calibration.jpg). Images de SoccerTrack v2, CC BY 4.0.

Les captures du paquet Pages à 24,96 s montrent le terrain dans sa zone séparée et la vidéo en
pleine largeur. En incrustation, le menu regroupe les commandes secondaires. Les tests Chrome
vérifient la navigation au clavier, le retour du focus après fermeture ou réduction et les
cibles tactiles de 44 px.

[Ordinateur 1 440 × 960](../images/visualiseur/reference-soccertrack-desktop.png) ·
[Tablette 834 × 1 112](../images/visualiseur/reference-soccertrack-tablette.png) ·
[Téléphone 390 × 844](../images/visualiseur/reference-soccertrack-mobile.png) ·
[Menu en incrustation sur téléphone](../images/visualiseur/reference-soccertrack-menu-mobile.png)

## Rejouer la préparation

Prérequis décrits dans [analysis/README.md](../../analysis/README.md). Depuis la racine, affecter `$out` à un dossier de travail existant. Les annotations M7 pour reproduire les mesures se trouvent dans le dépôt, hors du paquet Pages. Les sources et les empreintes sont dans la [notice](../../demo/matches/soccertrack-m7/SOURCE.md).

```powershell
$env:PYTHONPATH = "analysis"
$video = "demo/matches/soccertrack-m7/video.mp4"
$labels = "analysis/validation/soccertrack-m7"
python -m validation.analyse_panorama "$video" "$out/m7.sqlite" --models analysis/data/models
python -m validation.export_soccertrack_demo "$out/m7.sqlite" "$video" "$out/raw"
python -m validation.soccertrack_calibration "$out/raw" "$out/calibre" --keypoints "$labels-annotations-keypoints.json" --intrinsics "$labels-camera-intrinsics.npz" --gsr "$labels-annotations-gsr.json" --evidence "$out/calibration.json"
python -m validation.soccertrack_roles "$out/calibre" "$out/reference"
python -m validation.soccertrack_reference_set "$labels-annotations-mot.csv" "$labels-annotations-gsr.json" "$labels-annotations-observer.json" "$out/review.json"
python -m validation.score_reference_demo "$video" "$out/raw" "$out/review.json" --teams white blue --radius 32 --ball-radius 20
python -m validation.score_reference_demo "$video" "$out/reference" "$out/review.json" --teams white blue --radius 32 --ball-radius 20
python -m football_analysis verify-export "$out/reference"
```

[Marques de revue des images](../../analysis/validation/soccertrack-m7-annotations-observer.json) · [Script de comparaison](../../analysis/validation/score_reference_demo.py) · [Jeu de données et licence](https://atomscott.github.io/SoccerTrack-v2/).

L’empreinte de la recette dans le manifeste désigne les octets réellement exécutés. La recette dans ce dépôt diffère par le retrait d’une ligne vide finale uniquement. Ajouter un saut de ligne LF au fichier reproduit l’empreinte du passage GPU.
