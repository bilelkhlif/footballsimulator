/**
 * Contrôle de conformité (demande de l'enseignant : WebGPU uniquement) : le code écrit par l'équipe
 * ne contient aucun chemin de rendu WebGL, ni mode test, ni couche WebXR/WebGL, ni tampon WebGL, et
 * n'importe pas le moteur de three.js qui bascule seul sur WebGL.
 *
 * Portée : src/ hors src/vendor/, les pages HTML, les feuilles de style et le Service Worker. Les
 * bibliothèques tierces ont leur propre audit (tools/three-webgpu/, tools/iwer/) ; ici, on vérifie que
 * seules les distributions WebGPU sont dans le dépôt. Les commentaires ne sont pas lus : ils peuvent
 * dire que WebGL est absent.
 *
 * Assistance à l'implémentation : voir ATTRIBUTION.md (§4).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { trackedFiles } from '../navigation-check.mjs';

/** Racine du dépôt. */
const ROOT = new URL('../../', import.meta.url);

/** Pages et styles contrôlés avec les modules de src/. */
const PAGES_AND_STYLES = ['index.html', 'visualizer.html', 'visualiseur-hors-ligne.html', 'styles/app.css', 'styles/visualizer.css',
  'sw.mjs', 'sw.js'];

/** Ce qui ne doit plus apparaître dans le code de l'application. */
const FORBIDDEN = Object.freeze([
  ['contexte WebGL', /['"`](?:experimental-)?webgl2?['"`]|\bWebGL2?RenderingContext\b/i],
  ['moteur ou backend WebGL de three.js', /\bforceWebGL\b|\b(?:is)?WebGL(?:Renderer|Backend)\b/],
  ['moteur de three.js avec repli WebGL', /\bWebGPURenderer\b/],
  ['build WebGL de three.js', /\bthree\.module(?:\.min)?\.js\b/],
  ['couche ou liaison WebXR/WebGL', /\bXRWebGL\w+|\bmakeXRCompatible\b/],
  ['tampon WebGL', /\b(?:create|delete|bind|blit|check)Framebuffer\w*|\bframebuffer(?:Renderbuffer|Texture)\w*|\b(?:create|delete|bind)Renderbuffer\w*|\brenderbufferStorage\w*/],
  ['mode test WebGL', /webgl-test|WebGlTest|WEBGL_TEST|\bRENDER_MODES\b|\brenderMode\b|\brenderingApi\b|\blegacyRenderer\b/i],
]);

/**
 * Retire les commentaires d'un fichier JavaScript, HTML ou CSS. Le « // » d'une adresse (https://…)
 * n'en ouvre pas un : le code qui suit sur la ligne reste contrôlé.
 * @param {string} source
 * @returns {string}
 * @responsable Bilel Khlif
 * @date 2026-11-30
 * @role Tests unitaires (WebGPU uniquement) — outil de vérification
 */
function withoutComments(source) {
  return source.replace(/<!--[\s\S]*?-->/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1');
}

/**
 * Chemins WebGL trouvés dans un fichier, sous la forme « fichier : règle ».
 * @param {string} file
 * @param {string} source
 * @returns {string[]}
 * @responsable Bilel Khlif
 * @date 2026-11-30
 * @role Tests unitaires (WebGPU uniquement) — outil de vérification
 */
function webGlPaths(file, source) {
  const code = withoutComments(source);
  return FORBIDDEN.filter(([, pattern]) => pattern.test(code)).map(([rule]) => `${file} : ${rule}`);
}

/**
 * Fichiers de l'application, relatifs à la racine du dépôt.
 * @returns {string[]}
 * @responsable Bilel Khlif
 * @date 2026-11-30
 * @role Tests unitaires (WebGPU uniquement) — outil de vérification
 */
function applicationFiles() {
  const modules = readdirSync(new URL('src/', ROOT), { recursive: true })
    .map((name) => `src/${String(name).replaceAll('\\', '/')}`)
    .filter((file) => file.endsWith('.mjs') && !file.startsWith('src/vendor/'));
  return [...modules, ...PAGES_AND_STYLES];
}

test('le contrôle repère chaque chemin WebGL, et accepte WebGPU et les commentaires', () => {
  const samples = {
    'contexte WebGL': "canvas.getContext('webgl2');",
    'moteur ou backend WebGL de three.js': 'if (renderer.backend.isWebGLBackend) { }',
    'moteur de three.js avec repli WebGL': "import { WebGPURenderer } from 'three/webgpu';",
    'build WebGL de three.js': "import * as THREE from './build/three.module.js';",
    'couche ou liaison WebXR/WebGL': 'const layer = new XRWebGLLayer(session, gl);',
    'tampon WebGL': 'gl.blitFramebuffer(0, 0, 1, 1, 0, 0, 1, 1, 0, 0);',
    'mode test WebGL': "badge.dataset.state = 'webgl-test';",
  };
  assert.deepEqual(Object.keys(samples), FORBIDDEN.map(([rule]) => rule), 'un exemple par règle');
  for (const [rule, code] of Object.entries(samples)) {
    assert.ok(webGlPaths('exemple.mjs', code).includes(`exemple.mjs : ${rule}`), rule);
  }
  assert.deepEqual(webGlPaths('exemple.mjs', "new URLSearchParams(search).has('webgl');"), ['exemple.mjs : contexte WebGL']);
  assert.deepEqual(webGlPaths('exemple.mjs', "fetch('https://example.test'); const mode = { forceWebGL: true };"),
    ['exemple.mjs : moteur ou backend WebGL de three.js'], 'le // d\'une adresse n\'ouvre pas un commentaire');
  assert.deepEqual(webGlPaths('exemple.mjs', [
    "const context = canvas.getContext('webgpu');",
    '/* WebGPURenderer de three.js bascule seul sur WebGL : XRWebGLLayer, forceWebGL. */',
    'run(); // aucun repli, pas de WebGLRenderer',
  ].join('\n')), []);
});

test('aucun chemin de rendu WebGL dans le code de l\'application', () => {
  const files = applicationFiles();
  assert.ok(files.length >= 70 && files.includes('src/renderer/webgpu.mjs') && files.includes('src/ar/dev-xr-emulation.mjs'), `${files.length} fichiers`);
  assert.deepEqual(files.flatMap((file) => webGlPaths(file, readFileSync(new URL(file, ROOT), 'utf8'))), []);
});

test('seules les distributions WebGPU de three.js et d\'IWER sont dans le dépôt, et les cartes d\'import les désignent', () => {
  const vendors = new Set(trackedFiles().filter((file) => /^(?:src\/)?vendor\//.test(file))
    .map((file) => file.match(/^((?:src\/)?vendor\/[^/]+)\//)[1]));
  assert.deepEqual([...vendors].sort(), ['src/vendor/iwer-webgpu', 'vendor/three-r187-webgpu']);
  const legacy = trackedFiles().filter((file) => /(?:^|\/)(?:three\.module|three\.core|three\.webgpu|webgl-test-mode)[^/]*\.m?js$/.test(file));
  assert.deepEqual(legacy, [], 'ni copie d\'origine de three.js, ni mode test');
  for (const page of ['index.html', 'visualizer.html']) {
    const { imports } = JSON.parse(readFileSync(new URL(page, ROOT), 'utf8').match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]);
    assert.ok(Object.values(imports).every((target) => target.startsWith('./vendor/three-r187-webgpu/')), page);
  }
});

test('l\'AR exige local-floor et webgpu, et l\'application n\'a qu\'un seul constructeur de moteur de rendu', () => {
  const session = readFileSync(new URL('src/ar/xr-session.mjs', ROOT), 'utf8');
  assert.match(session, /requiredFeatures: \[REFERENCE_SPACE_TYPE, WEBGPU_FEATURE\]/);
  const builders = applicationFiles().filter((file) => /\bnew WebGPUBackend\(|\bextends Renderer\b/.test(withoutComments(readFileSync(new URL(file, ROOT), 'utf8'))));
  assert.deepEqual(builders, ['src/renderer/webgpu.mjs']);
});
