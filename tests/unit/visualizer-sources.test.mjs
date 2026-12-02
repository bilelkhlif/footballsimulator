/**
 * Tests des deux sources du visualiseur : démonstration statique (sur l'export réel de demo/) et
 * serveur local. Ils vérifient la lecture par fenêtres sans serveur, la mémoire bornée, le refus des
 * exports abîmés ou sortant de leur dossier, et l'adresse des requêtes vers un serveur local.
 * Assistance à l'implémentation : voir ATTRIBUTION.md (§4).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { StaticAnalysisSource, StaticDataError, catalogProblems, isRelativeFile, manifestProblems }
  from '../../src/visualizer/static-source.mjs';
import { DEFAULT_SERVER_URL, LocalAnalysisSource, normaliseServerUrl } from '../../src/visualizer/local-source.mjs';
import { PagedTrackingStore } from '../../src/visualizer/paged-tracking-store.mjs';
import { describeCalibration, describeIdentityCheck } from '../../src/visualizer/format.mjs';

/** Adresse fictive du site ; les fichiers viennent du dossier demo/ du dépôt. */
const SITE = 'https://exemple.test/footballsimulator/';
const DEMO = new URL('../../demo/', import.meta.url);
const FIXTURE_CATALOG = readFileSync(new URL('../fixtures/visualizer/reviewed-demo-catalog.json', import.meta.url));
const PUBLIC_ID = 'soccertrack-m7';

/**
 * Faux fetch qui sert les fichiers du dépôt sous SITE, avec des modifications choisies par le test.
 * @param {{alter?: (path: string, bytes: Buffer) => Buffer|null, log?: string[]}} [options]
 * @returns {(url: string) => Promise<Response>}
 * @responsable Bilel Khlif
 * @date 2026-11-24
 * @role Tests du visualiseur — sources de données
 */
function siteFetcher({ alter = (_path, bytes) => bytes, log = [], fixture = true } = {}) {
  return async (url) => {
    const path = url.slice(`${SITE}demo/`.length);
    log.push(path);
    let bytes;
    try {
      bytes = path === 'index.json' && fixture ? FIXTURE_CATALOG : readFileSync(fileURLToPath(new URL(path, DEMO)));
    } catch {
      return new Response('introuvable', { status: 404 });
    }
    const body = alter(path, bytes);
    return body === null ? new Response('introuvable', { status: 404 }) : new Response(body, { status: 200 });
  };
}

/**
 * Source de démonstration sur le dépôt réel.
 * @param {object} [options]
 * @returns {StaticAnalysisSource}
 * @responsable Bilel Khlif
 * @date 2026-11-24
 * @role Tests du visualiseur — sources de données
 */
function demoSource(options = {}) {
  return new StaticAnalysisSource(`${SITE}demo/index.json`, { fetcher: siteFetcher(options), cacheSize: options.cacheSize });
}

test('démonstration publique réelle : catalogue, manifeste, vidéo et affiche relatives', async () => {
  const source = demoSource({ fixture: false });
  const demos = await source.listAnalyses();
  const { matches } = JSON.parse(readFileSync(new URL('media-licenses.json', DEMO), 'utf8'));
  assert.deepEqual(demos.map(({ id, kind }) => [id, kind]).sort(),
    Object.entries(matches).filter(([, review]) => review.publication).map(([id]) => [id, 'analysis']).sort());
  const [demo] = demos;
  assert.equal(demo.id, PUBLIC_ID);
  assert.equal(demo.status, 'done');
  const manifest = await source.getTrackingManifest(demo.id);
  assert.equal(manifest.format, 'football-tracking');
  assert.equal(manifest.exportFormat, 'football-tracking-static');
  assert.equal(manifest.complete, true);
  assert.equal(manifest.provenance.kind, 'analysis');
  assert.equal(manifest.provenance.media.licenseUrl, 'https://creativecommons.org/licenses/by/4.0/');
  assert.equal(source.videoUrl(demo.id), `${SITE}demo/matches/${PUBLIC_ID}/video.mp4`);
  assert.equal(source.posterUrl(demo.id), `${SITE}demo/matches/${PUBLIC_ID}/poster.jpg`);
  assert.equal(source.videoCrossOrigin(), null);
});

test('les requêtes annulées ne remplacent ni n’effacent le résultat d’une nouvelle sélection', async () => {
  for (const resource of ['manifest.json', 'tracks.json', 'chunks/00000.json']) {
    const id = 'samsunspor-altinordu-2023';
    const fetch = siteFetcher();
    let release;
    let started;
    const stalled = new Promise((resolve) => { release = resolve; });
    const firstStarted = new Promise((resolve) => { started = resolve; });
    let hits = 0;
    const source = new StaticAnalysisSource(`${SITE}demo/index.json`, {
      fetcher: async (url, options) => {
        if (url.endsWith(`/${id}/${resource}`) && ++hits === 1) {
          started();
          await stalled;
        }
        return fetch(url, options);
      },
    });
    const controller = new AbortController();
    const load = resource === 'manifest.json' ? (signal) => source.getTrackingManifest(id, { signal })
      : (signal) => source.getTrackingWindow(id, 0, 2, { signal });
    const discarded = assert.rejects(load(controller.signal), { name: 'AbortError' });
    await firstStarted;
    controller.abort();
    try {
      const current = await load(new AbortController().signal);
      assert.ok(current);
      assert.equal(hits, 2, resource);
    } finally {
      release();
    }
    await discarded;
    await load();
    assert.equal(hits, 2, `cache de ${resource}`);
  }
});

test('les textes livrés pour la démonstration réelle conservent leur ponctuation et accents UTF-8', async () => {
  const source = demoSource({ fixture: false });
  const [demo] = await source.listAnalyses();
  const manifest = await source.getTrackingManifest(demo.id);
  assert.equal(demo.category, 'Match réel · vue panoramique');
  assert.equal(demo.credit, 'SoccerTrack v2 · CC BY 4.0');
  assert.match(demo.description, /Coup d’envoi.*Détections.*l’extrait.*positions estimées/);
  assert.match(demo.calibrationCheck.note, /images contrôlées.*appariés à.*l’écart médian/);
  assert.match(demo.teamCheck.note, /appariés correctement classés.*rôles.*détections/);
  const delivered = [demo.name, demo.description, demo.category, demo.credit, demo.calibrationCheck.note,
    demo.teamCheck.note, ...manifest.limitations, ...Object.values(manifest.provenance.media)];
  for (const copy of delivered) {
    assert.doesNotMatch(copy, /[\p{L}]\?[\p{L}]|\s\?\s|\uFFFD|Ã[©¨§®]|Â\u00a0/u);
  }
});

test('catalogue historique : provenance des analyses réelles et crédits distincts de la démo synthétique', async () => {
  const source = demoSource();
  const demos = await source.listAnalyses();
  const [demo] = demos;
  // Le catalogue de recette historique garde son ordre et ses verdicts d'origine.
  assert.equal(demo.id, 'samsunspor-altinordu-2023');
  assert.equal(demo.calibrationCheck.verdict, 'approximate');
  assert.equal(demo.category, 'Vue large');
  assert.match(demo.thumbnailUrl, /\/demo\/matches\/samsunspor-altinordu-2023\/thumbnail\.jpg$/);
  assert.equal(typeof demo.quality.implausibleSpeedShare, 'number');
  const manifest = await source.getTrackingManifest(demo.id);
  assert.equal(manifest.provenance.kind, 'analysis');
  assert.equal(manifest.provenance.media.author, '𐰇𐱅𐰚𐰤');
  assert.equal(manifest.provenance.media.licenseUrl, 'https://creativecommons.org/licenses/by-sa/4.0/');
  assert.equal(manifest.source.duration, 29.8);
  const window = await source.getTrackingWindow(demo.id, 2, 4);
  assert.ok(window.frames.some((frame) => frame.objects.some((object) => object.pitch)));
  // Calibrations rejetées au contrôle visuel : signalées dans le catalogue, données intactes.
  for (const id of ['france-allemagne-2018', 'bresil-afrique-du-sud-2016']) {
    const entry = demos.find((candidate) => candidate.id === id);
    assert.equal(entry.calibrationCheck.verdict, 'rejected', id);
    assert.ok(entry.calibrationCheck.note.length > 20, id);
  }
  const france = await source.getTrackingManifest('france-allemagne-2018');
  assert.equal(france.provenance.media.author, 'Like tears in rain');
  assert.equal(demos.at(-1).id, 'match-synthetique');
  assert.equal(demos.at(-1).calibrationCheck.verdict, 'exact');
  // Équipes : verdict du contrôle visuel sur chaque démonstration ; taux lus dans les mesures de l'analyse.
  assert.equal(demo.teamCheck.verdict, 'wrong', 'Altınordu : arbitres contre joueurs');
  assert.ok(demos.every((entry) => entry.teamCheck && entry.teamCheck.note.length > 20), 'verdict et constat partout');
  for (const id of ['samsunspor-trabzonspor-2025', 'samsunspor-rizespor-2024', 'samsunspor-fenerbahce-2025']) {
    const entry = demos.find((candidate) => candidate.id === id);
    assert.ok(['verified', 'partial'].includes(entry.teamCheck.verdict), id);
    assert.ok(entry.quality.knownTeamShare >= 0.9 && entry.quality.teamMajorityShare <= 0.7, id);
    assert.equal(entry.calibrationCheck.verdict, 'rejected', id);
    const manifest = await source.getTrackingManifest(id);
    assert.equal(manifest.provenance.media.author, '𐰇𐱅𐰚𐰤', id);
  }
});

test('démonstration : fenêtre comme l\'API locale, voisines comprises, trajectoires présentes et sélection', async () => {
  const source = demoSource();
  const window = await source.getTrackingWindow('match-synthetique', 9.5, 21.5, { selectedId: 1 });
  const times = window.frames.map((frame) => frame.time);
  assert.ok(times[0] < 9.5 && times.at(-1) > 21.5, 'une image voisine de chaque côté pour l\'interpolation');
  assert.ok(times.slice(1, -1).every((time) => time >= 9.5 && time <= 21.5));
  assert.ok(times.every((time, index) => index === 0 || time > times[index - 1]), 'instants croissants à travers les segments');
  const ids = new Set(window.frames.flatMap((frame) => frame.objects.map((object) => object.id)));
  assert.ok(window.tracks.every((track) => ids.has(track.id) || track.id === 1));
  assert.ok(window.tracks.some((track) => track.id === 1), 'la sélection a son résumé même hors de la fenêtre');
  await assert.rejects(source.getTrackingWindow('match-synthetique', 0, 31), StaticDataError);
});

test('démonstration : mémoire bornée, segments réutilisés, voisin chargé seulement s’il le faut', async () => {
  const log = [];
  const source = new StaticAnalysisSource(`${SITE}demo/index.json`, { fetcher: siteFetcher({ log }), cacheSize: 2 });
  const chunkLoads = () => log.filter((path) => path.includes('chunks/'));
  await source.getTrackingWindow('match-synthetique', 0, 12);
  assert.deepEqual(chunkLoads(), ['matches/match-synthetique/chunks/00000.json', 'matches/match-synthetique/chunks/00001.json'],
    'l’image suivant 12 s est déjà dans le segment 10–20 s');
  await source.getTrackingWindow('match-synthetique', 0, 12);
  assert.equal(chunkLoads().length, 2, 'fenêtre identique servie par le cache');
  const late = await source.getTrackingWindow('match-synthetique', 20, 32);
  assert.ok(late.frames[0].time < 20, 'segment précédent chargé pour l’image voisine');
  assert.ok(source.chunks.size <= 2, 'au plus deux segments décodés en mémoire');
  await source.getTrackingWindow('match-synthetique', 0, 12);
  assert.ok(chunkLoads().length > 4, 'segments évincés relus');
});

test('démonstration : le contact scénarisé arrive au visualiseur sans équipe ni vitesse affirmées', async () => {
  const source = demoSource();
  const manifest = await source.getTrackingManifest('match-synthetique');
  const store = new PagedTrackingStore(manifest, (from, to, options) => source.getTrackingWindow('match-synthetique', from, to, options));
  const [contact] = manifest.metrics.identity.scriptedContacts;
  await store.ensureTime(contact.start + 0.4);
  const sample = store.sample(contact.start + 0.4);
  const uncertain = sample.objects.filter((object) => object.identity === 'uncertain');
  assert.ok(uncertain.length >= 1);
  assert.ok(uncertain.every((object) => object.team === null && contact.tracks.includes(object.id)));
  assert.match(describeIdentityCheck(manifest.metrics.identity), /synthétiques.*scénarisé.*aucun contrôle par l'IA/);
  assert.match(describeCalibration(sample.frame.calibration), /exacte par construction/);
});

test('démonstration : fichier abîmé, manquant ou hors du dossier refusé avec un message lisible', async () => {
  const tampered = demoSource({ alter: (path, bytes) => (path.endsWith('00001.json') ? Buffer.from(bytes.toString().replace('"time":10.0', '"time":10.04')) : bytes) });
  await assert.rejects(tampered.getTrackingWindow('match-synthetique', 9, 12), /abîmé.*empreinte/);
  const missing = demoSource({ alter: (path, bytes) => (path.endsWith('tracks.json') ? null : bytes) });
  await assert.rejects(missing.getTrackingWindow('match-synthetique', 0, 5), /manquant/);
  const escaping = demoSource({ alter: (path, bytes) => (path === 'index.json'
    ? Buffer.from(bytes.toString().replace('"matches/match-synthetique/"', '"../secret/"')) : bytes) });
  await assert.rejects(escaping.listAnalyses(), /Catalogue de démonstration invalide/);
  const wrongFormat = demoSource({ alter: (path, bytes) => (path.endsWith('manifest.json')
    ? Buffer.from(bytes.toString().replace('football-tracking-static', 'autre-format')) : bytes) });
  await assert.rejects(wrongFormat.getTrackingManifest('match-synthetique'), /Export de démonstration invalide/);
});

test('démonstration : contrôles des adresses, du catalogue et du manifeste', () => {
  for (const ok of ['chunks/00000.json', 'video.mp4', 'matches/match-synthetique/']) {
    assert.equal(isRelativeFile(ok), true, ok);
  }
  for (const bad of ['../x', 'a/../../b', '/etc/passwd', 'C:/Users/x', 'C:\\x', 'https://autre.test/x', 'file:///x', './x', '',
    '//serveur/partage/x.json', '\\\\serveur\\partage\\x.json', 'D:dehors.json', 'chunks/x.json:flux', '.', 'x\0.json']) {
    assert.equal(isRelativeFile(bad), false, bad);
  }
  assert.deepEqual(catalogProblems(JSON.parse(readFileSync(new URL('index.json', DEMO), 'utf8'))), []);
  const manifest = JSON.parse(readFileSync(new URL('matches/match-synthetique/manifest.json', DEMO), 'utf8'));
  assert.deepEqual(manifestProblems(manifest), []);
  assert.match(manifestProblems({ ...manifest, complete: false }).join(), /incomplète/);
});

test('serveur local : seules les adresses de la boucle locale sont acceptées', () => {
  assert.equal(normaliseServerUrl('http://127.0.0.1:8765'), 'http://127.0.0.1:8765/');
  assert.equal(normaliseServerUrl(' http://localhost:9000/visualizer.html '), 'http://localhost:9000/');
  assert.equal(normaliseServerUrl('http://[::1]:8765'), 'http://[::1]:8765/');
  for (const bad of ['http://192.168.1.10:8765', 'https://exemple.test', 'ftp://127.0.0.1', 'http://user:pw@127.0.0.1:8765', 'nimporte']) {
    assert.equal(normaliseServerUrl(bad), null, bad);
  }
  assert.equal(DEFAULT_SERVER_URL, 'http://127.0.0.1:8765/');
});

test('serveur local : requêtes vers le serveur choisi, en CORS seulement s\'il est une autre origine', async () => {
  const calls = [];
  const fetcher = async (url, init) => {
    calls.push({ url, mode: init?.mode, method: init?.method });
    return new Response(JSON.stringify({ ok: true, device: 'cpu' }), { status: 200 });
  };
  const remote = new LocalAnalysisSource('http://127.0.0.1:8765/', { fetcher, pageOrigin: 'https://bilelkhlif.github.io' });
  assert.deepEqual(await remote.getHealth(), { ok: true, device: 'cpu' });
  await remote.interruptAnalysis('20261124-000000-abcdef');
  assert.deepEqual(calls, [
    { url: 'http://127.0.0.1:8765/api/health', mode: 'cors', method: undefined },
    { url: 'http://127.0.0.1:8765/api/analyses/20261124-000000-abcdef/interrupt', mode: 'cors', method: 'POST' },
  ]);
  assert.equal(remote.videoUrl('a b'), 'http://127.0.0.1:8765/api/analyses/a%20b/video');
  assert.equal(remote.videoCrossOrigin(), 'anonymous');
  const same = new LocalAnalysisSource('http://127.0.0.1:8765/', { fetcher, pageOrigin: 'http://127.0.0.1:8765' });
  assert.equal(same.videoCrossOrigin(), null);
  const unreachable = new LocalAnalysisSource('http://127.0.0.1:1/', { fetcher: async () => { throw new TypeError('Failed to fetch'); } });
  assert.equal(await unreachable.getHealth(), null, 'serveur arrêté : état « indisponible », pas d\'exception');
});
