/**
 * Mesure le rendu de la version déployée (ou d'un paquet Pages servi localement).
 * Usage : node tests/benchmark-acceptance.mjs [URL de la racine du site]
 * CPU_SLOWDOWN=1 désactive le ralentissement. Aucune mesure sur téléphone n'est produite.
 * Assistance à l'implémentation : voir ATTRIBUTION.md.
 */
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { installGpuProof } from './iwer-webgpu-poc.mjs';
import { clickUi } from './workspace-test-helpers.mjs';

const VIEWPORT = { width: 1280, height: 800 };
const CPU_SLOWDOWN = Number(process.env.CPU_SLOWDOWN ?? 4);
const CYCLES = 5;

/**
 * Relève les ressources déclarées par three.js et l'état réel de la couche XR.
 * @responsable Bilel Khlif
 * @date 2026-12-03
 * @role Acceptation — ressources WebGPU
 */
function snapshotResources() {
  const { renderer, pitchGroup, placement, teamMeshes } = window.__footballSimulator;
  const { attempts, canvasSubmissions, gpuErrors, submissions, xrLayerAttempts, attachment } = window.__iwerGpuProof;
  // Ces deux champs décrivent le cache interne de la révision three.js r187 épinglée.
  const contexts = new Set(Object.values(renderer._renderContexts._renderContexts));
  const renderObjects = [...renderer._objects._renderObjects];
  return {
    memory: { ...renderer.info.memory },
    cache: { renderObjects: renderObjects.length,
      retiredContexts: renderObjects.filter((object) => !contexts.has(object.context)).length },
    anchored: Boolean(placement?.anchored),
    pitch: pitchGroup.position.toArray(),
    webgpu: renderer.backend.isWebGPUBackend,
    layers: renderer.xr.getSession()?.renderState.layers?.length ?? 0,
    projectionAttachment: attachment?.projectionLayer ?? false,
    canvasSubmissions,
    xrSubmissions: submissions,
    attempts: [...attempts], gpuErrors: [...gpuErrors], xrLayerAttempts: [...xrLayerAttempts],
    teams: teamMeshes.map(({ group }) => ({
      name: group.name,
      allocated: group.children.filter((mesh) => mesh.isInstancedMesh).length,
      capacities: group.children.filter((mesh) => mesh.isInstancedMesh && mesh.visible).map((mesh) => mesh.count),
    })),
  };
}

/**
 * Observe les rendus réellement appelés et leur temps CPU, sans modifier la scène.
 * @param {number} durationMs
 * @responsable Bilel Khlif
 * @date 2026-12-03
 * @role Acceptation — cadence sur PC
 */
async function measureRendering(durationMs) {
  const { renderer } = window.__footballSimulator;
  const render = renderer.render;
  const stamps = [];
  const cpu = [];
  const drawCalls = [];
  const triangles = [];
  renderer.render = function measuredRender(...args) {
    const start = performance.now();
    const result = render.apply(this, args);
    stamps.push(start);
    cpu.push(performance.now() - start);
    drawCalls.push(this.info.render.drawCalls);
    triangles.push(this.info.render.triangles);
    return result;
  };
  try {
    await new Promise((resolve) => setTimeout(resolve, durationMs));
  } finally {
    renderer.render = render;
  }
  const intervals = stamps.slice(1).map((stamp, index) => stamp - stamps[index]);
  const elapsed = (stamps.at(-1) - stamps[0]) / 1000;
  const p95 = (values) => [...values].sort((a, b) => a - b)[Math.floor((values.length - 1) * 0.95)];
  const range = (values) => [Math.min(...values), Math.max(...values)];
  return {
    elapsed,
    frames: stamps.length,
    fps: (stamps.length - 1) / elapsed,
    intervalMsP95: p95(intervals),
    gapMsMax: Math.max(...intervals),
    cpuMsP95: p95(cpu),
    drawCalls: range(drawCalls),
    triangles: range(triangles),
    framesPerTenSeconds: Array.from({ length: Math.floor(durationMs / 10000) }, (_, index) => (
      stamps.filter((stamp) => Math.floor((stamp - stamps[0]) / 10000) === index).length
    )),
  };
}

/**
 * Place le terrain par les commandes normales de la page émulée.
 * @param {import('playwright-core').Page} page
 * @responsable Bilel Khlif
 * @date 2026-12-03
 * @role Acceptation — entrée et pose IWER
 */
async function enterAr(page) {
  await clickUi(page, '#enter-ar');
  await page.waitForFunction(() => {
    const { renderer, placement } = window.__footballSimulator;
    return placement?.state === 'surface' && renderer.xr.getSession()?.renderState.layers?.length === 1;
  }, null, { timeout: 20000 });
  await page.mouse.click(640, 380);
  await page.waitForFunction(() => window.__footballSimulator.placement?.anchored, null, { timeout: 20000 });
}

const url = new URL(process.argv[2] ?? 'https://bilelkhlif.github.io/footballsimulator/');
url.search = 'iwer&debug&diagnostics';
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-webgpu'] });
try {
  const browserSession = await browser.newBrowserCDPSession();
  const { gpu } = await browserSession.send('SystemInfo.getInfo');
  const adapters = gpu.devices.map(({ deviceString, driverVersion }) => ({ deviceString, driverVersion }));
  const context = await browser.newContext({ viewport: VIEWPORT, serviceWorkers: 'block' });
  await context.addInitScript(installGpuProof);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  const pageSession = await context.newCDPSession(page);
  await page.goto(url.href);
  await page.waitForFunction(() => document.body.classList.contains('is-ready')
    && document.getElementById('xr-status')?.dataset.state === 'emulated', null, { timeout: 30000 });
  await page.evaluate(() => {
    window.__iwerGpuProof.watchBinding(window.XRGPUBinding.prototype);
    const angle = -(35 * Math.PI) / 360;
    window.__footballSimulator.xrDevice.quaternion.set(Math.sin(angle), 0, 0, Math.cos(angle));
  });
  await pageSession.send('Emulation.setCPUThrottlingRate', { rate: CPU_SLOWDOWN });
  await page.waitForFunction(() => window.__iwerGpuProof.canvasSubmissions >= 60, null, { timeout: 20000 });
  const flat = await page.evaluate(snapshotResources);
  const desktop = await page.evaluate(measureRendering, 10000);

  await enterAr(page);
  await page.waitForFunction(() => window.__iwerGpuProof.submissions >= 60, null, { timeout: 20000 });
  const start = await page.evaluate(snapshotResources);
  const iwer = await page.evaluate(measureRendering, 60000);
  const active = await page.evaluate(snapshotResources);
  const exits = [];
  for (let cycle = 0; cycle < CYCLES; cycle += 1) {
    if (cycle > 0) await enterAr(page);
    await clickUi(page, '#exit-ar');
    await page.waitForFunction(() => {
      const { renderer, placement, tacticalInput } = window.__footballSimulator;
      return document.body.dataset.xr === 'inactive' && !renderer.xr.getSession() && !placement && !tacticalInput;
    }, null, { timeout: 15000 });
    const frame = await page.evaluate(() => window.__iwerGpuProof.canvasSubmissions);
    await page.waitForFunction((previous) => window.__iwerGpuProof.canvasSubmissions >= previous + 30,
      frame, { timeout: 15000 });
    exits.push(await page.evaluate(snapshotResources));
  }
  console.log(JSON.stringify({ url: url.href, chrome: browser.version(), cpuSlowdown: CPU_SLOWDOWN, adapters,
    viewport: VIEWPORT, desktop, flat, iwer, start, active, exits, errors }, null, 2));
  assert.ok(flat.webgpu && desktop.frames > 1 && flat.canvasSubmissions > 0);
  assert.ok(active.anchored && active.webgpu && active.layers === 1 && active.projectionAttachment && iwer.frames > 1);
  assert.ok(active.xrSubmissions > start.xrSubmissions);
  assert.deepEqual(active.pitch, start.pitch);
  for (const exit of exits) {
    for (const type of ['geometries', 'textures', 'renderTargets', 'uniformBuffers']) {
      assert.ok(exit.memory[type] <= exits[0].memory[type], `${type} après la sortie`);
    }
    assert.equal(exit.cache.retiredContexts, 0, 'Objet de rendu associé à un contexte XR retiré');
    assert.deepEqual([exit.layers, exit.attempts, exit.xrLayerAttempts, exit.gpuErrors], [0, [], [], []]);
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
