/**
 * Le site préparé doit être autonome et ne jamais embarquer l'environnement d'analyse privé.
 * Assistance à l'implémentation : voir ATTRIBUTION.md (§4).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { preparePages } from '../prepare-pages.mjs';
import { readAppShell, REPO_ROOT } from '../shell-version.mjs';
import { createHash } from 'node:crypto';

/** Modules du visualiseur passés en .mjs par l'intégration (docs/visualiseur/integration-visualiseur.md). */
const MIGRATED = ['analytics', 'api-client', 'auto-placement', 'format', 'overlay-frame', 'overlay-pitch',
  'tracking-store', 'video-annotations', 'visualizer-main'];
const THREE_RUNTIME = 'vendor/three-r187-webgpu';
const WEBGL_VENDOR = ['src', 'vendor', 'three-r187'].join('/');

/**
 * Fichiers d'un dossier, relatifs à lui, récursivement.
 * @param {string} directory
 * @returns {string[]}
 * @responsable Bilel Khlif
 * @date 2026-11-25
 * @role Tests unitaires — préparation du site statique
 */
function listFiles(directory) {
  return readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.relative(directory, path.join(entry.parentPath, entry.name)).split(path.sep).join('/'))
    .sort();
}

/**
 * Imports d'un module ES : statiques, dynamiques et sans liaison.
 * @param {string} source
 * @returns {string[]}
 * @responsable Bilel Khlif
 * @date 2026-11-25
 * @role Tests unitaires — préparation du site statique
 */
function importsOf(source) {
  const statics = source.matchAll(/(?:^|\n)\s*(?:import|export)\s(?:[^'";]*?\sfrom\s)?\s*['"]([^'"\r\n]+)['"]/g);
  const dynamics = source.matchAll(/\bimport\s*\(\s*['"]([^'"\r\n]+)['"]/g);
  return [...statics, ...dynamics].map((match) => match[1]);
}

/**
 * Réintroduit dans un site de test un exemple aux droits relus mais à la calibration rejetée.
 * @param {string} root site temporaire
 * @responsable Bilel Khlif
 * @date 2026-12-01
 * @role Tests unitaires — contrôle des droits et des octets de la vidéo
 */
function addReviewedRealFixture(root) {
  const id = 'france-allemagne-2018';
  const bundle = `matches/${id}/`;
  const demo = path.join(root, 'demo');
  const catalogFile = path.join(demo, 'index.json');
  const catalog = JSON.parse(readFileSync(catalogFile, 'utf8'));
  cpSync(path.join(REPO_ROOT, 'demo', bundle), path.join(demo, bundle), { recursive: true });
  catalog.matches.push({ id, path: bundle, kind: 'analysis' });
  writeFileSync(catalogFile, JSON.stringify(catalog));
}

test('la préparation Pages contient la coquille et tout le visualiseur, sans serveur, poids ou données privées', () => {
  const output = preparePages();
  try {
    const shell = new Set(readAppShell(output));
    for (const file of [...shell, 'visualizer.html', 'demo/index.json', 'THIRD_PARTY_NOTICES.md', 'ATTRIBUTION.md',
      'LICENSING.md', 'REUSE.toml', 'LICENSES/AGPL-3.0-only.txt', 'LICENSES/MIT.txt', 'LICENSES/ISC.txt', 'LICENSES/LicenseRef-Equipe-Droits-Reserves.txt',
      'src/vendor/iwer-webgpu/iwer.mjs', 'src/vendor/iwer-webgpu/LICENSE-IWER.txt', 'src/vendor/iwer-webgpu/LICENSE-gl-matrix.txt',
      `${THREE_RUNTIME}/LICENSE`, `${THREE_RUNTIME}/LICENSE-earcut`]) {
      assert.ok(existsSync(path.join(output, file)), file);
    }
    assert.deepEqual(listFiles(path.join(output, 'src')),
      listFiles(path.join(REPO_ROOT, 'src')).filter((file) => !`src/${file}`.startsWith(`${WEBGL_VENDOR}/`)), 'src/ sans la distribution Three.js historique');
    const three = path.join(output, THREE_RUNTIME);
    const { artifacts } = JSON.parse(readFileSync(path.join(three, 'build-info.json'), 'utf8'));
    assert.deepEqual(listFiles(three).filter((file) => file.endsWith('.mjs')), Object.keys(artifacts).sort());
    for (const [file, artifact] of Object.entries(artifacts)) {
      assert.ok(shell.has(`./${THREE_RUNTIME}/${file}`), `${file} dans APP_SHELL`);
      assert.equal(createHash('sha256').update(readFileSync(path.join(three, file))).digest('hex'), artifact.sha256, file);
    }
    assert.equal([...shell].some((file) => file.startsWith(`./${WEBGL_VENDOR}/`)), false, 'aucune entrée historique en cache');
    for (const name of MIGRATED) {
      assert.ok(existsSync(path.join(output, 'src/visualizer', `${name}.mjs`)), name);
    }
    for (const privatePath of ['analysis', 'node_modules', '.git', '.audit', 'tests', 'docs', 'tools', WEBGL_VENDOR]) {
      assert.equal(existsSync(path.join(output, privatePath)), false, privatePath);
    }
    const files = listFiles(output);
    assert.deepEqual(files.filter((file) => /\.(?:pt|pth|onnx|safetensors|sqlite3?|db|tgz|zip|tar|gz|patch)$/i.test(file)), [], 'aucun poids, base ou archive de sources');
    const catalog = JSON.parse(readFileSync(path.join(output, 'demo/index.json'), 'utf8'));
    const register = JSON.parse(readFileSync(path.join(output, 'demo/media-licenses.json'), 'utf8'));
    const approved = Object.entries(register.matches).filter(([, review]) => review.publication).map(([id]) => id).sort();
    assert.equal(catalog.matches[0].id, 'soccertrack-m7');
    assert.ok(catalog.matches.every(({ kind }) => kind === 'analysis'));
    assert.deepEqual(catalog.matches.map(({ id }) => id).sort(), approved);
    const expectedMedia = catalog.matches.map(({ path: bundle }) => {
      const manifest = JSON.parse(readFileSync(path.join(output, 'demo', bundle, 'manifest.json'), 'utf8'));
      return `demo/${bundle}${manifest.video.file}`;
    }).sort();
    assert.deepEqual(files.filter((file) => /\.(?:mp4|webm|mov)$/i.test(file)), expectedMedia);
    assert.throws(() => preparePages({ output }), /existe déjà/);
  } finally {
    assert.ok(output.startsWith(path.join(os.tmpdir(), 'football-pages-preview-')));
    rmSync(output, { recursive: true });
  }
});

test('une démonstration réelle sans droits approuvés arrête la préparation avant toute copie', () => {
  const root = mkdtempSync(path.join(os.tmpdir(), 'football-pages-root-'));
  const parent = mkdtempSync(path.join(os.tmpdir(), 'football-pages-out-'));
  const output = path.join(parent, 'site');
  try {
    mkdirSync(path.join(root, 'demo'));
    writeFileSync(path.join(root, 'demo/index.json'), JSON.stringify({ matches: [{ id: 'reel', path: 'matches/reel/', kind: 'analysis' }] }));
    assert.throws(() => preparePages({ root, output }), /revue explicite des droits/);
    assert.equal(existsSync(output), false, 'aucun dossier créé');
  } finally {
    rmSync(root, { recursive: true });
    rmSync(parent, { recursive: true });
  }
});

test('une fixture synthétique ou un catalogue vide bloque la préparation publique', () => {
  const root = mkdtempSync(path.join(os.tmpdir(), 'football-pages-fixture-'));
  try {
    mkdirSync(path.join(root, 'demo'));
    const pathToCatalog = path.join(root, 'demo/index.json');
    writeFileSync(pathToCatalog, JSON.stringify({ matches: [] }));
    assert.throws(() => preparePages({ root }), /démonstration réelle validée/);
    writeFileSync(pathToCatalog, JSON.stringify({ matches: [
      { id: 'match-synthetique', path: 'matches/match-synthetique/', kind: 'synthetic' },
    ] }));
    assert.throws(() => preparePages({ root }), /réservées aux tests/);
  } finally {
    rmSync(root, { recursive: true });
  }
});

test('la préparation refuse une vidéo approuvée dont les octets ont changé', () => {
  const root = preparePages();
  const output = path.join(root, 'site');
  try {
    writeFileSync(path.join(root, 'demo/matches/soccertrack-m7/video.mp4'), 'modified');
    assert.throws(() => preparePages({ root, output }), /Octets média différents/);
    assert.equal(existsSync(output), false);
  } finally {
    rmSync(root, { recursive: true });
  }
});

test('la licence seule ne rend pas publiable une analyse rejetée', () => {
  const root = preparePages();
  try {
    addReviewedRealFixture(root);
    assert.throws(() => preparePages({ root }), /Évaluation de publication manquante ou refusée/);
  } finally {
    rmSync(root, { recursive: true });
  }
});

test('la préparation refuse un segment modifié après la validation', () => {
  const root = preparePages();
  try {
    const file = path.join(root, 'demo/matches/soccertrack-m7/chunks/00000.json');
    writeFileSync(file, readFileSync(file, 'utf8').replace('"time":0.0', '"time":0.1'));
    assert.throws(() => preparePages({ root }), /Octets d’analyse différents du manifeste/);
  } finally {
    rmSync(root, { recursive: true });
  }
});

test('un clip privé non déclaré dans un export ou dans demo ne rejoint jamais le site préparé', () => {
  const root = preparePages();
  let output;
  try {
    const bundle = 'demo/matches/soccertrack-m7';
    writeFileSync(path.join(root, 'demo/private-broadcast.mp4'), 'private');
    writeFileSync(path.join(root, bundle, 'private-broadcast.mp4'), 'private');
    output = preparePages({ root });
    assert.equal(listFiles(output).some((file) => file.includes('private-broadcast')), false);
    const manifestPath = path.join(root, bundle, 'manifest.json');
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
    manifest.files['private-broadcast.mp4'] = { file: 'private-broadcast.mp4', bytes: 7,
      sha256: createHash('sha256').update('private').digest('hex') };
    writeFileSync(manifestPath, JSON.stringify(manifest));
    assert.throws(() => preparePages({ root }), /Manifeste différent de la version évaluée/);
    const registerPath = path.join(root, 'demo/media-licenses.json');
    const register = JSON.parse(readFileSync(registerPath, 'utf8'));
    register.matches['soccertrack-m7'].publication.manifestSha256 = createHash('sha256').update(readFileSync(manifestPath)).digest('hex');
    writeFileSync(registerPath, JSON.stringify(register));
    assert.throws(() => preparePages({ root }), /Média non approuvé/);
  } finally {
    if (output) rmSync(output, { recursive: true });
    rmSync(root, { recursive: true });
  }
});

test('le site préparé résout chaque import relatif et chaque cible des cartes d\'import en lui-même', () => {
  const output = preparePages();
  try {
    const missing = [];
    const base = new URL('https://pages.example.test/footballsimulator/');
    const expectedMap = {
      three: `./${THREE_RUNTIME}/three.mjs`,
      'three/webgpu': `./${THREE_RUNTIME}/three.mjs`,
      'three/tsl': `./${THREE_RUNTIME}/three.tsl.mjs`,
      'three/addons/controls/OrbitControls.js': `./${THREE_RUNTIME}/addons/controls/OrbitControls.mjs`,
      'three/addons/': `./${THREE_RUNTIME}/addons/`,
    };
    for (const page of ['index.html', 'visualizer.html']) {
      const html = readFileSync(path.join(output, page), 'utf8');
      const map = JSON.parse(/<script type="importmap">([\s\S]*?)<\/script>/.exec(html)[1]).imports;
      assert.deepEqual(map, expectedMap, page);
      for (const [specifier, target] of Object.entries(map)) {
        const url = new URL(target, new URL(page, base));
        if (url.origin !== base.origin || !url.pathname.startsWith(base.pathname) ||
            !existsSync(path.join(output, url.pathname.slice(base.pathname.length)))) missing.push(`${page} : ${specifier} → ${target}`);
      }
      for (const [, src] of html.matchAll(/<script[^>]+src="([^"]+)"/g)) {
        if (!existsSync(path.join(output, src))) missing.push(`${page} : ${src}`);
      }
    }
    const modules = listFiles(output).filter((file) => file.endsWith('.mjs'));
    assert.ok(modules.length >= 40, `${modules.length} modules`);
    for (const module of modules) {
      for (const specifier of importsOf(readFileSync(path.join(output, module), 'utf8'))) {
        if (specifier.startsWith('.') && !existsSync(path.join(output, path.dirname(module), specifier))) {
          missing.push(`${module} : ${specifier}`);
        } else if (!specifier.startsWith('.') && !Object.hasOwn(expectedMap, specifier)) {
          missing.push(`${module} : ${specifier}`);
        }
      }
    }
    assert.deepEqual(missing, []);
  } finally {
    rmSync(output, { recursive: true });
  }
});

test('Pages livre uniquement les modules Three.js énumérés et refuse les octets modifiés', () => {
  const root = preparePages();
  let output;
  try {
    const excluded = [`${THREE_RUNTIME}/archive.tgz`, `${THREE_RUNTIME}/three.legacy.mjs`, `${WEBGL_VENDOR}/old.js`,
      path.join('src', 'confidentiel.json'), path.join('src', '.venv', 'module.mjs'),
      path.join('assets', 'weights.onnx'), path.join('tests', 'fixture.mjs')];
    for (const file of excluded) {
      const target = path.join(root, file);
      mkdirSync(path.dirname(target), { recursive: true });
      writeFileSync(target, 'private');
    }
    output = preparePages({ root });
    for (const file of excluded) assert.equal(existsSync(path.join(output, file)), false, file);

    writeFileSync(path.join(root, THREE_RUNTIME, 'three.mjs'), 'modified');
    const refused = path.join(root, 'refused');
    assert.throws(() => preparePages({ output: refused, root }), /Octets Three\.js WebGPU différents du manifeste/);
    assert.equal(existsSync(refused), false);
  } finally {
    if (output) rmSync(output, { recursive: true });
    rmSync(root, { recursive: true });
  }
});
