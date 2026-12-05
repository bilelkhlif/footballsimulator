/**
 * Saisie en réalité augmentée (sprint 5) : les touchers de la session WebXR deviennent des rayons.
 *
 * Un toucher sur l'écran du téléphone produit l'événement select de la session. Son XRFrame
 * (event.frame), valable pendant l'événement, donne la pose du rayon de la source d'entrée :
 * frame.getPose(event.inputSource.targetRaySpace, espace local-floor). Sur un téléphone (mode
 * « screen »), ce rayon part de la caméra et passe par le point touché. Une manette ou une
 * main suivie utilise le rayon fourni par le navigateur. Le navigateur émet `select` quand
 * il reconnaît l'action primaire, qui peut être un pincement. Les poses articulaires valident
 * le suivi, sans déclencher une seconde action.
 *
 * Pose du terrain et interaction tactique sont séparées : routeXrSelect envoie un toucher à la
 * pose du terrain tant qu'il n'est pas posé, puis à l'interaction tactique. Un même toucher ne fait
 * jamais les deux. Les touchers sur l'interface HTML (DOM Overlay) sont arrêtés avant par
 * l'événement beforexrselect (src/main.mjs).
 *
 * À chaque image, pendant le tracé d'une flèche, une source d'entrée guide l'aperçu : celle qui a
 * posé le départ de la flèche (une manette, suivie en continu), sinon un doigt qui touche l'écran
 * (source « screen », qui n'existe que pendant le toucher). Une autre manette, qui vise ailleurs,
 * ne le guide pas.
 *
 * Assistance à l'implémentation : voir ATTRIBUTION.md (§4).
 */
import { setRayFromXrPose } from '../tactics/raycasting.mjs';

/** Destinations possibles d'un toucher en AR. */
export const SELECT_ROUTES = Object.freeze({ PLACEMENT: 'placement', TACTICS: 'tactics', IGNORED: 'ignored' });

/**
 * Choisit la destination d'un toucher en AR : la pose du terrain tant qu'il n'est pas posé,
 * l'interaction tactique ensuite.
 * @param {{pitchReady: boolean}|null} placement pose du terrain de la session (src/ar/ar-surface.mjs)
 * @returns {string} une valeur de SELECT_ROUTES
 * @responsable Bilel Khlif
 * @date 2026-11-15
 * @role Saisie en AR — séparation pose du terrain / interaction tactique
 */
export function routeXrSelect(placement) {
  if (!placement) {
    return SELECT_ROUTES.IGNORED;
  }
  return placement.pitchReady ? SELECT_ROUTES.TACTICS : SELECT_ROUTES.PLACEMENT;
}

/**
 * Vérifie le suivi d'une main pendant l'image XR active, par sa pose articulaire.
 * @param {XRFrame} frame
 * @param {XRInputSource} source
 * @param {XRReferenceSpace} referenceSpace
 * @returns {boolean}
 * @responsable Bilel Khlif, avec assistance de Codex
 * @date 2026-12-05
 * @role Saisie en AR — validation d'une main suivie
 */
export function hasTrackedHandPose(frame, source, referenceSpace) {
  try {
    const joint = source?.hand?.get?.('index-finger-tip');
    if (!joint || !referenceSpace || typeof frame?.getJointPose !== 'function') return false;
    const pose = frame.getJointPose(joint, referenceSpace);
    const position = pose?.transform?.position;
    return Boolean(position && !pose.emulatedPosition && Number.isFinite(position.x)
      && Number.isFinite(position.y) && Number.isFinite(position.z));
  } catch {
    return false;
  }
}

/**
 * Lit le rayon natif valide. Pour une main, le rayon et le suivi articulaire doivent coexister.
 * @param {XRFrame} frame
 * @param {XRInputSource} source
 * @param {XRReferenceSpace} referenceSpace
 * @returns {XRRigidTransform|null}
 * @responsable Bilel Khlif, avec assistance de Codex
 * @date 2026-12-05
 * @role Saisie en AR — lecture sûre du rayon d'entrée
 */
function readTargetTransform(frame, source, referenceSpace) {
  try {
    if (!source?.targetRaySpace) return null;
    const hand = source.hand;
    if (hand && !hasTrackedHandPose(frame, source, referenceSpace)) return null;
    const pose = frame.getPose(source.targetRaySpace, referenceSpace);
    if (!pose || (hand && pose.emulatedPosition)) return null;
    const { position, orientation } = pose.transform;
    if (!Number.isFinite(position.x) || !Number.isFinite(position.y) || !Number.isFinite(position.z)
      || !Number.isFinite(orientation.x) || !Number.isFinite(orientation.y)
      || !Number.isFinite(orientation.z) || !Number.isFinite(orientation.w)) return null;
    return pose.transform;
  } catch {
    return null;
  }
}

/**
 * Saisie tactique d'une session AR. Une instance par session, arrêtée à sa fin.
 * @responsable Bilel Khlif
 * @date 2026-11-15
 * @role Saisie en AR — rayon de la source d'entrée (targetRaySpace)
 */
export class XrTacticalInput {
  #session;
  #referenceSpace;
  #interaction;
  #raycaster;
  #lastSource = null;

  /**
   * @param {object} options
   * @param {XRSession} options.session
   * @param {XRReferenceSpace} options.referenceSpace espace local-floor, aussi donné à three.js
   * @param {import('../tactics/tactical-interaction.mjs').TacticalInteraction} options.interaction
   * @param {import('three').Raycaster} options.raycaster rayon réutilisé
   * @responsable Bilel Khlif
   * @date 2026-11-15
   * @role Saisie en AR — rayon de la source d'entrée (targetRaySpace)
   */
  constructor({ session, referenceSpace, interaction, raycaster }) {
    this.#session = session;
    this.#referenceSpace = referenceSpace;
    this.#interaction = interaction;
    this.#raycaster = raycaster;
  }

  /**
   * Vrai jusqu'à stop().
   * @returns {boolean}
   * @responsable Bilel Khlif
   * @date 2026-11-15
   * @role Saisie en AR — rayon de la source d'entrée (targetRaySpace)
   */
  get active() {
    return this.#session !== null;
  }

  /**
   * Vérifie une source manuelle pour la pose du terrain par sélection native.
   * @param {XRInputSourceEvent} event
   * @returns {boolean}
   * @responsable Bilel Khlif, avec assistance de Codex
   * @date 2026-12-05
   * @role Saisie en AR — filtre de la sélection manuelle pour le placement
   */
  hasTrackedHand(event) {
    return this.active && hasTrackedHandPose(event?.frame, event?.inputSource, this.#referenceSpace);
  }

  /**
   * Transmet une action primaire `select` et son rayon à l'interaction tactique.
   * @param {XRInputSourceEvent} event
   * @returns {boolean} vrai si le rayon a été transmis
   * @responsable Bilel Khlif
   * @date 2026-11-15
   * @role Saisie en AR — rayon de la source d'entrée (targetRaySpace)
   */
  handleSelect(event) {
    if (!this.active || !event?.frame || !event.inputSource || (event.type && event.type !== 'select')) {
      return false;
    }
    const transform = readTargetTransform(event.frame, event.inputSource, this.#referenceSpace);
    if (!transform) {
      return false;
    }
    this.#lastSource = event.inputSource;
    setRayFromXrPose(this.#raycaster, transform);
    this.#interaction.handleTap(this.#raycaster);
    return true;
  }

  /**
   * Travail d'une image : pendant le tracé d'une flèche, l'aperçu suit la source qui a posé le
   * départ, si elle est encore là ; sinon un doigt qui touche l'écran. Boucle indexée : pas
   * d'itérateur créé à chaque image.
   * @param {XRFrame} frame
   * @responsable Bilel Khlif
   * @date 2026-11-15
   * @role Saisie en AR — aperçu des flèches
   */
  update(frame) {
    if (!this.active || !frame || !this.#interaction.wantsHover) {
      return;
    }
    const sources = this.#session.inputSources;
    let guide = null;
    for (let index = 0; index < sources.length; index += 1) {
      const source = sources[index];
      if (source === this.#lastSource) {
        guide = source;
        break;
      }
      if (!guide && source.targetRayMode === 'screen') {
        guide = source;
      }
    }
    const transform = readTargetTransform(frame, guide, this.#referenceSpace);
    if (transform) {
      setRayFromXrPose(this.#raycaster, transform);
      this.#interaction.hover(this.#raycaster);
    } else {
      this.#interaction.hover(null);
    }
  }

  /**
   * Fin de session : la saisie se tait, l'aperçu disparaît, et les références à la session et à
   * son espace sont lâchées.
   * @responsable Bilel Khlif
   * @date 2026-11-15
   * @role Saisie en AR — rayon de la source d'entrée (targetRaySpace)
   */
  stop() {
    this.#session = null;
    this.#referenceSpace = null;
    this.#lastSource = null;
    this.#interaction.hover(null);
  }
}
