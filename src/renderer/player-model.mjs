/**
 * Modèle 3D d'un footballeur, partagé par les 22 joueurs : un corps d'athlète aux proportions
 * humaines, debout, jambes légèrement écartées, bras détendus un peu fléchis. Le visage n'a aucun
 * trait : une tête couleur peau, coiffée de cheveux courts.
 *
 * Chaque partie du corps est une surface lisse tendue entre des sections (loft) : une suite
 * d'ellipses placées le long du membre, dont les rayons avant, arrière et latéraux suivent
 * l'anatomie (pectoraux, taille, fessiers, quadriceps, genou, mollet, cheville). Les surfaces sont
 * regroupées en quatre géométries, une par matière :
 * - `kit` : maillot (torse, épaules, manches), short et chaussettes, à la couleur de l'équipe ;
 * - `skin` : tête, cou, bras, mains et genoux, au teint du joueur ;
 * - `hair` : la coupe du joueur ;
 * - `boots` : chaussures et semelles.
 * Chaque sommet est aussi rattaché aux os d'un squelette (src/renderer/player-rig.mjs), dont seul le
 * joueur animé se sert.
 * Une couleur par sommet nuance une matière sans appel de dessin de plus : short un peu plus
 * sombre que le maillot, ourlets, semelles. Elle multiplie la couleur de l'instance.
 * Chaque géométrie est dessinée par un maillage instancié par équipe (src/renderer/players.mjs) : 22 joueurs
 * restent quelques appels de dessin, sans fichier 3D externe à charger.
 *
 * Repère : le joueur regarde vers +X (l'axe « avant » des pions), son flanc gauche vers -Z. Le
 * corps est décrit de 0 (semelles) à 1 (sommet des cheveux), en fractions de sa hauteur ; `stand`
 * le pose ensuite sur le socle coloré, sans dépasser la hauteur du pion (PLAYER_SIZE.height), pour
 * garder le numéro, la zone de sélection et le point de vue en place.
 *
 * Assistance à l'implémentation : voir ATTRIBUTION.md (§4).
 */
import * as THREE from 'three';
import { attachToBones } from './player-rig.mjs';

/** Couleurs communes à tous les joueurs (sRGB). */
export const FOOTBALLER_COLORS = Object.freeze({
  skin: 0xc8916c,
  hair: 0x2a1c14,
  boots: 0x1c1c1e,
});

/** Dessus du socle, en fraction de la hauteur du pion : les semelles y reposent, au lieu de s'y enfoncer. */
export const SOLE_LEVEL = 0.054;

/** Hauteur des yeux sur le corps, avant de le poser sur le socle (milieu de la tête). */
const HEAD_EYES = 0.925;

/** Hauteur des yeux du modèle posé sur son socle, en fraction de la hauteur du pion. */
export const EYE_LEVEL = SOLE_LEVEL + HEAD_EYES * (1 - SOLE_LEVEL);

/**
 * Numéro dans le dos du maillot, en fractions de la hauteur du corps : centré sur la colonne
 * vertébrale, entre les omoplates et la taille, plaqué sur la courbe du dos.
 */
export const SHIRT_NUMBER = Object.freeze({ size: 0.125, y: 0.68, gap: 0.002 });

/** Nuances de la tenue et des chaussures, multipliées par la couleur de la matière. */
const SHADE = Object.freeze({ plain: 1, trim: 0.62, shorts: 0.8, sole: 5 });

/** Crâne, en fractions de la hauteur du corps : centre et demi-axes dont partent les coupes. */
const HEAD = Object.freeze({ y: HEAD_EYES - 0.01, rx: 0.063, ry: 0.063 * 1.1, rz: 0.063 * 0.95 });

/**
 * Affinement commun de la tête et des cheveux, autour du centre du crâne (une tête n'est pas une
 * boule), et relèvement qui dégage le cou.
 */
const HEAD_FIT = Object.freeze({ x: 0.9, y: 0.91, z: 0.81, lift: 0.008 });

/** Sections du maillot, de l'ourlet au col : le torse s'évase de la taille aux épaules. */
const TORSO = Object.freeze([
  { y: 0.48, front: 0.07, back: 0.08, side: 0.103 },
  { y: 0.506, front: 0.069, back: 0.079, side: 0.102 },
  { y: 0.54, front: 0.065, back: 0.069, side: 0.096 },
  { y: 0.59, front: 0.062, back: 0.058, side: 0.09 },
  { y: 0.64, front: 0.066, back: 0.059, side: 0.094 },
  { y: 0.685, front: 0.072, back: 0.065, side: 0.103 },
  { y: 0.722, front: 0.073, back: 0.07, side: 0.109 },
  { y: 0.755, front: 0.066, back: 0.07, side: 0.109 },
  { y: 0.782, front: 0.054, back: 0.063, side: 0.1 },
  { y: 0.8, front: 0.045, back: 0.054, side: 0.08 },
  { y: 0.814, x: -0.004, front: 0.037, back: 0.042, side: 0.055 },
  { y: 0.826, x: -0.006, front: 0.03, back: 0.032, side: 0.035 },
].map((ring) => Object.freeze({ power: 2.35, left: ring.side, right: ring.side, ...ring })));

/**
 * Reliefs du torse : direction (0 : devant, π : dos), hauteur, étendues et épaisseur ajoutée ou
 * retirée. Pectoraux, sillon du sternum, omoplates et sillon de la colonne.
 */
const TORSO_RELIEF = Object.freeze([
  { angle: 0.62, y: 0.72, spread: 0.36, height: 0.034, amount: 0.006 },
  { angle: -0.62, y: 0.72, spread: 0.36, height: 0.034, amount: 0.006 },
  { angle: 0, y: 0.712, spread: 0.22, height: 0.06, amount: -0.003 },
  { angle: Math.PI - 0.75, y: 0.735, spread: 0.34, height: 0.045, amount: 0.005 },
  { angle: Math.PI + 0.75, y: 0.735, spread: 0.34, height: 0.045, amount: 0.005 },
  { angle: Math.PI, y: 0.66, spread: 0.2, height: 0.1, amount: -0.003 },
]);

/**
 * Interpolation de Catmull-Rom entre b et c : une courbe lisse qui passe par les quatre valeurs.
 * @param {number} a
 * @param {number} b
 * @param {number} c
 * @param {number} d
 * @param {number} t avancement de b (0) vers c (1)
 * @returns {number}
 * @responsable Iyed Rachdi
 * @date 2026-12-01
 * @role Scène 3D — modèle du footballeur
 */
function catmullRom(a, b, c, d, t) {
  return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
}

/**
 * Section intermédiaire entre deux sections d'un loft, sur une courbe lisse.
 * @param {object[]} rings sections (voir loft)
 * @param {number} index section de départ
 * @param {number} t avancement vers la section suivante, de 0 à 1
 * @returns {object}
 * @responsable Iyed Rachdi
 * @date 2026-12-01
 * @role Scène 3D — modèle du footballeur
 */
function ringBetween(rings, index, t) {
  const at = (offset, key) => rings[Math.min(Math.max(index + offset, 0), rings.length - 1)][key] ?? (key === 'power' ? 2 : 0);
  const ring = {};
  for (const key of ['x', 'y', 'z', 'front', 'back', 'left', 'right', 'power']) {
    ring[key] = catmullRom(at(-1, key), at(0, key), at(1, key), at(2, key), t);
  }
  return ring;
}

/**
 * Épaisseur d'un relief dans une direction et à une hauteur : une bosse (ou un creux) aux bords doux.
 * @param {{angle: number, y: number, spread: number, height: number, amount: number}} relief
 * @param {number} angle direction, 0 devant
 * @param {number} y hauteur
 * @returns {number}
 * @responsable Iyed Rachdi
 * @date 2026-12-01
 * @role Scène 3D — modèle du footballeur
 */
function reliefAt(relief, angle, y) {
  const turn = angle - relief.angle;
  const aside = Math.atan2(Math.sin(turn), Math.cos(turn)) / relief.spread;
  const above = (y - relief.y) / relief.height;
  return relief.amount * Math.exp(-aside * aside - above * above);
}

/**
 * Point d'une section, dans une direction donnée : ellipse (power 2) ou ellipse un peu carrée
 * (power > 2), aux rayons avant, arrière, gauche et droit distincts.
 * @param {object} ring section (voir loft)
 * @param {number} angle 0 : devant ; π/2 : flanc droit (+Z) ; π : dos
 * @param {object[]} reliefs reliefs ajoutés à la section (voir TORSO_RELIEF)
 * @returns {{forward: number, aside: number}} écarts au centre de la section
 * @responsable Iyed Rachdi
 * @date 2026-12-01
 * @role Scène 3D — modèle du footballeur
 */
function ringPoint(ring, angle, reliefs) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const round = (value) => Math.sign(value) * Math.abs(value) ** (2 / ring.power);
  const bump = reliefs.reduce((total, relief) => total + reliefAt(relief, angle, ring.y), 0);
  return {
    forward: round(cos) * (cos > 0 ? ring.front : ring.back) + cos * bump,
    aside: round(sin) * (sin > 0 ? ring.right : ring.left) + sin * bump,
  };
}

/**
 * Donne une nuance à une géométrie : une couleur grise par sommet.
 * @param {THREE.BufferGeometry} geometry
 * @param {number} shade facteur appliqué à la couleur de la matière
 * @returns {THREE.BufferGeometry} la même géométrie
 * @responsable Iyed Rachdi
 * @date 2026-12-01
 * @role Scène 3D — modèle du footballeur
 */
function tint(geometry, shade) {
  const colors = new Float32Array(geometry.attributes.position.count * 3).fill(shade);
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

/**
 * Surface lisse tendue entre des sections, fermée aux deux bouts.
 * @param {number} H hauteur du corps
 * @param {Array<{x?: number, y: number, z?: number, front: number, back: number, side?: number,
 *   left?: number, right?: number, power?: number}>} sections centre et rayons de chaque section, en
 *   fractions de H, du bas vers le haut (ou de l'arrière vers l'avant si axis vaut 'x')
 * @param {{segments?: number, steps?: number, shade?: number, axis?: 'x'|'y', reliefs?: object[]}} [options]
 *   segments : facettes par section ; steps : 2 pour ajouter une section entre deux ; shade : nuance ;
 *   axis : axe du membre. Pour axis 'x' (les pieds), front et back sont les rayons haut et bas.
 * @returns {THREE.BufferGeometry}
 * @responsable Iyed Rachdi
 * @date 2026-12-01
 * @role Scène 3D — modèle du footballeur
 */
function loft(H, sections, { segments = 12, steps = 1, shade = SHADE.plain, axis = 'y', reliefs = [] } = {}) {
  const rings = sections.map((ring) => ({ ...ring, left: ring.left ?? ring.side, right: ring.right ?? ring.side }));
  const path = [];
  for (let index = 0; index < rings.length - 1; index += 1) {
    for (let step = 0; step < steps; step += 1) {
      path.push(ringBetween(rings, index, step / steps));
    }
  }
  path.push(ringBetween(rings, rings.length - 1, 0));

  const positions = [];
  const triangles = [];
  for (const ring of path) {
    for (let segment = 0; segment < segments; segment += 1) {
      const { forward, aside } = ringPoint(ring, (segment / segments) * Math.PI * 2, reliefs);
      const point = axis === 'x' ? [ring.x, ring.y + forward, ring.z + aside] : [ring.x + forward, ring.y, ring.z + aside];
      positions.push(...point.map((value) => value * H));
    }
  }
  // Un triangle, tourné vers l'extérieur quel que soit l'axe du membre.
  const face = (a, b, c) => (axis === 'x' ? triangles.push(a, c, b) : triangles.push(a, b, c));
  for (let row = 0; row < path.length - 1; row += 1) {
    for (let segment = 0; segment < segments; segment += 1) {
      const next = (segment + 1) % segments;
      const [a, b] = [row * segments + segment, row * segments + next];
      face(a, a + segments, b);
      face(b, a + segments, b + segments);
    }
  }
  // Bouts fermés : un éventail autour du centre de la première et de la dernière section.
  for (const row of [0, path.length - 1]) {
    const { x, y, z } = path[row];
    const center = positions.length / 3;
    positions.push(x * H, y * H, z * H);
    for (let segment = 0; segment < segments; segment += 1) {
      const [a, b] = [row * segments + segment, row * segments + ((segment + 1) % segments)];
      face(center, ...(row === 0 ? [a, b] : [b, a]));
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(triangles);
  geometry.computeVertexNormals();
  return tint(geometry, shade);
}

/**
 * Réunit plusieurs géométries indexées en une seule (positions, normales, nuances et, si toutes en
 * ont, poids de peau), pour un seul maillage. Les géométries d'origine sont libérées. Une partie sans nuance est unie.
 * @param {THREE.BufferGeometry[]} parts
 * @returns {THREE.BufferGeometry}
 * @responsable Iyed Rachdi
 * @date 2026-11-26
 * @role Scène 3D — modèle du footballeur
 */
export function mergeParts(parts) {
  const count = parts.reduce((total, part) => total + part.attributes.position.count, 0);
  const positions = new Float32Array(count * 3);
  const normals = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3).fill(SHADE.plain);
  const skinned = parts.every((part) => part.attributes.skinIndex);
  const skinIndices = new Uint16Array(skinned ? count * 4 : 0);
  const skinWeights = new Float32Array(skinned ? count * 4 : 0);
  const triangles = [];
  let offset = 0;
  for (const part of parts) {
    positions.set(part.attributes.position.array, offset * 3);
    normals.set(part.attributes.normal.array, offset * 3);
    if (part.attributes.color) {
      colors.set(part.attributes.color.array, offset * 3);
    }
    if (skinned) {
      skinIndices.set(part.attributes.skinIndex.array, offset * 4);
      skinWeights.set(part.attributes.skinWeight.array, offset * 4);
    }
    for (const vertex of part.index.array) {
      triangles.push(offset + vertex);
    }
    offset += part.attributes.position.count;
    part.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  if (skinned) {
    merged.setAttribute('skinIndex', new THREE.BufferAttribute(skinIndices, 4));
    merged.setAttribute('skinWeight', new THREE.BufferAttribute(skinWeights, 4));
  }
  merged.setIndex(triangles);
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Pose une géométrie du corps sur le socle : réduite juste assez pour que le sommet du pion reste
 * à sa hauteur, puis relevée au-dessus du socle.
 * @param {THREE.BufferGeometry} geometry
 * @param {number} H hauteur du pion
 * @returns {THREE.BufferGeometry} la même géométrie
 * @responsable Iyed Rachdi
 * @date 2026-12-01
 * @role Scène 3D — modèle du footballeur
 */
function stand(geometry, H) {
  const scale = 1 - SOLE_LEVEL;
  geometry.scale(scale, scale, scale);
  geometry.translate(0, SOLE_LEVEL * H, 0);
  return geometry;
}

/**
 * Place d'un point du corps une fois le joueur posé sur son socle (voir stand).
 * @param {THREE.Vector3} point point du corps, en mètres de la maquette ; modifié
 * @param {number} H hauteur du pion
 * @returns {THREE.Vector3} le même point
 * @responsable Iyed Rachdi
 * @date 2026-12-01
 * @role Scène 3D — modèle du footballeur
 */
export function placeOnBase(point, H) {
  point.multiplyScalar(1 - SOLE_LEVEL);
  point.y += SOLE_LEVEL * H;
  return point;
}

/**
 * Affine la tête, ou une coupe posée sur elle, autour du centre du crâne.
 * @param {THREE.BufferGeometry} geometry
 * @param {number} H hauteur du corps
 * @returns {THREE.BufferGeometry} la même géométrie
 * @responsable Iyed Rachdi
 * @date 2026-12-01
 * @role Scène 3D — modèle du footballeur
 */
function fitHead(geometry, H) {
  geometry.translate(0, -HEAD.y * H, 0);
  geometry.scale(HEAD_FIT.x, HEAD_FIT.y, HEAD_FIT.z);
  geometry.translate(0, (HEAD.y + HEAD_FIT.lift) * H, 0);
  return geometry;
}

/**
 * Tête sans trait du visage : crâne arrondi, mâchoire et menton, oreilles, et le cou.
 * @param {number} H hauteur du corps
 * @returns {THREE.BufferGeometry[]}
 * @responsable Iyed Rachdi
 * @date 2026-12-01
 * @role Scène 3D — modèle du footballeur
 */
function createHead(H) {
  // Bas du visage : le menton s'avance, la nuque se creuse.
  const face = [
    { y: 0.834, x: 0.03, front: 0.01, back: 0.012, side: 0.012 },
    { y: 0.838, x: 0.025, front: 0.026, back: 0.03, side: 0.025 },
    { y: 0.849, x: 0.016, front: 0.04, back: 0.043, side: 0.037 },
    { y: 0.868, x: 0.006, front: 0.052, back: 0.051, side: 0.047 },
    { y: 0.892, front: 0.0595, back: 0.0575, side: 0.0545 },
  ];
  // Crâne : un peu à l'intérieur de l'ellipsoïde des coupes, pour ne jamais percer les cheveux.
  const skull = [0, 0.3, 0.6, 0.85, 1.08, 1.28, 1.43].map((angle) => ({
    y: HEAD.y + Math.sin(angle) * HEAD.ry * 0.985,
    front: Math.cos(angle) * HEAD.rx * 0.985,
    back: Math.cos(angle) * HEAD.rx * 0.985,
    side: Math.cos(angle) * HEAD.rz * 0.97,
  }));
  const ear = (side) => {
    const geometry = new THREE.SphereGeometry(0.016 * H, 8, 6);
    geometry.scale(0.75, 1.15, 0.4);
    geometry.translate(-0.004 * H, 0.9 * H, side * 0.059 * H);
    return fitHead(geometry, H);
  };
  return [
    attachToBones(fitHead(loft(H, [...face, ...skull], { segments: 16 }), H), H, 'skull'),
    attachToBones(ear(-1), H, 'skull'),
    attachToBones(ear(1), H, 'skull'),
    attachToBones(loft(H, [
      { y: 0.785, x: -0.013, front: 0.038, back: 0.042, side: 0.046 },
      { y: 0.815, x: -0.011, front: 0.032, back: 0.035, side: 0.036 },
      { y: 0.838, x: -0.007, front: 0.0305, back: 0.034, side: 0.0325 },
      { y: 0.862, x: -0.004, front: 0.031, back: 0.034, side: 0.033 },
      { y: 0.89, x: -0.003, front: 0.031, back: 0.034, side: 0.034 },
    ], { segments: 12 }), H, 'neck'),
  ];
}

/**
 * Bras d'un côté : manche, bras, avant-bras, main et pouce, un peu écartés du corps et fléchis.
 * @param {number} H hauteur du corps
 * @param {number} side 1 : droite (+Z), -1 : gauche
 * @returns {{kit: THREE.BufferGeometry[], skin: THREE.BufferGeometry[]}}
 * @responsable Iyed Rachdi
 * @date 2026-12-01
 * @role Scène 3D — modèle du footballeur
 */
function createArm(H, side) {
  const sleeve = [
    { y: 0.654, x: -0.005, z: 0.1255, front: 0.033, back: 0.034, side: 0.031 },
    { y: 0.657, x: -0.005, z: 0.125, front: 0.0395, back: 0.0405, side: 0.037 },
    { y: 0.69, x: -0.005, z: 0.119, front: 0.0405, back: 0.0415, side: 0.0375 },
    { y: 0.725, x: -0.005, z: 0.11, front: 0.042, back: 0.043, side: 0.0385 },
    { y: 0.755, x: -0.005, z: 0.101, front: 0.041, back: 0.043, side: 0.039 },
    { y: 0.778, x: -0.006, z: 0.092, front: 0.035, back: 0.038, side: 0.036 },
    { y: 0.793, x: -0.006, z: 0.082, front: 0.025, back: 0.029, side: 0.029 },
    { y: 0.801, x: -0.006, z: 0.072, front: 0.01, back: 0.012, side: 0.016 },
  ];
  const cuff = [
    { y: 0.652, x: -0.005, z: 0.126, front: 0.0335, back: 0.0345, side: 0.0315 },
    { y: 0.654, x: -0.005, z: 0.1255, front: 0.0407, back: 0.0417, side: 0.0382 },
    { y: 0.666, x: -0.005, z: 0.1235, front: 0.0409, back: 0.0419, side: 0.0384 },
    { y: 0.669, x: -0.005, z: 0.123, front: 0.036, back: 0.037, side: 0.034 },
  ];
  // Main détendue, paume vers la cuisse, doigts légèrement repliés, d'une seule surface avec le bras.
  const arm = [
    { y: 0.379, x: 0.066, z: 0.141, front: 0.005, back: 0.006, side: 0.005 },
    { y: 0.387, x: 0.063, z: 0.1425, front: 0.0115, back: 0.012, side: 0.0085 },
    { y: 0.404, x: 0.057, z: 0.145, front: 0.016, back: 0.0165, side: 0.0105 },
    { y: 0.426, x: 0.05, z: 0.1475, front: 0.0195, back: 0.0195, side: 0.0125 },
    { y: 0.446, x: 0.044, z: 0.1485, front: 0.019, back: 0.0185, side: 0.013 },
    { y: 0.466, x: 0.037, z: 0.1485, front: 0.0155, back: 0.015, side: 0.0125 },
    { y: 0.482, x: 0.031, z: 0.148, front: 0.0165, back: 0.016, side: 0.0135 },
    { y: 0.515, x: 0.021, z: 0.1465, front: 0.0205, back: 0.0205, side: 0.0175 },
    { y: 0.555, x: 0.009, z: 0.144, front: 0.0265, back: 0.025, side: 0.0235 },
    { y: 0.59, x: -0.002, z: 0.1405, front: 0.0285, back: 0.0265, side: 0.027 },
    { y: 0.617, x: -0.009, z: 0.136, front: 0.0265, back: 0.0265, side: 0.026 },
    { y: 0.645, x: -0.007, z: 0.129, front: 0.031, back: 0.029, side: 0.027 },
    { y: 0.69, x: -0.005, z: 0.119, front: 0.034, back: 0.033, side: 0.03 },
  ];
  const thumb = [
    { y: 0.403, x: 0.081, z: 0.136, front: 0.0035, back: 0.004, side: 0.0035 },
    { y: 0.408, x: 0.079, z: 0.137, front: 0.0065, back: 0.0065, side: 0.0065 },
    { y: 0.426, x: 0.071, z: 0.14, front: 0.008, back: 0.008, side: 0.0075 },
    { y: 0.45, x: 0.053, z: 0.146, front: 0.009, back: 0.01, side: 0.008 },
  ];
  const place = (rings) => rings.map((ring) => ({ ...ring, z: side * ring.z }));
  // Deltoïde : caché dans la manche au repos, il arrondit l'épaule quand le bras se lève.
  const deltoid = new THREE.SphereGeometry(0.033 * H, 8, 6);
  deltoid.translate(-0.005 * H, 0.757 * H, side * 0.098 * H);
  return {
    kit: [tint(deltoid, SHADE.plain), loft(H, place(sleeve), { segments: 14 }), loft(H, place(cuff), { segments: 14, shade: SHADE.trim })],
    skin: [
      loft(H, place(arm), { segments: 12 }),
      loft(H, place(thumb), { segments: 6 }),
    ],
  };
}

/**
 * Jambe d'un côté : jambe de short, cuisse et genou, chaussette (tibia et mollet), chaussure.
 * @param {number} H hauteur du corps
 * @param {number} side 1 : droite (+Z), -1 : gauche
 * @returns {{kit: THREE.BufferGeometry[], skin: THREE.BufferGeometry[], boots: THREE.BufferGeometry[]}}
 * @responsable Iyed Rachdi
 * @date 2026-12-01
 * @role Scène 3D — modèle du footballeur
 */
function createLeg(H, side) {
  // Rayons vers l'intérieur (entre les jambes) et l'extérieur : les muscles ne sont pas symétriques.
  const place = (rings) => rings.map(({ inner, outer, ...ring }) => ({
    ...ring,
    z: side * ring.z,
    left: side > 0 ? inner : outer,
    right: side > 0 ? outer : inner,
  }));
  const shorts = [
    { y: 0.35, x: 0.001, z: 0.064, front: 0.047, back: 0.046, inner: 0.041, outer: 0.044 },
    { y: 0.353, x: 0.001, z: 0.064, front: 0.058, back: 0.057, inner: 0.05, outer: 0.053 },
    { y: 0.385, x: 0.001, z: 0.061, front: 0.061, back: 0.061, inner: 0.053, outer: 0.0535 },
    { y: 0.42, z: 0.056, front: 0.063, back: 0.069, inner: 0.054, outer: 0.052 },
    { y: 0.452, z: 0.051, front: 0.061, back: 0.072, inner: 0.054, outer: 0.049 },
    { y: 0.49, z: 0.045, front: 0.052, back: 0.062, inner: 0.052, outer: 0.044 },
    { y: 0.52, z: 0.04, front: 0.046, back: 0.05, inner: 0.046, outer: 0.04 },
  ];
  const thigh = [
    { y: 0.238, x: -0.002, z: 0.0665, front: 0.03, back: 0.031, inner: 0.029, outer: 0.029 },
    { y: 0.258, x: 0, z: 0.0665, front: 0.034, back: 0.033, inner: 0.0315, outer: 0.0315 },
    { y: 0.278, x: 0.003, z: 0.0665, front: 0.037, back: 0.0335, inner: 0.034, outer: 0.0335 },
    { y: 0.298, x: 0.004, z: 0.0665, front: 0.037, back: 0.0355, inner: 0.036, outer: 0.0345 },
    { y: 0.325, x: 0.003, z: 0.0655, front: 0.0435, back: 0.041, inner: 0.042, outer: 0.0385 },
    { y: 0.36, x: 0.002, z: 0.064, front: 0.05, back: 0.046, inner: 0.044, outer: 0.0445 },
    { y: 0.41, x: 0.001, z: 0.06, front: 0.052, back: 0.05, inner: 0.044, outer: 0.046 },
  ];
  const sock = [
    { y: 0.03, x: -0.006, z: 0.07, front: 0.024, back: 0.025, inner: 0.022, outer: 0.022 },
    { y: 0.055, x: -0.006, z: 0.07, front: 0.0235, back: 0.0245, inner: 0.0215, outer: 0.0215 },
    { y: 0.085, x: -0.006, z: 0.0695, front: 0.0235, back: 0.024, inner: 0.022, outer: 0.0215 },
    { y: 0.12, x: -0.006, z: 0.069, front: 0.0265, back: 0.0295, inner: 0.027, outer: 0.0255 },
    { y: 0.155, x: -0.006, z: 0.068, front: 0.029, back: 0.0395, inner: 0.0335, outer: 0.0315 },
    { y: 0.19, x: -0.005, z: 0.0675, front: 0.0315, back: 0.0455, inner: 0.0375, outer: 0.036 },
    { y: 0.22, x: -0.003, z: 0.067, front: 0.032, back: 0.041, inner: 0.036, outer: 0.035 },
    { y: 0.246, x: -0.001, z: 0.0665, front: 0.0335, back: 0.035, inner: 0.033, outer: 0.0325 },
  ];
  const cuff = [
    { y: 0.23, x: -0.002, z: 0.0667, front: 0.031, back: 0.036, inner: 0.033, outer: 0.033 },
    { y: 0.233, x: -0.002, z: 0.0667, front: 0.0345, back: 0.0392, inner: 0.0362, outer: 0.0355 },
    { y: 0.247, x: -0.001, z: 0.0665, front: 0.0362, back: 0.0366, inner: 0.035, outer: 0.0345 },
    { y: 0.251, x: 0, z: 0.0665, front: 0.033, back: 0.033, inner: 0.031, outer: 0.031 },
  ];
  // Chaussure, du talon à la pointe : front et back sont les rayons haut et bas de chaque section.
  const boot = [
    { x: -0.045, y: 0.028, front: 0.01, back: 0.01, side: 0.01 },
    { x: -0.04, y: 0.03, front: 0.022, back: 0.022, side: 0.02 },
    { x: -0.026, y: 0.032, front: 0.029, back: 0.026, side: 0.026 },
    { x: -0.006, y: 0.032, front: 0.032, back: 0.026, side: 0.027 },
    { x: 0.014, y: 0.03, front: 0.029, back: 0.024, side: 0.027 },
    { x: 0.04, y: 0.025, front: 0.023, back: 0.019, side: 0.03 },
    { x: 0.068, y: 0.021, front: 0.016, back: 0.015, side: 0.0325 },
    { x: 0.09, y: 0.018, front: 0.012, back: 0.012, side: 0.029 },
    { x: 0.104, y: 0.016, front: 0.008, back: 0.009, side: 0.02 },
    { x: 0.11, y: 0.015, front: 0.003, back: 0.004, side: 0.009 },
  ].map((ring) => ({ ...ring, power: 2.3 }));
  const sole = [
    { x: -0.047, side: 0.012 }, { x: -0.04, side: 0.024 }, { x: -0.012, side: 0.0275 }, { x: 0.02, side: 0.0275 },
    { x: 0.066, side: 0.034 }, { x: 0.094, side: 0.028 }, { x: 0.112, side: 0.01 },
  ].map((ring) => ({ ...ring, y: 0.006, front: 0.0065, back: 0.006, power: 5 }));
  const boots = [loft(H, boot, { segments: 12, axis: 'x' }), loft(H, sole, { segments: 8, axis: 'x', shade: SHADE.sole })];
  for (const part of boots) {
    part.rotateY(-side * 0.16); // pointes légèrement ouvertes
    part.translate(0, 0, side * 0.07 * H);
  }
  return {
    kit: [
      loft(H, place(shorts), { segments: 16, shade: SHADE.shorts }),
      loft(H, place(sock), { segments: 14 }),
      loft(H, place(cuff), { segments: 14, shade: SHADE.trim }),
    ],
    skin: [loft(H, place(thigh), { segments: 14 })],
    boots,
  };
}

/**
 * Construit les quatre géométries du footballeur, pour une hauteur donnée.
 * @param {number} height hauteur du joueur, en mètres de la maquette (PLAYER_SIZE.height)
 * @returns {{kit: THREE.BufferGeometry, skin: THREE.BufferGeometry, hair: THREE.BufferGeometry,
 *   boots: THREE.BufferGeometry}}
 * @responsable Iyed Rachdi
 * @date 2026-11-26
 * @role Scène 3D — modèle du footballeur
 */
export function createFootballerGeometries(height) {
  const H = height;
  const collar = [
    { y: 0.798, x: -0.004, front: 0.039, back: 0.046, side: 0.062 },
    { y: 0.818, x: -0.005, front: 0.0395, back: 0.0435, side: 0.052 },
    { y: 0.832, x: -0.006, front: 0.0355, back: 0.0385, side: 0.0405 },
    { y: 0.83, x: -0.006, front: 0.028, back: 0.031, side: 0.033 },
  ];
  const kit = [
    loft(H, TORSO, { segments: 22, steps: 2, reliefs: TORSO_RELIEF }),
    loft(H, collar, { segments: 16, shade: SHADE.trim }),
  ];
  for (const part of kit) attachToBones(part, H, 'torso');
  const skin = createHead(H);
  const boots = [];
  for (const side of [-1, 1]) {
    const arm = createArm(H, side);
    const leg = createLeg(H, side);
    for (const part of [...arm.kit, ...arm.skin]) attachToBones(part, H, 'arm', side);
    for (const part of [...leg.kit, ...leg.skin]) attachToBones(part, H, 'leg', side);
    for (const part of leg.boots) attachToBones(part, H, 'foot', side);
    kit.push(...arm.kit, ...leg.kit);
    skin.push(...arm.skin, ...leg.skin);
    boots.push(...leg.boots);
  }
  return {
    kit: stand(mergeParts(kit), H),
    skin: stand(mergeParts(skin), H),
    // Cheveux : la coupe courte classique ; les quatre coupes sont dans createHairGeometries.
    hair: stand(fitHead(createClassicHair(H), H), H),
    boots: stand(mergeParts(boots), H),
  };
}

/**
 * Profondeur du dos du maillot, derrière l'axe du joueur, en fractions de la hauteur du corps :
 * celle de la surface du torse, reliefs compris. La direction du point est cherchée par dichotomie,
 * du flanc (π/2) à la colonne (π) ; le torse est symétrique.
 * @param {number} y hauteur
 * @param {number} z écart à la colonne vertébrale
 * @returns {number}
 * @responsable Iyed Rachdi
 * @date 2026-12-01
 * @role Scène 3D — numéros de dos
 */
function backDepth(y, z) {
  const index = Math.max(0, TORSO.findLastIndex((ring) => ring.y <= y));
  const ring = ringBetween(TORSO, index, (y - TORSO[index].y) / (TORSO[index + 1].y - TORSO[index].y));
  let flank = Math.PI / 2;
  let spine = Math.PI;
  for (let step = 0; step < 24; step += 1) {
    const middle = (flank + spine) / 2;
    if (ringPoint(ring, middle, TORSO_RELIEF).aside > Math.abs(z)) {
      flank = middle;
    } else {
      spine = middle;
    }
  }
  return -ring.x - ringPoint(ring, flank, TORSO_RELIEF).forward;
}

/**
 * Numéro dans le dos : un carré qui épouse la courbe du maillot, tourné vers l'arrière du joueur
 * (-X), posé juste derrière le tissu pour ne jamais disparaître dedans ni scintiller contre lui.
 * Partagé par tous les joueurs ; seul le matériau (la texture du chiffre) change d'un joueur à
 * l'autre.
 * @param {number} height hauteur du joueur, en mètres de la maquette (PLAYER_SIZE.height)
 * @returns {THREE.PlaneGeometry}
 * @responsable Iyed Rachdi
 * @date 2026-11-26
 * @role Scène 3D — numéros de dos
 */
export function createShirtNumberGeometry(height) {
  const H = height;
  const geometry = new THREE.PlaneGeometry(SHIRT_NUMBER.size, SHIRT_NUMBER.size, 8, 6);
  // Le plan regarde vers +Z : un quart de tour l'oriente vers -X, le dos du joueur.
  geometry.rotateY(-Math.PI / 2);
  const position = geometry.attributes.position;
  for (let vertex = 0; vertex < position.count; vertex += 1) {
    const y = SHIRT_NUMBER.y + position.getY(vertex);
    const z = position.getZ(vertex);
    position.setXYZ(vertex, -(backDepth(y, z) + SHIRT_NUMBER.gap) * H, y * H, z * H);
  }
  geometry.computeVertexNormals();
  return stand(attachToBones(geometry, H, 'torso'), H);
}

/**
 * Calotte de cheveux : une portion de sphère sur le haut du crâne, basculée vers l'arrière pour
 * dégager le front.
 * @param {number} H hauteur du joueur
 * @param {{radius: number, cover: number, tilt: number, sy?: number, sz?: number, x?: number, y: number}} spec
 *   rayon et position en fractions de H ; cover : part de la sphère couverte, en demi-tours
 * @returns {THREE.BufferGeometry}
 * @responsable Iyed Rachdi
 * @date 2026-11-26
 * @role Scène 3D — coupes de cheveux
 */
function hairCap(H, { radius, cover, tilt, sy = 1.12, sz = 0.98, x = -0.004, y }) {
  const cap = new THREE.SphereGeometry(radius * H, 18, 9, 0, Math.PI * 2, 0, Math.PI * cover);
  cap.scale(1, sy, sz);
  cap.rotateZ(tilt);
  cap.translate(x * H, y * H, 0);
  return cap;
}

/**
 * Coupe courte classique : cheveux courts et nets, répartis tout autour du crâne (la coupe de
 * départ de tous les joueurs).
 * @param {number} H hauteur du joueur
 * @returns {THREE.BufferGeometry}
 * @responsable Iyed Rachdi
 * @date 2026-11-26
 * @role Scène 3D — coupes de cheveux
 */
function createClassicHair(H) {
  return mergeParts([hairCap(H, { radius: 0.068, cover: 0.52, tilt: 0.32, y: HEAD_EYES - 0.005 })]);
}

/**
 * Coupe en brosse : côtés très courts, collés au crâne, et un dessus un peu plus long et plat.
 * @param {number} H hauteur du joueur
 * @returns {THREE.BufferGeometry}
 * @responsable Iyed Rachdi
 * @date 2026-11-26
 * @role Scène 3D — coupes de cheveux
 */
function createCrewHair(H) {
  const sides = hairCap(H, { radius: 0.0655, cover: 0.47, tilt: 0.22, sy: 1.1, sz: 0.96, x: -0.002, y: HEAD.y });
  const top = new THREE.SphereGeometry(0.047 * H, 16, 6);
  top.scale(1.15, 0.36, 0.9);
  top.translate(-0.002 * H, (HEAD.y + HEAD.ry - 0.004) * H, 0);
  return mergeParts([sides, top]);
}

/**
 * Cheveux bouclés : de petites boucles rondes sur tout le haut et l'arrière du crâne, au-dessus du
 * front, sur une calotte courte qui comble les espaces.
 * @param {number} H hauteur du joueur
 * @returns {THREE.BufferGeometry}
 * @responsable Iyed Rachdi
 * @date 2026-11-26
 * @role Scène 3D — coupes de cheveux
 */
function createCurlyHair(H) {
  const parts = [hairCap(H, { radius: 0.066, cover: 0.5, tilt: 0.3, y: HEAD_EYES - 0.007 })];
  // Anneaux de boucles, du sommet vers la nuque : angle depuis le haut, nombre de boucles.
  const rings = [[0, 1], [24, 7], [46, 11], [68, 14], [90, 15], [108, 12]];
  for (const [degrees, count] of rings) {
    const theta = THREE.MathUtils.degToRad(degrees);
    for (let index = 0; index < count; index += 1) {
      const phi = (index / count) * Math.PI * 2 + (degrees % 48 ? Math.PI / count : 0);
      const front = Math.cos(phi);
      // Le visage reste dégagé : pas de boucle sur le front ni devant, sous le haut du crâne.
      if (degrees >= 46 && front > 0.25) continue;
      if (degrees >= 90 && front > -0.2) continue;
      const curl = new THREE.SphereGeometry(0.021 * H, 7, 5);
      curl.translate(
        Math.sin(theta) * front * HEAD.rx * 1.02 * H,
        (HEAD.y + Math.cos(theta) * HEAD.ry * 1.02) * H,
        Math.sin(theta) * Math.sin(phi) * HEAD.rz * 1.02 * H,
      );
      parts.push(curl);
    }
  }
  return mergeParts(parts);
}

/**
 * Crête (iroquoise) : côtés rasés de très près, et une bande de cheveux plus longs du front jusqu'à
 * l'arrière du crâne.
 * @param {number} H hauteur du joueur
 * @returns {THREE.BufferGeometry}
 * @responsable Iyed Rachdi
 * @date 2026-11-26
 * @role Scène 3D — coupes de cheveux
 */
function createMohawkHair(H) {
  const parts = [hairCap(H, { radius: 0.0662, cover: 0.44, tilt: 0.3, sy: 1.1, sz: 0.96, y: HEAD.y })];
  // Bande de la crête : du front (40°) à l'arrière du crâne (200°), dans le plan médian.
  const steps = 9;
  for (let index = 0; index < steps; index += 1) {
    const angle = THREE.MathUtils.degToRad(40 + (160 * index) / (steps - 1));
    const lift = 0.016 + 0.01 * Math.sin((Math.PI * index) / (steps - 1)); // plus haute au sommet
    const piece = new THREE.SphereGeometry(0.026 * H, 10, 6);
    piece.scale(1.1, 1.3, 0.34);
    // Chaque touffe suit la courbe du crâne : son axe long pointe vers l'extérieur.
    piece.rotateZ(angle - Math.PI / 2);
    piece.translate(
      Math.cos(angle) * (HEAD.rx + lift) * H,
      (HEAD.y + Math.sin(angle) * (HEAD.ry + lift)) * H,
      0,
    );
    parts.push(piece);
  }
  return mergeParts(parts);
}

/**
 * Les quatre coupes de cheveux, ajustées à la tête du modèle : des géométries partagées par tous
 * les joueurs, la couleur venant de chaque instance.
 * @param {number} height hauteur du joueur, en mètres de la maquette (PLAYER_SIZE.height)
 * @returns {Record<'classic'|'crew'|'curly'|'mohawk', THREE.BufferGeometry>}
 * @responsable Iyed Rachdi
 * @date 2026-11-26
 * @role Scène 3D — coupes de cheveux
 */
export function createHairGeometries(height) {
  return {
    classic: stand(fitHead(createClassicHair(height), height), height),
    crew: stand(fitHead(createCrewHair(height), height), height),
    curly: stand(fitHead(createCurlyHair(height), height), height),
    mohawk: stand(fitHead(createMohawkHair(height), height), height),
  };
}
