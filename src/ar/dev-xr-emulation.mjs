/**
 * Compléments de l'émulateur IWER pour le sprint 3 : développement et tests sur PC uniquement.
 * Ce module n'est chargé qu'avec ?iwer (voir src/ar/dev-emulator.mjs) ; il n'est ni mis en cache par
 * le Service Worker ni utilisé sur téléphone.
 *
 * IWER 2.7.0 émule une session immersive-ar, mais ni la liaison WebXR/WebGPU (XRGPUBinding),
 * ni le hit test sans son module d'environnement synthétique (@iwer/sem). Ce module ajoute :
 * 1. XRGPUBinding émulé : la couche de projection est le canvas WebGPU de l'application, et
 *    three.js y dessine directement (vue unique, comme un téléphone) ;
 * 2. une boucle IWER cadencée par la fenêtre et conditionnée à la couche de projection WebGPU
 *    active. Elle réutilise les images, files de callbacks, ancres et entrées d'IWER 2.7.0 ;
 * 3. une table virtuelle pour le hit test : un plan horizontal de 1,6 × 1 m, à 72 cm du sol et
 *    90 cm devant la position de départ. Le regard du téléphone émulé la touche ou non ;
 * 4. le toucher sur l'écran : un clic sur la scène appuie sur la gâchette de la manette droite
 *    d'IWER, qui produit l'événement select de WebXR, comme un toucher sur l'écran du téléphone.
 *    Depuis le sprint 5, la manette est d'abord orientée comme le rayon d'un toucher de téléphone :
 *    depuis la vue, à travers le point cliqué (aimControllerAt). L'application lit ce rayon dans
 *    targetRaySpace, comme sur un téléphone. Le clic est aussi proposé d'abord à l'interface par
 *    l'événement beforexrselect, comme le fait le DOM Overlay : s'il est annulé, aucun select
 *    n'est produit. Au survol, la manette suit le pointeur, pour l'aperçu des flèches ;
 * 5. la pose de départ : téléphone tenu à 1,35 m du sol, incliné de 35° vers la table ;
 * 6. une seule vue, comme l'écran d'un téléphone : IWER 2.7.0 rend toujours les deux yeux d'un
 *    casque (sans stéréo, la seconde vue a une largeur nulle) ; on ne garde que la première ;
 * Assistance à l'implémentation : voir ATTRIBUTION.md (§4).
 */
/** Table virtuelle de l'émulateur, dans l'espace local-floor, en mètres. */
export const VIRTUAL_TABLE = Object.freeze({ height: 0.72, centerX: 0, centerZ: -0.9, halfSizeX: 0.8, halfSizeZ: 0.5 });

/** Pose de départ du téléphone émulé : hauteur en mètres et inclinaison vers le bas en degrés. */
export const START_POSE = Object.freeze({ height: 1.35, pitchDownDegrees: 35 });

/** Moteur de rendu cible de la couche de projection émulée. */
let targetRenderer = null;

/**
 * Fait tourner un vecteur par un quaternion unitaire (v' = q v q⁻¹).
 * @param {{x: number, y: number, z: number}} v
 * @param {{x: number, y: number, z: number, w: number}} q
 * @returns {{x: number, y: number, z: number}}
 * @responsable Bilel Khlif
 * @date 2026-11-14
 * @role Développement — hit test émulé (géométrie)
 */
export function rotateByQuaternion(v, q) {
  const tx = 2 * (q.y * v.z - q.z * v.y);
  const ty = 2 * (q.z * v.x - q.x * v.z);
  const tz = 2 * (q.x * v.y - q.y * v.x);
  return {
    x: v.x + q.w * tx + (q.y * tz - q.z * ty),
    y: v.y + q.w * ty + (q.z * tx - q.x * tz),
    z: v.z + q.w * tz + (q.x * ty - q.y * tx),
  };
}

/**
 * Direction monde du rayon qui part d'une vue et passe par un point de l'écran.
 *
 * Avec une projection perspective P (matrice 4 × 4 en colonnes, comme XRView.projectionMatrix),
 * un point de la vue à la profondeur z = -1 donne clip.w = 1 et ndc.x = P[0]·x - P[8], ndc.y =
 * P[5]·y - P[9]. D'où la direction (x, y, -1) dans la vue, tournée ensuite par l'orientation de la
 * vue, puis normalisée.
 * @param {{x: number, y: number}} ndc point de l'écran en coordonnées normalisées (-1 à 1)
 * @param {ArrayLike<number>} projection matrice de projection de la vue
 * @param {{x: number, y: number, z: number, w: number}} orientation orientation de la vue
 * @returns {{x: number, y: number, z: number}} direction unitaire, en coordonnées monde
 * @responsable Bilel Khlif
 * @date 2026-11-15
 * @role Développement — toucher émulé (rayon à travers le point cliqué)
 */
export function rayDirectionThroughPixel(ndc, projection, orientation) {
  const inView = {
    x: (ndc.x + projection[8]) / projection[0],
    y: (ndc.y + projection[9]) / projection[5],
    z: -1,
  };
  const d = rotateByQuaternion(inView, orientation);
  const length = Math.hypot(d.x, d.y, d.z);
  return { x: d.x / length, y: d.y / length, z: d.z / length };
}

/**
 * Quaternion unitaire de la plus petite rotation qui amène l'axe -Z sur une direction unitaire d.
 * Pour a = (0, 0, -1) : q = normaliser(a × d, 1 + a · d), avec a × d = (d.y, -d.x, 0) et
 * 1 + a · d = 1 - d.z. Si d = +Z, la rotation est un demi-tour autour de X.
 * @param {{x: number, y: number, z: number}} direction direction unitaire
 * @returns {{x: number, y: number, z: number, w: number}}
 * @responsable Bilel Khlif
 * @date 2026-11-15
 * @role Développement — toucher émulé (rayon à travers le point cliqué)
 */
export function quaternionFromForward(direction) {
  const w = 1 - direction.z;
  if (w < 1e-9) {
    return { x: 1, y: 0, z: 0, w: 0 };
  }
  const length = Math.hypot(direction.y, direction.x, w);
  return { x: direction.y / length, y: -direction.x / length, z: 0, w: w / length };
}

/**
 * Point où un rayon rencontre la table virtuelle, ou null s'il la manque.
 * @param {{x: number, y: number, z: number}} origin origine du rayon (position du téléphone)
 * @param {{x: number, y: number, z: number}} direction direction du rayon (regard du téléphone)
 * @param {typeof VIRTUAL_TABLE} [table]
 * @returns {{x: number, y: number, z: number}|null}
 * @responsable Bilel Khlif
 * @date 2026-11-14
 * @role Développement — hit test émulé (géométrie)
 */
export function intersectVirtualTable(origin, direction, table = VIRTUAL_TABLE) {
  if (direction.y > -1e-6) {
    return null; // regard horizontal ou vers le haut : le rayon ne descend jamais vers la table
  }
  const distance = (table.height - origin.y) / direction.y;
  if (distance <= 0) {
    return null; // table au-dessus du téléphone
  }
  const x = origin.x + distance * direction.x;
  const z = origin.z + distance * direction.z;
  if (Math.abs(x - table.centerX) > table.halfSizeX || Math.abs(z - table.centerZ) > table.halfSizeZ) {
    return null; // le rayon passe à côté de la table
  }
  return { x, y: table.height, z };
}

/**
 * Applique une matrice 4 × 4 (en colonnes, comme XRRigidTransform.matrix) à un point.
 * @param {ArrayLike<number>} m
 * @param {{x: number, y: number, z: number}} p
 * @returns {{x: number, y: number, z: number}}
 * @responsable Bilel Khlif
 * @date 2026-11-14
 * @role Développement — hit test émulé (géométrie)
 */
function transformPoint(m, p) {
  return {
    x: m[0] * p.x + m[4] * p.y + m[8] * p.z + m[12],
    y: m[1] * p.x + m[5] * p.y + m[9] * p.z + m[13],
    z: m[2] * p.x + m[6] * p.y + m[10] * p.z + m[14],
  };
}

/**
 * Source de hit test émulée, rendue par session.requestHitTestSource.
 * @responsable Bilel Khlif
 * @date 2026-11-14
 * @role Développement — hit test émulé
 */
class EmulatedHitTestSource {
  /**
   * @param {XRSpace} space espace d'origine du rayon (« viewer » dans l'application)
   * @param {XRReferenceSpace} floorSpace espace local-floor, où la table virtuelle est définie
   * @responsable Bilel Khlif
   * @date 2026-11-14
   * @role Développement — hit test émulé
   */
  constructor(space, floorSpace) {
    this.space = space;
    this.floorSpace = floorSpace;
    this.cancelled = false;
  }

  /**
   * Arrête la source, comme XRHitTestSource.cancel.
   * @responsable Bilel Khlif
   * @date 2026-11-14
   * @role Développement — hit test émulé
   */
  cancel() {
    this.cancelled = true;
  }

  /**
   * Résultats pour une image : la table virtuelle si le regard la touche, sinon rien.
   * @param {XRFrame} frame
   * @returns {EmulatedHitTestResult[]}
   * @responsable Bilel Khlif
   * @date 2026-11-14
   * @role Développement — hit test émulé
   */
  results(frame) {
    if (this.cancelled) {
      return [];
    }
    const viewerPose = frame.getPose(this.space, this.floorSpace);
    if (!viewerPose) {
      return [];
    }
    const { position, orientation } = viewerPose.transform;
    const point = intersectVirtualTable(position, rotateByQuaternion({ x: 0, y: 0, z: -1 }, orientation));
    return point ? [new EmulatedHitTestResult(frame, this, point)] : [];
  }
}

/**
 * Résultat de hit test émulé : un point de la table virtuelle, normale vers le haut.
 * @responsable Bilel Khlif
 * @date 2026-11-14
 * @role Développement — hit test émulé
 */
class EmulatedHitTestResult {
  #frame;
  #source;
  #point;

  /**
   * @param {XRFrame} frame image où le hit test a eu lieu
   * @param {EmulatedHitTestSource} source source qui a produit le résultat
   * @param {{x: number, y: number, z: number}} point point touché, dans l'espace local-floor
   * @responsable Bilel Khlif
   * @date 2026-11-14
   * @role Développement — hit test émulé
   */
  constructor(frame, source, point) {
    this.#frame = frame;
    this.#source = source;
    this.#point = point;
  }

  /**
   * Pose du point dans l'espace demandé, comme XRHitTestResult.getPose.
   * @param {XRSpace} baseSpace
   * @returns {{transform: XRRigidTransform, emulatedPosition: boolean}|null}
   * @responsable Bilel Khlif
   * @date 2026-11-14
   * @role Développement — hit test émulé
   */
  getPose(baseSpace) {
    const floorInBase = this.#frame.getPose(this.#source.floorSpace, baseSpace);
    if (!floorInBase) {
      return null;
    }
    const position = transformPoint(floorInBase.transform.matrix, this.#point);
    return {
      transform: new XRRigidTransform(position, floorInBase.transform.orientation),
      emulatedPosition: false,
    };
  }

  /**
   * Les ancres de l'application sont créées par XRFrame.createAnchor, pas depuis le résultat.
   * @returns {Promise<never>}
   * @responsable Bilel Khlif
   * @date 2026-11-14
   * @role Développement — hit test émulé
   */
  createAnchor() {
    return Promise.reject(new DOMException('Utiliser XRFrame.createAnchor avec l’émulateur.', 'NotSupportedError'));
  }
}

/**
 * Couche de projection émulée : le canvas WebGPU de l'application, vue unique.
 * @responsable Bilel Khlif
 * @date 2026-11-14
 * @role Développement — liaison WebXR/WebGPU émulée
 */
class EmulatedProjectionLayer {
  /**
   * @param {XRSession} session
   * @param {import('three/webgpu').Renderer} renderer
   * @param {{colorFormat?: GPUTextureFormat}} init
   * @responsable Bilel Khlif
   * @date 2026-11-14
   * @role Développement — liaison WebXR/WebGPU émulée
   */
  constructor(session, renderer, init) {
    this.session = session;
    this.canvas = renderer.domElement;
    this.canvasTarget = renderer.getCanvasTarget();
    this.context = this.canvas.getContext('webgpu'); // le même contexte que celui configuré par three.js
    if (!this.context) {
      throw new DOMException('Canvas WebGPU indisponible pour la couche de projection.', 'InvalidStateError');
    }
    this.colorFormat = init.colorFormat;
    this.textureArrayLength = 1;
    this.ignoreDepthValues = true;
    this.fixedFoveation = 0;
  }

  /**
   * Largeur de la texture de la couche, en pixels : celle du canvas (XRProjectionLayer).
   * @returns {number}
   * @responsable Bilel Khlif
   * @date 2026-11-14
   * @role Développement — liaison WebXR/WebGPU émulée
   */
  get textureWidth() {
    return this.canvas.width;
  }

  /**
   * Hauteur de la texture de la couche, en pixels : celle du canvas (XRProjectionLayer).
   * @returns {number}
   * @responsable Bilel Khlif
   * @date 2026-11-14
   * @role Développement — liaison WebXR/WebGPU émulée
   */
  get textureHeight() {
    return this.canvas.height;
  }

  /**
   * Sans effet, comme XRProjectionLayer.destroy : le canvas reste à l'application.
   * @responsable Bilel Khlif
   * @date 2026-11-14
   * @role Développement — liaison WebXR/WebGPU émulée
   */
  destroy() {}

  /**
   * Synchronise la cible de rendu avant le calcul de la projection de la prochaine image XR.
   * @responsable Bilel Khlif
   * @date 2026-11-30
   * @role Développement — redimensionnement de la couche de projection WebGPU
   */
  prepareFrame() {
    const pixelRatio = Math.min(window.devicePixelRatio, 2);
    const width = Math.max(1, this.canvas.clientWidth);
    const height = Math.max(1, this.canvas.clientHeight);
    if (this.canvas.width !== Math.floor(width * pixelRatio) || this.canvas.height !== Math.floor(height * pixelRatio)) {
      // La cible Three.js invalide aussi les textures GPU associées au canvas.
      this.canvasTarget.setDrawingBufferSize(width, height, pixelRatio);
    }
  }
}

/**
 * XRGPUBinding émulé (spécification WebXR/WebGPU Binding), limité à une vue.
 * @responsable Bilel Khlif
 * @date 2026-11-14
 * @role Développement — liaison WebXR/WebGPU émulée
 */
class EmulatedXRGPUBinding {
  #session;

  /**
   * @param {XRSession} session
   * @param {GPUDevice} device périphérique WebGPU de three.js
   * @responsable Bilel Khlif
   * @date 2026-11-14
   * @role Développement — liaison WebXR/WebGPU émulée
   */
  constructor(session, device) {
    if (!session || !device) {
      throw new TypeError('XRGPUBinding : une session et un périphérique WebGPU sont requis.');
    }
    this.#session = session;
  }

  /**
   * Facteur d'échelle natif des couches de projection : 1, la taille du canvas.
   * @returns {number}
   * @responsable Bilel Khlif
   * @date 2026-11-14
   * @role Développement — liaison WebXR/WebGPU émulée
   */
  get nativeProjectionScaleFactor() {
    return 1;
  }

  /**
   * Format de couleur conseillé pour les couches : celui du canvas WebGPU du navigateur.
   * @returns {GPUTextureFormat}
   * @responsable Bilel Khlif
   * @date 2026-11-14
   * @role Développement — liaison WebXR/WebGPU émulée
   */
  getPreferredColorFormat() {
    return navigator.gpu.getPreferredCanvasFormat();
  }

  /**
   * @param {{colorFormat?: GPUTextureFormat}} [init]
   * @returns {EmulatedProjectionLayer}
   * @responsable Bilel Khlif
   * @date 2026-11-14
   * @role Développement — liaison WebXR/WebGPU émulée
   */
  createProjectionLayer(init = {}) {
    if (!targetRenderer) {
      throw new DOMException('Canvas de rendu de l’application inconnu.', 'InvalidStateError');
    }
    const layer = new EmulatedProjectionLayer(this.#session, targetRenderer, init);
    const { style } = layer.canvas;
    const { width, height } = style;
    style.width = '100%';
    style.height = '100%';
    this.#session.addEventListener('end', () => {
      style.width = width;
      style.height = height;
    }, { once: true });
    return layer;
  }

  /**
   * Texture où dessiner une vue : la texture courante du canvas, en entier.
   * @param {EmulatedProjectionLayer} layer
   * @returns {{colorTexture: GPUTexture, depthStencilTexture: null, viewport: object, getViewDescriptor: () => GPUTextureViewDescriptor}}
   * @responsable Bilel Khlif
   * @date 2026-11-14
   * @role Développement — liaison WebXR/WebGPU émulée
   */
  getViewSubImage(layer) {
    const colorTexture = layer.context.getCurrentTexture();
    return {
      colorTexture,
      depthStencilTexture: null,
      motionVectorTexture: null,
      viewport: { x: 0, y: 0, width: colorTexture.width, height: colorTexture.height },
      getViewDescriptor: () => ({ dimension: '2d', baseArrayLayer: 0, arrayLayerCount: 1, baseMipLevel: 0, mipLevelCount: 1 }),
    };
  }
}

/**
 * Prépare une session IWER : hit test sur la table virtuelle et clic sur la scène changé en select.
 * @param {XRSession} session
 * @param {object} xrDevice appareil émulé par IWER
 * @responsable Bilel Khlif
 * @date 2026-11-14
 * @role Développement — installation de l'émulation WebXR
 */
function prepareSession(session, xrDevice) {
  // Vue affichée (pose et projection), relevée à chaque image : un clic devient un rayon à travers
  // le point cliqué de cette vue, exactement comme l'image que l'on voit.
  const view = { position: null, orientation: null, projection: new Float32Array(16) };
  let floorSpace = null;
  session.requestReferenceSpace('local-floor').then((space) => { floorSpace = space; }).catch(() => {});

  const requestAnimationFrame = session.requestAnimationFrame.bind(session);
  session.requestAnimationFrame = (callback) => requestAnimationFrame((time, frame) => {
    recordView(frame, floorSpace, view);
    callback(time, frame);
  });

  // Hit test : la table virtuelle, à la place du module d'environnement synthétique d'IWER.
  session.requestHitTestSource = async ({ space }) => {
    if (!session.enabledFeatures.includes('hit-test')) {
      throw new DOMException('La fonctionnalité hit-test n’a pas été accordée.', 'NotSupportedError');
    }
    const floorSpace = await session.requestReferenceSpace('local-floor');
    return new EmulatedHitTestSource(space, floorSpace);
  };

  const controller = xrDevice.controllers?.right;
  if (!controller) return;

  const taps = [];
  let tapFrame = null;
  let hoverPoint = null;
  function playNextTap() {
    tapFrame = null;
    const point = taps.shift();
    if (!point) {
      if (hoverPoint) aimControllerAt(controller, hoverPoint, view);
      return;
    }
    aimControllerAt(controller, point, view);
    controller.updateButtonValue('trigger', 1);
    // IWER lit la dernière valeur écrite avant d'exécuter les callbacks de l'image XR.
    // Il faut attendre une image pour relâcher la gâchette, puis une autre avant de changer le rayon.
    tapFrame = requestAnimationFrame(() => {
      controller.updateButtonValue('trigger', 0);
      tapFrame = requestAnimationFrame(playNextTap);
    });
  }

  // Comme avec le DOM Overlay, beforexrselect donne la priorité à l'interface.
  const onPointerDown = (event) => {
    const beforeSelect = new Event('beforexrselect', { bubbles: true, cancelable: true });
    event.target.dispatchEvent(beforeSelect);
    if (beforeSelect.defaultPrevented || !view.position) return;
    const point = { clientX: event.clientX, clientY: event.clientY };
    hoverPoint = point;
    taps.push(point);
    if (tapFrame === null) playNextTap();
  };
  // Survol : la manette suit le pointeur, comme une manette suivie en continu (aperçu des flèches).
  const onPointerMove = (event) => {
    hoverPoint = { clientX: event.clientX, clientY: event.clientY };
    if (tapFrame === null) aimControllerAt(controller, hoverPoint, view);
  };
  window.addEventListener('pointerdown', onPointerDown, true);
  window.addEventListener('pointermove', onPointerMove, true);
  session.addEventListener('end', () => {
    window.removeEventListener('pointerdown', onPointerDown, true);
    window.removeEventListener('pointermove', onPointerMove, true);
    if (tapFrame !== null) session.cancelAnimationFrame(tapFrame);
    taps.length = 0;
    controller.updateButtonValue('trigger', 0);
  }, { once: true });
}

/**
 * Relève la pose et la projection de la vue affichée, dans l'espace local-floor.
 * @param {XRFrame} frame image en cours
 * @param {XRReferenceSpace|null} floorSpace espace local-floor, une fois obtenu
 * @param {{position: object|null, orientation: object|null, projection: Float32Array}} view relevé
 *   mis à jour sur place
 * @responsable Bilel Khlif
 * @date 2026-11-15
 * @role Développement — toucher émulé (rayon à travers le point cliqué)
 */
function recordView(frame, floorSpace, view) {
  const first = floorSpace ? frame.getViewerPose(floorSpace)?.views?.[0] : null;
  if (!first) {
    return;
  }
  const { position, orientation } = first.transform;
  view.position = { x: position.x, y: position.y, z: position.z };
  view.orientation = { x: orientation.x, y: orientation.y, z: orientation.z, w: orientation.w };
  view.projection.set(first.projectionMatrix);
}

/**
 * Oriente une manette d'IWER comme le rayon d'un toucher de téléphone : origine à la vue,
 * direction à travers le point de l'écran sous le pointeur.
 * @param {{position: {set: Function}, quaternion: {set: Function}}} controller manette émulée
 * @param {{clientX: number, clientY: number}} event position du pointeur
 * @param {{position: object|null, orientation: object|null, projection: Float32Array}} view vue relevée
 * @returns {boolean} vrai si la manette a été orientée
 * @responsable Bilel Khlif
 * @date 2026-11-15
 * @role Développement — toucher émulé (rayon à travers le point cliqué)
 */
function aimControllerAt(controller, event, view) {
  if (!view.position) {
    return false;
  }
  const rect = (targetRenderer?.domElement ?? document.documentElement).getBoundingClientRect();
  const ndc = {
    x: ((event.clientX - rect.left) / rect.width) * 2 - 1,
    y: -((event.clientY - rect.top) / rect.height) * 2 + 1,
  };
  const q = quaternionFromForward(rayDirectionThroughPixel(ndc, view.projection, view.orientation));
  controller.position.set(view.position.x, view.position.y, view.position.z);
  controller.quaternion.set(q.x, q.y, q.z, q.w);
  return true;
}

/**
 * Installe les compléments, juste après l’installation du runtime IWER, et avant la création du moteur
 * de rendu : three.js r187 vérifie la présence de XRGPUBinding une seule fois, à sa création.
 * @param {object} options
 * @param {object} options.xrDevice appareil émulé par IWER
 * @returns {{setRenderer: (renderer: import('three/webgpu').Renderer) => void}} pour donner ensuite
 *   le moteur de rendu et sa cible à la couche de projection émulée
 * @responsable Bilel Khlif
 * @date 2026-11-14
 * @role Développement — installation de l'émulation WebXR
 */
export function installXrEmulationExtras({ xrDevice }) {
  // Une seule vue, comme l'écran d'un téléphone : la première vue couvre alors tout l'écran.
  xrDevice.stereoEnabled = false;

  // Pose de départ : téléphone tenu au-dessus de la table, incliné vers elle (rotation autour de X).
  const halfAngle = -(START_POSE.pitchDownDegrees * Math.PI) / 360;
  xrDevice.position.set(0, START_POSE.height, 0);
  xrDevice.quaternion.set(Math.sin(halfAngle), 0, 0, Math.cos(halfAngle));

  // Liaison WebXR/WebGPU : la vraie, si Chrome l'expose, ne sait pas travailler avec une session
  // IWER ; elle est remplacée par l'émulation pendant toute la visite.
  globalThis.XRGPUBinding = EmulatedXRGPUBinding;
  globalThis.XRProjectionLayer = EmulatedProjectionLayer;

  // IWER a installé sa classe XRFrame : on en adapte deux méthodes.
  const frameProto = globalThis.XRFrame.prototype;

  // Vue unique : la pose du téléphone ne garde que la première vue.
  const getViewerPose = frameProto.getViewerPose;
  frameProto.getViewerPose = function getMonoViewerPose(referenceSpace) {
    const pose = getViewerPose.call(this, referenceSpace);
    if (!pose || pose.views.length <= 1) {
      return pose;
    }
    return { transform: pose.transform, emulatedPosition: pose.emulatedPosition, views: [pose.views[0]] };
  };

  // Résultats de hit test : nos sources répondent avec la table virtuelle.
  const getHitTestResults = frameProto.getHitTestResults;
  frameProto.getHitTestResults = function getEmulatedHitTestResults(source) {
    if (source instanceof EmulatedHitTestSource) {
      return source.results(this);
    }
    return getHitTestResults.call(this, source);
  };

  const xr = navigator.xr;
  const requestSession = xr.requestSession.bind(xr);
  xr.requestSession = async (mode, init) => {
    const session = await requestSession(mode, init);
    prepareSession(session, xrDevice);
    return session;
  };

  return {
    setRenderer(renderer) {
      targetRenderer = renderer;
    },
  };
}
