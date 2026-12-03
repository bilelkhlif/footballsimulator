# Rendu WebGPU et vérification des ressources

Mesure du 3 décembre 2026 sur [le site GitHub Pages](https://bilelkhlif.github.io/footballsimulator/),
version `513204eef33b3faec4d95482a85820ec58d40f34`.
Les empreintes de `index.html`, `src/main.mjs`, `src/renderer/players.mjs` et `sw.mjs`
servis par Pages correspondaient à celles du dépôt à cette révision. PC Windows équipé d'une
GeForce RTX 2050, Chrome 158.0.8127.91 sans interface, fenêtre 1280 × 800, ralentissement CPU ×4
par Chrome DevTools. Les deux mesures sont indicatives sur PC. Le seuil de 30 images/s et la
stabilité physique de la minute restent à relever sur le TECNO.
[Exécution Pages associée](https://github.com/bilelkhlif/footballsimulator/actions/runs/47070298092)
· [Recette sur téléphone](recette.md)

| Scénario au repos après chauffe | Durée observée | Rendus et cadence moyenne | Intervalle p95 / maximum | CPU de `render` p95 | Dessins / triangles par rendu |
|---|---:|---:|---:|---:|---:|
| Tableau 3D | 10,02 s | 416 / 41,43 images/s | 19,3 / 1 862,8 ms | 11,8 ms | 85 / 134 277 |
| Terrain posé avec IWER | 60,00 s | 2 421 / 40,33 images/s | 17,5 / 1 845,7 ms | 10,6 ms | 84 / 134 205 |

La session IWER a présenté une couche XR WebGPU et transmis 2 424 commandes de rendu vers celle-ci
pendant l'échantillon. Les six fenêtres de dix secondes contenaient respectivement 307, 460, 570,
420, 314 et 350 rendus. Dans une deuxième mesure sous les mêmes conditions, le tableau 3D était à
39,56 images/s et IWER à 36,21, avec 288 à 455 images par tranche de dix secondes et un intervalle
maximal de 2 869,3 ms en AR. Les intervalles montrent des pauses ponctuelles malgré des moyennes
au-dessus de 30. L'ancre était suivie et la position du terrain était identique au début et à la fin
de la minute, avec pose simulée fixe. Le contrôle navigateur couvre également le déplacement de la
caméra virtuelle. [Test de la projection WebGPU IWER](../../tests/iwer-webgpu-poc.mjs)

## Footballeurs instanciés

Pour chaque équipe, 9 `InstancedMesh` partagent les géométries des socles, marqueurs, vêtements,
peaux, chaussures et quatre styles de cheveux. En formation par défaut, les 6 maillages visibles par
équipe ont chacun une capacité de 11 joueurs. Les 3 autres maillages de cheveux servent aux choix
d'apparence. Les 22 joueurs restent sélectionnables individuellement. Les appels et les triangles
mesurés couvrent toute la scène, y compris le terrain et les numéros. Le compteur Three.js multiplie
les triangles du maillage par le nombre d'instances soumises. Le temps CPU de `render` couvre le
parcours et l'encodage par le moteur, tandis que la cadence utilise les dates des appels successifs.
[Maillages des équipes](../../src/renderer/players.mjs) · [Banc comparatif du sprint 6](../academic/sprint-6.md#3-performance--mesurer-puis-optimiser)

## Défaut reproduit après les sorties de session sur `513204e`

Après chacune des cinq sorties, la session et la couche XR étaient libérées. Le moteur indiquait
**22 géométries, 48 textures et 1 cible de rendu** en 3D après chacune des sorties, contre
22, 51 et 3 en pleine session. Aucune création de contexte WebGL, tentative de couche XR WebGL,
erreur de validation GPU ou erreur de page n'a été observée.

La deuxième mesure instrumente les objets de rendu et les tampons uniformes de three.js. Les
compteurs de géométries, textures et cibles restaient stables pendant que des objets gardaient
des références à des contextes de rendu retirés.

| Après sortie | Objets de rendu dans le cache | Objets associés à un contexte retiré | Tampons uniformes | Octets des tampons uniformes |
|---:|---:|---:|---:|---:|
| 1 | 147 | 74 | 167 | 26 272 |
| 2 | 221 | 148 | 257 | 39 728 |
| 3 | 295 | 222 | 347 | 53 184 |
| 4 | 369 | 296 | 437 | 66 640 |
| 5 | 443 | 370 | 527 | 80 096 |

Chaque sortie laisse 74 objets supplémentaires associés aux anciens contextes, et 90 tampons
uniformes de 13 456 octets au total. `RenderContexts.dispose()` efface la table des contextes.
`RenderObjects` conserve un ensemble de références fortes vers les objets de rendu, dont la clé
du cache inclut le contexte. Le chemin de libération de chaque objet retire ses écouteurs, ses
liaisons, son état de sommets et ses références aux programmes. [Source Three.js r187](https://github.com/mrdoob/three.js/tree/7e89746a687bb88271253698fa108b1dd59825d0/src/renderers/common)

Les compteurs `renderer.info.memory` donnent les estimations du moteur. La VRAM du pilote et
la mémoire de la session Android restent à relever séparément.

## Vérification du correctif dans le paquet d'acceptation

Le correctif du moteur libère les objets de rendu avant la table des contextes. Three.js r187 est
reconstruit depuis la source épinglée. La commande `node tools/three-webgpu/build.mjs --check`
reproduit le fichier livré octet pour octet. [Correctif source](../../tools/three-webgpu/three-webgpu.patch)

Le [test navigateur du paquet](../../tests/three-webgpu-distribution.mjs) a soumis 339 rendus
WebGPU au canvas sous `/footballsimulator/`, effectué cinq poses ancrées et vérifié les ressources
au retour en 3D. Après chacune des cinq sorties il a compté **73 objets de rendu, 77 tampons
uniformes, 24 géométries, 48 textures et une cible**, avec **zéro objet associé à un contexte
retiré**. Le scénario du paquet inclut les gestes et changements d'état du test. Aucune tentative
de contexte WebGL ou de couche XR WebGL, requête CDN ni erreur de validation GPU n'a été relevée.

La sonde de cadence a aussi été rejouée sur le paquet. Elle a observé 49,28 images/s en 3D sur
10,00 s (85 appels, 134 277 triangles) et 48,76 images/s sur 60,03 s en IWER (84 appels,
134 205 triangles). Les intervalles p95 étaient de 26,2 ms et 21,5 ms. Le plus long intervalle IWER
était de 1,12 s. Au retour en 3D après chacune des cinq sessions, le scénario au repos donnait
22 géométries, 48 textures, une cible, 73 objets de rendu, 77 tampons uniformes et zéro objet de
contexte retiré. L'estimation totale du moteur était identique aux cinq relevés (27 418 487 octets).
Ces passages isolés sur PC renseignent la charge, les pauses et la libération des caches. Les
mesures sur table et sur téléphone utilisent le protocole distinct de la recette TECNO.

## Reproduction

Depuis la racine du dépôt, installer les dépendances avec `npm ci` et lancer les mesures seules.

```text
node tests/benchmark-acceptance.mjs https://bilelkhlif.github.io/footballsimulator/
```

Le script échantillonne dix secondes en 3D et une minute en IWER, vérifie cinq sorties de session
et écrit les compteurs au format JSON. On peut aussi lui passer l'URL d'un paquet Pages servi
localement sous `/footballsimulator/`. `CPU_SLOWDOWN=1` permet un relevé PC complémentaire sans
ralentissement. Le banc `npm run bench` reste disponible pour les médianes de trois passages et
le scénario avec changements de formation. [Sonde de cette recette](../../tests/benchmark-acceptance.mjs)

L'apparence des joueurs est conservée. Les relevés natifs avec gestes et animation permettront de
choisir où alléger le rendu si le téléphone manque le seuil du cahier.
