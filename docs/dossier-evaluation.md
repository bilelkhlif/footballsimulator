# Dossier d'évaluation — Football Simulator

Projet du module « WebXR : réalité augmentée et calcul spatial » (SUP'COM, INDP3-SIA,
2026–2027). Équipe : Iyed Rachdi, Bilel Khlif, Ghassen Dalleji. Encadrant : Dr. Ing.
Mohamed-Bécha Kaâniche.

- **Application** — [Tableau tactique publié](https://bilelkhlif.github.io/footballsimulator/) et [visualiseur publié](https://bilelkhlif.github.io/footballsimulator/visualizer.html).
- **Version** — Le dossier d'acceptation indique le SHA vérifié, les mesures refaites et les preuves à fournir. [Campagne du 3 décembre 2026](validation/acceptation-soutenance.md)
- **Code** — [Dépôt GitHub](https://github.com/bilelkhlif/footballsimulator) et [guide du code](guide-du-code.md).

## 1. Ordre de lecture

| Étape | Document | Contenu |
|---|---|---|
| 1 | [README](../README.md) | Accès au code, au site et à la recette |
| 2 | [Conformité au cahier des charges](conformite-cahier-des-charges.md) | Exigences, statut, implémentation, preuves et responsabilités |
| 3 | [Rapport final](academic/rapport-final.md), [architecture](architecture.md) et [UML](architecture/uml.md) | Conception, composants, patrons et limites |
| 4 | [Présentation](academic/presentation/) et [guide de démonstration](guide-demonstration-soutenance.md) | Diapositives, QR code, scénario et préparation |
| 5 | [Guide d'installation](guides/installation-deploiement.md) et [manuel illustré](guides/manuel-utilisateur.md) | Lancement sur PC et sur téléphone, paquet et déploiement |
| 6 | [Recette](validation/recette.md) et [fiche TECNO](validation/tecno-fiche-releve.md) | Itinéraire physique, seuils et preuve à recueillir |
| 7 | [Attribution](../ATTRIBUTION.md) et [matrice des contributions](matrice-contributions-academiques.md) | Historique et confirmations personnelles |

## 2. Livrables du cahier (§5.4 et §7.3)

| Livrable | État | Preuve |
|---|---|---|
| Cahier conceptuel et code source | Diagrammes UML et sources navigables. Les fichiers applicatifs utilisent `.mjs` | [UML](architecture/uml.md) · [Sources](../src/README.md) |
| Documentation technique et manuel | Installation, usage, paquet Pages, tests et dépannage | [Installation](guides/installation-deploiement.md) · [Manuel](guides/manuel-utilisateur.md) |
| Présentation | Diapositives, déploiement, références au code et captures | [PowerPoint et PDF](academic/presentation/) |
| Vidéo commentée ≤ 5 min, sans musique | Scénario, texte français, plans, crédits et export préparés. Prises natives et narration à enregistrer | [Dossier de tournage](guides/video-demonstration.md) |
| Évaluation et publication | Publication de la base et campagne vérifiées. Réception physique et confirmations encore en attente | [Campagne](validation/acceptation-soutenance.md) |

## 3. Résultats vérifiables

Les suites JavaScript, Chrome et Python sont consignées avec leurs totaux, leur contexte et les
commandes de reproduction. Le paquet est contrôlé sous `/footballsimulator/`. Le scénario Chrome
vérifie notamment le cache PWA, les réponses vidéo partielles, la perte du périphérique WebGPU,
les interactions de coaching et la reprise de la scène. [Campagne d'acceptation](validation/acceptation-soutenance.md)

Le [protocole de performance](validation/performance-acceptance.md) mesure les footballeurs 3D
actuels sur ordinateur, avec appels de dessin, triangles, instanciation, images rendues et ressources
après plusieurs sorties XR. Le verdict sur 30 images/s, la stabilité pendant 60 s et la sélection
sur dix essais relève de la [recette native](validation/recette.md#5-protocole-de-validation-physique).
Les anciens essais matériels figurent dans les [comptes rendus des sprints](academic/sprint-3.md).

## 4. Extension d'analyse vidéo

Les deux extraits publics issus de SoccerTrack v2 sont M7 (29,04 s) et M2 (30 s), sous CC BY 4.0.
Le dossier donne les mesures par match, avec écarts de position contre les références et erreurs
par équipe. La vue WebGPU restitue des positions estimées et masque les métriques qui demandent une
meilleure précision. Le jeu synthétique et les six clips archivés servent aux tests et à l'historique
académique. [Galerie, mesures et licences](visualiseur/visualiseur-galerie.md)

Les 18 moments proposés représentent des variations de géométrie collective corroborées sur ces
extraits. L'utilisateur peut chercher l'instant, masquer les tracés, rejouer l'intervalle et exporter
le rapport. Les essais de 90 minutes à partir d'observations répétées évaluent les tâches persistantes,
la reprise, l'export et la navigation. L'inférence à cadence nominale sur un match inédit est à
évaluer. Les PR #43–#45 restent des branches de recherche distinctes. [Protocole des moments](visualiseur/visualiseur-moments.md)

## 5. Réception de la soutenance

| Échéance | Preuve attendue | Participants |
|---|---|---|
| Recette native | Fiche complétée, appareil et version, observations de caméra et d'ancrage, mesures FPS, dix essais, cycles et ressources | Équipe, sur TECNO POVA 6 Pro 5G |
| Vidéo | Export réel de 5 minutes au plus, avec voix off, crédits et parcours observables | Équipe, avec prise sur téléphone et voix réelle |
| Attribution | Confirmation ou correction des contributions et déclaration d'usage des assistants | Iyed Rachdi et Ghassen Dalleji, chacun pour ses propres éléments |

Les publications Git établissent les contributions traçables. Les déclarations d'usage des assistants
appartiennent aux personnes concernées. La [matrice des contributions](matrice-contributions-academiques.md)
précise les preuves. Les versions historiques et les choix d'implémentation sont consultables dans
[ATTRIBUTION.md](../ATTRIBUTION.md) et l'historique du dépôt.
