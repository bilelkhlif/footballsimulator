# Reconnaissance des rôles par trajectoire

**Décision.** Le catalogue public est vide. Aucun classifieur candidat ne remplit les conditions
d'activation. Le pipeline local utilise toujours les rôles Roboflow et SigLIP pour le regroupement
des équipes. Les familles de rôles et l'identité des équipes font l'objet de mesures distinctes.

## Départ et choix de modèles

La [PR #42](https://github.com/bilelkhlif/footballsimulator/pull/42) organise la lecture du dépôt et
le paquet Pages. La [PR #43](https://github.com/bilelkhlif/footballsimulator/pull/43) ajoute PnLCalib
et un mode couleur comparatif. La [PR #44](https://github.com/bilelkhlif/footballsimulator/pull/44)
teste la calibration et le veto d'équipe géométrique, optionnel. Sur Altınordu, le veto réduit de
9 à 1 les trajectoires annotées hors jeu dans une équipe et conserve 5 340 observations d'équipe
sur 5 600 observations de joueurs de champ. Cette mesure porte sur un clip et des annotations de
l'assistant. [Audit historique et limites](visualiseur-audit-roles.md).

| Candidat | Licence du code et des poids | Apport et décision |
| --- | --- | --- |
| Roboflow Sports + SigLIP | Composants et poids déjà inventoriés et épinglés. [Inventaire](inventaire-licences-python.md) · [verrou](../../analysis/models.lock.json) | Le détecteur donne joueur, gardien ou arbitre. SigLIP alimente le regroupement des équipes à partir du torse. |
| SigLIP + tête football supervisée | Modèle SigLIP Apache-2.0, déjà en cache. [Poids](https://huggingface.co/google/siglip-base-patch16-224) | Trois vues de la personne suivie. Une seule tête multiclasse, apprentissage local. Mesuré. |
| DINOv2 Small + tête football supervisée | Code et poids Apache-2.0, safetensors de 88,25 Mo épinglé. [Licence du code](https://github.com/facebookresearch/dinov2/blob/main/LICENSE) · [révision des poids](https://huggingface.co/facebook/dinov2-small/tree/ed25f3a31f01632728cabb09d1542f84ab7b0056) | Même tête et mêmes trajectoires. Les fonctions de vision sont déjà dans Transformers. Mesuré. |
| PRTReID / SoccerNet GSR | Code Hippocratic 3.0, poids de rôle examinés séparément lors de l'audit précédent. [Licence](https://github.com/VlSomers/prtreid/blob/main/LICENSE) · [audit](visualiseur-audit-roles.md) | Classification et suivi de personnes pour le football. Écarté pour les restrictions du code et l'environnement Python/PyTorch historique. |
| SoccerMaster (CVPR 2026) | Dépôt sans licence racine identifiée, copies de SAM2 et TrackLab avec leurs avis propres. Dépôt des poids déclaré Apache-2.0, avec plusieurs fichiers PyTorch. [Code](https://github.com/haolinyang-hlyang/SoccerMaster) · [poids](https://huggingface.co/xleprime/SoccerMaster/tree/main) · [article](https://openaccess.thecvf.com/content/CVPR2026/papers/Yang_SoccerMaster_A_Vision_Foundation_Model_for_Soccer_Understanding_CVPR_2026_paper.pdf) | Le chemin de rôle documenté demande aussi Qwen2.5-VL-7B et une chaîne de suivi et de segmentation. À environ 14 Go en 16 bits pour 7 milliards de paramètres, les poids du modèle de langage seuls dépassent les 4 Gio de la carte cible. Aucun chemin quantifié reproductible validé ici. |
| RF-DETR Small football distillé | RF-DETR Apache-2.0 et checkpoint déclaré Apache-2.0. Données et code d'entraînement exacts privés. [Code de RF-DETR](https://github.com/roboflow/rf-detr) · [fiche des poids](https://huggingface.co/Mbonea/football-rfdetr-sam31-distilled-v1) | Quatre classes par image, ballon compris, aucune classe staff ou ramasseur. Évaluation publiée sur un autre plan du même match, sur pseudo-étiquettes. Checkpoint natif et environnement PyTorch ancien. Écarté. |
| D-FINE Small football | Poids déclarés Apache-2.0, safetensors 41,1 Mo. [Fiche des poids](https://huggingface.co/rudrasinghm/dfine-football-detector) | Quatre classes par image, aucune classe hors jeu. La fiche du poids renseigne une perte mais ne décrit pas le corpus d'entraînement ni le découpage par match. Écarté. |
| Qwen3.5-0.8B | Transformers et poids Apache-2.0, safetensors de 1,75 Go à une révision fixe. [Poids et licence](https://huggingface.co/Qwen/Qwen3.5-0.8B/tree/2fc06364715b967f1860aea9cf38778875588b17) | Modèle multimodal généraliste. Variante plus légère de l'approche par question visuelle inspirée de SoccerMaster. Les sept réponses restent possibles sans exemples de la classe. Vérification exploratoire sur les mêmes trajectoires, selon un [protocole figé séparément](visualiseur-protocole-roles.md#comparaison-exploratoire-multimodale). |

Le rapport SoccerNet GSR regroupe les personnes hors jeu dans `other`. La distribution publique
SN-GSR-2025 affiche GPL-3.0 et contient 35,1 Go. La licence de ce dépôt de données et les droits
des images sources doivent être établis séparément avant toute redistribution. SoccerTrack v2 offre
dix matchs universitaires panoramiques sous CC BY 4.0, avec des identifiants suivis et un rôle
`other` agrégé. C'est une piste de corpus disjoint pour le suivi. Une revue spécifique des séquences
de bord de terrain reste nécessaire pour les deux rôles rares. Aucun de ces deux corpus n'est utilisé
par les essais ci-dessous. [Article GSR](https://arxiv.org/abs/2404.11335) ·
[jeu GSR 2025](https://huggingface.co/datasets/SoccerNet/SN-GSR-2025) ·
[jeu SoccerTrack v2](https://atomscott.github.io/SoccerTrack-v2/) ·
[licence des données SoccerTrack](https://github.com/AtomScott/SoccerTrack-v2/blob/main/LICENSE-DATA).

## Corpus et relecture

Le [protocole figé](visualiseur-protocole-roles.md) précède les planches et les mesures.
216 trajectoires de six matchs distincts, 108 apprentissage, 36 développement, 72 évaluation.
Le corpus inclut vues hautes et rasantes, maillots contrastés, groupes qui s'occultent,
personnes près des panneaux et une coupure dans France–Allemagne. Les licences et transformations
sont dans les `SOURCE.md` des [exports figés](../../tests/fixtures/archive-demo/matches/). Quatre
clips viennent du même auteur et stade. Les extraits courts, majoritairement des coups de pied
arrêtés, et les trajectoires sélectionnées par le détecteur limitent la portée du banc.

Les [étiquettes Codex](../../analysis/validation/role-benchmark-annotations.csv) constituent une
première lecture. **Bilel ne les a pas relues.** Les silhouettes près du terrain dont la fonction
précise est incertaine sont `other` quand elles sont identifiables hors jeu, `unknown` lorsqu'elles
sont trop floues, mixtes ou ambiguës. Aucune trajectoire du banc n'établit avec assez de certitude
un rôle de staff d'équipe ou de ramasseur. Ces deux classes ont un effectif nul et restent hors
de toute conclusion. Les trajectoires fragmentées peuvent présenter plusieurs fois une même
personne. Les nombres d'observations ne sont pas des effectifs de personnes indépendantes.

### Reproduire et relire

Depuis `analysis/`, avec l'environnement verrouillé du [serveur local](../../analysis/README.md)
et le snapshot SigLIP téléchargé via `python -m football_analysis models --download`.

```powershell
$python = '.venv\Scripts\python.exe'
$env:PYTHONPATH = '.'
& $python validation/benchmark_roles.py prepare ../role-review
& $python -c "from huggingface_hub import snapshot_download; snapshot_download('facebook/dinov2-small', revision='ed25f3a31f01632728cabb09d1542f84ab7b0056', allow_patterns=['config.json','preprocessor_config.json','model.safetensors'], local_dir='../role-review/dinov2')"
& $python validation/benchmark_roles.py evaluate ../role-review validation/role-benchmark-annotations.csv ../role-review/dinov2
```

Transmettre au relecteur les feuilles JPG et `template.csv`. Ouvrir le clip source depuis son dossier
à l'instant marqué quand les trois vignettes laissent un doute. Remplir `role`, `reviewer` et
`note` pour chaque ligne. Conserver le CSV Codex, la version relue et les désaccords séparément.
Les JPG portent des recadrages de médias CC BY-SA 4.0. Créditer chaque vidéo, déclarer le
recadrage et conserver cette licence si les planches sont partagées. Le script vérifie les SHA-256
des vidéos, segments, trajectoires et fichiers DINOv2. L'inférence se fait avec les classes
Transformers installées et des safetensors locaux. Aucun poids ni planche dérivée dans ce commit.

## Résultats à seuil gelé

| Modèle | Macro-F1 développement | Macro-F1 finale | Abstentions finales | Hors jeu encore rangés dans une équipe de champ | Rejets de joueurs de champ déjà classés |
| --- | ---: | ---: | ---: | ---: | ---: |
| Roboflow + SigLIP | 0,425 | 0,410495 | 0/72 | 4/11 trajectoires, 139 observations | 0/4 122 |
| SigLIP supervisé | 0,071429 | 0,086957 | 72/72 | 4/11, 139 observations | 0/4 122 |
| DINOv2 supervisé | 0,071429 | 0,086957 | 72/72 | 4/11, 139 observations | 0/4 122 |

L'égalité hors départage au développement place DINOv2 en tête des deux candidats. Les seuils
figés conduisent aux mêmes refus. Les deux modèles conservent l'affectation existante en cas
d'abstention. Le pipeline actuel est ainsi préférable pour le comportement évalué. La macro-F1
du référentiel inclut les classes présentes de l'échantillon, y compris `unknown`. Une assignation
d'équipe existante est analysée indépendamment de la prédiction du rôle.

| Rôle final | Effectif | Précision / rappel Roboflow | Précision / rappel de chacune des têtes |
| --- | ---: | ---: | ---: |
| Joueur de champ | 41 | 0,633 / 0,927 | 0 / 0 |
| Gardien | 3 | 1,000 / 0,667 | 0 / 0 |
| Arbitre | 6 | 0,400 / 0,667 | 0 / 0 |
| Autre | 2 | 0 / 0 | 0 / 0 |
| Indéterminé | 20 | 0 / 0 | 0,278 / 1,000 |
| Staff et ramasseur | 0 chacun | — | — |

Le [rapport JSON](../validation/validation-roles-multimatch-2026-11-29.json) contient les matrices,
scores par match, effectifs et mesures de chaque encodeur. La sortie forcée, en diagnostic seulement,
donne une macro-F1 finale de 0,436263 avec SigLIP et 0,568221 avec DINOv2. Elle ne peut pas refuser les
cas ambigus et ne change ni la règle opérationnelle ni la décision. Le banc conditionne les résultats
sur les personnes détectées et les trajectoires éligibles. Il ne mesure pas le rappel du détecteur.

Second passage sur RTX 2050 4 Gio, PyTorch 2.14.1 CUDA 12.6, Transformers 5.13.0. Pour 648
recadrages, lecture et chargement du modèle inclus, SigLIP a pris 27,818 s (491,12 Mio alloués,
578 Mio réservés) et DINOv2 6,173 s (192,67 Mio alloués, 226 Mio réservés). L'apprentissage de la
tête sur CPU prend moins de 0,06 s. L'export historique renseigne le coût complet de l'analyse, entre
129 et 208 s par clip d'environ 15 à 30 s. Les coûts incrémentaux sont mesurés hors de la chaîne
de détection. L'ordre SigLIP puis DINOv2 et le cache disque peuvent affecter le rapport des temps.

## Démonstration et validation

Le stress-test ci-dessus et la sélection d'une référence sont deux expériences distinctes.
Les [critères de référence](visualiseur-criteres-demonstration.md) sont conservés. La simulation et
les six anciens clips restent disponibles comme fixtures avec leur historique. Le serveur de test
seul charge le catalogue archivé par les routes de démonstration. Le paquet Pages est vérifié sans
vidéo de galerie.

**Candidat évalué pour la référence.** Samsunspor–Gençlerbirliği, 9 août 2025. Plan large
sur la surface de réparation, lignes blanches lisibles, tenues de champ claires et foncées,
gardien jaune et arbitre bleu. Une partie de la pelouse est à l'ombre. La vidéo provient de
𐰇𐱅𐰚𐰤, déclarée création personnelle sous CC BY-SA 4.0. L'API Commons renvoie les catégories
de cette licence et de création personnelle, sans catégorie de suppression ou de revue.
[Notice originale](https://commons.wikimedia.org/wiki/File:Samsunspor-Gen%C3%A7lerbirli%C4%9Fi_ma%C3%A7%C4%B1_(9.8.25)_penalt%C4%B1_gol%C3%BC.webm) ·
[Licence](https://creativecommons.org/licenses/by-sa/4.0/).

SHA-1 de la source originale selon Commons `a970dbddc35873f1719caa665c8e4663cb8b6dc3`.
SHA-256 du transcodage Wikimedia 720p VP9 `0c24f1264a9e44fca414b05dcf7ab9c2349b71df39d77a9a511054e3f4a531e5`.
Transformation locale `ffmpeg -i source.webm -an -vf fps=30 -c:v libx264 -preset fast -crf 20 -pix_fmt yuv420p -movflags +faststart genclerbirligi-2025.mp4`.
SHA-256 du MP4 obtenu `d9576baf59ff5728fd4e0062e864e62dc37eb0f1d78183805b08206a64ff08d6`.
Le clip de 25 s est resté en dehors des partitions du banc de rôles.

**Verdict de référence : refusé.** Sur 26 images espacées d'une seconde, 12 acceptées (46,2 %),
alignement médian 0,646 et aucune confusion de repères détectée sur ces 12 images. Les 376 images
analysées donnent 54,0 % de calibrations acceptées. Les deux mesures restent sous le seuil de 60 %.
Les déplacements au-delà de 12 m/s représentent 22,4 % des placements successifs, au-dessus de 10 %.
La durée médiane de 4,07 s satisfait son seuil. Codex a inspecté les projections aux temps 5, 10, 12,
15, 18 et 21 s. Les indices de placement des lignes sont plausibles sur ces six images acceptées.
La note d'équipe complète demeure ouverte, puisque deux autres critères bloquent déjà le candidat.
[Mesures et signature d'analyse](../validation/validation-reference-genclerbirligi-2026-11-29.json).

Le test a tourné en 635,52 s sur RTX 2050 avec PnLCalib, SigLIP et les options par défaut de suivi.
Depuis la racine avec `PYTHONPATH` incluant `analysis/` et les dépendances de
[PnLCalib](../../analysis/README.md), exécuter
`python -m football_analysis analyse genclerbirligi-2025.mp4 -o reference.sqlite --calibration pnlcalib --pnlcalib-dir <dossier>`.
Exporter ensuite en dehors de `demo/` avec `python -m football_analysis export reference.sqlite <dossier-export> --video genclerbirligi-2025.mp4`,
vérifier par `verify-export`, puis lancer
`python analysis/validation/line_alignment.py <dossier-export> --every 1 --out mesures.json`.
