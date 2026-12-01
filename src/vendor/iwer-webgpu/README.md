# IWER 2.7.0 pour WebGPU

Cette distribution émule le cycle de vie d'une session `immersive-ar` WebGPU. L'application fournit la couche de projection liée à son canvas WebGPU, une table virtuelle pour le hit test et les événements de pointeur utilisés pour piloter la manette émulée. IWER conserve les poses, les entrées, les ancres et la file de callbacks de la session.

- `iwer.mjs` est le module généré que charge l'application avec `?iwer`. Son SHA-256 est `a4d24899a914fa4fa42bb3724fe539023ce90b95f244fa269aa9e9c3de42ce89`.
- `LICENSE-IWER.txt` et `LICENSE-gl-matrix.txt` sont les licences MIT des deux composants distribués.
- `tools/iwer/entry.mjs.in` et `tools/iwer/iwer-webgpu.patch` décrivent le point d'entrée et les modifications apportées aux modules JavaScript publiés par IWER. Le script place le point d'entrée dans l'archive décompressée avant de compiler.
- `tools/iwer/build.mjs` reconstruit le module. Il contrôle l'empreinte du paquet IWER, les licences, le graphe de sources et le contenu généré. Le fichier `package-lock.json` épingle gl-matrix et esbuild ainsi que les empreintes de leurs paquets npm.

## Origine

IWER est distribué sous licence MIT par Meta Platforms, Inc. and affiliates. Le commit de préparation de la publication 2.7.0 est `0539880def0d4450f06327a940fb7bd29d015d8a`. Le build utilise les modules `lib/` du tarball `iwer-2.7.0.tgz` publié sur npm. Son SHA-256 est `d3c15cccd69399923fb92d4c365f15bb5fa7fbeeda7d2b66621e7f0835845481`. [Commit de publication](https://github.com/meta-quest/immersive-web-emulation-runtime/commit/0539880def0d4450f06327a940fb7bd29d015d8a), [archive npm](https://registry.npmjs.org/iwer/-/iwer-2.7.0.tgz).

L'archive GitHub du commit sert de référence pour le TypeScript d'origine. Le paquet `packages/iwer` y déclare la version 2.7.0 et la licence MIT, dont le texte est identique à celui livré ici. Le SHA-256 de cette archive source est `cb07f51c40b98f245e538dcd9419b5699038852162181a91524f3c1ff259d295`. [Archive source du commit](https://codeload.github.com/meta-quest/immersive-web-emulation-runtime/tar.gz/0539880def0d4450f06327a940fb7bd29d015d8a).

La seule bibliothèque intégrée au module est gl-matrix 3.4.4, sous licence MIT, utilisée pour calculer les poses et matrices de projection. Son commit npm est `b2fc422a5e291e1b574ae0d403575b0e602a6084`. esbuild 0.25.12 sert uniquement à la génération. [Source de gl-matrix](https://github.com/toji/gl-matrix/tree/b2fc422a5e291e1b574ae0d403575b0e602a6084).

## Reconstruction

Depuis la racine du dépôt, utiliser Node.js 18 ou plus récent, npm, Git et `tar`. La reconstruction télécharge l'archive IWER sur npm. Pour utiliser une copie locale de cette archive, indiquer son chemin dans `IWER_ARCHIVE`. Le contrôle d'empreinte s'applique aussi à cette copie.

```sh
node tools/iwer/build.mjs
node tools/iwer/build.mjs --check
```

Le build installe les outils épinglés dans un dossier temporaire avec `npm ci`. L'option `--check` compare le résultat octet par octet avec `iwer.mjs`. La recette graphique s'exécute dans Chrome avec `node tests/iwer-webgpu-poc.mjs`.
