/**
 * Squelette du footballeur : articulations, rattachement de chaque sommet aux os (poids de peau) et
 * mise en pose. Le corps immobile des 22 joueurs (src/renderer/player-model.mjs) porte ces poids ;
 * seul le joueur animé s'en sert (src/renderer/player-figure.mjs).
 *
 * Repère : celui du modèle, en fractions de la hauteur du corps (x devant, y en haut, z à droite).
 * Au repos, chaque os est aligné sur ces axes : une rotation nulle rend exactement le corps
 * immobile. Sens des rotations :
 * - autour de z : positive, la cuisse ou le bras part vers l'avant, le tronc vers l'arrière ;
 * - autour de x : négative à droite (positive à gauche), le bras s'écarte du corps.
 *
 * Les jambes sont posées par cinématique inverse : le bassin et les pieds sont placés, hanche et
 * genou s'en déduisent. Un pied au sol ne glisse donc jamais.
 *
 * Assistance à l'implémentation : voir ATTRIBUTION.md (§4).
 */
import * as THREE from 'three';

/** Côtés du corps : droite (+Z) et gauche (-Z). */
const SIDES = Object.freeze([['R', 1], ['L', -1]]);

/** Os du tronc : parent et articulation. */
const TRUNK = Object.freeze([
  ['pelvis', null, [0, 0.5, 0]],
  ['spine', 'pelvis', [-0.005, 0.55, 0]],
  ['chest', 'spine', [-0.005, 0.65, 0]],
  ['neck', 'chest', [-0.012, 0.815, 0]],
  ['head', 'neck', [-0.006, 0.858, 0]],
]);

/** Os d'un membre (côté droit) : nom sans le côté, parent sans le côté, articulation. */
const LIMBS = Object.freeze([
  ['clavicle', 'chest', [-0.004, 0.782, 0.028]],
  ['upperArm', 'clavicle', [-0.005, 0.765, 0.098]],
  ['forearm', 'upperArm', [-0.007, 0.617, 0.1365]],
  ['hand', 'forearm', [0.032, 0.476, 0.148]],
  ['thigh', 'pelvis', [0, 0.47, 0.056]],
  ['shin', 'thigh', [0.003, 0.278, 0.0642]],
  ['foot', 'shin', [-0.006, 0.042, 0.07]],
  ['toe', 'foot', [0.058, 0.012, 0.079]],
]);

/** Les 21 os, parents avant enfants : nom, parent et articulation. */
export const JOINTS = Object.freeze([
  ...TRUNK.map(([name, parent, position]) => ({ name, parent, position })),
  ...SIDES.flatMap(([letter, side]) => LIMBS.map(([name, parent, [x, y, z]]) => ({
    name: name + letter,
    parent: LIMBS.some(([limb]) => limb === parent) ? parent + letter : parent,
    position: [x, y, side * z],
  }))),
].map(Object.freeze));

/** Poignet droit, mains jointes au-dessus de la tête, dans le repère de la cage thoracique, et direction du coude. */
const OVERHEAD = Object.freeze({ wrist: [0.012, 0.425, 0.017], elbow: [0.55, 0, 0.85] });

/** Indice de chaque os, par nom. */
const BONE_INDEX = Object.freeze(Object.fromEntries(JOINTS.map(({ name }, index) => [name, index])));

/**
 * Passage doux de 0 à 1 entre deux bornes (dans un sens ou dans l'autre).
 * @param {number} from
 * @param {number} to
 * @param {number} value
 * @returns {number}
 * @responsable Iyed Rachdi
 * @date 2026-12-01
 * @role Scène 3D — squelette du footballeur
 */
function smooth(from, to, value) {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
}

/**
 * Poids d'un sommet le long d'une chaîne d'os : il passe d'un os au suivant autour de chaque
 * articulation, en douceur.
 * @param {number} y hauteur du sommet
 * @param {string} first premier os
 * @param {Array<[string, number, number]>} next os suivants : nom, hauteur où il commence à agir,
 *   hauteur où il agit seul
 * @returns {Record<string, number>}
 * @responsable Iyed Rachdi
 * @date 2026-12-01
 * @role Scène 3D — squelette du footballeur
 */
function chain(y, first, next) {
  const weights = { [first]: 1 };
  let previous = first;
  for (const [bone, from, to] of next) {
    const share = smooth(from, to, y);
    weights[bone] = weights[previous] * share;
    weights[previous] *= 1 - share;
    previous = bone;
  }
  return weights;
}

/**
 * Poids de peau d'un sommet, selon la partie du corps à laquelle il appartient.
 * @param {'torso'|'neck'|'skull'|'arm'|'leg'|'foot'} region
 * @param {'R'|'L'} letter côté d'un membre
 * @param {number} x
 * @param {number} y
 * @param {number} z position, en fractions de la hauteur du corps
 * @returns {Record<string, number>} poids par os
 * @responsable Iyed Rachdi
 * @date 2026-12-01
 * @role Scène 3D — squelette du footballeur
 */
function weightsFor(region, letter, x, y, z) {
  switch (region) {
    case 'skull':
      return { head: 1 };
    case 'neck':
      return chain(y, 'chest', [['neck', 0.79, 0.835], ['head', 0.84, 0.88]]);
    case 'arm':
      return chain(y, `clavicle${letter}`, [
        [`upperArm${letter}`, 0.812, 0.705], [`forearm${letter}`, 0.65, 0.588], [`hand${letter}`, 0.496, 0.46],
      ]);
    case 'leg':
      return chain(y, 'pelvis', [
        [`thigh${letter}`, 0.515, 0.425], [`shin${letter}`, 0.308, 0.25], [`foot${letter}`, 0.066, 0.034],
      ]);
    case 'foot': {
      const share = smooth(0.044, 0.074, x);
      return { [`foot${letter}`]: 1 - share, [`toe${letter}`]: share };
    }
    default: {
      // Torse : le maillot suit le bassin, puis la colonne, puis la cage thoracique ; son épaule
      // suit en partie la clavicule du même côté.
      const weights = chain(y, 'pelvis', [['spine', 0.5, 0.585], ['chest', 0.6, 0.7]]);
      const shoulder = 0.75 * smooth(0.05, 0.1, Math.abs(z)) * smooth(0.7, 0.775, y);
      weights[`clavicle${z > 0 ? 'R' : 'L'}`] = weights.chest * shoulder;
      weights.chest *= 1 - shoulder;
      return weights;
    }
  }
}

/**
 * Rattache une partie du corps au squelette : indices et poids des quatre os les plus forts de
 * chaque sommet.
 * @param {THREE.BufferGeometry} geometry partie du corps, avant d'être posée sur le socle
 * @param {number} H hauteur du corps
 * @param {'torso'|'neck'|'skull'|'arm'|'leg'|'foot'} region
 * @param {number} [side] 1 : droite, -1 : gauche (membres)
 * @returns {THREE.BufferGeometry} la même géométrie
 * @responsable Iyed Rachdi
 * @date 2026-12-01
 * @role Scène 3D — squelette du footballeur
 */
export function attachToBones(geometry, H, region, side = 1) {
  const { position } = geometry.attributes;
  const indices = new Uint16Array(position.count * 4);
  const weights = new Float32Array(position.count * 4);
  for (let vertex = 0; vertex < position.count; vertex += 1) {
    const all = weightsFor(region, side > 0 ? 'R' : 'L', position.getX(vertex) / H, position.getY(vertex) / H, position.getZ(vertex) / H);
    const strongest = Object.entries(all).filter(([, weight]) => weight > 1e-4).sort((a, b) => b[1] - a[1]).slice(0, 4);
    const total = strongest.reduce((sum, [, weight]) => sum + weight, 0);
    strongest.forEach(([bone, weight], slot) => {
      indices[vertex * 4 + slot] = BONE_INDEX[bone];
      weights[vertex * 4 + slot] = weight / total;
    });
  }
  geometry.setAttribute('skinIndex', new THREE.BufferAttribute(indices, 4));
  geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4));
  return geometry;
}

/** Pose neutre : le corps immobile. Angles en radians, longueurs en fractions de la hauteur du corps. */
export const NEUTRAL_LIMB = Object.freeze({
  raise: 0, plane: 0, twist: 0, elbow: 0, wrist: 0, shrug: 0, protract: 0, reach: 0, heel: 0, lift: 0, step: 0,
});

/**
 * Pose neutre complète.
 * - pelvis : x, y, z (déplacement), pitch (vers l'avant), roll (vers la droite), yaw ;
 * - spine, chest, neck, head : pitch (vers l'avant), roll (vers la droite), yaw ;
 * - R et L : raise (élévation du bras), plane (0 : sur le côté, π/2 : devant), twist, elbow, wrist,
 *   shrug (épaule levée), protract (épaule avancée), reach (0 à 1 : les deux mains se
 *   rejoignent au-dessus de la tête, par cinématique inverse), heel (talon levé), lift (pied levé), step (pied avancé).
 * @returns {object}
 * @responsable Iyed Rachdi
 * @date 2026-12-01
 * @role Scène 3D — squelette du footballeur
 */
export function createNeutralPose() {
  const turn = () => ({ pitch: 0, roll: 0, yaw: 0 });
  return {
    pelvis: { x: 0, y: 0, z: 0, ...turn() },
    spine: turn(),
    chest: turn(),
    neck: turn(),
    head: turn(),
    R: { ...NEUTRAL_LIMB },
    L: { ...NEUTRAL_LIMB },
  };
}

/**
 * Repère d'un segment de jambe : y le long du segment, z perpendiculaire au plan de flexion.
 * @param {THREE.Vector3} from
 * @param {THREE.Vector3} to
 * @param {THREE.Vector3} pole direction du genou
 * @param {THREE.Quaternion} target reçoit l'orientation
 * @returns {THREE.Quaternion}
 * @responsable Iyed Rachdi
 * @date 2026-12-01
 * @role Scène 3D — squelette du footballeur (cinématique inverse)
 */
function segmentFrame(from, to, pole, target) {
  const up = FRAME.up.subVectors(from, to).normalize();
  const normal = FRAME.normal.crossVectors(pole, up).normalize();
  const front = FRAME.front.crossVectors(up, normal);
  return target.setFromRotationMatrix(FRAME.matrix.makeBasis(front, up, normal));
}

/** Objets de travail de segmentFrame : aucune allocation par image. */
const FRAME = { up: new THREE.Vector3(), normal: new THREE.Vector3(), front: new THREE.Vector3(), matrix: new THREE.Matrix4() };

/**
 * Squelette d'un joueur : les os three.js et leur mise en pose.
 * @responsable Iyed Rachdi
 * @date 2026-12-01
 * @role Scène 3D — squelette du footballeur
 */
export class PlayerRig {
  #bones = {};
  #rest = {};
  #legs = {};
  #arms = {};
  #work = {
    pelvis: new THREE.Quaternion(), hip: new THREE.Vector3(), ankle: new THREE.Vector3(), knee: new THREE.Vector3(),
    along: new THREE.Vector3(), pole: new THREE.Vector3(), thigh: new THREE.Quaternion(), shin: new THREE.Quaternion(),
    foot: new THREE.Quaternion(), axis: new THREE.Vector3(), inverse: new THREE.Quaternion(), euler: new THREE.Euler(),
    twist: new THREE.Quaternion(), shoulder: new THREE.Vector3(), handAxis: new THREE.Vector3(), hand: new THREE.Quaternion(),
    upper: new THREE.Quaternion(), fore: new THREE.Quaternion(), zAxis: new THREE.Vector3(0, 0, 1), yAxis: new THREE.Vector3(0, 1, 0),
  };

  /**
   * @param {(x: number, y: number, z: number) => THREE.Vector3} toModel place d'un point du corps
   *   (en fractions de sa hauteur) dans la géométrie posée sur le socle
   * @param {number} scale longueur, dans cette géométrie, d'une unité du corps
   * @responsable Iyed Rachdi
   * @date 2026-12-01
   * @role Scène 3D — squelette du footballeur
   */
  constructor(toModel, scale) {
    // Racine : place le repère du corps dans celui de la géométrie ; les os comptent en fractions.
    this.root = new THREE.Group();
    this.root.name = 'player-rig';
    this.root.position.copy(toModel(0, 0, 0));
    this.root.scale.setScalar(scale);
    const bones = JOINTS.map(({ name, parent, position }) => {
      const bone = new THREE.Bone();
      bone.name = name;
      this.#bones[name] = bone;
      this.#rest[name] = new THREE.Vector3(...position);
      bone.position.copy(this.#rest[name]);
      if (parent) {
        bone.position.sub(this.#rest[parent]);
        this.#bones[parent].add(bone);
      } else {
        this.root.add(bone);
      }
      return bone;
    });
    this.root.updateMatrixWorld(true);
    this.skeleton = new THREE.Skeleton(bones);
    for (const [letter] of SIDES) {
      this.#legs[letter] = this.#measureLeg(letter);
      this.#arms[letter] = this.#measureArm(letter);
    }
  }

  /**
   * Os, par nom.
   * @param {string} name
   * @returns {THREE.Bone}
   * @responsable Iyed Rachdi
   * @date 2026-12-01
   * @role Scène 3D — squelette du footballeur
   */
  bone(name) {
    return this.#bones[name];
  }

  /**
   * Mesures d'une jambe au repos : longueurs, direction du genou et orientation de ses segments.
   * @param {'R'|'L'} letter
   * @returns {object}
   * @responsable Iyed Rachdi
   * @date 2026-12-01
   * @role Scène 3D — squelette du footballeur (cinématique inverse)
   */
  #measureLeg(letter) {
    const hip = this.#rest[`thigh${letter}`];
    const knee = this.#rest[`shin${letter}`];
    const ankle = this.#rest[`foot${letter}`];
    const along = ankle.clone().sub(hip).normalize();
    const pole = knee.clone().sub(hip);
    pole.addScaledVector(along, -pole.dot(along)).normalize();
    return {
      upper: hip.distanceTo(knee),
      lower: knee.distanceTo(ankle),
      pole,
      thighRest: segmentFrame(hip, knee, pole, new THREE.Quaternion()).invert(),
      shinRest: segmentFrame(knee, ankle, pole, new THREE.Quaternion()).invert(),
      hipOffset: hip.clone().sub(this.#rest.pelvis),
      toAnkle: ankle.clone().sub(this.#rest[`toe${letter}`]),
    };
  }

  /**
   * Mesures d'un bras au repos : longueurs, orientation de ses segments, et mains jointes au-dessus
   * de la tête.
   * @param {'R'|'L'} letter
   * @returns {object}
   * @responsable Iyed Rachdi
   * @date 2026-12-01
   * @role Scène 3D — squelette du footballeur (cinématique inverse)
   */
  #measureArm(letter) {
    const side = letter === 'R' ? 1 : -1;
    const shoulder = this.#rest[`upperArm${letter}`];
    const elbow = this.#rest[`forearm${letter}`];
    const wrist = this.#rest[`hand${letter}`];
    const along = wrist.clone().sub(shoulder).normalize();
    const pole = elbow.clone().sub(shoulder);
    pole.addScaledVector(along, -pole.dot(along)).normalize();
    const mirror = ([x, y, z]) => new THREE.Vector3(x, y, side * z);
    return {
      upper: shoulder.distanceTo(elbow),
      lower: elbow.distanceTo(wrist),
      upperRest: segmentFrame(shoulder, elbow, pole, new THREE.Quaternion()).invert(),
      lowerRest: segmentFrame(elbow, wrist, pole, new THREE.Quaternion()).invert(),
      clavicle: this.#rest[`clavicle${letter}`].clone().sub(this.#rest.chest),
      shoulder: shoulder.clone().sub(this.#rest[`clavicle${letter}`]),
      hand: mirror([0.034, -0.097, -0.007]).normalize(), // du poignet au bout des doigts, au repos
      overhead: mirror(OVERHEAD.wrist),
      pole: mirror(OVERHEAD.elbow),
    };
  }

  /**
   * Met le squelette en pose.
   * @param {object} pose voir createNeutralPose
   * @responsable Iyed Rachdi
   * @date 2026-12-01
   * @role Scène 3D — squelette du footballeur
   */
  apply(pose) {
    const { pelvis } = this.#bones;
    pelvis.position.set(pose.pelvis.x, this.#rest.pelvis.y + pose.pelvis.y, pose.pelvis.z);
    for (const name of ['pelvis', 'spine', 'chest', 'neck', 'head']) {
      const { pitch, roll, yaw } = pose[name];
      this.#bones[name].quaternion.setFromEuler(this.#work.euler.set(roll, yaw, -pitch, 'YXZ'));
    }
    for (const [letter, side] of SIDES) {
      this.#applyArm(pose[letter], letter, side);
      this.#applyLeg(pose[letter], letter);
    }
    this.root.updateMatrixWorld(true);
  }

  /**
   * Pose un bras : clavicule, élévation dans un plan choisi, rotation sur lui-même, coude, poignet.
   * @param {object} limb
   * @param {'R'|'L'} letter
   * @param {number} side
   * @responsable Iyed Rachdi
   * @date 2026-12-01
   * @role Scène 3D — squelette du footballeur
   */
  #applyArm(limb, letter, side) {
    const { axis, twist, yAxis, euler } = this.#work;
    this.#bones[`clavicle${letter}`].quaternion.setFromEuler(euler.set(-side * limb.shrug, side * limb.protract, 0, 'YXZ'));
    axis.set(-side * Math.cos(limb.plane), 0, Math.sin(limb.plane));
    this.#bones[`upperArm${letter}`].quaternion
      .setFromAxisAngle(axis, limb.raise)
      .multiply(twist.setFromAxisAngle(yAxis, -side * limb.twist));
    this.#bones[`forearm${letter}`].quaternion.setFromEuler(euler.set(0, 0, limb.elbow, 'XYZ'));
    this.#bones[`hand${letter}`].quaternion.setFromEuler(euler.set(0, 0, limb.wrist, 'XYZ'));
    if (limb.reach > 0) {
      this.#reachOverhead(limb.reach, letter);
    }
  }

  /**
   * Amène une main au-dessus de la tête, contre l'autre : épaule et coude se déduisent de la place
   * du poignet, et se mêlent à la pose du bras.
   * @param {number} amount de 0 (pose du bras) à 1 (mains jointes)
   * @param {'R'|'L'} letter
   * @responsable Iyed Rachdi
   * @date 2026-12-01
   * @role Scène 3D — squelette du footballeur (cinématique inverse)
   */
  #reachOverhead(amount, letter) {
    const arm = this.#arms[letter];
    const { shoulder, ankle: wrist, knee: elbow, upper, fore, inverse } = this.#work;
    const clavicle = this.#bones[`clavicle${letter}`].quaternion;
    shoulder.copy(arm.shoulder).applyQuaternion(clavicle).add(arm.clavicle);
    wrist.copy(arm.overhead);
    const pole = this.#solve(shoulder, wrist, elbow, arm.pole, arm.upper, arm.lower);
    segmentFrame(shoulder, elbow, pole, upper).multiply(arm.upperRest);
    segmentFrame(elbow, wrist, pole, fore).multiply(arm.lowerRest);
    // Main dans l'axe vertical, contre l'autre.
    const { handAxis, hand } = this.#work;
    handAxis.copy(arm.hand).applyQuaternion(fore);
    hand.setFromUnitVectors(handAxis, this.#work.yAxis).multiply(fore).premultiply(inverse.copy(fore).invert());
    this.#bones[`hand${letter}`].quaternion.slerp(hand, amount);
    fore.premultiply(inverse.copy(upper).invert());
    upper.premultiply(inverse.copy(clavicle).invert());
    this.#bones[`upperArm${letter}`].quaternion.slerp(upper, amount);
    this.#bones[`forearm${letter}`].quaternion.slerp(fore, amount);
  }

  /**
   * Membre à deux segments (loi des cosinus) : place l'articulation du milieu pour joindre la racine
   * au bout ; un bout hors de portée est ramené sur le membre tendu.
   * @param {THREE.Vector3} root
   * @param {THREE.Vector3} end modifié s'il est hors de portée
   * @param {THREE.Vector3} middle reçoit l'articulation
   * @param {THREE.Vector3} direction côté où plie le membre
   * @param {number} upper
   * @param {number} lower longueurs des segments
   * @returns {THREE.Vector3} direction de flexion, perpendiculaire au membre
   * @responsable Iyed Rachdi
   * @date 2026-12-01
   * @role Scène 3D — squelette du footballeur (cinématique inverse)
   */
  #solve(root, end, middle, direction, upper, lower) {
    const { along, pole } = this.#work;
    along.subVectors(end, root);
    const reach = Math.min(along.length(), (upper + lower) * 0.99999);
    along.normalize();
    pole.copy(direction).addScaledVector(along, -direction.dot(along)).normalize();
    const onLine = (upper ** 2 - lower ** 2 + reach ** 2) / (2 * reach);
    const bend = Math.sqrt(Math.max(0, upper ** 2 - onLine ** 2));
    middle.copy(root).addScaledVector(along, onLine).addScaledVector(pole, bend);
    end.copy(root).addScaledVector(along, reach);
    return pole;
  }

  /**
   * Pose une jambe par cinématique inverse, du bassin au pied, et le pied sur le sol, sur la pointe
   * (talon levé, orteils à plat) ou en l'air.
   * @param {object} limb
   * @param {'R'|'L'} letter
   * @responsable Iyed Rachdi
   * @date 2026-12-01
   * @role Scène 3D — squelette du footballeur (cinématique inverse)
   */
  #applyLeg(limb, letter) {
    const leg = this.#legs[letter];
    const { hip, ankle, knee, thigh, shin, foot, inverse, zAxis } = this.#work;
    const pelvis = this.#bones.pelvis;
    hip.copy(leg.hipOffset).applyQuaternion(pelvis.quaternion).add(pelvis.position);
    // Talon levé : le pied pivote autour de la base des orteils.
    foot.setFromAxisAngle(zAxis, -limb.heel);
    ankle.copy(leg.toAnkle).applyQuaternion(foot).add(this.#rest[`toe${letter}`]);
    ankle.x += limb.step;
    ankle.y += limb.lift;

    const pole = this.#solve(hip, ankle, knee, leg.pole, leg.upper, leg.lower);

    segmentFrame(hip, knee, pole, thigh).multiply(leg.thighRest);
    segmentFrame(knee, ankle, pole, shin).multiply(leg.shinRest);
    this.#bones[`thigh${letter}`].quaternion.copy(inverse.copy(pelvis.quaternion).invert()).multiply(thigh);
    this.#bones[`shin${letter}`].quaternion.copy(inverse.copy(thigh).invert()).multiply(shin);
    this.#bones[`foot${letter}`].quaternion.copy(inverse.copy(shin).invert()).multiply(foot);
    // Orteils à plat tant que le pied touche le sol, relâchés en l'air.
    const grounded = 1 - smooth(0, 0.02, limb.lift);
    this.#bones[`toe${letter}`].quaternion.setFromAxisAngle(zAxis, limb.heel * grounded);
  }
}
