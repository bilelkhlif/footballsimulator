# Analyse tactique des déplacements

La vidéo reste au centre de l’espace de travail. Sur un grand écran, le terrain et les informations
du moment prennent place à côté. Le bouton du terrain permet de l’incruster dans la vidéo et de le
replacer, l’agrandir, le tourner, le verrouiller ou le réduire. La galerie garde les deux extraits
SoccerTrack. [Galerie et validation des matchs](visualiseur-galerie.md)

1. Choisissez un **moment clé** pour afficher la même image dans la vidéo et le terrain. Le panneau
   indique l'équipe, les identifiants suivis et les mesures qui ont motivé le constat.
2. **Rejouer le mouvement** lit son intervalle à la vitesse choisie, puis s’arrête à la dernière
   image de la fenêtre. Si la lecture se bloque, le lecteur recharge une fois la même vidéo au
   dernier instant atteint. Un message signale un nouvel échec. Utilisez **Masquer les tracés** pour
   retrouver immédiatement le terrain seul.
3. **Exporter les moments** télécharge le rapport JSON du match ouvert. Les temps sont exprimés
   en secondes depuis le début de la vidéo et les coordonnées sont en mètres du plan du terrain.

Le calque affiche le contour gris de début, le contour et la surface verte de fin et des anneaux sur
les trajectoires visibles du moment. Une flèche indique le déplacement d’ensemble aux moments où ce
déplacement est estimé. L'affichage masque les tracés lors d'une coupure, d'une image sans calibration
ou quand trop peu des trajectoires retenues restent visibles. Les panneaux de détails restent
repliés si aucun joueur ou moment n'est choisi. [Code du visualiseur](../../src/visualizer/README.md)

## Interprétation et contrôle

Les clips montrent 7 moments sur M7 et 11 sur M2. Les variations de largeur et d’espacement y
décrivent les joueurs effectivement suivis. Un déplacement collectif décrit la même cohorte au début
et à la fin de l’intervalle. Il ne suffit pas à attribuer une intention, un système de jeu, un
déclenchement de pressing ou une contre-attaque. Les passes, tirs, possession et projection du ballon
restent indisponibles dans la chronologie.

Les rapports de démonstration sont comparés aux positions indépendantes de SoccerTrack GSR, après
appariement aux boîtes MOT. Les constats dont les acteurs ou les mesures ne concordent pas restent
hors du site de démonstration. Les analyses locales produisent des estimations à partir du seul suivi
de la vidéo téléversée. L'interface indique cette différence dans les observations. Les mesures de
calibration et la provenance de chaque vidéo sont accessibles sous les détails.
[Contrôle sur M7](../validation/soccertrack-m7-tactical-evidence.json) · [Contrôle sur M2](../validation/soccertrack-m2-tactical-evidence.json)

Le moteur parcourt des fenêtres continues de 3,2 s, avec une cohorte d’au moins six joueurs
de champ suivis. Il mesure la largeur et la profondeur entre les quantiles 10 et 90 %, l’espacement
au coéquipier le plus proche et le déplacement du centre médian. Il ignore les coupures, la
calibration refusée et les identités incertaines. Le contrôle indépendant vérifie le sens et
l’ordre de grandeur du changement, avec les mêmes instants et joueurs. Les seuils sont documentés
dans le [calcul](../../analysis/football_analysis/tactical_events.py) et le
[contrôle séparé](../../analysis/validation/tactical_reference.py).

| Match | Constats corroborés | Plus grand écart du changement retenu | Plus grand p90 des positions avant/après |
| --- | ---: | ---: | ---: |
| M7 | 7 sur 8, déplacements collectifs | 0,93 m | 2,34 m |
| M2 | 11 sur 14, déplacements, largeur et espacement | 1,60 m | 2,99 m |

Sur M2 à 5,60 s, l’écart au coéquipier le plus proche diminue de 3,19 m dans le suivi et de
3,31 m dans GSR. À 9,60 s, la largeur diminue de 8,62 m dans le suivi et de 8,91 m dans GSR.
Les quatre candidats écartés ne permettaient pas d’associer assez régulièrement les mêmes
trajectoires aux joueurs de référence.

Depuis `analysis/`, les preuves et les rapports peuvent être produits dans des fichiers de recette.

```bash
python -m validation.tactical_reference ../demo/matches/soccertrack-m7 --labels validation --evidence m7-evaluation.json --approved m7-rapport.json
python -m validation.tactical_reference ../demo/matches/soccertrack-m2 --labels validation --evidence m2-evaluation.json --approved m2-rapport.json
```

## Vidéos longues

L’analyse locale conserve le téléversement sur disque, l’interruption et la reprise des tâches,
et la lecture des segments déjà disponibles. Le visualiseur lit le rapport tactique lorsque la
publication des segments est terminée. Le serveur calcule le rapport à partir des segments prêts
dans SQLite, sans charger le document de suivi complet en mémoire. Le rapport est optionnel dans
l’export statique. [Serveur et installation](../../analysis/README.md)

### Essai de charge de 90 minutes

L’entrée répète un proxy de l’extrait réel M2. Elle n’est pas distribuée dans la galerie. Le fichier
H.264 mesure 88 671 869 octets et contient 135 002 images à 25 i/s, en 640 × 168. Il isole les effets
de la durée pour la lecture, l’interruption et la reprise.

| Opération mesurée | Résultat |
| --- | --- |
| Décodage FFmpeg avec deux fils | 37,175 s pour 135 002 images, pic RSS de 32,4 Mio |
| Téléversement HTTP local | 0,587 s |
| Stockage avec observations M2 préexistantes | 33 750 observations écrites avant l’interruption à 71,149 s, puis 84,184 s de la reprise à la fin |
| Analyse persistée | 67 500 images de suivi à 12,5 i/s dans 540 segments, SQLite 81 920 000 octets, pic RAM du banc de 142 Mio |
| Rapport tactique | 30,436 s au premier calcul et 0,042 s depuis le cache, plafonné à 256 constats |
| Export de suivi et vérification | 99,954 s pour 67 500 images |
| Nouvelle inférence CUDA sur le proxy à 0,1 i/s | 154,22 s de bout en bout et 405 Mio de mémoire GPU allouée au maximum. Aucun suivi de joueur exploitable à cette résolution et cadence |

Cet essai n’établit ni l’exactitude tactique sur un match entier, ni le temps d’une analyse neuve à
la résolution et cadence de publication. Le banc de stockage rejoue les observations existantes.
L’inférence neuve utilise un réglage réduit pour tester le parcours sur la durée complète. Le
calcul nominal à 12,5 i/s reste mesuré séparément sur les extraits de 29 et 30 s.

Dans Chrome, le serveur a rouvert la tâche terminée et chargé les instants 32,40, 2 702,80 et
5 390,40 s. Les instants de la vidéo et de la fenêtre d’analyse coïncidaient aux centièmes
affichés. La fenêtre n’a pas dépassé 215 images chargées. Un moment près de la fin a ouvert et
surligné le suivi à 5 391,60 s.

Générez l’entrée répétée à partir de M2, puis exécutez le banc dans le dossier `analysis/`.

```bash
ffmpeg -i video.mp4 -vf scale=640:168 -an -c:v libx264 -threads 1 -preset fast -b:v 150k -maxrate 200k -bufsize 400k -movflags +faststart m2-stress-proxy.mp4
ffmpeg -stream_loop -1 -i m2-stress-proxy.mp4 -t 5400 -an -c copy -movflags faststart m2-repeat-workload-90min.mp4
python -m validation.benchmark_tactical_workload m2-repeat-workload-90min.mp4 ../demo/matches/soccertrack-m2 dossier-essai
python -m football_analysis analyse m2-repeat-workload-90min.mp4 --fps 0.1 --device cuda:0 -o dossier-essai-cuda.sqlite
```

Les déplacements tactiques restent à vérifier sur d’autres matchs, avec la couverture et la
calibration de chaque vidéo. [Sources et méthodes étudiées](visualiseur-tactique-sources.md)

## Captures

[Avant, galerie Task 10](../images/visualiseur/galerie-soccertrack-desktop.png)
· [Après, ordinateur](../images/visualiseur/moments-soccertrack-desktop.png)
· [Tablette](../images/visualiseur/moments-soccertrack-tablette.png)
· [Téléphone](../images/visualiseur/moments-soccertrack-mobile.png)
· [Incrustation](../images/visualiseur/moments-soccertrack-incrustation.png)
· [Thème clair](../images/visualiseur/moments-soccertrack-clair.png)
