/**
 * Extensions WebXR expérimentales. Aucune extension n'est demandée en mode standard.
 * Les états décrivent les fonctions accordées ou observées, jamais une validation physique.
 * Assistance à l'implémentation : voir ATTRIBUTION.md (§4).
 */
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
  'image-tracking',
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
  'image-tracking': 'Image Tracking',
});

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
export function extendXrSessionInit(base, advanced = false) {
  if (!advanced) return base;
  return {
    ...base,
    requiredFeatures: [...base.requiredFeatures],
    optionalFeatures: [...new Set([...base.optionalFeatures, ...XR_ADVANCED_FEATURES])],
    depthSensing: {
      usagePreference: ['cpu-optimized'],
      dataFormatPreference: ['luminance-alpha', 'float32'],
    },
  };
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
  #granted = new Set();
  #lightProbe = null;
  #probeGeneration = 0;
  #probeState = 'non demandé';
  #lightDefaults = [];
  #lightObserved = false;
  #planeObserved = false;
  #meshObserved = false;
  #planes = 0;
  #meshes = 0;
  #hands = 0;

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
   * À appeler uniquement après sessionstart, lorsqu'une session a été accordée.
   * @responsable Assistant ChatGPT (OpenAI), sous consigne de Bilel Khlif
   * @date 2026-12-04
   * @role Extensions WebXR — initialisation de la session
   */
  start({ session, features = [] }) {
    this.stop();
    this.#session = session;
    this.#granted = new Set(features);
    if (!this.#advanced || !this.#granted.has('light-estimation')) return;
    if (typeof session.requestLightProbe !== 'function') {
      this.#probeState = 'méthode absente';
      return;
    }
    this.#probeState = 'sonde en attente';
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
  update(_time, frame) {
    if (!this.#session || !frame) return;
    try {
      if (this.#granted.has('plane-detection') && frame.detectedPlanes != null) {
        this.#planeObserved = true;
        this.#planes = frame.detectedPlanes.size ?? 0;
      }
    } catch { /* API expérimentale indisponible dans cette image */ }
    try {
      if (this.#granted.has('mesh-detection') && frame.detectedMeshes != null) {
        this.#meshObserved = true;
        this.#meshes = frame.detectedMeshes.size ?? 0;
      }
    } catch { /* API expérimentale indisponible dans cette image */ }
    try {
      if (this.#granted.has('hand-tracking')) {
        let count = 0;
        for (const source of this.#session.inputSources ?? []) {
          if (source.hand) count += 1;
        }
        this.#hands = count;
      }
    } catch { /* Ne perturbe pas la sélection tactile */ }

    if (!this.#lightProbe || typeof frame.getLightEstimate !== 'function') return;
    try {
      const estimate = frame.getLightEstimate(this.#lightProbe);
      const p = estimate?.primaryLightIntensity;
      if (!p || ![p.x, p.y, p.z].every(Number.isFinite)) return;
      this.#lightObserved = true;
      this.#probeState = 'mesure observée';
      // Adaptation conservatrice et lissée, sans prétendre calculer une photométrie absolue.
      // Le rendu standard reste inchangé en l'absence d'une estimation réelle.
      const mean = Math.max(0, (p.x + p.y + p.z) / 3);
      const factor = clamp(0.75 + 0.18 * Math.log1p(mean), 0.65, 1.3);
      for (const { light, intensity } of this.#lightDefaults) {
        const target = intensity * factor;
        light.intensity += (target - light.intensity) * 0.08;
      }
    } catch {
      this.#probeState = 'lecture indisponible';
    }
  }

  /**
   * Restaure exactement l'éclairage initial, y compris si la sonde arrive après la sortie.
   * @responsable Assistant ChatGPT (OpenAI), sous consigne de Bilel Khlif
   * @date 2026-12-04
   * @role Extensions WebXR — restauration des ressources
   */
  stop() {
    ++this.#probeGeneration;
    for (const { light, intensity } of this.#lightDefaults) light.intensity = intensity;
    this.#lightDefaults = [];
    this.#session = null;
    this.#granted = new Set();
    this.#lightProbe = null;
    this.#probeState = 'non demandé';
    this.#lightObserved = false;
    this.#planeObserved = false;
    this.#meshObserved = false;
    this.#planes = 0;
    this.#meshes = 0;
    this.#hands = 0;
  }

  /**
   * Tableau de capacités contrôlable par tests. Une fonctionnalité non accordée n'est pas
   * déclarée « non supportée » : la permission ou l'implémentation peuvent aussi manquer.
   * @responsable Assistant ChatGPT (OpenAI), sous consigne de Bilel Khlif
   * @date 2026-12-04
   * @role Extensions WebXR — matrice de capacités
   */
  report() {
    return ALL_FEATURES.map((feature) => {
      const requested = STANDARD_FEATURES.includes(feature)
        || (this.#advanced && XR_ADVANCED_FEATURES.includes(feature));
      const granted = this.#session !== null && this.#granted.has(feature);
      let status = !this.#session ? 'session non ouverte' : !requested ? 'non demandé'
        : granted ? 'accordé, pas encore vérifié' : 'non accordé';
      if (granted && feature === 'dom-overlay') {
        status = this.#session.domOverlayState?.type ? 'actif' : 'accordé, état inconnu';
      }
      if (granted && feature === 'light-estimation') {
        status = this.#lightObserved ? 'actif (lumière adaptée)' : this.#probeState;
      }
      if (granted && feature === 'plane-detection' && this.#planeObserved) {
        status = 'API observée (' + this.#planes + ' plans)';
      }
      if (granted && feature === 'mesh-detection' && this.#meshObserved) {
        status = 'API observée (' + this.#meshes + ' maillages)';
      }
      if (granted && feature === 'hand-tracking') {
        status = this.#hands > 0 ? this.#hands + ' mains suivies (gestes non implémentés)'
          : 'accordé, aucune main observée';
      }
      if (granted && feature === 'depth-sensing') {
        status = 'accordé, occlusion non implémentée';
      }
      if (feature === 'image-tracking') {
        status = 'non demandé (image de référence absente)';
      }
      return { feature, label: LABELS[feature], requested, granted, status };
    });
  }

  /**
   * État détaillé du panneau ?diagnostics, clairement marqué en cas d'émulation.
   * @responsable Assistant ChatGPT (OpenAI), sous consigne de Bilel Khlif
   * @date 2026-12-04
   * @role Extensions WebXR — synthèse diagnostique
   */
  summary() {
    if (!this.#session) {
      return this.#advanced
        ? 'Session non ouverte : extensions non testées' : 'Mode standard : extensions non demandées';
    }
    const title = this.#emulated ? 'ÉMULATION IWER (pas un essai natif)' : 'Session XR (test matériel non attesté)';
    return title + '\n' + this.report().map((r) => r.label + ' : ' + r.status).join('\n');
  }
}
