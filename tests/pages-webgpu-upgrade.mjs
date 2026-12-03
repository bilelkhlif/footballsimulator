/**
 * Recette PWA du paquet Pages sous /footballsimulator/.
 * Exécution : node tests/pages-webgpu-upgrade.mjs [dossier-prepare-pages]
 * Assistance à l'implémentation : voir ATTRIBUTION.md (§4).
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { installGpuProof, runIwerWebGpuProof } from './iwer-webgpu-poc.mjs';
import { preparePages } from './prepare-pages.mjs';
import { startServer } from './serve.mjs';
import { readAppShell, readShellVersion, REPO_ROOT } from './shell-version.mjs';
import { clickUi, installAimTools } from './workspace-test-helpers.mjs';

/** Versions déjà installées qui doivent passer à celle-ci, sur la même portée. */
const previousVersions = [
  ['fe3bb239d267d4dc6304b67a0b60b50444f7e201', 'installation Three.js historique', true],
  ['f1ca360ed19e844fea2e31cc334e2cd656c9327a', 'version WebGPU à galerie synthétique', false],
  ['25d0807702ccca281be34c2c6dd6982672530f11', 'version avec joueurs animés et galerie synthétique', false],
  ['64100bcb6bd70928d7cba0d36b264361582aa2ed', 'première galerie SoccerTrack', false],
  ['5f76ab1bb0147a735f6f9f506ad95ccdd4782cb6', 'galerie SoccerTrack à deux matchs', false],
  ['513204eef33b3faec4d95482a85820ec58d40f34', 'version publique avant la recette de soutenance', false],
];
/** Ancien dossier de three.js (historique), retiré du dépôt : il ne doit plus rester en cache. */
const stockDirectory = ['src', 'vendor', 'three-r187', ''].join('/');
const currentDirectory = 'vendor/three-r187-webgpu/';
const oldThree = `./${stockDirectory}build/three.webgpu.js`;
const newThree = `./${currentDirectory}three.mjs`;
const iwerModule = 'src/vendor/iwer-webgpu/iwer.mjs';

/**
 * Lit un fichier d'une version précédente depuis son commit, sans modifier le dépôt.
 * @responsable Bilel Khlif
 * @date 2026-11-30
 * @role Tests navigateur — fichiers historiques de la migration PWA
 */
function readPrevious(commit, file) {
  return execFileSync('git', ['show', `${commit}:${file}`], { cwd: REPO_ROOT, maxBuffer: 16 * 1024 * 1024 });
}

/**
 * Installe dans un dossier temporaire les pages, le Service Worker et toute la coquille d'une version
 * précédente, tels qu'ils étaient dans son commit.
 * @returns {Promise<string[]>} fichiers de l'ancienne coquille absents du paquet actuel
 * @responsable Bilel Khlif
 * @date 2026-11-30
 * @role Tests navigateur — version précédente fidèle de la migration PWA
 */
async function writePrevious(commit, directory, root) {
  for (const file of ['sw.mjs', 'visualizer.html', 'demo/index.json']) {
    await writeFile(path.join(directory, file), readPrevious(commit, file));
  }
  const shell = readAppShell(directory).filter((entry) => entry !== './').map((entry) => entry.slice(2));
  for (const file of shell) {
    const target = path.join(directory, file);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, readPrevious(commit, file));
  }
  return shell.filter((file) => !existsSync(path.join(root, file)));
}

/**
 * Vérifie les octets de chaque ressource de la coquille, dont les modules et les cartes d'import.
 * @responsable Bilel Khlif
 * @date 2026-11-30
 * @role Tests navigateur — intégrité atomique du cache de version
 */
async function assertShellCache(page, root, stockEntries = 0) {
  const version = readShellVersion(root);
  assert.match(version, /^[0-9a-f]{16}$/);
  const entries = readAppShell(root);
  const expected = await Promise.all(entries.map(async (entry) => {
    const file = entry === './' ? 'index.html' : entry.slice(2);
    const bytes = await readFile(path.join(root, file));
    return [entry, createHash('sha256').update(bytes).digest('hex')];
  }));
  const name = `football-simulator-${version}`;
  const state = await page.evaluate(async ({ name, entries, stockDirectory }) => {
    const names = (await caches.keys()).filter((key) => key.startsWith('football-simulator-'));
    if (!names.includes(name)) return { names, digests: [], stock: [] };
    const cache = await caches.open(name);
    const digests = await Promise.all(entries.map(async (entry) => {
      const response = await cache.match(new URL(entry, document.baseURI));
      if (!response || response.status !== 200) return null;
      const digest = await crypto.subtle.digest('SHA-256', await response.arrayBuffer());
      return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
    }));
    const prefix = new URL(stockDirectory, document.baseURI).href;
    const stock = (await cache.keys()).filter((request) => request.url.startsWith(prefix)).map((request) => request.url);
    return { names, digests, stock };
  }, { name, entries, stockDirectory });
  assert.deepEqual(state.names, [name], 'Un seul cache applicatif de version');
  for (const [index, [entry, sha]] of expected.entries()) assert.equal(state.digests[index], sha, entry);
  assert.equal(state.stock.length, stockEntries, `Anciens modules three.js en cache : ${state.stock.join(', ') || 'aucun'}`);
  return { name, count: entries.length };
}

/**
 * Démarre une page avec les sondes GPU actives et les Service Workers autorisés.
 * @responsable Bilel Khlif
 * @date 2026-11-30
 * @role Tests navigateur — configuration de la recette d'installation
 */
async function proofContext(browser) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await context.addInitScript(installGpuProof);
  await context.addInitScript(installAimTools);
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  return { context, page };
}

/**
 * Attend un rendu réel et un Service Worker actif dans le sous-chemin Pages.
 * @responsable Bilel Khlif
 * @date 2026-11-30
 * @role Tests navigateur — identification de la version réellement exécutée
 */
async function assertCoachingReady(page, url, entry) {
  await page.waitForFunction(() => document.body.classList.contains('is-ready')
    && navigator.serviceWorker.controller?.state === 'activated' && window.__iwerGpuProof.canvasSubmissions >= 3,
  null, { timeout: 30000 });
  const state = await page.evaluate(async () => ({
    imports: JSON.parse(document.querySelector('script[type="importmap"]').textContent).imports,
    context: window.__footballSimulator.renderer.getContext() instanceof GPUCanvasContext,
    scope: (await navigator.serviceWorker.getRegistration())?.scope,
    attempts: window.__iwerGpuProof.attempts,
    layerAttempts: window.__iwerGpuProof.xrLayerAttempts,
    errors: window.__iwerGpuProof.gpuErrors,
  }));
  assert.equal(state.imports.three, entry);
  assert.equal(state.imports['three/webgpu'], entry);
  assert.equal(state.scope, url);
  assert.equal(state.context, true);
  assert.deepEqual(state.attempts, []);
  assert.deepEqual(state.layerAttempts, []);
  assert.deepEqual(state.errors, []);
}

/**
 * Exécute le parcours XR complet avec le premier chargement d'IWER effectué hors ligne.
 * @responsable Bilel Khlif
 * @date 2026-11-30
 * @role Tests navigateur — fonctionnement WebGPU et IWER depuis la coquille
 */
async function assertOfflineIwer(context, page, url) {
  const localRuntime = new URL(iwerModule, url).href;
  const responses = [];
  page.on('response', (response) => {
    if (response.url() === localRuntime) responses.push({ status: response.status(), cached: response.fromServiceWorker() });
  });
  await context.setOffline(true);
  try {
    await runIwerWebGpuProof(page, url);
    assert.equal(await page.evaluate(() => navigator.onLine), false);
    assert.ok(responses.some(({ status, cached }) => status === 200 && cached),
      `Réponse IWER du Service Worker attendue : ${JSON.stringify(responses)}`);
  } finally {
    await context.setOffline(false);
  }
}

/**
 * Installe le vrai paquet via le Service Worker dans un profil neuf.
 * @responsable Bilel Khlif
 * @date 2026-11-30
 * @role Tests navigateur — installation PWA neuve et premier démarrage hors ligne
 */
async function testCleanInstall(browser, root) {
  const server = await startServer({ root, basePath: '/footballsimulator/' });
  try {
    const { context, page } = await proofContext(browser);
    try {
      await page.goto(`${server.url}?debug`);
      await assertCoachingReady(page, server.url, newThree);
      assert.equal(await page.locator('#update-notice').isHidden(), true, 'Première visite sans avis de mise à jour');
      const install = await assertShellCache(page, root);
      console.log(`PASS installation propre · ${install.name} · ${install.count} ressources exactes`);
      await assertOfflineIwer(context, page, server.url);
      console.log('PASS première ouverture IWER WebGPU hors ligne après installation neuve');
    } finally {
      await context.close();
    }
  } finally {
    await server.close();
  }
}

/**
 * Fait évoluer une copie temporaire d'une version précédente vers le vrai paquet Pages, sur la même portée.
 * @responsable Bilel Khlif
 * @date 2026-11-30
 * @role Tests navigateur — mise à jour d'un PWA avec ancien cache Three.js
 */
async function testUpgrade(browser, root, commit, label, usesOldThree) {
  const previous = await mkdtemp(path.join(os.tmpdir(), 'football-pages-upgrade-'));
  let server;
  try {
    await cp(root, previous, { recursive: true });
    const retired = await writePrevious(commit, previous, root);
    const stock = retired.filter((file) => file.startsWith(stockDirectory));
    assert.equal(stock.length > 0, usesOldThree, 'Dépendance aux anciens modules Three.js');
    const previousThree = usesOldThree ? oldThree : newThree;
    server = await startServer({ root: previous, basePath: '/footballsimulator/' });

    const { context, page } = await proofContext(browser);
    try {
      await page.goto(`${server.url}?debug`);
      await assertCoachingReady(page, server.url, previousThree);
      // La page d'origine doit être contrôlée avant l'écoute de controllerchange.
      await page.reload();
      await assertCoachingReady(page, server.url, previousThree);
      const prior = await assertShellCache(page, previous, stock.length);
      const staleVisualizer = await page.evaluate(async (cacheName) => {
        const address = new URL('visualizer.html', document.baseURI);
        await fetch(address);
        return (await (await caches.open(cacheName)).match(address))?.text();
      }, prior.name);
      assert.equal(staleVisualizer, readPrevious(commit, 'visualizer.html').toString('utf8'), 'Ancienne carte du visualiseur en cache');
      const oldCatalog = await page.evaluate(async () => (await fetch(new URL('demo/index.json', document.baseURI))).text());
      assert.equal(oldCatalog, readPrevious(commit, 'demo/index.json').toString('utf8'));
      console.log(`PASS ancienne installation (${label}) · ${prior.name} · ${prior.count} ressources exactes, ${retired.length} retirées ensuite`);

      for (const file of retired) await rm(path.join(previous, file));
      await cp(root, previous, { recursive: true });
      await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
      await page.locator('#update-notice:not([hidden])').waitFor({ timeout: 30000 });
      // controllerchange peut arriver pendant activate, avant la fin du nettoyage des caches.
      await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated', null, { timeout: 30000 });
      await Promise.all([page.waitForNavigation({ waitUntil: 'domcontentloaded' }), clickUi(page, '#reload-app')]);
      await assertCoachingReady(page, server.url, newThree);
      const active = await assertShellCache(page, root);
      assert.notEqual(active.name, prior.name);
      console.log(`PASS mise à jour (${label}) · avis et rechargement · ${prior.name} → ${active.name} · ${active.count} ressources exactes`);

      const visualizer = await page.evaluate(async () => (await fetch(new URL('visualizer.html', document.baseURI))).text());
      assert.equal(visualizer, await readFile(path.join(root, 'visualizer.html'), 'utf8'), 'Carte du visualiseur après mise à jour');
      const catalog = await page.evaluate(async () => (await fetch(new URL('demo/index.json', document.baseURI))).json());
      assert.deepEqual(catalog, JSON.parse(await readFile(path.join(root, 'demo/index.json'), 'utf8')));
      await assertOfflineIwer(context, page, server.url);
      console.log(`PASS première ouverture IWER WebGPU hors ligne après mise à jour (${label})`);
    } finally {
      await context.close();
    }
  } finally {
    try {
      await server?.close();
    } finally {
      await rm(previous, { recursive: true, force: true, maxRetries: 5 });
    }
  }
}

const packagePath = process.argv[2];
const root = packagePath ? path.resolve(packagePath) : preparePages();
let browser;
try {
  assert.ok(readAppShell(root).includes(`./${iwerModule}`), 'IWER doit être disponible sans première visite en ligne');
  browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL ?? 'chrome', headless: true, args: ['--enable-unsafe-webgpu'] });
  await testCleanInstall(browser, root);
  for (const [commit, label, usesOldThree] of previousVersions) await testUpgrade(browser, root, commit, label, usesOldThree);
} finally {
  try {
    await browser?.close();
  } finally {
    if (!packagePath) await rm(root, { recursive: true, force: true, maxRetries: 5 });
  }
}
