# Critères d'une démonstration réelle de référence

Fixés le 29 novembre 2026, **avant** toute mesure des modèles candidats et des nouvelles vidéos, pour ne
pas les ajuster aux résultats. Une démonstration réelle ne devient la démonstration ouverte par défaut que
si elle remplit **tous** les critères ci-dessous ; sinon elle reste dans la galerie avec ses verdicts, ou en
sort. Ces seuils ne sont pas abaissés pour faire passer une vidéo.

## 1. Droits

- Vidéo déposée par son auteur sur Wikimedia Commons comme création personnelle, sous CC0, CC BY ou CC BY-SA ;
  aucune demande de suppression ni revue de licence en cours, relu par l'API de Commons.
- Ni retransmission télévisée, ni mineurs identifiables au premier plan.
- Source, auteur, licence, modifications et empreintes inscrits dans `demo/media-licenses.json` et `SOURCE.md`.

## 2. Calibration du terrain

Mesures sur des images réparties régulièrement dans le clip (au moins une par seconde analysée).

| Mesure | Définition | Seuil |
| --- | --- | --- |
| Alignement des lignes | Moyenne harmonique de deux parts, à 4 px près : les points des marquages du terrain (105 × 68 m, loi 1), projetés tous les 20 cm par la calibration, qui tombent sur une ligne blanche détectée (précision), et les pixels de ligne détectés qu'une ligne projetée explique (rappel) ; points hors de l'image, hors de la pelouse ou sur un joueur exclus ; image comptée si au moins 200 points sont visibles | médiane ≥ 0,60 sur les images acceptées |
| Calibrations acceptées | Part des images analysées dont la calibration est affichée | ≥ 60 % |
| Calibrations fausses acceptées | Images acceptées dont une confusion connue s'aligne à 0,10 près aussi bien que la calibration : décalage de 52,5 m le long du terrain (ligne médiane prise pour une ligne de but) ou de 41,5 m (rond central pris pour un arc de réparation) | ≤ 5 % |
| Contrôle visuel | Lignes du terrain projetées sur au moins cinq images, regardées une à une | aucune erreur de repère (ligne médiane prise pour une ligne de but, surface pour le rond central, terrain retourné) |

L'alignement ne demande aucune annotation : il compare la géométrie projetée aux lignes visibles. Outil :
[`analysis/validation/line_alignment.py`](../../analysis/validation/line_alignment.py), testé sur une image
synthétique à vérité connue (`analysis/tests/test_line_alignment.py`).

**Amendement du 29 novembre 2026, avant toute mesure sur une vraie vidéo.** La première définition (précision
seule, fausse si inférieure à 0,30) a échoué à la validation de l'outil sur l'image synthétique : la confusion
de la ligne médiane et de la ligne de but y obtient 0,59 de précision, plus qu'un décalage de 1 m (0,48),
parce que les lignes de touche restent alignées. L'alignement retenu est la moyenne harmonique de la précision
et du rappel (1,00 pour la vraie calibration, 0,53 pour un décalage de 1 m, 0,45 pour la confusion), et une
calibration est fausse quand une confusion connue s'aligne aussi bien qu'elle. Le seuil de 0,60 est inchangé.

**Second réglage de l'outil, le même jour.** Une première mesure des calibrations publiées a montré, par
superposition sur une image d'Altınordu, que la détection ne trouvait pas les vraies lignes, fines et pâles de
loin : le filtre de saturation les écartait (la compression les teinte de vert). Détection réglée sur cette
image (chapeau haut-de-forme de 7 px, seuil 12, pelouse resserrée de 4 px, petits points retirés), puis contrôlée
par superposition ; toutes les comparaisons du banc ont été faites ensuite, avec ce réglage, pour toutes les
méthodes. Les seuils des critères n'ont pas changé.

## 3. Équipes

Planche d'une vignette par trajectoire de joueur suivie sur au moins 8 images, contrôlée une à une.

| Mesure | Seuil |
| --- | --- |
| Observations de joueurs avec une équipe | ≥ 85 % |
| Trajectoires classées dans la mauvaise équipe | ≤ 5 % des trajectoires classées |
| Arbitres, gardiens ou personnes hors jeu rangés dans une équipe de joueurs de champ | 0 sur la planche, gardiens exceptés s'ils sont signalés comme tels |
| Équipes inversées (arbitres contre joueurs, ou équipe coupée en deux) | aucune |

## 4. Suivi et positions

| Mesure | Seuil |
| --- | --- |
| Durée médiane d'une trajectoire | ≥ 2 s |
| Déplacements invraisemblables (plus de 12 m/s entre deux mesures) | ≤ 10 % |
| Trajectoires qui passent d'un joueur à l'autre, sur la planche | ≤ 5 % |
| Synchronisation vidéo, suivi et terrain 3D | vérifications « Vidéo réelle » de `npm run test:e2e` réussies |

## 5. Reproductibilité

- Analyse lancée sur le code commité, empreinte des modules d'analyse et des poids dans le manifeste
  (`analysis_signature`), poids épinglés par SHA-256.
- Temps de traitement contrôlé (pas de mise en veille pendant l'analyse).
- Toute vérification visuelle dit qui l'a faite (assistant ou personne de l'équipe).

## 6. Ce que mesure chaque critère, et ce qu'il ne mesure pas

L'alignement des lignes mesure la cohérence de la calibration avec l'image, pas l'exactitude en mètres :
une annotation de repères sur quelques images reste la seule mesure absolue, et elle est faite quand elle est
possible. Les contrôles d'équipes et d'identités sont visuels et faits par l'assistant, sans vérité de terrain.
