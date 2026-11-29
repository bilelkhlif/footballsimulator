# Banc de calibration du 29 novembre 2026

Question : la calibration du terrain des démonstrations réelles est-elle juste, et un modèle libre plus
récent fait-il mieux sur le même matériel ? Critères fixés avant la mesure :
[visualiseur-criteres-demonstration.md](visualiseur-criteres-demonstration.md). Données brutes résumées :
[validation-calibration-2026-11-29.json](../validation/validation-calibration-2026-11-29.json).

## Méthode

- **Mesure.** Alignement des lignes ([`line_alignment.py`](../../analysis/validation/line_alignment.py)) : les
  marquages d'un terrain de 105 × 68 m, projetés par la calibration, comparés aux lignes blanches détectées
  dans l'image (précision, rappel, moyenne harmonique), et confusions connues (décalages de 52,5 m et 41,5 m le
  long du terrain). Validée sur une image synthétique à vérité connue, puis sur une vraie image par
  superposition ; la détection des lignes a été réglée sur cette vraie image avant toute comparaison.
- **Images.** Une par seconde analysée, les mêmes pour les deux méthodes
  ([`compare_calibration.py`](../../analysis/validation/compare_calibration.py)).
- **Matériel.** RTX 2050 (4 Go), pilote 566.07, torch 2.14.1+cu126, sans autre charge.

## Méthodes

| Méthode | Version | Licence du code | Licence des poids | Données d'entraînement |
| --- | --- | --- | --- | --- |
| Calibration publiée : Roboflow Sports, 32 points, puis stabilisation | `football-pitch-detection.pt` (empreinte dans `analysis/models.lock.json`) | MIT (sports), AGPL-3.0 (Ultralytics) | voir `analysis/models.lock.json` | Roboflow Universe |
| PnLCalib | v1.0.0, commit `42088864` (26/10/2026) ; poids `SV_kp`, `SV_lines` | GPL-2.0 ou ultérieure, compatible avec l'AGPL-3.0 du serveur | CC BY 4.0 | SoccerNet-Calibration, sous un accord de recherche expiré : « les poids ne contiennent aucune image et ne portent aucune autre restriction » (README, relu le 29 novembre 2026) |

PnLCalib n'est pas copié dans le dépôt : son code et ses poids sont lus dans un dossier local, poids vérifiés
par SHA-256 et chargés en mode restreint (`weights_only=True`). La recherche du 17 novembre le laissait de côté
faute de licence claire pour ses poids ([opensource-research.md](opensource-research.md)) : ce point est levé.

## Résultats

Alignement médian des images acceptées (seuil des critères : 0,60) ; part des images acceptées ; part des
acceptées jugées confondues (seuil : 5 %).

| Démonstration | Publiée : alignement, acceptées, confondues | PnLCalib : alignement, acceptées, confondues |
| --- | --- | --- |
| Samsunspor–Altınordu (par défaut) | 0,21 · 100 % · 100 % | **0,69 · 100 % · 0 %** |
| Samsunspor–Fenerbahçe | 0,11 · 61 % · 100 % | 0,21 · 100 % · 87 % |
| Samsunspor–Trabzonspor | 0,09 · 56 % · 100 % | 0,14 · 38 % · 100 % |
| Samsunspor–Rizespor | 0,11 · 100 % · 100 % | aucune calibration |
| Brésil–Afrique du Sud | 0,04 · 82 % · 100 % | aucune calibration |
| France–Allemagne | 0,08 · 92 % · 100 % | aucune calibration |
| Match synthétique (contrôle) | **1,00** · 91 % · 0 % (exacte par construction) | 0,06 · 34 % · 100 % (images de synthèse, hors du domaine du modèle) |

PnLCalib : 0,5 à 0,8 s par image, 1,9 Go de mémoire GPU au plus.

**Ce que cela dit.**

1. **Aucune calibration publiée ne tient** : même celle d'Altınordu, jugée « approximative » au contrôle visuel du
   25 novembre, s'écarte des lignes de 30 à 40 px (2 à 3 m) sur la surface de réparation, vérifié par
   superposition. Les verdicts « rejetée » des cinq autres sont confirmés.
2. **PnLCalib corrige la vue haute d'Altınordu** : sa projection suit la surface, l'arc, la surface de but et les
   deux lignes de touche, vérifié par superposition sur deux images. Il ne sauve pas les vues basses ou serrées,
   où il ne produit rien ou se trompe.
3. **La mesure le confirme sans annotation**, et elle le dirait aussi pour un autre modèle candidat.

## Vidéos candidates

Recherche sur Wikimedia Commons (vidéos, création personnelle, CC0 / CC BY / CC BY-SA, 720p, 20 s au moins) :
81 fichiers « création personnelle », 17 examinés sur vignette, le reste hors sujet.

| Vidéo | Droits | Vue | Résultat |
| --- | --- | --- | --- |
| [Tizenegyes.ogv](https://commons.wikimedia.org/wiki/File:Tizenegyes.ogv) — Hongrie–Uruguay, 15/11/2019, Puskás Aréna | Elekes Andor, création personnelle, CC BY-SA 4.0, aucun signalement | haute, large, rond central visible | PnLCalib : alignement 0,45 (joueurs exclus), 96 % acceptées, 4,5 % confondues. **Refusée** (seuil 0,60) : lignes pâles sous l'éclairage ; la superposition semble plausible, mais rien ne le prouve |
| [Arsenal Kyiv – Vorskla Poltava, 18/03/2019](https://commons.wikimedia.org/wiki/File:FC_Arsenal_Kyiv_vs_FC_Vorskla_Poltava_18-03-2019_(penalty_kick_for_Arsenal_Kyiv).webm) | Visem, création personnelle, CC BY-SA 4.0 | haute, lointaine, de nuit | PnLCalib : aucune calibration. **Refusée** |
| 1. FC Hofer Filmtage – Hofer Filmwelt (10/2026, 4K) | création personnelle, CC BY-SA 4.0 | au bord du terrain | **Écartée** sur vignette : vue basse |
| Coupe du monde U-17 féminine 2018 | création personnelle | tribune | **Écartée** : joueuses mineures |
| Autres (beach soccer, cérémonies, vues verticales, football américain) | — | — | hors sujet |

## Ce qui n'a pas été lancé, et pourquoi

| Candidat | Raison |
| --- | --- |
| TVCalib (MIT) | une optimisation par image, trop lente pour le GPU de 4 Go à la cadence d'analyse ; PnLCalib reprend son approche avec un réseau |
| No Bells, Just Whistles | GPL-2.0 seule : incompatible avec l'AGPL-3.0 dans un même programme |
| SoccerNet Game State Reconstruction (sn-gamestate) | GPL-3.0, données sous accord de non-divulgation, chaîne trop lourde pour 4 Go |
| RF-DETR (détection) | pas de poids football officiels ; poids de la communauté à la provenance non vérifiée ; la détection n'est pas le goulet mesuré |
| BoT-SORT, OC-SORT | déjà rejoués sur les détections enregistrées : aucun ne supprime les échanges d'identité sans fragmenter ([identites-contacts.md](identites-contacts.md)) |

## Suite

- Intégrer PnLCalib à l'analyse comme méthode de calibration au choix, chaque image filtrée par la même
  mesure (alignement et confusions) : une vue ambiguë est refusée au lieu d'afficher une homographie plausible
  mais fausse.
- Corriger le classement des équipes d'Altınordu (arbitres en cyan contre tous les joueurs), seule démonstration
  dont la calibration passe désormais les critères.
- Tant que ces deux points ne sont pas faits et vérifiés, aucune démonstration réelle ne remplit les critères :
  la galerie garde ses verdicts affichés.
