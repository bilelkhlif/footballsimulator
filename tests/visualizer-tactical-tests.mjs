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
    // Le contrôle porte sur la vitesse et la borne du rejeu d'un intervalle déjà chargé.
    await page.waitForFunction(({ start, end }) => {
      const ranges = window.__matchVisualizer.video.buffered;
      for (let index = 0; index < ranges.length; index += 1) {
        if (ranges.start(index) <= start && ranges.end(index) >= end) return true;
      }
      return false;
    }, moment);
    await page.evaluate(({ start, end }) => {
      const app = window.__matchVisualizer;
      const { video } = app;
      const trace = [];
      const observe = ({ type }) => {
        trace.push([type, video.currentTime, app.replay?.end ?? null, video.readyState, video.error?.code]);
        if (trace.length > 32) trace.shift();
      };
      for (const type of ['seeking', 'seeked', 'play', 'playing', 'pause', 'waiting', 'ended', 'error']) {
        video.addEventListener(type, observe);
      }
      window.__tacticalReplayTrace = trace;
      const onFrame = (_now, frame) => {
        if (!video.paused && video.playbackRate === 2 && frame.mediaTime > start + 0.15 && frame.mediaTime <= end) {
          window.__tacticalReplayFrame = frame.mediaTime;
        } else {
          video.requestVideoFrameCallback(onFrame);
        }
      };
      video.requestVideoFrameCallback(onFrame);
    }, moment);
    await page.click('#tactical-replay');
    await page.waitForFunction((end) => {
      const app = window.__matchVisualizer;
      return app.video.paused && app.replay === null && Math.abs(app.video.currentTime - end) < 0.1;
    }, moment.end);
    const replayFrame = await page.evaluate(() => window.__tacticalReplayFrame);
    assert.ok(replayFrame > moment.start + 0.15 && replayFrame <= moment.end, `Aucune image du rejeu à 2× : ${replayFrame}`);
    const [download] = await Promise.all([page.waitForEvent('download'), page.click('#tactical-export')]);
    const report = JSON.parse(await readFile(await download.path(), 'utf8'));
    assert.equal(report.format, 'football-tactical-events');
    assert.ok(report.events.some(({ id }) => id === moment.id));

    // Arrête volontairement le temps vidéo pendant le rejeu pour exercer la reprise d'un lecteur bloqué.
    await page.evaluate((start) => {
      const app = window.__matchVisualizer;
      const { video } = app;
      const revision = app.videoLoadRevision;
      const onFrame = (_now, frame) => {
        if (!video.paused && frame.mediaTime > start + 0.4) {
          video.pause();
          window.__tacticalReplayStall = { time: frame.mediaTime, revision };
        } else {
          video.requestVideoFrameCallback(onFrame);
        }
      };
      video.requestVideoFrameCallback(onFrame);
    }, moment.start);
    await page.click('#tactical-replay');
    await page.waitForFunction(({ id, end }) => {
      const app = window.__matchVisualizer;
      const stalled = window.__tacticalReplayStall;
      return stalled && app.videoLoadRevision === stalled.revision + 1 && app.video.paused && app.replay === null
        && app.activeTactic?.id === id && app.video.playbackRate === 2 && Math.abs(app.video.currentTime - end) < 0.1;
    }, moment);
    const outside = moment.start > 0.5 ? 0 : moment.end + 0.25;
    await page.evaluate((time) => { window.__matchVisualizer.video.currentTime = time; }, outside);
    await page.waitForFunction(() => !window.__matchVisualizer.video.seeking && !window.__matchVisualizer.snapshot().tactics.visible);
    record('Analyse tactique : rejeu à 2×, déblocage, arrêt borné et export JSON', 'ok', `${moment.start}–${moment.end} s`);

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
    const trace = phase === 'rejeu et export'
      ? await page.evaluate(() => {
        const app = window.__matchVisualizer;
        const { video } = app;
        const buffered = Array.from({ length: video.buffered.length }, (_, index) => [video.buffered.start(index), video.buffered.end(index)]);
        return { trace: window.__tacticalReplayTrace, time: video.currentTime, paused: video.paused,
          until: app.replay?.end ?? null, frame: window.__tacticalReplayFrame, buffered, recovery: Boolean(app.videoRecovery),
          status: document.querySelector('#job-status')?.textContent };
      }).catch(() => null)
      : null;
    record(`Analyse tactique : ${phase}`, 'échec', `${error.stack ?? error.message}${trace ? `\n${JSON.stringify(trace)}` : ''}`);
  } finally {
    await context.close();
  }
}
