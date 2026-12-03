# Dossier d'évaluation — Football Simulator

Point d'entrée pour l'évaluation du projet du module « WebXR : réalité augmentée et calcul spatial »
(SUP'COM, INDP3-SIA, 2026–2027). Équipe : Iyed Rachdi, Bilel Khlif, Ghassen Dalleji. Encadrant :
Dr. Ing. Mohamed-Bécha Kaâniche. Le présent dossier couvre la version académique et conserve l'historique de la recette
`release/professor-final`. Depuis le 3 décembre 2026, `main` comprend également la galerie
SoccerTrack M7/M2 et la PR #50 (moments géométriques, tracés WebGPU et chronologie).
Les PR de recherche #43–#45 restent expérimentales et séparées.

- **Version à évaluer** : [version publiée depuis `main`](https://bilelkhlif.github.io/footballsimulator/) ; conserver le [protocole de recette](validation/recette.md) pour les vérifications natives.
- **Site public** : https://bilelkhlif.github.io/footballsimulator/ (GitHub Pages).
- **Code** : https://github.com/bilelkhlif/footballsimulator

## 1. Ordre de lecture

| # | Document | Temps | Ce qu'on y trouve |
|---:|---|---|---|
| 0 | [README](../README.md), partie « Commencer ici — Guide pour l'enseignant » | 2 min | Les douze questions de l'évaluation, chacune avec son lien vers le code ou le document |
| 1 | [README](../README.md), partie « En deux minutes » | 2 min | Le projet, son état, ce qui reste |
| 1 bis | [Architecture](architecture.md) et [guide du code](guide-du-code.md), section 0 | 10 min | Diagramme d'ensemble, rôle de chaque dossier et de chaque module, avec ses tests |
| 2 | Ce dossier | 5 min | Preuves, résultats, limites, risques |
| 3 | [Conformité au cahier des charges](conformite-cahier-des-charges.md) | 10 min | 54 exigences : statut, implémentation, preuve, test, contributeur |
| 4 | [Guide de démonstration](guide-demonstration-soutenance.md) | 5 min | 20 étapes avec replis, questions du jury |
| 5 | [Explications techniques](architecture/explications-techniques.md) | 10 min | WebGPU, WebXR, génie logiciel, IA |
| 6 | [Matrice des contributions](matrice-contributions-academiques.md) et [ATTRIBUTION.md](../ATTRIBUTION.md) | 10 min | Qui a fait quoi, avec quelle preuve ; usage de l'IA |
| 7 | [Recette](validation/recette.md) | 5 min | Protocole physique P0 à P12, à exécuter sur téléphone |
| 8 | [Rapport final](academic/rapport-final.md), [UML](architecture/uml.md), [manuel](guides/manuel-utilisateur.md), [sprints](academic/sprint-1.md) | selon besoin | Livrables du cahier (§5.4) |

## 2. Livrables du cahier (§5.4)

| Livrable | Où | État |
|---|---|---|
| Cahier conceptuel (UML : cas d'utilisation, séquence, déploiement) | [uml.md](architecture/uml.md) | Livré |
| Code source | dépôt ; `index.html`, `src/main.mjs`, `src/tactics/formations.mjs`, `manifest.json`, `sw.mjs` | Livré |
| Documentation technique | README, [architecture.md](architecture.md), [guide-du-code.md](guide-du-code.md), [explications-techniques.md](architecture/explications-techniques.md) | Livré |
| Manuel utilisateur illustré | [manuel-utilisateur.md](guides/manuel-utilisateur.md) | Livré |
| Vidéo de 5 minutes au plus | [storyboard et voix off](guides/video-demonstration.md) | **À tourner par l'équipe** |
| Paquet GitHub Pages | publication depuis `main` sur GitHub Pages | Déployé après la fusion de la PR #50 ; statut de la publication à vérifier dans Actions |

## État d'intégration au 3 décembre 2026

- La [PR #50](https://github.com/bilelkhlif/footballsimulator/pull/50) est fusionnée dans `main` au commit `c2bc717b93935e38938d39606fb74aacab2e2ea6`. La série de tests GitHub post-fusion a réussi ; le statut Pages se vérifie dans [Actions](https://github.com/bilelkhlif/footballsimulator/actions).
- La galerie publique comprend M7 (29,04 s) et M2 (30 s). La [documentation de validation](visualiseur/visualiseur-galerie.md) distingue leurs écarts de position et limitations.
- La PR #50 apporte 18 moments de **géométrie collective** corroborés sur les deux clips (7 sur M7, 11 sur M2), avec rejeu, superpositions WebGPU et export JSON. Ce ne sont pas des évaluations validées d'intentions, de pressing, de possession ou de choix tactiques. [Protocole et limites](visualiseur/visualiseur-moments.md).
- Les résultats de campagne déclarés pour PR #50 sont de 475 tests JavaScript, 256 contrôles Chrome et 163 tests Python ; les quatre contrôles GitHub sur son commit ont réussi. Ils ne remplacent pas les vérifications sur téléphone Android réel.
- L'essai de 90 minutes a réutilisé des observations M2 pour éprouver stockage, reprise, export et navigation. **Il ne valide pas l'inférence réelle d'un match entier inédit.**
- **Restent requis pour la soutenance** : recette native P0–P12 sur la version actuelle, mesure de stabilité et de fluidité AR, vidéo commentée de cinq minutes maximum et confirmations des contributions/assistants par les coauteurs. Ces éléments ne sont pas réputés achevés par la fusion.
- Les résultats chiffrés ci-dessous sont des références historiques datées, **pas** les chiffres de la version actuelle.

## 3. Résultats vérifiables

### Candidat du 1er décembre 2026

| Vérification | Résultat | Commande |
|---|---|---|
| Tests unitaires JavaScript et navigation | 451 réussis, aucun échec ni cas ignoré | `npm run test:unit` |
| Chrome sur PC | 235 vérifications réussies, dont coaching, visualiseur, AR émulée, hors-ligne, migration `sw.js` et réponses vidéo 206 | `npm run test:e2e` |
| Python | 151 tests réussis. Les 150 tests de `main` sont conservés, avec un contrôle ajouté pour les modules WebGPU du serveur local | `python -m unittest discover -s tests` dans `analysis/` |
| Paquet Pages sous `/footballsimulator/` | 92 fichiers JavaScript, six modules fournisseurs vérifiés, aucun chemin WebGL signalé par l’audit strict | `node tools/three-webgpu/audit-pages.mjs _site` |
| Rendu du paquet et cinq sessions IWER | Rendu WebGPU, ancres et déplacements vérifiés. Ressources GPU stables après les sorties. Aucune tentative de contexte WebGL, de couche XR WebGL ou de requête CDN | `node tests/three-webgpu-distribution.mjs _site` |
| Installation et mise à jour PWA | 94 réponses du cache vérifiées octet par octet. Ancien cache `af317fb3b1567c60` remplacé par `ceb9199a2c482994`. Première ouverture IWER réussie hors ligne dans les deux cas | `node tests/pages-webgpu-upgrade.mjs _site` |

Préparer `_site` avec `node tests/prepare-pages.mjs _site`. Les deux [distributions](../README.md#déploiement) sont reproductibles et vérifiées avec `--check`. La suite du candidat écarte les 21 tests Python expérimentaux des PR #43–#45. Les résultats de cette version sur téléphone restent à mesurer. [Recette native TECNO](validation/recette.md#6-liste-courte-pour-le-tecno-pova-6-pro-5g)

### Référence historique du 29 novembre 2026

Ces chiffres décrivent la réorganisation avant la migration WebGPU du paquet de soutenance.

| Suite | Résultat | Commande |
|---|---|---|
| Tests unitaires JavaScript | **447 réussis sur 447** (443 sur `main` avant la réorganisation, plus les contrôles de navigation et d'attribution) | `npm run test:unit` |
| Vérifications dans Chrome (3D, AR émulée, PWA, espaces, visualiseur) | **250 réussies sur 250**, aucune ignorée. Sur `main` (`fe3bb23`), la rotation du terrain en AR échouait 4 fois sur 6 : tolérance inférieure à la précision d'une ancre, corrigée | `npm run test:e2e` |
| Tests Python (analyse, export, stabilisation, référence, sécurité du serveur, équipes) | **150 réussis sur 150** | `python -m unittest discover -s tests` dans `analysis/` |
| Navigation du dépôt : liens, ancres, chemins cités, anciens noms `.js`, chaque module à deux clics du README | aucun problème | `node tests/navigation-check.mjs` |
| Attribution : chaque module cité dans ATTRIBUTION.md | 107 modules sur 107 | `tests/unit/attribution.test.mjs` |
| Parcours réel sur GPU (serveur local, interruption, arrêt brutal, reprise, lecture, export) | **12 étapes réussies sur 12** le 25 novembre, non relancé depuis (clip de 12 s sous CC BY-SA ; reprise après arrêt brutal comprise, 155 s) | `node tests/visualizer-local-ai.mjs <vidéo>` |
| Licences des fichiers (REUSE 3.3) | 485 fichiers sur 485 avec licence et droits ; la licence de chaque fichier déplacé est celle qu'il avait sur `main` | `reuse lint` |
| Garde des droits avant publication | vidéos, affiches et vignettes des six vidéos réelles conformes au registre relu | `npm run pages:prepare` |
| Performance (indicative, processeur ralenti 4 fois, RTX 2050) | 86,5 images/s en vue 3D, 66,7 en AR émulée ; 89 appels de dessin, 133 293 triangles depuis les footballeurs 3D (7 409 au sprint 6) | `npm run bench` |

Les tests vérifient aussi que les erreurs sont détectées : erreurs introduites volontairement aux sprints 5
et 6, toutes détectées. Les vérifications « AR » sont émulées (session WebXR de Chrome, IWER) : **elles ne
remplacent pas un essai sur téléphone.**

### Mesures historiques

| Mesure | Valeur | Conditions |
|---|---|---|
| Appels de dessin, terrain et 22 joueurs | 55 (115 avant l'instanciation) | `docs/academic/sprint-6.md` |
| Images par seconde en AR émulée | 62,5 | PC, processeur ralenti 4 fois ; indicatif |
| Chargement du tableau tactique | 0,69 s (médiane de 3 ; 1,76 s au premier chargement) | Chrome sur PC, serveur local, cache vide |
| Ouverture du visualiseur jusqu'à la première image de la démo | 1,40 s (médiane de 3) ; changement de démonstration par la galerie : 0,32 s | idem |
| Galerie : vignettes | 184 Kio au total ; chargées à la demande (loading=lazy) | sept vignettes JPEG 480 × 270 (26 novembre) |
| Vidéos de démonstration | 4,4 à 10,6 Mo pour les six vidéos réelles (45,4 Mo au total) ; 1,3 Mo pour la synthétique | H.264 720p, sans audio, jamais mises en cache par le Service Worker |
| Analyse GPU d'un clip de 15 à 30 s | 129 à 208 s (5,4 à 9,0 fois la durée) | RTX 2050 4 Gio, PyTorch 2.14.1+cu126 ; pic PyTorch 627 Mio ; six analyses du 26 novembre |

### Analyse vidéo : la correction mesurée sur les jeux historiques

| Vidéo | Déplacements > 12 m/s, avant → après stabilisation | Calibration (contrôle visuel) |
|---|---|---|
| Samsunspor–Altınordu 2023 | 29,2 % → 5,0 % | approximative, positions 3D affichées |
| Brésil–Afrique du Sud 2016 | 52,9 % → 10,9 % | fausse, positions 3D masquées |
| France–Allemagne 2018 | 70,6 % → 11,2 % | fausse, positions 3D masquées |

Mêmes détections avant et après ; méthode et limites : [stabilisation-homographie.md](visualiseur/stabilisation-homographie.md).
Les trois vidéos ajoutées le 26 novembre ont aussi une calibration fausse, masquée ; aucun rejeu sans
stabilisation n'y a été fait.

### Analyse vidéo : le classement historique des équipes (26 novembre)

Contrôle visuel d'une planche par vidéo : une vignette par trajectoire de joueur suivie au moins
8 images, rangée selon l'équipe attribuée, et cinq images le long de chaque trajectoire douteuse. Ce
contrôle a été fait par l'assistant IA, sans revue humaine ; ce n'est pas une annotation de référence.

| Vidéo | Observations de joueurs avec équipe | Justes | Erreurs nettes | Trajectoires mêlées ou douteuses | Sans équipe | Verdict |
|---|---|---|---|---|---|---|
| Samsunspor–Trabzonspor 2025 | 93 % (45 % avant correction) | 73 | 3 | 3 | 6 | quelques erreurs |
| Samsunspor–Rizespor 2024 | 94 % | 28 | 1 | 1 | 5 | quelques erreurs |
| Samsunspor–Fenerbahçe 2025 | 96 % (87 % avant) | 53 | 3 | 4 | 6 | quelques erreurs |
| Brésil–Afrique du Sud 2016 | 90 % (53 % avant) | 52 | 3 | 2 | 10 | quelques erreurs |
| France–Allemagne 2018 | 85 % | 28 | 2 | 1 | 3 | quelques erreurs |
| Samsunspor–Altınordu 2023 | 99 % (88 % avant) | — | — | — | — | fausses : arbitres contre joueurs |

Audit interne sur huit vidéos de la DFL (suivis figés) inchangé : 444 justes, 0 erreur, 2 inconnus sur
446 observations ([analyse-incrementale.md](visualiseur/analyse-incrementale.md)).

## 4. Ce qui reste à faire, et par qui

| Reste | Pourquoi | Qui |
|---|---|---|
| Essais physiques P0 à P12 sur la version actuelle (stabilité d'une minute, 9 essais sur 10, 30 images/s, hors-ligne) | Le cahier exige des mesures sur téléphone ; les essais des 12 et 14 novembre portent sur des versions antérieures | Équipe |
| Vidéo de démonstration | Livrable du cahier (§5.4) | Équipe |
| Accord de licence de l'application académique | Œuvre collective : un seul coauteur ne peut pas la licencier ([LICENSING.md](../LICENSING.md)) | Iyed Rachdi, Ghassen Dalleji, Bilel Khlif |
| Déclarations d'Iyed Rachdi et de Ghassen Dalleji dans ATTRIBUTION.md | Huit entrées préparées d'après Git pour leurs PR (#26 à #41) ; l'usage d'un assistant, les consignes et les vérifications restent à déclarer par chacun | Iyed Rachdi, Ghassen Dalleji |


## 5. Risques pour l'évaluation, dits franchement

- **Validation physique** : l'AR de la version actuelle n'a pas été essayée sur téléphone. Tout ce qui est
  marqué « vérifié (émulé) » l'est dans Chrome sur PC.
- **Part de l'IA** : le code a été écrit par des assistants d'IA sur les consignes de Bilel Khlif ; c'est
  déclaré partout ([ATTRIBUTION.md](../ATTRIBUTION.md)). La contribution humaine documentée porte sur les
  spécifications, les arbitrages, la revue, les essais physiques et l'intégration.
- **Répartition dans l'équipe** : jusqu'au 25 novembre, tous les commits étaient publiés sous le nom de
  Bilel Khlif ; depuis, Iyed Rachdi (4 PR) et Ghassen Dalleji (5 PR) publient et fusionnent leur propre
  travail ([matrice des contributions](matrice-contributions-academiques.md)). Leurs déclarations d'usage
  d'un assistant sont préparées dans ATTRIBUTION.md mais **pas encore confirmées par eux** : tant qu'elles
  ne le sont pas, l'attribution n'est pas définitive.
- **Visualiseur** : extension hors cahier. La démo publique utilise un suivi synthétique ; elle montre
  la lecture et la synchronisation de l’interface. L’analyse des vidéos personnelles s’exécute sur
  le PC de l’utilisateur. Les six extraits réels et leurs mesures restent des références historiques
  exploratoires, sans validation de précision sportive. Aucun résultat des PR #43–#45 n’est promu
  comme fonctionnalité de cette version.
- **Dépendance Python** : le serveur local vérifie les empreintes des poids approuvés avant chargement. L'inventaire de sécurité documente la version utilisée et ses limites. [Sécurité du serveur](../analysis/README.md#sécurité)

## 6. Contributions et IA en bref

Cahier des charges : les trois membres. Pilotage, consignes, revue, fusions et essais physiques des sprints
1 à 6 et des extensions : Bilel Khlif ; réalisation du code, des tests et des documents correspondants :
Claude Code (5–29 novembre) et Codex (23–24 novembre), sur ces consignes. Depuis le 25 novembre : Iyed
Rachdi (sauvegarde automatique avec Claude Code, intégration continue, modèle football, situations) et
Ghassen Dalleji (tactiques enregistrées et partagées, footballeurs 3D, apparence, zones, mode présentation,
taille et rotation en AR), d'après Git ; leurs usages d'un assistant restent à déclarer par eux.
Détail et preuves : [matrice-contributions-academiques.md](matrice-contributions-academiques.md).
