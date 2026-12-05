/**
 * Recette Chrome des options WebXR dans le paquet Pages servi sous /footballsimulator/.
 * Exécution : node tests/webxr-advanced-browser.mjs <dossier-prepare-pages>
 * XR_ADVANCED_SCREENSHOT permet d'enregistrer l'état du panneau IWER en PNG.
 * IWER émule les sessions. Un refus est injecté au point d'appel WebXR. Les soumissions
 * WebGPU sont réelles et la recette ne certifie aucune extension sur téléphone. Après une vraie
 * perte du processus GPU, la page rechargée doit retrouver le rendu WebGPU et une session AR.
 * Assistance à l'implémentation : voir ATTRIBUTION.md (§4).
 */
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { installGpuProof, pitchPixels } from './iwer-webgpu-poc.mjs';
import { startServer } from './serve.mjs';
import { tapUi } from './workspace-test-helpers.mjs';

const STANDARD_REQUEST = {
  mode: 'immersive-ar',
  active: true,
  required: ['local-floor', 'webgpu'],
  optional: ['hit-test', 'anchors', 'dom-overlay'],
  overlay: 'overlay',
  depth: null,
  images: [],
};
const DETAILS = '#diagnostics details.xr-diagnostics';
const CAPABILITIES = '[data-field="xr-capabilities"]';
const LIGHT = '[data-xr-feature="light-estimation"]';
const DEPTH = '[data-xr-feature="depth-sensing"]';

/**
 * Ouvre la page de production sous IWER et observe les options données à l'API.
 * @param {import('playwright-core').Page} page
 * @param {string} url
 * @param {boolean} [advanced]
 * @responsable Bilel Khlif, avec assistance de Codex
 * @date 2026-12-05
 * @role Tests navigateur — négociation et activation utilisateur
 */
async function startPage(page, url, advanced = false) {
  await page.goto(`${url}?iwer&debug&diagnostics${advanced ? '&xr-advanced' : ''}`);
  await page.waitForFunction(() => document.body.classList.contains('is-ready')
    && document.getElementById('xr-status')?.dataset.state === 'emulated'
    && window.__iwerGpuProof.canvasSubmissions > 2, null, { timeout: 30000 });
  await page.evaluate((injectDenial) => {
    const proof = window.__iwerGpuProof;
    proof.watchBinding(window.XRGPUBinding.prototype);
    const angle = (-35 * Math.PI) / 360;
    window.__footballSimulator.xrDevice.quaternion.set(Math.sin(angle), 0, 0, Math.cos(angle));
    const request = navigator.xr.requestSession.bind(navigator.xr);
    const attempts = window.__xrOptionRequests = [];
    let rejectNext = injectDenial;
    navigator.xr.requestSession = (mode, init) => {
      const record = {
        mode, active: navigator.userActivation.isActive,
        required: [...init.requiredFeatures], optional: [...init.optionalFeatures],
        overlay: init.domOverlay?.root.id ?? null, depth: init.depthSensing ?? null,
        images: init.trackedImages?.map(({ image, widthInMeters }) => ({
          bitmap: image instanceof ImageBitmap, width: image.width, height: image.height, widthInMeters,
        })) ?? [],
      };
      attempts.push(record);
      if (rejectNext && (record.depth || record.images.length || record.optional.length > 3)) {
        rejectNext = false;
        return Promise.reject(new DOMException('Refus de séance injecté par le test.', 'NotAllowedError'));
      }
      return request(mode, init);
    };
  }, advanced);
}

/**
 * Attend une projection XR, des images actives et les soumissions de rendu correspondantes.
 * @param {import('playwright-core').Page} page
 * @param {string} selector
 * @returns {Promise<{features: string[], submissions: number}>}
 * @responsable Bilel Khlif, avec assistance de Codex
 * @date 2026-12-05
 * @role Tests navigateur — entrée et observation de la couche WebGPU
 */
async function enter(page, selector) {
  const previous = await page.evaluate(() => window.__iwerGpuProof.submissions);
  await tapUi(page, selector);
  await page.waitForFunction((before) => {
    const app = window.__footballSimulator;
    const proof = window.__iwerGpuProof;
    return document.body.dataset.xr === 'active' && app.placement?.state === 'surface'
      && app.renderer.xr.getSession()?.renderState.layers.length === 1
      && proof.attachment?.projectionLayer && proof.submissions >= before + 5;
  }, previous, { timeout: 15000 });
  return page.evaluate((before) => ({
    features: [...window.__footballSimulator.renderer.xr.getSession().enabledFeatures],
    submissions: window.__iwerGpuProof.submissions - before,
  }), previous);
}

/**
 * Vérifie la sortie d'AR, le nettoyage du terrain et la reprise du canvas standard.
 * @param {import('playwright-core').Page} page
 * @responsable Bilel Khlif, avec assistance de Codex
 * @date 2026-12-05
 * @role Tests navigateur — sortie et reprise WebGPU
 */
async function exit(page) {
  const previous = await page.evaluate(() => window.__iwerGpuProof.canvasSubmissions);
  await tapUi(page, '#exit-ar');
  await page.waitForFunction((before) => {
    const app = window.__footballSimulator;
    return document.body.dataset.xr === 'inactive' && !app.placement && !app.tacticalInput
      && !app.renderer.xr.getSession() && app.controls.enabled
      && window.__iwerGpuProof.canvasSubmissions > before + 2;
  }, previous, { timeout: 15000 });
  const errors = await page.evaluate(() => {
    const { attempts, xrLayerAttempts, gpuErrors } = window.__iwerGpuProof;
    return { attempts, xrLayerAttempts, gpuErrors };
  });
  assert.deepEqual(errors, { attempts: [], xrLayerAttempts: [], gpuErrors: [] });
}

/**
 * Vérifie l'expérience par défaut avant d'activer le mode expérimental.
 * @param {import('playwright-core').Page} page
 * @param {string} url
 * @responsable Bilel Khlif, avec assistance de Codex
 * @date 2026-12-05
 * @role Tests navigateur — indépendance de la session standard
 */
async function exerciseDefault(page, url) {
  await startPage(page, url);
  await page.locator(`${DETAILS} summary`).press('Enter');
  assert.equal(await page.locator('#xr-advanced-controls').isVisible(), false);
  const session = await enter(page, '#enter-ar');
  assert.deepEqual(await page.evaluate(() => window.__xrOptionRequests), [STANDARD_REQUEST]);
  assert.ok(session.features.includes('webgpu') && session.features.includes('hit-test'));
  await exit(page);
  console.log(`PASS IWER — session standard inchangée, ${session.submissions} soumissions XR WebGPU`);
}

/**
 * Vérifie le choix des extensions au clavier et au toucher, puis le repli par un nouveau geste.
 * @param {import('playwright-core').Page} page
 * @param {string} url
 * @responsable Bilel Khlif, avec assistance de Codex
 * @date 2026-12-05
 * @role Tests navigateur — choix des capacités et reprise après refus injecté
 */
async function exerciseOptions(page, url) {
  await startPage(page, url, true);
  const details = page.locator(DETAILS);
  const summary = details.locator('summary');
  const light = page.locator(LIGHT);
  const depth = page.locator(DEPTH);
  const marker = page.locator('#xr-marker-option');
  assert.equal(await details.evaluate((element) => element.open), false);
  await summary.press('Enter');
  await light.waitFor({ state: 'visible' });
  assert.equal(await page.locator('#xr-advanced-controls input:checked').count(), 0);
  await light.press('Space');
  await depth.tap();
  assert.equal(await light.isChecked(), true);
  assert.equal(await depth.isChecked(), true);

  const requested = {
    ...STANDARD_REQUEST,
    optional: [...STANDARD_REQUEST.optional, 'light-estimation', 'depth-sensing'],
    depth: { usagePreference: ['cpu-optimized'], dataFormatPreference: ['float32', 'luminance-alpha'] },
  };
  await tapUi(page, '#enter-ar');
  const retry = page.locator('#enter-ar-standard');
  await retry.waitFor({ state: 'visible' });
  assert.match(await page.locator('#ar-message').textContent(), /NotAllowedError.*AR standard/);
  assert.equal(await page.locator('body').getAttribute('data-xr'), 'inactive');
  assert.deepEqual(await page.evaluate(() => window.__xrOptionRequests), [requested]);
  const fallback = await enter(page, '#enter-ar-standard');
  assert.deepEqual(await page.evaluate(() => window.__xrOptionRequests), [requested, STANDARD_REQUEST]);
  await page.waitForFunction((selector) => document.querySelector(selector).textContent.includes('IWER'), CAPABILITIES);
  assert.match(await page.locator(CAPABILITIES).textContent(), /Light Estimation : non demandé/);
  await exit(page);
  console.log(`PASS IWER — refus injecté, deuxième geste actif en session standard (${fallback.submissions} soumissions XR WebGPU)`);

  await marker.tap();
  await page.waitForFunction(() => /Repère chargé/.test(document.getElementById('xr-marker-status').textContent));
  const experimental = await enter(page, '#enter-ar');
  const [,, actual] = await page.evaluate(() => window.__xrOptionRequests);
  const markerFeature = actual.optional.at(-1);
  assert.ok(['marker-tracking', 'image-tracking'].includes(markerFeature));
  assert.deepEqual({ ...actual, images: [] }, { ...requested, optional: [...requested.optional, markerFeature] });
  assert.equal(actual.images.length, 1);
  const [image] = actual.images;
  assert.equal(image.widthInMeters, 0.15);
  assert.ok(image.bitmap && image.width > 0 && image.height > 0, JSON.stringify(image));
  for (const feature of ['light-estimation', 'depth-sensing', markerFeature]) {
    assert.equal(experimental.features.includes(feature), false, `IWER a accordé ${feature}`);
  }
  await page.waitForFunction((selector) => /Depth Sensing : non accordé/.test(document.querySelector(selector).textContent), CAPABILITIES);
  const statuses = await page.locator(CAPABILITIES).textContent();
  assert.match(statuses, /^ÉMULATION IWER \(pas un essai natif\)/);
  assert.match(statuses, /Light Estimation : non accordé/);
  assert.match(statuses, /Suivi du repère : non accordé/);
  assert.match(statuses, /Plane Detection : non demandé/);
  assert.equal(await page.locator('#xr-placement-control').isVisible(), false);
  if (process.env.XR_ADVANCED_SCREENSHOT) {
    await page.locator(CAPABILITIES).scrollIntoViewIfNeeded();
    await page.screenshot({ path: process.env.XR_ADVANCED_SCREENSHOT });
  }

  await summary.tap();
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  assert.equal(await details.evaluate((element) => element.open), false);
  assert.equal(await page.locator('body').getAttribute('data-placement'), 'surface');
  const before = await pitchPixels(page);
  await page.touchscreen.tap(640, 380);
  await page.waitForFunction(() => window.__footballSimulator.placement?.anchored, null, { timeout: 15000 });
  const after = await pitchPixels(page);
  assert.ok(after > before + 100, `Pixels verts avant / après pose : ${before} / ${after}`);
  await exit(page);
  console.log(`PASS IWER — extensions absentes signalées, repère 15 cm préparé, pose Hit Test ancrée (${before} → ${after} pixels verts)`);
}

assert.ok(process.argv[2], 'Indiquer un dossier produit par tests/prepare-pages.mjs.');
const site = await startServer({ root: process.argv[2], basePath: '/footballsimulator/' });
let browser;
try {
  browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL ?? 'chrome', headless: true, args: ['--enable-unsafe-webgpu'] });
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: true });
  await context.addInitScript(installGpuProof);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (event) => { if (event.type() === 'error') errors.push(event.text()); });
  await exerciseDefault(page, site.url);
  await exerciseOptions(page, site.url);
  assert.deepEqual(errors, []);
  console.log('PASS paquet /footballsimulator/ — trois sorties, zéro contexte WebGL, couche XR WebGL ou erreur GPU');
  await enter(page, '#enter-ar');
  const cdp = await context.newCDPSession(page);
  await cdp.send('Browser.crashGpuProcess');
  await page.waitForFunction(() => {
    const app = window.__footballSimulator;
    return document.getElementById('loader').dataset.state === 'error'
      && !app.arSession.isActive && !app.placement && !app.tacticalInput
      && app.xrExtensionMonitor.report().every(({ observed, granted }) => !observed && !granted);
  }, null, { timeout: 15000 });
  assert.equal(await page.evaluate(() => window.__iwerGpuProof.attempts.length + window.__iwerGpuProof.xrLayerAttempts.length), 0);
  console.log('PASS IWER — perte réelle du processus GPU, session et observations XR libérées sans repli');

  // Le message demande de recharger : le nouveau processus GPU doit rendre la page utilisable.
  const errorsBeforeReload = errors.length;
  await startPage(page, site.url);
  const recovered = await enter(page, '#enter-ar');
  assert.deepEqual(await page.evaluate(() => window.__xrOptionRequests), [STANDARD_REQUEST]);
  await exit(page);
  assert.deepEqual(errors.slice(errorsBeforeReload), [], 'Erreurs après le rechargement');
  console.log(`PASS IWER — page rechargée après la perte du GPU : rendu WebGPU, session AR et sortie (${recovered.submissions} soumissions XR WebGPU)`);
} finally {
  await browser?.close();
  await site.close();
}
