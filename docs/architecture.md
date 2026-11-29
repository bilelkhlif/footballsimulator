# Architecture

Football Simulator s'exécute entièrement dans le navigateur : des fichiers statiques servis en HTTPS par GitHub Pages, sans serveur applicatif ni étape de compilation.

## Vue d'ensemble

Le tableau tactique en réalité augmentée est le projet du cahier des charges. Le visualiseur de match
est une extension distincte, avec sa propre page, et le seul composant qui utilise un serveur : un
serveur d'analyse Python optionnel, lancé sur la machine de l'utilisateur.

```mermaid
flowchart TB
  subgraph App["Tableau tactique AR — index.html"]
    main["src/main.mjs<br/>point d'entrée"]
    ui["src/ui/<br/>7 espaces, panneaux, thème"]
    tactics["src/tactics/<br/>état, formations, flèches,<br/>commandes, sauvegarde"]
    anim["src/animation/<br/>séquence, transitions"]
    scen["src/scenarios/<br/>situations JSON"]
    renderer["src/renderer/<br/>WebGPU, scène, joueurs"]
    ar["src/ar/<br/>WebXR immersive-ar,<br/>hit test, ancres"]
    main --> ui & tactics & anim & scen & renderer & ar
    ui -- commandes --> tactics
    tactics -- change --> renderer
    anim -- places interpolées --> renderer
    ar -- rayon de saisie --> tactics
    ar -- session XR --> renderer
  end
  subgraph PWA["PWA"]
    pwa["src/pwa.mjs"] --> sw["sw.mjs<br/>cache hors ligne versionné"]
  end
  subgraph Vis["Visualiseur de match — visualizer.html (extension IA)"]
    vmain["src/visualizer/<br/>vidéo + terrain 3D synchronisés"]
    demo["demo/<br/>analyses publiées"]
    vmain --> demo
  end
  subgraph Py["Serveur d'analyse local (optionnel)"]
    srv["analysis/football_analysis/<br/>détection, suivi, équipes,<br/>calibration, export"]
  end
  main --> pwa
  vmain -- "API HTTP sur 127.0.0.1" --> srv
  srv -- "export statique" --> demo
  vendor["src/vendor/three-r187<br/>(tiers, MIT)"]
  renderer --> vendor
  vmain --> vendor
  tests["tests/ (Node.js et Chrome)<br/>analysis/tests/ (Python)"] -. vérifient .-> App & Vis & Py
```

| Dossier | Responsabilité | Commencer par |
| --- | --- | --- |
| [`src/`](../src/README.md) | point d'entrée et modules partagés | [`main.mjs`](../src/main.mjs) |
| [`src/ar/`](../src/ar/README.md) | WebXR : session, pose du terrain, saisie en AR, taille et rotation | [`xr-session.mjs`](../src/ar/xr-session.mjs) |
| [`src/renderer/`](../src/renderer/README.md) | WebGPU : moteur, scène, boucle de rendu, terrain, joueurs, couches 3D | [`webgpu.mjs`](../src/renderer/webgpu.mjs) |
| [`src/tactics/`](../src/tactics/README.md) | état tactique, formations, règles des flèches, commandes, sauvegarde | [`tactics-board.mjs`](../src/tactics/tactics-board.mjs) |
| [`src/animation/`](../src/animation/README.md) | séquence animée, transitions de formation | [`tactical-sequence.mjs`](../src/animation/tactical-sequence.mjs) |
| [`src/scenarios/`](../src/scenarios/README.md) | situations de jeu | [`scenarios.mjs`](../src/scenarios/scenarios.mjs) |
| [`src/ui/`](../src/ui/README.md) | espaces de coaching, panneaux, thème, aide | [`workspace-controller.mjs`](../src/ui/workspace-controller.mjs) |
| [`src/visualizer/`](../src/visualizer/README.md) | visualiseur de match (extension IA) | [`visualizer-main.mjs`](../src/visualizer/visualizer-main.mjs) |
| [`styles/`](../styles/) | feuilles de style de l'application et du visualiseur | [`app.css`](../styles/app.css) |
| [`analysis/`](../analysis/README.md) | serveur d'analyse Python du visualiseur | [`README.md`](../analysis/README.md) |
| [`tests/`](../tests/README.md) | tests unitaires et de navigateur | [`README.md`](../tests/README.md) |

### Correspondance avec l'organisation demandée par l'enseignant

La première colonne reprend les chemins du croquis ; la deuxième, ceux du dépôt.

<!-- chemins hors dépôt -->
| Croquis de l'enseignant | Dépôt | Raison d'un écart |
| --- | --- | --- |
| `.github/workflows/` | [`.github/workflows/`](../.github/workflows/) | — |
| `LICENSES/` | [`LICENSES/`](../LICENSES/) | — |
| `demo/` | [`demo/`](../demo/) | — |
| `docs/` | [`docs/`](README.md) | rangé en sous-dossiers ; documents d'évaluation à la racine de `docs/` |
| `src/scripts/main.mjs` | [`src/main.mjs`](../src/main.mjs) | les scripts sont rangés par responsabilité (`ar/`, `renderer/`, `tactics/`…) plutôt que dans un seul dossier `scripts/` |
| `src/renderer/` | [`src/renderer/`](../src/renderer/README.md) | — |
| `src/assets/scenarios/` | [`src/scenarios/`](../src/scenarios/README.md) | les situations sont à côté de leur module de chargement ; les icônes restent dans [`assets/`](../assets/), servies telles quelles par la PWA |
| `src/vendor/` | [`src/vendor/`](../src/vendor/) | — |
| `src/visualizer/` | [`src/visualizer/`](../src/visualizer/README.md) | — |
| `src/tests/` | [`tests/`](../tests/README.md) et [`analysis/tests/`](../analysis/tests/) | les tests ne sont pas publiés avec l'application ; ceux du serveur Python restent dans son paquet |
| `styles/` | [`styles/`](../styles/) | — |
| `index.html`, `sw.mjs`, `ATTRIBUTION.md` | [`index.html`](../index.html), [`sw.mjs`](../sw.mjs), [`ATTRIBUTION.md`](../ATTRIBUTION.md) | `sw.js` reste à côté, pour migrer les installations d'avant le passage en `.mjs` ([détail](architecture/migration-mjs.md)) |
<!-- fin des chemins hors dépôt -->

Les liens de la deuxième colonne restent contrôlés : le bloc n'exempte que les chemins cités en texte.

En plus du croquis : `visualizer.html` (page du visualiseur), `analysis/` (serveur Python), `manifest.json`
(PWA), et les fichiers de licences (`LICENSING.md`, `THIRD_PARTY_NOTICES.md`, `REUSE.toml`).

Cette page résume l'architecture. Le détail de chaque fichier, avec les raisons des choix, est dans [guide-du-code.md](guide-du-code.md), celui de la session AR dans [sprint-2.md](academic/sprint-2.md), celui du rendu WebGPU, de la pose sur une surface réelle et de la boucle de rendu dans [sprint-3.md](academic/sprint-3.md), celui de l'interaction tactique (raycasting, flèches, patron Command) dans [sprint-5.md](academic/sprint-5.md), et celui de la performance, de la séquence animée et de la PWA versionnée dans [sprint-6.md](academic/sprint-6.md). Les diagrammes UML (cas d'utilisation, séquence, déploiement, classes) sont dans [uml.md](architecture/uml.md).

Le rendu passe par **WebGPU**, avec three.js r187, **sans repli WebGL** : sans WebGPU, l'application affiche un message au lieu du terrain.

## Modules

| Fichier | Rôle | Patron |
| --- | --- | --- |
| `src/main.mjs` | Assemble la scène, les équipes, l'AR et la PWA, puis lance la boucle de rendu | |
| `src/ui/workspace-controller.mjs` | Espace actif, panneau ouvert, disponibilité avant la pose AR ; aucune donnée tactique | Observer (sujet) |
| `src/ui/workspace-navigation.mjs` | Rail, panneaux persistants, focus, Retour navigateur, résumés de sélection / positions, états AR et PWA | Observer |
| `src/renderer/webgpu.mjs` | Moteur de rendu WebGPU sans repli WebGL (`WebGpuOnlyRenderer`), causes d'échec | |
| `src/renderer/webgl-test-mode.mjs` | Mode test WebGL, seulement avec `?webgl` dans l'adresse : réservé aux tests, ce n'est pas un repli | |
| `src/renderer/scene.mjs` | Moteur de rendu, caméra, lumières, contrôles d'orbite, groupe racine `pitchGroup` | |
| `src/renderer/pitch.mjs` | Plateau, gazon texturé (lignes tracées sur un canvas), buts | |
| `src/tactics/formations.mjs` | Une classe par formation (4-4-2, 4-3-3, 3-5-2, 4-2-3-1, 4-1-4-1, 3-4-3, 5-3-2, 4-4-2 losange), qui calcule les 11 positions et leur poste normalisé, dans trois phases : base, en possession (le 4-3-3 devient un 2-3-5) et hors possession (4-5-1) | Strategy |
| `src/tactics/tactics-board.mjs` | État tactique : formation de chaque équipe (sprint 4), place de chaque joueur et du ballon, flèches (sprint 5) ; refuse un état incohérent ; émet `formationchange` et `change` | Observer (sujet) |
| `src/tactics/commands.mjs` | Déplacer un joueur ou le ballon, tracer une flèche, changer de formation, réinitialiser : des commandes annulables ; historique Annuler / Rétablir (sprint 5) ; ajouter une image clé, effacer la séquence (sprint 6) | Command |
| `src/animation/tactical-sequence.mjs` | Images clés de la séquence animée : places des joueurs et du ballon dans le repère du terrain, 12 au plus ; émet `change` (sprint 6, BF9) | Observer (sujet) |
| `src/animation/sequence-player.mjs` | Lecture de la séquence : temps écoulé, interpolation, pause, vitesse ; s'arrête à tout changement du tableau ou de la séquence (sprint 6) | Observer |
| `src/ui/sequence-panel.mjs` | Panneau de la séquence : Image clé, Lecture / Pause, Recommencer, vitesses, Effacer, ligne d'état (sprint 6) | Observer |
| `src/tactics/arrow-rules.mjs` | Fonctions pures : départ, arrivée, géométrie et logique des passes et courses, appelées avant les commandes | |
| `src/ui/keyboard-shortcuts.mjs` | Raccourcis des outils, abandon et historique, hors champs de saisie | |
| `src/ui/onboarding.mjs` | Aide non modale à la première visite, réouverture et focus | |
| `src/tactics/tactical-interaction.mjs` | Machine à états de l'interaction : un rayon devient une sélection, un déplacement ou une flèche (sprint 5) | Observer (sujet) |
| `src/tactics/raycasting.mjs` | Rayon depuis la caméra ou depuis une pose WebXR, zones de sélection, plan du terrain et changement de repère (sprint 5) | |
| `src/tactics/pointer-input.mjs` | Souris et doigt hors AR : tap, survol (sprint 5) | |
| `src/ar/xr-input.mjs` | Touchers en AR : rayon du `targetRaySpace` ; sépare la pose du terrain de l'interaction tactique (sprint 5) | |
| `src/renderer/tactical-view.mjs` | La scène suit le tableau tactique : joueurs, ballon, flèches, anneau de sélection, aperçu (sprint 5) | Observer |
| `src/renderer/tactical-arrows.mjs` | Flèches de passe et de course en 3D, dans le repère du terrain, et leur aperçu (sprint 5) | |
| `src/ui/tactical-toolbar.mjs` | Barre d'outils (modes, Annuler, Rétablir, Réinitialiser) et bandeau d'aide (sprint 5) | Observer |
| `src/ui/diagnostics.mjs` | Mode diagnostic, avec `?diagnostics` : images par seconde, durée d'une image, rendu, session XR, appels de dessin, triangles (sprint 5) ; temps CPU par image et mémoire GPU estimée (sprint 6) | |
| `src/ui/formation-panel.mjs` | Boutons de formation, créés depuis le registre des stratégies ; s'abonne au tableau tactique (sprint 4) | Observer |
| `src/animation/formation-transition.mjs` | Places cibles d'une formation et déplacement des joueurs, image par image (sprint 4) | |
| `src/renderer/players.mjs` | Crée un pion selon l'équipe : couleur, numéro, orientation ; depuis le sprint 6, les maillages instanciés de chaque équipe (`TeamMeshes`), qui dessinent socles, flèches et corps des 11 joueurs en 3 appels | Factory |
| `src/renderer/team.mjs` | Place les 11 joueurs d'une équipe selon sa formation ; donne à chacun le poste de son numéro (`assignFormationRoles`, `applyFormation`) | |
| `src/renderer/ball.mjs` | Ballon, avec sa zone de sélection invisible (sprint 5) | |
| `src/ar/xr-support.mjs` | Détecte `immersive-ar` et met à jour le badge d'état | |
| `src/ar/xr-session.mjs` | Ouvre et ferme la session `immersive-ar` rendue en WebGPU (`webgpu`, `local-floor` ; `hit-test`, `anchors`), la relie à three.js et signale son cycle de vie | Observer (sujet) |
| `src/events.mjs` | Émetteur d'événements : abonnement, désabonnement, notification | Observer |
| `src/ar/ar-surface.mjs` | Hit test, réticule, toucher pour poser le terrain, ancre ; états de la pose | Observer (sujet) |
| `src/ar/ar-view.mjs` | Passe la scène de la vue 3D à la vue AR, affiche le réticule, pose le terrain, le recale sur son ancre, et restaure la vue 3D | |
| `src/ar/ar-placement.mjs` | Calcule la pose du terrain : sur la surface visée, ou devant l'utilisateur sans hit test | |
| `src/ar/reticle.mjs` | Réticule de visée, matériau en TSL | |
| `src/renderer/render-loop.mjs` | Boucle de rendu : contrôles d'orbite hors AR ; en AR, cible XR alignée sur les vues et pose du terrain ; tâches de chaque image, avant et après le rendu (sprint 5), et au tout début de l'image (`beforeFrame`, sprint 6) | |
| `src/ar/dev-emulator.mjs` | Installe l'émulateur IWER quand l'adresse contient `?iwer` | |
| `src/ar/dev-xr-emulation.mjs` | Avec `?iwer` seulement : liaison WebXR/WebGPU, table virtuelle pour le hit test, toucher simulé par une manette visant le point cliqué, `beforexrselect` comme le DOM Overlay | |
| `src/pwa.mjs`, `sw.mjs` (et `sw.js` pour migrer les installations anciennes) | Service Worker et cache hors-ligne (coquille à version de contenu depuis le sprint 6), bouton d'installation, avis de nouvelle version, badge hors-ligne | |
| `src/config.mjs` | Constantes partagées : dimensions, échelle, équipes, couleurs | |

Le patron Observer est en place depuis le sprint 2 : `main.mjs` s'abonne aux événements `sessionstart`, `sessionend` et `sessionerror` de la session AR, et depuis le sprint 3 à l'événement `statechange` de la pose du terrain.

Les [sept espaces de coaching](architecture/espaces-coaching.md) partagent la même scène, le même tableau,
le même historique et la même séquence. Le contrôleur ne connaît que des identifiants d'interface.
Un changement d'espace masque et affiche des éléments existants : aucune copie du terrain,
aucun nouvel abonnement métier et aucune nouvelle boucle de rendu. La racine `#overlay` reste
la racine DOM Overlay de la session AR. Le canvas réserve la largeur du panneau, ou sa hauteur
en portrait ; le cadrage s'adapte en gardant la rotation choisie.

## Flux d'une action

Depuis le sprint 5, une action de l'utilisateur suit toujours le même chemin, en quatre temps séparés :

```text
saisie                      interaction                 commande                 état                 scène
pointer-input.mjs  ─rayon─▶  tactical-interaction.mjs ─▶ commands.mjs  ─────────▶ tactics-board.mjs ─change─▶ tactical-view.mjs
xr-input.mjs                (machine à états)           (historique, Undo)       (Observer, sujet)          (Observer)
```

Depuis les retours de l’évaluation, `tactical-interaction.mjs` appelle les fonctions pures de `arrow-rules.mjs` avant de construire une commande. Un refus colore l’aperçu en rouge et ne modifie ni le tableau ni l’historique. `TacticsBoard.addArrow` garde une seconde protection géométrique. Voir les [règles exactes](architecture/regles-des-fleches.md).

La saisie ne fait que produire un rayon ; l'interaction ne dessine rien et ne modifie pas l'état elle-même ; les commandes ne connaissent ni la scène ni les gestes ; la scène ne fait que suivre l'état. Annuler, rétablir ou réinitialiser passe par le même chemin : la scène ne peut pas diverger de l'état tactique.

Depuis le sprint 6, une seule exception, voulue et bornée : pendant la lecture d'une séquence (`sequence-player.mjs`), la scène montre des places interpolées entre deux images clés, sans toucher au tableau ni à l'historique. Tout changement du tableau ou de la séquence arrête la lecture, et la scène rejoint le tableau (`TacticalView.returnToBoard`).

## Graphe de scène

```text
scene
├── lumières            hémisphérique et directionnelle, sans ombres portées
├── table               vue 3D hors AR seulement
├── reticle             réticule du hit test, en AR seulement (sprint 3)
└── pitchGroup          groupe racine : le déplacer ou l'ancrer déplace tout le terrain
    ├── pitch           plateau, gazon et buts
    ├── team-blue       11 joueurs : numéro et zone de sélection de chacun
    ├── team-red        11 joueurs
    ├── player-meshes-blue  socles, flèches et corps des Bleus : 3 InstancedMesh (sprint 6)
    ├── player-meshes-red   idem pour les Rouges
    ├── ball            avec sa zone de sélection invisible (sprint 5)
    ├── tactical-arrows flèches de passe et de course (sprint 5)
    ├── arrow-preview   aperçu de la flèche en cours de tracé
    ├── selection-ring  anneau sous le joueur ou le ballon sélectionné
    └── arrow-start     repère du départ de la flèche en cours
```

Chaque joueur est un `THREE.Group` qui contient son numéro (sprite toujours tourné vers la caméra) et une zone de sélection invisible nommée `hitbox`. Son `userData` donne l'équipe, le numéro et le poste. Jusqu'au sprint 5, il contenait aussi son socle, sa flèche d'orientation et son corps en capsule. Depuis le sprint 6, ces trois formes sont dessinées par les maillages instanciés de son équipe, à la pose de son `Group` : `TeamMeshes.update()` recopie, à chaque image, la matrice des joueurs qui ont bougé. Déplacer, animer ou sélectionner un joueur passe toujours par son `Group`.

## Repère et unités

- L'unité est le mètre. Le terrain réel de 105 × 68 m devient 0,6 × 0,389 m (échelle d'environ 1/175) : il se pose tel quel sur une table en AR.
- En AR, le repère est l'espace `local-floor` : origine au sol, sous la position de départ du téléphone. Le terrain posé a son gazon 8 mm au-dessus de la surface détectée, l'épaisseur du plateau.
- Le gazon est le plan y = 0. L'axe X suit la longueur du terrain, l'axe Z sa largeur.
- L'équipe bleue attaque vers +X, l'équipe rouge vers −X.
- Les formations utilisent un repère normalisé propre à chaque équipe : x = 0 sur sa ligne de but et x = 0,5 sur la ligne médiane ; y = 0 sur son flanc gauche et y = 1 sur son flanc droit. `toPitchCoordinates` convertit ces positions en coordonnées de la scène.
- Les lignes suivent les mesures IFAB. Les pions (1,8 cm de diamètre au socle, 2,8 cm de haut) et les buts sont exagérés pour rester lisibles sur une table.

## Mise en cache

| Ressources | Stratégie | Raison |
| --- | --- | --- |
| Coquille de l'application (`APP_SHELL` : page, code, styles, three.js, icônes, manifeste) | Installée d'un bloc dans le cache de sa version, puis cache d'abord | Une page ne mélange jamais deux versions, et se lance aussitôt, même sur un réseau lent ou coupé |
| Autres requêtes de la même origine (module de l'émulateur, autres pages) | Réseau d'abord, repli sur le cache, ou après 3 secondes sans réponse | Sans effet sur l'application elle-même |

Depuis le sprint 6, le cache s'appelle `football-simulator-<SHELL_VERSION>`. `SHELL_VERSION` est une empreinte SHA-256 du contenu des entrées de `APP_SHELL`, y compris les deux modules de navigation, écrite dans `sw.mjs` par `npm run shell-version` : un fichier modifié change `sw.mjs`, et le navigateur installe la nouvelle version, d'un bloc (`cache.addAll`, sans le cache HTTP). Le numéro `CACHE_VERSION`, incrémenté à la main jusqu'au sprint 5, n'existe plus. Deux règles, vérifiées par `npm test` : tout nouveau fichier de l'application est ajouté à `APP_SHELL`, et `SHELL_VERSION` est recalculée après chaque modification. Les modules de l'émulateur, chargés seulement avec `?iwer`, restent hors de la coquille.

Le fichier `sw.js` ne sert plus cette coquille : il migre les anciens enregistrements vers `sw.mjs`, sans gestionnaire `fetch`. Détail du cycle, des exceptions tierces et des limites de déploiement : [migration-mjs.md](architecture/migration-mjs.md).
