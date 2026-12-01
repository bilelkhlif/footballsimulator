/**
 * Tests unitaires de src/renderer/pitch.mjs : drapeaux de corner plantés aux quatre angles des lignes.
 *
 * Assistance à l'implémentation : voir ATTRIBUTION.md (§4).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createPitch } from '../../src/renderer/pitch.mjs';
import { PITCH_LENGTH, PITCH_WIDTH, PLAYER_SIZE } from '../../src/config.mjs';
import { installFakeDocument } from './tactical-fixtures.mjs';

test('drapeaux de corner : un par angle du terrain, plantés dans le gazon, plus bas qu\'un joueur', () => {
  const restore = installFakeDocument();
  try {
    const flags = createPitch({ getMaxAnisotropy: () => 1 }).getObjectByName('corner-flags');
    assert.deepEqual(flags.children.map(({ name }) => name), ['corner-flag-poles', 'corner-flag-cloths']);
    for (const mesh of flags.children) {
      assert.equal(mesh.isInstancedMesh, true);
      const places = [0, 1, 2, 3].map((index) => {
        const matrix = new THREE.Matrix4();
        mesh.getMatrixAt(index, matrix);
        return new THREE.Vector3().setFromMatrixPosition(matrix);
      });
      assert.equal(mesh.count, 4);
      assert.equal(new Set(places.map(({ x, z }) => `${Math.sign(x)};${Math.sign(z)}`)).size, 4, 'un par angle');
      for (const { x, y, z } of places) {
        assert.ok(Math.abs(Math.abs(x) - PITCH_LENGTH / 2) < 1e-6 && Math.abs(Math.abs(z) - PITCH_WIDTH / 2) < 1e-6);
        assert.equal(y, 0);
      }
    }
    const [poles, cloths] = flags.children;
    for (const mesh of flags.children) mesh.geometry.computeBoundingBox();
    assert.ok(Math.abs(poles.geometry.boundingBox.min.y) < 1e-9, 'hampe posée sur le gazon');
    assert.ok(poles.geometry.boundingBox.max.y < PLAYER_SIZE.height);
    assert.ok(cloths.geometry.boundingBox.min.y > poles.geometry.boundingBox.max.y / 2, 'toile en haut de la hampe');
  } finally {
    restore();
  }
});
