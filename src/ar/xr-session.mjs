/**
 * Gestion des sessions WebXR immersive-ar (sprint 2, cahier §5.3), rendues en WebGPU depuis
 * le sprint 3.
 *
 * Enchaînement d'une entrée en AR :
 * 1. vérifier que WebXR existe, que le mode immersive-ar est pris en charge et que le navigateur
 *    sait relier WebXR à WebGPU (XRGPUBinding) : sans cette liaison, il n'y a pas d'AR, car
 *    l'application n'a pas d'autre moteur de rendu ;
 * 2. demander la session au navigateur (navigator.xr.requestSession), avec les fonctionnalités
 *    obligatoires local-floor et webgpu, et facultatives hit-test, anchors et dom-overlay ;
 * 3. demander l'espace de référence local-floor, pour échouer tôt et clairement ;
 * 4. confier la session à three.js (renderer.xr.setSession) : il crée la liaison XRGPUBinding
 *    avec le périphérique WebGPU, une couche de projection (XRProjectionLayer) et cadence la
 *    boucle de rendu ;
 * 5. donner à three.js l'espace local-floor obtenu à l'étape 3.
 *
 * Le module signale le cycle de vie par des événements (patron Observer) : sessionstart,
 * sessionend et sessionerror. Il ne connaît ni l'interface HTML ni les objets de la scène :
 * c'est main.mjs qui s'abonne et met à jour l'affichage.
 *
 * Assistance à l'implémentation : voir ATTRIBUTION.md (§4).
 */
import { EventEmitter } from '../events.mjs';
import { extendXrSessionInit } from './xr-extensions.mjs';

/** Mode de session demandé au navigateur. */
const SESSION_MODE = 'immersive-ar';

/** Espace de référence : origine au sol, à l'endroit où se trouve l'utilisateur au départ. */
const REFERENCE_SPACE_TYPE = 'local-floor';

/** Fonctionnalité WebXR qui fait rendre la session en WebGPU (spécification WebXR/WebGPU Binding). */
const WEBGPU_FEATURE = 'webgpu';

/**
 * Fonctionnalités facultatives : détection des surfaces et ancres (sprint 3). L'application
 * reste utilisable sans elles : le terrain est alors placé devant l'utilisateur, comme au sprint 2.
 */
const OPTIONAL_FEATURES = Object.freeze(['hit-test', 'anchors']);

/** Causes d'échec transmises avec l'événement sessionerror. */
export const AR_ERROR_REASONS = Object.freeze({
  UNAVAILABLE: 'unavailable', // navigator.xr absent : navigateur sans WebXR ou page en HTTP
  UNSUPPORTED: 'unsupported', // WebXR présent, mais sans le mode immersive-ar
  WEBGPU_BINDING: 'webgpu-binding', // XRGPUBinding absent : WebXR ne sait pas afficher du WebGPU
  REJECTED: 'rejected', // session refusée : autorisation de la caméra, ARCore absent…
  REFERENCE_SPACE: 'reference-space', // espace local-floor indisponible sur l'appareil
  LAYER: 'layer', // three.js n'a pas pu relier son rendu à la session
});

/**
 * Indique si le navigateur expose la liaison WebXR/WebGPU. Dans Chrome 157, elle est encore
 * derrière le réglage chrome://flags/#webxr-webgpu-binding, sur Android et sous Windows.
 * @returns {boolean}
 * @responsable Bilel Khlif
 * @date 2026-11-14
 * @role Session WebXR — détection de la liaison WebXR/WebGPU
 */
export function hasWebGpuXrBinding() {
  return typeof globalThis.XRGPUBinding === 'function';
}

/**
 * Termine une session sans propager d'erreur, si elle est déjà terminée par exemple.
 * @param {XRSession} session
 * @returns {Promise<void>}
 * @responsable Bilel Khlif
 * @date 2026-11-09
 * @role Session WebXR — cycle de vie de la session immersive-ar
 */
async function endQuietly(session) {
  try {
    await session.end();
  } catch {
    // La session est déjà terminée : rien à faire.
  }
}

/**
 * Indique la couche de rendu que three.js a attachée à la session : la couche de projection
 * WebGPU (XRProjectionLayer) créée par XRGPUBinding, listée dans renderState.layers.
 * @param {XRSession} session
 * @returns {'XRProjectionLayer'|null}
 * @responsable Bilel Khlif
 * @date 2026-11-09
 * @role Session WebXR — cycle de vie de la session immersive-ar
 */
function describeLayer(session) {
  return session.renderState?.layers?.length ? 'XRProjectionLayer' : null;
}

/**
 * Session AR immersive, reliée au moteur de rendu three.js.
 *
 * Événements :
 * - sessionstart : { session, referenceSpace, layer, rendering, features, domOverlay } quand la
 *   session est prête ; rendering vaut 'webgpu', la fonctionnalité exigée, si la session l'annonce
 *   (null sinon) ; features liste les fonctionnalités accordées ;
 * - sessionend : { session } quand elle se termine, par le bouton de l'application ou par le
 *   système (bouton retour du téléphone, par exemple), une fois le rendu de three.js restauré ;
 * - sessionerror : { reason, error } quand l'entrée en AR échoue ; aucune session ne reste ouverte.
 * @responsable Bilel Khlif
 * @date 2026-11-09
 * @role Session WebXR — cycle de vie de la session immersive-ar
 */
export class ArSession extends EventEmitter {
  #renderer;
  #getXr;
  #hasGpuBinding;
  #overlayRoot;
  #support = null;
  #session = null;
  #referenceSpace = null;
  #pendingStart = null;

  /**
   * Écouteur de l'événement sessionend de renderer.xr : ajouté à l'ouverture de la session,
   * retiré par #handleSessionEnd. Fonction fléchée, pour garder this et pouvoir la retirer.
   * @responsable Bilel Khlif
   * @date 2026-11-09
   * @role Session WebXR — cycle de vie de la session immersive-ar
   */
  #onRendererSessionEnd = () => this.#handleSessionEnd();

  /**
   * @param {object} options
   * @param {import('../renderer/webgpu.mjs').WebGpuOnlyRenderer} options.renderer moteur de rendu WebGPU,
   *   avec renderer.xr.enabled
   * @param {XRSystem} [options.xr] système WebXR ; par défaut navigator.xr, lu au moment de l'entrée
   *   en AR, car l'émulateur IWER le remplace après le chargement de la page
   * @param {() => boolean} [options.hasGpuBinding] indique si XRGPUBinding existe ; lu lui aussi à
   *   l'entrée en AR, car l'émulateur l'ajoute après le chargement
   * @param {HTMLElement} [options.overlayRoot] élément affiché par-dessus la vue AR (DOM Overlay)
   * @responsable Bilel Khlif
   * @date 2026-11-09
   * @role Session WebXR — cycle de vie de la session immersive-ar
   */
  constructor({ renderer, xr, hasGpuBinding = hasWebGpuXrBinding, overlayRoot = null }) {
    super();
    this.#renderer = renderer;
    this.#getXr = xr === undefined ? () => globalThis.navigator?.xr : () => xr;
    this.#hasGpuBinding = hasGpuBinding;
    this.#overlayRoot = overlayRoot;
  }

  /**
   * Vrai pendant une session AR.
   * @responsable Bilel Khlif
   * @date 2026-11-09
   * @role Session WebXR — cycle de vie de la session immersive-ar
   */
  get isActive() {
    return this.#session !== null;
  }

  /**
   * Espace de référence local-floor de la session en cours, ou null.
   * @responsable Bilel Khlif
   * @date 2026-11-09
   * @role Session WebXR — cycle de vie de la session immersive-ar
   */
  get referenceSpace() {
    return this.#referenceSpace;
  }

  /**
   * Indique si le navigateur peut ouvrir une session immersive-ar.
   * @returns {Promise<boolean>}
   * @responsable Bilel Khlif
   * @date 2026-11-09
   * @role Session WebXR — cycle de vie de la session immersive-ar
   */
  async isSupported() {
    const xr = this.#getXr();
    if (!xr) {
      return false;
    }
    try {
      const supported = await xr.isSessionSupported(SESSION_MODE);
      this.#support = { xr, supported };
      return supported;
    } catch {
      return false;
    }
  }

  /**
   * Entre en AR. Doit être appelé depuis une action de l'utilisateur (un clic) : le navigateur
   * refuse sinon la session. Un double clic ne lance qu'une seule demande.
   * @param {object|null} [experiment] choix de fonctions facultatives déjà préparés
   * @returns {Promise<XRSession|null>} la session, ou null en cas d'échec (voir sessionerror)
   * @responsable Bilel Khlif
   * @date 2026-11-09
   * @role Session WebXR — cycle de vie de la session immersive-ar
   */
  start(experiment = null) {
    if (this.#session) {
      return Promise.resolve(this.#session);
    }
    if (!this.#pendingStart) {
      this.#pendingStart = this.#open(experiment).finally(() => {
        this.#pendingStart = null;
      });
    }
    return this.#pendingStart;
  }

  /**
   * Quitte l'AR. L'événement sessionend suit, comme pour une sortie décidée par le système.
   * @returns {Promise<void>}
   * @responsable Bilel Khlif
   * @date 2026-11-09
   * @role Session WebXR — cycle de vie de la session immersive-ar
   */
  async end() {
    if (this.#session) {
      await endQuietly(this.#session);
    }
  }

  /**
   * Ouvre la session, étape par étape ; à la moindre erreur, la session est refermée.
   * @returns {Promise<XRSession|null>}
   * @responsable Bilel Khlif
   * @date 2026-11-09
   * @role Session WebXR — cycle de vie de la session immersive-ar
   */
  async #open(experiment) {
    const xr = this.#getXr();
    if (!xr) {
      return this.#fail(AR_ERROR_REASONS.UNAVAILABLE, new Error('WebXR est absent de ce navigateur.'));
    }
    if (this.#support?.xr === xr && !this.#support.supported) {
      return this.#fail(AR_ERROR_REASONS.UNSUPPORTED, new Error('Le mode immersive-ar n\'est pas pris en charge.'));
    }
    if (!this.#hasGpuBinding()) {
      return this.#fail(AR_ERROR_REASONS.WEBGPU_BINDING, new Error('XRGPUBinding est absent : WebXR ne peut pas afficher un rendu WebGPU.'));
    }

    let session;
    let init;
    try {
      init = this.#sessionInit(experiment);
      // La détection se fait avant le clic. Ne pas attendre une autre promesse avant cette requête.
      session = await xr.requestSession(SESSION_MODE, init);
    } catch (error) {
      return this.#fail(AR_ERROR_REASONS.REJECTED, error);
    }

    let referenceSpace;
    try {
      referenceSpace = await session.requestReferenceSpace(REFERENCE_SPACE_TYPE);
    } catch (error) {
      await endQuietly(session);
      return this.#fail(AR_ERROR_REASONS.REFERENCE_SPACE, error);
    }

    const xrManager = this.#renderer.xr;
    try {
      xrManager.setReferenceSpaceType(REFERENCE_SPACE_TYPE);
      // three.js r187 : XRGPUBinding, couche de projection WebGPU, puis boucle de rendu de la session.
      await xrManager.setSession(session);
      // Notre espace local-floor, celui que le hit test utilise aussi.
      xrManager.setReferenceSpace(referenceSpace);
    } catch (error) {
      await endQuietly(session);
      return this.#fail(AR_ERROR_REASONS.LAYER, error);
    }

    this.#session = session;
    this.#referenceSpace = referenceSpace;
    xrManager.addEventListener('sessionend', this.#onRendererSessionEnd);
    const grantsKnown = session.enabledFeatures != null;
    const features = [...(session.enabledFeatures ?? [])];
    this.emit('sessionstart', {
      session,
      referenceSpace,
      layer: describeLayer(session),
      rendering: features.includes(WEBGPU_FEATURE) ? WEBGPU_FEATURE : null,
      features,
      grantsKnown,
      requestedFeatures: init.optionalFeatures,
      domOverlay: session.domOverlayState?.type ?? null,
    });
    return session;
  }

  /**
   * Options de la session : local-floor et webgpu obligatoires ; hit test, ancres et DOM Overlay
   * facultatifs, car l'application reste utilisable sans eux.
   * @returns {XRSessionInit}
   * @responsable Bilel Khlif
   * @date 2026-11-09
   * @role Session WebXR — cycle de vie de la session immersive-ar
   */
  #sessionInit(experiment) {
    const sessionInit = {
      requiredFeatures: [REFERENCE_SPACE_TYPE, WEBGPU_FEATURE],
      optionalFeatures: [...OPTIONAL_FEATURES],
    };
    if (this.#overlayRoot) {
      sessionInit.optionalFeatures.push('dom-overlay');
      sessionInit.domOverlay = { root: this.#overlayRoot };
    }
    return extendXrSessionInit(sessionInit, experiment);
  }

  /**
   * Signale un échec d'entrée en AR.
   * @param {string} reason une valeur de AR_ERROR_REASONS
   * @param {Error} error
   * @returns {null}
   * @responsable Bilel Khlif
   * @date 2026-11-09
   * @role Session WebXR — cycle de vie de la session immersive-ar
   */
  #fail(reason, error) {
    this.emit('sessionerror', { reason, error });
    return null;
  }

  /**
   * Fin de session : three.js vient de restaurer son rendu (événement sessionend de renderer.xr),
   * l'application peut maintenant restaurer la vue 3D.
   * @responsable Bilel Khlif
   * @date 2026-11-09
   * @role Session WebXR — cycle de vie de la session immersive-ar
   */
  #handleSessionEnd() {
    const session = this.#session;
    const xrManager = this.#renderer.xr;
    xrManager.removeEventListener('sessionend', this.#onRendererSessionEnd);
    // three.js r187 garde l'espace personnalisé d'une session à l'autre : on le retire.
    xrManager.setReferenceSpace(null);
    this.#session = null;
    this.#referenceSpace = null;
    this.emit('sessionend', { session });
  }
}
