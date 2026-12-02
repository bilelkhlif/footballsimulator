/**
 * Recette de navigation de la galerie sur téléphone, avec le catalogue historique réservé aux tests.
 * Assistance à l'implémentation : voir ATTRIBUTION.md (§4).
 */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

/**
 * Vérifie le parcours circulaire au clavier et au toucher ainsi que le défilement de la seule rangée.
 * @param {import('playwright-core').Browser} browser
 * @param {string} url serveur du dépôt qui contient les clips de recette historiques
 * @returns {Promise<string>}
 * @responsable Bilel Khlif
 * @date 2026-12-02
 * @role Tests navigateur — galerie du visualiseur
 */
export async function testGalleryNavigation(browser, url) {
  const fixture = new URL('./fixtures/visualizer/reviewed-demo-catalog.json', import.meta.url);
  const catalog = await readFile(fixture, 'utf8');
  const { matches } = JSON.parse(catalog);
  const [first, second, third] = matches;
  const last = matches.at(-1);
  const context = await browser.newContext({ viewport: { width: 390, height: 844 },
    hasTouch: true, isMobile: true, serviceWorkers: 'block' });
  try {
    await context.route(new URL('demo/index.json', url).href, (route) => route.fulfill({
      contentType: 'application/json; charset=utf-8', body: catalog,
    }));
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(`${url}visualizer.html`);
    const waitForMatch = async (id) => {
      await page.waitForFunction((id) => {
        const state = window.__matchVisualizer?.snapshot();
        const video = document.getElementById('match-video');
        return state?.analysis === id && state.window && video.dataset.analysis === id && video.readyState >= 2;
      }, id);
      assert.equal(await page.getByLabel('Matchs', { exact: true }).inputValue(), id);
      assert.deepEqual(await page.locator('#demo-gallery .vz-match[aria-pressed="true"]').evaluateAll(
        (cards) => cards.map((card) => card.dataset.demoId)), [id]);
    };
    const previous = page.getByRole('button', { name: 'Match précédent', exact: true });
    const next = page.getByRole('button', { name: 'Match suivant', exact: true });
    const gallery = page.locator('#demo-gallery');
    await waitForMatch(first.id);
    assert.equal(await gallery.getByRole('button').count(), matches.length);
    const target = await next.boundingBox();
    assert.ok(target.width >= 44 && target.height >= 44, 'Cible tactile minimale de 44 px');
    const { scrollY: initialScrollY, horizontal, oneRow, bodyWidth, windowWidth } = await gallery.evaluate((list) => ({
      scrollY: window.scrollY, horizontal: list.scrollWidth > list.clientWidth,
      oneRow: new Set([...list.children].map((child) => child.offsetTop)).size === 1,
      bodyWidth: document.documentElement.scrollWidth, windowWidth: window.innerWidth,
    }));
    assert.ok(horizontal && oneRow);
    assert.equal(bodyWidth, windowWidth);
    await next.tap();
    await waitForMatch(second.id);
    await page.waitForFunction(() => {
      const row = document.getElementById('demo-gallery');
      const selected = row.querySelector('[aria-pressed="true"]');
      const bounds = row.getBoundingClientRect();
      const card = selected.getBoundingClientRect();
      return row.scrollLeft > 0 && card.left >= bounds.left - 1 && card.right <= bounds.right + 1;
    });
    assert.equal(await page.evaluate(() => window.scrollY), initialScrollY);

    await previous.press('Enter');
    await waitForMatch(first.id);
    await previous.press('Enter');
    await waitForMatch(last.id);
    await next.press('Space');
    await waitForMatch(first.id);
    await page.locator(`#demo-gallery .vz-match[data-demo-id="${third.id}"]`).press('Enter');
    await waitForMatch(third.id);
    assert.deepEqual(errors, []);
    return `${matches.length} cartes sur une rangée ; toucher, Entrée et Espace ; carte active visible sans déplacer la vidéo`;
  } finally {
    await context.close();
  }
}
