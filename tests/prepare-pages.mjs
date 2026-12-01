/**
 * Prépare un dossier statique isolé pour revue, sans changer Pages ni publier de fichier.
 * Assistance à l'implémentation : voir ATTRIBUTION.md (§4).
 */
import { cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { REPO_ROOT } from './shell-version.mjs';
import { createHash } from 'node:crypto';

const THREE_RUNTIME = 'vendor/three-r187-webgpu';
const IWER_RUNTIME = 'src/vendor/iwer-webgpu';
const THREE_ENTRIES = ['three.mjs', 'three.tsl.mjs', 'addons/controls/OrbitControls.mjs'];
const PUBLIC_TYPES = {
  src: ['.mjs', '.json', '.md'],
  styles: ['.css'],
  assets: ['.jpg', '.png', '.svg'],
  LICENSES: ['.txt'],
};

/**
 * Vérifie les modules Three.js produits par la recette épinglée avant de livrer leurs octets.
 * @param {string} root racine du site à préparer
 * @returns {string[]} modules et notices à publier sous le chemin canonique du dépôt
 * @responsable Bilel Khlif
 * @date 2026-11-30
 * @role Livraison — cohérence du runtime WebGPU épinglé et du paquet Pages
 */
function threeFiles(root) {
  const directory = path.join(root, THREE_RUNTIME);
  const { artifacts } = JSON.parse(readFileSync(path.join(directory, 'build-info.json'), 'utf8'));
  if (!artifacts || THREE_ENTRIES.some((entry) => !Object.hasOwn(artifacts, entry))) {
    throw new Error('Le manifeste du runtime Three.js WebGPU est incomplet.');
  }
  for (const [name, artifact] of Object.entries(artifacts)) {
    if (!THREE_ENTRIES.includes(name) && !/^chunks\/chunk-[A-Z0-9]+\.mjs$/.test(name)) {
      throw new Error(`Chemin Three.js WebGPU invalide : ${name}`);
    }
    const file = path.join(directory, name);
    if (!lstatSync(file).isFile()) throw new Error(`Module Three.js WebGPU non régulier : ${name}`);
    const content = readFileSync(file);
    if (content.length !== artifact.bytes || createHash('sha256').update(content).digest('hex') !== artifact.sha256) {
      throw new Error(`Octets Three.js WebGPU différents du manifeste : ${name}`);
    }
  }
  return [...Object.keys(artifacts), 'build-info.json', 'LICENSE', 'LICENSE-earcut', 'README.md'];
}

/**
 * Copie les types publics des dossiers de l’application, en réservant les bibliothèques à une liste explicite.
 * @param {string} root racine du site à préparer
 * @param {string} destination dossier d’export
 * @responsable Bilel Khlif
 * @date 2026-11-30
 * @role Livraison — frontière des données publiables
 */
function copyPublicTrees(root, destination) {
  for (const [directory, extensions] of Object.entries(PUBLIC_TYPES)) {
    const source = path.join(root, directory);
    cpSync(source, path.join(destination, directory), {
      recursive: true,
      filter(file) {
        const parts = path.relative(source, file).split(path.sep);
        if (parts.some((part) => part.startsWith('.')) || (directory === 'src' && parts[0] === 'vendor')) return false;
        const entry = lstatSync(file);
        const extension = path.extname(file);
        if (directory === 'src' && extension === '.json' &&
            parts[0] !== 'scenarios' && !(parts[0] === 'visualizer' && parts[1] === 'schemas')) return false;
        return entry.isDirectory() || (entry.isFile() && extensions.includes(extension));
      },
    });
  }
}

/**
 * Copie uniquement les composants publics, dans un nouveau dossier qui ne peut écraser un existant.
 * @param {{output?: string, root?: string}} [options] root : dépôt à préparer (le dépôt courant par défaut)
 * @returns {string} dossier à servir sous /footballsimulator/ pour la recette
 * @responsable Bilel Khlif
 * @date 2026-11-25
 * @role Livraison — séparation de la démo statique et du serveur privé
 */
export function preparePages({ output, root = REPO_ROOT } = {}) {
  const catalog = JSON.parse(readFileSync(path.join(root, 'demo/index.json'), 'utf8'));
  const registerPath = path.join(root, 'demo/media-licenses.json');
  const reviewed = existsSync(registerPath) ? JSON.parse(readFileSync(registerPath, 'utf8')).matches : {};
  if (!Array.isArray(catalog.matches) || catalog.matches.length === 0) {
    throw new Error('Le site public demande au moins une démonstration réelle validée.');
  }
  for (const entry of catalog.matches) {
    if (!/^matches\/[a-z0-9-]+\/$/.test(entry.path)) throw new Error('Dossier de démonstration invalide.');
    if (entry.kind !== 'analysis') throw new Error('Les fixtures synthétiques sont réservées aux tests.');
  }
  for (const entry of catalog.matches) {
    const approval = reviewed?.[entry.id];
    if (!approval || !['CC-BY-SA-4.0', 'CC-BY-3.0', 'CC-BY-4.0', 'CC0-1.0'].includes(approval.spdx)
      || !entry.path.startsWith('matches/') || !/^[a-z0-9/-]+$/.test(entry.path)) {
      throw new Error('Une démo réelle demande une revue explicite des droits avant préparation publique.');
    }
    const manifest = JSON.parse(readFileSync(path.join(root, 'demo', entry.path, 'manifest.json'), 'utf8'));
    if (manifest.provenance?.kind !== 'analysis') {
      throw new Error(`Le paquet public exige une analyse de vidéo réelle : ${entry.id}`);
    }
    if (['author', 'license', 'licenseUrl', 'sourceUrl', 'changes'].some((key) => !approval[key] || manifest.provenance?.media?.[key] !== approval[key])) {
      throw new Error(`Crédits différents du registre relu : ${entry.id}`);
    }
    for (const file of [manifest.video, ...Object.values(manifest.files ?? {})]) {
      if (/\.(?:mp4|webm|jpg|png)$/i.test(file.file) && approval.files?.[file.file] !== file.sha256) {
        throw new Error(`Média non approuvé dans le manifeste : ${entry.id}`);
      }
    }
    for (const [file, expected] of Object.entries(approval.files ?? {})) {
      if (!/^[a-z0-9.-]+$/.test(file) || createHash('sha256').update(readFileSync(path.join(root, 'demo', entry.path, file))).digest('hex') !== expected) {
        throw new Error(`Octets média différents du registre relu : ${entry.id}`);
      }
    }
    if (approval.files?.[manifest.video.file] !== manifest.video.sha256 || !existsSync(path.join(root, 'demo', entry.path, 'SOURCE.md'))) {
      throw new Error(`Notice ou vidéo approuvée absente : ${entry.id}`);
    }
  }
  const vendorFiles = [
    ...threeFiles(root).map((file) => path.join(THREE_RUNTIME, file)),
    ...['iwer.mjs', 'LICENSE-IWER.txt', 'LICENSE-gl-matrix.txt', 'README.md'].map((file) => path.join(IWER_RUNTIME, file)),
  ];
  const destination = output ? path.resolve(output) : mkdtempSync(path.join(os.tmpdir(), 'football-pages-preview-'));
  if (output) {
    if (existsSync(destination)) throw new Error('Le dossier de destination existe déjà ; aucun fichier écrasé.');
    mkdirSync(destination, { recursive: true });
  }
  for (const file of ['index.html', 'visualizer.html', 'visualiseur-hors-ligne.html', 'manifest.json', 'sw.js', 'sw.mjs', 'THIRD_PARTY_NOTICES.md', 'ATTRIBUTION.md',
    'LICENSING.md', 'REUSE.toml']) {
    cpSync(path.join(root, file), path.join(destination, file));
  }
  // Une œuvre sous AGPL est livrée avec le texte de sa licence (LICENSES/) et la correspondance des fichiers.
  // src/ comprend la bibliothèque de situations de jeu (src/scenarios/), dans la coquille hors ligne ;
  // styles/ : feuilles de style de l'application et du visualiseur.
  copyPublicTrees(root, destination);
  for (const file of vendorFiles) {
    const target = path.join(destination, file);
    mkdirSync(path.dirname(target), { recursive: true });
    cpSync(path.join(root, file), target);
  }
  mkdirSync(path.join(destination, 'demo'));
  cpSync(path.join(root, 'demo/index.json'), path.join(destination, 'demo/index.json'));
  if (existsSync(registerPath)) cpSync(registerPath, path.join(destination, 'demo/media-licenses.json'));
  for (const entry of catalog.matches) {
    const bundle = path.join(root, 'demo', entry.path);
    const manifest = JSON.parse(readFileSync(path.join(bundle, 'manifest.json'), 'utf8'));
    const files = ['manifest.json', manifest.video.file, manifest.storage.tracks.file,
      ...manifest.storage.chunks.map((chunk) => chunk.file), ...Object.keys(manifest.files ?? {})];
    if (existsSync(path.join(bundle, 'SOURCE.md'))) files.push('SOURCE.md');
    for (const file of files) {
      if (!/^(?:[a-z0-9-]+\/)*[a-zA-Z0-9.-]+$/.test(file) || file.split('/').includes('..')
        || !/\.(?:json|mp4|webm|jpg|png|md)$/i.test(file)) throw new Error('Fichier non public dans la démonstration.');
      const target = path.join(destination, 'demo', entry.path, file);
      mkdirSync(path.dirname(target), { recursive: true });
      cpSync(path.join(bundle, file), target);
    }
  }
  return destination;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  console.log(`Prévisualisation statique : ${preparePages({ output: process.argv[2] })}`);
  console.log('Aucune publication ni modification de la configuration GitHub Pages.');
}
