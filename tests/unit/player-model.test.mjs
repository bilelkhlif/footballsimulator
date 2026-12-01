/**
 * Tests unitaires de src/renderer/player-model.mjs : proportions du footballeur, surfaces fermées et
 * tournées vers l'extérieur, pieds sur le socle, numéro toujours derrière le tissu du maillot.
 *
 * Assistance à l'implémentation : voir ATTRIBUTION.md (§4).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  createFootballerGeometries, createHairGeometries, createShirtNumberGeometry, EYE_LEVEL, SOLE_LEVEL,
} from '../../src/renderer/player-model.mjs';

/** Hauteur de 1 : les dimensions se lisent en fractions de la hauteur du pion. */
const body = createFootballerGeometries(1);

/**
 * Volume enfermé par un maillage : positif si ses triangles sont tournés vers l'extérieur.
 * @param {THREE.BufferGeometry} geometry
 * @returns {number}
 * @responsable Iyed Rachdi
 * @date 2026-12-01
 * @role Tests unitaires (src/renderer/player-model.mjs) — outil de vérification
 */
function signedVolume(geometry) {
  const { position } = geometry.attributes;
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  let volume = 0;
  for (let at = 0; at < geometry.index.count; at += 3) {
    a.fromBufferAttribute(position, geometry.index.getX(at));
    b.fromBufferAttribute(position, geometry.index.getX(at + 1));
    c.fromBufferAttribute(position, geometry.index.getX(at + 2));
    volume += a.dot(b.cross(c)) / 6;
  }
  return volume;
}

test('matières : normales et nuances complètes, aucune valeur invalide, surfaces tournées vers l\'extérieur', () => {
  for (const [name, geometry] of Object.entries(body)) {
    const { position, normal, color } = geometry.attributes;
    assert.equal(normal.count, position.count, name);
    assert.equal(color.count, position.count, name);
    assert.ok([...position.array, ...normal.array].every(Number.isFinite), `${name} : nombres finis`);
    if (name !== 'hair') assert.ok(signedVolume(geometry) > 0, `${name} : tournée vers l'extérieur`);
  }
});

test('proportions : pieds sur le socle, hauteur du pion gardée, yeux au milieu de la tête, corps symétrique', () => {
  assert.ok(Math.abs(body.boots.boundingBox.min.y - SOLE_LEVEL) < 0.002, 'semelles posées sur le socle');
  const top = createHairGeometries(1).classic.boundingBox.max.y;
  assert.ok(top > 0.96 && top <= 1.005, `sommet du crâne à ${top}`);
  assert.ok(EYE_LEVEL > 0.9 && EYE_LEVEL < body.skin.boundingBox.max.y);
  for (const geometry of [body.kit, body.skin, body.boots]) {
    const { min, max } = geometry.boundingBox;
    assert.ok(Math.abs(min.z + max.z) < 0.004, 'symétrique');
  }
  const width = body.kit.boundingBox.max.z - body.kit.boundingBox.min.z;
  assert.ok(width > 0.25 && width < 0.34, `carrure de ${width}`);
});

test('budget : corps de moins de 5 600 triangles', () => {
  const triangles = [body.kit, body.skin, body.boots].reduce((total, { index }) => total + index.count / 3, 0);
  assert.ok(triangles < 5600, `${triangles} triangles`);
});

test('numéro : derrière le dos du maillot en tout point, sans s\'en décoller', () => {
  const number = createShirtNumberGeometry(1);
  const mesh = new THREE.Mesh(body.kit, new THREE.MeshBasicMaterial());
  const raycaster = new THREE.Raycaster();
  const { position } = number.attributes;
  for (let vertex = 0; vertex < position.count; vertex += 1) {
    const point = new THREE.Vector3().fromBufferAttribute(position, vertex);
    raycaster.set(new THREE.Vector3(-1, point.y, point.z), new THREE.Vector3(1, 0, 0));
    const [hit] = raycaster.intersectObject(mesh);
    const gap = hit.point.x - point.x;
    assert.ok(gap > 0 && gap < 0.006, `écart de ${gap} en (${point.y} ; ${point.z})`);
  }
});
