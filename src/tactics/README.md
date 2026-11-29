# Moteur tactique

État tactique, formations, règles des flèches, commandes annulables, interaction, sauvegarde et partage des tactiques.

**Commencer par** [`tactics-board.mjs`](tactics-board.mjs).

**Comment les modules s'articulent.** Une action suit toujours le même chemin : saisie (`pointer-input.mjs` ou `src/ar/xr-input.mjs`) → rayon (`raycasting.mjs`) → `tactical-interaction.mjs` → commande (`commands.mjs`, après `arrow-rules.mjs`) → `tactics-board.mjs`, que la scène observe. La sauvegarde (`tactic-storage.mjs`, `tactic-library.mjs`, `tactic-file.mjs`, `tactic-share.mjs`) lit et rétablit le tableau.

| Module | Rôle |
| --- | --- |
| [`tactics-board.mjs`](tactics-board.mjs) | **État tactique** (sujet Observer) : formations, places, ballon, flèches, zones ; refuse un état incohérent. |
| [`formations.mjs`](formations.mjs) | **Formations** (patron Strategy) : 11 places et postes, en trois phases de jeu. |
| [`arrow-rules.mjs`](arrow-rules.mjs) | **Règles des flèches** : fonctions pures qui valident passes et courses avant toute commande. |
| [`commands.mjs`](commands.mjs) | **Commandes annulables** et historique Annuler / Rétablir (patron Command). |
| [`tactical-interaction.mjs`](tactical-interaction.mjs) | Machine à états : un rayon devient sélection, déplacement, flèche ou zone. |
| [`pointer-input.mjs`](pointer-input.mjs) | Souris et doigt hors AR : tap, visée au doigt, suppression du clic fantôme. |
| [`raycasting.mjs`](raycasting.mjs) | Rayons depuis la caméra ou une pose WebXR, cibles sélectionnables, plan du terrain. |
| [`tactical-metrics.mjs`](tactical-metrics.mjs) | Mesures d'une équipe en mètres réels : largeur, profondeur, compacité. |
| [`offside.mjs`](offside.mjs) | Ligne de hors-jeu (loi 11 de l'IFAB), calculée sur le tableau tactique. |
| [`pitch-zones.mjs`](pitch-zones.mjs) | Découpage du terrain en zones de lecture (fonctions pures, sans three.js). |
| [`tactic-storage.mjs`](tactic-storage.mjs) | Sauvegarde automatique de la tactique dans IndexedDB, et rétablissement au lancement. |
| [`tactic-library.mjs`](tactic-library.mjs) | Tactiques enregistrées : enregistrer, relire, renommer, dupliquer, supprimer. |
| [`tactic-file.mjs`](tactic-file.mjs) | Export et import d'une tactique en fichier JSON vérifié. |
| [`tactic-share.mjs`](tactic-share.mjs) | Lien de partage : tactique compressée dans l'adresse, sans serveur. |
| [`team-identity.mjs`](team-identity.mjs) | Noms des équipes dans les textes de l'application. |
| [`team-colors.mjs`](team-colors.mjs) | Palette de maillots et contrôle de contraste pour les daltonismes. |
| [`player-appearance.mjs`](player-appearance.mjs) | Apparence d'un joueur (coupe, couleurs, teint) et sa validation. |

**Tests.** unitaires `tactics-board`, `formations`, `arrow-rules`, `finishing-arrows`, `commands`, `tactical-interaction`, `pointer-input`, `raycasting`, `tactic-*`, `offside`, `tactical-metrics` ; parcours dans `tests/coaching-workflow-tests.mjs` et `tests/saved-tactics-tests.mjs`.

Vue d'ensemble : [guide du code](../../docs/guide-du-code.md) et [architecture](../../docs/architecture.md). Auteurs et assistance : en-têtes `@responsable` de chaque fonction et [ATTRIBUTION.md](../../ATTRIBUTION.md).
