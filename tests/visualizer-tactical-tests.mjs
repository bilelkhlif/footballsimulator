/**
 * Recette WebGPU des rapports évalués sur SoccerTrack. Les tests utilisent les données livrées.
 * Assistance à l'implémentation : voir ATTRIBUTION.md (§4).
 */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { installGpuProof } from './iwer-webgpu-poc.mjs';

/**
 * Synchronise les assertions avec un rapport et l'image de son match.
 * @param {import('playwright-core').Page} page
 * @param {string} match
 * @responsable Bilel Khlif
 * @date 2026-12-02
 * @role Tests navigateur — ouverture d'un rapport tactique réel
 */
async function waitForTactics(page, match) {
  await page.waitForFunction((expected) => {
    const app = window.__matchVisualizer;
    return app?.currentAnalysis === expected && app.video.readyState >= 2 && app.snapshot().tactics.count > 0
      && app.overlay?.usesWebGpu && !document.getElementById('tactical-events').hidden;
  }, match, { timeout: 30000 });
}

/**
 * Vérifie sélection, lecture bornée, export, clavier, masquage, changement de match et perte GPU.
 * @param {import('playwright-core').Browser} browser
 * @param {string} url
 * @param {(name: string, status: string, detail?: string) => void} record
 * @responsable Bilel Khlif
 * @date 2026-12-02
 * @role Tests navigateur — véritable espace de travail tactique
 */
export async function testTacticalWorkspace(browser, url, record) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 960 }, serviceWorkers: 'block' });
  await context.addInitScript(installGpuProof);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  let phase = 'sélection d’un moment réel';
  try {
    await page.goto(`${url}visualizer.html`);
    await waitForTactics(page, 'soccertrack-m7');
    const first = page.locator('#tactical-events button').first();
    await first.press('Enter');
    const moment = await page.evaluate(() => window.__matchVisualizer.activeTactic);
    assert.ok(moment?.actors.length >= 6);
    await page.waitForFunction((time) => {
      const state = window.__matchVisualizer.snapshot();
      return Math.abs(state.sampleTime - time) <= 0.08 && state.tactics.visible && state.tactics.highlighted >= 6;
    }, moment.time);
    assert.match(await page.locator('#tactical-evidence').innerText(), /Estimation.+trajectoires/is);
    assert.equal(await first.getAttribute('aria-pressed'), 'true');
    await page.click('#tactical-toggle');
    await page.waitForFunction(() => !window.__matchVisualizer.snapshot().tactics.visible);
    assert.equal(await page.locator('#tactical-toggle').getAttribute('aria-pressed'), 'false');
    await page.click('#tactical-toggle');
    await page.waitForFunction(() => window.__matchVisualizer.snapshot().tactics.visible);
    record('Analyse tactique : moment vérifié sélectionné au clavier, tracés masquables', 'ok',
      `${moment.title}, ${moment.time} s, ${moment.actors.length} trajectoires`);

    phase = 'rejeu et export';
    await page.selectOption('#speed', '2');
    await page.click('#tactical-replay');
    await page.waitForFunction((start) => {
      const { video } = window.__matchVisualizer;
      return !video.paused && video.currentTime > start + 0.15 && video.playbackRate === 2;
    }, moment.start);
    await page.waitForFunction((end) => {
      const app = window.__matchVisualizer;
      return app.video.paused && app.replayUntil === null && Math.abs(app.video.currentTime - end) < 0.1;
    }, moment.end);
    const [download] = await Promise.all([page.waitForEvent('download'), page.click('#tactical-export')]);
    const report = JSON.parse(await readFile(await download.path(), 'utf8'));
    assert.equal(report.format, 'football-tactical-events');
    assert.ok(report.events.some(({ id }) => id === moment.id));
    const outside = moment.start > 0.5 ? 0 : moment.end + 0.25;
    await page.evaluate((time) => { window.__matchVisualizer.video.currentTime = time; }, outside);
    await page.waitForFunction(() => !window.__matchVisualizer.video.seeking && !window.__matchVisualizer.snapshot().tactics.visible);
    record('Analyse tactique : rejeu à 2×, arrêt borné et export JSON', 'ok', `${moment.start}–${moment.end} s`);

    phase = 'changement de match et perte du GPU';
    await page.locator('#demo-gallery [data-demo-id="soccertrack-m2"]').click();
    await waitForTactics(page, 'soccertrack-m2');
    const unselected = await page.evaluate(() => window.__matchVisualizer.snapshot().tactics);
    assert.equal(unselected.selected, null);
    assert.equal(await page.locator('#tactical-details').isHidden(), true);
    const widthMomentId = await page.evaluate(() => window.__matchVisualizer.tacticalReport.events.find(({ kind }) => kind === 'width')?.id);
    assert.ok(widthMomentId, 'M2 a une variation de largeur corroborée');
    await page.locator(`#tactical-events [data-tactical-id="${widthMomentId}"]`).click();
    await page.waitForFunction(() => window.__matchVisualizer.snapshot().tactics.visible);
    const wanted = await page.evaluate(() => {
      const app = window.__matchVisualizer;
      window.__retiredMomentPitch = app.overlay;
      return { id: app.activeTactic.id, time: app.activeTactic.time };
    });
    const cdp = await context.newCDPSession(page);
    await cdp.send('Browser.crashGpuProcess');
    await page.waitForFunction(({ id, time }) => {
      const app = window.__matchVisualizer;
      return app?.overlay && app.overlay !== window.__retiredMomentPitch && app.snapshot().tactics.visible
        && app.activeTactic?.id === id && Math.abs(app.video.currentTime - time) < 0.09;
    }, wanted, { timeout: 30000 });
    const { attempts, xrLayerAttempts, gpuErrors, retired, canvases } = await page.evaluate(() => {
      const proof = window.__iwerGpuProof;
      const old = window.__retiredMomentPitch.renderer.info.memory;
      return { attempts: proof.attempts, xrLayerAttempts: proof.xrLayerAttempts, gpuErrors: proof.gpuErrors,
        retired: [old.geometries, old.textures], canvases: document.querySelectorAll('#pitch-view canvas').length };
    });
    assert.deepEqual([attempts, xrLayerAttempts, gpuErrors, retired, canvases], [[], [], [], [0, 0], 1]);
    assert.deepEqual(errors, []);
    record('Analyse tactique : autre match et reprise WebGPU sans perdre le moment', 'ok', `${wanted.time} s, un seul canvas`);

    phase = 'rapport corrompu';
    await context.route('**/soccertrack-m7/tactics.json', (route) => route.fulfill({ json: { events: [] } }));
    await page.goto(`${url}visualizer.html?demo=soccertrack-m7`);
    await page.waitForFunction(() => {
      const app = window.__matchVisualizer;
      return app?.currentAnalysis === 'soccertrack-m7' && app.video.readyState >= 2
        && document.querySelector('#tactical-status').textContent.includes('indisponibles');
    });
    await page.click('#play');
    await page.waitForFunction(() => window.__matchVisualizer.video.currentTime > 0.6
      && window.__matchVisualizer.snapshot().overlay?.placed > 0);
    assert.equal(await page.locator('#tactical-events').isHidden(), true);
    assert.deepEqual(errors, []);
    record('Analyse tactique : un rapport corrompu ne bloque ni la vidéo ni le suivi', 'ok');
  } catch (error) {
    record(`Analyse tactique : ${phase}`, 'échec', error.stack ?? error.message);
  } finally {
    await context.close();
  }
}
