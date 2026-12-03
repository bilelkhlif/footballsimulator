# Three.js r187 WebGPU

Cette distribution conserve le moteur WebGPU de three.js, le cœur de scène, les géométries, les matériaux classiques et à nœuds, TSL et OrbitControls. Le patch s’applique aux modules du paquet npm officiel. Il retire les entrées du backend WebGL, le repli du moteur, les opérations XR propres à WebGL et les branches de rendu qui les appellent. Les primitives et les conventions de coordonnées de la bibliothèque de mathématiques restent disponibles.

## Provenance

- Version npm `three@0.187.0`, licence MIT. Le commit indiqué par npm est `7e89746a687bb88271253698fa108b1dd59825d0`, également ciblé par le tag annoté `r187`. [Version r187](https://github.com/mrdoob/three.js/releases/tag/r187) · [Paquet npm officiel](https://registry.npmjs.org/three/-/three-0.187.0.tgz)
- SHA-256 de l’archive npm `ff540832ded0cfe919764d24a3d88f3e2a05f23303f876423e4f893841e90728`.
- SHA-256 de la [licence MIT distribuée](LICENSE) `8b378ebe60e2fe500158cb0ac71cb5e8b7d92953c2abcc63a0eb90499653b5bc`.
- Le paquet Three.js contient Earcut `3.0.2` pour la triangulation des polygones. Sa [licence ISC distribuée](LICENSE-earcut) est épinglée par SHA-256 `324139c19d87af03fda38afea1590e00ca354c4159bdb2ae9e9cec070cfa46a8`. [Source Earcut et licence](https://github.com/mapbox/earcut/tree/v3.0.2)
- esbuild `0.25.12` et Acorn `8.15.0` servent à la compilation et à l’audit. Dans le dépôt, `tools/three-webgpu/package-lock.json` épingle les versions et les empreintes d’intégrité. Le navigateur charge uniquement les modules locaux.

## Reconstruction et audit

Depuis la racine, avec Node.js 18 ou plus récent, npm, Git et `tar`.

```sh
node tools/three-webgpu/build.mjs
node tools/three-webgpu/build.mjs --check
node tests/prepare-pages.mjs _site-webgpu
node tools/three-webgpu/audit-pages.mjs _site-webgpu
node tests/three-webgpu-distribution.mjs _site-webgpu
node tests/pages-webgpu-upgrade.mjs _site-webgpu
```

`THREE_ARCHIVE` permet d’utiliser une copie locale de l’archive vérifiée. `THREE_GRAPH_FILE` permet d’enregistrer le graphe complet d’esbuild dans le fichier indiqué. `--check` reconstruit les modules ESM, la licence et le rapport [build-info.json](build-info.json), puis les compare octet par octet.

Les entrées `three.mjs`, `three.tsl.mjs` et `addons/controls/OrbitControls.mjs` partagent les classes du cœur via les modules `chunks/`. Le patch `three-webgpu.patch`, la recette `build.mjs` et l’audit `audit.mjs` sont dans `tools/three-webgpu/` dans le dépôt. L’audit contrôle les modules et les liens réels du graphe, recherche les appels de rendu interdits dans l’AST JavaScript émis et vérifie les exports que le code de l’application importe ou utilise. Le rapport fournit les empreintes de chaque module produit et la liste des exports vérifiés.

Le patch libère aussi les objets de rendu en fin de session XR avant de retirer leurs contextes. Chaque objet détache ses écouteurs et rend ses références au pipeline, aux liaisons uniformes et aux nœuds du moteur. La recette du paquet contrôle ces références et les compteurs GPU après cinq sorties consécutives. [Mesure et reproduction](../../docs/validation/performance-acceptance.md)

Les cartes d’import de l’application et du visualiseur consomment ces fichiers directement. Le paquet Pages reprend les mêmes fichiers à la racine `vendor/three-r187-webgpu/`, avec `LICENSE`, `LICENSE-earcut` et `build-info.json`. Le Service Worker précache les trois entrées et leurs deux modules partagés avec la même version de la coquille. Le banc de test sert le paquet Pages sous `/footballsimulator/`.

L’audit Pages produit l’inventaire JavaScript complet et indique les chemins et les lignes en échec. Il n’a qu’un mode, strict : tout chemin WebGL, moteur de repli, module non déclaré ou fichier manquant donne un code de sortie non nul.

Cette distribution remplace la copie d’origine de three.js r187, retirée du dépôt : elle contenait le backend WebGL de secours, jamais instancié par l’application.
