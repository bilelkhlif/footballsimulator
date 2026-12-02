/**
 * Recette du visualiseur SoccerTrack sur trois tailles du paquet Pages.
 * Assistance à l'implémentation : voir ATTRIBUTION.md (§4).
 */
import assert from 'node:assert/strict';
import { mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { installGpuProof, pitchPixels } from './iwer-webgpu-poc.mjs';
import { preparePages } from './prepare-pages.mjs';
import { startServer } from './serve.mjs';

const VIEWPORTS = [
  { name: 'desktop', viewport: { width: 1440, height: 960 }, hasTouch: false },
  { name: 'tablette', viewport: { width: 1024, height: 1112 }, hasTouch: true },
  { name: 'mobile', viewport: { width: 390, height: 844 }, hasTouch: true },
];

/**
 * Vérifie la disposition, le clavier et les contrôles visibles sur l'extrait public.
 * @param {import('playwright-core').Browser} browser
 * @param {string} url
 * @param {string} [screenshotDirectory]
 * @returns {Promise<string[]>} preuves par zone de visualisation
 * @responsable Bilel Khlif
 * @date 2026-12-01
 * @role Tests navigateur — barre du terrain 3D, captures et mise en page
 */
export async function testVisualizerToolbar(browser, url, screenshotDirectory) {
  const results = [];
  if (screenshotDirectory) await mkdir(screenshotDirectory, { recursive: true });
  for (const { name, viewport, hasTouch } of VIEWPORTS) {
    const context = await browser.newContext({ viewport, hasTouch, isMobile: hasTouch, serviceWorkers: 'block' });
    try {
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      await page.addInitScript(installGpuProof);
      await page.goto(`${url}visualizer.html`);
      await page.waitForFunction(() => {
        const state = window.__matchVisualizer?.snapshot();
        return state?.analysis === 'soccertrack-m7' && state.webgpu && state.window
          && document.querySelector('#match-video').readyState >= 2;
      }).catch(async (error) => {
        const state = await page.evaluate(() => window.__matchVisualizer?.snapshot());
        throw new Error(`${name}: visualiseur indisponible : ${JSON.stringify({ state, errors })}`, { cause: error });
      });
      await page.evaluate(() => { document.querySelector('#match-video').currentTime = 24.96; });
      await page.waitForFunction(() => {
        const state = window.__matchVisualizer.snapshot();
        return Math.abs(state.sampleTime - 24.96) < .08 && state.overlay?.placed > 10;
      });

      const initial = await page.evaluate(() => {
        const stage = document.querySelector('#stage').getBoundingClientRect();
        const pitch = document.querySelector('#pitch-panel').getBoundingClientRect();
        const sidebar = document.querySelector('.vz-side').getBoundingClientRect();
        const gallery = document.querySelector('#demo-gallery-section').getBoundingClientRect();
        const selector = document.querySelector('#demo-controls').getBoundingClientRect();
        const row = document.querySelector('#demo-gallery');
        return { stageWidth: stage.width, stageTop: stage.top, pitchWidth: pitch.width, stacked: stage.bottom <= pitch.top,
          videoFirst: sidebar.top >= stage.bottom, galleryHeight: gallery.height, integrated: selector.bottom <= stage.top
            && stage.bottom < gallery.top && gallery.bottom <= pitch.top && getComputedStyle(row).overflowX === 'auto',
          viewportWidth: window.innerWidth, pageWidth: document.documentElement.scrollWidth };
      });
      assert.ok(initial.stacked && initial.videoFirst, `${name}: terrain distinct et vidéo en premier`);
      assert.ok(initial.stageWidth >= initial.pitchWidth && initial.stageWidth >= viewport.width * .94, `${name}: vidéo dominante`);
      if (name === 'mobile') assert.ok(initial.stageTop < 180, `${name}: vidéo proche du haut (${initial.stageTop} px)`);
      assert.ok(initial.integrated, `${name}: sélecteur avant la vidéo, galerie défilante après les commandes`);
      assert.ok(initial.galleryHeight <= 120, `${name}: galerie compacte (${initial.galleryHeight} px)`);
      assert.equal(initial.pageWidth, initial.viewportWidth, `${name}: aucun débordement horizontal`);
      assert.ok(await pitchPixels(page, '#pitch-view canvas') > 100, `${name}: pixels visibles du terrain WebGPU`);
      assert.equal(await page.getByLabel('Matchs', { exact: true }).inputValue(), 'soccertrack-m7');
      const activeCard = page.locator('#demo-gallery .vz-match[aria-pressed="true"]');
      assert.equal(await activeCard.getAttribute('data-demo-id'), 'soccertrack-m7');
      await page.waitForFunction(() => document.querySelector('#demo-gallery .vz-match[aria-pressed="true"] img')?.naturalWidth > 0);
      const provenance = page.locator('#provenance-panel > summary');
      const license = page.locator('#provenance-banner a').filter({ hasText: 'CC BY 4.0' });
      await provenance.waitFor({ state: 'visible' });
      assert.equal(await license.isHidden(), true);
      await provenance.focus();
      await provenance.press('Enter');
      assert.equal(await license.isVisible(), true);
      assert.equal(await license.getAttribute('href'), 'https://creativecommons.org/licenses/by/4.0/');
      await provenance.press('Enter');
      assert.equal(await license.isHidden(), true);
      await provenance.evaluate((summary) => summary.blur());

      const more = page.locator('#pitch-tools-toggle');
      const menu = page.locator('#pitch-tools');
      const placement = page.locator('#toggle-pitch-overlay');
      const capture = async (suffix) => {
        if (!screenshotDirectory) return;
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.screenshot({ path: path.join(screenshotDirectory, `visualiseur-${name}${suffix}.png`), fullPage: true });
      };
      await capture('');
      assert.equal(await menu.isHidden(), true);
      await more.focus();
      await more.press('Enter');
      assert.equal(await more.getAttribute('aria-expanded'), 'true');
      await page.keyboard.press('Tab');
      assert.equal(await page.evaluate(() => document.activeElement.id), 'toggle-lock');
      assert.equal(await page.locator('#toggle-auto').isHidden(), true);
      assert.equal(await page.locator('#toggle-arrows').isDisabled(), true);
      await page.keyboard.press('Escape');
      assert.equal(await menu.isHidden(), true);
      assert.equal(await page.evaluate(() => document.activeElement.id), 'pitch-tools-toggle');

      await placement.click();
      assert.equal(await placement.getAttribute('aria-pressed'), 'true');
      const bar = await page.locator('#pitch-panel-bar').evaluate((element) => ({
        background: getComputedStyle(element).backgroundColor, height: element.offsetHeight,
        buttons: [...element.querySelectorAll(':scope > button')].map((button) => button.getBoundingClientRect().height),
      }));
      assert.ok(Number(bar.background.match(/[\d.]+(?=\))/)?.[0]) < .35, `${name}: barre réellement translucide`);
      assert.equal(bar.buttons.length, 3, `${name}: seules les commandes principales restent visibles`);
      assert.ok(bar.height <= 56, `${name}: barre sur une seule ligne`);
      if (hasTouch) assert.ok(bar.buttons.every((height) => height >= 44), `${name}: cibles tactiles de 44 px`);
      await more.click();
      assert.equal(await page.locator('#toggle-auto').isVisible(), true);
      await capture('-incruste');
      const outside = await page.locator('#play').boundingBox();
      await page.mouse.move(outside.x + outside.width / 2, outside.y + outside.height / 2);
      await page.mouse.down();
      assert.equal(await menu.isHidden(), true);
      await page.mouse.move(0, 0);
      await page.mouse.up();

      const minimize = page.locator('#pitch-minimise');
      const restore = page.locator('#pitch-restore');
      await minimize.click();
      assert.equal(await page.locator('#pitch-panel').isHidden(), true);
      assert.equal(await page.evaluate(() => document.activeElement.id), 'pitch-restore');
      await restore.click();
      assert.equal(await page.locator('#pitch-panel').isVisible(), true);
      assert.equal(await page.evaluate(() => document.activeElement.id), 'pitch-minimise');
      await placement.click();
      assert.equal(await placement.getAttribute('aria-pressed'), 'false');
      assert.equal(await page.locator('#pitch-dock').isVisible(), true);
      assert.deepEqual(errors, []);
      const { attempts, xrLayerAttempts, gpuErrors } = await page.evaluate(() => window.__iwerGpuProof);
      assert.deepEqual([attempts, xrLayerAttempts, gpuErrors], [[], [], []]);
      results.push(`${name} ${viewport.width} × ${viewport.height} · vidéo ${Math.round(initial.stageWidth)} px · galerie ${Math.round(initial.galleryHeight)} px · barre ${bar.height} px`);
    } finally {
      await context.close();
    }
  }
  return results;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [packageDirectory, screenshots] = process.argv.slice(2);
  const root = packageDirectory ? path.resolve(packageDirectory) : preparePages();
  const server = await startServer({ root, basePath: '/footballsimulator/' });
  try {
    const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL ?? 'chrome', headless: true, args: ['--enable-unsafe-webgpu'] });
    try {
      for (const entry of await testVisualizerToolbar(browser, server.url, screenshots)) console.log(`PASS ${entry}`);
    } finally {
      await browser.close();
    }
  } finally {
    await server.close();
    if (!packageDirectory) await rm(root, { recursive: true, force: true, maxRetries: 5 });
  }
}
