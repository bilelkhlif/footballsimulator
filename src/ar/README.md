# Réalité augmentée (WebXR)

Session `immersive-ar`, pose du terrain sur une surface réelle, saisie en AR, taille et rotation du terrain posé, émulation sur PC.

**Commencer par** [`xr-session.mjs`](xr-session.mjs).

**Comment les modules s'articulent.** `xr-session.mjs` ouvre la session rendue en WebGPU ; `ar-surface.mjs` lit le hit test et les ancres ; `ar-view.mjs` passe la scène en AR et applique `ar-placement.mjs`, `ar-size.mjs` et `ar-gestures.mjs` ; `xr-input.mjs` transforme un toucher en rayon pour `src/tactics/tactical-interaction.mjs`.

| Module | Rôle |
| --- | --- |
| [`xr-support.mjs`](xr-support.mjs) | Détecte la réalité augmentée (`immersive-ar`) et affiche son état dans l'interface. |
| [`xr-session.mjs`](xr-session.mjs) | Ouvre et ferme la session `immersive-ar` rendue en WebGPU (`hit-test`, `anchors`, DOM Overlay) et signale son cycle de vie. |
| [`xr-input.mjs`](xr-input.mjs) | Touchers en AR : rayon de la source d'entrée (`targetRaySpace`) transmis à l'interaction tactique. |
| [`ar-surface.mjs`](ar-surface.mjs) | Pose du terrain sur une surface réelle : hit test, réticule, toucher pour poser, ancre, états de la pose. |
| [`ar-placement.mjs`](ar-placement.mjs) | Calculs purs de la pose du terrain : sur la surface visée, ou devant l'utilisateur sans hit test. |
| [`ar-view.mjs`](ar-view.mjs) | Passage de la scène entre la vue 3D et la vue AR ; recalage sur l'ancre, rotation et échelle du terrain posé. |
| [`ar-size.mjs`](ar-size.mjs) | Taille du terrain en AR (table de 60 cm ou sol de 2 m), choisie avant ou après la pose. |
| [`ar-gestures.mjs`](ar-gestures.mjs) | Rotation du terrain posé par un geste à deux doigts. |
| [`reticle.mjs`](reticle.mjs) | Réticule de visée, matériau en TSL (langage de shaders de three.js). |
| [`dev-emulator.mjs`](dev-emulator.mjs) | Installe l'émulateur WebXR IWER avec `?iwer`, pour tester l'AR sur PC. |
| [`dev-xr-emulation.mjs`](dev-xr-emulation.mjs) | Compléments de l'émulation (`?iwer` seulement) : liaison WebXR/WebGPU, table virtuelle, toucher simulé. |

**Tests.** unitaires `tests/unit/xr-session.test.mjs`, `ar-surface`, `ar-placement`, `ar-view`, `ar-size`, `ar-gestures`, `xr-input` ; AR émulée de bout en bout dans `tests/run-tests.mjs` et `tests/ar-placement-tests.mjs`.

Vue d'ensemble : [guide du code](../../docs/guide-du-code.md) et [architecture](../../docs/architecture.md). Auteurs et assistance : en-têtes `@responsable` de chaque fonction et [ATTRIBUTION.md](../../ATTRIBUTION.md).

**Extensions facultatives.** `?xr-advanced` ouvre les diagnostics pour choisir les fonctions à
demander. Pour la pose, Hit Test reste le choix initial. Les plans horizontaux détectés et le repère
imprimé deviennent sélectionnables selon les capacités observées. [Recette native et limites](../../docs/validation/webxr-extensions.md)
· [Négociation](xr-extensions.mjs) · [Validation d'un plan](detected-plane.mjs) · [Repère](xr-image-tracking.mjs)
