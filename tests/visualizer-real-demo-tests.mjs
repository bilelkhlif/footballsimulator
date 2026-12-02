/**
 * Vidéo réelle sous la racine et sous le chemin GitHub Pages, sans serveur d'analyse.
 * Assistance à l'implémentation : voir ATTRIBUTION.md (§4).
 */

/**
 * Vérifie le vrai média licencié, son suivi exporté et les interactions WebGPU.
 * @param {import('playwright-core').Browser} browser
 * @param {{root: string, subPath: string}} urls
 * @param {Function} record
 * @responsable Bilel Khlif
 * @date 2026-11-25
 * @role Tests de bout en bout — démonstration réelle et crédits
 */
export async function testRealDemo(browser, urls, record) {
  for (const [scope, url] of Object.entries(urls)) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await context.route('http://127.0.0.1:8765/**', (route) => route.abort('connectionrefused'));
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
    try {
      await page.goto(`${url}visualizer.html`);
      await page.waitForFunction(() => {
        const state = window.__matchVisualizer?.snapshot();
        return state?.webgpu && state.window && document.getElementById('match-video').readyState >= 2;
      });
      const initial = await page.evaluate(() => ({ ...window.__matchVisualizer.snapshot(),
        credit: document.querySelector('.vz-media-credit')?.textContent,
        links: [...document.querySelectorAll('.vz-media-credit a')].map((link) => link.href) }));
      record(`Vidéo réelle archivée (${scope}) : ouverte sans Python, auteur et licence accessibles`,
        initial.analysis === 'samsunspor-altinordu-2023' && initial.mode === 'demo' && initial.webgpu
          && initial.credit?.includes('𐰇𐱅𐰚𐰤') && initial.links.includes('https://creativecommons.org/licenses/by-sa/4.0/')
          && initial.calibrationCheck === 'approximate' && initial.gallery.length === 7
          && initial.gallery[0].id === 'samsunspor-altinordu-2023' && initial.gallery[0].pressed ? 'ok' : 'échec',
        JSON.stringify({ analysis: initial.analysis, mode: initial.mode, webgpu: initial.webgpu,
          credit: initial.credit, links: initial.links, gallery: initial.gallery }));
      // Contrôle visuel des équipes : verdict et indicateur sur chaque carte réelle, sans saisie manuelle des taux.
      const teamCards = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('#demo-gallery .vz-match')].map((card) => {
        const badge = card.querySelector('.vz-match__verdict[data-kind="teams"]');
        return [card.dataset.demoId, { verdict: badge?.dataset.verdict ?? null, tone: badge?.dataset.tone ?? null }];
      })));
      record(`Vidéo réelle (${scope}) : verdicts et indicateurs des équipes dans la galerie`,
        teamCards['samsunspor-trabzonspor-2025']?.tone === 'good' && teamCards['samsunspor-rizespor-2024']?.tone === 'good'
          && teamCards['samsunspor-altinordu-2023']?.verdict === 'wrong' && teamCards['samsunspor-altinordu-2023']?.tone === 'bad'
          && teamCards['match-synthetique']?.verdict === 'exact'
          && Object.values(teamCards).every((card) => card.verdict) ? 'ok' : 'échec', JSON.stringify(teamCards));

      await page.click('#play');
      await page.waitForFunction(() => document.getElementById('match-video').currentTime > 2);
      await page.evaluate(() => document.getElementById('match-video').pause());
      let synchronized = true;
      const samples = [];
      for (const time of [4.02, 12.5, 20.1]) {
        await page.evaluate((value) => { document.getElementById('match-video').currentTime = value; }, time);
        await page.waitForFunction((value) => {
          const state = window.__matchVisualizer.snapshot();
          return !document.getElementById('match-video').seeking && state.window?.from <= value && state.window?.to >= value
            && Math.abs(state.sampleTime - value) <= 0.08;
        }, time);
        const state = await page.evaluate(() => window.__matchVisualizer.snapshot());
        synchronized &&= state.objects.length > 0 && state.overlay.placed > 0 && Math.abs(state.analysedTime - time) <= 0.12;
        samples.push({ time: state.currentTime, tracking: state.analysedTime, placed: state.overlay.placed });
      }
      record(`Vidéo réelle (${scope}) : lecture et trois recherches synchronisent vidéo, suivi et pions`, synchronized ? 'ok' : 'échec', JSON.stringify(samples));

      const target = await page.evaluate(() => {
        const overlay = window.__matchVisualizer.overlay;
        const canvas = overlay.renderer.domElement.getBoundingClientRect();
        const points = [...overlay.pools.values()].flatMap((pool) => pool.players).filter((player) => player.visible).map((player) => {
          const point = player.getWorldPosition(player.position.clone());
          point.y += 0.012;
          point.project(overlay.camera);
          return { id: player.userData.trackId, x: canvas.left + (point.x + 1) / 2 * canvas.width,
            y: canvas.top + (1 - point.y) / 2 * canvas.height };
        }).filter((point) => point.x > canvas.left && point.x < canvas.right && point.y > canvas.top && point.y < canvas.bottom);
        for (const point of points) point.distance = Math.min(...points.filter((other) => other !== point).map((other) => Math.hypot(other.x - point.x, other.y - point.y)));
        return points.sort((a, b) => b.distance - a.distance)[0];
      });
      if (!target) throw new Error('Aucun pion réel visible et sélectionnable.');
      await page.mouse.click(target.x, target.y);
      await page.waitForFunction((id) => window.__matchVisualizer.selectedId === id, target.id);
      const cameraBefore = await page.evaluate(() => window.__matchVisualizer.overlay.camera.position.toArray());
      await page.mouse.wheel(0, -300);
      await page.waitForTimeout(300);
      const interactive = await page.evaluate((before) => ({ selected: window.__matchVisualizer.selectedId,
        zoomed: window.__matchVisualizer.overlay.camera.position.toArray().some((value, index) => Math.abs(value - before[index]) > 1e-4) }), cameraBefore);
      record(`Vidéo réelle (${scope}) : sélection d'un pion et zoom du terrain 3D`, interactive.selected === target.id && interactive.zoomed ? 'ok' : 'échec', JSON.stringify(interactive));

      await page.reload();
      await page.waitForFunction(() => window.__matchVisualizer?.snapshot().analysis === 'samsunspor-altinordu-2023' && window.__matchVisualizer.snapshot().window);
      // Changements rapides par la galerie, sans attendre : seul le dernier clic doit l'emporter.
      for (const id of ['bresil-afrique-du-sud-2016', 'match-synthetique', 'samsunspor-altinordu-2023', 'france-allemagne-2018']) {
        await page.click(`#demo-gallery .vz-match[data-demo-id="${id}"]`);
      }
      await page.waitForFunction(() => {
        const state = window.__matchVisualizer.snapshot();
        return state.analysis === 'france-allemagne-2018' && state.window && document.getElementById('match-video').readyState >= 2;
      });
      await page.evaluate(() => { document.getElementById('match-video').currentTime = 12.5; });
      await page.waitForFunction(() => {
        const state = window.__matchVisualizer.snapshot();
        return !document.getElementById('match-video').seeking && Math.abs(state.sampleTime - 12.5) <= 0.08 && state.objects.length > 0;
      });
      const masked = await page.evaluate(() => ({ ...window.__matchVisualizer.snapshot(),
        note: !document.getElementById('pitch-mask-note').hidden && document.getElementById('pitch-mask-note').textContent,
        position: document.getElementById('frame-calibration').textContent,
        video: document.getElementById('match-video').currentSrc,
        pressed: [...document.querySelectorAll('#demo-gallery .vz-match[aria-pressed="true"]')].map((card) => card.dataset.demoId) }));
      record(`Vidéo réelle (${scope}) : changements rapides par la galerie, dernier match ouvert, calibration rejetée masquée en 3D`,
        masked.analysis === 'france-allemagne-2018' && masked.calibrationCheck === 'rejected' && masked.overlay?.placed === 0
          && masked.objects.length > 0 && masked.note?.includes('ligne de but') && masked.position.includes('rejetée')
          && masked.video.includes('france-allemagne-2018/video.mp4') && masked.pressed.join() === 'france-allemagne-2018' ? 'ok' : 'échec',
        JSON.stringify({ analysis: masked.analysis, check: masked.calibrationCheck, placed: masked.overlay?.placed,
          objects: masked.objects.length, pressed: masked.pressed, video: masked.video.split('/').slice(-2).join('/') }));
      await page.selectOption('#demo-select', 'match-synthetique');
      await page.waitForFunction(() => window.__matchVisualizer.snapshot().analysis === 'match-synthetique' && document.getElementById('match-video').readyState >= 2);
      const syntheticDuration = await page.evaluate(() => document.getElementById('match-video').duration);
      const unmasked = await page.evaluate(() => window.__matchVisualizer.snapshot().calibrationCheck);
      await page.selectOption('#demo-select', 'samsunspor-altinordu-2023');
      await page.waitForFunction(() => window.__matchVisualizer.snapshot().analysis === 'samsunspor-altinordu-2023' && window.__matchVisualizer.snapshot().window);
      record(`Vidéo réelle (${scope}) : rechargement, changements de démo, synthétique de 36 s conservée, aucune erreur`,
        Math.abs(syntheticDuration - 36) < 0.1 && unmasked === 'exact' && errors.length === 0 ? 'ok' : 'échec',
        JSON.stringify({ syntheticDuration, unmasked, errors }));
    } catch (error) {
      record(`Vidéo réelle (${scope}) : parcours complet`, 'échec', error.message);
    } finally {
      await context.close();
    }
  }
}

/**
 * Vérifie les démos publiées, y compris quand la page reçoit un lien historique.
 * @param {import('playwright-core').Browser} browser
 * @param {string} url
 * @param {Function} record
 * @param {{packaged?: boolean}} options
 * @responsable Bilel Khlif
 * @date 2026-12-01
 * @role Tests de bout en bout — périmètre public de la galerie
 */
export async function testPublicReferenceGallery(browser, url, record, { packaged = false } = {}) {
  const id = 'soccertrack-m7';
  const name = `Galerie publique (${new URL(url).pathname}) : SoccerTrack réel, crédits et suivi sans Python`;
  const context = await browser.newContext();
  let phase = name;
  try {
    await context.route('http://127.0.0.1:8765/**', (route) => route.abort('connectionrefused'));
    const page = await context.newPage();
    const { matches } = await (await context.request.get(`${url}demo/index.json`)).json();
    const expectedIds = matches.map(({ id }) => id);
    const media = [];
    const errors = [];
    page.on('request', (request) => {
      const file = new URL(request.url()).pathname;
      if (file.includes('/demo/matches/') && /\.(?:mp4|webm|json)$/i.test(file)) media.push(file);
    });
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(`${url}visualizer.html`);
    await page.waitForFunction((id) => {
      const state = window.__matchVisualizer?.snapshot();
      return state?.analysis === id && state.webgpu && state.window
        && document.getElementById('match-video').readyState >= 2;
    }, id);
    const state = await page.evaluate(() => {
      const { analysis, mode, gallery, calibrationCheck } = window.__matchVisualizer.snapshot();
      const credit = document.querySelector('.vz-media-credit');
      return { analysis, mode, calibrationCheck, cards: gallery.map(({ id, pressed }) => ({ id, pressed })),
        credit: credit?.textContent, links: [...(credit?.querySelectorAll('a') ?? [])].map((link) => link.href) };
    });
    const estimatesDisabled = await page.locator('#toggle-arrows').isDisabled();
    await page.click('#play');
    await page.waitForFunction(() => {
      const state = window.__matchVisualizer.snapshot();
      return state.currentTime > 0.5 && state.overlay?.placed >= 10 && Math.abs(state.sampleTime - state.mediaTime) <= 0.08;
    });
    await page.evaluate(() => document.getElementById('match-video').pause());
    const seeks = [];
    for (const time of [18.4, 4.08, 26.8]) {
      await page.evaluate((target) => { document.getElementById('match-video').currentTime = target; }, time);
      await page.waitForFunction((target) => {
        const state = window.__matchVisualizer.snapshot();
        return !document.getElementById('match-video').seeking && Math.abs(state.mediaTime - target) < 0.08
          && Math.abs(state.sampleTime - state.mediaTime) < 0.08 && state.overlay?.placed >= 10;
      }, time);
      seeks.push(await page.evaluate(() => {
        const { mediaTime, sampleTime, overlay } = window.__matchVisualizer.snapshot();
        return { mediaTime, sampleTime, placed: overlay.placed };
      }));
    }
    await page.click('#mode-local');
    await page.waitForFunction(() => document.body.dataset.mode === 'local');
    await page.goto(`${url}visualizer.html?demo=match-synthetique`);
    await page.waitForFunction((id) => window.__matchVisualizer?.snapshot().analysis === id
      && document.getElementById('match-video').readyState >= 2, id);
    const onlyReference = media.length > 0 && media.every((file) => file.includes(`/demo/matches/${id}/`));
    const retiredStatus = packaged ? (await context.request.get(`${url}demo/matches/match-synthetique/video.mp4`)).status() : null;
    const ok = state.mode === 'demo' && state.calibrationCheck === 'approximate'
      && state.cards.map(({ id }) => id).join() === expectedIds.join()
      && state.cards[0].id === id && state.cards[0].pressed
      && state.credit?.includes('Atom Scott, Ikuma Uchida, Kento Kuroda, Yufi Kim et Keisuke Fujii')
      && state.links.includes('https://creativecommons.org/licenses/by/4.0/')
      && state.links.includes('https://drive.google.com/file/d/1ytY7us9G0b04NbEszBex1Bxb9gmt0_2K/view')
      && estimatesDisabled && onlyReference && errors.length === 0 && (!packaged || retiredStatus === 404);
    record(name, ok ? 'ok' : 'échec', JSON.stringify({ ...state, estimatesDisabled, onlyReference, retiredStatus, seeks, errors }));
    for (const { id: candidate, duration } of matches.slice(1)) {
      phase = `Galerie publique (${new URL(url).pathname}) : lecture et recherches (${candidate})`;
      await page.locator(`#demo-gallery [data-demo-id="${candidate}"]`).click();
      await page.waitForFunction((id) => {
        const app = window.__matchVisualizer;
        const state = app.snapshot();
        return app.currentAnalysis === id && app.video.readyState >= 2 && app.video.paused
          && state.webgpu && state.window && document.getElementById('demo-feedback').hidden;
      }, candidate, { timeout: 30000 });
      await page.selectOption('#speed', '2');
      await page.click('#play');
      await page.waitForFunction(() => window.__matchVisualizer.video.currentTime > 0.6
        && window.__matchVisualizer.video.playbackRate === 2 && window.__matchVisualizer.snapshot().overlay?.placed > 0);
      await page.evaluate(() => window.__matchVisualizer.video.pause());
      const positions = [];
      for (const time of [0.8, duration / 2, duration - 0.8]) {
        await page.evaluate((target) => { window.__matchVisualizer.video.currentTime = target; }, time);
        await page.waitForFunction((target) => {
          const { mediaTime, sampleTime, overlay } = window.__matchVisualizer.snapshot();
          return !window.__matchVisualizer.video.seeking && Math.abs(mediaTime - target) < 0.13
            && Math.abs(mediaTime - sampleTime) < 0.08 && overlay?.placed > 0;
        }, time, { timeout: 20000 });
        positions.push(await page.evaluate(() => {
          const { mediaTime, sampleTime, overlay } = window.__matchVisualizer.snapshot();
          return { mediaTime, sampleTime, placed: overlay.placed };
        }));
      }
      const estimatesDisabled = await page.locator('#toggle-arrows').isDisabled();
      record(phase, estimatesDisabled && !errors.length ? 'ok' : 'échec',
        JSON.stringify({ positions, estimatesDisabled, errors }));
    }
  } catch (error) {
    record(phase, 'échec', error.message.split('\n')[0]);
  } finally {
    await context.close();
  }
}
