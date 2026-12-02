# Remise en jeu et attaque · SoccerTrack v2, M2 (117093)

Vidéo de **Atom Scott, Ikuma Uchida, Kento Kuroda, Yufi Kim et Keisuke Fujii — SoccerTrack v2**. Le panorama fixe montre une remise en touche, du jeu ouvert puis une attaque. Les auteurs indiquent avoir obtenu le consentement des joueurs universitaires et l’approbation du comité d’éthique. [Présentation de SoccerTrack v2](https://atomscott.github.io/SoccerTrack-v2/) · [Article et protocole](https://arxiv.org/html/2508.01802v2)

## Droits

La notice `LICENSE-DATA` couvre les vidéos et annotations du miroir officiel Google Drive et autorise redistribution et adaptation avec attribution. Licence vérifiée le 2 décembre 2026. Le code des auteurs a sa propre licence MIT. [Notice des auteurs](https://github.com/AtomScott/SoccerTrack-v2/blob/a752d294df2a0e816e827b70f284980698f5a50e/LICENSE-DATA) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) · [Vidéo d’origine](https://drive.google.com/file/d/1qcOv7Ub9ju5qXzx_9FeIY3jkmrFWQyZ8/view)

## Extrait et empreintes

Images vidéo source 100 à 849 incluses, soit 4 à 34 s depuis la première image vidéo du clip MOT. La piste audio a été retirée et la vidéo réencodée en H.264 sans changement de dimensions, en 4096 × 1080 à 25 images/s. L’affiche et la vignette proviennent de l’image 610 de l’extrait. L’analyse porte sur les octets d’extrait ci-dessous.

| Donnée | SHA-256 |
| --- | --- |
| Clip MOT d’origine, 304 980 773 octets | `dfe2260aaed37dacc98204b76f6f8e0f31604f8e7342926b6586e677abc91e43` |
| Extrait `video.mp4`, 34 560 584 octets | `1a9601f515bf02c4cd5d18443526b342d153efe30ccf41550f0727eccaa843d9` |
| Index des trajectoires `tracks.json` | `32d6965a63bf0b5d0f15002103937f9cd141b7e7449a631c8998791b7605e0e2` |

Le [manifeste](manifest.json) donne les empreintes des segments de suivi. Les affiches et la vignette sont épinglées dans le [registre des droits](../../media-licenses.json). Commande exécutée avec FFmpeg 9.1.

```sh
ffmpeg -i upstream.mp4 -map 0:v:0 -vf "trim=start_frame=100:end_frame=850,setpts=N/(25*TB)" -an -c:v libx264 -preset fast -crf 19 -movflags +faststart video.mp4
```

## Données de comparaison

Les trajectoires sont des résultats du pipeline local. Les positions, rôles et équipes de référence viennent séparément de GSR. Les pieds de référence se trouvent dans les boîtes du clip MOT. Les outils de détection et suivi, la calibration et la correction des maillots n’utilisent ni boîtes MOT ni joueurs GSR. [MOT](https://drive.google.com/file/d/1BHUMvKZWzJyX0uQ73_7A-e4HtXjUk5p7/view) · [GSR v1.3, première mi-temps](https://drive.google.com/file/d/18fRzxM5vEExz0WXOxVqGoOIPeEEFaur2/view) · [Paramètres optiques](https://drive.google.com/file/d/19s0CeO4_xhegQKXuDq0LHBHVILvqDDul/view) · [Repères du terrain](https://drive.google.com/file/d/1k5hl4jVzlgB4AN-lSs35VpPW7elz4cha/view)

La [recette M2](../../../docs/visualiseur/visualiseur-galerie.md#mesures-et-reproduction-de-m2) explique la validation et reproduit les mesures. Le ballon reste visible dans la vidéo. Le suivi publié masque les détections du ballon faute de référence indépendante. La position estimée des joueurs est disponible, sans vitesses, distances ni possession.
