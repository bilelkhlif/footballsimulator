/**
 * Teste la distribution Three.js WebGPU du paquet Pages sous /footballsimulator/.
 * Exécution : node tests/three-webgpu-distribution.mjs [dossier-prepare-pages]
 * Assistance à l'implémentation : voir ATTRIBUTION.md (§4).
 */
import assert from 'node:assert/strict';
import { access, readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { runCoachingWorkflowTests } from './coaching-workflow-tests.mjs';
import { installGpuProof, pitchPixels, runIwerWebGpuProof } from './iwer-webgpu-poc.mjs';
import { preparePages } from './prepare-pages.mjs';
import { REPO_ROOT, startServer } from './serve.mjs';
import { testPublicReferenceGallery } from './visualizer-real-demo-tests.mjs';
import { FIXTURE_ID, installFrameReader, mockAnalysisApi, seekToFrame } from './visualizer-tests.mjs';
import { clickUi, installAimTools } from './workspace-test-helpers.mjs';

const vendorPath = 'vendor/three-r187-webgpu/';
/** Ancien dossier de three.js (historique), retiré du dépôt. */
const stockPath = ['src', 'vendor', 'three-r187', ''].join('/');
const mainEntry = 'three.mjs';
const tslEntry = 'three.tsl.mjs';
const controlsEntry = 'addons/controls/OrbitControls.mjs';
const entries = {
  three: mainEntry,
  'three/webgpu': mainEntry,
  'three/tsl': tslEntry,
  'three/addons/controls/OrbitControls.js': controlsEntry,
};

/**
 * Vérifie les cartes d'import de production livrées sans réécrire les pages.
 * @responsable Bilel Khlif
 * @date 2026-11-30
 * @role Tests navigateur — vérification du véritable paquet Pages
 */
async function assertProductionImportMaps(root) {
  await assert.rejects(access(path.join(root, stockPath)), { code: 'ENOENT' }, 'L’ancienne distribution ne doit pas être livrée.');
  for (const name of ['index.html', 'visualizer.html']) {
    const html = await readFile(path.join(root, name), 'utf8');
    assert.equal(html, await readFile(path.join(REPO_ROOT, name), 'utf8'), name);
    const maps = [...html.matchAll(/(<script type="importmap">)([\s\S]*?)(<\/script>)/g)];
    assert.equal(maps.length, 1, `Carte d'import unique attendue dans ${name}`);
    const { imports } = JSON.parse(maps[0][2]);
    for (const [name, entry] of Object.entries(entries)) {
      assert.equal(imports[name], `./${vendorPath}${entry}`, name);
    }
    assert.equal(imports['three/addons/'], `./${vendorPath}addons/`);
  }
}

/**
 * Contrôle les requêtes de modules, les erreurs navigateur et les preuves de rendu.
 * @responsable Bilel Khlif
 * @date 2026-11-30
 * @role Tests navigateur — instrumentation réseau et graphique
 */
function watchPage(page, url) {
  const base = new URL(url);
  const unexpected = [];
  const errors = [];
  const responses = new Map();
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  page.on('request', (request) => {
    const requested = new URL(request.url());
    if (!/^https?:$/.test(requested.protocol)) return;
    if (requested.origin !== base.origin || !requested.pathname.startsWith(base.pathname)
      || requested.pathname.startsWith(`${base.pathname}${stockPath}`)) unexpected.push(request.url());
  });
  page.on('response', (response) => {
    const requested = new URL(response.url());
    const prefix = `${base.pathname}${vendorPath}`;
    if (requested.origin === base.origin && requested.pathname.startsWith(prefix)) {
      responses.set(requested.pathname.slice(prefix.length), [response.status(), response.headers()['content-type']]);
    }
  });
  return async (expected) => {
    assert.deepEqual(unexpected, [], 'Requêtes vers un CDN ou vers l’ancienne distribution Three.js');
    assert.deepEqual(errors, [], 'Erreurs JavaScript ou de console');
    for (const file of expected) assert.ok(responses.has(file), `Module de production non chargé : ${file}`);
    for (const [file, [status, mime]] of responses) {
      assert.equal(status, 200, file);
      assert.match(mime, /^text\/javascript\b/i, file);
    }
    const gpu = await page.evaluate(async () => {
      const { attempts, xrLayerAttempts, gpuErrors, canvasSubmissions } = window.__iwerGpuProof;
      const scene = window.__footballSimulator ?? window.__matchVisualizer.overlay;
      const three = await import('three');
      const { OrbitControls } = await import('three/addons/controls/OrbitControls.js');
      const sameLibrary = three === await import('three/webgpu') && scene.renderer instanceof three.Renderer
        && scene.renderer.backend instanceof three.WebGPUBackend && scene.controls instanceof OrbitControls;
      return { attempts, xrLayerAttempts, gpuErrors, canvasSubmissions, sameLibrary };
    });
    assert.deepEqual(gpu.attempts, [], 'Tentatives de contexte WebGL');
    assert.deepEqual(gpu.xrLayerAttempts, [], 'Tentatives de couche XR WebGL');
    assert.deepEqual(gpu.gpuErrors, [], 'Erreurs WebGPU');
    assert.ok(gpu.sameLibrary, 'Le moteur et les contrôles utilisent la même distribution Three.js');
    assert.ok(gpu.canvasSubmissions >= 3, `${gpu.canvasSubmissions} soumissions au canvas WebGPU`);
    return { submissions: gpu.canvasSubmissions, modules: responses.size };
  };
}

/**
 * Vérifie le terrain du tableau tactique, ses maillages instanciés et le redimensionnement.
 * @responsable Bilel Khlif
 * @date 2026-11-30
 * @role Tests navigateur — rendu WebGPU du tableau tactique
 */
async function testCoaching(page, url) {
  await page.goto(`${url}?debug`);
  await page.waitForFunction(() => document.body.classList.contains('is-ready')
    && window.__iwerGpuProof.canvasSubmissions >= 3);
  const before = await page.evaluate(() => {
    const { renderer, scene } = window.__footballSimulator;
    const canvas = renderer.domElement;
    const instancedPlayers = ['blue', 'red'].every((team) => scene.getObjectByName(`player-meshes-${team}`).children
      .some((mesh) => mesh.isInstancedMesh && mesh.count === 11));
    return {
      backend: renderer.backend.isWebGPUBackend, context: renderer.getContext() instanceof GPUCanvasContext,
      instancedPlayers, width: canvas.width, submissions: window.__iwerGpuProof.canvasSubmissions,
    };
  });
  assert.ok(before.backend && before.context && before.instancedPlayers, JSON.stringify(before));
  const green = await pitchPixels(page);
  assert.ok(green > 100, `${green} échantillons verts du terrain`);
  await page.setViewportSize({ width: 1100, height: 720 });
  await page.waitForFunction(({ width, submissions }) => {
    const canvas = window.__footballSimulator.renderer.domElement;
    return canvas.width !== width && window.__iwerGpuProof.canvasSubmissions > submissions + 2;
  }, before);
  return `${green} échantillons verts, deux équipes instanciées, rendu redimensionné`;
}

/**
 * Exerce la lecture de la vidéo de test, son terrain 3D et son interaction OrbitControls.
 * @responsable Bilel Khlif
 * @date 2026-11-30
 * @role Tests navigateur — vidéo synchronisée et rendu WebGPU du visualiseur
 */
async function testVisualizer(page, url) {
  await mockAnalysisApi(page);
  await page.addInitScript(installFrameReader);
  await page.goto(`${url}visualizer.html?analyse=${FIXTURE_ID}`);
  await page.waitForFunction(() => {
    const state = window.__matchVisualizer?.snapshot();
    const video = document.getElementById('match-video');
    return state?.webgpu && state.overlay?.placed === 3 && video?.readyState >= 2
      && window.__iwerGpuProof.canvasSubmissions >= 3;
  });
  await page.evaluate(async () => {
    const video = document.getElementById('match-video');
    await video.play();
  });
  await page.waitForFunction(() => {
    const state = window.__matchVisualizer.snapshot();
    return state.currentTime >= 0.45 && state.overlay?.placed === 3
      && Math.abs(state.sampleTime - state.currentTime) < 0.16;
  });
  await page.evaluate(() => document.getElementById('match-video').pause());
  const frame = 31;
  const seek = await seekToFrame(page, frame);
  const trackedPlayer = seek.objects.find(({ id }) => id === 7);
  assert.equal(seek.displayedFrame, frame);
  assert.equal(seek.overlay?.placed, 3);
  assert.ok(trackedPlayer);
  assert.equal((trackedPlayer.box[0] - 20) / 2, frame, 'Position du joueur synchronisée avec la vidéo visible');
  const green = await pitchPixels(page, '#pitch-view canvas');
  assert.ok(green > 100, `${green} échantillons verts du terrain du visualiseur`);
  const view = await page.evaluate(() => {
    const { renderer, controls } = window.__matchVisualizer.overlay;
    const { x, y, width, height } = renderer.domElement.getBoundingClientRect();
    return { x: x + width / 2, y: y + height / 2, azimuth: controls.getAzimuthalAngle() };
  });
  await page.mouse.move(view.x, view.y);
  await page.mouse.down();
  await page.mouse.move(view.x + 40, view.y, { steps: 6 });
  await page.mouse.up();
  await page.waitForFunction((before) => Math.abs(window.__matchVisualizer.overlay.controls.getAzimuthalAngle() - before) > 0.15,
    view.azimuth);
  return `${green} échantillons verts, lecture et déplacement synchronisés, OrbitControls actif`;
}

/**
 * Rejoue la pose ancrée et mesure les ressources libérées après cinq sessions WebGPU.
 * @responsable Bilel Khlif
 * @date 2026-11-30
 * @role Tests navigateur — réentrées AR du paquet Pages
 */
async function testIwer(page, url) {
  await runIwerWebGpuProof(page, url);
  const samples = [];
  for (let cycle = 0; cycle < 5; cycle += 1) {
    const prior = await page.evaluate(() => window.__iwerGpuProof.submissions);
    await clickUi(page, '#enter-ar');
    await page.waitForFunction((previous) => {
      const app = window.__footballSimulator;
      const session = app.renderer.xr.getSession();
      return document.body.dataset.xr === 'active' && app.placement?.state === 'surface'
        && session?.renderState.layers?.length === 1 && !session.renderState.baseLayer
        && window.__iwerGpuProof.submissions >= previous + 3;
    }, prior, { timeout: 15000 });
    const canvas = await page.locator('#scene-container canvas').boundingBox();
    assert.ok(canvas, `Canvas AR du cycle ${cycle + 1}`);
    await page.mouse.click(canvas.x + canvas.width / 2, canvas.y + canvas.height * 0.475);
    await page.waitForFunction(() => window.__footballSimulator.placement?.state === 'placed'
      && window.__footballSimulator.placement.anchored, null, { timeout: 15000 });
    await clickUi(page, '#exit-ar');
    await page.waitForFunction(() => {
      const { renderer, placement, tacticalInput, controls } = window.__footballSimulator;
      return document.body.dataset.xr === 'inactive' && !renderer.xr.isPresenting && renderer.xr.getSession() === null
        && !placement && !tacticalInput && controls.enabled;
    }, null, { timeout: 15000 });
    const canvasSubmissions = await page.evaluate(() => window.__iwerGpuProof.canvasSubmissions);
    await page.waitForFunction((previous) => window.__iwerGpuProof.canvasSubmissions >= previous + 2,
      canvasSubmissions, { timeout: 15000 });
    samples.push(await page.evaluate(() => {
      const { renderer } = window.__footballSimulator;
      const { geometries, textures, renderTargets, uniformBuffers } = renderer.info.memory;
      const contexts = new Set(Object.values(renderer._renderContexts._renderContexts));
      const renderObjects = [...renderer._objects._renderObjects];
      return { geometries, textures, renderTargets, uniformBuffers, renderObjects: renderObjects.length,
        retiredContextObjects: renderObjects.filter((object) => !contexts.has(object.context)).length };
    }));
  }
  assert.ok(samples.every(({ retiredContextObjects }) => retiredContextObjects === 0),
    `Objets liés à des contextes retirés après les sorties : ${JSON.stringify(samples)}`);
  for (const [resource, initial] of Object.entries(samples[0])) {
    assert.ok(Number.isInteger(initial) && samples.every((sample) => sample[resource] <= initial),
      `Ressources ${resource} après les sorties : ${JSON.stringify(samples)}`);
  }
  return `cinq cycles AR ancrés, ressources GPU après chaque sortie ${JSON.stringify(samples)}`;
}

/**
 * Lance un scénario dans un nouveau contexte de navigateur et valide ses mesures.
 * @responsable Bilel Khlif
 * @date 2026-11-30
 * @role Tests navigateur — configuration du contexte de recette
 */
async function verifyScenario(browser, url, name, run, expected) {
  // Les scénarios GPU observent directement le trafic du paquet. La recette PWA couvre son cache.
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' });
  try {
    await context.addInitScript(installGpuProof);
    await context.addInitScript(installAimTools);
    const page = await context.newPage();
    page.setDefaultTimeout(20000);
    const verify = watchPage(page, url);
    const detail = await run(page, url).catch(async (error) => {
      await verify(expected).catch((diagnostic) => console.error(`${name} — ${diagnostic.stack}`));
      throw error;
    });
    const { submissions, modules } = await verify(expected);
    console.log(`PASS ${name} — ${submissions} soumissions au canvas, ${modules} modules Three.js locaux${detail ? `, ${detail}` : ''}`);
  } finally {
    await context.close();
  }
}

const packagePath = process.argv[2];
const root = packagePath ? path.resolve(packagePath) : preparePages();
let browser;
let server;
try {
  await assertProductionImportMaps(root);
  server = await startServer({ root, basePath: '/footballsimulator/' });
  browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL ?? 'chrome', headless: true, args: ['--enable-unsafe-webgpu'] });
  await verifyScenario(browser, server.url, 'Coaching WebGPU', testCoaching, [mainEntry, tslEntry, controlsEntry]);
  await verifyScenario(browser, server.url, 'Visualiseur WebGPU', testVisualizer, [mainEntry, controlsEntry]);
  await verifyScenario(browser, server.url, 'IWER WebGPU', testIwer, [mainEntry, tslEntry, controlsEntry]);

  const workflow = [];
  const directBrowser = { newContext: (options) => browser.newContext({ ...options, serviceWorkers: 'block' }) };
  await testPublicReferenceGallery(directBrowser, server.url, (name, status, detail) => {
    assert.equal(status, 'ok', `${name} — ${detail}`);
    console.log(`PASS ${name} — ${detail}`);
  }, { packaged: true });
  await runCoachingWorkflowTests(directBrowser, server.url, (name, status, detail) => {
    workflow.push({ name, status, detail });
    console.log(`${status === 'ok' ? 'PASS' : status} ${name} — ${detail ?? ''}`);
  });
  assert.equal(workflow.length, 2);
  assert.ok(workflow.every(({ status }) => status === 'ok'), JSON.stringify(workflow));
  console.log('PASS aucun accès CDN, contexte WebGL, couche XR WebGL ni erreur de validation WebGPU');
} finally {
  try {
    await browser?.close();
  } finally {
    try {
      await server?.close();
    } finally {
      if (!packagePath) await rm(root, { recursive: true, force: true, maxRetries: 5 });
    }
  }
}
