# Interface

Sept espaces de coaching, panneaux, barre d'outils, thème, aide, raccourcis, mode présentation et mode diagnostic.

**Commencer par** [`workspace-controller.mjs`](workspace-controller.mjs).

**Comment les modules s'articulent.** `workspace-controller.mjs` ne garde que l'état d'interface ; `workspace-navigation.mjs` relie rail et panneaux ; chaque panneau observe le tableau tactique ou la séquence et agit par des commandes (`src/tactics/commands.mjs`).

| Module | Rôle |
| --- | --- |
| [`workspace-controller.mjs`](workspace-controller.mjs) | État des sept espaces de coaching (espace actif, panneau ouvert), sans donnée tactique. |
| [`workspace-navigation.mjs`](workspace-navigation.mjs) | Rail et panneaux persistants, focus, bouton Retour, états AR et PWA. |
| [`onboarding.mjs`](onboarding.mjs) | Aide au premier lancement, non modale. |
| [`keyboard-shortcuts.mjs`](keyboard-shortcuts.mjs) | Raccourcis clavier des outils, de l'abandon et de l'historique. |
| [`theme.mjs`](theme.mjs) | Thème clair, sombre ou automatique, partagé avec le visualiseur. |
| [`diagnostics.mjs`](diagnostics.mjs) | Mode diagnostic (`?diagnostics`) : images par seconde, durée d'image, mémoire GPU estimée. |
| [`tactical-toolbar.mjs`](tactical-toolbar.mjs) | Barre d'outils tactique et bandeau d'aide. |
| [`formation-panel.mjs`](formation-panel.mjs) | Boutons de formation, créés depuis le registre des stratégies. |
| [`team-panel.mjs`](team-panel.mjs) | Panneau « Équipes » : noms et maillots. |
| [`analysis-panel.mjs`](analysis-panel.mjs) | Panneau « Analyse tactique » : mesures et calques de lecture. |
| [`scenario-panel.mjs`](scenario-panel.mjs) | Panneau « Situations ». |
| [`sequence-panel.mjs`](sequence-panel.mjs) | Panneau de la séquence animée : image clé, lecture, vitesses. |
| [`saved-tactics-panel.mjs`](saved-tactics-panel.mjs) | Panneau « Tactiques enregistrées » : bibliothèque, fichiers, liens de partage. |
| [`zone-panel.mjs`](zone-panel.mjs) | Carte « Zones surlignées » de l'espace Outils tactiques. |
| [`player-customization-panel.mjs`](player-customization-panel.mjs) | Panneau « Personnaliser le joueur » : coupe, cheveux, teint. |
| [`selected-player-actions.mjs`](selected-player-actions.mjs) | Boutons « Point de vue » et « Personnaliser le joueur » du joueur sélectionné. |
| [`presentation-mode.mjs`](presentation-mode.mjs) | Mode présentation « vestiaire » : interface masquée, numéros agrandis. |

**Tests.** unitaires `workspace-controller`, `interface`, `tactical-toolbar`, `theme-gallery`, `presentation-mode`, `selected-player-actions`, `diagnostics` ; espaces et dimensions d'écran dans `tests/workspace-tests.mjs` et `tests/run-tests.mjs`.

Vue d'ensemble : [guide du code](../../docs/guide-du-code.md) et [architecture](../../docs/architecture.md). Auteurs et assistance : en-têtes `@responsable` de chaque fonction et [ATTRIBUTION.md](../../ATTRIBUTION.md).
