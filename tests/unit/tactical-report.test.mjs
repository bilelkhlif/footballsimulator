/**
 * Contrat du rapport et dessin de la forme réellement observée.
 * Assistance à l'implémentation : voir ATTRIBUTION.md (§4).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { readTacticalReport, tacticalEventVisible } from '../../src/visualizer/tactical-report.mjs';
import { convexHull, TacticalOverlay } from '../../src/visualizer/tactical-overlay.mjs';

const sampleEvent = {
  id: 'largeur-a-0400', kind: 'width', team: 0, start: 1, time: 2, end: 3, actors: [5, 8, 9],
  title: 'Élargissement des joueurs suivis', evidence: 'Les mêmes trajectoires ont une occupation plus large.',
  reliability: 'estimated', before: [[-2, -3], [2, 3], [2, -3]], after: [[-2, -8], [2, 8], [2, -8]],
};

test('le rapport refuse les doublons, les moments hors de la vidéo et les positions impossibles', () => {
  const source = { format: 'football-tactical-events', version: 1, events: [
    { ...sampleEvent, id: 'outside', end: 18 },
    sampleEvent, { ...sampleEvent, title: 'Doublon' },
    { ...sampleEvent, id: 'false-position', after: [[110, 600]] },
    { ...sampleEvent, id: 'synthetic-hypothesis', reliability: 'certain' },
  ] };
  assert.deepEqual(readTacticalReport(source, 10).events, [sampleEvent]);
  assert.equal(readTacticalReport({ ...source, version: 3 }, 10), null);
});

test('un dessin exige une image calibrée dans son intervalle et s’efface sur une coupure', () => {
  const frame = { calibration: { status: 'ok' } };
  const objects = sampleEvent.actors.map((id) => ({ id, team: 0, pitch: [0, 0] }));
  assert.equal(tacticalEventVisible(sampleEvent, { time: 2, frame, objects }), true);
  assert.equal(tacticalEventVisible(sampleEvent, { time: 2, frame, objects: objects.slice(0, 2) }), false);
  assert.equal(tacticalEventVisible(sampleEvent, { time: 4, frame, objects }), false);
  assert.equal(tacticalEventVisible(sampleEvent, { time: 2, frame: { ...frame, cut: true } }), false);
  assert.equal(tacticalEventVisible(sampleEvent, { time: 2, frame: { calibration: { status: 'failed' } } }), false);
});

test('le contour suit les sommets externes et le calque ne garde pas les géométries antérieures', () => {
  const points = [[0, 0], [1, 1], [2, 0], [0, 2], [2, 2]];
  assert.equal(convexHull(points).length, 4);
  const layer = new TacticalOverlay(new THREE.Group());
  layer.update(sampleEvent, [{ id: 5, team: 0, pitch: [0, 0] }, { id: 8, team: 1, pitch: [1, 1] }]);
  assert.equal(layer.rings.count, 1);
  assert.equal(layer.shapes.children.length, 3);
  const oldPositions = layer.shapes.children.map((object) => object.geometry);
  let disposed = 0;
  for (const geometry of oldPositions) geometry.addEventListener('dispose', () => { disposed += 1; });
  layer.update(null, []);
  assert.equal(disposed, oldPositions.length);
  assert.equal(layer.group.visible, false);
  assert.equal(layer.rings.count, 0);
});
