# Index de la documentation

Le [dossier d'acceptation](validation/acceptation-soutenance.md) rassemble les résultats datés,
la version contrôlée et les preuves restantes. Le [README du dépôt](../README.md) guide la lecture.

## Commencer ici

| Pour… | Lire |
| --- | --- |
| Évaluer le projet | [dossier-evaluation.md](dossier-evaluation.md), puis [conformite-cahier-des-charges.md](conformite-cahier-des-charges.md) |
| Comprendre, lancer et faire évoluer le code | [installation et déploiement](guides/installation-deploiement.md) · [technique](architecture/technique.md) |
| Utiliser l'application | [manuel-utilisateur.md](guides/manuel-utilisateur.md) |
| Préparer la soutenance | [guide-demonstration-soutenance.md](guide-demonstration-soutenance.md), [explications-techniques.md](architecture/explications-techniques.md), [presentation/](academic/presentation/README.md) |
| Trouver un module du code | [guide-du-code.md](guide-du-code.md), section 0 : chaque module avec son rôle et ses tests |

## Organisation de ce dossier

Les documents d'évaluation sont à la racine de `docs/` ; les autres sont rangés par sujet
(réorganisation du 29 novembre 2026, historique Git conservé).

| Emplacement | Contenu |
| --- | --- |
| `docs/` | évaluation : [dossier](dossier-evaluation.md), [conformité](conformite-cahier-des-charges.md), [contributions](matrice-contributions-academiques.md), [architecture](architecture.md), [guide du code](guide-du-code.md), [démonstration](guide-demonstration-soutenance.md) |
| [`architecture/`](architecture/) | documentation technique de l'application : technique, UML, conventions, règles, ergonomie, espaces, migration |
| [`visualiseur/`](visualiseur/) | visualiseur de match (extension IA) : conception, démonstrations, calibration, équipes, recherche des composants |
| [`academic/`](academic/) | comptes rendus des sprints, rapport final, état de l'art, présentation, licences, propositions d'attribution |
| [`guides/`](guides/) | manuel d'utilisation, storyboard de la vidéo |
| [`validation/`](validation/) | recette et preuves brutes datées (mesures, contrôles d'équipes, revues) |
| [`archives/`](archives/) | revues ponctuelles, gardées telles quelles |
| [`images/`](images/) | captures et figures |

**Documents historiques.** Les comptes rendus de sprint et le bilan du 17 novembre décrivent
l'état du projet à leur date. Leurs liens mènent aux fichiers actuels ; les anciens noms `.js` d'avant le
23 novembre y restent tels quels. Les revues de [`archives/`](archives/) gardent les chemins de leur époque.
Le contrôle [`tests/navigation-check.mjs`](../tests/navigation-check.mjs) déclare ces exceptions.

## Code et architecture

| Document | Contenu |
| --- | --- |
| [technique.md](architecture/technique.md) | Installation, déploiement, intégration continue, architecture, AR, patrons, PWA, améliorations |
| [architecture.md](architecture.md) | Modules, graphe de scène, repère et unités, mise en cache |
| [guide-du-code.md](guide-du-code.md) | Le code fichier par fichier, avec les questions probables du jury |
| [uml.md](architecture/uml.md) | Cas d'utilisation, séquence, déploiement, classes |
| [convention-de-documentation.md](architecture/convention-de-documentation.md) | En-têtes `@responsable`, `@date`, `@role` |
| [regles-des-fleches.md](architecture/regles-des-fleches.md) | Règles des flèches tactiques, vérifiées avant toute action |
| [ergonomie.md](architecture/ergonomie.md) | Retours de l'évaluation sur l'interface, avant et après |
| [espaces-coaching.md](architecture/espaces-coaching.md) | Les sept espaces de travail du tableau |
| [migration-mjs.md](architecture/migration-mjs.md) | Modules en `.mjs`, passage de `sw.js` à `sw.mjs` |

## Suivi du projet

| Document | Contenu |
| --- | --- |
| [sprint-1.md](academic/sprint-1.md) à [sprint-6.md](academic/sprint-6.md) | Comptes rendus des six sprints du cahier |
| [rapport-final.md](academic/rapport-final.md) | Rapport final |
| [recette.md](validation/recette.md) | Recette de BF1 à BF9 et protocole natif P0 à P13 |
| [Fiche TECNO](validation/tecno-fiche-releve.md) et [relevé DevTools](validation/tecno-releve.mjs) | Mesures et observations à recueillir sur le téléphone |
| [Performance](validation/performance-acceptance.md) | Mesures des footballeurs 3D et cycles IWER sur PC |
| [conformite-cahier-des-charges.md](conformite-cahier-des-charges.md) | Matrice revue le 3 décembre 2026 |
| [conformite.md](academic/conformite.md) | Bilan historique du 17 novembre 2026, avec l'addendum du 23 novembre |
| [video-demonstration.md](guides/video-demonstration.md) | Storyboard et voix off de la vidéo |
| [etat-de-l-art/](academic/etat-de-l-art/README.md) | Rapport d'état de l'art (LaTeX, PDF) |

## Visualiseur de match (Bêta, AGPL-3.0-only)

| Document | Contenu |
| --- | --- |
| [visualiseur-match.md](visualiseur/visualiseur-match.md) | Architecture, format des données, validation |
| [visualiseur-modes.md](visualiseur/visualiseur-modes.md) | Démonstration publique et analyse locale |
| [visualiseur-demos-reelles.md](visualiseur/visualiseur-demos-reelles.md) | Démonstrations sur de vraies vidéos : droits, contrôle de la calibration et des équipes |
| [visualiseur-livraison-2026-11-25.md](visualiseur/visualiseur-livraison-2026-11-25.md) | Livraison vérifiée du 25 novembre 2026 |
| [integration-visualiseur.md](visualiseur/integration-visualiseur.md) | Intégration dans l'application : compte rendu |
| [integration-future-visualiseur.md](visualiseur/integration-future-visualiseur.md) | Note différée sur l'intégration future |
| [analyse-incrementale.md](visualiseur/analyse-incrementale.md) | Analyse par segments |
| [stabilisation-homographie.md](visualiseur/stabilisation-homographie.md) | Stabilisation de la calibration, contrôle visuel |
| [equipes-lumiere-recherche.md](visualiseur/equipes-lumiere-recherche.md) | Équipes sous soleil et ombre |
| [identites-contacts.md](visualiseur/identites-contacts.md) | Échanges d'identifiants aux contacts |
| [opensource-research.md](visualiseur/opensource-research.md) | Recherche des composants libres |
| [sports-analytics-references.md](visualiseur/sports-analytics-references.md) | Références d'analyse football |

## Licences et attribution

| Document | Contenu |
| --- | --- |
| [licences-et-distribution.md](academic/licences-et-distribution.md) | Licences et modes de distribution |
| [inventaire-licences-python.md](visualiseur/inventaire-licences-python.md) | Licences du serveur d'analyse |
| [demande-accord-licence.md](academic/demande-accord-licence.md) | Accord de licence demandé aux coauteurs |
| [matrice-contributions-academiques.md](matrice-contributions-academiques.md) | Qui a fait quoi, avec quelles preuves |
| [attribution-visualiseur.md](academic/attribution-visualiseur.md) | Attribution du visualiseur |
| [attribution-proposee.md](academic/attribution-proposee.md) | Ajouts proposés à ATTRIBUTION.md |

## Archives

Revues ponctuelles, gardées pour la traçabilité ; leurs conclusions sont reprises dans les
documents ci-dessus.

| Document | Contenu |
| --- | --- |
| [archives/revue-finale-pr17.md](archives/revue-finale-pr17.md) | Revue finale de la PR nº 17, 24 novembre 2026 |
| [archives/revue-independante-pr19-pr20.md](archives/revue-independante-pr19-pr20.md) | Revue indépendante des PR nº 19 et 20, 25 novembre 2026 |

Les preuves brutes (sorties de tests, mesures, contrôles des équipes) sont dans [validation/](validation/).
