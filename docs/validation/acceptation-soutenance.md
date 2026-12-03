# Acceptation de la version de soutenance

La campagne du 3 décembre 2026 part de `513204eef33b3faec4d95482a85820ec58d40f34`. Ce commit de `main` est
celui de la [publication GitHub Pages](https://github.com/bilelkhlif/footballsimulator/actions/runs/47070298092)
au démarrage de la revue. Le [tableau publié](https://bilelkhlif.github.io/footballsimulator/) et le
[visualiseur publié](https://bilelkhlif.github.io/footballsimulator/visualizer.html) ont le même sous-chemin
`/footballsimulator/`.

Le cahier original donne les seuils du §4.3 et le format de présentation des §§5.4 et 7.3. Le
PDF consulté a pour empreinte SHA-256
`d928096395b24a595fd78993af6d1e42eb835235f7138f50d6e700e2d83c4f1d`. La
[matrice](../conformite-cahier-des-charges.md) intègre aussi les consignes sur WebGPU et les modules.

## Portes de validation

| Exigence | Source de preuve | État de la recette |
|---|---|---|
| Régression du coaching, du visualiseur et de la PWA | Tests sur ordinateur, contrôle du paquet et visite du site publié | Voir les résultats de la campagne ci-dessous |
| Compatibilité WebGPU et session XR émulée | Contrôle du paquet et Chrome avec IWER | Voir les résultats de la campagne ci-dessous |
| Recette native sur TECNO POVA 6 Pro 5G | [Protocole et fiche de mesure](recette.md#5-protocole-de-validation-physique) | À exécuter sur le téléphone |
| Vidéo commentée de cinq minutes au plus | [Plan de tournage et de montage](../guides/video-demonstration.md) | Enregistrer le parcours réel et la voix, puis contrôler l'export |
| Contributions et recours aux assistants IA | [Déclarations et preuves Git](../../ATTRIBUTION.md) | Confirmations personnelles d'Iyed Rachdi et Ghassen Dalleji attendues |

Les preuves émulées utilisent un vrai rendu WebGPU sur PC. La recette native mesure la caméra, le suivi
spatial, le toucher et la fluidité dans les conditions de soutenance. Le verdict et les fichiers de mesure
doivent porter la version exacte de l'application utilisée.

## Défauts reproduits pendant la revue

| Défaut | Reproduction et correction |
|---|---|
| Interruption d'une analyse pouvant rester en état `running` | Le test HTTP sur une analyse en cours a reproduit un état `running` avec `interruptRequested: true` après la fin du fil. Le test de concurrence suspend la demande au point d'écriture et reproduit l'écrasement de `interrupted` avant correction. La progression, l'interruption, la publication du résultat et la reprise partagent désormais le verrou de transition. [Code](../../analysis/football_analysis/jobs.py) · [Test](../../analysis/tests/test_server.py) |
| Objets WebGPU retenus après chaque sortie XR | La base publiée laisse 74 objets de rendu liés à des contextes retirés à chaque sortie IWER. Le correctif Three.js libère leur cache avant celui des contextes. Le contrôle compare les ressources après cinq sorties. [Mesures et méthode](performance-acceptance.md) · [Test du paquet](../../tests/three-webgpu-distribution.mjs) |

Les écarts relevés par le contrôle de synchronisation ont été analysés avec deux horloges. Dans un
cas, la lecture des pixels par `drawImage` renvoyait l'image 5, le callback vidéo de Chrome signalait
l'image 2 (`mediaTime = 0,08 s`) et l'annotation correspondait à l'image 2. Le test vérifie chaque
image signalée au compositeur et les pixels quand ils proviennent de la même image, avec la même
borne d'une image. Les recherches à l'arrêt gardent leur contrôle pixel par pixel. La recette
du saut et celle du cadrage court attendent un état effectivement rendu.

## Vérifications du candidat

Les contrôles ont été exécutés sur Windows avec Node.js 24, Chrome 158 et `playwright-core` 1.65.1.
Le paquet testé est servi localement sous `/footballsimulator/`. La version de la coquille du
candidat est `656de8f5b858d507`. Les extraits et le suivi SoccerTrack sont conservés.

| Contrôle | Résultat | Reproduction |
|---|---|---|
| JavaScript | 475 tests unitaires réussis, zéro échec ou cas ignoré | `npm run test:unit` |
| Chrome | 256 contrôles réussis, zéro échec ou cas ignoré. Inclut les sept espaces, les écrans courts, la chronologie, la récupération GPU, la migration du Service Worker et IWER | `npm run test:e2e` |
| Serveur et analyse Python | 164 réussis, zéro échec, erreur ou cas ignoré. Inclut la régression de l'interruption concurrente | `python -m unittest discover -s tests` depuis `analysis/` |
| Paquet public | 98 fichiers JavaScript examinés, zéro résultat WebGL. Les builds épinglés de Three.js et d'IWER sont identiques aux fichiers distribués | `node tools/three-webgpu/audit-pages.mjs _site`, puis les deux commandes `build.mjs --check` du guide |
| Coaching, visualiseur et WebXR empaquetés | Deux clips, synchronisation après recherche, parcours tactique complet et cinq cycles IWER. Aucun contexte WebGL, couche XR WebGL, appel CDN ou erreur de validation GPU | `node tests/three-webgpu-distribution.mjs _site` |
| PWA empaquetée | Installation neuve et six mises à jour. Les 98 ressources sont comparées octet par octet. La base publique `840f0a740d1b5e11` bascule sur `656de8f5b858d507`. Premier IWER hors ligne vérifié après chaque mise à jour | `node tests/pages-webgpu-upgrade.mjs _site` |
| Navigation et licences | Navigation sans erreur. Les 594 fichiers du contrôle REUSE 3.3 portent une information de licence et de droits | `node tests/navigation-check.mjs` et `reuse lint` |

Les commandes de construction, l'adresse du paquet local et la grille de vérification après
publication figurent dans le [guide d'installation et de déploiement](../guides/installation-deploiement.md).

## Vérification du site publié

À la date de la campagne, la base `513204e` répond en HTTPS. Les deux vidéos ont retourné
`206 Partial Content` sur une demande de 1 024 octets. Chrome a vérifié l'installabilité, les
98 entrées de la coquille sous `840f0a740d1b5e11` et le redémarrage du coaching hors ligne
avec WebGPU. Une capture JPEG de la fiche d'installation a été mise en cache à la demande.
Le cache ne contenait aucune vidéo. Les captures du visualiseur couvrent ordinateur 1 440 × 960,
tablette 1 024 × 1 112 et téléphone 390 × 844.

Le scénario public a également vérifié le changement d'extrait, le rejeu 2×, l'export du rapport
et la perte forcée du processus GPU. Le terrain est revenu sur le même moment de M2 à 9,60 s
avec un seul canvas et zéro géométrie ou texture gardée par l'ancien moteur. Le rapport tactique
peut échouer sans interrompre la lecture vidéo.

## Décision de réception

Le candidat peut être relu sur sa branche de recette. La mise en production requiert la fiche
TECNO renseignée, l'export vidéo commenté et les confirmations individuelles des deux coauteurs.
La publication de cette révision devra être vérifiée dans GitHub Actions puis sur l'URL HTTPS.

Le [dossier d'évaluation](../dossier-evaluation.md) relie les livrables et leurs preuves. La
[matrice du cahier](../conformite-cahier-des-charges.md) détaille les exigences fonctionnelles, les seuils
physiques et les écarts justifiés.
