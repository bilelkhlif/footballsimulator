# Match universitaire au Japon — SoccerTrack v2, match M7 (128057)

Vidéo de **Atom Scott, Ikuma Uchida, Kento Kuroda, Yufi Kim et Keisuke Fujii — SoccerTrack v2**. Le plan panoramique fixe montre le début du match M7, identifié par `128057` dans le jeu de données. Les chercheurs indiquent que les joueurs universitaires ont donné leur consentement et que le comité d’éthique universitaire a approuvé la collecte. [Présentation du jeu de données](https://atomscott.github.io/SoccerTrack-v2/) · [Publication scientifique](https://arxiv.org/abs/2508.01802)

## Droits

Le fichier `LICENSE-DATA` de SoccerTrack v2 (révision `a752d294df2a0e816e827b70f284980698f5a50e`) couvre explicitement les vidéos et les annotations du miroir officiel Google Drive et autorise leur redistribution et adaptation avec attribution. Vérifié le 1er décembre 2026. Le code des auteurs suit une licence distincte. [Notice des auteurs](https://github.com/AtomScott/SoccerTrack-v2/blob/a752d294df2a0e816e827b70f284980698f5a50e/LICENSE-DATA) · [Licence CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) · [Vidéo source](https://drive.google.com/file/d/1ytY7us9G0b04NbEszBex1Bxb9gmt0_2K/view)

## Extrait

Extrait des 726 premières images du clip MOT (29,04 s, 4096 × 1080, 25 images/s). L’audio a été retiré et la première image ramenée à 0 s, sans réencodage. Affiche et vignette tirées de l’extrait.

| Donnée | SHA-256 |
| --- | --- |
| Clip MOT d’origine, 291 142 915 octets | `07a501b03b6e6a1fb1996175d49777413830a2b08833bfe54df8d9ad28417e03` |
| Extrait `video.mp4` | `3f245b6cafcdd1c3f507f5c62639649933c9beb246b29f595aa96c986819cbfe` |
| Échantillons vidéo compressés des 726 images, identiques à ceux de la source | `177926d3489385fcabd35475a7e12541b8da8d37783a82540d4f62b36ae1d670` |

Les empreintes de l’affiche et de la vignette sont dans le [registre des droits](../../media-licenses.json).
Les commandes suivantes reproduisent l’extrait à l’octet près avec FFmpeg 9.1. Le clip d’origine, à enregistrer comme `upstream.mp4`, a une piste audio qui démarre 0,99 s avant sa piste vidéo. La deuxième commande ramène la première image à 0 s.

```sh
ffmpeg -i upstream.mp4 -t 30 -map 0:v:0 -c copy -movflags +faststart raw.mp4
ffmpeg -copyts -start_at_zero -i raw.mp4 -map 0:v:0 -c copy -movflags +faststart video.mp4
ffmpeg -i video.mp4 -map 0:v:0 -frames:v 726 -c copy -f hash -hash sha256 -
```

## Données de comparaison

Le fichier MOT décrit les 22 joueurs, gardiens compris, par image du clip à partir de zéro. Le jeu GSR v1.2 fournit des positions et rôles de référence, avec des boîtes d’image estimées à partir des positions et un indice vidéo à partir de un. Les annotations livrées avec la vidéo de la mi-temps et celles du clip MOT ont des conventions distinctes. Le recoupement visuel entre les deux sources sert à documenter leur accord sur l’extrait. Les mesures gardent les limites du jeu de données, notamment pour la projection et les identités. [Annotations MOT de M7](https://drive.google.com/file/d/1ZGIPaZA1wpPjAEj-GlX_sGPVGZKPayRb/view) · [Jeu GSR v1.2](https://huggingface.co/datasets/atomscott/soccertrack-v2) · [Annotations GSR de M7](https://drive.google.com/file/d/1WDo9Z_UIfyzFo6R0yAzbVsem70X5hiZ5/view)

Les annotations MOT et GSR de cet extrait ne couvrent pas les arbitres et le ballon. Codex a repéré directement sur treize images vidéo les officiels visibles et les centres des ballons identifiables, sans charger les prédictions du pipeline. Ces observations portent sur 25 apparitions d’officiels et huit positions du ballon dans l’image. Elles restent à relire par l’équipe et ne déterminent aucune position du ballon en mètres. [Observations et coordonnées](../../../analysis/validation/soccertrack-m7-annotations-observer.json)
