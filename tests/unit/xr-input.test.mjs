/**
 * Tests unitaires de src/ar/xr-input.mjs (sprint 5) : destination d'un toucher en AR, rayon lu dans le
 * targetRaySpace de la source d'entrée (et non dans la pose du téléphone), aperçu guidé à chaque
 * image, et fin de session.
 *
 * Assistance à l'implémentation : voir ATTRIBUTION.md (§4).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { hasTrackedHandPose, routeXrSelect, SELECT_ROUTES, XrTacticalInput } from '../../src/ar/xr-input.mjs';

const REFERENCE_SPACE = { type: 'local-floor' };
const TARGET_RAY_SPACE = { type: 'target-ray' };
const VIEWER_SPACE = { type: 'viewer' };
const INDEX_TIP = { jointName: 'index-finger-tip' };
const HAND_SOURCE = { hand: new Map([['index-finger-tip', INDEX_TIP]]),
  targetRayMode: 'tracked-pointer', targetRaySpace: TARGET_RAY_SPACE };

/** Rayon d'un toucher : depuis le téléphone, vers le bas et l'avant (rotation de -45° autour de X). */
const TOUCH_POSE = {
  transform: {
    position: { x: 0.1, y: 1.2, z: 0.05 },
    orientation: { x: Math.sin(-Math.PI / 8), y: 0, z: 0, w: Math.cos(-Math.PI / 8) },
  },
};

/** Pose du téléphone : regard horizontal, qu'il ne faut pas confondre avec le rayon du toucher. */
const VIEWER_POSE = { transform: { position: { x: 0, y: 1.35, z: 0 }, orientation: { x: 0, y: 0, z: 0, w: 1 } } };

/**
 * Doublure de l'interaction : enregistre les rayons reçus.
 * @param {{wantsHover?: boolean}} [options]
 * @returns {object}
 * @responsable Bilel Khlif
 * @date 2026-11-15
 * @role Tests unitaires (src/ar/xr-input.mjs) — doublure
 */
function createFakeInteraction({ wantsHover = false } = {}) {
  return {
    wantsHover,
    taps: [],
    hovers: [],
    handleTap(raycaster) {
      this.taps.push({ origin: raycaster.ray.origin.clone(), direction: raycaster.ray.direction.clone() });
      return { action: 'select' };
    },
    hover(raycaster) {
      this.hovers.push(raycaster ? raycaster.ray.origin.clone() : null);
    },
  };
}

/**
 * Doublure de XRFrame : pose de chaque espace, dans l'espace de référence seulement.
 * @param {Map<object, object>} poses
 * @returns {object}
 * @responsable Bilel Khlif
 * @date 2026-11-15
 * @role Tests unitaires (src/ar/xr-input.mjs) — doublure
 */
function createFakeFrame(poses) {
  return {
    requests: [],
    getPose(space, baseSpace) {
      this.requests.push(space);
      return baseSpace === REFERENCE_SPACE ? poses.get(space) ?? null : null;
    },
    getViewerPose(space) {
      return space === REFERENCE_SPACE ? VIEWER_POSE : null;
    },
  };
}

/**
 * Fournit une pose de la main et un rayon de sélection séparés dans l'espace de référence.
 * @param {object|null} jointPose pose articulaire ou perte de suivi
 * @param {object} [targetPose] pose du rayon de sélection
 * @returns {object}
 * @responsable Bilel Khlif, avec assistance de Codex
 * @date 2026-12-05
 * @role Tests unitaires de saisie en AR — image avec suivi de main simulé
 */
function createHandFrame(jointPose, targetPose = TOUCH_POSE) {
  const frame = createFakeFrame(new Map([[TARGET_RAY_SPACE, targetPose]]));
  frame.getJointPose = (joint, space) => joint === INDEX_TIP && space === REFERENCE_SPACE ? jointPose : null;
  return frame;
}

/**
 * Crée la saisie AR d'une session de test.
 * @param {object} interaction
 * @param {object[]} [inputSources]
 * @returns {XrTacticalInput}
 * @responsable Bilel Khlif
 * @date 2026-11-15
 * @role Tests unitaires (src/ar/xr-input.mjs) — montage du test
 */
function createInput(interaction, inputSources = [{ targetRaySpace: TARGET_RAY_SPACE }]) {
  return new XrTacticalInput({
    session: { inputSources },
    referenceSpace: REFERENCE_SPACE,
    interaction,
    raycaster: new THREE.Raycaster(),
  });
}

test('destination d\'un toucher : pose du terrain avant qu\'il soit posé, interaction tactique ensuite', () => {
  assert.equal(routeXrSelect(null), SELECT_ROUTES.IGNORED);
  assert.equal(routeXrSelect({ pitchReady: false }), SELECT_ROUTES.PLACEMENT);
  assert.equal(routeXrSelect({ pitchReady: true }), SELECT_ROUTES.TACTICS);
});

test('toucher en AR : le rayon vient du targetRaySpace de la source, dans l\'espace de référence', () => {
  const interaction = createFakeInteraction();
  const input = createInput(interaction);
  const frame = createFakeFrame(new Map([[TARGET_RAY_SPACE, TOUCH_POSE], [VIEWER_SPACE, VIEWER_POSE]]));

  assert.equal(input.handleSelect({ frame, inputSource: { targetRaySpace: TARGET_RAY_SPACE } }), true);
  assert.deepEqual(frame.requests, [TARGET_RAY_SPACE]);
  const [{ origin, direction }] = interaction.taps;
  assert.deepEqual(origin.toArray(), [0.1, 1.2, 0.05]);
  assert.ok(Math.abs(direction.y + Math.SQRT1_2) < 1e-9 && Math.abs(direction.z + Math.SQRT1_2) < 1e-9, 'vers le bas et l\'avant, pas le regard horizontal');
});

test('suivi perdu au moment du toucher, ou événement incomplet : rien n\'est transmis', () => {
  const interaction = createFakeInteraction();
  const input = createInput(interaction);
  assert.equal(input.handleSelect({ frame: createFakeFrame(new Map()), inputSource: { targetRaySpace: TARGET_RAY_SPACE } }), false);
  assert.equal(input.handleSelect({ inputSource: { targetRaySpace: TARGET_RAY_SPACE } }), false);
  assert.deepEqual(interaction.taps, []);
});

test('une main suivie sélectionne par son rayon lors du seul événement natif select', () => {
  const interaction = createFakeInteraction();
  const input = createInput(interaction, [HAND_SOURCE]);
  const frame = createHandFrame(VIEWER_POSE);
  const event = { frame, inputSource: HAND_SOURCE };
  assert.equal(input.hasTrackedHand(event), true);
  for (const type of ['selectstart', 'squeeze', 'selectend']) {
    assert.equal(input.handleSelect({ ...event, type }), false);
  }
  assert.equal(input.handleSelect({ ...event, type: 'select' }), true);
  assert.deepEqual(frame.requests, [TARGET_RAY_SPACE]);
  assert.equal(interaction.taps.length, 1);
  assert.deepEqual(interaction.taps[0].origin.toArray(), [0.1, 1.2, 0.05]);
});

test('une main sans pose valide ne sélectionne rien et le toucher reste utilisable', () => {
  const interaction = createFakeInteraction();
  const input = createInput(interaction, [HAND_SOURCE]);
  const throwing = createHandFrame(null);
  throwing.getJointPose = () => { throw new Error('image inactive'); };
  const invalid = [
    createFakeFrame(new Map([[TARGET_RAY_SPACE, TOUCH_POSE]])),
    createHandFrame(null),
    createHandFrame({ ...VIEWER_POSE, emulatedPosition: true }),
    createHandFrame({ transform: { position: { x: NaN, y: 0, z: 0 } } }),
    throwing,
  ];
  for (const frame of invalid) {
    assert.equal(hasTrackedHandPose(frame, HAND_SOURCE, REFERENCE_SPACE), false);
    assert.equal(input.handleSelect({ type: 'select', frame, inputSource: HAND_SOURCE }), false);
    assert.deepEqual(frame.requests, []);
  }
  const emulatedRay = createHandFrame(VIEWER_POSE, { ...TOUCH_POSE, emulatedPosition: true });
  assert.equal(input.handleSelect({ type: 'select', frame: emulatedRay, inputSource: HAND_SOURCE }), false);
  assert.equal(interaction.taps.length, 0);
  const screen = { targetRayMode: 'screen', targetRaySpace: TARGET_RAY_SPACE };
  assert.equal(input.handleSelect({ type: 'select', frame: throwing, inputSource: screen }), true);
  assert.equal(interaction.taps.length, 1);
});

test('la perte du suivi de la main efface l’aperçu sans nouvelle sélection à la reprise', () => {
  const interaction = createFakeInteraction({ wantsHover: true });
  const input = createInput(interaction, [HAND_SOURCE]);
  const good = createHandFrame(VIEWER_POSE);
  const lost = createHandFrame(null);
  const event = { type: 'select', frame: good, inputSource: HAND_SOURCE };
  assert.equal(input.handleSelect(event), true);
  input.update(good);
  input.update(lost);
  input.update(good);
  assert.deepEqual(interaction.hovers.map((origin) => origin?.toArray() ?? null),
    [[0.1, 1.2, 0.05], null, [0.1, 1.2, 0.05]]);
  assert.deepEqual(lost.requests, []);
  assert.equal(interaction.taps.length, 1);
  input.stop();
  assert.equal(input.hasTrackedHand(event), false);
  assert.equal(input.handleSelect(event), false);
  assert.equal(interaction.hovers.at(-1), null);
});

test('aperçu à chaque image : aucun travail hors du tracé ; la manette qui a posé le départ le guide, pas l\'autre', () => {
  const idle = createFakeInteraction({ wantsHover: false });
  const idleFrame = createFakeFrame(new Map([[TARGET_RAY_SPACE, TOUCH_POSE]]));
  createInput(idle).update(idleFrame);
  assert.deepEqual(idleFrame.requests, [], 'pas de pose demandée sans flèche en cours');

  const otherSpace = { type: 'manette gauche' };
  const left = { targetRayMode: 'tracked-pointer', targetRaySpace: otherSpace };
  const right = { targetRayMode: 'tracked-pointer', targetRaySpace: TARGET_RAY_SPACE };
  const poses = new Map([[otherSpace, VIEWER_POSE], [TARGET_RAY_SPACE, TOUCH_POSE]]);
  const drawing = createFakeInteraction({ wantsHover: true });
  const sources = [left, right];
  const input = createInput(drawing, sources);
  input.handleSelect({ frame: createFakeFrame(poses), inputSource: right });
  input.update(createFakeFrame(poses));
  assert.deepEqual(drawing.hovers.map((origin) => origin?.toArray()), [[0.1, 1.2, 0.05]], 'la manette droite, listée en second');

  sources.splice(1, 1); // la manette du départ quitte la session (éteinte, hors champ)
  input.update(createFakeFrame(poses));
  assert.equal(drawing.hovers.at(-1), null, 'manette du départ partie : pas d\'aperçu guidé par l\'autre manette');
});

test('téléphone : le doigt du départ s\'est levé ; un nouveau doigt sur l\'écran guide l\'aperçu pendant qu\'il touche', () => {
  const sources = [];
  const drawing = createFakeInteraction({ wantsHover: true });
  const input = createInput(drawing, sources);
  const firstTouch = { targetRayMode: 'screen', targetRaySpace: TARGET_RAY_SPACE };
  input.handleSelect({ frame: createFakeFrame(new Map([[TARGET_RAY_SPACE, TOUCH_POSE]])), inputSource: firstTouch });

  input.update(createFakeFrame(new Map()));
  assert.equal(drawing.hovers.at(-1), null, 'aucun doigt sur l\'écran');

  const secondSpace = { type: 'second toucher' };
  sources.push({ targetRayMode: 'screen', targetRaySpace: secondSpace });
  input.update(createFakeFrame(new Map([[secondSpace, VIEWER_POSE]])));
  assert.deepEqual(drawing.hovers.at(-1).toArray(), [0, 1.35, 0]);
});

test('fin de session : la saisie se tait, l\'aperçu disparaît, les touchers suivants sont ignorés', () => {
  const interaction = createFakeInteraction({ wantsHover: true });
  const input = createInput(interaction);
  input.stop();
  assert.equal(input.active, false);
  assert.deepEqual(interaction.hovers, [null]);
  const frame = createFakeFrame(new Map([[TARGET_RAY_SPACE, TOUCH_POSE]]));
  assert.equal(input.handleSelect({ frame, inputSource: { targetRaySpace: TARGET_RAY_SPACE } }), false);
  input.update(frame);
  assert.deepEqual(frame.requests, []);
  assert.deepEqual(interaction.taps, []);
});
