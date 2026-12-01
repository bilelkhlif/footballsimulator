/**
 * Tests unitaires de l'animation du joueur sélectionné : mouvement (src/animation/player-warmup.mjs),
 * squelette (src/renderer/player-rig.mjs), corps articulé (src/renderer/player-figure.mjs) et échange
 * avec le pion (src/renderer/selected-player-animation.mjs).
 *
 * Assistance à l'implémentation : voir ATTRIBUTION.md (§4).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { PLAYER_SIZE, TEAMS } from '../../src/config.mjs';
import { FORMATIONS } from '../../src/tactics/formations.mjs';
import { PlayerFactory } from '../../src/renderer/players.mjs';
import { createTeam } from '../../src/renderer/team.mjs';
import { PlayerFigure } from '../../src/renderer/player-figure.mjs';
import { createNeutralPose } from '../../src/renderer/player-rig.mjs';
import { SelectedPlayerAnimation } from '../../src/renderer/selected-player-animation.mjs';
import { createTrack, GRAVITY, JUMP, pelvisHeight, WARMUP_DURATION, warmupPose } from '../../src/animation/player-warmup.mjs';
import { installFakeDocument } from './tactical-fixtures.mjs';

/**
 * Équipe bleue, ses pions et l'animation de sélection.
 * @param {{enabled?: boolean}} [options]
 * @returns {object}
 * @responsable Iyed Rachdi
 * @date 2026-12-01
 * @role Tests unitaires (animation du joueur sélectionné) — montage du test
 */
function createSetup({ enabled = true } = {}) {
  const restore = installFakeDocument();
  try {
    const factory = new PlayerFactory();
    const pitchGroup = new THREE.Group();
    const group = createTeam(TEAMS.blue, FORMATIONS['4-3-3'], factory);
    const meshes = factory.createTeamMeshes(TEAMS.blue, group.children);
    pitchGroup.add(group, meshes.group);
    const animation = new SelectedPlayerAnimation({ pitchGroup, playerFactory: factory, teamMeshes: { blue: meshes }, enabled });
    let time = 0;
    /** Joue des images à 60 par seconde. */
    const play = (seconds) => {
      for (const end = time + seconds * 1000; time < end;) {
        time += 1000 / 60;
        animation.update(time);
        meshes.update();
      }
    };
    return { factory, group, meshes, animation, play, player: group.children[8], index: 8 };
  } finally {
    restore();
  }
}

/**
 * Échelle d'une instance : nulle si le joueur y est caché.
 * @param {THREE.InstancedMesh} mesh
 * @param {number} index
 * @returns {number}
 * @responsable Iyed Rachdi
 * @date 2026-12-01
 * @role Tests unitaires (animation du joueur sélectionné) — outil de vérification
 */
function scaleAt(mesh, index) {
  const matrix = new THREE.Matrix4();
  mesh.getMatrixAt(index, matrix);
  return new THREE.Vector3().setFromMatrixScale(matrix).x;
}

test('courbes : passent par leurs clés, sans dépasser les valeurs voisines', () => {
  const track = createTrack([[0, 0], [1, 10], [2, 10], [3, 4]]);
  for (const [time, value] of [[0, 0], [1, 10], [2, 10], [3, 4], [9, 4]]) assert.ok(Math.abs(track(time) - value) < 1e-9);
  for (let time = 0; time <= 3; time += 0.01) assert.ok(track(time) >= -1e-9 && track(time) <= 10 + 1e-9);
});

test('saut : vol balistique, sans rupture de position ni de vitesse à l\'envol et à la réception', () => {
  const landing = JUMP.takeoff + JUMP.duration;
  const step = 1e-4;
  for (const moment of [JUMP.takeoff, landing]) {
    const before = (pelvisHeight(moment - step) - pelvisHeight(moment - 2 * step)) / step;
    const after = (pelvisHeight(moment + 2 * step) - pelvisHeight(moment + step)) / step;
    assert.ok(Math.abs(pelvisHeight(moment + step) - pelvisHeight(moment - step)) < 3e-4, 'position continue');
    assert.ok(Math.abs(after - before) < 0.02, `vitesse continue (${before} → ${after})`);
  }
  const middle = JUMP.takeoff + JUMP.duration / 2;
  const acceleration = (pelvisHeight(middle + 0.01) - 2 * pelvisHeight(middle) + pelvisHeight(middle - 0.01)) / 1e-4;
  assert.ok(Math.abs(acceleration + GRAVITY) < 1e-3, 'chute libre');
});

test('mouvement continu : aucun paramètre ne saute d\'une image à l\'autre, départ et fin au repos', () => {
  const flat = (pose) => Object.values(pose).flatMap((part) => Object.entries(part).filter(([key]) => key !== 'plane').map(([, value]) => value));
  const still = (time) => flat(warmupPose(createNeutralPose(), time, { routine: 1, idle: 0 }));
  for (const value of [...still(0), ...still(WARMUP_DURATION + 0.2)]) assert.ok(Math.abs(value) < 1e-6);
  let previous = flat(warmupPose(createNeutralPose(), 0));
  for (let time = 1 / 240; time < 12; time += 1 / 240) {
    const current = flat(warmupPose(createNeutralPose(), time));
    current.forEach((value, at) => {
      assert.ok(Number.isFinite(value));
      assert.ok(Math.abs(value - previous[at]) < 0.075, `saut à ${time.toFixed(3)} s`);
    });
    previous = current;
  }
});

test('squelette : la pose neutre rend exactement le corps immobile', () => {
  const restore = installFakeDocument();
  try {
    const figure = new PlayerFigure(new PlayerFactory());
    figure.applyPose();
    figure.group.updateMatrixWorld(true);
    const point = new THREE.Vector3();
    const rest = new THREE.Vector3();
    for (const mesh of figure.group.children.filter((child) => child.isSkinnedMesh)) {
      const { position, skinWeight } = mesh.geometry.attributes;
      mesh.skeleton.update();
      for (let vertex = 0; vertex < position.count; vertex += 7) {
        const weight = [0, 1, 2, 3].reduce((sum, slot) => sum + skinWeight.getComponent(vertex, slot), 0);
        assert.ok(Math.abs(weight - 1) < 1e-5, 'poids de somme 1');
        mesh.getVertexPosition(vertex, point);
        assert.ok(point.distanceTo(rest.fromBufferAttribute(position, vertex)) < PLAYER_SIZE.height * 2e-4);
      }
    }
  } finally {
    restore();
  }
});

test('appuis : les pieds au sol ne glissent pas et ne s\'enfoncent pas', () => {
  const restore = installFakeDocument();
  try {
    const figure = new PlayerFigure(new PlayerFactory());
    const place = (name) => figure.bone(name).getWorldPosition(new THREE.Vector3());
    figure.applyPose();
    const rest = Object.fromEntries(['toeR', 'toeL'].map((name) => [name, place(name)]));
    const landing = JUMP.takeoff + JUMP.duration;
    for (let time = 0; time < 9; time += 1 / 60) {
      warmupPose(figure.pose, time);
      figure.applyPose();
      for (const name of ['toeR', 'toeL']) {
        const toe = place(name);
        assert.ok(toe.y > rest[name].y - PLAYER_SIZE.height * 0.004, `${name} sous le sol à ${time.toFixed(2)} s`);
        if (time < JUMP.takeoff || time > landing) {
          assert.ok(toe.distanceTo(rest[name]) < PLAYER_SIZE.height * 0.004, `${name} glisse à ${time.toFixed(2)} s`);
        }
      }
    }
  } finally {
    restore();
  }
});

test('étirement : les mains se rejoignent au-dessus de la tête', () => {
  const restore = installFakeDocument();
  try {
    const figure = new PlayerFigure(new PlayerFactory());
    warmupPose(figure.pose, 5.2);
    figure.applyPose();
    const [right, left, head] = ['handR', 'handL', 'head'].map((name) => figure.bone(name).getWorldPosition(new THREE.Vector3()));
    assert.ok(right.distanceTo(left) < PLAYER_SIZE.height * 0.06, 'mains jointes');
    assert.ok(Math.min(right.y, left.y) > head.y + PLAYER_SIZE.height * 0.12);
    assert.ok(figure.rise > 0.1 * PLAYER_SIZE.height, 'le numéro s\'écarte des mains');
  } finally {
    restore();
  }
});

test('sélection : le corps articulé remplace le pion, socle et flèche restent ; désélection : le pion revient', () => {
  const { meshes, animation, play, player, index } = createSetup();
  animation.select(player);
  play(1);
  assert.equal(animation.active.length, 1);
  assert.deepEqual([2, 3, 4, 8].map((part) => scaleAt(meshes.meshes[part], index)), [0, 0, 0, 0], 'corps retiré des pions');
  assert.ok(scaleAt(meshes.meshes[0], index) > 0.99, 'socle gardé');
  assert.equal(player.getObjectByName('shirt-number').visible, false, 'le numéro suit le corps articulé');
  const [{ figure }] = animation.active;
  assert.equal(figure.group.visible, true);
  assert.ok(figure.group.position.equals(player.position));
  player.visible = false; // point de vue
  play(0.1);
  assert.equal(figure.group.visible, false, 'masqué en point de vue');
  player.visible = true;

  animation.select(null);
  play(1);
  assert.equal(animation.active.length, 0);
  assert.equal(figure.group.parent, null);
  assert.deepEqual([2, 3, 4, 8].map((part) => scaleAt(meshes.meshes[part], index) > 0.99), [true, true, true, true], 'pion rendu');
  assert.equal(player.getObjectByName('shirt-number').visible, true);
  assert.equal(player.children.find((child) => child.isSprite).center.y, 0.5);
});

test('joueur déplacé : la routine s\'interrompt ; nouveau joueur choisi : le précédent revient au repos', () => {
  const { group, animation, play, player } = createSetup();
  animation.select(player);
  play(1);
  player.position.x += 0.01;
  play(0.5);
  const [{ figure }] = animation.active;
  assert.ok(figure.group.position.equals(player.position), 'le corps suit le joueur');
  assert.ok(Math.abs(figure.pose.pelvis.y) < 0.003, 'debout, sans saut');
  for (const other of [2, 3, 4, 5]) {
    animation.select(group.children[other]);
    play(0.05);
    assert.ok(animation.active.length <= 3);
  }
  play(1);
  assert.deepEqual(animation.active.map(({ player: current }) => current), [group.children[5]]);
});

test('moins d\'animations, ballon ou rien : aucun corps articulé', () => {
  const still = createSetup({ enabled: false });
  still.animation.select(still.player);
  still.play(0.2);
  assert.equal(still.animation.active.length, 0);
  const { animation, play } = createSetup();
  animation.select({ userData: { type: 'ball' } });
  play(0.2);
  assert.equal(animation.active.length, 0);
});
