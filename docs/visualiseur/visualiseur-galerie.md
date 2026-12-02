# Galerie de matchs du Visualiseur

Le sélecteur **Matchs** se trouve au-dessus de la vidéo. Les vignettes sous les commandes donnent
le titre, la durée, le type de séquence et l’état de la vérification. La bordure verte signale le
match sélectionné. Sur téléphone, faites défiler la rangée horizontalement. Les commandes de match
précédent et suivant parcourent le catalogue en boucle lorsqu’il contient plusieurs extraits. Les
cartes s’activent aussi avec Entrée ou Espace. [Ouvrir le Visualiseur](https://bilelkhlif.github.io/footballsimulator/visualizer.html)

## Lecture et changement de match

- Le match choisi s’ouvre en pause à zéro. Lancez **Lecture** pour démarrer. La sélection du joueur,
  ses traces et les anciennes annotations sont effacées. La caméra et les réglages du panneau du
  terrain sont conservés. Le terrain peut rester séparé ou en incrustation, être déplacé, tourné,
  zoomé, verrouillé, réduit et rouvert.
- À chaque changement, le lecteur arrête la vidéo précédente et annule ses requêtes encore en cours.
  Le nouvel extrait s’ouvre après chargement de son manifeste et de sa première fenêtre de suivi.
  Les annotations reprennent à la première image de la nouvelle vidéo et utilisent l’horodatage des
  images présentées, y compris après un déplacement dans le temps ou un changement de vitesse.
- **Réessayer le match** relance un extrait après une erreur de chargement. Le sélecteur reste
  disponible pour en ouvrir un autre. Après une perte du périphérique WebGPU, le terrain tente une
  restauration et propose **Réessayer le rendu 3D** si nécessaire. La vidéo garde alors son instant
  et la sélection du match. [Code du Visualiseur](../../src/visualizer/README.md)
- Dépliez **Source et licence de la vidéo**, **Qualité de l’analyse** ou **Limites** pour consulter
  les références et les mesures du match ouvert.

Le mode **Analyser ma vidéo** reste disponible pour les fichiers personnels. Le traitement, les
poids des modèles et les tâches d’analyse résident sur le serveur Python de l’utilisateur.
[Installation et analyse locales](../../analysis/README.md)

## Admission d’un extrait

La revue porte sur un extrait et sa caméra. Elle commence par vérifier la source, les auteurs,
les droits de redistribution et d’adaptation et l’alignement des annotations avec la vidéo source.
Les empreintes du lot relient la vidéo, le manifeste et les segments de suivi à la révision examinée.
L’affiche et la vignette proviennent de l’extrait. [Registre des droits](../../demo/media-licenses.json)

Le pipeline produit séparément les détections de personnes, leur suivi, leurs équipes et la projection
de leurs positions. Chaque caméra reçoit son propre ajustement. Le protocole indique les images
et les repères utilisés pour l’ajustement, le choix du modèle et les mesures finales. Il constate
aussi les réutilisations entre ces étapes. Les références indépendantes des joueurs servent à
mesurer les écarts, sans alimenter leurs détections ou trajectoires dans la vidéo affichée.
[Protocole de l’extrait M7](visualiseur-reference-soccertrack.md)

Les mesures sont données par match. Elles comprennent la précision et le rappel de détection, les
erreurs d’équipe, les changements d’identifiant et la continuité, l’erreur de reprojection et le
nombre d’images calibrées ou rejetées. La comparaison des positions se fait contre les annotations
de référence disponibles. La lecture et les recherches sont vérifiées dans Chrome, avec le temps
de l’image présentée et le temps du suivi affiché. Le coût de traitement et le pic de mémoire GPU
sont consignés avec le matériel utilisé.

Une image dont la calibration est rejetée conserve ses annotations vidéo. Les positions associées
sont masquées sur le terrain. Les vitesses, distances, possession et positions 3D du ballon restent
indisponibles lorsque leur précision n’a pas été démontrée. La qualité mesurée sur un extrait ne
se transfère pas aux autres.

## Décisions par extrait

| Extrait | Décision et observations |
| --- | --- |
| SoccerTrack v2 M7 (`128057`), 29,04 s | Référence du catalogue, sous CC BY 4.0. Précision/rappel de détection de 92,99 % et 80,70 % sur 25 images. Positions contre GSR sur 451 appariements, médiane de 1,03 m et 90e centile de 2,15 m. [Droits et empreintes](../../demo/matches/soccertrack-m7/SOURCE.md) · [Mesures et limites](visualiseur-reference-soccertrack.md) |
| SoccerTrack v2 M1 (`117092`), 30 s | Hors catalogue. Nuit, marquages peu lisibles, précision/rappel de 91,88 % et 72,00 % sur 25 images MOT. 18 changements d’identifiant sur 5 737 transitions. L’erreur de reprojection atteint 47,33 px au 90e centile (3,60 m sur le terrain). Le contrôle du cadre a accepté 375 images, mais cette stabilité ne valide pas la géométrie. L’appariement MOT–GSR reste trop éloigné pour mesurer la position. [Limite du raccord de la caméra, relevée par les auteurs](https://arxiv.org/html/2508.01802v2#S4.SS2) |
| SoccerTrack v2 M2 (`117093`), 30 s | Remise en touche puis jeu ouvert et attaque, sous CC BY 4.0. Précision/rappel de 90,55 % et 92,36 % sur 25 images MOT. Positions contre GSR sur 507 appariements, médiane de 1,35 m et 90e centile de 2,37 m. [Droits et empreintes](../../demo/matches/soccertrack-m2/SOURCE.md) |
| Six extraits historiques Wikimedia Commons | Conservés pour la recette. Altınordu présente une projection plausible sur les images examinées et un classement des équipes jugé faux. Le contrôle de calibration a rejeté les cinq autres projections. [Revue des archives](visualiseur-demos-reelles.md) |

Pour M1, une recherche de décalage de –800 à +800 images entre les pieds MOT et GSR, sans
prédictions du projet, laisse encore 188 px d’écart moyen au meilleur décalage, et 374 px au
90e centile. L’article SoccerTrack signale également une incompatibilité du raccord central de
cette caméra avec un modèle optique à vue unique. La recette native sur RTX 2050 prend
515,84 s (626 Mio GPU PyTorch). Elle ne sépare pas nettement les maillots du plan de nuit.

Pour les archives, la projection d’Altınordu ne résout ni les faux classements de joueurs
ni l’absence de références indépendantes en mètres. Le coup franc de Fenerbahçe et
celui de Brésil–Afrique du Sud ont des équipes mieux séparées, avec une projection rejetée.
Le même blocage empêche de publier France–Allemagne, Rizespor et Trabzonspor.
TeamTrack et SoccerTrack v1 offrent d’autres vues et des labels. L’alignement des références
sur un clip redistribuable avec des équipes vérifiables reste à établir pour ce projet.
Les droits de la vidéo SoccerNet restent auprès des diffuseurs ou ligues. SkillCorner publie
des trajectoires sans la vidéo correspondante. [TeamTrack](https://github.com/AtomScott/TeamTrack#dataset) ·
[SoccerTrack v1](https://openaccess.thecvf.com/content/CVPR2022W/CVSports/papers/Scott_SoccerTrack_A_Dataset_and_Tracking_Algorithm_for_Soccer_With_Fish-Eye_CVPRW_2022_paper.pdf) ·
[FAQ SoccerNet](https://www.soccer-net.org/faq) · [SkillCorner](https://github.com/SkillCorner/opendata)

## Mesures et reproduction de M2

M2 reprend le découpage panoramique, les trois poids Roboflow, ByteTrack et SigLIP décrits dans
la recette M7. Le fichier MOT d’origine couvre quatre minutes. L’extrait reprend les images 100
à 849, de 4 à 34 s depuis la première image vidéo. Les deux équipes ont des maillots blancs
ou bleus. Les deux gardiens portent des couleurs distinctes. Pour les équipes, le classement
SigLIP initial mélange trop les deux kits. Une règle HSV relit la zone centrale des torses, puis
agrège les mesures par médiane sur ces trajectoires. Les règles et les palettes suivent les
couleurs visibles de M2. Les crops exploratoires couvrent le clip et peuvent recouper certaines
images de la comparaison. Les étiquettes MOT/GSR ne déterminent aucune prédiction ni seuil
de couleur. Les boîtes, instants et identifiants de suivi sont préservés. Les contacts douteux
gardent leur état d’identité incertaine. Les maillots ambigus restent sans équipe.

Les paramètres optiques et les 65 repères appartiennent à M2. Les auteurs avaient ajusté les
paramètres optiques sur les 65 repères. La méthode de rectification, d’homographie et de
correction résiduelle est fixée avant la comparaison GSR. Après tri des repères par coordonnées,
48 servent à l’ajustement et 17 à la mesure. Les 17 points contrôlent l’ajustement de la projection,
alors que le paramétrage optique amont les a déjà vus. Les coordonnées GSR des joueurs font
l’objet d’une comparaison séparée. Elles ne servent ni à l’ajustement ni au choix de la calibration.
Le suivi des zones fixes détecte les ruptures de cadrage. Les positions extrapolées hors du terrain
sont masquées, sans suppression de leurs boîtes vidéo. Le ballon détecté reste dans les données de
travail. Les détections de ballon sont masquées dans l’export M2 faute de référence indépendante.

[Reprojection des lignes à 24,40 s, contrôle en jaune](../images/visualiseur/reference-soccertrack-m2-calibration.jpg).
Image de SoccerTrack v2, adaptée sous CC BY 4.0.

La mesure utilise les pieds MOT et les équipes, rôles et positions en mètres de GSR v1.3.
Un rapprochement bijectif des 22 identités sur leurs pieds projetés relie les deux annotations,
sans accès aux prédictions. Un essai de décalage d’une image réduit l’écart moyen de seulement
0,18 px. Les mesures gardent les indices correspondants de la source. Les boîtes GSR étant elles-mêmes
projetées, un petit écart de ces boîtes par rapport aux pieds MOT subsiste. Les 25 images de mesure
sont réparties régulièrement. L’écart maximal de l’appariement des pieds est fixé à 32 px. Les
officiels et le ballon ne font pas partie de cette référence. Parmi les observations non appariées,
certaines personnes légitimement détectées peuvent donc être hors du périmètre MOT.

| Mesure M2 | Résultat |
| --- | --- |
| Détection | 508 appariements, 53 détections non appariées, 42 manquantes. Précision **90,55 %**, rappel **92,36 %**. |
| Équipes des joueurs de champ | Au départ, 163 bonnes équipes, 113 erreurs et 184 inconnues, pour la meilleure permutation des étiquettes initiales. Après revue du maillot, **447 bonnes équipes, 9 erreurs, 4 inconnues** sur 460 appariements, soit **97,17 %** corrects. |
| Rôles | 48 gardiens correctement classés sur 48 appariés (50 annotations). 1 joueur de champ apparié a été classé arbitre. Les officiels ne sont pas évalués. |
| Continuité | **37 changements d’identifiant** sur 7 798 transitions consécutives appariées. 7 932 observations appariées sur 8 250, mesurées sur les 375 images analysées. |
| Repères | Sur les 17 points de contrôle, médiane/p90 **3,07 / 8,17 px** en image, **0,36 / 1,39 m** sur le terrain. |
| Positions estimées | Écart aux positions GSR : médiane/p90 **1,35 / 2,37 m** sur 507 joueurs et gardiens appariés disposant d’une position. |
| Images et temps | **375 images acceptées, 0 rejetée** ; 203 observations de personnes masquées par les limites du terrain et l’abstention sur les trajectoires qui restent au-delà. **0 ms** d’écart entre l’indice source de l’extrait et le temps exporté, à 12,5 images/s de suivi pour une vidéo de 25 images/s. |
| Coût | **502,30 s** sur RTX 2050 pour 30 s de vidéo, pic **626 Mio** PyTorch et **2 725 Mio** de mémoire vive. |

Les définitions de la licence, la commande FFmpeg et les empreintes des fichiers publics
figurent dans la [notice M2](../../demo/matches/soccertrack-m2/SOURCE.md). Les références de
contrôle sont conservées en dehors du dossier public. Elles ne sont ni chargées ni distribuées
par le Visualiseur. [Repères](../../analysis/validation/soccertrack-m2-annotations-keypoints.json) ·
[Pieds MOT](../../analysis/validation/soccertrack-m2-annotations-mot.csv) ·
[Positions GSR](../../analysis/validation/soccertrack-m2-annotations-gsr.json)

Prérequis dans [analysis/README.md](../../analysis/README.md). Depuis la racine, utilisez un dossier
`$out` existant pour les résultats de travail.

```powershell
$env:PYTHONPATH = "analysis"
$video = "demo/matches/soccertrack-m2/video.mp4"
$labels = "analysis/validation/soccertrack-m2"
python -m validation.analyse_panorama "$video" "$out/m2.sqlite" --models analysis/data/models
python -m validation.export_soccertrack_demo "$out/m2.sqlite" "$video" "$out/m2-brut" --id soccertrack-m2 --poster-frame 610
python -m validation.soccertrack_calibration "$out/m2-brut" "$out/m2-calibre" --profile "$labels-profile.json" --keypoints "$labels-annotations-keypoints.json" --intrinsics "$labels-camera-intrinsics.npz" --evidence "$out/m2-calibration.json"
python -m validation.soccertrack_m2_kits "$out/m2-calibre" "$out/m2-revu"
python -m validation.soccertrack_m2_reference "$video" "$labels-annotations-mot.csv" "$labels-annotations-gsr.json" "$out/m2-reference.json"
python -m validation.score_reference_demo "$video" "$out/m2-revu" "$out/m2-reference.json" --teams left right --radius 32
python -m football_analysis verify-export "$out/m2-revu"
```

## Chargement, paquet et recette

Le catalogue fournit les titres et les adresses des vignettes. Le navigateur charge les vignettes
en différé, puis la vidéo et les fenêtres de suivi du seul match sélectionné. Les recherches dans la
vidéo utilisent les requêtes par plages d’octets, dont les réponses HTTP 206. Le Service Worker
écarte les vidéos de son cache et conserve la coquille du tableau tactique et de l’AR émulée pour
l’utilisation hors ligne.

La préparation du paquet vérifie les droits, l’empreinte du manifeste évalué, les fichiers déclarés
et les segments de suivi. Elle publie les extraits approuvés du catalogue. Les archives historiques,
les données de recette synthétiques et les références brutes d’évaluation restent dans le dépôt.
[Script de préparation](../../tests/prepare-pages.mjs) · [Catalogue public](../../demo/index.json)

Pour la recette de la galerie, préparez un dossier Pages neuf. Les captures Chrome couvrent 1440,
1024 et 390 px et incluent le panneau en incrustation.

```bash
npm test
npm run pages:prepare -- _site
node tests/visualizer-toolbar-tests.mjs _site ../captures-galerie
node tests/pages-webgpu-upgrade.mjs _site
node tools/three-webgpu/audit-pages.mjs _site
```

Le parcours sur le catalogue de recette exerce la navigation et les changements de match, notamment
pendant des chargements retardés ou avec un extrait indisponible. Les captures et les essais
s’exécutent dans Chrome sur ordinateur. [Navigation](../../tests/visualizer-gallery-tests.mjs) · [Changements de match](../../tests/visualizer-switching-tests.mjs)

Les six recherches de la recette Pages ont produit le même instant vidéo et suivi aux centièmes
affichés. Pour M7, les recherches à 4,08, 18,40 et 26,80 s plaçaient 23, 21 et 18 personnes. Pour
M2, les recherches à 0,80, 15,00 et 29,20 s plaçaient 22, 23 et 23 personnes. M2 a également été lu à
2×. La recette couvre quatre mises à jour du Service Worker, dont la première version SoccerTrack,
et l’ouverture IWER hors ligne. La version de coquille est `fbaf10c6f3d9db21` (98 ressources).

[1440 px](../images/visualiseur/galerie-soccertrack-desktop.png) · [1024 px](../images/visualiseur/galerie-soccertrack-tablette.png) ·
[390 px](../images/visualiseur/galerie-soccertrack-mobile.png) · [Incrustation mobile](../images/visualiseur/galerie-soccertrack-mobile-menu.png)
