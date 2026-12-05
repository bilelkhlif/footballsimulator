# Capacités WebXR avancées

Branche expérimentale `feature/webxr-spatial-capabilities`, [PR #52](https://github.com/bilelkhlif/footballsimulator/pull/52).
L'AR standard continue de demander `local-floor` et `webgpu`, avec `hit-test`, `anchors` et
`dom-overlay` facultatifs. Le rendu de la scène reste WebGPU.

## Utiliser les options

1. Ouvrir l'application sans paramètre pour le coaching standard, ou avec `?xr-advanced` pour
   afficher les diagnostics. Déplier **Capacités WebXR**.
2. Cocher les fonctions à essayer. Les options sont toutes décochées au démarrage. La profondeur
   CPU a son propre dictionnaire de session. Le repère doit être décodé avant **Entrer en AR**.
3. Si la demande échoue, le message signale le refus. **Réessayer en AR standard** déclenche une
   nouvelle demande au clic, avec les options historiques. Les choix restent accessibles avant
   une nouvelle session expérimentale.
4. En AR, **Source de pose** apparaît dès qu'un plan horizontal utilisable ou le repère est
   disponible. **Hit Test** reste sélectionné au départ. Choisir un plan, viser son intérieur,
   puis toucher pour poser. Pour le repère, suivre la [fiche d'impression et de pose](webxr-marker.md).

Quand le suivi du repère est perdu, le terrain et ses interactions sont suspendus, puis la pose
reprend quand le repère est réellement suivi. Le choix Hit Test reste disponible pour changer de
surface. Le sélecteur demande un DOM Overlay accessible pendant la session. Les préférences
restent locales à la page.

## Audit de la première étape

| Point contrôlé | Résultat et correction |
|---|---|
| Descripteurs standard | `hit-test`, `anchors` et `dom-overlay` restent facultatifs. `domOverlay.root` n'est envoyé que si l'interface est fournie. L'objet du chemin standard garde les mêmes champs et valeurs. |
| Extensions facultatives | Les descripteurs `plane-detection`, `light-estimation`, `mesh-detection`, `hand-tracking` et `depth-sensing` étaient corrects. Une seule demande ajoutait auparavant toutes les options. Le choix est désormais indépendant. `depthSensing` est envoyé uniquement avec la profondeur et précise `cpu-optimized`, `float32` puis `luminance-alpha`. |
| Activation et refus | La vérification de prise en charge est effectuée au démarrage. Entrer en AR appelle `requestSession` dans le clic, sans attendre une autre promesse. Une exception de négociation n'entraîne aucun nouvel appel automatique. |
| Diagnostics et droits | Le volet repliable accepte la souris, le clavier et le toucher. Le DOM Overlay intercepte ses contrôles. Une liste vide, une méthode présente ou un descripteur demandé restent distincts d'une observation. L'absence de `enabledFeatures` indique un accord inconnu. |
| Cycle de vie de la lumière | La première étape restaurait la lumière en sortie. L'adaptation restaure aussi l'éclairage lors d'une perte de suivi ou de mesures périmées, utilise un gain borné lissé selon le temps et ignore les intensités invalides. Une sonde résolue après la fin est ignorée. |
| Compatibilité du rendu | Les appels aux extensions sont confinés à la session et aux images actives. Les erreurs d'une API facultative laissent la scène se rendre. Three.js r187 et IWER gardent les couches de projection WebGPU. |
| Suivi d'image | L'absence de `trackedImages` bloquait la fonction dans la première étape. La demande actuelle comporte un `ImageBitmap` et une largeur de `0.15` m. Elle choisit `marker-tracking` pour le projet de spécification actuel ou `image-tracking` avec l'API historique de Chromium. |

## Fonctionnement et limites

| Capacité | Implémentation vérifiable | Limite actuelle |
|---|---|---|
| Hit Test et Anchors | Réticule, pose, ancre, suivi et nettoyage du chemin standard | Réception physique à refaire sur cette branche |
| Plane Detection | Liste de plans horizontaux, intersection du rayon avec le plan choisi, vérification de l'emprise du plateau dans son polygone et ancrage. Un plan perdu ne redirige pas le toucher en cours vers Hit Test | Nécessite une pose native et une surface suffisante |
| Light Estimation | Valeurs RVB de la source principale et coefficient ambiant de la sonde. Intensités temporaires, lissage et restauration. Les tests mesurent le gain et le retour à la valeur initiale | Éclairage évalué sur téléphone à deux niveaux de lumière, pas de réflexion ou occlusion |
| Marker Tracking | Repère original imprimable de 150 mm. Image effectivement suivie, pose horizontale, orientation selon le bord imprimé, perte et réacquisition. Une estimation `emulated` de la position du repère ne commande pas le terrain | Reconnaissance réelle **NOT EXECUTED** |
| Hand Tracking | Une pose d'articulation actuelle et le rayon natif autorisent le `select` du navigateur, généralement produit par un pincement. Perdre la main masque l'aperçu et sa réapparition ne confirme aucune commande | Réception sur un appareil avec `XRHand` **NOT EXECUTED** |
| Depth Sensing | Quand l'API CPU renvoie une profondeur exploitable, affiche les dimensions et un échantillon central en mètres | Observation CPU seulement. Aucune occlusion : il faut vérifier la profondeur native, son alignement par vue et la comparaison de profondeur WebGPU |
| Mesh Detection | Nombre de maillages présents dans l'image XR | Aucun maillage affiché, utilisé pour la pose ou utilisé pour l'occlusion |

## Niveau de preuve au 5 décembre 2026

Six niveaux sont distingués : l'option **demandée** dans `requestSession`, la fonction **accordée** par
la session, les **données lues** pendant une image XR, la fonction **exercée** par l'application, le
**banc** qui l'a vérifiée, et le **téléphone réel**. IWER (`?iwer`) n'accorde aucune des extensions : les
plans, poses du repère, estimations de lumière, mains et profondeurs des bancs sont des données
synthétiques. Le rendu, lui, passe toujours par un vrai GPU, en WebGPU.

| Capacité | Demandée | Accordée sous IWER | Données lues | Exercée par l'application | Banc | Téléphone réel |
|---|---|---|---|---|---|---|
| Session standard (`local-floor`, `webgpu` ; `hit-test`, `anchors`, `dom-overlay`) | Toujours, sans option | Hit Test et ancres ; DOM Overlay non émulé | Table virtuelle d'IWER | Réticule, pose, ancre, tactique, cinq entrées et sorties | `npm run test:e2e`, `webxr-advanced-browser.mjs` | **NOT EXECUTED** sur cette branche (AR WebGPU réussie le 14 novembre sur une version antérieure) |
| Refus d'une option | Option cochée | Refus injecté | — | Message, puis nouvelle demande en AR standard au clic suivant | `webxr-advanced-browser.mjs` | **NOT EXECUTED** |
| Plans horizontaux | Option cochée | Non | Plan synthétique | Sélection, visée, emprise du plateau, pose et ancre ; plan perdu sans pose de secours | `webxr-spatial-fixture-browser.mjs`, tests unitaires | **NOT EXECUTED** |
| Éclairage ambiant | Option cochée | Non | Estimation synthétique | Gain lissé et borné (1,6 → 2,05 à 2,11 selon le passage ; plafond du test × 1,35), puis retour exact à 1,6 à la sortie | Idem | **NOT EXECUTED** |
| Repère imprimé | Option cochée, `ImageBitmap` non vide et largeur de 0,15 m vérifiés dans la requête | Non | Poses synthétiques `tracked`, `emulated`, perte | Pose, masquage sur pose estimée ou perdue, réacquisition à la nouvelle position | Idem | **NOT EXECUTED** |
| Mains suivies | Option cochée | Non mesuré | Poses articulaires simulées | `select` natif accepté seulement avec une pose articulaire actuelle | Tests unitaires | **NOT EXECUTED** ; le toucher du TECNO n'est pas une main suivie |
| Profondeur CPU | Option cochée, dictionnaire `depthSensing` vérifié dans la requête | Non | Profondeur simulée | Dimensions et échantillon central affichés ; **aucune occlusion** | Tests unitaires | **NOT EXECUTED** |
| Maillages | Option cochée | Non | Comptage simulé | Comptage seulement ; aucun maillage affiché ni utilisé | Tests unitaires | **NOT EXECUTED** |
| Perte du GPU | — | — | — | Vraie perte du processus GPU de Chrome : session et observations libérées ; après rechargement, rendu WebGPU et session AR de nouveau | `webxr-advanced-browser.mjs` | **NOT EXECUTED** |

Résultats du 5 décembre 2026, sur un PC Windows avec Chrome et une RTX 2050 : 507 tests unitaires
et 256 vérifications de `npm run test:e2e` réussis, aucune ignorée ; audit strict du paquet Pages sans
constat ; installation, mise à jour depuis six versions précédentes et ouverture d'IWER hors ligne réussies.

## Recette native sur TECNO POVA 6 Pro 5G

**État de cette campagne physique : NOT EXECUTED.** Aucun téléphone n'était visible dans ADB.
Première prise à faire avec [la recette standard](recette.md#5-protocole-de-validation-physique).
Relever le SHA, la version du cache, Android, Chrome et les Services Google Play pour la RA.
Utiliser une origine HTTPS ou la redirection USB vers le paquet local avec `adb reverse tcp:8080 tcp:8080`
et vérifier `window.isSecureContext`. Une capture de caméra et table, sans `?iwer`, fait partie des preuves.

1. En standard, confirmer `immersive-ar`, caméra, réticule, hit test, ancre, cinq sorties et
   réentrées, gestes tactiques et une minute de stabilité avec six relevés FPS.
2. Avec `?xr-advanced&debug`, essayer une fonction par session. Relever les états et fonctions
   accordées dans les diagnostics ou via `const app = window.__footballSimulator; app.xrExtensionMonitor.report(app.placement)`.
3. Pour les plans, relever le nombre et la source de pose. Choisir une table détectée, tenter un
   bord ou une petite surface, puis poser à l'intérieur. Observer une perte et un retour du suivi.
4. Pour la lumière, relever les valeurs de scène dans deux éclairages. Couvrir brièvement la caméra
   pour vérifier le retour à l'éclairage de départ, puis quitter l'AR et confirmer la restauration.
5. Pour le repère, mesurer précisément 150 mm et consigner la première détection, la pose,
   son orientation, un masquage complet et la réacquisition. Garder les refus du navigateur.
6. Pour les mains, demander à un appareil compatible de présenter des articulations suivies.
   Confirmer sélection et tracé par action native, sans double commande. Les tapotements classiques
   du TECNO ne prouvent aucune observation de `XRHand`.
7. Pour la profondeur et les maillages, noter dimensions, échantillon et compte effectivement
   lus, ainsi que les erreurs éventuelles. Maintenir la profondeur visuelle de la scène inchangée.

[IWER](../../src/ar/dev-emulator.mjs) exerce une couche de projection WebGPU et le comportement de
l'application. Les fixtures qui présentent des plans, poses du repère ou mains contrôlent la logique
logicielle. Les observations sur un téléphone sont consignées dans une fiche distincte.

## Reproduction et sources

```sh
npm ci
npm run test:unit
npm run test:e2e
npm run shell-version -- --check
node tests/prepare-pages.mjs _site
node tools/three-webgpu/audit-pages.mjs _site
node tests/webxr-advanced-browser.mjs _site
node tests/webxr-spatial-fixture-browser.mjs _site
node tests/pages-webgpu-upgrade.mjs _site
python tools/generate-xr-marker.py --check
```

[WebXR Device API et activation](https://immersive-web.github.io/webxr/#immersive-session-request-is-allowed)
· [Plane Detection](https://immersive-web.github.io/plane-detection/)
· [Mesh Detection](https://immersive-web.github.io/real-world-meshing/)
· [Light Estimation](https://immersive-web.github.io/lighting-estimation/)
· [Marker Tracking](https://immersive-web.github.io/image-tracking/)
· [Convention du repère ARCore](https://developers.google.com/ar/reference/c/group/ar-augmented-image#araugmentedimage_getcenterpose)
· [Depth Sensing](https://www.w3.org/TR/webxr-depth-sensing-1/)
· [Hand Input](https://immersive-web.github.io/webxr-hand-input/)
