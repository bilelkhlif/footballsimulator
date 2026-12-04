/**
 * Régression des extensions WebXR : toutes les observations sont simulées ici.
 * Ce fichier ne valide aucune fonction sur un téléphone réel.
 * Assistance à l'implémentation : voir ATTRIBUTION.md (§4).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ArSession } from '../../src/ar/xr-session.mjs';
import { computeShellVersion } from '../shell-version.mjs';
import {
  XR_ADVANCED_FEATURES, isAdvancedXrRequested, extendXrSessionInit, XrExtensionMonitor,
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

test('l’opt-in ajoute des fonctionnalités non obligatoires et une profondeur CPU', () => {
  const settings = base();
  const advanced = extendXrSessionInit(settings, true);
  assert.deepEqual(advanced.requiredFeatures, ['local-floor', 'webgpu']);
  assert.deepEqual(advanced.optionalFeatures, [...settings.optionalFeatures, ...XR_ADVANCED_FEATURES]);
  assert.deepEqual(advanced.depthSensing.usagePreference, ['cpu-optimized']);
  assert.deepEqual(advanced.depthSensing.dataFormatPreference, ['luminance-alpha', 'float32']);
  assert.ok(!advanced.optionalFeatures.includes('image-tracking'), 'pas de suivi image sans trackedImages');
  assert.deepEqual(settings.optionalFeatures, ['hit-test', 'anchors', 'dom-overlay']);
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
  const ar = new ArSession({ renderer, xr, hasGpuBinding: () => true, advancedFeatures: true });
  assert.equal(await ar.start(), session);
  assert.ok(requested.optionalFeatures.includes('light-estimation'));
  assert.ok(requested.optionalFeatures.includes('plane-detection'));
  assert.ok(requested.optionalFeatures.includes('depth-sensing'));
  assert.ok(!requested.requiredFeatures.includes('depth-sensing'));
  assert.ok(!requested.optionalFeatures.includes('image-tracking'));
});

test('une fonction autorisée mais non observée n’est jamais déclarée active', () => {
  const monitor = new XrExtensionMonitor({ advanced: true, emulated: true });
  monitor.start({ session: { inputSources: [] }, features: ['plane-detection', 'depth-sensing'] });
  const planes = monitor.report().find((r) => r.feature === 'plane-detection');
  const depth = monitor.report().find((r) => r.feature === 'depth-sensing');
  const image = monitor.report().find((r) => r.feature === 'image-tracking');
  assert.equal(planes.granted, true);
  assert.equal(planes.status, 'accordé, pas encore vérifié');
  assert.equal(depth.status, 'accordé, occlusion non implémentée');
  assert.match(image.status, /non demandé/);
  assert.match(monitor.summary(), /ÉMULATION IWER/);
  monitor.stop();
  assert.match(monitor.summary(), /Session non ouverte/);
});

test('les plans et les maillages observés affichent un compte, pas une promesse d’occlusion', () => {
  const monitor = new XrExtensionMonitor({ advanced: true });
  const session = { inputSources: [{ hand: {} }, {}] };
  monitor.start({ session, features: ['plane-detection', 'mesh-detection', 'hand-tracking'] });
  monitor.update(0, { detectedPlanes: new Set([{}]), detectedMeshes: new Set() });
  const report = Object.fromEntries(monitor.report().map((r) => [r.feature, r]));
  assert.match(report['plane-detection'].status, /1 plans/);
  assert.match(report['mesh-detection'].status, /0 maillages/);
  assert.match(report['hand-tracking'].status, /1 mains suivies/);
  assert.match(report['hand-tracking'].status, /gestes non implémentés/);
});

test('les estimations de lumière modifient temporairement la scène puis sont restaurées', async () => {
  const ambient = { isHemisphereLight: true, intensity: 2.2 };
  const sun = { isDirectionalLight: true, intensity: 1.6 };
  const monitor = new XrExtensionMonitor({ advanced: true, scene: { children: [ambient, sun] } });
  const session = { requestLightProbe: async () => ({ probeSpace: {} }) };
  monitor.start({ session, features: ['light-estimation'] });
  await Promise.resolve();
  await Promise.resolve();
  monitor.update(10, { getLightEstimate: () => ({ primaryLightIntensity: { x: 5, y: 5, z: 5 } }) });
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
  monitor.start({ session, features: ['light-estimation'] });
  monitor.stop();
  resolveProbe({});
  await Promise.resolve();
  await Promise.resolve();
  monitor.update(0, { getLightEstimate: () => ({ primaryLightIntensity: { x: 9, y: 9, z: 9 } }) });
  assert.equal(ambient.intensity, 2.2);
  assert.equal(monitor.report().find((r) => r.feature === 'light-estimation').granted, false);
});

test('le mode normal n’exécute aucune sonde lumineuse supplémentaire', () => {
  let calls = 0;
  const monitor = new XrExtensionMonitor({ advanced: false });
  monitor.start({ session: { requestLightProbe() { calls++; } }, features: ['light-estimation'] });
  monitor.update(10, { getLightEstimate() { throw new Error('ne doit pas être appelé'); } });
  assert.equal(calls, 0);
});

// Diagnostic provisoire : le job CI calcule l'empreinte sur le paquet complet.
test('CI : affiche l’empreinte PWA à figer après modification de APP_SHELL', () => {
  console.log('XR_SHELL_VERSION_TO_COMMIT=' + computeShellVersion());
});
