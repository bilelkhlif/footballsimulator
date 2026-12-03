# Installer et vérifier Football Simulator

Le [tableau publié](https://bilelkhlif.github.io/footballsimulator/) et le
[visualiseur publié](https://bilelkhlif.github.io/footballsimulator/visualizer.html) s'ouvrent sous
`/footballsimulator/` avec un navigateur capable de rendre en WebGPU. Le QR code du
[manuel](manuel-utilisateur.md) mène à cette adresse. Le Service Worker met en cache le coaching
pour le relancer hors ligne après une première visite réussie. Les vidéos publiques utilisent le réseau.

## Exécuter sur PC

```bash
git clone https://github.com/bilelkhlif/footballsimulator.git
cd footballsimulator
npm ci
npm start
```

Ouvrir `http://127.0.0.1:8080/` avec Chrome à jour. Ajouter `?iwer` pour une session AR **émulée**,
avec table virtuelle. Ouvrir `http://127.0.0.1:8080/visualizer.html` pour la galerie SoccerTrack.
Le [serveur Python local](../../analysis/README.md) s'installe séparément pour analyser ses propres vidéos.
La [recette sur TECNO](../validation/recette.md#5-protocole-de-validation-physique) s'effectue sur
l'adresse HTTPS publique, sans `?iwer`.

## Préparer le paquet public

Le paquet contient le tableau, le visualiseur, les deux démonstrations approuvées, les modules
WebGPU épinglés et leurs licences. La préparation vérifie les droits et les empreintes des médias.
Les tests, les poids, les bases de données et les environnements Python sont exclus.

```bash
npm ci
npm run shell-version -- --check
npm run pages:prepare -- _site
node tools/three-webgpu/audit-pages.mjs _site
node tests/three-webgpu-distribution.mjs _site
node tests/pages-webgpu-upgrade.mjs _site
```

Les deux dernières commandes démarrent leur propre serveur de test et ouvrent Chrome sous le
sous-chemin de Pages. Pour une inspection manuelle du même paquet sur le port 8080, arrêter le
serveur de développement avant de lancer cette commande.

```bash
node --input-type=module -e "import {startServer} from './tests/serve.mjs'; const site = await startServer({root: '_site', basePath: '/footballsimulator/', port: 8080}); console.log(site.url);"
```

## Vérifier la publication

Le [workflow GitHub Pages](https://github.com/bilelkhlif/footballsimulator/actions/workflows/pages.yml)
prépare la révision de `main` dont le workflow Tests a réussi. La configuration du dépôt utilise
GitHub Actions et la variable `PAGES_DEPLOY=actions`. Remonter depuis le déploiement réussi jusqu'au SHA,
puis ouvrir le tableau et le visualiseur publics. Contrôler le chargement WebGPU, ouvrir les deux
extraits, chercher dans chaque vidéo, puis vérifier l'installation et un redémarrage hors ligne du tableau.

Relever le SHA, le lien du workflow et la version de coquille lors de la recette. Le
[dossier d'acceptation](../validation/acceptation-soutenance.md) distingue la version actuellement
publiée, les vérifications locales et les portes de validation qui restent à franchir.
