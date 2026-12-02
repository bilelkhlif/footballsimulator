/**
 * Recette des changements de match avec les vidéos réelles archivées, servies comme fixtures.
 * Assistance à l'implémentation : voir ATTRIBUTION.md (§4).
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { installGpuProof } from './iwer-webgpu-poc.mjs';

const A = 'samsunspor-altinordu-2023';
const B = 'samsunspor-trabzonspor-2025';
const C = 'france-allemagne-2018';
const catalog = JSON.parse(readFileSync(new URL('./fixtures/visualizer/reviewed-demo-catalog.json', import.meta.url), 'utf8'));

/**
 * Retient la première requête d'une ressource jusqu'à ce que le test change de match.
 * @param {import('playwright-core').BrowserContext} context
 * @param {string} glob
 * @returns {Promise<{started: () => boolean, release: () => void}>}
 * @responsable Bilel Khlif
 * @date 2026-12-02
 * @role Tests navigateur — réponse volontairement différée
 */
async function holdFirst(context, glob) {
  let release;
  let pending = false;
  const held = new Promise((resolve) => { release = resolve; });
  await context.route(glob, async (route) => {
    if (!pending) {
      pending = true;
      await held;
    }
    await route.continue().catch(() => {}); // la sélection suivante annule la première requête native
  });
  return { started: () => pending, release };
}

/**
 * Attend une image réelle du bon match, ses données et son terrain.
 * @param {import('playwright-core').Page} page
 * @param {string} id
 * @returns {Promise<object>}
 * @responsable Bilel Khlif
 * @date 2026-12-02
 * @role Tests navigateur — synchronisation et identité du match
 */
async function ready(page, id) {
  await page.waitForFunction((match) => {
    const state = window.__matchVisualizer?.snapshot();
    const video = document.getElementById('match-video');
    return state?.analysis === match && video.dataset.analysis === match && video.readyState >= 2
      && state.webgpu && state.overlay && state.window && document.getElementById('demo-feedback').hidden;
  }, id, { timeout: 30000 });
  return page.evaluate(() => window.__matchVisualizer.snapshot());
}

/**
 * Sélection et recherche à heure arbitraire. Contrôle les couleurs contre le manifeste source.
 * @param {import('playwright-core').Page} page
 * @param {string} id
 * @param {number} time
 * @returns {Promise<object>}
 * @responsable Bilel Khlif
 * @date 2026-12-02
 * @role Tests navigateur — recherche vidéo et maillots WebGPU
 */
async function seek(page, id, time) {
  await page.evaluate((target) => { document.getElementById('match-video').currentTime = target; }, time);
  await page.waitForFunction((target) => {
    const state = window.__matchVisualizer.snapshot();
    const video = document.getElementById('match-video');
    return !video.seeking && state.analysedTime !== null && Math.abs(state.sampleTime - target) < 0.13;
  }, time, { timeout: 20000 });
  const manifest = JSON.parse(readFileSync(new URL(`../demo/matches/${id}/manifest.json`, import.meta.url), 'utf8'));
  const state = await page.evaluate(() => {
    const app = window.__matchVisualizer;
    return { ...app.snapshot(), teamKits: [...app.overlay.pools].filter(([id]) => /^[01]$/.test(id))
      .map(([id, pool]) => [Number(id), pool.team.color]), paused: app.video.paused, source: app.video.currentSrc };
  });
  assert.equal(state.analysis, id);
  assert.ok(state.source.includes(`/${id}/`));
  assert.equal(state.selectedId, null);
  assert.ok(state.paused);
  assert.deepEqual(state.teams, manifest.teams);
  assert.deepEqual(state.teamKits, manifest.teams.map(({ id, color }) => [id, Number.parseInt(color.slice(1), 16)]));
  return state;
}

/**
 * Vérifie la concurrence de trois sources, une panne réseau et une perte du processus GPU.
 * @param {import('playwright-core').Browser} browser
 * @param {string} url
 * @param {(name: string, status: string, detail?: string) => void} record
 * @responsable Bilel Khlif
 * @date 2026-12-02
 * @role Tests navigateur — changement fiable de démonstration
 */
export async function testDemoSwitching(browser, url, record) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 960 }, serviceWorkers: 'block' });
  const b = await holdFirst(context, `**/${B}/manifest.json`);
  const c = await holdFirst(context, `**/${C}/chunks/00000.json`);
  const media = [];
  const errors = [];
  const click = (page, id) => page.locator(`#demo-gallery [data-demo-id="${id}"]`).click();
  let phase = 'réponses annulées';
  try {
    await context.route('**/demo/index.json', (route) => route.fulfill({ json: catalog }));
    await context.addInitScript(installGpuProof);
    const page = await context.newPage();
    page.on('request', (request) => {
      if (request.resourceType() === 'media') media.push(request.url());
    });
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(`${url}visualizer.html?demo=${A}`);
    await ready(page, A);
    await seek(page, A, 3.5);
    await page.evaluate(() => {
      const pitch = window.__originalPitch = window.__matchVisualizer.overlay;
      const labels = [...pitch.factory.labelMaterials.values()];
      window.__labelDisposal = { expected: labels.length, disposed: 0 };
      for (const label of labels) label.map.addEventListener('dispose', () => {
        window.__labelDisposal.disposed += 1;
      });
    });
    await page.click('#play');
    await page.waitForFunction(() => document.getElementById('match-video').currentTime > 3.65);
    await click(page, B);
    await expectPoll(b.started);
    await page.waitForFunction(() => {
      const app = window.__matchVisualizer;
      return !app.video.getAttribute('src') && app.video.paused && !app.snapshot().objects.length;
    });
    await click(page, C);
    await expectPoll(c.started);
    await click(page, A);
    await ready(page, A);
    b.release();
    c.release();
    assert.equal((await page.evaluate(() => window.__matchVisualizer.video.currentTime)), 0);
    assert.ok(media.every((file) => file.includes(`/${A}/`)), media.join(', '));
    assert.ok(await page.evaluate(() => window.__matchVisualizer.overlay === window.__originalPitch));
    const labels = await page.evaluate(() => window.__labelDisposal);
    assert.ok(labels.expected > 4 && labels.disposed === labels.expected, JSON.stringify(labels));
    record('Galerie : A → B → C → A pendant la lecture et deux chargements', 'ok', 'aucun média obsolète, même moteur WebGPU');

    phase = 'panne média';
    let blocked = true;
    await context.route(`**/${C}/video.mp4`, (route) => blocked
      ? route.fulfill({ status: 404, body: 'vidéo manquante (test)' }) : route.continue());
    await click(page, C);
    await page.locator('#demo-retry').waitFor({ state: 'visible' });
    assert.equal((await page.evaluate(() => window.__matchVisualizer.snapshot())).objects.length, 0);
    blocked = false;
    await page.locator('#demo-retry').click();
    await ready(page, C);
    for (const time of [0.4, 11.6, 24.3]) {
      const snapshot = await seek(page, C, time);
      assert.equal(snapshot.overlay.placed, 0, 'rejet de calibration conservé');
    }
    await click(page, A);
    await ready(page, A);
    const returned = await seek(page, A, 4.5);
    assert.ok(returned.overlay.placed > 0, 'le match A retrouve ses joueurs');
    record('Galerie : vidéo manquante, réessai puis trois recherches', 'ok', 'couleurs, identifiants, vidéo et calibration propres au match');

    phase = 'changement hors-ligne';
    await context.setOffline(true);
    await click(page, B);
    await page.locator('#demo-retry').waitFor({ state: 'visible' });
    assert.equal((await page.evaluate(() => window.__matchVisualizer.snapshot())).objects.length, 0);
    await context.setOffline(false);
    await click(page, A);
    await ready(page, A);
    record('Galerie : choix indisponible hors-ligne et retour en ligne', 'ok', 'message et réessai, aucun suivi périmé');

    phase = 'perte du GPU';
    const loss = await holdFirst(context, `**/${B}/tracks.json`);
    try {
      await click(page, B);
      await expectPoll(loss.started);
      const cdp = await context.newCDPSession(page);
      await cdp.send('Browser.crashGpuProcess');
      await page.waitForFunction(() => window.__matchVisualizer.overlay !== window.__originalPitch, null, { timeout: 30000 });
      loss.release();
      await ready(page, B);
      await seek(page, B, 4.5);
      const proof = await page.evaluate(() => {
        const app = window.__matchVisualizer;
        const old = window.__originalPitch.renderer.info.memory;
        const { attempts, xrLayerAttempts, gpuErrors } = window.__iwerGpuProof;
        return { device: Boolean(app.overlay.renderer.backend.device), canvases: document.querySelectorAll('#pitch-view canvas').length,
          oldGeometry: old.geometries, oldTextures: old.textures, attempts, xrLayerAttempts, gpuErrors };
      });
      assert.deepEqual(proof, { device: true, canvases: 1, oldGeometry: 0, oldTextures: 0, attempts: [], xrLayerAttempts: [], gpuErrors: [] });
      assert.deepEqual(errors, []);
      record('Galerie : perte du GPU pendant le chargement du match', 'ok', 'un canvas, anciens géométries et textures libérées');
    } finally {
      loss.release();
    }
  } catch (error) {
    record(`Galerie : ${phase}`, 'échec', error.stack ?? error.message);
  } finally {
    b.release();
    c.release();
    await context.close();
  }
}

/**
 * Attend qu'une interception de requête côté test ait démarré.
 * @param {() => boolean} predicate
 * @responsable Bilel Khlif
 * @date 2026-12-02
 * @role Tests navigateur — synchronisation avec le réseau
 */
async function expectPoll(predicate) {
  const deadline = Date.now() + 10000;
  while (!predicate() && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 20));
  assert.ok(predicate(), 'requête attendue absente');
}
