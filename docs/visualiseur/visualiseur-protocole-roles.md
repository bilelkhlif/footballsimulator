# Protocole du banc de reconnaissance des rôles

Découpage, échantillonnage et seuils fixés avant l'ouverture des planches et la mesure des candidats.
L'unité est la trajectoire détectée. Un joueur peut apparaître sous plusieurs identifiants dans un match.

| Partition | Matchs |
| --- | --- |
| Apprentissage | Samsunspor–Altınordu 2023, Samsunspor–Rizespor 2024, Brésil–Afrique du Sud 2016 |
| Développement | Samsunspor–Trabzonspor 2025 |
| Évaluation finale | Samsunspor–Fenerbahçe 2025, France–Allemagne 2018 |

Les six exports et sources sous licence sont figés dans les [fixtures](../../tests/fixtures/archive-demo/).
Par match, on prend au plus 36 trajectoires d'au moins huit observations, classées par SHA-256 de
`role-v1:<match>:<id>`. On réserve d'abord une trajectoire par plan présent parmi les trajectoires éligibles.
Pour chaque trajectoire, on extrait les observations à 15 %, 50 % et 85 %. Les planches montrent la boîte
et son contexte avec l'horodatage. Elles ne montrent aucun rôle, score, résultat d'équipe ni placement 3D.
Un second annotateur doit pouvoir revoir chaque ligne et laisser un commentaire.

| Étiquette CSV | Critère visuel |
| --- | --- |
| `player` | Joueur de champ, tenue et participation au jeu concordantes. |
| `goalkeeper` | Gardien identifiable, par exemple par ses gants et son action près du but. |
| `referee` | Arbitre de champ ou assistant identifiable, par exemple par son drapeau. |
| `staff` | Personnel d'équipe identifiable par son activité ou sa place au banc. |
| `ball_boy` | Préposé au ballon identifié par son action de récupération ou remise du ballon. |
| `other` | Autre personne identifiable hors jeu, ou fausse détection évidente. |
| `unknown` | Personne trop petite, rôle ambigu, ou trajectoire qui change de personne. |

La référence est le rôle majoritaire de l'export Roboflow et l'affectation d'équipe SigLIP effectivement
produite par trajectoire. Le veto géométrique de #44 est un filtre d'équipe réservé aux calibrations
PnLCalib acceptées. Les exports de ce banc ne contiennent pas cette calibration. Son essai complémentaire
reste au [banc historique](visualiseur-audit-roles.md).

Les deux candidats extraient les plongements visuels de trois recadrages corps entier avec une marge
de 10 % de chaque côté. Un fond gris complète les carrés et conserve le corps entier à 224 × 224 pixels.
On normalise chaque plongement, puis leur moyenne. Chaque encodeur reçoit sa
propre tête logistique multiclasse, `C=1`, classes pondérées, 1 000 itérations, graine 0. Les annotations
`unknown` sont exclues de l'apprentissage. Les classes absentes de l'apprentissage ne peuvent pas être
prédites. Le modèle s'abstient sous 0,60 de probabilité maximale ou sous 0,15 d'écart entre les deux
premières classes. Taille de lot 16. Aucune géométrie, classe du détecteur ni affectation d'équipe en entrée.

La macro-F1 est la moyenne des F1 des classes présentes dans la référence ou les prédictions de la partition.
On conserve précision, rappel, effectifs, matrice de confusion, abstentions et erreurs d'admission par match.
Un candidat peut uniquement retirer une affectation d'équipe existante sur un verdict explicite hors champ.
Un verdict `unknown` ne modifie pas l'affectation existante. On mesure aussi le coût de cette distinction
en observations de joueurs de champ avec une équipe rejetées. Le temps et la VRAM des nouvelles têtes sont
mesurés séparément du coût historique de la chaîne complète.

Le choix expérimental se fait sur la macro-F1 développement, avec le nom d'encodeur comme départage stable.
L'activation demanderait ensuite une macro-F1 finale supérieure au pipeline existant, aucune trajectoire
confirmée arbitre, gardien, staff, ramasseur ou autre admise dans une équipe de champ, et au plus 5 % des
observations déjà classées de joueurs de champ rejetées. Les six classes connues doivent être représentées
dans l'apprentissage et l'évaluation. Une relecture humaine des annotations est nécessaire avant toute
validation académique. Les seuils sont gelés sur la partition finale.

La démonstration de référence suit ses [critères dédiés](visualiseur-criteres-demonstration.md). La couverture
et les résultats du banc de rôles ne valident pas une démonstration.

### Comparaison exploratoire multimodale

Après le premier passage supervisé, on ajoute une comparaison exploratoire, sans ajuster les deux
candidats ni changer le banc principal. Qwen3.5-0.8B reçoit les mêmes trois recadrages assemblés dans
l'ordre temporel, sans indication d'identité, de match, de position ou d'équipe. Le texte de la question
et la correspondance des sept lettres sont gelés dans le
[script](../../analysis/validation/benchmark_roles_qwen.py) avant son exécution. Une seule inférence
par trajectoire, sans apprentissage, en bfloat16. Le score est la probabilité conditionnelle sur les
sept lettres au premier jeton. On applique les seuils 0,60 et 0,15 déjà définis, sans adaptation
à l'évaluation. Les scores de développement et évaluation sont rapportés séparément. Aucune
activation à partir de cet essai exploratoire.
