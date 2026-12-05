/**
 * Tests unitaires de src/ar/ar-surface.mjs (sprint 3) : hit test, réticule, toucher pour poser,
 * ancre, déplacement du terrain, et secours sans hit test. La session et les images WebXR sont
 * remplacées par des doublures qui suivent la spécification (WebXR Hit Test, WebXR Anchors).
 *
 * Assistance à l'implémentation : voir ATTRIBUTION.md (§4).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Matrix4 } from 'three';
import { SurfacePlacement, PLACEMENT_STATES } from '../../src/ar/ar-surface.mjs';
import { computeSurfacePlacement, yawToQuaternion } from '../../src/ar/ar-placement.mjs';
import { isUsableHorizontalPlane, locateSelectedPlane } from '../../src/ar/detected-plane.mjs';

const REFERENCE_SPACE = { type: 'local-floor' };
const VIEWER_POSE = { transform: { position: { x: 0, y: 1.35, z: 0 }, orientation: { x: -0.3, y: 0, z: 0, w: 0.95 } } };
const HIT_POSE = { transform: { position: { x: 0.1, y: 0.72, z: -0.9 }, orientation: { x: 0, y: 0, z: 0, w: 1 }, matrix: 'matrice du point visé' } };

/**
 * Doublure de XRSession : espaces de référence et source de hit test.
 * @param {{features?: string[], failHitTest?: boolean}} [options]
 * @responsable Bilel Khlif
 * @date 2026-11-14
 * @role Tests unitaires (src/ar/ar-surface.mjs) — doublure
 */
function createFakeSession({ features = ['local-floor', 'webgpu', 'hit-test', 'anchors'], failHitTest = false } = {}) {
  return {
    enabledFeatures: features,
    sources: [],
    async requestReferenceSpace(type) {
      return { type };
    },
    async requestHitTestSource({ space }) {
      if (failHitTest) throw new DOMException('hit test indisponible', 'NotSupportedError');
      const source = { space, cancelled: false, cancel() { this.cancelled = true; } };
      this.sources.push(source);
      return source;
    },
  };
}

/**
 * Doublure de la vue AR : enregistre les appels.
 * @responsable Bilel Khlif
 * @date 2026-11-14
 * @role Tests unitaires (src/ar/ar-surface.mjs) — doublure
 */
function createFakeView() {
  return {
    calls: [],
    needsPlacement: true,
    showReticle(transform) {
      this.calls.push(['showReticle', transform]);
    },
    placeInFront(transform) {
      this.calls.push(['placeInFront', transform]);
      this.needsPlacement = false;
    },
    placeAt(placement) {
      this.calls.push(['placeAt', placement]);
      this.needsPlacement = false;
    },
    followAnchor(transform) {
      this.calls.push(['followAnchor', transform]);
    },
    followMarker(placement) {
      this.calls.push(['followMarker', placement]);
      this.needsPlacement = false;
    },
    liftPitch() {
      this.calls.push(['liftPitch']);
      this.needsPlacement = true;
    },
  };
}

/**
 * Doublure d'ancre WebXR.
 * @responsable Bilel Khlif
 * @date 2026-11-14
 * @role Tests unitaires (src/ar/ar-surface.mjs) — doublure
 */
function createFakeAnchor() {
  return { anchorSpace: { type: 'anchor' }, deleted: false, delete() { this.deleted = true; } };
}

/**
 * Doublure de XRFrame : résultats de hit test, pose du téléphone, ancres.
 * @param {{hit?: object|null, viewer?: object|null, anchorResult?: Promise<object>, tracked?: object[], anchorPose?: object}} [options]
 * @responsable Bilel Khlif
 * @date 2026-11-14
 * @role Tests unitaires (src/ar/ar-surface.mjs) — doublure
 */
function createFakeFrame({ hit = null, viewer = VIEWER_POSE, anchorResult, tracked = [], anchorPose = null } = {}) {
  return {
    anchorRequests: [],
    trackedAnchors: new Set(tracked),
    getHitTestResults() {
      return hit ? [{ getPose: (space) => (space === REFERENCE_SPACE ? hit : null) }] : [];
    },
    getViewerPose(space) {
      return space === REFERENCE_SPACE ? viewer : null;
    },
    createAnchor(pose, space) {
      this.anchorRequests.push({ pose, space });
      return anchorResult ?? Promise.resolve(createFakeAnchor());
    },
    getPose(space, baseSpace) {
      return space.type === 'anchor' && baseSpace === REFERENCE_SPACE ? anchorPose : null;
    },
  };
}

/**
 * Crée la pose du terrain avec ses doublures, et enregistre ses changements d'état.
 * @param {object} [sessionOptions]
 * @responsable Bilel Khlif
 * @date 2026-11-14
 * @role Tests unitaires (src/ar/ar-surface.mjs) — montage du test
 */
function createPlacement(sessionOptions, placementOptions) {
  const session = createFakeSession(sessionOptions);
  const view = createFakeView();
  const placement = new SurfacePlacement({
    session,
    referenceSpace: REFERENCE_SPACE,
    view,
    createRigidTransform: (position, orientation) => ({ position, orientation }),
    ...placementOptions,
  });
  const states = [];
  placement.on('statechange', (detail) => states.push(detail));
  return { session, view, placement, states };
}

/**
 * Laisse s'exécuter les promesses en attente (création d'ancre).
 * @responsable Bilel Khlif
 * @date 2026-11-14
 * @role Tests unitaires (src/ar/ar-surface.mjs) — outil de vérification
 */
const flush = () => new Promise((resolve) => setImmediate(resolve));

/**
 * Représente un plan suivi dans la frame, avec les matrices de pose du navigateur.
 * @responsable Bilel Khlif
 * @date 2026-12-05
 * @role Tests unitaires — géométrie et poses XRPlane simulées
 */
function planeFixture(coordinates = [[-.6, -.7], [.6, -.7], [.6, .7], [-.6, .7]]) {
  const plane = { planeSpace: {}, orientation: 'horizontal', polygon: coordinates.map(([x, z]) => ({ x, y: 0, z })) };
  const matrix = new Matrix4().makeTranslation(0, 0.7, -0.7).elements;
  const viewer = { transform: { matrix: new Matrix4().makeRotationX(-Math.PI / 4).setPosition(0, 1.4, 0).elements } };
  const frame = createFakeFrame({ viewer, hit: HIT_POSE });
  frame.detectedPlanes = new Set([plane]);
  frame.getPose = (space, base) => space === plane.planeSpace && base === REFERENCE_SPACE ? { transform: { matrix } } : null;
  return { plane, frame };
}

test('le plan sélectionné oriente le terrain réellement visé et passe par la création normale d’ancre', async () => {
  const { plane, frame } = planeFixture();
  const { view, placement } = createPlacement({}, { getPlane: () => plane });
  await placement.start();
  placement.update(frame);
  assert.equal(placement.state, PLACEMENT_STATES.SURFACE);
  assert.equal(placement.source, 'plane-detection');
  assert.equal(view.calls.at(-1)[0], 'showReticle');
  assert.equal(view.calls.at(-1)[1].matrix[13], 0.7);
  assert.equal(placement.requestPlacement(), true);
  placement.update(frame);
  await flush();
  assert.equal(placement.anchored, true);
  assert.equal(placement.source, 'plane-detection');
  const [request] = frame.anchorRequests;
  assert.equal(request.space, REFERENCE_SPACE);
  assert.deepEqual(request.pose.position, view.calls.at(-1)[1].position);
  assert.ok(Math.abs(request.pose.position.z + 0.7) < 1e-10);
  assert.equal(request.pose.orientation.w, 1);
});

test('un plan absent de la frame suivante ne reporte pas le toucher sur un hit test', async () => {
  const { plane, frame } = planeFixture();
  let selected = plane;
  const { placement, view } = createPlacement({}, { getPlane: () => selected });
  await placement.start();
  placement.update(frame);
  assert.equal(placement.requestPlacement(), true);
  frame.detectedPlanes.clear();
  placement.update(frame);
  assert.equal(placement.source, null);
  assert.deepEqual(view.calls.at(-1), ['showReticle', null]);
  selected = null;
  placement.update(frame);
  assert.equal(placement.source, 'hit-test');
  assert.equal(view.calls.some(([kind]) => kind === 'placeAt'), false);
  assert.equal(frame.anchorRequests.length, 0);
});

test('un agrandissement, un bord concave ou un rayon sans intersection écartent la pose du plateau', () => {
  const central = planeFixture();
  assert.equal(isUsableHorizontalPlane(central.plane), true);
  assert.equal(isUsableHorizontalPlane(central.plane, 3), false);
  assert.equal(locateSelectedPlane(central.frame, central.plane, REFERENCE_SPACE, 3), null);

  const notched = planeFixture([[-.6, -.7], [.6, -.7], [.6, -.08], [.15, -.08], [.15, .08], [.6, .08], [.6, .7], [-.6, .7]]);
  assert.equal(isUsableHorizontalPlane(notched.plane), true);
  assert.equal(locateSelectedPlane(notched.frame, notched.plane, REFERENCE_SPACE), null);

  central.frame.getViewerPose = () => ({ transform: { matrix: new Matrix4().makeTranslation(0, 1.4, 0).elements } });
  assert.equal(locateSelectedPlane(central.frame, central.plane, REFERENCE_SPACE), null);
  central.plane.orientation = 'vertical';
  assert.equal(isUsableHorizontalPlane(central.plane), false);
});

test('un accès XRPlane refusé et une pose émulée ne fabriquent pas de surface valide', () => {
  const { plane, frame } = planeFixture();
  frame.getPose = () => ({ emulatedPosition: true, transform: { matrix: new Matrix4().elements } });
  assert.equal(locateSelectedPlane(frame, plane, REFERENCE_SPACE), null);
  Object.defineProperty(frame, 'detectedPlanes', { get() { throw new DOMException('hors frame', 'InvalidStateError'); } });
  assert.equal(locateSelectedPlane(frame, plane, REFERENCE_SPACE), null);
});

test('un plan peut remplacer le secours devant soi même si Hit Test a été refusé', async () => {
  const { plane, frame } = planeFixture();
  let selected = null;
  const { placement, view } = createPlacement({ features: ['local-floor', 'webgpu', 'plane-detection'] }, { getPlane: () => selected });
  await placement.start();
  placement.update(createFakeFrame());
  assert.equal(placement.source, 'in-front');
  selected = plane;
  placement.update(frame);
  assert.equal(placement.source, 'plane-detection');
  assert.equal(placement.pitchReady, false);
  assert.ok(view.calls.some(([action]) => action === 'liftPitch'));
  selected = null;
  placement.update(createFakeFrame());
  assert.equal(placement.source, 'in-front');
  assert.equal(placement.pitchReady, true);
});

test('le repère imprimé remplace l’ancre et masque la pose en cas de perte jusqu’à la réacquisition', async () => {
  const target = { position: { x: 0, y: 0.8, z: -1 }, rotationY: 0.25 };
  let observed = target;
  const { placement, view } = createPlacement({}, { readMarker: () => observed });
  const anchor = createFakeAnchor();
  await placement.start();
  placement.update(createFakeFrame({ hit: HIT_POSE }));
  placement.requestPlacement();
  placement.update(createFakeFrame({ hit: HIT_POSE, anchorResult: Promise.resolve(anchor) }));
  await flush();
  assert.equal(placement.anchored, true);
  assert.equal(placement.setMarkerMode(true), true);
  assert.equal(anchor.deleted, true);
  assert.equal(placement.source, null);
  assert.equal(placement.pitchReady, false);

  const frame = createFakeFrame({ hit: HIT_POSE });
  placement.update(frame);
  assert.equal(placement.source, 'marker-tracking');
  assert.deepEqual(view.calls.at(-1), ['placeAt', target]);
  observed = null;
  placement.update(frame);
  assert.equal(placement.source, null);
  assert.equal(placement.pitchReady, false);
  assert.equal(placement.requestPlacement(), false);
  assert.deepEqual(view.calls.at(-1), ['liftPitch']);
  observed = target;
  placement.update(frame);
  assert.equal(placement.pitchReady, true);
  assert.deepEqual(view.calls.at(-1), ['followMarker', target]);
  assert.equal(frame.anchorRequests.length, 0);
  assert.equal(placement.setMarkerMode(false), true);
  placement.update(frame);
  assert.equal(placement.source, 'hit-test');
  assert.equal(placement.pitchReady, false);
});

test('la fin asynchrone du démarrage Hit Test ne réinitialise pas la pose sur un repère', async () => {
  const marker = { position: { x: 0, y: 0.8, z: -1 }, rotationY: 0 };
  const { session, placement } = createPlacement({}, { readMarker: () => marker });
  let completeHitTest;
  const source = { cancel() {} };
  session.requestHitTestSource = () => new Promise((resolve) => { completeHitTest = resolve; });
  const pending = placement.start();
  await Promise.resolve();
  assert.equal(placement.setMarkerMode(true), true);
  placement.update(createFakeFrame());
  completeHitTest(source);
  await pending;
  assert.equal(placement.source, 'marker-tracking');
  assert.equal(placement.state, PLACEMENT_STATES.PLACED);
  placement.stop();
  assert.equal(placement.source, null);
  assert.equal(placement.pitchReady, false);
  assert.equal(placement.setMarkerMode(false), false);
});

test('démarrage : hit test demandé depuis l\'espace « viewer », état « searching »', async () => {
  const { session, placement, states } = createPlacement();

  await placement.start();

  assert.equal(session.sources.length, 1);
  assert.deepEqual(session.sources[0].space, { type: 'viewer' });
  assert.equal(placement.state, PLACEMENT_STATES.SEARCHING);
  assert.deepEqual(states, [{ state: 'searching', anchored: false }]);
});

test('visée : réticule sur la surface détectée, masqué sans surface, et l\'état suit', async () => {
  const { view, placement, states } = createPlacement();
  await placement.start();

  placement.update(createFakeFrame({ hit: HIT_POSE }));
  assert.deepEqual(view.calls.at(-1), ['showReticle', HIT_POSE.transform]);
  assert.equal(placement.state, PLACEMENT_STATES.SURFACE);

  placement.update(createFakeFrame({ hit: null }));
  assert.deepEqual(view.calls.at(-1), ['showReticle', null]);
  assert.equal(placement.state, PLACEMENT_STATES.SEARCHING);
  assert.deepEqual(states.map((s) => s.state), ['searching', 'surface', 'searching']);
});

test('un toucher sans surface visée ne pose rien', async () => {
  const { view, placement } = createPlacement();
  await placement.start();

  assert.equal(placement.requestPlacement(), false);
  placement.update(createFakeFrame({ hit: HIT_POSE }));

  assert.equal(view.calls.some(([name]) => name === 'placeAt'), false);
  assert.equal(placement.state, PLACEMENT_STATES.SURFACE);
});

test('toucher sur la surface : terrain posé à l\'image suivante, puis ancré à sa propre pose', async () => {
  const { view, placement, states } = createPlacement();
  await placement.start();
  placement.update(createFakeFrame({ hit: HIT_POSE }));

  assert.equal(placement.requestPlacement(), true);
  const frame = createFakeFrame({ hit: HIT_POSE });
  placement.update(frame);

  const expected = computeSurfacePlacement(HIT_POSE.transform.position, VIEWER_POSE.transform.position);
  assert.deepEqual(view.calls.at(-1), ['placeAt', expected]);
  assert.equal(placement.state, PLACEMENT_STATES.PLACED);
  // L'ancre est demandée pendant l'image active, à la pose exacte du terrain, dans local-floor.
  assert.deepEqual(frame.anchorRequests, [{
    pose: { position: expected.position, orientation: yawToQuaternion(expected.rotationY) },
    space: REFERENCE_SPACE,
  }]);
  assert.equal(placement.anchored, false, 'pas encore : la création de l\'ancre est asynchrone');

  await flush();
  assert.equal(placement.anchored, true);
  assert.deepEqual(states.at(-1), { state: 'placed', anchored: true });
});

test('terrain ancré : il suit la pose de l\'ancre tant qu\'elle est suivie ; suivi interrompu, puis rétabli', async () => {
  const { view, placement } = createPlacement();
  const anchor = createFakeAnchor();
  await placement.start();
  placement.update(createFakeFrame({ hit: HIT_POSE }));
  placement.requestPlacement();
  placement.update(createFakeFrame({ hit: HIT_POSE, anchorResult: Promise.resolve(anchor) }));
  await flush();

  const anchorPose = { transform: { position: { x: 0.11, y: 0.729, z: -0.9 }, orientation: { x: 0, y: 0, z: 0, w: 1 } } };
  placement.update(createFakeFrame({ tracked: [anchor], anchorPose }));
  assert.deepEqual(view.calls.at(-1), ['followAnchor', anchorPose.transform]);

  const callsBefore = view.calls.length;
  placement.update(createFakeFrame({ tracked: [], anchorPose })); // ancre perdue un instant
  assert.equal(view.calls.length, callsBefore, 'le terrain garde sa dernière pose');
  placement.update(createFakeFrame({ tracked: [], viewer: null, anchorPose })); // suivi du téléphone perdu aussi
  assert.equal(view.calls.length, callsBefore, 'ni nouvelle pose, ni retour à la visée');
  assert.equal(placement.state, 'placed');
  assert.equal(placement.anchored, true, 'l\'ancre est gardée pendant l\'interruption');

  // Suivi rétabli : le système a recalé l'ancre, et le terrain la rejoint dès l'image suivante.
  const recalibrated = { transform: { position: { x: 0.112, y: 0.729, z: -0.897 }, orientation: { x: 0, y: 0.02, z: 0, w: 0.9998 } } };
  placement.update(createFakeFrame({ tracked: [anchor], anchorPose: recalibrated }));
  assert.deepEqual(view.calls.at(-1), ['followAnchor', recalibrated.transform]);
});

test('« Déplacer le terrain » : l\'ancre est supprimée et la visée reprend', async () => {
  const { view, placement } = createPlacement();
  const anchor = createFakeAnchor();
  await placement.start();
  placement.update(createFakeFrame({ hit: HIT_POSE }));
  placement.requestPlacement();
  placement.update(createFakeFrame({ hit: HIT_POSE, anchorResult: Promise.resolve(anchor) }));
  await flush();

  placement.startOver();

  assert.equal(anchor.deleted, true);
  assert.equal(placement.anchored, false);
  assert.deepEqual(view.calls.at(-1), ['liftPitch']);
  assert.equal(placement.state, PLACEMENT_STATES.SEARCHING);
});

test('une ancre qui arrive après un déplacement du terrain est aussitôt supprimée', async () => {
  const { placement } = createPlacement();
  const lateAnchor = createFakeAnchor();
  let resolveAnchor;
  await placement.start();
  placement.update(createFakeFrame({ hit: HIT_POSE }));
  placement.requestPlacement();
  placement.update(createFakeFrame({ hit: HIT_POSE, anchorResult: new Promise((resolve) => { resolveAnchor = resolve; }) }));

  placement.startOver();
  resolveAnchor(lateAnchor);
  await flush();

  assert.equal(lateAnchor.deleted, true);
  assert.equal(placement.anchored, false);
});

test('ancres refusées par le navigateur : le terrain reste posé, sans ancre', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const { placement } = createPlacement();
  await placement.start();
  placement.update(createFakeFrame({ hit: HIT_POSE }));
  placement.requestPlacement();
  placement.update(createFakeFrame({ hit: HIT_POSE, anchorResult: Promise.reject(new DOMException('refus', 'NotSupportedError')) }));
  await flush();

  assert.equal(placement.state, PLACEMENT_STATES.PLACED);
  assert.equal(placement.anchored, false);
});

test('toucher, puis surface perdue à l\'image suivante : rien n\'est posé, la demande est oubliée', async () => {
  const { view, placement } = createPlacement();
  await placement.start();
  placement.update(createFakeFrame({ hit: HIT_POSE }));
  placement.requestPlacement();

  placement.update(createFakeFrame({ hit: null }));
  placement.update(createFakeFrame({ hit: HIT_POSE }));

  assert.equal(view.calls.some(([name]) => name === 'placeAt'), false);
  assert.equal(placement.state, PLACEMENT_STATES.SURFACE);
});

test('sans hit test accordé : terrain placé devant l\'utilisateur, une seule fois, comme au sprint 2', async () => {
  const { session, view, placement } = createPlacement({ features: ['local-floor', 'webgpu'] });

  await placement.start();
  placement.update(createFakeFrame({ viewer: null })); // suivi pas encore établi
  placement.update(createFakeFrame());
  placement.update(createFakeFrame());

  assert.equal(session.sources.length, 0);
  assert.equal(placement.state, PLACEMENT_STATES.IN_FRONT);
  assert.deepEqual(view.calls, [['placeInFront', VIEWER_POSE.transform]]);
});

test('hit test refusé par le navigateur : même secours, terrain devant l\'utilisateur', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const { placement } = createPlacement({ failHitTest: true });

  await placement.start();

  assert.equal(placement.state, PLACEMENT_STATES.IN_FRONT);
});

test('fin de session : la source de hit test est annulée et l\'ancre supprimée', async () => {
  const { session, placement } = createPlacement();
  const anchor = createFakeAnchor();
  await placement.start();
  placement.update(createFakeFrame({ hit: HIT_POSE }));
  placement.requestPlacement();
  placement.update(createFakeFrame({ hit: HIT_POSE, anchorResult: Promise.resolve(anchor) }));
  await flush();

  placement.stop();

  assert.equal(session.sources[0].cancelled, true);
  assert.equal(anchor.deleted, true);
});

test('sprint 5 : pitchReady, faux pendant la visée, vrai une fois le terrain posé ou placé devant l\'utilisateur', async () => {
  const { placement } = createPlacement();
  await placement.start();
  placement.update(createFakeFrame({ hit: HIT_POSE }));
  assert.equal(placement.pitchReady, false, 'pendant la visée, un toucher pose le terrain');
  placement.requestPlacement();
  placement.update(createFakeFrame({ hit: HIT_POSE }));
  assert.equal(placement.pitchReady, true, 'terrain posé : les touchers vont à la tactique');
  placement.startOver();
  assert.equal(placement.pitchReady, false, 'terrain retiré pour être déplacé');

  const inFront = createPlacement({ features: ['local-floor', 'webgpu'] });
  await inFront.placement.start();
  assert.equal(inFront.placement.pitchReady, false, 'pas encore placé devant l\'utilisateur');
  inFront.placement.update(createFakeFrame());
  assert.equal(inFront.placement.pitchReady, true);
});
