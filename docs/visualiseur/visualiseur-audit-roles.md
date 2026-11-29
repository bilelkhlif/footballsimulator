# Audit des rôles et de la démonstration réelle du 29 novembre 2026

Cette page conserve les résultats de la PR #44. Le
[banc multi-matchs](visualiseur-banc-roles.md) décrit l'état actuel de la galerie et les essais de reconnaissance.

Le remplacement de la démonstration reste bloqué. Sur le journal Altınordu de la PR #43, la règle
hors terrain réduit de neuf à une les trajectoires de non-joueurs attribuées à une équipe. Le seuil
reste zéro. Les [critères initiaux](visualiseur-criteres-demonstration.md) s'appliquent à tous les candidats.

## Revue des deux branches

- [PR #42](https://github.com/bilelkhlif/footballsimulator/pull/42), `3a6ed53` : l'organisation par
  responsabilité, les imports, les 129 déplacements, la navigation du README jusqu'aux sources et
  les contrôles d'en-têtes sont cohérents. Les 447 tests unitaires passent sur cette tête. Le dossier
  d'évaluation distingue les preuves sur PC des essais sur téléphone. Les déclarations signalées
  « à confirmer » restent attribuées à leurs auteurs.
- [PR #43](https://github.com/bilelkhlif/footballsimulator/pull/43), `2613409` : 448 tests unitaires,
  250 contrôles Chrome et 164 tests Python réussis en reprise indépendante. Les contrôles du site
  statique, de la navigation et de la coquille réussissent, avec 495 fichiers couverts par REUSE 3.3.
  La préparation sert les chemins réorganisés à la racine et sous le préfixe Pages. Les défauts
  ci-dessous sont corrigés sur une branche fille. L'ordre d'intégration reste #42, #43, puis cette branche.

| Défaut confirmé | Reproduction et correctif |
| --- | --- |
| Réponse incomplète pour une homographie singulière | `confusion_check` avec une matrice nulle levait `KeyError: alignment`. Une matrice inexploitable produit maintenant le même résultat vide que des lignes invisibles. |
| Score de la mesure repris pour une matrice différente | Le filtre temporel peut émettre sa prédiction ou une fusion tout en reprenant le score de la mesure. Un essai synthétique compare des décalages de 1 m et 3 m. La matrice affichée est contrôlée et le filtre revient à la mesure vérifiée si nécessaire. Le journal garde la mesure brute pour la reprise. |
| Démarrage vidéo bloqué par le pilote | La première recette CUDA a terminé l'analyse après l'arrêt brutal puis expiré en rouvrant la page après la perte GPU. En gardant `requestAdapter` en attente, la lecture restait inaccessible. Le mode et la vidéo démarrent en parallèle de la 3D. Le test maintient le pilote en attente, vérifie la lecture, puis vérifie le retour du terrain. |
| Révision PnLCalib supposée dans la provenance | La révision indiquée ne dépendait pas de celle du dossier chargé. L'option vérifie désormais la tête Git et les modifications des fichiers suivis avant les imports. Les poids restent vérifiés séparément. |

## Attribution des équipes

Le détecteur de Roboflow distingue trois rôles. Un ramasseur détecté comme joueur peut entrer dans la
réserve de maillots. Un membre de l'encadrement détecté comme gardien peut recevoir l'équipe la plus
proche. Les deux cas ont été retrouvés sur les trajectoires d'Altınordu. Une couleur compatible avec un
maillot renseigne sur l'équipe possible, elle ne confirme pas le rôle.

L'option `--reject-touchline-teams` utilise les lignes du terrain sur les images où la calibration
automatique de PnLCalib réussit avec un alignement d'au moins 0,60. Une trajectoire quitte l'apprentissage
et reste sans équipe si elle compte au moins huit observations à plus d'un mètre au-delà d'une ligne,
soit au moins quatre observations sur cinq de la trajectoire, sans observation dans le terrain. La règle
est symétrique entre les quatre lignes et n'utilise ni la position de la caméra ni l'immobilité. Une sortie
suivie d'un retour en jeu ne suffit pas. Les preuves sont stockées avec la trajectoire, dans la transaction
du segment brut. Le rôle du détecteur et les observations restent disponibles. SigLIP demeure le défaut.

### Comparaison sur les mêmes détections

Les étiquettes [Altınordu](../validation/validation-roles-altinordu-2026-11-29.json) ont été relevées par
Codex sur trois vues de chaque trajectoire d'au moins huit observations. Les planches montrent la boîte et
le contexte sans les équipes prédites. Il s'agit d'un contrôle distinct de l'inférence, réalisé sans revue
humaine. Les neuf cas mixtes ou ambigus restent à part. Les étiquettes ne servent pas à l'algorithme.

| Sur le journal PnLCalib de #43, classé en mode couleur | Sans règle | Avec règle |
| --- | ---: | ---: |
| Trajectoires de joueurs de champ contrôlées | 57 | 57 |
| Bonnes / mauvaises / inconnues | 53 / 1 / 3 | 53 / 1 / 3 |
| Observations de joueurs de champ attribuées | 5 340 / 5 600 (95,36 %) | 5 340 / 5 600 (95,36 %) |
| Trajectoires de non-joueurs avec une équipe | 9 | 1 |
| Trajectoires mixtes ou incertaines à examiner | 9 | 9 |
| Relecture et classification sur CPU | 5,87 s | 4,27 s |

Sur les 18 trajectoires écartées par la règle parmi les 99 annotées, toutes correspondent à des personnes
hors jeu. La trajectoire 90 reste attribuée. Ce membre de l'encadrement est pris pour un gardien et ses
pieds se projettent juste à l'intérieur de la ligne. Les contrôles synthétiques vérifient la symétrie,
le retour en jeu et l'abstention lorsque la calibration est faible. Cette expérience sur un match ne
valide pas la généralisation de la règle à d'autres prises de vue ni la continuité des neuf cas ambigus.

Reproduction depuis `analysis/` avec la vidéo enregistrée dans la galerie et le journal PnLCalib de #43.
Le journal utilisé a le SHA-256 `5ea21c6ecc7f91544de493a3ee1e9dd35139c9db3d16874ea2df090dba137d50`.
Le script vérifie le SHA-256 de la vidéo avant la relecture. Les paramètres de la détection sont ceux du
[banc précédent](visualiseur-banc-calibration.md). Les bases et les poids restent locaux.

```powershell
.venv\Scripts\python -m validation.compare_role_evidence altinordu-2.sqlite ..\demo\matches\samsunspor-altinordu-2023\video.mp4 ..\docs\validation\validation-roles-altinordu-2026-11-29.json
```

### Autres approches

| Approche | Mesure ou contrainte | Décision |
| --- | --- | --- |
| SigLIP en classification textuelle des rôles | Même snapshot Apache-2.0. Cinq vues par trajectoire et quatre votes nécessaires. 33,4 s et 965 Mio de mémoire allouée par PyTorch sur RTX 2050. 45 des 57 trajectoires de joueurs de champ classées à tort comme encadrement. | Écarté pour les rôles. Le regroupement SigLIP des équipes reste en place. |
| Couleur du maillot | 435 bonnes, 0 erreur, 11 inconnues sur 446 observations annotées selon le banc #43. SigLIP donne 444, 0 et 2 sur le même jeu. | Option par vidéo. La couleur seule ne distingue pas joueurs et encadrement. |
| PRTReID | Quatre rôles prévus dans le [banc SoccerNet](https://arxiv.org/abs/2404.11335). Poids [CC BY 4.0](https://zenodo.org/records/10653453), 396 Mo. La recette SoccerNet épingle Python 3.9 et PyTorch 1.13.1. Le [code PRTReID](https://github.com/VlSomers/prtreid/blob/main/LICENSE) a des conditions d'usage sous Hippocratic License 3.0. | Métadonnées vérifiées. Ni inférence, ni compatibilité RTX 2050 démontrée. Pas de dépendance ajoutée. |
| Règle de géométrie et de durée | Réutilise le suivi, les positions et le modèle d'équipe. La mesure est contradictoire par construction pour un joueur qui revient sur le terrain. | Option expérimentale bornée à une calibration contrôlée. Les cas proches de la ligne demandent un modèle de rôle évalué séparément. |

### Nouveau calcul et lecture privée

Le calcul complet de l'extrait de 29,8 s sur RTX 2050 a traité 447 images en 594,45 s. Le pipeline a
relevé 2 199 Mio au pic GPU, 100 % de calibrations affichées, 2,2 % de déplacements invraisemblables
et 2,07 s de durée médiane de suivi. À partir des matrices affichées, le contrôle séparé d'une image
par seconde, avec les personnes masquées, a mesuré un alignement médian de 0,698 et zéro confusion
connue sur 30 images. Le contrôle identique de la démonstration actuelle donne 0,206 et 30/30
confusions. Les superpositions à 0, 5, 10, 15, 20 et 25 s ont été relues par Codex. Cette
mesure décrit l'alignement visuel et ne fournit pas une vérité terrain en mètres.

La relecture des équipes sur le nouveau journal retrouve 9 puis 1 non-joueur attribué. L'export
privé passe le contrôle d'intégrité. Servi sous `/footballsimulator/` dans Chrome, il lit la vidéo,
se synchronise à 4, 12,5 et 25,5 s, permet de sélectionner la trajectoire 37 et reçoit bien HTTP 206.
Ce parcours mesure le fonctionnement du visualiseur avant toute décision sur la qualité sportive.

### Vérification de la branche

Sur `de760a3`, 448 tests unitaires JavaScript, 251 contrôles Chrome et 168 tests Python réussissent.
Aucun cas échoué ou ignoré. Les contrôles Chrome couvrent WebGPU, l'AR émulée, les sept espaces,
la navigation et l'ancienne version du service worker. Le contrôle de démarrage WebGPU a aussi exercé
le cas où la vidéo ouvre la source avant la création du terrain. La première version de la correction
oubliait alors les équipes du terrain. La branche finale relit les équipes de la source active.

La seconde recette du vrai serveur sur RTX 2050 réussit ses 12 étapes en 180 s jusqu'à l'analyse
terminée après reprise. Elle vérifie ensuite la lecture 3D, la sélection, l'accès depuis une origine
publique émulée et l'export relu sans Python. Le pilote n'a pas été réinitialisé pendant cette recette.
Le scénario Chrome qui provoque une perte GPU séparément confirme l'erreur de décodage, le maintien
des annotations et le retour de la 3D après rechargement. REUSE couvre 500 fichiers et la préparation
Pages passe avec la coquille `b5ed9a55498217b6`. Les mesures physiques et la revue humaine restent ouvertes.

## Choix des vidéos

| Vidéo | Droits et observation | Issue |
| --- | --- | --- |
| [Samsunspor–Altınordu](../../tests/fixtures/archive-demo/matches/samsunspor-altinordu-2023/SOURCE.md) | Création personnelle CC BY-SA 4.0. Vue haute, deux tenues, surface visible. | PnLCalib améliore l'alignement. Une attribution hors jeu et des identités ambiguës empêchent la validation. |
| [Amateurfußball Torschuss von oben](https://commons.wikimedia.org/wiki/File:Amateurfu%C3%9Fball_Torschuss_von_oben.webm) | Maximilian Schönherr, création personnelle CC BY-SA 4.0. Original 4K contrôlé par SHA-1. Extrait de 4 à 13 s inspecté. | Les lignes nécessaires au modèle manquent. Écarté avant calcul intégral. |
| Samsunspor–Manisa | Copie locale issue du banc précédent. La ligne médiane est visible mais la vue est basse et les gradins occupent une grande part de l'image. | Sur les dix premières secondes à 5 i/s, 50/50 images sans caméra PnLCalib. 55,92 s, 2 199 Mio relevés par le pipeline. |
| [Ajax–Utrecht](https://commons.wikimedia.org/wiki/File:Ajax_v_Utrecht_Dec_2024_edited.webm) | Source originale CC BY 3.0 revue sur Commons. Import depuis YouTube. | Écarté pour le critère de dépôt par l'auteur. |
| [SoccerTrack v2](https://github.com/AtomScott/SoccerTrack-v2/blob/main/LICENSE-DATA) | Vidéos panoramiques et annotations sous CC BY 4.0 auprès des auteurs. Le dépôt Hugging Face demande un accès lié à un compte. | Candidat à un banc indépendant, hors critère Commons actuel. |

La galerie et ses avertissements restent ceux du code de départ. Aucun résultat expérimental ne devient
une démonstration de référence. Aucun fichier vidéo, poids de PRTReID ou base de travail n'entre dans la branche.
