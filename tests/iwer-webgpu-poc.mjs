/**
 * Recette ciblée du prototype IWER WebGPU. Exécution sur un Chrome avec GPU :
 * node tests/iwer-webgpu-poc.mjs [dossier-prepare-pages]
 * Assistance à l'implémentation : voir ATTRIBUTION.md.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { startServer } from './serve.mjs';
import { clickUi, installAimTools } from './workspace-test-helpers.mjs';

/**
 * Bloque WebGL avant les imports, puis observe les soumissions GPU à la texture XR.
 * @responsable Bilel Khlif
 * @date 2026-11-29
 * @role Tests navigateur — vérification du contexte et du rendu de la couche XR
 */
export function installGpuProof() {
  localStorage.setItem('football-simulator:aide-vue', '1');
  const attempts = [];
  const xrLayerAttempts = [];
  for (const Canvas of [globalThis.HTMLCanvasElement, globalThis.OffscreenCanvas]) {
    if (!Canvas) continue;
    const getContext = Canvas.prototype.getContext;
    Canvas.prototype.getContext = function guardedGetContext(type, ...options) {
      if (/^(webgl2?|experimental-webgl)$/i.test(type)) {
        attempts.push(`${Canvas.name}:${type}`);
        throw new Error(`Contexte interdit : ${attempts.at(-1)}`);
      }
      return getContext.call(this, type, ...options);
    };
  }

  for (const name of ['XRWebGLLayer', 'XRWebGLBinding']) {
    // Compte aussi une tentative sur un navigateur qui n'expose pas le constructeur natif.
    const guardLayer = (Layer) => new Proxy(typeof Layer === 'function' ? Layer : function unavailable() {}, {
      construct() {
        xrLayerAttempts.push(name);
        throw new Error(`Construction ${name} interdite.`);
      },
    });
    const layerDescriptor = Object.getOwnPropertyDescriptor(globalThis, name);
    let webGlLayer = guardLayer(globalThis[name]);
    Object.defineProperty(globalThis, name, {
      configurable: true,
      enumerable: layerDescriptor?.enumerable ?? true,
      get: () => webGlLayer,
      set(Layer) { webGlLayer = guardLayer(Layer); },
    });
  }

  const proof = window.__iwerGpuProof = {
    attempts, xrLayerAttempts, gpuErrors: [], submissions: 0, canvasSubmissions: 0, images: 0, attachment: null,
  };
  const requestFrame = window.requestAnimationFrame.bind(window);
  const cancelFrame = window.cancelAnimationFrame.bind(window);
  const deferredFrames = new Map();
  let deferAfterTap = false;
  let deferUntil = 0;
  window.requestAnimationFrame = (callback) => {
    const run = (time) => {
      if (deferAfterTap) {
        deferAfterTap = false;
        deferUntil = time + 400;
      }
      if (time < deferUntil) {
        proof.deferrals += 1;
        deferredFrames.set(id, requestFrame(run));
        return;
      }
      deferredFrames.delete(id);
      callback(time);
    };
    const id = requestFrame(run);
    return id;
  };
  window.cancelAnimationFrame = (id) => {
    cancelFrame(deferredFrames.get(id) ?? id);
    deferredFrames.delete(id);
  };
  proof.deferrals = 0;
  proof.deferFramesOnNextTap = () => {
    // Retarde les images dès la première qui suit le toucher, même si elle arrive tard.
    window.addEventListener('pointerdown', () => { deferAfterTap = true; }, {
      capture: true, once: true,
    });
  };
  if (!globalThis.GPUTexture || !globalThis.GPUCommandEncoder || !globalThis.GPUQueue) return;
  const surfaces = ['canvas', 'xr'].map(() => ({
    textures: new WeakSet(), views: new WeakSet(), encoders: new WeakSet(), commands: new WeakSet(),
  }));
  const [canvas, xr] = surfaces;

  const requestDevice = GPUAdapter.prototype.requestDevice;
  GPUAdapter.prototype.requestDevice = async function observedRequestDevice(...args) {
    const device = await requestDevice.apply(this, args);
    device.addEventListener('uncapturederror', (event) => proof.gpuErrors.push(event.error.message));
    return device;
  };
  const popErrorScope = GPUDevice.prototype.popErrorScope;
  GPUDevice.prototype.popErrorScope = async function observedPopErrorScope() {
    const error = await popErrorScope.call(this);
    if (error instanceof GPUValidationError) proof.gpuErrors.push(error.message);
    return error;
  };

  const getCurrentTexture = GPUCanvasContext.prototype.getCurrentTexture;
  GPUCanvasContext.prototype.getCurrentTexture = function observedCurrentTexture() {
    const texture = getCurrentTexture.call(this);
    canvas.textures.add(texture);
    return texture;
  };

  proof.watchBinding = (prototype) => {
    const getViewSubImage = prototype.getViewSubImage;
    prototype.getViewSubImage = function observedSubImage(layer, ...args) {
      const image = getViewSubImage.call(this, layer, ...args);
      const texture = image.colorTexture;
      if (!(texture instanceof GPUTexture)) throw new Error('La couche XR ne renvoie pas de GPUTexture.');
      xr.textures.add(texture);
      proof.images += 1;
      proof.attachment = {
        width: texture.width,
        height: texture.height,
        viewportWidth: image.viewport.width,
        viewportHeight: image.viewport.height,
        projectionLayer: layer === window.__footballSimulator.renderer.xr.getSession().renderState.layers[0],
      };
      return image;
    };
  };

  const createView = GPUTexture.prototype.createView;
  GPUTexture.prototype.createView = function observedTextureView(...args) {
    const view = createView.apply(this, args);
    for (const surface of surfaces) {
      if (surface.textures.has(this)) surface.views.add(view);
    }
    return view;
  };
  const beginRenderPass = GPUCommandEncoder.prototype.beginRenderPass;
  GPUCommandEncoder.prototype.beginRenderPass = function observedRenderPass(descriptor) {
    const pass = beginRenderPass.call(this, descriptor);
    const attachments = [...descriptor.colorAttachments];
    for (const surface of surfaces) {
      if (attachments.some((attachment) => attachment
        && (surface.views.has(attachment.view) || surface.views.has(attachment.resolveTarget)))) {
        surface.encoders.add(this);
      }
    }
    return pass;
  };
  const finish = GPUCommandEncoder.prototype.finish;
  GPUCommandEncoder.prototype.finish = function observedFinish(...args) {
    const buffer = finish.apply(this, args);
    for (const surface of surfaces) {
      if (surface.encoders.has(this)) surface.commands.add(buffer);
    }
    return buffer;
  };
  const submit = GPUQueue.prototype.submit;
  GPUQueue.prototype.submit = function observedSubmit(buffers) {
    const list = Array.from(buffers);
    submit.call(this, list);
    if (list.some((buffer) => xr.commands.has(buffer))) proof.submissions += 1;
    if (list.some((buffer) => canvas.commands.has(buffer))) proof.canvasSubmissions += 1;
  };
}

/**
 * Observe des XRFrame actives, l'ancre suivie et l'annulation d'un prochain callback.
 * @responsable Bilel Khlif
 * @date 2026-11-29
 * @role Tests navigateur — durée de vie des images et des ancres
 */
function observeSession() {
  const app = window.__footballSimulator;
  const session = app.renderer.xr.getSession();
  const space = app.renderer.xr.getReferenceSpace();
  const proof = window.__iwerGpuProof;
  const samples = proof.session = {
    frames: 0, validPoses: 0, ordered: true, cancelledCallbackRan: false, lastTime: -1,
    webGpuDepthRange: true,
    viewerX: null, anchorFrames: 0, anchorPose: null,
  };
  const cancelled = session.requestAnimationFrame(() => { samples.cancelledCallbackRan = true; });
  session.cancelAnimationFrame(cancelled);
  const observe = (time, frame) => {
    samples.frames += 1;
    samples.ordered &&= time > samples.lastTime;
    samples.lastTime = time;
    const pose = frame.getViewerPose(space);
    if (frame.session === session && pose?.views.length === 1) {
      samples.validPoses += 1;
      samples.viewerX = pose.transform.position.x;
      const projection = pose.views[0].projectionMatrix;
      const { depthNear, depthFar } = session.renderState;
      const nearClip = (projection[14] - projection[10] * depthNear) / depthNear;
      const farClip = (projection[14] - projection[10] * depthFar) / depthFar;
      samples.webGpuDepthRange &&= Math.abs(nearClip) < 1e-5 && Math.abs(farClip - 1) < 1e-5;
    }
    for (const anchor of frame.trackedAnchors ?? []) {
      const transform = frame.getPose(anchor.anchorSpace, space)?.transform;
      if (transform) {
        const { x, y, z } = transform.position;
        samples.anchorFrames += 1;
        samples.anchorPose = [x, y, z];
        break;
      }
    }
    session.requestAnimationFrame(observe);
  };
  session.requestAnimationFrame(observe);
}

/**
 * Vérifie que le compositeur présente des pixels verts du terrain dans le canvas 3D.
 * @param {import('playwright-core').Page} page
 * @param {string} [selector] sélecteur du canvas du terrain
 * @returns {Promise<number>}
 * @responsable Bilel Khlif
 * @date 2026-11-29
 * @role Tests navigateur — preuve visuelle indépendante du compteur de rendu
 */
export async function pitchPixels(page, selector = '#scene-container canvas') {
  const png = await page.locator(selector).screenshot();
  return page.evaluate(async (base64) => {
    const response = await fetch(`data:image/png;base64,${base64}`);
    const image = await createImageBitmap(await response.blob());
    const canvas = new OffscreenCanvas(image.width, image.height);
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.drawImage(image, 0, 0);
    image.close();
    const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
    let green = 0;
    for (let i = 0; i < data.length; i += 16) {
      if (data[i + 1] > data[i] + 15 && data[i + 1] > data[i + 2] + 15) green += 1;
    }
    return green;
  }, png.toString('base64'));
}

/**
 * Mesure la surface, la texture et les ressources de la session.
 * @responsable Bilel Khlif
 * @date 2026-11-29
 * @role Tests navigateur — résolution du rendu de l'émulateur
 */
function readSurface() {
  const app = window.__footballSimulator;
  const canvas = app.renderer.domElement;
  const rect = canvas.getBoundingClientRect();
  return {
    canvas: [canvas.width, canvas.height],
    display: [rect.width, rect.height],
    attachment: window.__iwerGpuProof.attachment,
    submissions: window.__iwerGpuProof.submissions,
  };
}

/**
 * Exerce le parcours ?iwer normal avec des vraies entrées, sans retirer les gardes.
 * @param {import('playwright-core').Page} page
 * @param {string} url
 * @responsable Bilel Khlif
 * @date 2026-11-29
 * @role Tests navigateur — parcours complet du prototype IWER
 */
async function exercise(page, url) {
  await page.goto(`${url}?iwer&debug`);
  await page.waitForFunction(() => document.body.classList.contains('is-ready')
    && document.getElementById('xr-status')?.dataset.state === 'emulated', null, { timeout: 30000 });
  await page.evaluate(() => {
    const app = window.__footballSimulator;
    const proof = window.__iwerGpuProof;
    proof.watchBinding(window.XRGPUBinding.prototype);
    proof.parent = app.renderer.domElement.parentElement;
    const angle = (-35 * Math.PI) / 360;
    app.xrDevice.quaternion.set(Math.sin(angle), 0, 0, Math.cos(angle));
  });

  await clickUi(page, '#enter-ar');
  await page.waitForFunction(() => {
    const app = window.__footballSimulator;
    // IWER applique le nouvel état de rendu au début de l'image XR suivante.
    const layers = app.renderer.xr.getSession()?.renderState.layers;
    return (document.body.dataset.xr === 'active' && layers?.length > 0) || window.__iwerGpuProof.attempts.length > 0
      || !document.getElementById('ar-message').hidden;
  }, null, { timeout: 15000 });
  const rendering = await page.evaluate(() => {
    const app = window.__footballSimulator;
    const session = app.renderer.xr.getSession();
    return {
      attempts: window.__iwerGpuProof.attempts,
      presenting: app.renderer.xr.isPresenting,
      backend: app.renderer.backend.isWebGPUBackend,
      context: app.renderer.getContext() instanceof GPUCanvasContext,
      features: session?.enabledFeatures ?? [],
      layers: session?.renderState.layers?.length ?? 0,
      baseLayer: Boolean(session?.renderState.baseLayer),
      sameCanvasParent: app.renderer.domElement.parentElement === window.__iwerGpuProof.parent,
      message: document.getElementById('ar-message').textContent,
    };
  });
  assert.deepEqual(rendering.attempts, []);
  assert.ok(rendering.presenting && rendering.backend && rendering.context && rendering.sameCanvasParent,
    JSON.stringify(rendering));
  assert.equal(rendering.layers, 1);
  assert.equal(rendering.baseLayer, false);
  for (const feature of ['webgpu', 'local-floor', 'hit-test', 'anchors']) assert.ok(rendering.features.includes(feature), feature);

  await page.evaluate(observeSession);
  await page.waitForFunction(() => window.__iwerGpuProof.session.frames >= 10
    && window.__iwerGpuProof.submissions >= 8, null, { timeout: 15000 });
  const surface = await page.evaluate(readSurface);
  assert.ok(surface.attachment.projectionLayer);
  assert.deepEqual([surface.attachment.width, surface.attachment.height], surface.canvas);
  console.log(`PASS real GPU projection and continuous XR frames (${surface.submissions} GPU submissions)`);

  await page.waitForFunction(() => window.__footballSimulator.placement?.state === 'surface'
    && window.__footballSimulator.scene.getObjectByName('reticle').visible, null, { timeout: 15000 });
  const beforePlace = await pitchPixels(page);
  await page.mouse.click(640, 380);
  await page.waitForFunction(() => window.__footballSimulator.placement?.state === 'placed'
    && window.__footballSimulator.placement.anchored && window.__iwerGpuProof.session.anchorPose,
  null, { timeout: 15000 });
  const green = await pitchPixels(page);
  assert.ok(green > beforePlace + 100, `Pixels verts échantillonnés avant la pose : ${beforePlace}, après : ${green}.`);

  const anchorBefore = await page.evaluate(() => {
    const app = window.__footballSimulator;
    app.xrDevice.position.x += 0.04;
    return { ...window.__iwerGpuProof.session, pitch: app.pitchGroup.position.toArray() };
  });
  await page.waitForFunction((previous) => {
    const samples = window.__iwerGpuProof.session;
    return samples.anchorFrames > previous.anchorFrames + 2 && Math.abs(samples.viewerX - previous.viewerX) > 0.02;
  }, anchorBefore, { timeout: 10000 });
  const anchorAfter = await page.evaluate(() => {
    const app = window.__footballSimulator;
    return { anchorPose: window.__iwerGpuProof.session.anchorPose, pitch: app.pitchGroup.position.toArray() };
  });
  assert.ok(anchorAfter.anchorPose.every((value, index) => Math.abs(value - anchorBefore.anchorPose[index]) < 0.001));
  assert.ok(anchorAfter.pitch.every((value, index) => Math.abs(value - anchorBefore.pitch[index]) < 0.001));
  console.log(`PASS hit test, stable tracked anchor, and rendered pitch (${beforePlace} → ${green} green samples)`);

  const player = await page.evaluate(() => window.__aim.player('blue'));
  assert.ok(player, 'Aucun joueur bleu visible dans la vue XR.');
  await page.mouse.click(player.x, player.y);
  await page.waitForFunction((number) => window.__footballSimulator.interaction.selection?.number === number,
    player.number, { timeout: 10000 });
  const spot = await page.evaluate(() => window.__aim.spot([[-0.12, 0.19], [-0.2, 0.18], [-0.15, -0.19], [0.05, 0.17]]));
  assert.ok(spot, 'Aucune destination libre dans la vue XR.');
  await page.evaluate(() => window.__iwerGpuProof.deferFramesOnNextTap());
  await page.mouse.click(spot.sx, spot.sy);
  await page.waitForFunction(({ target, number }) => {
    const app = window.__footballSimulator;
    const position = app.board.getPlayerPosition('blue', number);
    const model = app.pitchGroup.getObjectByName('team-blue').children.find((child) => child.userData.number === number);
    return !app.interaction.selection && Math.hypot(position.x - target.x, position.z - target.z) < 0.002
      && Math.hypot(model.position.x - position.x, model.position.z - position.z) < 0.0001;
  }, { target: spot, number: player.number }, { timeout: 10000 });
  assert.ok(await page.evaluate(() => window.__iwerGpuProof.deferrals > 0));
  console.log('PASS real pointer selection and synchronized board/3D movement after a frame delay');

  const beforeResize = await page.evaluate(readSurface);
  await page.setViewportSize({ width: 1100, height: 720 });
  await page.waitForFunction((previous) => {
    const proof = window.__iwerGpuProof;
    const canvas = window.__footballSimulator.renderer.domElement;
    const rect = canvas.getBoundingClientRect();
    return proof.submissions > previous.submissions + 5 && (rect.width !== previous.display[0] || rect.height !== previous.display[1]);
  }, beforeResize, { timeout: 10000 });
  const afterResize = await page.evaluate(readSurface);
  const frames = await page.evaluate(() => window.__iwerGpuProof.session);
  assert.deepEqual([afterResize.attachment.viewportWidth, afterResize.attachment.viewportHeight], afterResize.canvas);
  assert.ok(frames.validPoses > 10 && frames.ordered && frames.webGpuDepthRange && !frames.cancelledCallbackRan,
    JSON.stringify(frames));
  console.log(`PASS viewport resize and XR timing (${afterResize.display.join('×')} display)`);

  await clickUi(page, '#exit-ar');
  await page.waitForFunction(() => {
    const app = window.__footballSimulator;
    return document.body.dataset.xr === 'inactive' && !app.placement && !app.tacticalInput
      && !app.renderer.xr.getSession() && app.controls.enabled;
  }, null, { timeout: 15000 });
  const stopped = await page.evaluate(() => {
    const proof = window.__iwerGpuProof;
    proof.endedSession = proof.session;
    return proof.endedSession.frames;
  });
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await page.setViewportSize({ width: 1200, height: 760 });
  await page.waitForFunction(() => {
    const canvas = window.__footballSimulator.renderer.domElement;
    return canvas.width === Math.floor(canvas.parentElement.clientWidth * devicePixelRatio)
      && canvas.height === Math.floor(canvas.parentElement.clientHeight * devicePixelRatio);
  }, null, { timeout: 10000 });

  const priorSubmissions = await page.evaluate(() => window.__iwerGpuProof.submissions);
  await clickUi(page, '#enter-ar');
  await page.waitForFunction(() => document.body.dataset.xr === 'active'
    && window.__footballSimulator.placement?.state === 'surface', null, { timeout: 15000 });
  await page.evaluate(observeSession);
  await page.waitForFunction((previous) => window.__iwerGpuProof.session.validPoses >= 5
    && window.__iwerGpuProof.submissions > previous + 5, priorSubmissions, { timeout: 15000 });
  await page.evaluate(() => window.__footballSimulator.renderer.xr.getSession().end());
  await page.waitForFunction(() => document.body.dataset.xr === 'inactive'
    && window.__footballSimulator.renderer.xr.getSession() === null, null, { timeout: 15000 });
  const end = await page.evaluate(() => ({
    frames: window.__iwerGpuProof.endedSession.frames,
    attempts: window.__iwerGpuProof.attempts,
    xrLayerAttempts: window.__iwerGpuProof.xrLayerAttempts,
    gpuErrors: window.__iwerGpuProof.gpuErrors,
    hiddenClock: Boolean(document.querySelector('[data-role="iwer-frame-clock"]')),
  }));
  assert.equal(end.frames, stopped);
  assert.deepEqual(end.attempts, []);
  assert.deepEqual(end.xrLayerAttempts, []);
  assert.deepEqual(end.gpuErrors, []);
  assert.equal(end.hiddenClock, false);
  console.log('PASS re-entry, two session exits, and zero WebGL context or XR layer creation attempts');
}

/**
 * Exécute la même preuve sur la distribution courante ou sur une carte d'import temporaire.
 * @responsable Bilel Khlif
 * @date 2026-11-30
 * @role Tests navigateur — recette WebGPU et IWER réutilisable
 */
export async function runIwerWebGpuProof(page, url) {
  const errors = [];
  const localModule = new URL('src/vendor/iwer-webgpu/iwer.mjs', url);
  const externalIwerRequests = [];
  const localModuleResponses = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (/^https?:$/.test(url.protocol) && url.origin !== localModule.origin && /iwer/i.test(url.pathname + url.search)) {
      externalIwerRequests.push(url.href);
    }
  });
  page.on('response', (response) => {
    if (response.url() === localModule.href) {
      localModuleResponses.push({ status: response.status(), type: response.headers()['content-type'] });
    }
  });
  try {
    await exercise(page, url);
    assert.deepEqual(errors, []);
    assert.deepEqual(externalIwerRequests, []);
    assert.ok(localModuleResponses.some(({ status, type }) => status === 200 && /^text\/javascript\b/i.test(type)),
      `No JavaScript response for ${localModule.href}: ${JSON.stringify(localModuleResponses)}`);
    console.log('PASS local IWER module served as JavaScript under /footballsimulator/ with zero IWER CDN requests');
  } catch (error) {
    const proof = await page.evaluate(() => ({
      attempts: window.__iwerGpuProof?.attempts,
      xrLayerAttempts: window.__iwerGpuProof?.xrLayerAttempts,
    })).catch(() => ({}));
    console.error('État du navigateur', { ...proof, externalIwerRequests, localModuleResponses, errors });
    throw error;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const server = await startServer({ root: process.argv[2], basePath: '/footballsimulator/' });
  let browser;
  try {
    browser = await chromium.launch({
      channel: process.env.BROWSER_CHANNEL ?? 'chrome',
      headless: true,
      args: ['--enable-unsafe-webgpu'],
    });
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    await context.addInitScript(installGpuProof);
    await context.addInitScript(installAimTools);
    await runIwerWebGpuProof(await context.newPage(), server.url);
  } finally {
    await browser?.close();
    await server.close();
  }
}
