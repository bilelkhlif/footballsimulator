# Capacités WebXR avancées — protocole et limites (Task 13)

**État : branche expérimentale ; aucune validation physique nouvelle.** Cette page ne constitue pas une déclaration de compatibilité du TECNO POVA 6 Pro 5G. Le moteur de rendu reste **WebGPU uniquement**.

## Activer sans toucher au parcours de démonstration standard

- Version normale : ouvrir `index.html` normalement (ou avec `?diagnostics`). Les options WebXR historiques restent inchangées : `local-floor` et `webgpu` obligatoires, `hit-test`, `anchors` et `dom-overlay` facultatifs.
- Essai volontaire : ouvrir `index.html?xr-advanced&diagnostics` en HTTPS depuis un appareil compatible, puis appuyer sur « Entrer en AR ». L'utilisateur doit déclencher lui-même `requestSession()`.
- Depuis « Plus d'outils » > Diagnostics, déplier « Capacités WebXR (mode expérimental) ». L'état est réinitialisé à chaque sortie de session.
- Si une demande de session expérimentale est rejetée, retirer `xr-advanced` et recharger. Une nouvelle requête automatique, privée de l'activation utilisateur requise, n'est **pas** tentée.
- `?iwer&xr-advanced&diagnostics` permet des essais émulés, mais **ne démontre pas** le fonctionnement matériel des extensions.

## Couverture mesurée par le code, non par des suppositions

| API | Mode standard | Mode avancé `?xr-advanced` | Fonction réellement câblée | Limitations |
|---|---|---|---|---|
| WebXR Device API + WebGPU Binding | Utilisé | Utilisé | Session `immersive-ar`, rendu WebGPU | Dépend du navigateur et de XRGPUBinding |
| Hit Test | Demandé facultativement | Idem | Réticule, pose sur la surface | Tester réellement la surface et le reticle |
| Anchors | Demandé facultativement | Idem | Création, suivi et nettoyage d'une ancre | Stabilité physique sur 60 s à mesurer |
| DOM Overlay | Demandé si `overlayRoot` | Idem | Contrôles HTML, `beforexrselect` | État `domOverlayState` contrôlable en session |
| Light Estimation | Non demandée | Demandée facultativement | `requestLightProbe()`, `getLightEstimate()`; adaptation lumineuse conservatrice et lissée; restauration en sortie | Pas une calibration photométrique ; support matériel non prouvé |
| Plane Detection | Non demandée | Demandée facultativement | Observation du nombre de plans détectés | Pas de placement automatique sur un plan ; hit test reste la voie stable |
| Mesh Detection | Non demandée | Demandée facultativement | Observation du nombre de maillages détectés | Pas de triangulation de scène ni d'occlusion |
| Depth Sensing | Non demandée | Demandée facultativement avec préférence **CPU** | Capacité demandée, statut d'accord affiché | **Aucune occlusion/lecture depth implémentée** ; aucun repli WebGL |
| Hand Tracking | Non demandée | Demandée facultativement | Compte les `inputSources` dotées de `hand` | Pas de pincement ni de sélection par geste |
| Image Tracking | Non demandée | **Non demandée** | Aucun changement | `trackedImages` et une image de référence explicite restent à réaliser |

**Lecture obligatoire des états :**
- « Non demandé » : aucune requête d'extension n'a été effectuée.
- « Non accordé » : la session n'a pas accordé la fonctionnalité, **sans permettre d'en déduire la raison** (support, permission, configuration).
- « Accordé » : la fonctionnalité apparaît dans `session.enabledFeatures`, mais n'est pas nécessairement utilisée.
- « API observée » : le code a lu l'objet/collection concerné pendant une image XR ; nombre zéro ne signifie pas panne.
- « Actif (lumière adaptée) » : une `XRLightEstimate` exploitable a été lue et utilisée.
- « ÉMULATION IWER » : résultat simulé, jamais une validation native.

Le mode avancé demande plusieurs extensions expérimentales en une seule session. La politique est délibérément **opt-in** : les navigateurs peuvent ignorer certains champs ou rejeter la requête. Aucun mécanisme ne transforme un échec en succès ni ne masque une fonctionnalité absente.

## Tests et critères de recette

Tests unitaires sans téléphone : `npm run test:unit` (nouveau `tests/unit/xr-extensions.test.mjs` : options inchangées en mode standard, extensions facultatives, modèle d'état, sondes différées, restauration de l'éclairage). La CI et IWER ne valident pas les extensions natives.

Sur le **TECNO POVA 6 Pro 5G** :
1. Noter date/heure, modèle, version Android, version Chrome, état des services AR, URL et SHA déployé.
2. Tester d'abord le mode standard : session `immersive-ar`, hit test sur une table, absence de réticule en dehors, ancre et stabilité 60 s, interactions/DOM Overlay, cinq sorties/rentrées, FPS (six relevés sur une minute).
3. En mode `?xr-advanced&diagnostics` : photographier l'état avant AR, à l'entrée et après l'observation de la scène ; noter exactement les fonctions accordées et les lectures réalisées.
4. Tester une pièce sombre puis un éclairage différent **uniquement si** Light Estimation est effectivement active. Confirmer restauration des intensités après la sortie.
5. Pour chaque autre extension, marquer « non accordé », « accordé mais non exploité », « observé », ou « non vérifié sur cet appareil » selon les preuves. Ne jamais inscrire « fonctionne » pour une fonctionnalité seulement demandée.
6. En cas d'échec d'entrée avancée, refaire immédiatement le scénario standard sans le paramètre et vérifier qu'il reste utilisable.

**Toujours manquant :** vraie image tracking, occlusion par depth, géométrie de mesh utilisée, gestes de main, sélection de plan, essais physiques d'acceptation et vidéo réelle. Ne pas confondre les fonctionnalités énumérées par le professeur avec la liste des fonctionnalités techniquement disponibles sur chaque appareil.

## Code et sources

- `src/ar/xr-session.mjs` — requêtes XR et cycle de vie.
- `src/ar/xr-extensions.mjs` — options expérimentales, lumière et états observés.
- `src/main.mjs` — connexion du moniteur aux sessions et images.
- `src/ui/diagnostics.mjs`, `index.html` — affichage replié.
- `tests/unit/xr-extensions.test.mjs` — tests simulés.
- Documentation de référence : https://immersive-web.github.io/webxr/ ; https://immersive-web.github.io/lighting-estimation/ ; https://immersive-web.github.io/depth-sensing/ ; https://immersive-web.github.io/real-world-geometry/ ; https://immersive-web.github.io/webxr-hand-input/ ; https://immersive-web.github.io/marker-tracking/

La disponibilité et la maturité des extensions doivent être revérifiées dans la documentation du navigateur utilisé et par une session réelle.
