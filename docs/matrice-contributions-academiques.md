# Matrice des contributions académiques

Qui a fait quoi dans Football Simulator, avec la preuve de chaque affirmation. Document du 25 novembre
2026, mis à jour le 29 novembre 2026 d'après Git et GitHub (`main` = `fe3bb23`). Il complète
[ATTRIBUTION.md](../ATTRIBUTION.md), qui reste la déclaration officielle, et reprend la méthode de la
proposition de la PR #18 ([attribution-proposee.md](academic/attribution-proposee.md)).

**En chiffres, au 29 novembre 2026 [G]** (commits hors fusions sur `main`, pull requests fusionnées) :

| Personne | Commits | Pull requests fusionnées | Fichiers créés encore présents |
| --- | ---: | --- | ---: |
| Bilel Khlif | 140 | 23 (#1 à #24 sauf #9, #18, #22 ; #37, #39) | 411 |
| Iyed Rachdi | 27 | 4 (#25, #26, #32, #33) | 36 |
| Ghassen Dalleji (compte `Ghassen588`) | 25 | 5 (#35, #36, #38, #40, #41) | 37 |

Ces nombres disent qui a publié, pas qui a écrit : les commits de Bilel Khlif sont écrits par des assistants
sur ses consignes (déclaré), et l'usage d'un assistant par Iyed Rachdi et Ghassen Dalleji reste à déclarer
par eux (§5). Les lignes ajoutées ne sont pas comptées : données et fichiers de test générés les fausseraient.

## 1. Règles de preuve

Chaque affirmation porte le type de sa preuve :

- **[G] Git et GitHub** : commit, date, fichiers, pull request, fusion. Les 147 commits de `main` au
  25 novembre 2026 étaient publiés sous le nom de Bilel Khlif (deux adresses) ; depuis le 25 novembre, Iyed
  Rachdi et Ghassen Dalleji publient et fusionnent leurs propres pull requests. Git dit qui a publié, pas qui
  a écrit le code.
- **[A] assistant** : compte rendu de Claude Code ou de Codex (tests, mesures, réalisation), consigné dans
  le dépôt. Non vérifiable dans Git.
- **[É] équipe** : déclaration de l'équipe, d'abord dans ATTRIBUTION.md, ou demande de Bilel Khlif dans les
  sessions de travail.
- **[P] physique** : essai sur un appareil réel, rapporté par la personne qui l'a fait.

Une affirmation sans preuve n'est pas écrite. Aucune contribution n'est retirée ni réattribuée : ce qui
n'est pas documenté est marqué « à confirmer par l'équipe ».

## 2. Rôles employés

| Rôle | Définition dans ce document |
|---|---|
| **Auteur** | A écrit le contenu (code, texte, mesure). |
| **Contributeur** | A apporté une partie identifiable : exigence, idée, correction, essai. |
| **Responsable** | A fixé le périmètre et les consignes, et répond du résultat (`@responsable` des en-têtes). |
| **Relecteur** | A relu, approuvé ou refusé, puis décidé de la fusion. |
| **Partagé** | Travail collectif dont la répartition n'est pas documentée. |
| **Assisté par IA** | Réalisé par un assistant (Claude Code, Codex) sur consignes humaines, déclaré au §4 d'ATTRIBUTION.md. |

## 3. Matrice par domaine

Colonnes : responsabilité **prévue** par le cahier des charges (§5.2) ; **réalisation** documentée ;
**pilotage et relecture** ; **validation**. A automatisée, É émulée, P physique.

| Domaine | Prévu (§5.2) | Réalisation | Pilotage et relecture | Validation | Preuves |
|---|---|---|---|---|---|
| Cahier des charges | Équipe | Partagé : Iyed Rachdi, Bilel Khlif, Ghassen Dalleji [É] | — | — | ATTRIBUTION.md §4 |
| Session WebXR, hit test, ancre | Iyed Rachdi | Assisté par IA : Claude Code (sprints 2 et 3) [A] | Bilel Khlif : exigence WebGPU sans repli, mode test WebGL réservé aux tests [É] ; PR #3, #6, #7 fusionnées [G] | A, É ; P par Bilel Khlif les 12 et 14 novembre sur ces versions [P] | `src/ar/xr-session.mjs`, `src/ar/ar-surface.mjs`, `docs/academic/sprint-2.md`, `docs/academic/sprint-3.md` |
| Scène three.js, terrain, joueurs, formations | Bilel Khlif | Assisté par IA : Claude Code [A] | Bilel Khlif : sprint 1 piloté, guide du code relu, PR #1 et #8 [G][É] | A, É | `src/renderer/scene.mjs`, `src/renderer/pitch.mjs`, `src/renderer/players.mjs`, `src/tactics/formations.mjs` |
| Interface HTML | Ghassen Dalleji | Assisté par IA : Claude Code ; Codex pour les PR #16 et #17 [A] | Bilel Khlif : exigences d'ergonomie transmises, revue et fusions [É][G] | A | `index.html`, `styles/app.css`, `docs/architecture/espaces-coaching.md` |
| Raycasting | Ghassen Dalleji | Assisté par IA : Claude Code (sprint 5) [A] | Bilel Khlif : consignes détaillées du sprint 5, PR #12 [É][G] | A, É | `src/tactics/raycasting.mjs`, `src/tactics/tactical-interaction.mjs` |
| PWA et Service Worker | Ghassen Dalleji | Assisté par IA : Claude Code ; Codex (migration) [A] | Bilel Khlif : défaut du réseau lent signalé le 12 novembre, PR #5 [É][G] | A ; site publié vérifié dans Chrome sur PC [A] | `sw.mjs`, `src/pwa.mjs` |
| Documentation | Ghassen Dalleji | Assisté par IA : Claude Code, Codex [A] | Bilel Khlif : demandes de documentation, ATTRIBUTION.md relu le 9 novembre [É] | D | `README.md`, `docs/` |
| Tactique : commandes, flèches, séquences | — | Assisté par IA : Claude Code ; Codex (choix du porteur) [A] | Bilel Khlif : sprints 4 à 6 lancés, exigence du professeur sur les flèches transmise [É] ; PR #8, #12, #13, #16 [G] | A, É | `src/tactics/commands.mjs`, `src/tactics/arrow-rules.mjs`, `src/animation/tactical-sequence.mjs` |
| Sept espaces de coaching | — | Assisté par IA : Codex (`2885bd2`, `94bee9e`) [G][A] | Bilel Khlif : demande, revue finale exigée, fusion autorisée [É] ; PR #17 [G] | A | `docs/architecture/espaces-coaching.md`, `docs/archives/revue-finale-pr17.md` |
| Visualiseur de match par IA | — (hors cahier) | Assisté par IA : Claude Code [A] | Bilel Khlif : demande, revue critique, règle « aucune coordonnée inventée » [É] ; PR #15, #19, #20, #21, #23 [G] | A ; analyses réelles sur RTX 2050 [A] | `analysis/`, `src/visualizer/`, `docs/visualiseur/visualiseur-match.md` |
| Interface « verre », démonstrations réelles, dossier d'évaluation | — (hors cahier) | Assisté par IA : Claude Code, 25 novembre [A] | Bilel Khlif : consignes et interdits de la contribution 27 [É] | A ; aucun essai sur téléphone | Cette branche ; [dossier-evaluation.md](dossier-evaluation.md) |
| Automatisation : intégration continue, déploiement par Actions, modèles, Dependabot | — | Iyed Rachdi, PR #26 [G] ; description terminée par « Generated with Claude Code » [G] ; usage d'un assistant à déclarer par lui | Iyed Rachdi, fusion de sa PR [G] | A : workflows actifs sur `main` | `.github/workflows/tests.yml`, `.github/workflows/pages.yml` |
| Modèle football : phases de jeu, hors-jeu, marquages, mesures, identité des équipes | — | Iyed Rachdi, PR #32 [G] ; même mention « Generated with Claude Code » [G] ; à déclarer par lui | Iyed Rachdi, fusion de sa PR [G] | A : tests unitaires de la PR | `src/tactics/offside.mjs`, `src/tactics/tactical-metrics.mjs`, `src/tactics/team-identity.mjs` |
| Bibliothèque de situations | — | Iyed Rachdi, PR #33 [G] ; même mention [G] ; à déclarer par lui | Iyed Rachdi [G] | A | `src/scenarios/scenarios.mjs`, `src/ui/scenario-panel.mjs` |
| Sauvegarde automatique de la tactique | — | Iyed Rachdi avec Claude Code, PR #25 [É] (déclaré par lui dans ATTRIBUTION.md) | Iyed Rachdi [G] | A ; essai sur téléphone à faire [É] | `src/tactics/tactic-storage.mjs` |
| Tactiques enregistrées, partage, point de vue, footballeurs 3D, apparence, zones, mode présentation, taille et rotation en AR | — | Ghassen Dalleji, PR #35, #36, #38, #40, #41 [G] ; aucune mention d'assistant dans Git ni GitHub ; à déclarer par lui | Ghassen Dalleji, fusion de ses PR [G] ; disposition d'un bouton corrigée ensuite par la PR #39 [G] | A, É : tests unitaires et parcours de ses PR | `src/tactics/tactic-library.mjs`, `src/tactics/tactic-share.mjs`, `src/renderer/player-model.mjs`, `src/ar/ar-size.mjs`, `src/ar/ar-gestures.mjs` |
| Organisation du dépôt et navigation pour l'évaluation | — | Assisté par IA : Claude Code, 29 novembre [A] | Bilel Khlif : consignes (contribution 29) [É] | A : contrôles de navigation et d'attribution | [architecture.md](architecture.md), [`tests/navigation-check.mjs`](../tests/navigation-check.mjs) |
| Essais sur téléphone de la version actuelle | Équipe (§5.2 : « tests réalisés par toute l'équipe ») | Non faits | — | — | [recette.md](validation/recette.md) |
| Vidéo de démonstration | Équipe | Non faite (storyboard prêt) | — | — | [video-demonstration.md](guides/video-demonstration.md) |

## 4. Contributions vérifiables de Bilel Khlif

Chaque entrée dit ce qui a été fait, pourquoi c'était difficile, où le voir, et ce que cela a produit.
Bilel Khlif est responsable et relecteur de ces travaux ; leur écriture est assistée par IA (§4
d'ATTRIBUTION.md). Rien ici ne lui attribue du code qu'il n'a pas écrit.

### 4.1 Rendu WebGPU sans repli, et un mode WebGL réservé aux tests

- **Fait** : transmission de l'exigence du professeur (WebGPU sans repli WebGL), puis décision qu'un rendu
  WebGL n'existerait que pour tester l'AR sur son seul téléphone, sans jamais servir de repli [É].
- **Difficulté** : la liaison WebXR–WebGPU (`XRGPUBinding`) était encore expérimentale dans Chrome ; le
  `WebGPURenderer` de three.js bascule seul vers WebGL ; un défaut de cible de rendu XR de three.js r187
  cassait l'AR sur un appareil à une seule vue.
- **Où** : `src/renderer/webgpu.mjs` (classe `WebGpuOnlyRenderer`) et historique des PR #6 et #7 [G]. Le mode de test historique est retiré du candidat.
- **Tests** : vérifications « aucun contexte WebGL » et parcours AR émulé dans les deux modes [A].
- **Résultat** : AR rendue en WebGPU réussie sur le TECNO POVA 6 Pro 5G, et AR du mode test sur le
  Galaxy S10e, essais de Bilel Khlif du 14 novembre 2026 [P] (`docs/academic/sprint-3.md`, partie 13).

### 4.2 Essais sur appareils réels et défaut du réseau lent

- **Fait** : essais le 12 novembre sur deux Android (Chrome), un iPhone 15 (Safari) et un PC ; signalement
  d'une AR qui ne démarrait plus après des problèmes de réseau [P][É].
- **Difficulté** : le défaut n'apparaissait qu'en conditions réelles ; il fallait le reproduire.
- **Où** : PR #4 et #5 [G] ; délai d'attente du réseau dans le Service Worker, retard simulé dans
  `tests/serve.mjs`.
- **Résultat** : le nouveau test échoue avec l'ancien Service Worker (page non prête après 30 s) et réussit
  avec le correctif (prête en 3,7 s) [A].

### 4.3 Pilotage des six sprints et des fusions

- **Fait** : consignes détaillées de chaque sprint d'après le cahier (§5.3), relecture, refus ou approbation,
  fusions des PR #1, #3, #6, #7, #8, #12, #13 [G][É].
- **Difficulté** : faire respecter par un assistant les patrons imposés (Strategy, Command, Observer,
  Factory), la mesure avant/après des performances et l'interdiction d'inventer un résultat physique.
- **Résultat** : six sprints livrés en douze jours, chacun avec ses tests et son compte rendu
  (`docs/academic/sprint-1.md` à `docs/academic/sprint-6.md`).

### 4.4 Retours d'évaluation et espaces de coaching

- **Fait** : transmission des trois exigences du professeur (ergonomie mobile et AR, flèches cohérentes,
  modules `.mjs`) le 23 novembre, puis demande des sept espaces de coaching et revue finale exigée [É].
- **Où** : PR #16 (fusion `27eff23`) et PR #17 (fusion `48c293d`) [G].
- **Résultat** : 226 puis 229 tests unitaires et 104 puis 140 vérifications de navigateur rapportés [A].

### 4.5 Visualiseur de match et démonstrations réelles

- **Fait** : demande d'un visualiseur par IA fondé sur des solutions libres, avec la règle « aucune
  coordonnée inventée » ; revue critique exigée ; le 25 novembre, exigence de vraies vidéos aux droits
  vérifiés et d'un suivi amélioré par des mesures [É].
- **Difficulté** : licences des poids et des bibliothèques (AGPL-3.0 d'Ultralytics), droits des vidéos,
  justesse de la calibration sans vérité terrain.
- **Où** : PR #15, #19, #20, #21, #23 [G] ; contribution 27 sur cette branche.
- **Résultat** : déplacements invraisemblables ramenés de 70,6 % à 11,2 % (France–Allemagne) et de 29,2 % à
  5,0 % (Samsunspor–Altınordu) sur les mêmes détections ; calibrations fausses détectées et masquées
  ([stabilisation-homographie.md](visualiseur/stabilisation-homographie.md)) [A].
- **26 novembre** : demande de démonstrations supplémentaires au bon classement des joueurs [É]. Trois
  vidéos ajoutées, de 93 à 96 % d'observations classées et de 1 à 3 erreurs nettes au contrôle visuel
  fait par l'assistant. Défaut des clips courts corrigé, groupe « autres » ajouté, audit des huit vidéos
  inchangé ([visualiseur-demos-reelles.md](visualiseur/visualiseur-demos-reelles.md)) [A].

### 4.6 Traçabilité académique

- **Fait** : mise en place d'ATTRIBUTION.md selon le modèle de l'enseignant, relecture intégrale le
  9 novembre, en-têtes `@responsable`, `@date`, `@role` demandés, relecture du guide du code [É] ;
  PR #2, #10, #11 [G].
- **Résultat** : convention vérifiée automatiquement (`tests/unit/documentation.test.mjs`).

## 5. Iyed Rachdi et Ghassen Dalleji

- **Documenté** : coauteurs du cahier des charges, qui fixe les fonctionnalités, les contraintes
  d'architecture et le scénario de démonstration [É].
- **Prévu par le cahier (§5.2)** : Iyed Rachdi pour la session WebXR, le hit test et l'ancre ; Ghassen
  Dalleji pour l'interface HTML, le raycasting, la PWA et la documentation ; vidéo, tests et rapport final
  pour toute l'équipe.
- **Depuis le 25 novembre 2026, dans Git [G]** : Iyed Rachdi a publié et fusionné les PR #25 (sauvegarde
  automatique), #26 (intégration continue, déploiement par Actions, modèles, Dependabot), #32 (modèle
  football) et #33 (situations de jeu) ; Ghassen Dalleji, sous le compte `Ghassen588`, les PR #35
  (tactiques enregistrées, point de vue), #36 (footballeurs 3D), #38 (apparence des joueurs), #40 et #41
  (phase 6 : partage, zones, calques, mode présentation, taille et rotation du terrain en AR). Le détail,
  fichier par fichier, est dans ATTRIBUTION.md (« Déclarations à confirmer par les coauteurs »).
- **Usage d'un assistant** : déclaré par Iyed Rachdi pour la PR #25 ; pour #26, #32 et #33, la description
  de la PR se termine par « Generated with Claude Code » [G], sans déclaration de sa part ; pour les PR de
  Ghassen Dalleji, aucune mention dans Git ni GitHub. **À déclarer par chacun** : ce document ne le fait pas
  à leur place.
- **Non documenté** : essais sur téléphone, relectures et vidéo, à confirmer par l'équipe, preuves à l'appui ;
  ce document ne retire ni ne réattribue aucune contribution.
- **Orthographe** : « Ghassen Dalleji », confirmée par Bilel Khlif le 24 novembre 2026.
- **Licence** : la licence de l'application académique attend toujours leur accord ([LICENSING.md](../LICENSING.md)) ;
  rien n'est décidé à leur place.

## 6. Assistants d'IA

| Assistant | Période | Travail | Contrôle humain |
|---|---|---|---|
| Claude Code (Anthropic) | 5–29 novembre 2026 | Code des sprints 1 à 6, visualiseur, tests, documents, vérification des fusions et du déploiement, travaux des 25, 26 et 29 novembre | Consignes, relecture, essais physiques et fusions par Bilel Khlif |
| Claude Code, pour Iyed Rachdi | 25–26 novembre 2026 | Sauvegarde automatique (déclarée par lui) ; PR #26, #32 et #33 signées « Generated with Claude Code », étendue à déclarer | Iyed Rachdi |
| OpenAI Codex | 23–24 novembre 2026 | Reprise de la PR #16, PR #17 | Revue finale exigée, fusion autorisée par Bilel Khlif |
| ChatGPT | — | Reformulation d'ATTRIBUTION.md | Relecture de Bilel Khlif |

Méthode de contrôle des sorties des assistants : tests automatisés à chaque fusion, erreurs introduites
volontairement pour vérifier que les tests échouent (12 au sprint 5, 16 au sprint 6), essais sur téléphone
des versions des 12 et 14 novembre, et, le 25 novembre, contrôle visuel de la calibration image par image.

## 7. En-têtes des fonctions

- Le 29 novembre 2026, 1 799 en-têtes de fonctions (JavaScript et Python) : `@responsable Bilel Khlif`
  sur 1 431, `Iyed Rachdi` sur 230, `Ghassen588` sur 136, chacun sur les fonctions de ses propres pull
  requests. La convention ([convention-de-documentation.md](architecture/convention-de-documentation.md)) définit le
  responsable comme la personne qui a fixé les consignes, relu et fusionné ; ce n'est pas une déclaration
  d'écriture, la réalisation par un assistant étant déclarée au §4 d'ATTRIBUTION.md. `Ghassen588` est le
  compte GitHub de Ghassen Dalleji : le remplacer par son nom dans ses en-têtes lui revient.
- `@date` : date du premier commit qui introduit la fonction (`git log -S`). Contrôle du 29 novembre 2026 :
  seules deux dates précèdent la création de leur fichier, `src/tactics/arrow-rules.mjs` et
  `tests/workspace-test-helpers.mjs`, dont les fonctions ont été déplacées depuis des fichiers plus anciens ;
  la date reste celle de la première apparition de la fonction. Deux dates inexactes relevées
  par la PR #18 ont été vérifiées dans Git et corrigées le 25 novembre 2026 : `resetPitchPose`
  (`src/ar/ar-view.mjs`, 14 novembre, commit `b4925a9`) et `targetLabel` (`src/tactics/arrow-rules.mjs`, 23 novembre,
  commit `e219f15`).
- Les bibliothèques tierces (`src/vendor/`) ne sont jamais modifiées ni annotées.
- Les nouvelles fonctions du 25 novembre (JavaScript et Python) portent les trois balises, vérifiées par
  `tests/unit/documentation.test.mjs` pour le JavaScript.
