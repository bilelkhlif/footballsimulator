/**
 * Exerce les commandes de pose du paquet Pages dans IWER, sur un vrai GPU WebGPU.
 * Le plan, le repère et l'estimation lumineuse sont des fixtures synthétiques : cette recette
 * mesure l'intégration de l'application et ne valide aucun capteur ni appareil natif.
 * Assistance à l'implémentation : voir ATTRIBUTION.md (§4).
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { installGpuProof } from './iwer-webgpu-poc.mjs';
import { startServer } from './serve.mjs';
import { clickUi } from './workspace-test-helpers.mjs';

/**
 * Ajoute uniquement les lectures spatiales facultatives à la session IWER du test.
 * @responsable Bilel Khlif
 * @date 2026-12-05
 * @role Tests navigateur — données spatiales synthétiques
 */
function installSpatialFixture() {
  const app = window.__footballSimulator;
  window.__iwerGpuProof.watchBinding(window.XRGPUBinding.prototype);
  app.xrDevice.position.set(0, 1.4, 0);
  app.xrDevice.quaternion.set(-Math.sin(Math.PI / 8), 0, 0, Math.cos(Math.PI / 8));

  const light = app.scene.children.find((object) => object.isDirectionalLight);
  const fixture = window.__spatialFixture = {
    tracking: 'tracked', markerX: 0.25, ended: false, request: null, light, baseLight: light.intensity,
  };
  const planeSpace = {};
  const imageSpace = {};
  const plane = Object.freeze({
    planeSpace,
    orientation: 'horizontal',
    semanticLabel: 'table',
    lastChangedTime: performance.now(),
    polygon: Object.freeze([[-.65, -.65], [.65, -.65], [.65, .65], [-.65, .65]]
      .map(([x, z]) => new DOMPointReadOnly(x, 0, z))),
  });
  const planes = new Set([plane]);
  const syntheticFeatures = new Set(['plane-detection', 'marker-tracking', 'image-tracking', 'light-estimation']);
  const sessions = new WeakMap();
  const frameProto = window.XRFrame.prototype;
  const getPose = frameProto.getPose;
  const existingPlanes = Object.getOwnPropertyDescriptor(frameProto, 'detectedPlanes');
  Object.defineProperty(frameProto, 'detectedPlanes', {
    configurable: true,
    get() {
      return sessions.get(this.session)?.planes ? planes : existingPlanes?.get?.call(this);
    },
  });
  frameProto.getPose = function syntheticPose(space, baseSpace) {
    const enabled = sessions.get(this.session);
    if (space === planeSpace && enabled?.planes) {
      return { transform: new XRRigidTransform({ x: 0, y: 0.68, z: -0.72 }), emulatedPosition: false };
    }
    if (space === imageSpace && enabled?.marker) {
      // Quaternion complet : le XRRigidTransform d'IWER ne complète pas y et z comme un navigateur.
      const rotation = enabled.marker === 'image-tracking' ? undefined : { x: -Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 };
      return { transform: new XRRigidTransform({ x: fixture.markerX, y: 0.68, z: -0.9 }, rotation), emulatedPosition: false };
    }
    return getPose.call(this, space, baseSpace);
  };
  frameProto.getImageTrackingResults = function syntheticMarkerResults() {
    return sessions.get(this.session)?.marker && fixture.tracking !== 'lost'
      ? Object.freeze([{ index: 0, imageSpace, measuredWidthInMeters: 0.15, trackingState: fixture.tracking }]) : [];
  };
  frameProto.getLightEstimate = function syntheticLightEstimate() {
    return sessions.get(this.session)?.light ? { primaryLightIntensity: { x: 8, y: 8, z: 8 } } : null;
  };

  const xr = navigator.xr;
  const requestSession = xr.requestSession.bind(xr);
  xr.requestSession = async (mode, init) => {
    const requested = init.optionalFeatures.filter((feature) => syntheticFeatures.has(feature));
    const descriptor = init.trackedImages?.[0];
    const { trackedImages, ...ordinary } = init;
    ordinary.optionalFeatures = init.optionalFeatures.filter((feature) => !syntheticFeatures.has(feature));
    const session = await requestSession(mode, ordinary);
    fixture.request = {
      requested,
      descriptors: trackedImages?.length,
      bitmap: descriptor?.image instanceof ImageBitmap && descriptor.image.width > 0 && descriptor.image.height > 0,
      width: descriptor?.widthInMeters,
      required: init.requiredFeatures,
    };
    const marker = requested.find((feature) => ['marker-tracking', 'image-tracking'].includes(feature));
    const lightEnabled = requested.includes('light-estimation');
    sessions.set(session, { planes: requested.includes('plane-detection'), marker, light: lightEnabled });
    Object.defineProperty(session, 'enabledFeatures', {
      value: Object.freeze([...session.enabledFeatures, ...requested]),
    });
    if (marker) session.getImageTrackability = async () => ['trackable'];
    if (lightEnabled) session.requestLightProbe = async () => ({});
    session.addEventListener('end', () => { fixture.ended = true; sessions.delete(session); }, { once: true });
    return session;
  };
}

/**
 * Vérifie la pose, la perte du repère et le retour à la scène 3D dans le paquet servi.
 * @responsable Bilel Khlif
 * @date 2026-12-05
 * @role Tests navigateur — parcours spatial opt-in sur IWER
 */
async function exercise(page, url) {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  const options = { timeout: 20000 };
  await page.goto(`${url}?iwer&debug&xr-advanced`);
  await page.waitForFunction(() => document.body.classList.contains('is-ready')
    && document.querySelector('#xr-status')?.dataset.state === 'emulated'
    && window.__iwerGpuProof.canvasSubmissions >= 2, null, options);
  await page.evaluate(installSpatialFixture);
  const details = page.locator('#diagnostics .xr-diagnostics > summary');
  const select = page.locator('#xr-placement-source');
  await details.click();
  await page.locator('[data-xr-feature="plane-detection"]').check();
  await page.locator('[data-xr-feature="light-estimation"]').check();
  await page.locator('#xr-marker-option').check();
  await page.waitForFunction(() => document.getElementById('xr-marker-status').textContent.includes('Repère chargé'), null, options);
  await clickUi(page, '#enter-ar');
  await page.waitForFunction(() => window.__footballSimulator.placement?.source === 'hit-test'
    && window.__iwerGpuProof.submissions >= 3 && window.__iwerGpuProof.attachment?.projectionLayer, null, options);
  const request = await page.evaluate(() => window.__spatialFixture.request);
  assert.deepEqual(request.required, ['local-floor', 'webgpu']);
  assert.equal(request.requested.length, 3);
  assert.ok(request.requested.includes('plane-detection'));
  assert.ok(request.requested.includes('light-estimation'));
  assert.ok(request.requested.some((feature) => ['marker-tracking', 'image-tracking'].includes(feature)));
  assert.equal(request.descriptors, 1);
  assert.equal(request.bitmap, true);
  assert.equal(request.width, 0.15);
  await page.waitForFunction(() => {
    const { light, baseLight } = window.__spatialFixture;
    return light.intensity > baseLight * 1.1 && light.intensity <= baseLight * 1.35;
  }, null, options);

  // L'interface reste ouverte et sa sélection fournit le plan au vrai moteur de pose.
  await select.selectOption('plane-1');
  await page.waitForFunction(() => window.__footballSimulator.placement?.source === 'plane-detection', null, options);
  await details.click();
  const canvas = await page.locator('#scene-container canvas').boundingBox();
  assert.ok(canvas);
  await page.mouse.click(canvas.x + canvas.width / 2, canvas.y + canvas.height * 0.475);
  await page.waitForFunction(() => {
    const { pitchGroup, placement } = window.__footballSimulator;
    return placement?.source === 'plane-detection' && placement.anchored && pitchGroup.visible
      && Math.abs(pitchGroup.position.y - 0.688) < 0.003;
  }, null, options);

  await details.click();
  await select.selectOption('marker-tracking');
  await page.waitForFunction(() => {
    const { pitchGroup, placement } = window.__footballSimulator;
    return placement?.source === 'marker-tracking' && placement.pitchReady && !placement.anchored
      && pitchGroup.visible && Math.abs(pitchGroup.position.x - 0.25) < 0.003;
  }, null, options);
  await page.evaluate(() => { window.__spatialFixture.tracking = 'emulated'; });
  await page.waitForFunction(() => {
    const { pitchGroup, placement } = window.__footballSimulator;
    return placement?.markerMode && placement.source === null && !placement.pitchReady && !pitchGroup.visible;
  }, null, options);
  await page.evaluate(() => {
    window.__spatialFixture.tracking = 'lost';
    window.__spatialFixture.markerX = -0.1;
  });
  await page.waitForFunction(() => window.__footballSimulator.xrExtensionMonitor.report()
    .some(({ feature, status }) => feature === 'marker-tracking' && status.includes('perdu')), null, options);
  await page.evaluate(() => { window.__spatialFixture.tracking = 'tracked'; });
  await page.waitForFunction(() => {
    const { pitchGroup, placement } = window.__footballSimulator;
    return placement?.source === 'marker-tracking' && pitchGroup.visible && Math.abs(pitchGroup.position.x + 0.1) < 0.003;
  }, null, options);
  if (process.env.XR_SPATIAL_SCREENSHOT) await page.screenshot({ path: process.env.XR_SPATIAL_SCREENSHOT });

  const rendered = await page.evaluate(() => {
    const proof = window.__iwerGpuProof;
    return {
      xrSubmissions: proof.submissions, canvasSubmissions: proof.canvasSubmissions, projection: proof.attachment.projectionLayer,
      light: window.__spatialFixture.light.intensity, baseLight: window.__spatialFixture.baseLight,
    };
  });
  await clickUi(page, '#exit-ar');
  await page.waitForFunction((canvasSubmissions) => {
    const { renderer, placement, tacticalInput, controls, xrExtensionMonitor } = window.__footballSimulator;
    const proof = window.__iwerGpuProof;
    const fixture = window.__spatialFixture;
    return fixture.ended && fixture.light.intensity === fixture.baseLight && !renderer.xr.isPresenting && renderer.xr.getSession() === null
      && !placement && !tacticalInput && controls.enabled && xrExtensionMonitor.planes.length === 0
      && proof.canvasSubmissions >= canvasSubmissions + 2;
  }, rendered.canvasSubmissions, options);
  const afterExit = await page.evaluate(() => {
    const proof = window.__iwerGpuProof;
    return [proof.submissions, proof.canvasSubmissions];
  });
  await page.waitForFunction((previous) => window.__iwerGpuProof.canvasSubmissions >= previous + 2, afterExit[1], options);
  const cleanup = await page.evaluate(() => {
    const proof = window.__iwerGpuProof;
    return [proof.attempts, proof.xrLayerAttempts, proof.gpuErrors, proof.submissions];
  });
  assert.deepEqual(errors, []);
  assert.deepEqual(cleanup, [[], [], [], afterExit[0]]);
  assert.ok(rendered.xrSubmissions >= 3 && rendered.canvasSubmissions >= 2 && rendered.projection);
  console.log(`PASS IWER et WebGPU, entrées synthétiques : plan ancré, repère perdu/retrouvé, lumière ${rendered.baseLight} → ${rendered.light.toFixed(2)} → ${rendered.baseLight} (${rendered.xrSubmissions} soumissions XR)`);
}

const packageDirectory = process.argv[2];
if (!packageDirectory) throw new Error('Usage : node tests/webxr-spatial-fixture-browser.mjs <paquet-pages>');
const server = await startServer({ root: resolve(packageDirectory), basePath: '/footballsimulator/' });
let browser;
try {
  browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL ?? 'chrome', headless: true, args: ['--enable-unsafe-webgpu'] });
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' });
  await context.addInitScript(installGpuProof);
  const page = await context.newPage();
  await exercise(page, server.url);
} finally {
  await browser?.close();
  await server.close();
}
