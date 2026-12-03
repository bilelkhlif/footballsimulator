# Conformité au cahier des charges — matrice des exigences

Revue du 3 décembre 2026 à partir du cahier des charges « Tableau tactique de football en réalité
augmentée » (SUP'COM, INDP3-SIA 2026–2027, §§1–7) et des consignes complémentaires de l'enseignant
sur WebGPU, les modules `.mjs`, les flèches et l'organisation du dépôt. Base publiée `513204e`.
Chaque ligne donne l'implémentation, la preuve et la responsabilité documentée. La
[campagne d'acceptation](validation/acceptation-soutenance.md) distingue le candidat, la version
publique et les vérifications physiques à réaliser. [Audit historique du cahier](academic/conformite.md)

## Lire la matrice

**Statut**

| Code | Signification |
|---|---|
| **Vérifié** | Implémenté et vérifié au niveau que l'exigence demande. |
| **Physique** | Implémenté et exercé en émulation ou sur PC. La preuve demandée sur le téléphone de la version actuelle reste à fournir. |
| **À compléter** | Livrable manquant ou confirmation humaine nécessaire. |
| **Sans objet** | Ne s'applique pas, avec la justification donnée. |

**Niveaux de preuve** — **A** automatisé (`npm test`, tests Python), **É** émulé (session WebXR et rendu
WebGPU sur PC avec IWER), **P** physique (appareil réel), **D** document, **G** historique Git.

**Contributeur** : **Prévu** reprend la répartition du cahier (§5.2) ; **Réalisé** dit qui a fait le travail,
selon [ATTRIBUTION.md](../ATTRIBUTION.md) et [la matrice des contributions](matrice-contributions-academiques.md).
BK = Bilel Khlif (pilotage, consignes, revue, fusion, essais physiques) ; IR = Iyed Rachdi ; GD = Ghassen
Dalleji ; CC = Claude Code ; CX = Codex (assistants d'IA, déclarés). Aucune contribution n'est attribuée à
IR ou GD au-delà du cahier des charges sans leur confirmation.

## Bilan

Les sections 1 à 5 totalisent 57 lignes, dont 54 issues du cahier et trois compléments vérifiés
sur WebGPU, les modules `.mjs` et l'explication de la boucle de rendu. Certaines lignes regroupent
plusieurs critères ou détaillent un même besoin fonctionnel sous plusieurs angles.

| Statut | Lignes | Portée et preuve |
|---|---:|---|
| Vérifié | 37 | Rendu WebGPU, coaching et règles tactiques, animation, installation et hors-ligne, publication, documentation, UML et organisation du dépôt. [Campagne](validation/acceptation-soutenance.md) |
| Physique | 16 | Session native et caméra, réticule, pose et ancre, gestes de coaching en AR, table stable sur 60 s, au moins 9 essais de sélection **et déplacement** sur 10, au moins 30 images/s, cinq cycles et ressources. [Protocole](validation/recette.md#5-protocole-de-validation-physique) |
| À compléter | 3 | Vidéo avec voix off et sans musique, confirmations individuelles des contributions et des assistants IA. [Tournage](guides/video-demonstration.md) · [Attribution](../ATTRIBUTION.md) |
| Sans objet | 1 | Simulation de match, IA des joueurs et serveur pour le tableau tactique. Le visualiseur constitue une extension séparée. |

## 1. Objectifs et besoins fonctionnels (cahier §1.4, §2.2)

| Exigence | Statut | Implémentation | Preuve | Test | Contributeur |
|---|---|---|---|---|---|
| Objectifs 1 à 7 : session AR, hit test, terrain d'environ 60 × 40 cm, formations, raycasting, flèches, hors-ligne | Physique (volet AR) | BF1 à BF8 et PWA, terrain de 60 × 38,9 cm | `src/config.mjs`, `src/renderer/pitch.mjs` | A, É | Prévu : équipe. Réalisé : CC sous le pilotage de BK |
| BF1 Démarrer une session AR (« Entrer en AR ») | Physique | `requestSession('immersive-ar')`, `local-floor` et `webgpu` exigés | `src/ar/xr-session.mjs` | A : `tests/unit/xr-session.test.mjs` ; É : parcours AR de `tests/run-tests.mjs` ; P : 12 et 14 novembre sur des versions antérieures | Prévu : IR. Réalisé : CC sous le pilotage de BK ; essais physiques BK |
| BF2 Réticule sur la surface détectée | Physique | Hit test depuis l'espace `viewer`, réticule en TSL | `src/ar/ar-surface.mjs`, `src/ar/reticle.mjs` | A : `tests/unit/ar-surface.test.mjs` ; É | Prévu : IR. Réalisé : CC, pilotage BK |
| BF3 Poser le terrain d'un toucher, puis l'ancrer | Physique | Pose sur le résultat du hit test, `frame.createAnchor` | `src/ar/ar-surface.mjs`, `src/ar/ar-placement.mjs` | A : `tests/unit/ar-placement.test.mjs` ; É | Prévu : IR. Réalisé : CC, pilotage BK |
| BF4 Formation de chaque équipe (4-4-2, 4-3-3, 3-5-2 ; plus 4-2-3-1) | Vérifié | Patron Strategy, transitions animées ; phases de jeu (en possession, hors possession) | `src/tactics/formations.mjs`, `src/ui/formation-panel.mjs`, `src/animation/formation-transition.mjs` | A : `tests/unit/formations.test.mjs`, `formation-transition.test.mjs`, `phases.test.mjs` ; É | Prévu : BK. Réalisé : CC, pilotage BK ; phases : IR (PR #32) |
| BF5 Sélectionner puis déplacer un joueur | Vérifié | Raycasting souris, doigt, `targetRaySpace` en AR | `src/tactics/raycasting.mjs`, `src/tactics/tactical-interaction.mjs` | A : `tests/unit/raycasting.test.mjs`, `tactical-interaction.test.mjs` ; É | Prévu : GD (raycasting). Réalisé : CC, pilotage BK |
| BF6 Déplacer le ballon | Vérifié | `MoveBallCommand` | `src/renderer/ball.mjs`, `src/tactics/commands.mjs` | A : `tests/unit/commands.test.mjs` | Réalisé : CC, pilotage BK |
| BF7 Flèche de passe ou de course | Vérifié | Règles vérifiées avant la commande (R1–R9), aperçu rouge | `src/renderer/tactical-arrows.mjs`, `src/tactics/arrow-rules.mjs` | A : `tests/unit/arrow-rules.test.mjs` ; É | Réalisé : CC (sprint 5, PR #16), CX (PR #16) ; exigence du professeur transmise par BK |
| BF8 Annuler, rétablir, réinitialiser | Vérifié | Patron Command, historique unique | `src/tactics/commands.mjs` | A : `tests/unit/commands.test.mjs` ; É | Réalisé : CC, pilotage BK |
| BF9 (bonus) Animer une action pas à pas | Vérifié | Images clés interpolées dans la boucle de rendu | `src/animation/tactical-sequence.mjs`, `src/animation/sequence-player.mjs` | A : `tests/unit/sequence.test.mjs` ; É : séquence en AR émulée | Réalisé : CC, pilotage BK |

## 2. Exigences non fonctionnelles (§2.3) et périmètre (§2.5)

| Exigence | Statut | Implémentation | Preuve | Test | Contributeur |
|---|---|---|---|---|---|
| Au moins 30 images par seconde sur un téléphone de milieu de gamme | Physique | Joueurs instanciés et mode `?diagnostics` | `src/renderer/players.mjs`, [campagne](validation/acceptation-soutenance.md) | A, É sur PC. P à mesurer sur TECNO | Réalisé : CC, pilotage BK ; mesure physique : équipe |
| Ergonomie : interface claire, gros boutons, utilisable d'une main | Vérifié (automatisé) | Sept espaces de coaching, cibles de 44 px au moins, navigation basse en portrait, thèmes clair et sombre | `index.html`, `styles/app.css`, `docs/architecture/espaces-coaching.md` | A : `tests/final-ux-review-tests.mjs`, `safe-area-review-tests.mjs`, `tests/unit/theme-gallery.test.mjs` | Prévu : GD (interface). Réalisé : CC, CX (PR #17), CC (thèmes) ; consignes BK |
| Accès par URL ou QR code, sans installation obligatoire | Vérifié | GitHub Pages ; QR code dans la présentation et le manuel | https://bilelkhlif.github.io/footballsimulator/ | D ; site publié vérifié après chaque fusion | Réalisé : CC, BK (publication) |
| Disponibilité hors-ligne après le premier chargement | Vérifié | Service Worker à version de contenu, coquille installée d'un bloc | `sw.mjs`, `src/pwa.mjs` | A : `tests/unit/service-worker*.test.mjs`, rechargements hors-ligne dans Chrome | Prévu : GD (PWA). Réalisé : CC, CX ; défaut du réseau lent signalé par BK |
| Sécurité : HTTPS exclusivement | Vérifié | GitHub Pages ; WebXR et Service Worker exigent un contexte sécurisé | `docs/academic/rapport-final.md` | A | Réalisé : CC |
| Hors périmètre : ni match simulé, ni IA des joueurs, ni serveur pour l'application | Sans objet (justifié) | L'application évaluée reste cliente et statique. Le visualiseur de match par IA est une **extension** demandée après le projet : il n'anime pas les joueurs du tableau, son serveur d'analyse reste local et n'est jamais publié | `docs/visualiseur/visualiseur-match.md`, `LICENSING.md` | A : `tests/unit/pages-package.test.mjs` (aucun serveur, poids ni base publiés) | Extension demandée par BK, réalisée par CC |

## 3. Architecture, modélisation et concepts techniques (§3)

| Exigence | Statut | Implémentation | Preuve | Test | Contributeur |
|---|---|---|---|---|---|
| Architecture sans serveur, fichiers statiques sur GitHub Pages | Vérifié | Paquet statique préparé avant publication. Serveur d'analyse local en option pour les vidéos personnelles | `tests/prepare-pages.mjs` | A : `tests/unit/pages-package.test.mjs` | Réalisé : CC |
| Terrain `PlaneGeometry` texturé ; groupe racine unique | Vérifié | Lignes IFAB sur canvas, `pitchGroup` | `src/renderer/pitch.mjs`, `src/renderer/scene.mjs` | A | Prévu : BK. Réalisé : CC |
| Joueurs en capsules colorées et numérotées ; ballon en sphère | Vérifié (écart) | Depuis le 26 novembre, footballeurs 3D aux couleurs de l'équipe, numéro dans le dos, `InstancedMesh` ; ballon en sphère | `src/renderer/player-model.mjs`, `src/renderer/players.mjs`, `src/renderer/ball.mjs` | A : `tests/unit/team-meshes.test.mjs`, `player-appearance.test.mjs` | Prévu : BK. Réalisé : CC (capsules) ; footballeurs : GD (PR #36, #38) |
| Flèches avec `ArrowHelper` ou `THREE.Line` | Vérifié (écart justifié) | Maillages plats dans `pitchGroup` : épaisseur lisible, tirets des courses | `src/renderer/tactical-arrows.mjs`, [sprint-5.md](academic/sprint-5.md) | A | Réalisé : CC |
| Session `immersive-ar` | Physique | `navigator.xr.requestSession('immersive-ar')` | `src/ar/xr-session.mjs` | A, É ; P sur versions antérieures | Prévu : IR. Réalisé : CC ; essais BK |
| Hit testing et réticule | Physique | `requestHitTestSource`, source annulée en fin de session | `src/ar/ar-surface.mjs` | A, É | Prévu : IR. Réalisé : CC |
| Ancrage spatial `XRAnchor` | Physique | Ancre gardée quand le suivi s'interrompt, terrain recalé ensuite | `src/ar/ar-surface.mjs` | A, É | Prévu : IR. Réalisé : CC |
| Raycasting `THREE.Raycaster` | Vérifié | Rayon du `targetRaySpace` en AR, de la caméra hors AR | `src/tactics/raycasting.mjs`, `src/ar/xr-input.mjs` | A : `tests/unit/xr-input.test.mjs` ; É | Prévu : GD. Réalisé : CC |
| DOM Overlay : boutons HTML sur la vue AR | Physique | `domOverlay.root`, `beforexrselect` | `src/ar/xr-session.mjs`, `index.html` | A, É | Prévu : GD. Réalisé : CC |
| PWA : `manifest.json` et Service Worker | Vérifié | Installable, coquille versionnée | `manifest.json`, `sw.mjs` | A | Prévu : GD. Réalisé : CC, CX |
| Patron Strategy | Vérifié | `FormationStrategy` et quatre sous-classes | `src/tactics/formations.mjs` | A | Réalisé : CC |
| Patron Command | Vérifié | Sept commandes et `CommandHistory` | `src/tactics/commands.mjs` | A | Réalisé : CC |
| Patron Observer | Vérifié | `EventEmitter` : session, pose, tableau, interaction, séquence | `src/events.mjs` | A : `tests/unit/events.test.mjs` | Réalisé : CC |
| Patron Factory | Vérifié | `PlayerFactory`, `TeamMeshes` | `src/renderer/players.mjs` | A | Réalisé : CC |
| Exigence de l’enseignant : WebGPU uniquement | Vérifié | Three.js r187 et IWER reconstruits pour WebGPU | `src/renderer/webgpu.mjs`, `vendor/three-r187-webgpu/` | A : audit strict du paquet Pages et tests navigateur sans création de contexte WebGL | Exigence transmise par BK ; adaptation avec CC et Codex |
| Exigence de l'enseignant : boucle de rendu expliquée | Vérifié | Partie « La boucle de rendu » du README | `README.md`, `src/renderer/render-loop.mjs` | D ; A : `tests/unit/render-loop.test.mjs` | Réalisé : CC |
| Exigence de l'enseignant : modules en `.mjs` | Vérifié | 36 modules renommés, migration du Service Worker | [migration-mjs.md](architecture/migration-mjs.md) | A : `tests/unit/migration-mjs.test.mjs` | Exigence transmise par BK. Réalisé : CC, CX (PR #16) |

## 4. Démonstration, tests et critères d'acceptation (§4)

| Exigence | Statut | Implémentation | Preuve | Test | Contributeur |
|---|---|---|---|---|---|
| Scénario de démonstration, étapes 1 à 8 | Physique | Rejoué en vue 3D et en AR émulée ; guide pas à pas | [guide-demonstration-soutenance.md](guide-demonstration-soutenance.md) | A, É ; P : à répéter devant une table | Réalisé : CC ; répétition physique : équipe |
| Smartphone Android ARCore avec Chrome | Physique | AR WebGPU réussie le 14 novembre sur le TECNO POVA 6 Pro 5G. Recette actuelle à exécuter | `docs/academic/sprint-3.md` (partie 13), `docs/validation/recette.md` | P sur version antérieure | Essais : BK |
| Émulateur sur PC et mesure des images par seconde | Vérifié | IWER 2.7.0 (`?iwer`), `?diagnostics`, `npm run bench` | `src/ar/dev-emulator.mjs`, `tests/benchmark.mjs` | A, É | Réalisé : CC |
| Terrain stable pendant une minute | Physique | Pose de l'ancre inchangée en émulation ; suivi interrompu puis rétabli | `src/ar/ar-surface.mjs` | A, É ; P : essai P2 | Mesure physique : équipe |
| Onze joueurs bien placés | Vérifié | Quatre formations × deux équipes, numéros 1 à 11, écart minimal 7,1 cm | `src/tactics/formations.mjs` | A, É | Réalisé : CC |
| Sélection et déplacement réussis 9 fois sur 10 | Physique | Sélection et déplacement vérifiés avec le rayon XR en émulation | `src/tactics/raycasting.mjs` | A, É ; P : essai P3 | Mesure physique : équipe |
| Au moins 30 images par seconde | Physique | Voir §2.3 | [Campagne](validation/acceptation-soutenance.md) | A, É (indicatif) ; P : essai P4 | Mesure physique : équipe |
| Lancement hors-ligne après une première visite | Vérifié | Rechargement hors-ligne à la racine et sous le sous-chemin de GitHub Pages, réseau très lent, après mise à jour | `sw.mjs` | A ; site publié rechargé hors-ligne | Réalisé : CC, CX |

## 5. Méthodologie, livrables et règles (§5, §6, §7)

| Exigence | Statut | Implémentation | Preuve | Test | Contributeur |
|---|---|---|---|---|---|
| Sprints d'une semaine ; planning S1 à S6 | Vérifié | Six comptes rendus, une pull request par sprint (PR #1, #3, #6, #8, #12, #13) | [sprint-1.md](academic/sprint-1.md) à [sprint-6.md](academic/sprint-6.md) | D | Pilotage : BK. Réalisé : CC |
| Rôles de l'équipe (§5.2) | À compléter | Répartition prévue dans le README et contributions publiées relevées dans Git | [matrice-contributions-academiques.md](matrice-contributions-academiques.md) | D, G | Confirmations personnelles des contributions : IR, GD |
| Tests et rapport final réalisés par l'équipe | Vérifié (automatisé) | Tests automatisés à chaque fusion ; rapport final | [rapport-final.md](academic/rapport-final.md), [dossier-evaluation.md](dossier-evaluation.md) | A, D ; essais physiques à faire | Réalisé : CC ; revue BK |
| UML : cas d'utilisation, séquence, déploiement | Vérifié | Six diagrammes Mermaid, rendus et vérifiés | [uml.md](architecture/uml.md) | D | Réalisé : CC |
| Code source : `index.html`, `main`, `formations`, `manifest.json`, Service Worker, `/assets` | Vérifié (écart justifié) | Noms devenus `src/main.mjs`, `src/tactics/formations.mjs`, `sw.mjs` à la demande du professeur ; aucun modèle GLB, pions et textures générés par le code | Dépôt | A, D | Réalisé : CC, CX |
| Documentation technique : installation, déploiement, architecture | Vérifié | README, architecture, guide du code, explications techniques | [architecture.md](architecture.md), [guide-du-code.md](guide-du-code.md), [explications-techniques.md](architecture/explications-techniques.md) | D | Prévu : GD (documentation). Réalisé : CC |
| Manuel utilisateur illustré, en AR | Vérifié | Manuel illustré | [manuel-utilisateur.md](guides/manuel-utilisateur.md) | D | Réalisé : CC |
| Vidéo de 5 minutes au plus, voix off, sans musique | À compléter | Dossier de tournage : séquence, voix off française, crédits de l'équipe et consignes d'export. Prises natives et narration à enregistrer | [video-demonstration.md](guides/video-demonstration.md) | D | Tournage et contrôle final : équipe |
| HTTPS ; Chrome Android avec ARCore | Physique (volet Android) | HTTPS actif sur GitHub Pages. Détection de l'AR et messages d'aide | `src/ar/xr-support.mjs` | A pour HTTPS et détection. P pour la session native | Réalisé : CC |
| Peu de polygones et de lumières pour 22 joueurs | Physique | Deux lumières sans ombre portée. Maillages de joueurs instanciés. Mesures de charge et de nettoyage sur PC | `tests/benchmark.mjs`, [campagne](validation/acceptation-soutenance.md) | A, É sur PC. P pour la fluidité sur téléphone (P4) | Réalisé : CC (sprint 6) ; footballeurs : GD (PR #36) |
| Risques : émulateur, sélection imprécise, dérive du terrain, performance, planning | Vérifié | IWER ; zones de sélection élargies ; `XRAnchor` ; pions instanciés ; BF1 à BF5 livrés avant le bonus | `docs/academic/rapport-final.md` | A, É, D | Réalisé : CC |
| En-tête de chaque fonction et de chaque bloc HTML/CSS | Vérifié | `@responsable`, `@date`, `@role` ; renvoi à ATTRIBUTION.md en tête de fichier | [convention-de-documentation.md](architecture/convention-de-documentation.md) | A : `tests/unit/documentation.test.mjs` | Contenu défini par BK. Réalisé : CC |
| Noms explicites, modules, arborescence `/src`, `/assets`, `/docs` | Vérifié | `pitchGroup`, `hitTestSource`… ; modules ES rangés par responsabilité d'après le croquis de l'enseignant (`src/ar/`, `src/renderer/`, `src/tactics/`, `src/animation/`, `src/scenarios/`, `src/ui/`, `styles/`) ; chaque module à deux clics du README | [architecture.md](architecture.md), [guide-du-code.md](guide-du-code.md) | A : `tests/unit/navigation.test.mjs` | Réalisé : CC ; organisation demandée par BK (contribution 29) |
| Une branche par fonctionnalité, fusion après revue, commits fréquents | Vérifié | Branche par évolution, historique des pull requests et contrôles GitHub | Historique GitHub, `.github/workflows/tests.yml` | D, G | Revue et fusions : BK, IR, GD (chacun pour ses PR) |
| Déploiement sur GitHub Pages | Vérifié | `513204e` publié après réussite de la CI. La campagne identifie les portes avant publication du candidat d'acceptation | [Campagne](validation/acceptation-soutenance.md) | A : vérification du site publié | Publication : BK, vérifications : CC, CX |
| ATTRIBUTION.md tenu à jour | À compléter | Modules reliés aux attributions, historique Git conservé. Confirmations personnelles d'IR et GD sur leurs contributions et leurs assistants IA attendues | [ATTRIBUTION.md](../ATTRIBUTION.md) | A : `tests/unit/attribution.test.mjs` ; D | Relecture et décision : BK ; confirmations : IR, GD |

## 6. Extensions après le projet (hors cahier, demandées par le professeur ou par l'équipe)

Ces lignes ne sont pas comptées dans le bilan : le cahier ne les demande pas.

| Extension | Statut | Implémentation | Preuve | Test | Contributeur |
|---|---|---|---|---|---|
| Sept espaces de coaching | Vérifié (automatisé) | Rail, panneaux contextuels, une seule scène et un seul historique | `docs/architecture/espaces-coaching.md` | A : `tests/workspace-tests.mjs`, `coaching-workflow-tests.mjs` | Réalisé : CX (PR #17) ; demande et fusion : BK |
| Interface « verre », thèmes clair, sombre et automatique | Vérifié (automatisé, Chrome) | Jetons de conception, surfaces translucides limitées, `@supports` de repli, réduction des animations | `styles/app.css`, `src/ui/theme.mjs`, `docs/images/glass/` | A : `tests/unit/theme-gallery.test.mjs`, suites de mise en page | Réalisé : CC ; demande : BK |
| Visualiseur de match par IA (Bêta) | Vérifié (automatisé) | Analyse locale sur GPU, démonstrations statiques, terrain 3D WebGPU synchronisé | `docs/visualiseur/visualiseur-match.md`, `analysis/` | A : tests Python, `tests/visualizer-*.mjs` | Réalisé : CC ; demande et revue : BK |
| Démonstrations publiques et jeux d’essai | Vérifié | Deux clips SoccerTrack v2 sous CC BY 4.0. Jeu synthétique et archives réservés aux tests | `demo/index.json`, `demo/media-licenses.json` | A : garde de préparation du paquet et deux lectures synchronisées. [Validation des extraits](visualiseur/visualiseur-galerie.md) | Réalisé avec assistance ; demande : BK |
| Calibration et moments géométriques des deux extraits | Vérifié sur les extraits | Estimations de positions comparées aux références SoccerTrack. 18 moments corroborés, tracés synchronisés et export JSON | [Mesures par clip](visualiseur/visualiseur-galerie.md) · [Moments et limites](visualiseur/visualiseur-moments.md) | A : contrôles de la chaîne, du rejeu et de l'export. Inférence sur un match inédit complet à mesurer | Réalisé avec assistance ; demande : BK |
