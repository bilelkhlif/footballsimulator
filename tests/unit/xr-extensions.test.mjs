/**
 * Régression des extensions WebXR : toutes les observations sont simulées ici.
 * Ce fichier ne valide aucune fonction sur un téléphone réel.
 * Assistance à l'implémentation : voir ATTRIBUTION.md (§4).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ArSession } from '../../src/ar/xr-session.mjs';
import {
  isAdvancedXrRequested, extendXrSessionInit, XrExtensionMonitor,
} from '../../src/ar/xr-extensions.mjs';

/**
 * Options d'AR simulées pour tests sans dispositif réel.
 * @responsable Assistant ChatGPT (OpenAI), sous consigne de Bilel Khlif
 * @date 2026-12-04
 * @role Tests unitaires — construction des options WebXR
 */
const base = () => ({
  requiredFeatures: ['local-floor', 'webgpu'],
  optionalFeatures: ['hit-test', 'anchors', 'dom-overlay'],
  domOverlay: { root: {} },
});

test('le mode normal conserve strictement les options WebXR historiques', () => {
  const settings = base();
  assert.equal(isAdvancedXrRequested('?diagnostics'), false);
  assert.equal(isAdvancedXrRequested('?xr-advanced&diagnostics'), true);
  assert.equal(extendXrSessionInit(settings, false), settings);
  assert.equal(settings.depthSensing, undefined);
  assert.deepEqual(settings.optionalFeatures, ['hit-test', 'anchors', 'dom-overlay']);
});

test('seules les fonctions cochées sont facultatives et la profondeur CPU a sa configuration', () => {
  const settings = base();
  const advanced = extendXrSessionInit(settings, { features: ['light-estimation', 'depth-sensing', 'unknown'] });
  assert.deepEqual(advanced.requiredFeatures, ['local-floor', 'webgpu']);
  assert.deepEqual(advanced.optionalFeatures, [...settings.optionalFeatures, 'light-estimation', 'depth-sensing']);
  assert.deepEqual(advanced.depthSensing.usagePreference, ['cpu-optimized']);
  assert.deepEqual(advanced.depthSensing.dataFormatPreference, ['float32', 'luminance-alpha']);
  assert.equal(advanced.trackedImages, undefined);
  assert.deepEqual(settings.optionalFeatures, ['hit-test', 'anchors', 'dom-overlay']);
  assert.equal(extendXrSessionInit(settings, { features: [] }), settings);
  assert.equal(extendXrSessionInit(settings, { marker: { feature: 'marker-tracking' } }), settings);
  for (const feature of ['marker-tracking', 'image-tracking']) {
    const descriptor = { image: {}, widthInMeters: 0.15 };
    const tracked = extendXrSessionInit(settings, { marker: { feature, descriptor } });
    assert.deepEqual(tracked.optionalFeatures, [...settings.optionalFeatures, feature]);
    assert.deepEqual(tracked.trackedImages, [descriptor]);
    assert.equal(tracked.depthSensing, undefined);
  }
});

test('ArSession ne demande les extensions que sur opt-in explicite', async () => {
  let requested = null;
  const session = {
    renderState: { layers: [{}] },
    enabledFeatures: ['local-floor', 'webgpu'],
    async requestReferenceSpace() { return { type: 'local-floor' }; },
    async end() {},
  };
  const xr = {
    async isSessionSupported() { return true; },
    async requestSession(mode, init) { assert.equal(mode, 'immersive-ar'); requested = init; return session; },
  };
  const renderer = { xr: {
    setReferenceSpaceType() {},
    async setSession() {},
    setReferenceSpace() {},
    addEventListener() {},
    removeEventListener() {},
  } };
  const ar = new ArSession({ renderer, xr, hasGpuBinding: () => true });
  assert.equal(await ar.start({ features: ['light-estimation', 'depth-sensing'] }), session);
  assert.ok(requested.optionalFeatures.includes('light-estimation'));
  assert.ok(!requested.optionalFeatures.includes('plane-detection'));
  assert.ok(requested.optionalFeatures.includes('depth-sensing'));
  assert.ok(!requested.requiredFeatures.includes('depth-sensing'));
  assert.ok(!requested.optionalFeatures.includes('image-tracking'));
});

test('une fonction autorisée mais non observée n’est jamais déclarée active', () => {
  const monitor = new XrExtensionMonitor({ advanced: true, emulated: true });
  const features = ['plane-detection', 'depth-sensing'];
  monitor.start({ session: { inputSources: [] }, features, requestedFeatures: features });
  const planes = monitor.report().find((r) => r.feature === 'plane-detection');
  const depth = monitor.report().find((r) => r.feature === 'depth-sensing');
  const image = monitor.report().find((r) => r.feature === 'marker-tracking');
  assert.equal(planes.granted, true);
  assert.equal(planes.observed, false);
  assert.equal(depth.observed, false);
  assert.equal(monitor.report({ source: 'hit-test' }).find((r) => r.feature === 'plane-detection').observed, false);
  assert.match(image.status, /non demandé/);
  assert.match(monitor.summary(), /ÉMULATION IWER/);
  monitor.stop();
  assert.match(monitor.summary(), /Session non ouverte/);
});

test('l’état Hit Test et la création d’une ancre viennent de la pose réellement utilisée', () => {
  const monitor = new XrExtensionMonitor();
  const features = ['hit-test', 'anchors'];
  monitor.start({ session: {}, features, requestedFeatures: features });
  const placement = { source: 'hit-test', pitchReady: true, anchored: true };
  const report = monitor.report(placement);
  assert.match(report.find((r) => r.feature === 'hit-test').status, /terrain posé/);
  assert.match(report.find((r) => r.feature === 'anchors').status, /ancre créée/);
  assert.equal(monitor.report({ ...placement, source: 'plane-detection' }).find((r) => r.feature === 'hit-test').observed, false);
});

test('les observations demandent un plan, un maillage ou une pose de main, pas une méthode présente', () => {
  const monitor = new XrExtensionMonitor({ advanced: true });
  const joint = {};
  const session = { inputSources: [{ hand: new Map([['index-finger-tip', joint]]) }, {}] };
  const features = ['plane-detection', 'mesh-detection', 'hand-tracking'];
  monitor.start({ session, referenceSpace: {}, features, requestedFeatures: features });
  const plane = { orientation: 'horizontal' };
  monitor.update(0, {
    detectedPlanes: new Set([plane]), detectedMeshes: new Set(),
    getJointPose: () => ({ transform: { position: { x: 0, y: 0, z: 0 } } }),
  });
  const report = Object.fromEntries(monitor.report().map((r) => [r.feature, r]));
  assert.ok(report['plane-detection'].observed);
  assert.deepEqual(monitor.planes, [plane]);
  assert.equal(report['mesh-detection'].observed, false);
  assert.match(report['mesh-detection'].status, /0 maillage/);
  assert.ok(report['hand-tracking'].observed);
  assert.match(report['hand-tracking'].status, /pincement natif/);
  monitor.update(16, { get detectedPlanes() { throw Error('périmé'); }, detectedMeshes: new Set([{}]) });
  assert.deepEqual(monitor.planes, []);
  assert.equal(monitor.report().find((r) => r.feature === 'hand-tracking').observed, false);
});

test('les estimations de lumière modifient temporairement la scène puis sont restaurées', async () => {
  const ambient = { isHemisphereLight: true, intensity: 2.2 };
  const sun = { isDirectionalLight: true, intensity: 1.6 };
  const monitor = new XrExtensionMonitor({ advanced: true, scene: { children: [ambient, sun] } });
  const session = { requestLightProbe: async () => ({ probeSpace: {} }) };
  monitor.start({ session, features: ['light-estimation'], requestedFeatures: ['light-estimation'] });
  await Promise.resolve();
  await Promise.resolve();
  monitor.update(10, { getViewerPose: () => ({}), getLightEstimate: () => ({ primaryLightIntensity: { x: 5, y: 5, z: 5 } }) });
  assert.equal(monitor.report().find((r) => r.feature === 'light-estimation').status, 'actif (lumière adaptée)');
  assert.notEqual(ambient.intensity, 2.2);
  assert.notEqual(sun.intensity, 1.6);
  monitor.stop();
  assert.equal(ambient.intensity, 2.2);
  assert.equal(sun.intensity, 1.6);
});

test('une sonde résolue après la sortie AR ne modifie jamais la scène', async () => {
  let resolveProbe;
  const ambient = { isHemisphereLight: true, intensity: 2.2 };
  const monitor = new XrExtensionMonitor({ advanced: true, scene: { children: [ambient] } });
  const session = { requestLightProbe: () => new Promise((resolve) => { resolveProbe = resolve; }) };
  monitor.start({ session, features: ['light-estimation'], requestedFeatures: ['light-estimation'] });
  monitor.stop();
  resolveProbe({});
  await Promise.resolve();
  await Promise.resolve();
  monitor.update(0, { getLightEstimate: () => ({ primaryLightIntensity: { x: 9, y: 9, z: 9 } }) });
  assert.equal(ambient.intensity, 2.2);
  assert.equal(monitor.report().find((r) => r.feature === 'light-estimation').granted, false);
});

test('une mesure CPU est observée sans supposer que le navigateur expose les accords', () => {
  const monitor = new XrExtensionMonitor({ advanced: true });
  const session = {};
  const view = {};
  monitor.start({ session, grantsKnown: false, requestedFeatures: ['depth-sensing'] });
  const depth = () => monitor.report().find(({ feature }) => feature === 'depth-sensing');
  monitor.update(10, {
    getViewerPose: () => ({ views: [view] }),
    getDepthInformation(passedView) {
      assert.equal(passedView, view);
      return { width: 160, height: 90, getDepthInMeters(x, y) { return x === 0.5 && y === 0.5 ? 1.1 : 0; } };
    },
  });
  assert.equal(depth().granted, null);
  assert.equal(depth().observed, true);
  assert.match(depth().status, /1.10 m, occlusion inactive/);
  monitor.update(500, { getViewerPose: () => ({ views: [view] }), getDepthInformation() { throw Error('indisponible'); } });
  assert.equal(depth().observed, false);
});

test('lumière HDR bornée et lissée, restaurée si les mesures se périment ou le suivi disparaît', async () => {
  const light = { isDirectionalLight: true, intensity: 2 };
  const session = Object.assign(new EventTarget(), { requestLightProbe: async () => ({}), visibilityState: 'visible' });
  const monitor = new XrExtensionMonitor({ advanced: true, scene: { children: [light] } });
  const requestedFeatures = ['light-estimation'];
  monitor.start({ session, requestedFeatures, features: requestedFeatures });
  await Promise.resolve();
  const bright = { getViewerPose: () => ({}), getLightEstimate: () => ({ primaryLightIntensity: { x: 1e300, y: 1e300, z: 1e300 } }) };
  monitor.update(10, bright);
  assert.ok(light.intensity > 2 && light.intensity < 2.05);
  for (let time = 26; time < 600; time += 16) monitor.update(time, bright);
  assert.ok(light.intensity < 2.7);
  monitor.update(650, { getViewerPose: () => ({}), getLightEstimate: () => null });
  assert.ok(light.intensity > 2);
  monitor.update(1400, { getViewerPose: () => ({}), getLightEstimate: () => null });
  assert.equal(light.intensity, 2);
  monitor.update(1420, bright);
  assert.notEqual(light.intensity, 2);
  monitor.update(1436, { getViewerPose: () => null });
  assert.equal(light.intensity, 2);
  monitor.update(1452, bright);
  assert.notEqual(light.intensity, 2);
  session.visibilityState = 'hidden';
  session.dispatchEvent(new Event('visibilitychange'));
  assert.equal(light.intensity, 2);
});

test('la requête immersive part dans le clic et un refus expérimental ne relance aucune session', async () => {
  let duringClick = false;
  const requests = [];
  const session = { enabledFeatures: [], async requestReferenceSpace() { return {}; }, async end() {} };
  const xr = {
    isSessionSupported: () => new Promise(() => {}),
    requestSession(_mode, init) {
      assert.equal(duringClick, true);
      requests.push(init);
      return requests.length === 1 ? Promise.reject(new DOMException('Refus', 'NotAllowedError')) : Promise.resolve(session);
    },
  };
  const renderer = { xr: { setReferenceSpaceType() {}, async setSession() {}, setReferenceSpace() {}, addEventListener() {} } };
  const ar = new ArSession({ renderer, xr, hasGpuBinding: () => true });
  duringClick = true;
  const denied = ar.start({ features: ['plane-detection'] });
  duringClick = false;
  assert.equal(await denied, null);
  assert.equal(requests.length, 1);
  duringClick = true;
  const standard = ar.start();
  duringClick = false;
  assert.equal(await standard, session);
  assert.deepEqual(requests[1], { requiredFeatures: ['local-floor', 'webgpu'], optionalFeatures: ['hit-test', 'anchors'] });
});

test('le mode normal n’exécute aucune sonde lumineuse supplémentaire', () => {
  let calls = 0;
  const monitor = new XrExtensionMonitor({ advanced: false });
  monitor.start({ session: { requestLightProbe() { calls++; } }, features: ['light-estimation'] });
  monitor.update(10, { getLightEstimate() { throw new Error('ne doit pas être appelé'); } });
  assert.equal(calls, 0);
});

