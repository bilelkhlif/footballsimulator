/**
 * Tests unitaires de src/renderer/webgpu.mjs (sprint 3) : rendu WebGPU sans repli WebGL.
 *
 * Node.js n'a ni WebGPU ni document : c'est justement la situation d'un navigateur sans WebGPU.
 * Un canvas minimal suffit pour construire le moteur de rendu ; son initialisation doit alors
 * échouer, sans basculer sur un autre moteur ni demander de contexte WebGL au canvas.
 *
 * Assistance à l'implémentation : voir ATTRIBUTION.md (§4).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import {
  assertWebGpuBackend, createWebGpuRenderer, describeAdapter, hasWebGpuApi, WebGpuOnlyRenderer,
  WebGpuUnavailableError, WEBGPU_ERROR_REASONS,
} from '../../src/renderer/webgpu.mjs';

/**
 * Canvas minimal, pour que three.js puisse construire un moteur de rendu sous Node.js.
 * @responsable Bilel Khlif
 * @date 2026-11-14
 * @role Tests unitaires (src/renderer/webgpu.mjs) — doublure
 */
function createFakeCanvas() {
  return { style: {}, width: 300, height: 150, getContext: () => null, addEventListener() {}, removeEventListener() {}, setAttribute() {} };
}
globalThis.document ??= { createElementNS: createFakeCanvas, createElement: createFakeCanvas };
globalThis.self ??= globalThis;

test('détection de l\'API : navigator.gpu présent ou absent', () => {
  assert.equal(hasWebGpuApi({ gpu: {} }), true);
  assert.equal(hasWebGpuApi({}), false);
  assert.equal(hasWebGpuApi(undefined), false);
});

test('sans navigator.gpu : erreur « no-api », avant même de créer le moteur de rendu', async () => {
  // Sous Node.js, navigator existe mais n'a pas de gpu, comme un navigateur sans WebGPU.
  await assert.rejects(createWebGpuRenderer(), (error) => {
    assert.ok(error instanceof WebGpuUnavailableError);
    assert.equal(error.reason, WEBGPU_ERROR_REASONS.NO_API);
    return true;
  });
});

test('notre moteur de rendu n\'a que le backend WebGPU et aucun mécanisme de repli', () => {
  const renderer = new WebGpuOnlyRenderer({ antialias: true, alpha: true });

  assert.ok(renderer.backend instanceof THREE.WebGPUBackend);
  assert.equal(renderer.backend.isWebGPUBackend, true);
  assert.notEqual(renderer.backend.isWebGLBackend, true);
  assert.equal('_getFallback' in renderer, false, 'la distribution n\'a plus de fonction de repli');
  assert.equal(renderer.isWebGPURenderer, true);
  assert.equal(renderer.library.constructor.name, 'StandardNodeLibrary', 'matériaux classiques traduits en WGSL');
});

test('WebGPU inutilisable : aucun contexte WebGL n\'est demandé au canvas', async () => {
  const requested = [];
  const canvas = { ...createFakeCanvas(), getContext: (type) => { requested.push(type); return null; } };
  const renderer = new WebGpuOnlyRenderer({ canvas, antialias: true, alpha: true });

  await assert.rejects(renderer.init());

  assert.deepEqual(requested.filter((type) => /webgl/i.test(type)), []);
});

test('la distribution three.js n\'exporte ni backend ni moteur de rendu WebGL', () => {
  const exported = Object.keys(THREE).filter((name) => /WebGL|GLSLNode/.test(name));
  // Convention d'axes de la bibliothèque de mathématiques : une constante, pas un moteur de rendu.
  assert.deepEqual(exported, ['WebGLCoordinateSystem']);
  assert.equal(typeof THREE.WebGLCoordinateSystem, 'number');
});

test('la distribution refuse forceWebGL avec une erreur explicite', () => {
  assert.throws(() => new THREE.WebGPURenderer({ canvas: createFakeCanvas(), forceWebGL: true }), /requires WebGPU/);
});

test('une fonction de repli fournie au moteur est ignorée, y compris par WebGPURenderer de la distribution', async () => {
  for (const Engine of [WebGpuOnlyRenderer, THREE.WebGPURenderer]) {
    const requested = [];
    let fallbacks = 0;
    const canvas = { ...createFakeCanvas(), getContext: (type) => { requested.push(type); return null; } };
    const renderer = new Engine({ canvas, getFallback: () => { fallbacks += 1; return new THREE.WebGPUBackend(); } });

    await assert.rejects(renderer.init());

    assert.equal(fallbacks, 0, Engine.name);
    assert.equal(renderer.backend.isWebGPUBackend, true, Engine.name);
    assert.deepEqual(requested.filter((type) => /webgl/i.test(type)), [], Engine.name);
  }
});

test('WebGPU inutilisable : l\'initialisation échoue, et le moteur reste en WebGPU (pas de bascule WebGL)', async () => {
  const renderer = new WebGpuOnlyRenderer({ antialias: true, alpha: true });
  renderer.xr.enabled = true;

  await assert.rejects(renderer.init());

  assert.equal(renderer.backend.isWebGPUBackend, true);
  assert.notEqual(renderer.backend.isWebGLBackend, true);
});

test('garde-fou : un moteur de rendu qui ne tourne pas sur WebGPU est refusé', () => {
  assert.doesNotThrow(() => assertWebGpuBackend({ backend: { isWebGPUBackend: true } }));
  assert.throws(() => assertWebGpuBackend({ backend: { isWebGLBackend: true } }), (error) => {
    assert.ok(error instanceof WebGpuUnavailableError);
    assert.equal(error.reason, WEBGPU_ERROR_REASONS.WRONG_BACKEND);
    return true;
  });
  assert.throws(() => assertWebGpuBackend(null), WebGpuUnavailableError);
});

test('badge : description courte du processeur graphique', () => {
  assert.equal(describeAdapter({ vendor: 'nvidia', architecture: 'ampere' }), 'nvidia ampere');
  assert.equal(describeAdapter({ vendor: 'arm', architecture: '' }), 'arm');
  assert.equal(describeAdapter({ vendor: '', architecture: '', description: 'Mali-G57 MC2' }), 'Mali-G57 MC2');
  assert.equal(describeAdapter(undefined), 'GPU');
});
