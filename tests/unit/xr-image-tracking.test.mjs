/**
 * Contrôle du repère imprimé, de son chargement et de l'adaptation des résultats WebXR.
 * Les poses proviennent d'un double d'API. Aucun appareil natif ne participe à cette suite.
 * Assistance à l'implémentation : voir ATTRIBUTION.md (§4).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { SURFACE_OFFSET } from '../../src/ar/ar-placement.mjs';
import {
  XR_MARKER_WIDTH_METERS, markerTrackingFeature, XrImageTracker, XrMarkerAsset,
} from '../../src/ar/xr-image-tracking.mjs';

/**
 * Pose à plat face imprimée vers le haut, dans les axes WebXR définis pour l'image.
 * @param {number} yaw
 * @returns {{x: number, y: number, z: number, w: number}}
 * @responsable Bilel Khlif
 * @date 2026-12-05
 * @role Tests WebXR — orientation du repère imprimé
 */
function horizontalMarker(yaw) {
  const half = Math.SQRT1_2;
  const sin = Math.sin(yaw / 2);
  const cos = Math.cos(yaw / 2);
  return { x: -half * cos, y: half * sin, z: half * sin, w: half * cos };
}

test('les descripteurs de la spécification actuelle et de Chromium ne sont pas mélangés', () => {
  assert.equal(markerTrackingFeature({}), 'marker-tracking');
  assert.equal(markerTrackingFeature({ getTrackedImageScores() {} }), 'image-tracking');
  assert.equal(markerTrackingFeature({ getImageTrackability() {}, getTrackedImageScores() {} }), 'marker-tracking');
});

test('la feuille A4 contient exactement les pixels du repère déclaré à 150 mm', async () => {
  const asset = new URL('../../assets/xr/', import.meta.url);
  const marker = await readFile(new URL('football-marker.png', asset));
  const sheet = await readFile(new URL('football-marker-print.svg', asset), 'utf8');
  assert.equal(marker.readUInt32BE(16), 900);
  assert.equal(marker.readUInt32BE(20), 600);
  assert.match(sheet, /width="210mm" height="297mm" viewBox="0 0 210 297"/);
  assert.match(sheet, /<image x="30" y="64" width="150" height="100"/);
  assert.deepEqual(Buffer.from(sheet.match(/data:image\/png;base64,([A-Za-z0-9+/=]+)/)[1], 'base64'), marker);
  assert.equal(XR_MARKER_WIDTH_METERS, 0.15);
});

test('partage le préchargement et fournit un descripteur synchrone après décodage seulement', async () => {
  let fetches = 0;
  let closed = 0;
  const blob = new Blob(['image']);
  const bitmap = { width: 900, height: 600, close() { closed++; } };
  const asset = new XrMarkerAsset({
    fetchImage: async (url, { signal }) => {
      assert.match(url.pathname, /assets\/xr\/football-marker\.png$/);
      assert.equal(signal.aborted, false);
      fetches++;
      return { ok: true, blob: async () => blob };
    },
    createBitmap: async (value) => {
      assert.equal(value, blob);
      return bitmap;
    },
  });
  assert.equal(asset.descriptor, null);
  const result = asset.prepare();
  assert.equal(asset.prepare(), result);
  assert.equal(asset.status, 'loading');
  assert.equal(asset.descriptor, null);
  assert.equal(await result, true);
  assert.equal(await asset.prepare(), true);
  assert.equal(fetches, 1);
  assert.deepEqual(asset.descriptor, { image: bitmap, widthInMeters: 0.15 });
  assert.equal(asset.status, 'ready');
  asset.close();
  assert.equal(closed, 1);
  assert.equal(asset.descriptor, null);
  assert.equal(asset.status, 'idle');
});

test('annule le téléchargement et libère un bitmap décodé après fermeture', async () => {
  let signal;
  let readyToDecode;
  let finishDecode;
  let closed = 0;
  const decoding = new Promise((resolve) => { readyToDecode = resolve; });
  const bitmap = { width: 900, height: 600, close() { closed++; } };
  const asset = new XrMarkerAsset({
    fetchImage: async (_url, options) => {
      signal = options.signal;
      return { ok: true, blob: async () => new Blob() };
    },
    createBitmap: () => new Promise((resolve) => {
      finishDecode = resolve;
      readyToDecode();
    }),
  });
  const result = asset.prepare();
  await decoding;
  asset.close();
  assert.equal(signal.aborted, true);
  finishDecode(bitmap);
  assert.equal(await result, false);
  assert.equal(closed, 1);
  assert.equal(asset.descriptor, null);
  assert.equal(asset.status, 'idle');
});

test('une erreur de chargement laisse possible une nouvelle tentative', async () => {
  let loads = 0;
  const bitmap = { width: 900, height: 600, close() {} };
  const asset = new XrMarkerAsset({
    fetchImage: () => {
      if (++loads === 1) throw new Error('réseau indisponible');
      return { ok: true, blob: async () => new Blob() };
    },
    createBitmap: async () => bitmap,
  });
  assert.equal(await asset.prepare(), false);
  assert.equal(asset.status, 'failed');
  assert.equal(asset.descriptor, null);
  assert.equal(await asset.prepare(), true);
  assert.equal(asset.descriptor.image, bitmap);
  asset.close();
});

test('aligne le terrain sur le bord droit, attend un repère à plat et suit sa réacquisition', () => {
  const tracker = new XrImageTracker();
  const session = {};
  const referenceSpace = {};
  const imageSpace = {};
  const first = { index: 0, trackingState: 'tracked', imageSpace };
  const frame = { session, getImageTrackingResults: () => [first] };
  const position = { x: 1, y: 0.8, z: -2 };
  const flat = horizontalMarker(Math.PI / 2);
  tracker.start({ session, referenceSpace });
  frame.getPose = (space, base) => {
    assert.equal(space, imageSpace);
    assert.equal(base, referenceSpace);
    return { transform: { position, orientation: flat } };
  };
  const firstPose = tracker.update(frame);
  assert.equal(firstPose.state, 'tracked');
  assert.deepEqual(firstPose.placement.position, { ...position, y: position.y + SURFACE_OFFSET });
  assert.ok(Math.abs(firstPose.placement.rotationY - Math.PI / 2) < 1e-8);

  first.trackingState = 'emulated';
  assert.deepEqual(tracker.update(frame), { state: 'emulated', placement: null });
  first.index = 5;
  assert.deepEqual(tracker.update(frame), { state: 'lost', placement: null });
  first.index = 0;
  first.trackingState = 'tracked';
  frame.getPose = () => ({ transform: { position, orientation: { x: 0, y: 0, z: 0, w: 1 } } });
  assert.deepEqual(tracker.update(frame), { state: 'non-horizontal', placement: null });
  frame.getPose = () => ({ transform: { position, orientation: { x: NaN, y: 0, z: 0, w: 1 } } });
  assert.deepEqual(tracker.update(frame), { state: 'lost', placement: null });
  frame.getPose = () => ({ transform: { position: { x: 2, y: 0.9, z: 1 }, orientation: horizontalMarker(0) } });
  assert.deepEqual(tracker.update(frame), { state: 'tracked', placement: {
    position: { x: 2, y: 0.9 + SURFACE_OFFSET, z: 1 }, rotationY: 0,
  } });

  tracker.stop();
  assert.deepEqual(tracker.update(frame), { state: 'inactive', placement: null });
});

test('une mesure de qualité tardive ne contamine pas la session suivante', async () => {
  const tracker = new XrImageTracker();
  let finishOld;
  const old = { getTrackedImageScores: () => new Promise((resolve) => { finishOld = resolve; }) };
  tracker.start({ session: old, referenceSpace: {} });
  assert.equal(tracker.trackability, 'pending');
  tracker.stop();
  const next = { getImageTrackability: async () => ['trackable'] };
  tracker.start({ session: next, referenceSpace: {} });
  finishOld(['untrackable']);
  await Promise.resolve();
  assert.equal(tracker.trackability, 'trackable');
  assert.deepEqual(tracker.update({ session: old }), { state: 'waiting', placement: null });
  tracker.stop();
  assert.equal(tracker.trackability, 'unknown');
});

test('le descripteur Chromium/ARCore utilise la normale +Y et conserve le même azimut', () => {
  const tracker = new XrImageTracker();
  const session = {};
  const position = { x: 0, y: 0.8, z: 0 };
  const flat = { x: 0, y: Math.SQRT1_2, z: 0, w: Math.SQRT1_2 };
  const upright = horizontalMarker(0);
  const frame = {
    session,
    getImageTrackingResults: () => [{ index: 0, trackingState: 'tracked', imageSpace: {} }],
    getPose: () => ({ transform: { position, orientation: flat } }),
  };
  tracker.start({ session, referenceSpace: {}, feature: 'image-tracking' });
  const result = tracker.update(frame);
  assert.equal(result.state, 'tracked');
  assert.ok(Math.abs(result.placement.rotationY - Math.PI / 2) < 1e-8);
  frame.getPose = () => ({ transform: { position, orientation: upright } });
  assert.deepEqual(tracker.update(frame), { state: 'non-horizontal', placement: null });
});

test('un accès natif rejeté reste une indisponibilité locale', async () => {
  const tracker = new XrImageTracker();
  const session = { getImageTrackability() { throw new Error('permission refusée'); } };
  tracker.start({ session, referenceSpace: {} });
  assert.equal(tracker.trackability, 'unavailable');
  const frame = { session, getImageTrackingResults() { throw new Error('fonction inactive'); } };
  assert.deepEqual(tracker.update(frame), { state: 'unavailable', placement: null });
});
