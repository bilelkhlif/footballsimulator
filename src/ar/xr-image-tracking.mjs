/**
 * Préchargement du repère imprimé et lecture des poses du suivi d'image WebXR.
 * Assistance à l'implémentation : voir ATTRIBUTION.md (§4).
 */
import { SURFACE_OFFSET } from './ar-placement.mjs';

const MARKER_URL = new URL('../../assets/xr/football-marker.png', import.meta.url);
export const XR_MARKER_WIDTH_METERS = 0.15;
const MIN_UPWARD_NORMAL = Math.cos(Math.PI / 12);

/**
 * Détecte l'ancienne API Blink par sa méthode distinctive. Une seule option est demandée.
 * @param {XRSession} [prototype]
 * @returns {'marker-tracking'|'image-tracking'}
 * @responsable Bilel Khlif
 * @date 2026-12-05
 * @role WebXR — descripteur de suivi d'image
 */
export function markerTrackingFeature(prototype = globalThis.XRSession?.prototype) {
  if (typeof prototype?.getImageTrackability !== 'function' && typeof prototype?.getTrackedImageScores === 'function') {
    return 'image-tracking';
  }
  return 'marker-tracking';
}

/**
 * Prépare le bitmap avant le clic d'entrée en AR et le garde disponible pour les ouvertures suivantes.
 * @responsable Bilel Khlif
 * @date 2026-12-05
 * @role WebXR — préparation du repère de suivi d'image
 */
export class XrMarkerAsset {
  #fetch;
  #createBitmap;
  #controller = null;
  #pending = null;
  #status = 'idle';
  #descriptor = null;

  /**
   * @responsable Bilel Khlif
   * @date 2026-12-05
   * @role WebXR — dépendances de chargement du repère
   */
  constructor({ fetchImage = (url, options) => fetch(url, options), createBitmap = (blob) => createImageBitmap(blob) } = {}) {
    this.#fetch = fetchImage;
    this.#createBitmap = createBitmap;
  }

  /**
   * @returns {string}
   * @responsable Bilel Khlif
   * @date 2026-12-05
   * @role WebXR — état du préchargement
   */
  get status() { return this.#status; }

  /**
   * @returns {{image: ImageBitmap, widthInMeters: number}|null}
   * @responsable Bilel Khlif
   * @date 2026-12-05
   * @role WebXR — accès synchrone au descripteur prêt
   */
  get descriptor() { return this.#descriptor; }

  /**
   * Démarre ou rejoint le préchargement. Un échec laisse une prochaine tentative possible.
   * @returns {Promise<boolean>}
   * @responsable Bilel Khlif
   * @date 2026-12-05
   * @role WebXR — préchargement du repère
   */
  prepare() {
    if (this.#descriptor) return Promise.resolve(true);
    if (!this.#pending) {
      const controller = new AbortController();
      this.#controller = controller;
      this.#status = 'loading';
      this.#pending = Promise.resolve().then(() => this.#load(controller));
    }
    return this.#pending;
  }

  /**
   * Libère le bitmap et annule une récupération en cours. Un décodage tardif sera libéré aussi.
   * @responsable Bilel Khlif
   * @date 2026-12-05
   * @role WebXR — nettoyage du repère hors session
   */
  close() {
    this.#controller?.abort();
    this.#controller = null;
    this.#pending = null;
    this.#descriptor?.image.close();
    this.#descriptor = null;
    this.#status = 'idle';
  }

  /**
   * @param {AbortController} controller
   * @returns {Promise<boolean>}
   * @responsable Bilel Khlif
   * @date 2026-12-05
   * @role WebXR — décodage et validation du bitmap
   */
  async #load(controller) {
    try {
      if (controller.signal.aborted) return false;
      const response = await this.#fetch(MARKER_URL, { signal: controller.signal });
      if (!response.ok) throw new Error('Repère imprimé indisponible.');
      const blob = await response.blob();
      if (controller.signal.aborted) return false;
      const image = await this.#createBitmap(blob);
      if (this.#controller !== controller) {
        image.close();
        return false;
      }
      if (!(image.width > 0 && image.height > 0)) {
        image.close();
        throw new Error('Bitmap de repère vide.');
      }
      this.#descriptor = Object.freeze({ image, widthInMeters: XR_MARKER_WIDTH_METERS });
      this.#status = 'ready';
      return true;
    } catch {
      if (this.#controller === controller) this.#status = 'failed';
      return false;
    } finally {
      if (this.#controller === controller) {
        this.#controller = null;
        this.#pending = null;
      }
    }
  }
}

/**
 * La spécification utilise +Z comme normale, l'ancienne API Chromium sur ARCore expose +Y.
 * Le +X pointe vers le bord droit dans les deux cas et donne l'axe de longueur du terrain.
 * @param {XRRigidTransform|undefined} transform
 * @param {boolean} legacy
 * @returns {{position: {x: number, y: number, z: number}, rotationY: number}|null|undefined}
 * @responsable Bilel Khlif
 * @date 2026-12-05
 * @role WebXR — conversion de la pose du repère en pose du terrain
 */
function markerPlacement(transform, legacy) {
  if (!transform?.position || !transform.orientation) return undefined;
  const position = transform.position;
  let { x, y, z, w } = transform.orientation;
  if (![position.x, position.y, position.z, x, y, z, w].every(Number.isFinite)) return undefined;
  const length = Math.hypot(x, y, z, w);
  if (length < 1e-6 || !Number.isFinite(length)) return undefined;
  x /= length;
  y /= length;
  z /= length;
  w /= length;
  const upward = legacy ? 1 - 2 * (x * x + z * z) : 2 * (y * z - x * w);
  if (upward < MIN_UPWARD_NORMAL) return null;

  const rightX = 1 - 2 * (y * y + z * z);
  const rightZ = 2 * (x * z - y * w);
  return {
    position: { x: position.x, y: position.y + SURFACE_OFFSET, z: position.z },
    rotationY: Math.atan2(-rightZ, rightX) || 0,
  };
}

/**
 * Lit uniquement les résultats de l'image WebXR durant la session active. Une pose extrapolée
 * ne fait pas bouger le terrain et la prochaine mesure réellement suivie permet la reprise.
 * @responsable Bilel Khlif
 * @date 2026-12-05
 * @role WebXR — suivi du repère imprimé
 */
export class XrImageTracker {
  #session = null;
  #referenceSpace = null;
  #legacy = false;
  #generation = 0;
  #state = 'inactive';
  #trackability = 'unknown';
  #hasTracked = false;

  /**
   * @returns {string}
   * @responsable Bilel Khlif
   * @date 2026-12-05
   * @role WebXR — observation courante du repère
   */
  get state() { return this.#state; }

  /**
   * @returns {string}
   * @responsable Bilel Khlif
   * @date 2026-12-05
   * @role WebXR — aptitude à suivre l'image selon le navigateur
   */
  get trackability() { return this.#trackability; }

  /**
   * Lie l'observation à la session qui a effectivement accordé l'extension.
   * @param {{session: XRSession, referenceSpace: XRSpace, feature?: string}} context
   * @responsable Bilel Khlif
   * @date 2026-12-05
   * @role WebXR — début de l'observation du repère
   */
  start({ session, referenceSpace, feature = markerTrackingFeature(session) }) {
    this.stop();
    this.#session = session;
    this.#referenceSpace = referenceSpace;
    this.#legacy = feature === 'image-tracking';
    this.#state = 'waiting';
    const generation = this.#generation;
    try {
      const readTrackability = session.getImageTrackability ?? session.getTrackedImageScores;
      if (typeof readTrackability !== 'function') return;
      this.#trackability = 'pending';
      Promise.resolve(readTrackability.call(session)).then((scores) => {
        if (generation !== this.#generation) return;
        const score = scores?.[0];
        this.#trackability = !score ? 'unknown' : score === 'untrackable' ? 'untrackable' : 'trackable';
      }).catch(() => {
        if (generation === this.#generation) this.#trackability = 'unavailable';
      });
    } catch {
      this.#trackability = 'unavailable';
    }
  }

  /**
   * Les seuls résultats utilisables proviennent de l'image numéro 0, à plat, et sont `tracked`.
   * @param {XRFrame} frame
   * @returns {{state: string, placement: ReturnType<typeof markerPlacement>}}
   * @responsable Bilel Khlif
   * @date 2026-12-05
   * @role WebXR — acquisition, perte et reprise de la pose d'image
   */
  update(frame) {
    const placement = this.#readPose(frame);
    return { state: this.#state, placement };
  }

  /**
   * @param {XRFrame} frame
   * @returns {ReturnType<typeof markerPlacement>}
   * @responsable Bilel Khlif
   * @date 2026-12-05
   * @role WebXR — lecture des données natives du suivi d'image
   */
  #readPose(frame) {
    if (!this.#session || !frame) return null;
    try {
      if (frame.session && frame.session !== this.#session) return null;
      if (typeof frame.getImageTrackingResults !== 'function') {
        this.#state = 'unavailable';
        return null;
      }
      // La spécification et l'API expérimentale Blink renvoient toutes deux un tableau gelé.
      const result = frame.getImageTrackingResults()?.find(({ index }) => index === 0);
      if (result?.trackingState === 'emulated') {
        this.#state = 'emulated';
        return null;
      }
      if (result?.trackingState === 'tracked') {
        const pose = result.imageSpace && frame.getPose(result.imageSpace, this.#referenceSpace);
        if (pose?.transform) {
          const placement = markerPlacement(pose.transform, this.#legacy);
          if (placement !== undefined) {
            this.#state = placement ? 'tracked' : 'non-horizontal';
            this.#hasTracked ||= placement !== null;
            return placement;
          }
        }
      }
      this.#state = this.#hasTracked ? 'lost' : this.#trackability === 'untrackable' ? 'untrackable' : 'waiting';
    } catch {
      this.#state = this.#hasTracked ? 'lost' : 'unavailable';
    }
    return null;
  }

  /**
   * Oublie la pose et ignore toute promesse de l'ancienne session.
   * @responsable Bilel Khlif
   * @date 2026-12-05
   * @role WebXR — fin du suivi d'image
   */
  stop() {
    this.#generation++;
    this.#session = null;
    this.#referenceSpace = null;
    this.#legacy = false;
    this.#state = 'inactive';
    this.#trackability = 'unknown';
    this.#hasTracked = false;
  }
}
