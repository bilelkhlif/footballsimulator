/**
 * Extensions WebXR expérimentales. Aucune extension n'est demandée en mode standard.
 * Les états décrivent les fonctions accordées ou observées, jamais une validation physique.
 * Assistance à l'implémentation : voir ATTRIBUTION.md (§4).
 */
import { XrImageTracker } from './xr-image-tracking.mjs';
import { hasTrackedHandPose } from './xr-input.mjs';

export const XR_ADVANCED_PARAMETER = 'xr-advanced';

export const XR_ADVANCED_FEATURES = Object.freeze([
  'light-estimation',
  'plane-detection',
  'mesh-detection',
  'hand-tracking',
  'depth-sensing',
]);

const STANDARD_FEATURES = Object.freeze(['hit-test', 'anchors', 'dom-overlay']);
const ALL_FEATURES = Object.freeze([
  ...STANDARD_FEATURES,
  ...XR_ADVANCED_FEATURES,
  'marker-tracking',
]);

const LABELS = Object.freeze({
  'hit-test': 'Hit Test',
  anchors: 'Anchors',
  'dom-overlay': 'DOM Overlay',
  'light-estimation': 'Light Estimation',
  'plane-detection': 'Plane Detection',
  'mesh-detection': 'Mesh Detection',
  'hand-tracking': 'Hand Tracking',
  'depth-sensing': 'Depth Sensing',
  'marker-tracking': 'Suivi du repère',
});

const LIGHT_STALE_MS = 750;
const DEPTH_SAMPLE_MS = 250;

const MARKER_STATUS = {
  waiting: 'en attente du repère', tracked: 'repère suivi', lost: 'repère perdu',
  emulated: 'estimation du navigateur, pose suspendue', 'non-horizontal': 'repère à poser à plat',
  unavailable: 'lecture du repère indisponible', untrackable: 'repère jugé non traçable',
};

/**
 * @responsable Assistant ChatGPT (OpenAI), sous consigne de Bilel Khlif
 * @date 2026-12-04
 * @role Extensions WebXR — bornage des mesures
 */
function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

/**
 * Le mode expérimental est volontaire : ?xr-advanced, et uniquement pendant cette page.
 * @responsable Assistant ChatGPT (OpenAI), sous consigne de Bilel Khlif
 * @date 2026-12-04
 * @role Extensions WebXR — activation explicite
 */
export function isAdvancedXrRequested(search = '') {
  return new URLSearchParams(search).has(XR_ADVANCED_PARAMETER);
}

/**
 * Augmente une demande XR sans jamais modifier l'objet d'entrée.
 * Le mode standard doit rester octet pour octet compatible avec les tests préexistants.
 * L'image tracking n'est pas demandée sans trackedImages valides.
 * @responsable Assistant ChatGPT (OpenAI), sous consigne de Bilel Khlif
 * @date 2026-12-04
 * @role Extensions WebXR — construction sûre des options de session
 */
export function extendXrSessionInit(base, experiment = null) {
  if (!experiment) return base;
  const selected = XR_ADVANCED_FEATURES.filter((feature) => experiment.features?.includes(feature));
  const marker = experiment.marker;
  const requestMarker = ['marker-tracking', 'image-tracking'].includes(marker?.feature)
    && marker.descriptor?.image && Number.isFinite(marker.descriptor.widthInMeters)
    && marker.descriptor.widthInMeters > 0;
  if (!selected.length && !requestMarker) return base;
  const optionalFeatures = [...new Set([...base.optionalFeatures, ...selected])];
  const init = { ...base, optionalFeatures };
  if (selected.includes('depth-sensing')) {
    init.depthSensing = { usagePreference: ['cpu-optimized'], dataFormatPreference: ['float32', 'luminance-alpha'] };
  }
  if (requestMarker) {
    optionalFeatures.push(marker.feature);
    init.trackedImages = [marker.descriptor];
  }
  return init;
}

/**
 * Ne jamais confondre fonctionnalité accordée, méthode présente et fonctionnalité observée.
 * Les nouvelles fonctionnalités ne prétendent pas effectuer l'occlusion ni les gestes.
 * @responsable Assistant ChatGPT (OpenAI), sous consigne de Bilel Khlif
 * @date 2026-12-04
 * @role Extensions WebXR — suivi des capacités observées
 */
export class XrExtensionMonitor {
  #scene;
  #advanced;
  #emulated;
  #session = null;
  #referenceSpace = null;
  #requested = new Set();
  #granted = null;
  #markerFeature = 'marker-tracking';
  #marker = new XrImageTracker();
  #markerPlacementMode = false;
  #lightProbe = null;
  #probeGeneration = 0;
  #probeState = 'non demandé';
  #lightDefaults = [];
  #lastLight = null;
  #planeCount = null;
  #planes = [];
  #meshCount = null;
  #hands = 0;
  #depth = null;
  #lastDepth = -Infinity;

  /**
   * Restaure la lumière même quand une session masquée ne produit plus de callbacks d'image.
   * @responsable Bilel Khlif
   * @date 2026-12-05
   * @role Extensions WebXR — suspension de la mesure d'éclairage
   */
  #onVisibilityChange = () => {
    if (this.#session?.visibilityState !== 'visible' && this.#lightProbe) {
      this.#restoreLight();
      this.#probeState = 'suivi indisponible, éclairage restauré';
    }
  };

  /**
   * @responsable Assistant ChatGPT (OpenAI), sous consigne de Bilel Khlif
   * @date 2026-12-04
   * @role Extensions WebXR — construction du moniteur
   */
  constructor({ scene = null, advanced = false, emulated = false } = {}) {
    this.#scene = scene;
    this.#advanced = Boolean(advanced);
    this.#emulated = Boolean(emulated);
  }

  /**
   * @responsable Assistant ChatGPT (OpenAI), sous consigne de Bilel Khlif
   * @date 2026-12-04
   * @role Extensions WebXR — lecture du mode actif
   */
  get advanced() {
    return this.#advanced;
  }

  /**
   * Plans de la dernière image pour le sélecteur. La pose revalide le plan dans l'image courante.
   * @responsable Bilel Khlif
   * @date 2026-12-05
   * @role Extensions WebXR — candidats de placement
   */
  get planes() {
    return this.#planes;
  }

  /**
   * Indique si le suivi du repère peut être choisi pendant la session.
   * @responsable Bilel Khlif
   * @date 2026-12-05
   * @role Extensions WebXR — disponibilité de la pose par repère
   */
  get markerAvailable() {
    return this.#canObserve(this.#markerFeature) && !['unavailable', 'untrackable'].includes(this.#marker.state);
  }

  /**
   * Quand le repère commande la pose, la lecture est faite une fois depuis la pose du terrain.
   * @responsable Bilel Khlif
   * @date 2026-12-05
   * @role Extensions WebXR — lecture coordonnée du repère
   */
  setMarkerPlacementMode(active) {
    this.#markerPlacementMode = active;
  }

  /**
   * Renvoie la pose effective du repère pour l'image active.
   * @responsable Bilel Khlif
   * @date 2026-12-05
   * @role Extensions WebXR — pose du repère de jeu
   */
  readMarker(frame) {
    if (!this.#canObserve(this.#markerFeature)) return null;
    try { return this.#marker.update(frame).placement; } catch { return null; }
  }

  /**
   * Une liste d'accords absente est inconnue. On observe alors seulement les fonctions demandées.
   * @responsable Bilel Khlif
   * @date 2026-12-05
   * @role Extensions WebXR — interprétation des autorisations
   */
  #canObserve(feature) {
    return this.#session !== null && this.#requested.has(feature) && (this.#granted?.has(feature) ?? true);
  }

  /**
   * À appeler uniquement après sessionstart, lorsqu'une session a été accordée.
   * @responsable Assistant ChatGPT (OpenAI), sous consigne de Bilel Khlif
   * @date 2026-12-04
   * @role Extensions WebXR — initialisation de la session
   */
  start({ session, referenceSpace, requestedFeatures = [], features = [], grantsKnown = true }) {
    this.stop();
    this.#session = session;
    this.#referenceSpace = referenceSpace;
    this.#requested = new Set(requestedFeatures);
    this.#granted = grantsKnown ? new Set(features) : null;
    this.#markerFeature = this.#requested.has('image-tracking') ? 'image-tracking' : 'marker-tracking';
    if (!this.#advanced) return;
    if (this.#canObserve(this.#markerFeature)) {
      try { this.#marker.start({ session, referenceSpace, feature: this.#markerFeature }); } catch { this.#marker.stop(); }
    }
    if (!this.#canObserve('light-estimation')) return;
    if (typeof session.requestLightProbe !== 'function') {
      this.#probeState = 'méthode absente';
      return;
    }
    this.#probeState = 'sonde en attente';
    session.addEventListener?.('visibilitychange', this.#onVisibilityChange);
    const generation = ++this.#probeGeneration;
    this.#lightDefaults = (this.#scene?.children ?? [])
      .filter((light) => (light.isHemisphereLight || light.isDirectionalLight) && Number.isFinite(light.intensity))
      .map((light) => ({ light, intensity: light.intensity }));
    try {
      Promise.resolve(session.requestLightProbe()).then((probe) => {
        if (this.#probeGeneration !== generation || this.#session !== session) return;
        this.#lightProbe = probe;
        this.#probeState = probe ? 'sonde prête, mesure en attente' : 'sonde non fournie';
      }).catch(() => {
        if (this.#probeGeneration === generation) this.#probeState = 'sonde refusée';
      });
    } catch {
      this.#probeState = 'sonde refusée';
    }
  }

  /**
   * Ne lit qu'un nombre borné de métadonnées pendant une image XR.
   * Une API expérimentale défectueuse ne doit jamais interrompre le rendu WebGPU.
   * @responsable Assistant ChatGPT (OpenAI), sous consigne de Bilel Khlif
   * @date 2026-12-04
   * @role Extensions WebXR — observation d'image et lumière
   */
  update(time, frame) {
    if (!this.#advanced || !this.#session || !frame || (frame.session && frame.session !== this.#session)) return;
    if (this.#canObserve('plane-detection')) {
      this.#planeCount = null;
      this.#planes = [];
      try {
        const planes = frame.detectedPlanes;
        if (planes) {
          this.#planeCount = planes.size;
          for (const plane of planes) {
            if (plane.orientation === 'horizontal') this.#planes.push(plane);
            if (this.#planes.length >= 24) break;
          }
        }
      } catch { /* lecture facultative; la pose par hit test continue */ }
    }
    if (this.#canObserve('mesh-detection')) {
      this.#meshCount = null;
      try { this.#meshCount = frame.detectedMeshes?.size ?? null; } catch { /* extension facultative */ }
    }
    if (this.#canObserve('hand-tracking')) {
      this.#hands = 0;
      try {
        for (const source of this.#session.inputSources ?? []) {
          if (hasTrackedHandPose(frame, source, this.#referenceSpace)) this.#hands += 1;
        }
      } catch { /* la sélection tactile reste disponible */ }
    }
    if (!this.#markerPlacementMode) this.readMarker(frame);

    const readDepth = this.#canObserve('depth-sensing') && time - this.#lastDepth >= DEPTH_SAMPLE_MS;
    if (!readDepth && !this.#lightProbe) return;
    let viewerPose = null;
    try {
      if (!this.#session.visibilityState || this.#session.visibilityState === 'visible') {
        viewerPose = frame.getViewerPose(this.#referenceSpace);
      }
    } catch { /* suivi temporairement indisponible */ }
    if (this.#lightProbe) this.#updateLight(time, frame, viewerPose !== null);
    if (readDepth) {
      this.#lastDepth = time;
      this.#depth = null;
      try {
        const view = viewerPose?.views[0];
        const depth = view && frame.getDepthInformation?.(view);
        if (depth && depth.width > 0 && depth.height > 0) {
          const centerMeters = depth.getDepthInMeters(0.5, 0.5);
          if (Number.isFinite(centerMeters) && centerMeters > 0) {
            this.#depth = { width: depth.width, height: depth.height, centerMeters };
          }
        }
      } catch { /* aucune profondeur inventée quand l'API est indisponible */ }
    }
  }

  /**
   * Lisse les gains selon le temps des images et restaure les intensités après perte de suivi.
   * @responsable Bilel Khlif
   * @date 2026-12-05
   * @role Extensions WebXR — adaptation d'éclairage WebGPU
   */
  #updateLight(time, frame, tracked) {
    let energy = null;
    if (tracked) {
      try {
        const estimate = frame.getLightEstimate?.(this.#lightProbe);
        const primary = estimate?.primaryLightIntensity;
        const direct = positiveLightMean(primary && [primary.x, primary.y, primary.z]);
        const ambient = positiveLightMean(estimate?.sphericalHarmonicsCoefficients?.subarray(0, 3));
        if (ambient || direct) energy = { ambient: ambient || direct, direct: direct ?? ambient };
      } catch { /* une estimation manquante ne bloque jamais la boucle */ }
    }
    if (!energy) {
      if (!tracked || (this.#lastLight !== null && time - this.#lastLight >= LIGHT_STALE_MS)) {
        this.#restoreLight();
        this.#probeState = tracked ? 'mesure indisponible' : 'suivi indisponible, éclairage restauré';
      }
      return;
    }
    const delta = this.#lastLight === null ? 16 : clamp(time - this.#lastLight, 0, 100);
    this.#lastLight = time;
    const blend = 1 - Math.exp(-delta / 350);
    for (const { light, intensity } of this.#lightDefaults) {
      const mean = light.isHemisphereLight ? energy.ambient : energy.direct;
      const gain = clamp(0.75 + 0.28 * Math.log1p(mean), 0.72, 1.35);
      light.intensity += (intensity * gain - light.intensity) * blend;
    }
    this.#probeState = this.#lightDefaults.length ? 'actif (lumière adaptée)' : 'mesure observée';
  }

  /**
   * Rétablit la lumière de la scène sans invalider une sonde qui peut redevenir utilisable.
   * @responsable Bilel Khlif
   * @date 2026-12-05
   * @role Extensions WebXR — retour à l'éclairage de référence
   */
  #restoreLight() {
    for (const { light, intensity } of this.#lightDefaults) light.intensity = intensity;
    this.#lastLight = null;
  }

  /**
   * Restaure exactement l'éclairage initial, y compris si la sonde arrive après la sortie.
   * @responsable Assistant ChatGPT (OpenAI), sous consigne de Bilel Khlif
   * @date 2026-12-04
   * @role Extensions WebXR — restauration des ressources
   */
  stop() {
    ++this.#probeGeneration;
    this.#session?.removeEventListener?.('visibilitychange', this.#onVisibilityChange);
    this.#restoreLight();
    this.#lightDefaults = [];
    this.#session = null;
    this.#referenceSpace = null;
    this.#requested = new Set();
    this.#granted = null;
    this.#marker.stop();
    this.#markerPlacementMode = false;
    this.#lightProbe = null;
    this.#probeState = 'non demandé';
    this.#planeCount = null;
    this.#planes = [];
    this.#meshCount = null;
    this.#hands = 0;
    this.#depth = null;
    this.#lastDepth = -Infinity;
  }

  /**
   * Tableau de capacités contrôlable par tests. Une fonctionnalité non accordée n'est pas
   * déclarée « non supportée » : la permission ou l'implémentation peuvent aussi manquer.
   * @param {import('./ar-surface.mjs').SurfacePlacement|null} [placement] pose réellement utilisée
   * @responsable Assistant ChatGPT (OpenAI), sous consigne de Bilel Khlif
   * @date 2026-12-04
   * @role Extensions WebXR — matrice de capacités
   */
  report(placement = null) {
    return ALL_FEATURES.map((feature) => {
      const descriptor = feature === 'marker-tracking' ? this.#markerFeature : feature;
      const requested = this.#requested.has(descriptor);
      const granted = this.#session && requested ? (this.#granted?.has(descriptor) ?? null) : false;
      let status = !this.#session ? 'session non ouverte' : !requested ? 'non demandé'
        : granted === null ? 'accord non renseigné' : granted ? 'en attente de données' : 'non accordé';
      let observed = false;
      const active = this.#canObserve(descriptor);
      if (active && feature === 'hit-test' && placement?.source === 'hit-test') {
        observed = true;
        status = placement.pitchReady ? 'terrain posé par hit test' : 'surface visée par hit test';
      }
      if (active && feature === 'anchors' && placement?.anchored) {
        observed = true;
        status = 'ancre créée pour la pose';
      }
      if (active && feature === 'dom-overlay') {
        observed = Boolean(this.#session.domOverlayState?.type);
        status = this.#session.domOverlayState?.type ? 'actif' : 'accordé, état inconnu';
      }
      if (active && feature === 'light-estimation') {
        observed = this.#lastLight !== null;
        status = this.#probeState;
      }
      if (active && feature === 'plane-detection' && this.#planeCount !== null) {
        observed = this.#planeCount > 0;
        status = `Plans détectés : ${this.#planeCount}, dont ${this.#planes.length} horizontaux`;
      }
      if (active && feature === 'mesh-detection' && this.#meshCount !== null) {
        observed = this.#meshCount > 0;
        status = `${this.#meshCount} maillage(s) détecté(s), occlusion inactive`;
      }
      if (active && feature === 'hand-tracking') {
        observed = this.#hands > 0;
        status = observed ? `${this.#hands} main(s) avec pose, sélection par pincement natif` : 'aucune pose de main';
      }
      if (active && feature === 'depth-sensing') {
        observed = this.#depth !== null;
        status = observed ? `profondeur CPU ${this.#depth.width} × ${this.#depth.height}, centre ${this.#depth.centerMeters.toFixed(2)} m, occlusion inactive`
          : 'aucune mesure CPU valide, occlusion inactive';
      }
      if (active && feature === 'marker-tracking') {
        observed = ['tracked', 'non-horizontal'].includes(this.#marker.state);
        status = `${MARKER_STATUS[this.#marker.state] ?? 'lecture en attente'} (${descriptor})`;
      }
      return { feature, label: LABELS[feature], requested, granted, observed, status };
    });
  }

  /**
   * État détaillé du panneau ?diagnostics, clairement marqué en cas d'émulation.
   * @param {import('./ar-surface.mjs').SurfacePlacement|null} [placement] pose réellement utilisée
   * @responsable Assistant ChatGPT (OpenAI), sous consigne de Bilel Khlif
   * @date 2026-12-04
   * @role Extensions WebXR — synthèse diagnostique
   */
  summary(placement = null) {
    if (!this.#session) {
      return this.#advanced
        ? 'Session non ouverte : extensions non testées' : 'Mode standard : extensions non demandées';
    }
    const title = this.#emulated ? 'ÉMULATION IWER (pas un essai natif)' : 'Session XR (test matériel non attesté)';
    return title + '\n' + this.report(placement).map(({ label, requested, granted, status }) => {
      const consent = requested && granted !== false ? (granted ? 'accordé · ' : 'accord inconnu · ') : '';
      return `${label} : ${consent}${status}`;
    }).join('\n');
  }
}

/**
 * Moyenne triplet HDR avec contrôle des valeurs et sans débordement de la somme.
 * @responsable Bilel Khlif
 * @date 2026-12-05
 * @role Extensions WebXR — validation d'estimation lumineuse
 */
function positiveLightMean(rgb) {
  if (rgb?.length !== 3 || !rgb.every((component) => Number.isFinite(component) && component >= 0)) return null;
  return Math.min(1e6, rgb[0] / 3 + rgb[1] / 3 + rgb[2] / 3);
}
