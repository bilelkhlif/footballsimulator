# Repère imprimé pour le suivi d'image WebXR

**Recette native sur TECNO POVA 6 Pro 5G — NON EXÉCUTÉE.** Les tests unitaires exercent les réponses
de l'API et l'orientation du terrain. La reconnaissance par un appareil doit être relevée séparément.

## Préparer le repère

1. Télécharger la [feuille A4](../../assets/xr/football-marker-print.svg) et l'imprimer à 100 %, sans
   ajustement automatique. Vérifier à la règle les **150 mm** entre les bords du grand rectangle. La
   même image de **900 × 600 px** est [fournie au navigateur](../../assets/xr/football-marker.png) avec
   `widthInMeters: 0.15`. La feuille donne le sens du repère.
2. Poser la feuille à plat sur la table, face imprimée vers le haut. Préférer une impression mate et
   une zone bien éclairée. Conserver une seule copie dans le champ de la caméra pendant le test.
3. Ouvrir le candidat sous HTTPS ou sur un localhost autorisé et commencer par le [parcours AR
   standard](recette.md#5-protocole-de-validation-physique). Ouvrir ensuite le menu expérimental
   avec `?xr-advanced`. Choisir le suivi d'image et attendre le chargement de son bitmap avant
   d'entrer en AR. Le chargement en amont garde le toucher disponible pour la demande immersive.

## Contrôler l'observation et la reprise

1. Relever le navigateur, Android, la version du candidat, le réglage WebXR et les fonctionnalités
   accordées. Le résultat `trackable` décrit l'aptitude estimée de l'image. Une pose `tracked` est
   nécessaire pour placer le terrain.
2. Rapprocher le téléphone jusqu'à ce que l'image occupe une partie importante de la vue. Vérifier
   que le centre du terrain suit le centre du rectangle et que son axe longitudinal suit le bord
   horizontal de l'image. Reculer pour observer le terrain en entier. Consigner le temps de la
   première pose et joindre la capture avec l'état du panneau de capacité.
3. Masquer le repère quelques secondes, puis le présenter à nouveau à une autre position et
   orientation sur la table. Relever la perte, l'éventuel état extrapolé et la position au retour.
   Le terrain doit revenir à la pose suivie sans appliquer une pose extrapolée. Présenter aussi la
   feuille debout pour contrôler le refus de la pose verticale.
4. Quitter et rouvrir l'AR, puis reprendre le parcours standard. Relever toute erreur et joindre
   les traces au [dossier de recette](recette.md). L'aptitude du bitmap et le résultat natif restent
   des observations liées au modèle et à la version du navigateur testés.

Le projet utilise le descripteur de la [spécification Marker Tracking](https://immersive-web.github.io/image-tracking/)
ou le descripteur `image-tracking` de [l'API Chromium historique](https://chromium.googlesource.com/chromium/src/+/ff0eefca65e40bdd57a3622357ba1399375d41f4/third_party/blink/renderer/modules/xr/xr_system.cc#211).
La méthode présente sur `XRSession.prototype` permet de sélectionner un seul descripteur facultatif.
Le résultat de suivi provient de `XRFrame.getImageTrackingResults()` et de la pose de `imageSpace`.
Le +X de l'image pointe vers son bord droit. Le test d'horizontalité utilise la normale +Z de la
spécification ou la normale +Y transmise par l'ancienne API Chromium sur Android. La distinction
provient du chemin de la pose dans le [code Chromium Android](https://chromium.googlesource.com/chromium/src.git/+/7c2fca90bb6b63819018ec9363b11a685910e844/device/vr/android/arcore/arcore_impl.cc#1117),
de sa [conversion sans rotation locale](https://raw.githubusercontent.com/chromium/chromium/main/device/vr/android/arcore/arcore_plane_manager.cc)
et de la [convention de pose ARCore](https://developers.google.com/ar/reference/c/group/ar-augmented-image#araugmentedimage_getcenterpose).

## Reproduire les fichiers

Depuis la racine du projet avec Python 3, sans module supplémentaire.

```text
python tools/generate-xr-marker.py
python tools/generate-xr-marker.py --check
```

L'illustration originale représente un terrain de football et deux trajectoires tactiques. Les détails
asymétriques donnent plusieurs zones distinctives à l'image imprimée. Le générateur incorpore les mêmes
pixels PNG dans la feuille. Le test de reproduction et le contrôle de taille sont indépendants du
suivi natif.
