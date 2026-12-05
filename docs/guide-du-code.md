# Guide du code : sprint 1 et évolutions

> Les modules cités suivent les noms actuels `.mjs`. Les descriptions des étapes et les résultats datés restent historiques. Les retours du 23 novembre sont résumés dans l’[addendum](#10-retours-de-lévaluation-du-23-novembre).

> La navigation du 24 novembre est décrite dans [espaces-coaching.md](architecture/espaces-coaching.md) :
> inventaire, correspondance de toutes les commandes, contrôleur central, adaptation mobile et AR.
> `workspace-controller.mjs` porte uniquement l'état d'interface ; `workspace-navigation.mjs`
> relie les panneaux persistants aux objets métier existants.

Ce guide explique tout le code du sprint 1, fichier par fichier, pour que chaque membre de l'équipe puisse le présenter, le modifier et répondre aux questions du jury. Compter 30 à 45 minutes de lecture, avec le code ouvert à côté.

Le sprint 2 (session AR) a son propre document, [sprint-2.md](academic/sprint-2.md), qui explique ses cinq nouveaux modules ; ce guide signale ce que le sprint 2 a changé dans le code du sprint 1.

Le sprint 3 a lui aussi son document, [sprint-3.md](academic/sprint-3.md). Il explique le rendu **WebGPU sans repli WebGL** (`src/renderer/webgpu.mjs`), la pose du terrain sur une surface réelle (`src/ar/ar-surface.mjs`, `src/ar/reticle.mjs`), la boucle de rendu et l'émulation sur PC (`src/ar/dev-xr-emulation.mjs`). Ce guide signale ce que le sprint 3 a changé dans le code des sprints 1 et 2 : le moteur de rendu, la copie de three.js (r187), un démarrage asynchrone et la PWA.

Les sprints 4, 5 et 6 ont aussi leur document : [sprint-4.md](academic/sprint-4.md) (formations), [sprint-5.md](academic/sprint-5.md) (raycasting, flèches, patron Command) et [sprint-6.md](academic/sprint-6.md) (performance, fiabilité de l'AR, séquence animée, PWA versionnée). Ce guide signale ce qu'ils ont changé dans le code existant, et liste leurs nouveaux fichiers dans la partie 3.

**Sommaire**

1. [Ce qui se passe au chargement](#1-ce-qui-se-passe-au-chargement)
2. [Les notions à connaître](#2-les-notions-à-connaître)
3. [Fichier par fichier](#3-fichier-par-fichier)
4. [Patrons de conception](#4-patrons-de-conception)
5. [Choix techniques et leurs raisons](#5-choix-techniques-et-leurs-raisons)
6. [Tests](#6-tests)
7. [Limites connues](#7-limites-connues)
8. [Questions probables du jury](#8-questions-probables-du-jury)
9. [Après le sprint 1](#9-après-le-sprint-1)

---

<!-- organisation:début (section générée depuis les en-têtes des modules) -->
## 0. Organisation du code

Le code de l'application est rangé par responsabilité (réorganisation du 29 novembre 2026). Chaque
module ci-dessous est un lien ; chaque dossier a aussi un `README.md` qui dit par quel fichier commencer.

```text
src/
├── main.mjs            point d'entrée, chargé par index.html
├── config.mjs, events.mjs, pwa.mjs
├── ar/                 WebXR : session, pose du terrain, saisie en AR
├── renderer/           WebGPU : scène, boucle de rendu, terrain, joueurs, couches 3D
├── tactics/            état tactique, formations, flèches, commandes, sauvegarde
├── animation/          séquence animée, transitions de formation
├── scenarios/          situations de jeu (module et fichiers JSON)
├── ui/                 espaces, panneaux, thème, aide
├── visualizer/         visualiseur de match (extension IA)
└── vendor/iwer-webgpu/  Émulateur IWER WebGPU local
styles/                 app.css (application), visualizer.css (visualiseur)
```

**Extensions WebXR expérimentales.** Avec `?xr-advanced`, chaque option se choisit avant le clic
d'entrée. Le [détail des capacités et la recette physique](validation/webxr-extensions.md) relient
les données observées à leurs API. Le [repère imprimable](validation/webxr-marker.md) a une largeur de 15 cm.

**Chaîne de chargement.** `index.html` déclare la carte d'import (`three` → `vendor/three-r187-webgpu/`), charge
`styles/app.css`, puis `src/main.mjs`. `main.mjs` crée la scène (`renderer/`), le tableau et l'historique
(`tactics/`), la séquence (`animation/`), l'interface (`ui/`), branche l'AR (`ar/`) et la PWA (`pwa.mjs`,
qui enregistre `sw.mjs`). Le visualiseur a sa propre page, `visualizer.html`, et son propre point d'entrée.
Une action suit toujours : saisie → rayon → interaction → commande → état → scène
([architecture](architecture.md#flux-dune-action)).

### Modules partagés et point d'entrée — [`src/`](../src/)

Quatre modules à la racine de `src/` : le point d'entrée et ce que tous les dossiers partagent. Commencer par [`main.mjs`](../src/main.mjs).

| Module | Rôle | Tests unitaires |
| --- | --- | --- |
| [`main.mjs`](../src/main.mjs) | Point d'entrée : crée la scène, les équipes, le tableau tactique et l'historique, branche l'interface, l'AR et la PWA, puis lance la boucle de rendu. | `migration-mjs.test.mjs`, `service-worker.test.mjs` |
| [`config.mjs`](../src/config.mjs) | Constantes partagées : dimensions du terrain et du plateau, échelle, équipes, couleurs de départ. | `arrow-rules.test.mjs`, `commands.test.mjs`, `finishing-arrows.test.mjs` |
| [`events.mjs`](../src/events.mjs) | Émetteur d'événements minimal, base du patron Observer (abonnement, désabonnement, notification). | `events.test.mjs` |
| [`pwa.mjs`](../src/pwa.mjs) | Application installable : enregistrement du Service Worker, installation, avis de nouvelle version, état du réseau. | `pwa.test.mjs` |

### Réalité augmentée (WebXR) — [`src/ar/`](../src/ar/)

Session `immersive-ar`, pose du terrain sur une surface réelle, saisie en AR, taille et rotation du terrain posé, émulation sur PC. Commencer par [`xr-session.mjs`](../src/ar/xr-session.mjs).

| Module | Rôle | Tests unitaires |
| --- | --- | --- |
| [`xr-support.mjs`](../src/ar/xr-support.mjs) | Détecte la réalité augmentée (`immersive-ar`) et affiche son état dans l'interface. | — |
| [`xr-session.mjs`](../src/ar/xr-session.mjs) | Ouvre et ferme la session `immersive-ar` rendue en WebGPU (`hit-test`, `anchors`, DOM Overlay) et signale son cycle de vie. | `xr-session.test.mjs` |
| [`xr-input.mjs`](../src/ar/xr-input.mjs) | Le `select` natif transmet le rayon XR à l'interaction. Une main nécessite une pose d'articulation actuelle. | `xr-input.test.mjs` |
| [`xr-extensions.mjs`](../src/ar/xr-extensions.mjs) | Dictionnaires facultatifs, accords, observations, adaptation lumineuse bornée et mesure de profondeur CPU. | `xr-extensions.test.mjs` |
| [`ar-surface.mjs`](../src/ar/ar-surface.mjs) | Hit Test et ancres, choix explicite d'un plan et conduite du terrain par un repère. | `ar-surface.test.mjs` |
| [`detected-plane.mjs`](../src/ar/detected-plane.mjs) | Valide un plan suivi et l'emprise du plateau dans son polygone. | `ar-surface.test.mjs` |
| [`xr-image-tracking.mjs`](../src/ar/xr-image-tracking.mjs) | Charge le bitmap avant le clic et lit la pose native du repère en distinguant perte et réacquisition. | `xr-image-tracking.test.mjs` |
| [`ar-placement.mjs`](../src/ar/ar-placement.mjs) | Calculs purs de la pose du terrain : sur la surface visée, ou devant l'utilisateur sans hit test. | `ar-placement.test.mjs`, `ar-surface.test.mjs`, `ar-view.test.mjs` |
| [`ar-view.mjs`](../src/ar/ar-view.mjs) | Passage de la scène entre la vue 3D et la vue AR ; recalage sur l'ancre, rotation et échelle du terrain posé. | `ar-view.test.mjs` |
| [`ar-size.mjs`](../src/ar/ar-size.mjs) | Taille du terrain en AR (table de 60 cm ou sol de 2 m), choisie avant ou après la pose. | `ar-size.test.mjs` |
| [`ar-gestures.mjs`](../src/ar/ar-gestures.mjs) | Rotation du terrain posé par un geste à deux doigts. | `ar-gestures.test.mjs` |
| [`reticle.mjs`](../src/ar/reticle.mjs) | Réticule de visée, matériau en TSL (langage de shaders de three.js). | — |
| [`dev-emulator.mjs`](../src/ar/dev-emulator.mjs) | Installe l'émulateur WebXR IWER avec `?iwer`, pour tester l'AR sur PC. | — |
| [`dev-xr-emulation.mjs`](../src/ar/dev-xr-emulation.mjs) | Compléments de l'émulation (`?iwer` seulement) : liaison WebXR/WebGPU, table virtuelle, toucher simulé. | `dev-xr-emulation.test.mjs` |

### Rendu WebGPU et scène 3D — [`src/renderer/`](../src/renderer/)

Moteur WebGPU sans repli WebGL, scène, boucle de rendu, terrain, joueurs, ballon et couches 3D qui suivent le tableau tactique. Commencer par [`webgpu.mjs`](../src/renderer/webgpu.mjs).

| Module | Rôle | Tests unitaires |
| --- | --- | --- |
| [`webgpu.mjs`](../src/renderer/webgpu.mjs) | Moteur de rendu **WebGPU sans repli WebGL** (`WebGpuOnlyRenderer`) et causes d'échec affichées. | `webgpu.test.mjs` |

| [`scene.mjs`](../src/renderer/scene.mjs) | Scène de la vue 3D : moteur, caméra, lumières, contrôles d'orbite, cadrage autour des commandes. | — |
| [`render-loop.mjs`](../src/renderer/render-loop.mjs) | Boucle de rendu commune à la vue 3D et à la session AR, tâches avant et après chaque image. | `render-loop.test.mjs` |
| [`render-suspension.mjs`](../src/renderer/render-suspension.mjs) | Rendu suspendu quand l'onglet est masqué, repris sans perte d'état. | `render-suspension.test.mjs` |
| [`pitch.mjs`](../src/renderer/pitch.mjs) | Plateau, gazon et lignes tracées sur un canvas, buts, drapeaux de corner. | `pitch.test.mjs` |
| [`players.mjs`](../src/renderer/players.mjs) | Fabrique des joueurs (patron Factory) et maillages instanciés de chaque équipe. | `player-appearance.test.mjs`, `team-identity.test.mjs`, `team-meshes.test.mjs` |
| [`player-model.mjs`](../src/renderer/player-model.mjs) | Géométrie du footballeur 3D, partagée par les 22 joueurs. | `player-model.test.mjs`, `player-appearance.test.mjs` |
| [`player-rig.mjs`](../src/renderer/player-rig.mjs) | Squelette du footballeur : poids de peau de chaque sommet, mise en pose, cinématique inverse des jambes et des bras levés. | `player-animation.test.mjs` |
| [`player-figure.mjs`](../src/renderer/player-figure.mjs) | Corps articulé d'un joueur, superposé exactement à son pion au repos. | `player-animation.test.mjs` |
| [`selected-player-animation.mjs`](../src/renderer/selected-player-animation.mjs) | Anime le joueur sélectionné (observateur de l'interaction) : échange du pion et du corps articulé, retour au repos. | `player-animation.test.mjs` |
| [`player-appearance-view.mjs`](../src/renderer/player-appearance-view.mjs) | Applique coupe, couleur des cheveux et teint aux joueurs en 3D, aperçu compris. | — |
| [`team.mjs`](../src/renderer/team.mjs) | Composition d'une équipe : 11 joueurs placés selon la formation, poste de chaque numéro. | `team-identity.test.mjs`, `team-meshes.test.mjs` |
| [`ball.mjs`](../src/renderer/ball.mjs) | Ballon et sa zone de sélection invisible. | — |
| [`team-kits-view.mjs`](../src/renderer/team-kits-view.mjs) | Recolore maillots et pastilles quand l'identité d'une équipe change (Observer). | `team-identity.test.mjs` |
| [`point-of-view.mjs`](../src/renderer/point-of-view.mjs) | Vue à la première personne du joueur sélectionné, sans toucher au tableau tactique. | `point-of-view.test.mjs` |
| [`tactical-view.mjs`](../src/renderer/tactical-view.mjs) | La scène suit le tableau tactique (Observer) : joueurs, ballon, flèches, anneau de sélection, aperçus. | `tactical-view.test.mjs` |
| [`tactical-arrows.mjs`](../src/renderer/tactical-arrows.mjs) | Flèches de passe et de course en 3D, dans le repère du terrain. | `tactical-view.test.mjs` |
| [`marking-layer.mjs`](../src/renderer/marking-layer.mjs) | Traits de marquage individuel, du défenseur vers l'attaquant. | `marking.test.mjs` |
| [`offside-layer.mjs`](../src/renderer/offside-layer.mjs) | Lignes de hors-jeu en 3D. | `offside.test.mjs` |
| [`pitch-zones-layer.mjs`](../src/renderer/pitch-zones-layer.mjs) | Calques de lecture du terrain : tiers, demi-espaces, couloirs, zone 14. | `pitch-zones.test.mjs` |
| [`zone-layer.mjs`](../src/renderer/zone-layer.mjs) | Zones rectangulaires surlignées par l'entraîneur. | `zones.test.mjs` |

### Moteur tactique — [`src/tactics/`](../src/tactics/)

État tactique, formations, règles des flèches, commandes annulables, interaction, sauvegarde et partage des tactiques. Commencer par [`tactics-board.mjs`](../src/tactics/tactics-board.mjs).

| Module | Rôle | Tests unitaires |
| --- | --- | --- |
| [`tactics-board.mjs`](../src/tactics/tactics-board.mjs) | **État tactique** (sujet Observer) : formations, places, ballon, flèches, zones ; refuse un état incohérent. | `tactics-board.test.mjs` |
| [`formations.mjs`](../src/tactics/formations.mjs) | **Formations** (patron Strategy) : 11 places et postes, en trois phases de jeu. | `formations.test.mjs` |
| [`arrow-rules.mjs`](../src/tactics/arrow-rules.mjs) | **Règles des flèches** : fonctions pures qui valident passes et courses avant toute commande. | `arrow-rules.test.mjs` |
| [`commands.mjs`](../src/tactics/commands.mjs) | **Commandes annulables** et historique Annuler / Rétablir (patron Command). | `commands.test.mjs` |
| [`tactical-interaction.mjs`](../src/tactics/tactical-interaction.mjs) | Machine à états : un rayon devient sélection, déplacement, flèche ou zone. | `tactical-interaction.test.mjs` |
| [`pointer-input.mjs`](../src/tactics/pointer-input.mjs) | Souris et doigt hors AR : tap, visée au doigt, suppression du clic fantôme. | `pointer-input.test.mjs` |
| [`raycasting.mjs`](../src/tactics/raycasting.mjs) | Rayons depuis la caméra ou une pose WebXR, cibles sélectionnables, plan du terrain. | `raycasting.test.mjs` |
| [`tactical-metrics.mjs`](../src/tactics/tactical-metrics.mjs) | Mesures d'une équipe en mètres réels : largeur, profondeur, compacité. | `tactical-metrics.test.mjs` |
| [`offside.mjs`](../src/tactics/offside.mjs) | Ligne de hors-jeu (loi 11 de l'IFAB), calculée sur le tableau tactique. | `offside.test.mjs` |
| [`pitch-zones.mjs`](../src/tactics/pitch-zones.mjs) | Découpage du terrain en zones de lecture (fonctions pures, sans three.js). | `pitch-zones.test.mjs` |
| [`tactic-storage.mjs`](../src/tactics/tactic-storage.mjs) | Sauvegarde automatique de la tactique dans IndexedDB, et rétablissement au lancement. | `tactic-file.test.mjs`, `tactic-library.test.mjs`, `tactic-share.test.mjs` |
| [`tactic-library.mjs`](../src/tactics/tactic-library.mjs) | Tactiques enregistrées : enregistrer, relire, renommer, dupliquer, supprimer. | `tactic-library.test.mjs` |
| [`tactic-file.mjs`](../src/tactics/tactic-file.mjs) | Export et import d'une tactique en fichier JSON vérifié. | `tactic-file.test.mjs`, `tactic-share.test.mjs` |
| [`tactic-share.mjs`](../src/tactics/tactic-share.mjs) | Lien de partage : tactique compressée dans l'adresse, sans serveur. | `tactic-share.test.mjs` |
| [`team-identity.mjs`](../src/tactics/team-identity.mjs) | Noms des équipes dans les textes de l'application. | `team-identity.test.mjs` |
| [`team-colors.mjs`](../src/tactics/team-colors.mjs) | Palette de maillots et contrôle de contraste pour les daltonismes. | `team-identity.test.mjs` |
| [`player-appearance.mjs`](../src/tactics/player-appearance.mjs) | Apparence d'un joueur (coupe, couleurs, teint) et sa validation. | `player-appearance.test.mjs` |

### Animation — [`src/animation/`](../src/animation/)

Séquence animée image clé par image clé, et déplacement des joueurs lors d'un changement de formation. Commencer par [`tactical-sequence.mjs`](../src/animation/tactical-sequence.mjs).

| Module | Rôle | Tests unitaires |
| --- | --- | --- |
| [`tactical-sequence.mjs`](../src/animation/tactical-sequence.mjs) | Images clés de la séquence animée (sujet Observer), 12 au plus. | `marking.test.mjs`, `player-appearance.test.mjs`, `render-suspension.test.mjs` |
| [`sequence-player.mjs`](../src/animation/sequence-player.mjs) | Lecture de la séquence : interpolation, pause, vitesse, arrêt à tout changement. | `sequence.test.mjs` |
| [`formation-transition.mjs`](../src/animation/formation-transition.mjs) | Places cibles d'une formation et déplacement des joueurs, image par image. | `formation-transition.test.mjs` |
| [`player-warmup.mjs`](../src/animation/player-warmup.mjs) | Échauffement du joueur sélectionné : saut balistique, flexion, étirement, respiration ; sans three.js. | `player-animation.test.mjs` |

### Situations de jeu — [`src/scenarios/`](../src/scenarios/)

Bibliothèque de situations (contre-attaque, pressing, corner, coup franc…) : un module de chargement et des fichiers JSON de données. Commencer par [`scenarios.mjs`](../src/scenarios/scenarios.mjs).

| Module | Rôle | Tests unitaires |
| --- | --- | --- |
| [`scenarios.mjs`](../src/scenarios/scenarios.mjs) | Chargement et validation des situations de jeu (fichiers JSON du même dossier). | `scenarios.test.mjs` |

### Interface — [`src/ui/`](../src/ui/)

Sept espaces de coaching, panneaux, barre d'outils, thème, aide, raccourcis, mode présentation et mode diagnostic. Commencer par [`workspace-controller.mjs`](../src/ui/workspace-controller.mjs).

| Module | Rôle | Tests unitaires |
| --- | --- | --- |
| [`workspace-controller.mjs`](../src/ui/workspace-controller.mjs) | État des sept espaces de coaching (espace actif, panneau ouvert), sans donnée tactique. | `workspace-controller.test.mjs` |
| [`workspace-navigation.mjs`](../src/ui/workspace-navigation.mjs) | Rail et panneaux persistants, focus, bouton Retour, états AR et PWA. | — |
| [`onboarding.mjs`](../src/ui/onboarding.mjs) | Aide au premier lancement, non modale. | `interface.test.mjs` |
| [`keyboard-shortcuts.mjs`](../src/ui/keyboard-shortcuts.mjs) | Raccourcis clavier des outils, de l'abandon et de l'historique. | `interface.test.mjs`, `zones.test.mjs` |
| [`theme.mjs`](../src/ui/theme.mjs) | Thème clair, sombre ou automatique, partagé avec le visualiseur. | `theme-gallery.test.mjs` |
| [`diagnostics.mjs`](../src/ui/diagnostics.mjs) | Mode diagnostic (`?diagnostics`) : images par seconde, durée d'image, mémoire GPU estimée. | `diagnostics.test.mjs` |
| [`xr-options.mjs`](../src/ui/xr-options.mjs) | Choix avant session, repère préparé et sélecteur de source de pose dans les diagnostics. | Chrome/IWER |
| [`tactical-toolbar.mjs`](../src/ui/tactical-toolbar.mjs) | Barre d'outils tactique et bandeau d'aide. | `tactical-toolbar.test.mjs` |
| [`formation-panel.mjs`](../src/ui/formation-panel.mjs) | Boutons de formation, créés depuis le registre des stratégies. | — |
| [`team-panel.mjs`](../src/ui/team-panel.mjs) | Panneau « Équipes » : noms et maillots. | — |
| [`analysis-panel.mjs`](../src/ui/analysis-panel.mjs) | Panneau « Analyse tactique » : mesures et calques de lecture. | `tactical-metrics.test.mjs` |
| [`scenario-panel.mjs`](../src/ui/scenario-panel.mjs) | Panneau « Situations ». | — |
| [`sequence-panel.mjs`](../src/ui/sequence-panel.mjs) | Panneau de la séquence animée : image clé, lecture, vitesses. | `sequence.test.mjs` |
| [`saved-tactics-panel.mjs`](../src/ui/saved-tactics-panel.mjs) | Panneau « Tactiques enregistrées » : bibliothèque, fichiers, liens de partage. | — |
| [`zone-panel.mjs`](../src/ui/zone-panel.mjs) | Carte « Zones surlignées » de l'espace Outils tactiques. | `zones.test.mjs` |
| [`player-customization-panel.mjs`](../src/ui/player-customization-panel.mjs) | Panneau « Personnaliser le joueur » : coupe, cheveux, teint. | — |
| [`selected-player-actions.mjs`](../src/ui/selected-player-actions.mjs) | Boutons « Point de vue » et « Personnaliser le joueur » du joueur sélectionné. | `selected-player-actions.test.mjs` |
| [`presentation-mode.mjs`](../src/ui/presentation-mode.mjs) | Mode présentation « vestiaire » : interface masquée, numéros agrandis. | `presentation-mode.test.mjs` |

### Visualiseur de match (extension IA) — [`src/visualizer/`](../src/visualizer/)

Le visualiseur synchronise la vidéo avec un terrain 3D WebGPU placé dans une zone séparée par
défaut. Il lit l’analyse pré-calculée de l’extrait candidat de 29,04 s du match M7 de SoccerTrack v2
ou ouvre les résultats du serveur Python local. Commencer par le point d’entrée du navigateur.
[`visualizer-main.mjs`](../src/visualizer/visualizer-main.mjs) · [Extrait et reproduction de son analyse](visualiseur/visualiseur-reference-soccertrack.md)

Les scripts de préparation du candidat couvrent l’analyse du panorama, le contrôle de la
calibration, la préparation des annotations de référence et la mesure des écarts.
[`analyse_panorama.py`](../analysis/validation/analyse_panorama.py) · [`export_soccertrack_demo.py`](../analysis/validation/export_soccertrack_demo.py) · [`soccertrack_calibration.py`](../analysis/validation/soccertrack_calibration.py) · [`soccertrack_roles.py`](../analysis/validation/soccertrack_roles.py) · [`soccertrack_reference_set.py`](../analysis/validation/soccertrack_reference_set.py) · [`score_reference_demo.py`](../analysis/validation/score_reference_demo.py)

| Module | Rôle | Tests unitaires |
| --- | --- | --- |
| [`visualizer-main.mjs`](../src/visualizer/visualizer-main.mjs) | Point d'entrée du visualiseur (`visualizer.html`) : vidéo, terrain 3D, sources, galerie, qualité. | — |
| [`static-source.mjs`](../src/visualizer/static-source.mjs) | Source « démonstration » : exports statiques de `demo/`, vérifiés à la lecture. | `theme-gallery.test.mjs`, `visualizer-sources.test.mjs` |
| [`local-source.mjs`](../src/visualizer/local-source.mjs) | Source « analyse locale » : vidéo de l'utilisateur, analysée par le serveur Python de la machine. | `visualizer-sources.test.mjs` |
| [`api-client.mjs`](../src/visualizer/api-client.mjs) | Client de l'API du serveur d'analyse (`analysis/football_analysis/server.py`). | `paged-tracking.test.mjs`, `visualizer.test.mjs` |
| [`tracking-store.mjs`](../src/visualizer/tracking-store.mjs) | Données de suivi en mémoire, interpolation à un instant de la vidéo. | `paged-tracking.test.mjs`, `visualizer.test.mjs` |
| [`paged-tracking-store.mjs`](../src/visualizer/paged-tracking-store.mjs) | Lecture horodatée des longues analyses, segment par segment. | `paged-tracking.test.mjs` |
| [`overlay-pitch.mjs`](../src/visualizer/overlay-pitch.mjs) | Terrain 3D WebGPU synchronisé à la vidéo. | `visualizer.test.mjs` |
| [`tactical-report.mjs`](../src/visualizer/tactical-report.mjs) | Contrat des moments tactiques, contrôle des coordonnées, couverture et masquage sur les coupures. | `tactical-report.test.mjs` |
| [`tactical-overlay.mjs`](../src/visualizer/tactical-overlay.mjs) | Anneaux, contours avant et après, surface et flèche du moment sélectionné. | `tactical-report.test.mjs`, `visualizer-tactical-tests.mjs` |
| [`overlay-frame.mjs`](../src/visualizer/overlay-frame.mjs) | Déplacement, redimensionnement, réduction et verrouillage du panneau 3D. | `visualizer.test.mjs` |
| [`auto-placement.mjs`](../src/visualizer/auto-placement.mjs) | Placement automatique lorsque le panneau 3D est incrusté sur la vidéo. | `visualizer.test.mjs` |
| [`video-annotations.mjs`](../src/visualizer/video-annotations.mjs) | Annotations dessinées sur la vidéo (boîtes, identifiants, équipes). | `visualizer.test.mjs` |
| [`demo-gallery.mjs`](../src/visualizer/demo-gallery.mjs) | Galerie des démonstrations, verdicts de contrôle et masquage d'une calibration rejetée. | `theme-gallery.test.mjs` |
| [`analytics.mjs`](../src/visualizer/analytics.mjs) | Indicateurs tactiques estimés à partir des positions projetées. | `visualizer.test.mjs` |
| [`format.mjs`](../src/visualizer/format.mjs) | Mise en forme des valeurs affichées (durées, distances, vitesses). | `visualizer-sources.test.mjs`, `visualizer.test.mjs` |

Hors de `src/` : [`index.html`](../index.html), [`visualizer.html`](../visualizer.html), [`sw.mjs`](../sw.mjs)
(Service Worker), [`sw.js`](../sw.js) (migration des installations anciennes), [`manifest.json`](../manifest.json),
[`styles/`](../styles/), [`tests/`](../tests/) et, pour le visualiseur, le serveur d'analyse Python
[`analysis/`](../analysis/README.md).
<!-- organisation:fin -->

---

## 1. Ce qui se passe au chargement

Le navigateur charge `index.html`, qui déclare une carte d'import puis lance `src/main.mjs`. Tout le reste découle de ce fichier, dans cet ordre :

```mermaid
flowchart TD
  A["index.html"] --> B["Carte d'import : three pointe vers vendor/three-r187-webgpu"]
  B --> C["src/main.mjs : start()"]
  C --> P["setUpPwa() : Service Worker, bouton d'installation, avis de nouvelle version, badge hors-ligne"]
  P --> EM["installEmulatorIfRequested() : IWER, seulement avec ?iwer (avant le moteur de rendu)"]
  EM --> I0["init() : asynchrone"]
  I0 --> D["createSceneContext() : moteur WebGPU (await), caméra, lumières, contrôles, pitchGroup"]
  D --> E["createPitch() : plateau, gazon, lignes, buts"]
  E --> F["createTeam() pour chaque équipe : formation (Strategy) et pions (Factory)"]
  F --> G["createBall() et createReticle()"]
  G --> H["setAnimationLoop() : la scène est redessinée à chaque image, l'écran de chargement s'efface"]
  H --> H2["setUpArSession() : boutons, toucher et observateurs de la session AR"]
  H2 --> I["detectAugmentedReality() : badge d'état de l'AR"]
  D -. "WebGPU absent" .-> X["showStartupError() : message à la place du terrain, sans repli WebGL"]
```

Les modules dépendent les uns des autres ainsi (une flèche signifie « importe ») :

```mermaid
flowchart LR
  main["main.mjs"] --> scene["scene.mjs"]
  main --> pitch["pitch.mjs"]
  main --> players["players.mjs"]
  main --> team["team.mjs"]
  main --> ball["ball.mjs"]
  main --> formations["formations.mjs"]
  main --> config["config.mjs"]
  main --> xr["xr-support.mjs"]
  main --> emu["dev-emulator.mjs"]
  main --> pwa["pwa.mjs"]
  main --> session["xr-session.mjs (sprint 2)"]
  main --> arview["ar-view.mjs (sprint 2)"]
  main --> loop["render-loop.mjs (sprint 2)"]
  main --> surface["ar-surface.mjs (sprint 3)"]
  main --> reticle["reticle.mjs (sprint 3)"]
  scene --> webgpu["webgpu.mjs (sprint 3)"]
  session --> events["events.mjs (sprint 2)"]
  surface --> events
  surface --> placement
  arview --> placement["ar-placement.mjs (sprint 2)"]
  team --> formations
  emu --> xr
  emu -. "avec ?iwer" .-> extras["dev-xr-emulation.mjs (sprint 3)"]
  scene --> config
  pitch --> config
  players --> config
  ball --> config
  formations --> config
  pwa -. enregistre .-> sw["sw.mjs"]
```

Les modules qui créent des objets 3D (`scene`, `pitch`, `players`, `team`, `ball`, `reticle`, `webgpu`) importent aussi three.js, non représenté ici.

---

## 2. Les notions à connaître

### 2.1 three.js en six notions

| Notion | Dans notre code | Rôle |
| --- | --- | --- |
| Scène (`THREE.Scene`) | `scene.mjs` | Contient tout ce qui est affiché |
| Caméra (`PerspectiveCamera`) | `scene.mjs` | Le point de vue ; en AR, c'est le téléphone qui la pilotera (sprint 2) |
| Moteur de rendu (`WebGpuOnlyRenderer` depuis le sprint 3, `WebGLRenderer` avant) | `webgpu.mjs`, `scene.mjs` | Dessine la scène dans un canvas, à chaque image, en WebGPU |
| Maillage (`Mesh`) = géométrie + matériau | `pitch.mjs`, `players.mjs`, `ball.mjs` | Un objet visible : sa forme, et l'apparence de sa surface |
| Groupe (`Group`) et graphe de scène | `pitchGroup` | Déplacer un parent déplace tous ses enfants |
| Boucle de rendu (`setAnimationLoop`) | `main.mjs` | Redessine la scène à chaque image ; en WebXR, c'est la session qui la cadence |

Le graphe de scène du sprint 1 :

```text
scene
├── lumières            hémisphérique et directionnelle, sans ombres portées
├── table               vue 3D hors AR seulement
└── pitchGroup          groupe racine : le déplacer ou l'ancrer déplace tout le terrain
    ├── pitch           plateau, gazon et buts
    ├── team-blue       11 joueurs
    ├── team-red        11 joueurs
    └── ball
```

### 2.2 Unités et repère

- **L'unité est le mètre.** Le terrain réel (105 × 68 m) devient une maquette de 0,6 × 0,389 m : l'échelle vaut 0,6/105, soit environ 1/175. En AR, ces mètres seront de vrais mètres : la maquette aura sa taille réelle sur la table.
- **L'axe Y monte.** Le gazon est le plan y = 0 ; joueurs et ballon reposent dessus.
- **L'axe X suit la longueur, l'axe Z la largeur.** L'origine est le point central.
- **Les Bleus attaquent vers +X, les Rouges vers −X.** Le flanc droit des Bleus est du côté +Z.

Vu de dessus, avec la caméra de la vue « télévision » en bas du schéma :

```text
            −Z (flanc gauche des Bleus)
   ┌───────────────────┬───────────────────┐
   │                   │                   │
−X │  but des Bleus    ●    but des Rouges │ +X
   │                   │                   │
   └───────────────────┴───────────────────┘
            +Z (flanc droit des Bleus)
```

### 2.3 WebXR, en bref

WebXR est l'API du navigateur qui donne accès à la réalité augmentée. Le sprint 1 ne fait que détecter sa présence ; les sprints suivants l'utiliseront ainsi :

| Notion | Rôle | Sprint |
| --- | --- | --- |
| Session `immersive-ar` | Le navigateur affiche l'image de la caméra et dessine la scène par-dessus | S2 |
| Couche de rendu (`XRWebGLLayer`) | Relie le canvas WebGL à la session ; three.js la crée lui-même | S2 |
| Liaison WebXR/WebGPU (`XRGPUBinding`) et couche de projection | Remplacent `XRWebGLLayer` : la session est rendue en WebGPU (fonctionnalité `webgpu`) | S3 |
| Espace de référence `local-floor` | Un repère dont l'origine est au sol, là où se trouve l'utilisateur | S2 |
| DOM Overlay | Afficher nos boutons HTML par-dessus la vue AR | S2 |
| Hit test | Trouver la surface réelle (la table) sous un rayon partant de l'écran | S3 |
| Ancre (`XRAnchor`) | Garder le terrain fixe sur la table quand le suivi se corrige | S3 |

WebXR n'existe qu'en contexte sécurisé : HTTPS, ou `localhost` pendant le développement.

### 2.4 PWA, en bref

Une application web progressive repose sur deux fichiers : le **manifeste** (`manifest.json`), qui permet de l'installer sur l'écran d'accueil, et le **Service Worker** (`sw.mjs`), qui met ses fichiers en cache pour la lancer hors-ligne. L’adresse historique `sw.js` reste un script de migration pour les installations anciennes.

---

## 3. Fichier par fichier

### [`index.html`](../index.html)

La page déclare une **carte d'import** : elle permet d'écrire `import * as THREE from 'three'` dans nos modules, alors que three.js est copié dans `vendor/three-r187-webgpu/`. Les deux pages pointent vers la même distribution WebGPU compilée et auditée.

```html
<script type="importmap">
  { "imports": {
      "three": "./vendor/three-r187-webgpu/three.mjs",
      "three/webgpu": "./vendor/three-r187-webgpu/three.mjs",
      "three/tsl": "./vendor/three-r187-webgpu/three.tsl.mjs",
      "three/addons/controls/OrbitControls.js": "./vendor/three-r187-webgpu/addons/controls/OrbitControls.mjs",
      "three/addons/": "./vendor/three-r187-webgpu/addons/" } }
</script>
```

Le reste de la page :

- la zone de rendu (`#scene-container`), où three.js insère son canvas ;
- l'interface superposée (`#overlay`), racine du DOM Overlay en AR : le nom de l'application, le badge d'état de l'AR (`#xr-status`), les pastilles des formations et le bouton « Recentrer » (`#reset-view`) ; depuis le sprint 2, aussi « Entrer en AR », « Quitter l'AR » et un message d'échec (`#ar-message`) ; depuis le sprint 3, le badge du rendu (`#gpu-status`), le badge hors-ligne, l'avis de nouvelle version et les boutons « Déplacer le terrain », « Installer l'application » et « Copier l'adresse du réglage » ;
- l'écran de chargement (`#loader`) ;
- un message pour les navigateurs sans JavaScript.

Chaque bloc porte un commentaire d'en-tête, comme l'exige le cahier (§7.1). La balise `viewport` contient `viewport-fit=cover`, nécessaire pour gérer l'encoche des téléphones. [Feuille de style du tableau](../styles/app.css)

### [`src/config.mjs`](../src/config.mjs)

Toutes les constantes partagées, au même endroit :

| Constante | Valeur | Pourquoi |
| --- | --- | --- |
| `REAL_PITCH` | 105 × 68 m | Dimensions réglementaires d'un terrain |
| `PITCH_LENGTH` | 0,6 m | Taille de la maquette demandée par le cahier : environ 60 × 40 cm (§1.4) |
| `PITCH_SCALE` | 0,6/105 ≈ 1/175 | Facteur entre le réel et la maquette |
| `PITCH_RUNOFF` | 4 m réels | Bande de gazon autour des lignes, où se trouvent les buts |
| `BOARD_LENGTH`, `BOARD_WIDTH` | 0,646 × 0,434 m | Plateau complet, bande de gazon comprise |
| `PLAYER_SIZE` | rayon 6,5 mm, hauteur 2,8 cm | Pions exagérés environ 2,7 fois pour rester lisibles (voir §5) ; zone de sélection de 1,4 cm de rayon |
| `BALL_RADIUS` | 4,2 mm | Ballon exagéré, sinon invisible à cette échelle |
| `TEAMS` | Bleus et Rouges | Couleur, sens d'attaque (`attacksPositiveX`) |
| `DEFAULT_FORMATIONS` | Bleus 4-3-3, Rouges 4-4-2 | Le scénario de démonstration du cahier (§4.1) |
| `SCENE_COLORS` | | Couleurs du fond, de la table, du gazon, des lignes et des buts |

`Object.freeze` empêche de modifier ces objets par erreur.

### [`src/renderer/scene.mjs`](../src/renderer/scene.mjs)

Crée tout ce qui entoure le terrain. Ses fonctions :

- **`createRenderer`** : depuis le sprint 3, un moteur de rendu WebGPU sans repli WebGL, créé par `createWebGpuRenderer` (`src/renderer/webgpu.mjs`, expliqué dans [sprint-3.md](academic/sprint-3.md#3-rendu-webgpu-sans-repli-webgl)), avec anticrénelage et fond transparent (`alpha: true`). La fonction est asynchrone : WebGPU demande l'adaptateur et le périphérique graphique avant le premier rendu. Le fond transparent sert en AR, où l'image de la caméra doit apparaître derrière la scène. La densité de pixels est plafonnée à 2 pour ménager les téléphones. Aux sprints 1 et 2, c'était un `WebGLRenderer`.
- **`addLights`** : une seule lumière directionnelle (intensité 1,6), qui donne le relief, et une lumière d'ambiance hémisphérique (ciel blanc, sol vert sombre, intensité 2,2), très peu coûteuse. Aucune ombre portée : c'est le calcul le plus lourd sur mobile. Le cahier conseille « une seule lumière » (§6.3) : si la mesure de fluidité du sprint 6 le demande, la lumière hémisphérique pourra être retirée.
- **`createTable`** : un disque sombre sous le terrain, nommé `table`. Il n'existe que hors AR : en AR, la vraie table le remplace.
- **`createControls`** : `OrbitControls` pour tourner, zoomer et déplacer la vue. L'amortissement rend les gestes fluides, la distance est bornée entre 15 cm et 3 m, et l'angle vertical est limité à 82° pour ne jamais passer sous la table.
- **`frameWholePitch`** : le **cadrage automatique**, détaillé ci-dessous.
- **`createSceneContext`** : assemble le tout, crée la caméra (plan proche à 1 cm, plan lointain à 20 m, adaptés à une maquette de 60 cm) et le groupe `pitchGroup`, et gère le redimensionnement de la fenêtre. Depuis le sprint 2, il renvoie aussi `table` et `resize`, qui ne fait rien pendant une session AR. WebXR est activé (`renderer.xr.enabled = true`) ; depuis le sprint 3, avant l'initialisation de WebGPU, pour obtenir un adaptateur compatible XR. Depuis le sprint 3 aussi, `createSceneContext` est asynchrone.

**Le cadrage automatique.** Le terrain doit tenir à l'écran, en paysage comme en portrait. Plutôt qu'une formule approchée, la fonction mesure :

1. Elle choisit un angle de vue : en paysage, vue latérale « télévision » (élévation d'environ 40°, champ de 45°) ; en portrait, vue depuis le but des Bleus (élévation d'environ 54°, champ de 55°), qui exploite la hauteur de l'écran.
2. Elle place la caméra à 20 cm du centre, dans cette direction.
3. Elle **projette les 8 coins du plateau** à l'écran (`Vector3.project`), en coordonnées normalisées où 1 correspond au bord de l'écran.
4. Si un coin dépasse 0,92 en largeur ou 0,74 en hauteur (la marge laisse place aux bandeaux de l'interface), elle recule la caméra de 4 % et recommence.

Une première version, fondée sur une formule, coupait les coins du terrain à cause de la perspective. Les vérifications du sprint 1 l'ont montré, et cette méthode l'a remplacée.

Au redimensionnement, la vue n'est recadrée que si l'écran passe de paysage à portrait, ou l'inverse. Sur mobile, la barre d'adresse qui apparaît et disparaît redimensionne la fenêtre en permanence : recadrer à chaque fois effacerait la vue choisie par l'utilisateur.

### [`src/renderer/pitch.mjs`](../src/renderer/pitch.mjs)

Construit le terrain. Les lignes ne viennent pas d'une image : elles sont **dessinées sur un canvas 2D**, puis appliquées comme texture.

- **`drawPitchCanvas`** : crée un canvas de 1808 × 1216 pixels, soit 16 pixels par mètre réel. L'astuce : `ctx.scale(16, 16)` permet ensuite de dessiner directement en mètres réels, avec les mesures des lois du jeu de l'IFAB. On peint d'abord le gazon, puis une bande de tonte sur deux (14 bandes de 7,5 m), puis les lignes et les arcs de coin.
- **`drawPenaltyEnd`** : surface de réparation (16,5 × 40,32 m), surface de but (5,5 × 18,32 m), point de penalty à 11 m et arc de cercle. L'arc ne doit apparaître qu'en dehors de la surface : son demi-angle vaut arccos((16,5 − 11) / 9,15) ≈ 53°.
- **`createGrass`** : un `PlaneGeometry` couché à plat (rotation de −90° autour de X) qui reçoit la texture. Le filtrage anisotrope garde les lignes nettes quand on regarde le terrain en biais, et `SRGBColorSpace` respecte les couleurs du canvas. Depuis le sprint 3, le niveau maximal se lit avec `renderer.getMaxAnisotropy()`, car `renderer.capabilities` n'existe qu'en WebGL.
- **`createBoard`** : une boîte de 8 mm d'épaisseur sous le gazon, abaissée de 0,3 mm. Sans ce décalage, le dessus de la boîte et le gazon seraient exactement au même niveau et clignoteraient (« z-fighting »).
- **`createGoal`** : deux poteaux, une barre transversale et un filet translucide. Le filet est une boîte dont deux faces sont invisibles : la bouche du but et le sol. Les faces d'une `BoxGeometry` sont rangées dans l'ordre +x, −x, +y, −y, +z, −z, d'où le tableau de six matériaux. La même fonction construit les deux buts ; celui de droite est tourné de 180°. La largeur du but suit l'échelle (4,2 cm), sa hauteur est exagérée (2 cm) pour rester visible.
- **`createCornerFlags`** : les quatre drapeaux, plantés aux angles des lignes. Hampes et toiles sont deux maillages instanciés : quatre drapeaux, deux appels de dessin. La toile est un plan ondulé, visible des deux côtés, tourné vers le terrain en biais (26°) pour se voir de côté comme de derrière un but.

Les lignes font 0,3 m réel au lieu de 0,12 m, pour rester lisibles à cette échelle. Pour des lignes plus nettes, on peut augmenter `PIXELS_PER_METER`, mais la taille de la texture croît avec son carré.

### [`src/tactics/formations.mjs`](../src/tactics/formations.mjs)

Le **patron Strategy** du cahier (§3.4) : chaque formation est une classe qui sait calculer les positions de ses 11 joueurs.

```mermaid
classDiagram
  class FormationStrategy {
    +name
    +lines
    +computePositions()
  }
  FormationStrategy <|-- Formation442
  FormationStrategy <|-- Formation433
  FormationStrategy <|-- Formation352
```

- **Le repère normalisé.** Une formation ne connaît ni la taille du terrain ni le sens d'attaque. Elle décrit chaque joueur par x (0 = sa propre ligne de but, 0,5 = la ligne médiane) et y (0 = son flanc gauche, 1 = son flanc droit). Une même formation sert donc aux deux équipes.
- **Les lignes.** Chaque formation se décrit ligne par ligne, du gardien à l'attaque ; tous les joueurs d'une ligne partagent la même profondeur x, sauf exception (le milieu défensif du 4-3-3 joue plus bas, à x = 0,27). La ligne du gardien est commune aux trois formations, la défense à quatre au 4-4-2 et au 4-3-3.
- **`computePositions`** est écrit une seule fois, dans la classe de base : il aplatit les lignes en 11 positions et vérifie qu'il y en a bien 11. Les sous-classes ne fournissent que `name` et `lines` (patron « méthode de modèle », au service de Strategy).
- **`FORMATIONS` et `getFormation`** : le registre des formations par nom, et une erreur claire pour un nom inconnu.
- **`toPitchCoordinates`** convertit une position normalisée en mètres de la scène :

  x_scène = s × (x − 0,5) × 0,6 et z_scène = s × (y − 0,5) × 0,389, avec s = +1 pour les Bleus et s = −1 pour les Rouges.

  Pour les Rouges, le signe inverse les deux axes : c'est une rotation de 180° autour du point central, ce qui place leur gardien dans l'autre but et leur flanc droit du bon côté.

Tous les joueurs sont placés dans leur moitié, comme au coup d'envoi : aucun n'entre dans le rond central (9,15 m).

**Ajouter une formation**, par exemple un 5-3-2, revient à écrire une classe dans ce fichier et à l'enregistrer :

```js
export class Formation532 extends FormationStrategy {
  get name() { return '5-3-2'; }
  get lines() {
    return [
      GOALKEEPER_LINE,
      { x: 0.16, slots: [ /* 5 défenseurs : { y, number, role } */ ] },
      { x: 0.30, slots: [ /* 3 milieux */ ] },
      { x: 0.44, slots: [ /* 2 attaquants */ ] },
    ];
  }
}
// puis l'ajouter dans FORMATIONS : new Formation532()
```

Les tests vérifient automatiquement toute formation enregistrée : 11 joueurs, numéros 1 à 11, placements valides.

### [`src/renderer/players.mjs`](../src/renderer/players.mjs)

Le **patron Factory** du cahier (§3.4) : `PlayerFactory.createPlayer({ team, number, role })` fabrique un pion complet selon l'équipe.

Un joueur est un `Group` de cinq éléments :

| Élément | Forme | Rôle |
| --- | --- | --- |
| Socle | Cylindre aplati, rayon d'environ 9 mm | Le pied du pion, à la couleur de l'équipe |
| Flèche | Triangle blanc posé au sol | Indique le sens d'attaque |
| Corps | Capsule de 2,8 cm | La silhouette du joueur |
| Numéro | Sprite (image toujours tournée vers la caméra) | Lisible sous tous les angles, en AR comme hors AR |
| Zone de sélection `hitbox` | Cylindre invisible, rayon 1,4 cm | Agrandit la cible du doigt pour le raycasting du sprint 5 (cahier §6.3) |

Trois points à savoir expliquer :

- **Ressources partagées.** Une seule fabrique sert les deux équipes : les géométries sont créées une fois et partagées par les 22 joueurs, il n'existe qu'un matériau par équipe, et un matériau de numéro par équipe et par numéro (22 au total). Cela économise la mémoire et le travail de la carte graphique, une contrainte du cahier (§6.1).
- **Les numéros** sont dessinés sur un petit canvas de 128 × 128 pixels (disque blanc, contour et chiffre à la couleur de l'équipe), puis affichés par un `Sprite`.
- **La zone de sélection invisible reste touchable.** Son matériau a `visible: false` : elle n'est pas dessinée, mais le `Raycaster` de three.js la détecte quand même. Dans three.js r186, et toujours dans la r187 du sprint 3, `Mesh.raycast` ne vérifie que l'existence du matériau, pas sa visibilité (observation historique du 14 novembre 2026). Au sprint 5, il suffira de viser la liste des hitbox ; `hit.object.parent` sera le joueur, et son `userData` (équipe, numéro, poste) dira lequel a été touché.

Les Rouges sont tournés de 180° (`rotation.y = Math.PI`) pour que leur flèche pointe vers le but des Bleus.

Le cahier (§6.3) cite aussi `InstancedMesh`, qui dessine de nombreuses copies d'une forme en un seul appel. Aux sprints 1 à 5, il n'était pas utilisé : chaque joueur restait un objet indépendant, simple à sélectionner et à déplacer.

**Depuis le sprint 6, socles, flèches et corps sont instanciés**, après une mesure : 88 des 115 appels de dessin venaient des joueurs. `createTeamMeshes(team, joueurs)` crée, pour chaque équipe, un objet `TeamMeshes` : trois `InstancedMesh` de 11 instances (socles, flèches, corps), avec les mêmes géométries et matériaux partagés. Le `Group` de chaque joueur ne garde que son numéro et sa zone de sélection, mais il reste l'objet qu'on déplace, qu'on anime et qu'on sélectionne. À chaque image, `TeamMeshes.update()` recopie dans les instances la matrice des seuls joueurs qui ont bougé, et ne demande un envoi au processeur graphique (`instanceMatrix.needsUpdate`) que dans ce cas. Résultat : 55 appels de dessin au lieu de 115. Le tableau ci-dessus décrit donc le pion tel qu'on le voit ; ses trois premières formes sont dessinées par les maillages instanciés de l'équipe. Mesures dans [sprint-6.md](academic/sprint-6.md#3-performance--mesurer-puis-optimiser).

### [`src/renderer/team.mjs`](../src/renderer/team.mjs)

`createTeam(team, formation, playerFactory)` relie les deux patrons : la stratégie fournit les 11 positions, la fabrique crée les 11 pions, et `toPitchCoordinates` les place. Le groupe obtenu (`team-blue` ou `team-red`) retient la formation dans son `userData`.

### [`src/renderer/ball.mjs`](../src/renderer/ball.mjs)

Une sphère blanche de 4,2 mm de rayon, posée sur le point central (`y = BALL_RADIUS`, pour qu'elle repose sur le gazon).

### [`src/ar/xr-support.mjs`](../src/ar/xr-support.mjs)

- **`isImmersiveArSupported`** répond à la question « ce navigateur peut-il ouvrir une session AR ? » en trois vérifications : contexte sécurisé (HTTPS ou localhost), présence de `navigator.xr`, puis `navigator.xr.isSessionSupported('immersive-ar')`. Toute erreur vaut « non ».
- **`showXrStatus`** met à jour le badge : vérification, AR disponible, AR émulée ou AR indisponible. Depuis le sprint 3, aussi « AR : réglage WebGPU à activer », quand l'AR existe mais sans la liaison WebXR/WebGPU (`XRGPUBinding`). Sans AR, l'application reste utilisable en vue 3D, comme proposé par l'état de l'art.

### [`src/ar/dev-emulator.mjs`](../src/ar/dev-emulator.mjs)

Permet de tester l'AR sur PC, sans téléphone, avec **IWER** (Meta, licence MIT). L'Immersive Web Emulator prévu au cahier (§4.2) est archivé depuis le 1er octobre 2026 ; IWER est son moteur, toujours maintenu.

- Il ne se charge que si l'adresse contient `?iwer` **et** si le navigateur n'a pas d'AR native : il ne peut donc jamais gêner un vrai téléphone.
- Il importe la distribution [IWER WebGPU locale](../src/vendor/iwer-webgpu/README.md), déjà incluse dans la coquille, et installe le casque virtuel.
- Le module `src/ar/dev-xr-emulation.mjs` fournit une liaison WebXR/WebGPU pour l’émulateur, une table virtuelle et les entrées simulées. IWER ne donne aucune preuve de suivi par la caméra d’un téléphone.

### [`src/pwa.mjs`](../src/pwa.mjs) et [`sw.mjs`](../sw.mjs)

`registerServiceWorker` enregistre `sw.mjs` en module, seulement en contexte sécurisé. Un navigateur refusant ce type de Worker reçoit le même script en mode classique. Le fichier `sw.mjs` est à la racine du dépôt parce que **l'emplacement d'un Service Worker fixe sa portée** : à la racine, il contrôle toutes les pages de l'application. Le cycle de migration de l’ancien `sw.js` est décrit dans [migration-mjs.md](architecture/migration-mjs.md).

Depuis le sprint 3, `pwa.mjs` gère aussi :

- `setUpInstallButton` : bouton « Installer l'application », branché sur l'invite du navigateur (`beforeinstallprompt`), qui ne sert qu'une fois ; masqué si l'application est déjà installée ;
- `watchForUpdates` : avis « Nouvelle version installée » quand un nouveau Service Worker prend le contrôle (`controllerchange`), mais pas à la première visite ;
- `watchNetworkStatus` : badge « Hors-ligne », selon les événements `online` et `offline`.

Le Service Worker réagit à trois événements :

| Événement | Ce qu'il fait |
| --- | --- |
| `install` | Télécharge les entrées de `APP_SHELL` d'un bloc (`cache.addAll`), sans le cache HTTP du navigateur (`cache: 'reload'`), dans le cache de la version (`football-simulator-<SHELL_VERSION>`), puis s'active aussitôt (`skipWaiting`). Si un seul fichier échoue, rien n'est installé |
| `activate` | Supprime les caches des versions précédentes et prend le contrôle des pages ouvertes (`clients.claim`) |
| `fetch` | Fichiers de la coquille : depuis le cache de la version (`fromShell`). Autres requêtes de la même origine : réseau d'abord, avec délai. Les requêtes vers d’autres origines passent sans cache |

```mermaid
flowchart TD
  R["Requête GET de la même origine"] --> Q{"Fichier de APP_SHELL ?"}
  Q -- "oui" --> SH["Cache de la version installée, paramètres d'adresse ignorés. S'il manque : réseau, sans mise en cache"]
  Q -- "non" --> NF["Réseau d'abord"]
  NF --> HAS{"Copie dans le cache ?"}
  HAS -- "non" --> W["Attendre le réseau, puis mettre le cache à jour"]
  HAS -- "oui" --> SLOW{"Réseau jugé lent depuis moins de 15 s ?"}
  SLOW -- "oui" --> C["Répondre depuis le cache"]
  SLOW -- "non" --> NET{"Réponse du réseau en moins de 3 s ?"}
  NET -- "oui" --> U["Répondre et mettre le cache à jour"]
  NET -- "non : lent ou coupé" --> C
```

**Depuis le sprint 6, une coquille à version de contenu.** Jusqu'au sprint 5, le code passait par le réseau d'abord, fichier par fichier : pendant un déploiement, sur un réseau lent, une page pouvait recevoir certains fichiers de la nouvelle version et d'autres de l'ancienne. Un test de bout en bout le reproduit, et l'ancien `sw.js` y échoue. Désormais :

- `SHELL_VERSION` est une empreinte SHA-256 du contenu des fichiers de `APP_SHELL`, recalculée par `npm run shell-version` ([`tests/shell-version.mjs`](../tests/shell-version.mjs)). Un fichier modifié change donc `sw.mjs`, et le navigateur installe la nouvelle version complète ;
- la coquille est servie depuis le cache de sa version (`fromShell`) : une page ne mélange jamais deux versions, et se lance sans attendre le réseau ;
- la nouvelle version s'applique quand l'utilisateur touche « Recharger », sur l'avis « Nouvelle version installée ».

Le délai de 3 secondes (ajouté le 12 novembre 2026, voir [sprint-2.md](academic/sprint-2.md#12-test-sur-android)) ne sert plus qu'aux autres requêtes de la même origine. Une connexion très lente peut faire attendre le navigateur plus d'une minute par fichier : si le cache possède le fichier, le réseau a 3 secondes (`NETWORK_TIMEOUT_MS`) ; au-delà, le cache répond, et il répond directement pendant les 15 secondes suivantes (`SLOW_NETWORK_WINDOW_MS`). Les fonctions : `fetchAndCache` télécharge et met en cache, `findInCache` cherche la copie, `withTimeout` limite l'attente, `networkFirst` choisit la réponse.

Deux règles à respecter, vérifiées par `npm test` (`tests/unit/service-worker.test.mjs`) : **tout nouveau fichier de l'application doit être ajouté à `APP_SHELL`**, et **`npm run shell-version` suit chaque modification d'un fichier de la coquille**. Le numéro `CACHE_VERSION`, incrémenté à la main jusqu'au sprint 5, a disparu. Détail dans [sprint-6.md](academic/sprint-6.md#6-pwa--une-seule-version-à-la-fois).

### [`manifest.json`](../manifest.json)

Rend l'application installable : nom (« Football Simulator », et « Football Sim » sous l'icône, où la place est limitée), page de départ et portée relatives (`./`, pour fonctionner sous le sous-chemin de GitHub Pages), affichage sans barre d'adresse comme une application installée (`display: standalone`) et icônes. L'icône « maskable » garde son motif dans la zone sûre (un cercle de 80 % de la largeur), parce qu'Android la découpe en cercle ou en carré arrondi. Depuis le sprint 3 : un identifiant stable (`id`) et deux captures (`assets/screenshots/`, formats `wide` et `narrow`), que Chrome montre dans sa fenêtre d'installation.

### [`styles/app.css`](../styles/app.css)

- `#overlay` a `pointer-events: none` : les gestes traversent l'interface et atteignent le terrain ; seuls les boutons les captent.
- Le canvas a `touch-action: none` : le navigateur ne fait ni défiler ni zoomer la page, et les gestes vont aux contrôles d'orbite.
- Les marges utilisent `env(safe-area-inset-…)` pour éviter l'encoche des téléphones.
- Les boutons font au moins 48 px de haut, pour un usage d'une seule main (cahier §2.3).
- `prefers-reduced-motion` supprime le fondu de l'écran de chargement pour les utilisateurs qui le demandent.
- Depuis le sprint 2, les boutons sont regroupés dans `.actions`, alignés à droite, et pendant une session AR (`body[data-xr="active"]`) l'interface passe au-dessus du conteneur plein écran de l'émulateur IWER.
- Depuis le sprint 3 : la règle `[hidden] { display: none !important; }`, sans laquelle les badges en `display: flex` resteraient visibles malgré l'attribut `hidden` ; les états du badge du rendu ; l'avis de nouvelle version ; et, en AR, le masquage des boutons d'installation et de copie.

### [`src/main.mjs`](../src/main.mjs)

Le chef d'orchestre : il appelle les modules dans l'ordre du schéma de la partie 1. Depuis le sprint 3, le démarrage est asynchrone (`start()`, puis `await init()`), car WebGPU s'initialise avant le premier rendu. Quatre détails :

- `currentFormation` retenait la formation de chaque équipe ; c'est l'un des noms donnés en exemple par le cahier (§7.1), comme `pitchGroup`. Depuis le sprint 4, c'est le tableau tactique (`TacticsBoard`, `src/tactics/tactics-board.mjs`) qui la retient, et des boutons la changent : voir [sprint-4.md](academic/sprint-4.md).
- Le nom de chaque formation s'affiche dans les pastilles du bandeau supérieur.
- `renderer.setAnimationLoop` remplace `requestAnimationFrame` : en session WebXR, c'est le casque ou le téléphone qui cadence les images, et seule cette méthode le permet. Quand la scène est prête, la classe `is-ready` est ajoutée à la page et l'écran de chargement s'efface.
- Si WebGPU est indisponible, `init()` lève une `WebGpuUnavailableError` : `showStartupError` remplace alors l'écran de chargement par un message qui dépend de la cause (pas de WebGPU, aucun processeur graphique utilisable), au lieu d'une page vide. Il n'y a pas de repli WebGL. Aux sprints 1 et 2, le message portait sur WebGL.

Depuis le sprint 2, la boucle de rendu elle-même est dans `render-loop.mjs`, et `setUpArSession()` branche les boutons de l'AR et les observateurs de la session : voir [sprint-2.md](academic/sprint-2.md). Depuis le sprint 3, `setUpArSession()` crée aussi la pose du terrain (`SurfacePlacement`) à chaque session, écoute le toucher (`select`) et ses états (`statechange`), et `setUpPwa()` branche la PWA : voir [sprint-3.md](academic/sprint-3.md). Depuis le sprint 5, `init()` crée aussi l'historique des commandes, la vue tactique, l'interaction et la saisie par pointeur, et `setUpArSession()` envoie chaque toucher à la pose du terrain ou à l'interaction tactique (`routeXrSelect`) : voir [sprint-5.md](academic/sprint-5.md).

### [`vendor/three-r187-webgpu/`](../vendor/three-r187-webgpu/README.md)

Distribution WebGPU de Three.js r187, reconstruite depuis une archive vérifiée. Les entrées Three.js,
TSL et OrbitControls partagent les modules de `chunks/`. Les empreintes et les licences sont
vérifiées au conditionnement du site et à l’audit du graphe. La distribution IWER locale suit la même
démarche et répond hors ligne depuis la coquille.

### Fichiers du sprint 5

Le sprint 5 ajoute neuf modules, expliqués dans [sprint-5.md](academic/sprint-5.md) :

- **`src/tactics/raycasting.mjs`** : le calcul commun. Un rayon depuis la caméra (`setRayFromCamera`) ou depuis la pose d'une source d'entrée WebXR (`setRayFromXrPose`), la zone de sélection la plus proche (`pickTarget`), le point du plan du gazon dans le repère du terrain (`intersectPitchPlane`).
- **`src/tactics/tactical-interaction.mjs`** : la machine à états. Elle reçoit des rayons et crée des commandes ; elle ne dessine rien.
- **`src/tactics/commands.mjs`** : le patron Command. Cinq commandes annulables et l'historique (`CommandHistory`).
- **`src/renderer/tactical-view.mjs`** et **`src/renderer/tactical-arrows.mjs`** : la scène suit le tableau tactique ; flèches 3D, anneau de sélection, aperçu.
- **`src/tactics/pointer-input.mjs`** et **`src/ar/xr-input.mjs`** : la saisie, à la souris ou au doigt hors AR, par l'événement `select` en AR.
- **`src/ui/tactical-toolbar.mjs`** : la barre d'outils et le bandeau d'aide.
- **`src/ui/diagnostics.mjs`** : le mode diagnostic (`?diagnostics`).

`src/tactics/tactics-board.mjs` garde désormais tout l'état tactique : formations, places des joueurs et du ballon, flèches. `src/renderer/ball.mjs` donne au ballon une zone de sélection, comme celle des joueurs.

### Fichiers du sprint 6

Le sprint 6 ajoute trois modules, expliqués dans [sprint-6.md](academic/sprint-6.md) :

- **`src/animation/tactical-sequence.mjs`** : les images clés de la séquence animée (bonus BF9). Chacune garde la place des 22 joueurs et du ballon, dans le repère du terrain ; 12 au plus.
- **`src/animation/sequence-player.mjs`** : le lecteur. À chaque image, il avance un curseur selon le temps écoulé et la vitesse, puis place chaque objet entre deux images clés, avec la courbe `easeInOutCubic` des transitions du sprint 4. Il s'arrête à tout changement du tableau ou de la séquence.
- **`src/ui/sequence-panel.mjs`** : le panneau « Séquence » : boutons, ligne d'état et retours.

Il modifie aussi :

- `src/renderer/players.mjs` : les maillages instanciés de chaque équipe (`createTeamMeshes`, `TeamMeshes`) ;
- `src/tactics/commands.mjs` : `AddKeyframeCommand` et `ClearSequenceCommand`, annulables ;
- `src/renderer/render-loop.mjs` : l'étape `beforeFrame`, au tout début de chaque image ;
- `src/ui/diagnostics.mjs` : le temps CPU par image et la mémoire GPU estimée ;
- `src/renderer/tactical-view.mjs` (`returnToBoard`) et `src/animation/formation-transition.mjs` (`clear`) : ramener la scène au tableau, et interrompre les déplacements en cours ;
- `sw.mjs` : la coquille à version de contenu ; `sw.js` : la migration des anciennes installations.

Deux outils de développement s'ajoutent dans `tests/` : `benchmark.mjs` (`npm run bench`), qui mesure les performances, et `shell-version.mjs` (`npm run shell-version`), qui calcule `SHELL_VERSION`.

### Modèle football (version 0.4)

- **`src/tactics/formations.mjs`** : huit formations, dont le 4-1-4-1, le 3-4-3, le 5-3-2 et le 4-4-2 en losange. Chaque place porte un poste normalisé (`POSTS`, `postOfRole`, `postOfNumber`) : GB, DD, DC, DG, PD, PG, MDC, MC, MD, MG, MOC, AD, AG, AT. Chaque formation décrit aussi ses dispositions en possession et hors possession (`phaseShapes`) : `computePositions(phase)` rend la place de chaque numéro dans la phase demandée.
- **`src/tactics/tactics-board.mjs`** : la phase de jeu de chaque équipe (`getPhase`, `setPhase`), dans les instantanés ; un changement de formation garde la phase.
- **`src/tactics/commands.mjs`** : `ChangePhaseCommand`, la bascule annulable entre base, possession et hors possession.
- **`src/tactics/tactical-metrics.mjs`** : fonctions pures. Largeur, profondeur, distance entre les lignes et surface occupée (enveloppe convexe), en mètres réels. Les lignes se lisent sur le terrain, d'après le nom de la disposition en place (« 4-5-1 » : les 4 joueurs de champ les plus bas, les 5 suivants, le dernier).
- **`src/tactics/arrow-rules.mjs`** : trois nouvelles flèches du ballon, dribble, centre et tir (`BALL_ARROW_KINDS`), avec leurs zones en mètres réels : surface de réparation (`isInPenaltyArea`), dernier tiers, but entre les poteaux, sens d'attaque du porteur (`attackSign`). Styles dans `src/renderer/tactical-arrows.mjs` ; outils, touches B, X et T dans `index.html`, `src/ui/keyboard-shortcuts.mjs` et `src/ui/tactical-toolbar.mjs`.
- **Marquage individuel** : `TacticsBoard.setMarking` / `removeMarking` (dans les instantanés et la sauvegarde), `MarkPlayerCommand` (crée, remplace ou retire, annulable), mode `mark` de `src/tactics/tactical-interaction.mjs` (défenseur, puis adversaire ; touche M), et `src/renderer/marking-layer.mjs` : les traits en 3D, replacés à chaque image d'après la position affichée des pions (tâche de la boucle de rendu).
- **Noms et maillots** : `TacticsBoard.getIdentity` / `setIdentity` (nom de 1 à 24 caractères, distinct ; maillot de la palette), `ChangeTeamIdentityCommand`. `src/tactics/team-colors.mjs` : palette, simulation des trois daltonismes (matrices de Machado et al., 2009), écart ΔE*76 en CIELAB, choix du maillot du gardien. `src/tactics/team-identity.mjs` : noms dans les textes (« des Bleus », « de Sfax », « d’Espérance »). `src/renderer/team-kits-view.mjs` : couleur de chaque pion par instance (gardien distinct, même appel de dessin), numéros et variables CSS. `src/ui/team-panel.mjs` : la carte Équipes.
- **Bibliothèque de situations** : `src/scenarios/*.json` (format en mètres réels, décrit en tête de `src/scenarios/scenarios.mjs`), `src/scenarios/index.json` (liste des fichiers). `src/scenarios/scenarios.mjs` : `validateScenario` (forme, formations, joueurs, flèches conformes aux règles, marquages, images clés), `buildScenarioState` (joueurs non cités à la place de leur formation), `loadScenarioLibrary`. `LoadScenarioCommand` : chargement annulable du tableau et de la séquence. `src/ui/scenario-panel.mjs` : la carte Situations de jeu.
- **`src/tactics/offside.mjs`** : la ligne de hors-jeu (loi 11), fonction pure : la plus avancée de l'avant-dernier défenseur (gardien compris), du ballon et de la ligne médiane ; un joueur à hauteur n'est pas hors-jeu.
- **`src/renderer/offside-layer.mjs`** : les deux lignes de hors-jeu en 3D, dans le repère du terrain, masquées par défaut ; elles suivent le tableau (observateur).
- **`src/ui/analysis-panel.mjs`** : le tableau « Analyse tactique » de l'espace Équipes et formations, recalculé à chaque changement du tableau (observateur), avec une phrase de hors-jeu par équipe et le bouton qui affiche les lignes.

### Fichiers du dépôt

- **`.editorconfig`** : règles communes à tous les éditeurs : UTF-8, fins de ligne LF, indentation de 2 espaces, ligne vide finale.
- **`.gitattributes`** : force les fins de ligne LF dans le dépôt, même sous Windows, et ne convertit jamais les images ni les PDF.
- **`.gitignore`** : exclut `node_modules/`, les fichiers système, ceux des éditeurs, les journaux et les fichiers intermédiaires de LaTeX.
- **`package.json`** : version 0.3.0 ; déclare `"type": "module"` (les fichiers `.js` sont des modules, y compris pour Node.js dans les tests), les commandes `npm start`, `npm test`, `npm run test:unit` et `npm run test:e2e` (depuis le sprint 6 aussi `npm run bench` et `npm run shell-version`), et une seule dépendance de développement, `playwright-core` 1.64.1, en version épinglée. L'application elle-même n'a aucune dépendance npm. Depuis le sprint 3, `test:unit` charge `tests/unit/import-map.mjs`, qui applique à Node.js la carte d'import de `index.html`.
- **`tests/`** : les tests de bout en bout, décrits dans la partie 6, et depuis le sprint 2 les tests unitaires (`tests/unit/`).

---

## 4. Patrons de conception

| Patron (cahier §3.4) | État | Où | Rôle |
| --- | --- | --- | --- |
| Strategy | En place | `formations.mjs` | Une classe par formation ; ajouter une formation revient à ajouter une classe, comme le 4-2-3-1 du sprint 4, dont le bouton est apparu de lui-même |
| Factory | En place | `players.mjs` | Créer un pion selon l'équipe : couleur, numéro, orientation ; depuis le sprint 6, aussi les maillages instanciés de chaque équipe |
| Command | En place depuis le sprint 5 | `commands.mjs` | Chaque action (déplacer un joueur ou le ballon, tracer une flèche, changer de formation, réinitialiser ; depuis le sprint 6, ajouter une image clé, effacer la séquence) est un objet avec `execute()` et `undo()` ; l'historique de ces objets donne Annuler et Rétablir |
| Observer | En place depuis le sprint 2 | `events.mjs`, `xr-session.mjs`, `ar-surface.mjs`, `tactics-board.mjs`, `tactical-sequence.mjs`, `sequence-player.mjs` | La session AR prévient l'interface de son début, de sa fin et de ses échecs ; depuis le sprint 3, la pose du terrain prévient de ses états (visée, surface, posé) ; depuis le sprint 4, le tableau tactique prévient la scène et les boutons des changements de formation ; depuis le sprint 5, la scène (`tactical-view.mjs`) suit tout l'état tactique, et la barre d'outils suit l'interaction et l'historique ; depuis le sprint 6, le lecteur s'arrête quand le tableau ou la séquence change, et le panneau de la séquence suit le lecteur |

---

## 5. Choix techniques et leurs raisons

- **three.js plutôt qu'A-Frame ou Babylon.js** : le projet doit prouver la maîtrise de la chaîne WebXR / three.js / PWA (cahier §1.1), et three.js laisse visibles dans notre code la session WebXR, le hit test et le raycasting. Le comparatif complet est dans l'état de l'art.
- **WebGPU sans repli WebGL (sprint 3)**, à la demande de l'enseignant : moteur de rendu construit avec le seul backend WebGPU, message explicite sinon. En AR, la session est rendue en WebGPU par la liaison WebXR/WebGPU, encore derrière un réglage de Chrome. Le détail est dans [sprint-3.md](academic/sprint-3.md).
- **three.js copié dans le dépôt plutôt que chargé depuis un CDN** : une seule origine HTTPS, un fonctionnement hors-ligne garanti par le Service Worker, aucune dépendance à la disponibilité d'un CDN, et une version figée (le modèle d'attribution du module proscrit les versions « latest »).
- **Aucune étape de compilation** : des modules JavaScript natifs et une carte d'import suffisent ; le dépôt se sert tel quel sur GitHub Pages.
- **Lignes dessinées sur un canvas** plutôt qu'une image : mesures exactes et modifiables dans le code, aucun fichier image à charger, netteté réglable.
- **Pions et buts exagérés** : à l'échelle exacte, un joueur de 1,80 m ferait 1 cm de haut et serait difficile à toucher. Les pions font 2,8 cm, soit environ 2,7 fois l'échelle ; la largeur des buts et toutes les longueurs de lignes, elles, respectent l'échelle.
- **Une lumière directionnelle, aucune ombre** : la fluidité de 30 images par seconde visée par le cahier (§2.3) passe avant le réalisme. L'écart avec le conseil « une seule lumière » (§6.3) est expliqué avec `addLights`.
- **`InstancedMesh` seulement au sprint 6, après mesure** : aux sprints 1 à 5, des joueurs indépendants simplifiaient la sélection et le déplacement. Au sprint 6, la mesure a désigné les appels de dessin des joueurs ; leur dessin est instancié, mais chaque joueur reste un objet indépendant pour la sélection.
- **Fond transparent du moteur de rendu** : préparé pour l'AR, où l'image de la caméra doit apparaître derrière la scène.
- **Service Worker dès le sprint 1** : le sprint 1 demande la structure de la PWA (§5.3) ; avec le cache en place dès le début, chaque sprint est testé hors-ligne, et le sprint 6 n'aura qu'à le finaliser.
- **IWER 2.7.0 plutôt que 2.8.0** : la 2.8.0 a été publiée la veille du début du sprint 1 ; la version précédente a été préférée, faute de recul sur la nouvelle.

---

## 6. Tests

Au 17 novembre 2026, `npm test` lançait d’abord les 182 tests unitaires (`npm run test:unit`, sans navigateur), puis rejouait dans Chrome, sans interface, les 79 vérifications de bout en bout (`npm run test:e2e`). Celles des sprints 1 et 3 hors AR sont décrites ici ; le parcours AR est décrit dans [sprint-3.md](academic/sprint-3.md#12-tests), les formations du sprint 4 dans [sprint-4.md](academic/sprint-4.md#8-tests), l'interaction tactique du sprint 5 dans [sprint-5.md](academic/sprint-5.md#10-tests), et la séquence animée, les versions de la PWA et les entrées répétées en AR du sprint 6 dans [sprint-6.md](academic/sprint-6.md#7-tests). Le bilan du 23 novembre figure dans l’[addendum](#10-retours-de-lévaluation-du-23-novembre). Prérequis : Node.js 18 ou plus, Google Chrome, un processeur graphique compatible WebGPU, et un premier `npm install`. Pour utiliser Microsoft Edge à la place de Chrome : `BROWSER_CHANNEL=msedge npm test` (sous PowerShell : `$env:BROWSER_CHANNEL='msedge'; npm test`).

| Test | Ce qu'il vérifie |
| --- | --- |
| Chargement sans erreur (bureau, mobile, sous-chemin) | Aucune erreur de console, de script ou de réseau, en 1280 × 800, en 390 × 844 et sous `/footballsimulator/` comme sur GitHub Pages |
| Formations | Pour chaque formation : 11 joueurs, numéros 1 à 11, tous dans leur moitié, hors du rond central, sans pions qui se chevauchent (écart minimal mesuré : 7,1 cm, pour des socles de 1,8 cm de diamètre) |
| Badge d'état de l'AR | Le badge quitte l'état « vérification » et affiche un résultat |
| Service Worker et hors-ligne | Le Service Worker s'active, puis la page se recharge réseau coupé |
| Réseau très lent (ajouté le 12 novembre 2026) | L'application étant en cache, la page est prête en 10 secondes au plus quand le serveur met 30 secondes à répondre (3,7 secondes mesurées le 12 novembre ; 1,1 seconde depuis la coquille à version de contenu du sprint 6) |
| Versions de la PWA (sprint 6) | Nouveau déploiement sur réseau lent : la page reste sur une seule version ; nouveau `sw.js` : nouvelle version installée d'un bloc, avis, rechargement ; hors-ligne après la mise à jour |
| Rendu WebGPU (sprint 3) | three.js r187 rend en WebGPU, sans fonction de repli, et seuls des contextes `2d` et `webgpu` sont créés : aucun contexte WebGL |
| Sans WebGPU (sprint 3) | `navigator.gpu` retiré : message explicite, badge « WebGPU indisponible », aucun contexte WebGL |
| Manifeste (sprint 3) | Champs exigés pour l'installation, icônes 192 et 512 px, icône « maskable », captures `wide` et `narrow` accessibles |
| Émulateur IWER | Avec `?iwer`, une session `immersive-ar` s'ouvre avec `local-floor`, `webgpu`, `hit-test` et `anchors` ; ignoré si le réseau manque |

Le test des formations reprend le critère d'acceptation du cahier « 11 joueurs bien placés » (§4.3). Le 9 novembre 2026, les 11 vérifications ont réussi. Pour s'assurer que ce test détecte vraiment une erreur, le même numéro a été donné volontairement à deux joueurs du 4-3-3 : le test a échoué avec le message « 4-3-3 : numéros 1,2,3,4,5,6,7,8,10,10,11 », puis le fichier a été restauré.

**Comment ils fonctionnent.**

- [`tests/serve.mjs`](../tests/serve.mjs) est un petit serveur statique en Node.js, sans dépendance. Il sert le dépôt avec les bons types MIME (les modules JavaScript exigent `text/javascript`), peut le servir sous un sous-chemin comme GitHub Pages, et refuse tout chemin qui sort du dépôt. `npm start` l'utilise aussi, sur `http://127.0.0.1:8080`.
- [`tests/run-tests.mjs`](../tests/run-tests.mjs) pilote le Chrome installé sur la machine avec `playwright-core` (aucun navigateur n'est téléchargé). Aux sprints 1 et 2, il utilisait un rendu WebGL logiciel (SwiftShader), utilisable sans carte graphique. Depuis le sprint 3, il utilise le vrai processeur graphique, car SwiftShader ne fournit pas d'adaptateur WebGPU. Chaque test ouvre l'application et relève les erreurs de console, de script et les réponses HTTP en échec.
- Le test des formations importe les vrais modules `formations.mjs` et `config.mjs` dans la page : il vérifie le code de l'application, pas une copie.
- Le test hors-ligne recharge d'abord la page, pour qu'elle soit contrôlée par le Service Worker, puis coupe le réseau et la recharge encore.
- Le test du réseau lent utilise un serveur à part, dont `setLatency` retarde chaque réponse de 30 secondes, puis il mesure le temps de rechargement. Avec l'ancien `sw.js`, sans délai d'attente, il échoue : la page n'est pas prête après 30 secondes.
- `requestSession` exige une action de l'utilisateur : le test de l'émulateur ajoute un bouton à la page et clique dessus.
- Le bilan s'affiche avec ✓, ✗ ou –, et la commande se termine en erreur si un test échoue.

Ce que les tests ne couvrent pas : le rendu visuel (contrôlé à l'œil sur les captures), un vrai téléphone (détection des surfaces par ARCore, image de la caméra) et la fluidité sur téléphone. Depuis le sprint 6, `npm run bench` mesure la fluidité sur PC, pour comparer deux versions ; la mesure sur téléphone se fait avec le mode diagnostic ([recette](validation/recette.md)).

---

## 7. Limites connues

- Depuis le sprint 2, la session AR est en place. Elle a été testée le 12 novembre 2026 sur deux téléphones Android avec Chrome, et la vue 3D sur un iPhone 15 et un PC : voir [sprint-2.md](academic/sprint-2.md).
- La fluidité de 30 images par seconde reste à mesurer sur un téléphone de milieu de gamme. Le mode diagnostic (`?diagnostics`) l'affiche, aussi en AR, avec depuis le sprint 6 le temps CPU par image : protocole dans [recette.md](validation/recette.md#5-protocole-de-validation-physique). Sur PC, processeur ralenti 4 fois, l'AR émulée atteint 62,5 images par seconde depuis l'instanciation des joueurs ([sprint-6.md](academic/sprint-6.md#3-performance--mesurer-puis-optimiser)).
- Le hit test est émulé sur PC par une table virtuelle (sprint 3) ; la détection de vraies surfaces par ARCore se vérifie sur téléphone.
- En AR, la liaison WebXR/WebGPU est encore derrière un réglage de Chrome (`chrome://flags/#webxr-webgpu-binding`). Sans repli WebGL, l'AR demande ce réglage sur le téléphone (sprint 3).
- Sans WebGPU, l'application affiche un message au lieu du terrain : sur iPhone, il faut iOS 26 (Safari 26) ; sur Android, Chrome bloque WebGPU avant Android 12 (Galaxy S10e sous Android 9, testé le 14 novembre 2026).
- L’ancien paramètre `?webgl` est ignoré. Le mode AR émulé sur PC avec `?iwer` reste disponible.
- L'AR rendue en WebGPU (sprint 3) a été testée avec succès sur un téléphone, le TECNO POVA 6 Pro 5G, le 14 novembre 2026 : voir [sprint-3.md](academic/sprint-3.md#13-test-sur-téléphone).
- Depuis le sprint 5, joueurs et ballon se sélectionnent et se déplacent par raycasting, et les flèches et l'annulation sont en place. C'est vérifié sur PC, en vue 3D et en AR émulée ; le critère du cahier « réussite sur 9 essais sur 10 » (§4.3) reste à mesurer sur téléphone : voir [sprint-5.md](academic/sprint-5.md#11-protocole-de-validation-sur-téléphone).
- Safari sur iPhone ne prend pas en charge les sessions WebXR `immersive-ar` : sur iPhone, l'application reste en vue 3D (vérifié sur un iPhone 15).
- La séquence animée du sprint 6 (BF9) est vérifiée sur PC, en vue 3D et en AR émulée. Elle n'est pas enregistrée : elle disparaît au rechargement de la page. Ses déplacements vont en ligne droite d'une image clé à l'autre.

---

## 8. Questions probables du jury

Des réponses suggérées, à reformuler avec vos mots.

**Pourquoi three.js et pas A-Frame ?**
Le projet doit démontrer la chaîne WebXR / three.js / PWA (cahier §1.1), et A-Frame cache la session WebXR et le hit test derrière des balises HTML. Avec three.js, chaque appel à l'API WebXR reste visible dans notre code.

**Pourquoi le terrain mesure-t-il 60 × 39 cm ?**
Le cahier demande environ 60 × 40 cm (§1.4). En gardant les proportions réelles de 105 × 68 m, 60 cm de long donnent 38,9 cm de large.

**Pourquoi les joueurs sont-ils plus grands que l'échelle ?**
À l'échelle exacte, un joueur ferait 1 cm de haut : illisible, et trop petit pour le toucher du doigt. Nous les avons agrandis environ 2,7 fois, en gardant les lignes et la largeur des buts à l'échelle.

**Comment le terrain est-il dessiné ?**
Sur un canvas, en mètres réels, avec les mesures des lois du jeu, puis appliqué comme texture sur un plan. Aucune image n'est chargée.

**Comment la caméra cadre-t-elle tout le terrain ?**
Elle projette les huit coins du plateau à l'écran et recule tant qu'un coin dépasse les marges. Une formule approchée coupait les coins à cause de la perspective.

**Comment ajoute-t-on une formation ?**
Avec une nouvelle classe qui hérite de `FormationStrategy` et décrit ses lignes, puis une ligne dans le registre `FORMATIONS`. C'est l'intérêt du patron Strategy, et les tests la vérifient automatiquement.

**Pourquoi les Rouges sont-ils en miroir ?**
Ils utilisent la même description de formation, tournée de 180° autour du point central : `toPitchCoordinates` inverse le signe des deux axes.

**Comment sélectionnerez-vous un joueur au sprint 5 ?**
Un `Raycaster` partira du point touché sur l'écran. Il visera la zone de sélection invisible de chaque joueur, plus large que le pion, et le `userData` du joueur touché indiquera son équipe et son numéro.

**Pourquoi deux lumières, alors que le cahier en conseille une seule ?**
Une seule lumière directionnelle donne le relief ; la lumière hémisphérique ajoute un éclairage d'ambiance très peu coûteux. Il n'y a aucune ombre portée, qui est le vrai coût. La mesure du sprint 6 a désigné un autre coût, le nombre d'appels de dessin, réduit par l'instanciation des joueurs ; aucune mesure ne justifiait de retirer la lumière d'ambiance.

**Pourquoi `setAnimationLoop` ?**
En WebXR, c'est la session qui cadence les images, et c'est la méthode prévue par three.js pour cela. La même boucle servira donc hors AR et en AR.

**Que se passe-t-il sans réseau ?**
Après une première visite, le Service Worker sert l'application depuis son cache. Les tests le vérifient en coupant le réseau.

**Et sans WebGPU ?**
La scène ne démarre pas : un message clair remplace l'écran de chargement, au lieu d'une page vide, et il n'y a volontairement aucun repli sur WebGL (sprint 3). Aux sprints 1 et 2, le même mécanisme s'appliquait à WebGL.

**Pourquoi avoir copié three.js dans le dépôt ?**
Pour une seule origine HTTPS, un fonctionnement hors-ligne garanti et une version figée, sans dépendre d'un CDN.

**Comment testez-vous l'AR sans téléphone ?**
Avec l'émulateur IWER, activé par `?iwer` : « Entrer en AR » y ouvre une vraie session, et les tests de bout en bout parcourent l'entrée, la pose du terrain et la sortie. Depuis le sprint 3, notre module `dev-xr-emulation.mjs` ajoute la liaison WebXR/WebGPU et une table virtuelle pour le hit test. IWER n'émule ni l'image de la caméra, ni le DOM Overlay : pour ces points, le téléphone reste nécessaire.

**Pourquoi « Football Simulator », alors que le cahier exclut la simulation de match (§2.5) ?**
C'est un simulateur de tactique : l'entraîneur place et déplace les joueurs lui-même. Il n'y a ni intelligence artificielle des joueurs, ni simulation de match.

**Avez-vous utilisé l'IA ?**
Oui. Les contributions historiques figurent dans `ATTRIBUTION.md` ; les ajouts Claude Code puis Codex du 23 novembre sont proposés séparément dans [attribution-proposee.md](academic/attribution-proposee.md), à relire par l’équipe : le code, la documentation et l'état de l'art des sprints 1 à 6 ont été produits avec Claude Code, à partir de notre cahier des charges, de nos consignes et des demandes de l'enseignant. Le code est vérifié par des tests que chacun peut rejouer (`npm test`) et expliqué dans ce guide et dans les comptes rendus des sprints 2 à 6.

---

## 9. Après le sprint 1

Le sprint 2 est fait. Il suit les pistes laissées à la fin du sprint 1, avec deux écarts : la session est ouverte par notre module `src/ar/xr-session.mjs` plutôt que par `ARButton.js`, et elle ne demande pas encore `hit-test` ni `anchors`, qui arrivent avec leur code au sprint 3.

Tout est expliqué dans [sprint-2.md](academic/sprint-2.md), qui se termine par les points d'entrée du sprint 3.

Le sprint 3 est fait lui aussi : terrain posé sur la table (hit test, réticule, toucher, ancre), rendu WebGPU sans repli WebGL, PWA complétée. Voir [sprint-3.md](academic/sprint-3.md), qui se termine par les points d'entrée du sprint 4.

Le sprint 4 est fait : formation de chaque équipe choisie par des boutons, joueurs qui rejoignent leurs places (patrons Strategy et Observer). Voir [sprint-4.md](academic/sprint-4.md), qui se termine par les points d'entrée du sprint 5.

Le sprint 5 est fait : sélection et déplacement des joueurs et du ballon par raycasting, flèches de passe et de course, annuler, rétablir et réinitialiser (patron Command), mode diagnostic. Voir [sprint-5.md](academic/sprint-5.md).

Le sprint 6, le dernier, est fait : performance mesurée et joueurs instanciés, fiabilité de l'AR revue, séquence animée (bonus BF9), PWA à version de contenu. Voir [sprint-6.md](academic/sprint-6.md), la [recette finale](validation/recette.md), le [manuel utilisateur](guides/manuel-utilisateur.md), les [diagrammes UML](architecture/uml.md) et le [script de la vidéo](guides/video-demonstration.md).

## 10. Retours de l’évaluation du 23 novembre

- `arrow-rules.mjs` reçoit des données simples, sans scène : `resolveArrowStart`, `resolveArrowEnd` et `validateArrow` jugent la flèche avant toute commande. Le tableau protège encore sa géométrie. [Règles et seuils](architecture/regles-des-fleches.md).
- `tactical-interaction.mjs` garde la machine à états et les raisons des refus ; `tactical-view.mjs` les représente par l’aperçu rouge, le receveur et les départs possibles.
- `onboarding.mjs` gère l’aide de première visite ; `keyboard-shortcuts.mjs` les outils et l’historique au clavier. Le HTML/CSS garde les outils visibles et permet aux panneaux de défiler. Le cadrage hors AR réserve les dimensions réelles du bandeau et des commandes, sans suivre l’ouverture des panneaux.
- `sw.mjs` sert une coquille de 51 entrées ; `sw.js` migre les anciennes installations. Aucun fichier tiers renommé. [Migration et limites](architecture/migration-mjs.md).

**Validation historique du 23 novembre 2026 : 226 tests unitaires et 104 vérifications de navigateur réussis (`npm test`), aucun échec et aucun cas ignoré.** Sont inclus les écrans étroits et en paysage, les sessions AR IWER en WebGPU et en mode test WebGL, les imports/MIME locaux, les en-têtes, la mise à jour cohérente de la PWA, la migration installée (un rechargement, un enregistrement et un cache), puis le démarrage hors-ligne. Aucun essai physique de cette version n’est consigné.
