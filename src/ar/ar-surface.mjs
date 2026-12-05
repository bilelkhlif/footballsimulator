/**
 * Pose du terrain sur une surface réelle (sprint 3, cahier §5.3) : hit test, réticule, toucher
 * pour poser, ancre.
 *
 * À chaque image de la session, le hit test WebXR lance un rayon depuis le centre de l'écran
 * (espace « viewer ») et renvoie le point où il rencontre une surface réelle détectée par ARCore.
 * Le réticule s'y affiche ; un toucher sur l'écran (événement select) y pose le terrain. Une ancre
 * WebXR est alors créée à la pose du terrain : le système de suivi la recale quand sa
 * connaissance de la pièce s'améliore, et le terrain la suit sans dériver.
 *
 * Sans hit test (appareil ou navigateur qui ne le propose pas), le terrain est placé devant
 * l'utilisateur, comme au sprint 2. Sans ancres, il reste à sa pose dans l'espace local-floor.
 *
 * États, signalés par l'événement statechange (patron Observer) :
 * - searching : hit test actif, aucune surface sous le réticule ;
 * - surface : une surface est visée, un toucher y pose le terrain ;
 * - placed : terrain posé (anchored indique s'il est ancré) ;
 * - in-front : pas de hit test, terrain placé devant l'utilisateur.
 *
 * Assistance à l'implémentation : voir ATTRIBUTION.md (§4).
 */
import { EventEmitter } from '../events.mjs';
import { computeSurfacePlacement, yawToQuaternion } from './ar-placement.mjs';
import { locateSelectedPlane } from './detected-plane.mjs';

/** États de la pose du terrain. */
export const PLACEMENT_STATES = Object.freeze({
  SEARCHING: 'searching',
  SURFACE: 'surface',
  PLACED: 'placed',
  IN_FRONT: 'in-front',
});

/**
 * Supprime une ancre sans propager d'erreur (session déjà terminée, par exemple).
 * @param {XRAnchor|null} anchor
 * @responsable Bilel Khlif
 * @date 2026-11-14
 * @role Réalité augmentée — hit test, pose et ancrage du terrain
 */
function deleteQuietly(anchor) {
  try {
    anchor?.delete();
  } catch {
    // L'ancre n'existe déjà plus : rien à faire.
  }
}

/**
 * Pose du terrain pour une session AR. Une instance par session : main.mjs la crée à l'événement
 * sessionstart et l'arrête à sessionend.
 * @responsable Bilel Khlif
 * @date 2026-11-14
 * @role Réalité augmentée — hit test, pose et ancrage du terrain
 */
export class SurfacePlacement extends EventEmitter {
  #session;
  #referenceSpace;
  #view;
  #createRigidTransform;
  #getPlane;
  #readMarker;
  #hitTestSource = null;
  #normalState = null;
  #state = null;
  #source = null;
  #aimedPlane = null;
  #requestedPlane = null;
  #markerMode = false;
  #markerPlaced = false;
  #placementRequested = false;
  #anchor = null;
  #anchorGeneration = 0;
  #stopped = false;

  /**
   * @param {object} options
   * @param {XRSession} options.session
   * @param {XRReferenceSpace} options.referenceSpace espace local-floor de la session
   * @param {ReturnType<typeof import('./ar-view.mjs').createArView>} options.view vue AR de la scène
   * @param {() => XRPlane|null} [options.getPlane] choix volontaire du plan, distinct du hit test
   * @param {(frame: XRFrame) => {position: object, rotationY: number}|null} [options.readMarker] pose suivie du repère imprimé
   * @param {(position: object, orientation: object) => XRRigidTransform} [options.createRigidTransform]
   *   fabrique de poses WebXR ; par défaut new XRRigidTransform, remplacée dans les tests
   * @responsable Bilel Khlif
   * @date 2026-11-14
   * @role Réalité augmentée — hit test, pose et ancrage du terrain
   */
  constructor({ session, referenceSpace, view, getPlane = () => null, readMarker = null,
    createRigidTransform = (position, orientation) => new XRRigidTransform(position, orientation) }) {
    super();
    this.#session = session;
    this.#referenceSpace = referenceSpace;
    this.#view = view;
    this.#getPlane = getPlane;
    this.#readMarker = readMarker;
    this.#createRigidTransform = createRigidTransform;
  }

  /**
   * État courant : une valeur de PLACEMENT_STATES, ou null avant start().
   * @responsable Bilel Khlif
   * @date 2026-11-14
   * @role Réalité augmentée — hit test, pose et ancrage du terrain
   */
  get state() {
    return this.#state;
  }

  /**
   * Indique l'origine de la pose ou de la visée effectivement obtenue.
   * @responsable Bilel Khlif
   * @date 2026-12-05
   * @role WebXR — origine de la pose
   */
  get source() {
    return this.#source;
  }

  /**
   * Indique si la session attend le repère, même quand il est momentanément perdu.
   * @responsable Bilel Khlif
   * @date 2026-12-05
   * @role WebXR — état du mode d'image suivi
   */
  get markerMode() {
    return this.#markerMode;
  }

  /**
   * Vrai quand le terrain posé suit une ancre WebXR.
   * @responsable Bilel Khlif
   * @date 2026-11-14
   * @role Réalité augmentée — hit test, pose et ancrage du terrain
   */
  get anchored() {
    return this.#anchor !== null;
  }

  /**
   * Vrai quand le terrain est affiché à sa place, posé sur la surface ou devant l'utilisateur : les
   * touchers vont alors à l'interaction tactique (sprint 5), et non plus à la pose du terrain.
   * @returns {boolean}
   * @responsable Bilel Khlif
   * @date 2026-11-15
   * @role Réalité augmentée — séparation pose du terrain / interaction tactique
   */
  get pitchReady() {
    if (this.#stopped) return false;
    if (this.#state === PLACEMENT_STATES.PLACED) {
      return true;
    }
    return this.#state === PLACEMENT_STATES.IN_FRONT && !this.#view.needsPlacement;
  }

  /**
   * Démarre le hit test depuis le centre de l'écran. Sans hit test, passe en placement devant
   * l'utilisateur.
   * @returns {Promise<void>}
   * @responsable Bilel Khlif
   * @date 2026-11-14
   * @role Réalité augmentée — hit test, pose et ancrage du terrain
   */
  async start() {
    if (this.#stopped) return;
    const features = this.#session.enabledFeatures;
    if (Array.isArray(features) && !features.includes('hit-test')) {
      this.#normalState = PLACEMENT_STATES.IN_FRONT;
      if (!this.#markerMode) this.#setState(this.#normalState);
      return;
    }
    try {
      // Espace « viewer » : le rayon part du téléphone, dans la direction du regard.
      const viewerSpace = await this.#session.requestReferenceSpace('viewer');
      if (this.#stopped) return;
      const source = await this.#session.requestHitTestSource({ space: viewerSpace });
      if (this.#stopped) {
        source.cancel();
        return;
      }
      this.#hitTestSource = source;
      this.#normalState = PLACEMENT_STATES.SEARCHING;
      if (!this.#markerMode) this.#setState(this.#normalState);
    } catch (error) {
      if (this.#stopped) return;
      console.warn('Hit test indisponible : terrain placé devant l’utilisateur.', error);
      this.#normalState = PLACEMENT_STATES.IN_FRONT;
      if (!this.#markerMode) this.#setState(this.#normalState);
    }
  }

  /**
   * Demande la pose du terrain au prochain rendu (toucher sur l'écran). Sans effet si aucune
   * surface n'est visée : le toucher ne pose rien dans le vide.
   * @returns {boolean} vrai si la demande est prise en compte
   * @responsable Bilel Khlif
   * @date 2026-11-14
   * @role Réalité augmentée — hit test, pose et ancrage du terrain
   */
  requestPlacement() {
    if (this.#stopped || this.#markerMode || this.#state !== PLACEMENT_STATES.SURFACE) {
      return false;
    }
    this.#placementRequested = true;
    this.#requestedPlane = this.#aimedPlane;
    return true;
  }

  /**
   * Retire le terrain pour le poser ailleurs : l'ancre est supprimée, le réticule revient.
   * @responsable Bilel Khlif
   * @date 2026-11-14
   * @role Réalité augmentée — hit test, pose et ancrage du terrain
   */
  startOver() {
    if (this.#stopped || this.#state !== PLACEMENT_STATES.PLACED) {
      return;
    }
    this.#releaseAnchor();
    this.#view.liftPitch();
    this.#source = null;
    this.#setState(PLACEMENT_STATES.SEARCHING);
  }

  /**
   * Active une pose qui suit le repère réel ou restitue la pose ordinaire dans la même session.
   * @param {boolean} active
   * @responsable Bilel Khlif
   * @date 2026-12-05
   * @role WebXR — sélection du mode de suivi du repère
   */
  setMarkerMode(active) {
    if (typeof this.#readMarker !== 'function' || this.#stopped) return false;
    if (this.#markerMode === active) return true;
    this.#markerMode = active;
    this.#markerPlaced = false;
    this.#placementRequested = false;
    this.#aimedPlane = null;
    this.#requestedPlane = null;
    this.#source = null;
    this.#releaseAnchor();
    this.#view.liftPitch();
    this.#view.showReticle(null);
    this.#setState(active ? PLACEMENT_STATES.SEARCHING : this.#normalState);
    return true;
  }

  /**
   * Travail d'une image de la session, appelé par la boucle de rendu avec le XRFrame actif.
   * @param {XRFrame} frame
   * @responsable Bilel Khlif
   * @date 2026-11-14
   * @role Réalité augmentée — hit test, pose et ancrage du terrain
   */
  update(frame) {
    if (this.#stopped) return;
    if (this.#markerMode) {
      this.#followMarker(frame);
      return;
    }

    switch (this.#state) {
      case PLACEMENT_STATES.IN_FRONT:
        this.#aimInFront(frame);
        break;
      case PLACEMENT_STATES.SEARCHING:
      case PLACEMENT_STATES.SURFACE:
        this.#aim(frame, this.#readPlane());
        break;
      case PLACEMENT_STATES.PLACED:
        this.#followAnchor(frame);
        break;
      default:
        break; // hit test en cours de démarrage
    }
  }

  /**
   * Arrête le hit test et supprime l'ancre, à la fin de la session.
   * @responsable Bilel Khlif
   * @date 2026-11-14
   * @role Réalité augmentée — hit test, pose et ancrage du terrain
   */
  stop() {
    this.#stopped = true;
    this.#markerMode = false;
    this.#markerPlaced = false;
    this.#source = null;
    this.#aimedPlane = null;
    this.#requestedPlane = null;
    this.#placementRequested = false;
    try {
      this.#hitTestSource?.cancel();
    } catch {
      // Source déjà annulée avec la session.
    }
    this.#hitTestSource = null;
    this.#releaseAnchor();
  }

  /**
   * Sans hit test : place le terrain devant l'utilisateur dès que sa pose est connue.
   * @param {XRFrame} frame
   * @responsable Bilel Khlif
   * @date 2026-11-14
   * @role Réalité augmentée — hit test, pose et ancrage du terrain
   */
  #placeInFrontOnce(frame) {
    if (!this.#view.needsPlacement) {
      return;
    }
    // Pose du téléphone ; null tant que le suivi n'est pas établi.
    const viewerPose = frame.getViewerPose(this.#referenceSpace);
    if (viewerPose) {
      this.#view.placeInFront(viewerPose.transform);
      this.#source = 'in-front';
    }
  }

  /**
   * Tient compte d'un choix de plan même sur un appareil sans source de hit test.
   * @responsable Bilel Khlif
   * @date 2026-12-05
   * @role WebXR — navigation entre secours et plan sélectionné
   */
  #aimInFront(frame) {
    const plane = this.#readPlane();
    if (!plane) {
      this.#placeInFrontOnce(frame);
      return;
    }
    if (!this.#view.needsPlacement) this.#view.liftPitch();
    this.#aim(frame, plane);
  }

  /**
   * Lecture isolée du choix, qui ne rend jamais le hit test ordinaire dépendant du panneau.
   * @responsable Bilel Khlif
   * @date 2026-12-05
   * @role WebXR — plan choisi
   */
  #readPlane() {
    try {
      return this.#getPlane() ?? null;
    } catch {
      return null;
    }
  }

  /**
   * Déplace le réticule d'après le plan choisi ou le hit test par défaut.
   * @param {XRFrame} frame
   * @param {XRPlane|null} plane
   * @responsable Bilel Khlif
   * @date 2026-11-14
   * @role Réalité augmentée — hit test, pose et ancrage du terrain
   */
  #aim(frame, plane) {
    if (!plane && !this.#hitTestSource) {
      this.#placementRequested = false;
      this.#aimedPlane = null;
      this.#requestedPlane = null;
      this.#source = null;
      this.#view.showReticle(null);
      this.#setState(this.#normalState);
      this.#placeInFrontOnce(frame);
      return;
    }
    const hitPose = plane
      ? locateSelectedPlane(frame, plane, this.#referenceSpace, this.#view.scale ?? 1)
      : frame.getHitTestResults(this.#hitTestSource)[0]?.getPose(this.#referenceSpace);
    this.#aimedPlane = plane;
    this.#source = hitPose ? (plane ? 'plane-detection' : 'hit-test') : null;
    this.#view.showReticle(hitPose?.transform ?? null);
    this.#setState(hitPose ? PLACEMENT_STATES.SURFACE : PLACEMENT_STATES.SEARCHING);

    if (!this.#placementRequested) {
      return;
    }
    this.#placementRequested = false;
    const requestedPlane = this.#requestedPlane;
    this.#requestedPlane = null;
    if (!hitPose || requestedPlane !== plane) return;
    const viewerPose = plane ? null : frame.getViewerPose(this.#referenceSpace);
    const placement = plane ? hitPose.placement
      : viewerPose && computeSurfacePlacement(hitPose.transform.position, viewerPose.transform.position);
    if (!placement) return;
    this.#view.placeAt(placement);
    this.#setState(PLACEMENT_STATES.PLACED);
    void this.#createAnchor(frame, placement);
  }

  /**
   * Suit le repère tant qu'il livre une pose, puis masque le terrain jusqu'à sa réacquisition.
   * @responsable Bilel Khlif
   * @date 2026-12-05
   * @role WebXR — pose attachée au repère imprimé
   */
  #followMarker(frame) {
    let placement;
    try {
      placement = this.#readMarker(frame);
    } catch {
      // La lecture facultative peut échouer dans cette image.
    }
    const position = placement?.position;
    if (![position?.x, position?.y, position?.z, placement?.rotationY].every(Number.isFinite)) {
      if (this.#state === PLACEMENT_STATES.PLACED) this.#view.liftPitch();
      this.#source = null;
      this.#setState(PLACEMENT_STATES.SEARCHING);
      return;
    }
    if (this.#markerPlaced) this.#view.followMarker(placement);
    else this.#view.placeAt(placement);
    this.#markerPlaced = true;
    this.#source = 'marker-tracking';
    this.#setState(PLACEMENT_STATES.PLACED);
  }

  /**
   * Crée une ancre à la pose du terrain. createAnchor n'est valable que pendant l'image active :
   * c'est pourquoi le toucher ne pose pas le terrain tout de suite, mais à l'image suivante.
   * @param {XRFrame} frame
   * @param {{position: {x: number, y: number, z: number}, rotationY: number}} placement
   * @responsable Bilel Khlif
   * @date 2026-11-14
   * @role Réalité augmentée — hit test, pose et ancrage du terrain
   */
  async #createAnchor(frame, placement) {
    try {
      if (typeof frame.createAnchor !== 'function') return;
      const generation = ++this.#anchorGeneration;
      const pose = this.#createRigidTransform(placement.position, yawToQuaternion(placement.rotationY));
      const anchor = await frame.createAnchor(pose, this.#referenceSpace);
      if (!anchor) return;
      // Le terrain a pu être déplacé, ou la session arrêtée, pendant la création de l'ancre.
      if (generation !== this.#anchorGeneration || this.#stopped || this.#state !== PLACEMENT_STATES.PLACED) {
        deleteQuietly(anchor);
        return;
      }
      this.#anchor = anchor;
      this.#emitState();
    } catch (error) {
      // Ancres refusées (fonctionnalité non accordée) : le terrain reste posé, sans ancre.
      console.warn('Ancre WebXR indisponible : le terrain reste à sa pose.', error);
    }
  }

  /**
   * Terrain posé : suit la pose de son ancre, tant que le système la suit.
   * @param {XRFrame} frame
   * @responsable Bilel Khlif
   * @date 2026-11-14
   * @role Réalité augmentée — hit test, pose et ancrage du terrain
   */
  #followAnchor(frame) {
    const anchor = this.#anchor;
    if (!anchor || !frame.trackedAnchors?.has(anchor)) {
      return; // ancre perdue un instant : le terrain garde sa dernière pose
    }
    const anchorPose = frame.getPose(anchor.anchorSpace, this.#referenceSpace);
    if (anchorPose) {
      this.#view.followAnchor(anchorPose.transform);
    }
  }

  /**
   * Supprime l'ancre en cours, et invalide celle qui serait encore en création.
   * @responsable Bilel Khlif
   * @date 2026-11-14
   * @role Réalité augmentée — hit test, pose et ancrage du terrain
   */
  #releaseAnchor() {
    this.#anchorGeneration += 1;
    deleteQuietly(this.#anchor);
    this.#anchor = null;
  }

  /**
   * Change d'état et prévient les observateurs, seulement si l'état change.
   * @param {string} state une valeur de PLACEMENT_STATES
   * @responsable Bilel Khlif
   * @date 2026-11-14
   * @role Réalité augmentée — hit test, pose et ancrage du terrain
   */
  #setState(state) {
    if (state === this.#state) {
      return;
    }
    this.#state = state;
    this.#emitState();
  }

  /**
   * Prévient les observateurs de l'état courant.
   * @responsable Bilel Khlif
   * @date 2026-11-14
   * @role Réalité augmentée — hit test, pose et ancrage du terrain
   */
  #emitState() {
    this.emit('statechange', { state: this.#state, anchored: this.anchored });
  }
}
