/**
 * Corps articulé d'un joueur : la même silhouette que les pions instanciés, avec un squelette
 * (src/renderer/player-rig.mjs). Il remplace le pion d'un joueur le temps de son animation ; au
 * repos, les deux se superposent exactement, l'échange ne se voit pas.
 *
 * Géométries partagées avec la fabrique ; seuls les matériaux, aux couleurs du joueur, sont propres
 * à chaque corps articulé.
 *
 * Assistance à l'implémentation : voir ATTRIBUTION.md (§4).
 */
import * as THREE from 'three';
import { PLAYER_SIZE } from '../config.mjs';
import { placeOnBase, SOLE_LEVEL } from './player-model.mjs';
import { createNeutralPose, PlayerRig } from './player-rig.mjs';

/** Point le plus haut du corps au repos au-dessus de l'os de la tête, et longueur de la main, en fractions du corps. */
const HEAD_TOP = 0.125;
const HAND_LENGTH = 0.1;

/**
 * Corps articulé d'un joueur.
 * @responsable Iyed Rachdi
 * @date 2026-12-01
 * @role Scène 3D — joueur animé
 */
export class PlayerFigure {
  #rig;
  #materials;
  #hair;
  #hairGeometries;
  #number;
  #point = new THREE.Vector3();

  /**
   * @param {import('./players.mjs').PlayerFactory} factory géométries et matériaux partagés
   * @responsable Iyed Rachdi
   * @date 2026-12-01
   * @role Scène 3D — joueur animé
   */
  constructor(factory) {
    const H = PLAYER_SIZE.height;
    this.group = new THREE.Group();
    this.group.name = 'player-figure';
    this.group.visible = false;
    /** Pose courante, remplie par l'animation puis appliquée par applyPose. */
    this.pose = createNeutralPose();
    this.#rig = new PlayerRig((x, y, z) => placeOnBase(new THREE.Vector3(x, y, z).multiplyScalar(H), H), H * (1 - SOLE_LEVEL));
    this.group.add(this.#rig.root);

    const kit = factory.kitMaterial.clone();
    const skin = factory.skinMaterial.clone();
    const hair = factory.hairMaterial.clone();
    this.#materials = { kit, skin, hair };
    this.#addSkinned(factory.bodyGeometry, kit);
    this.#addSkinned(factory.skinGeometry, skin);
    this.#addSkinned(factory.bootsGeometry, factory.bootsMaterial);
    // Numéro du dos : il suit le tissu. Son matériau est celui du joueur (setLook).
    this.#number = this.#addSkinned(factory.shirtNumberGeometry, factory.bootsMaterial);
    this.#number.visible = false;

    // Cheveux : rigides, portés par l'os de la tête.
    this.#hairGeometries = factory.hairGeometries;
    this.#hair = new THREE.Mesh(this.#hairGeometries.classic, hair);
    this.#hair.frustumCulled = false;
    const head = this.#rig.bone('head');
    this.#rig.root.updateMatrixWorld(true);
    this.#hair.applyMatrix4(head.matrixWorld.clone().invert());
    head.add(this.#hair);
  }

  /**
   * Ajoute une partie du corps, liée au squelette.
   * @param {THREE.BufferGeometry} geometry
   * @param {THREE.Material} material
   * @returns {THREE.SkinnedMesh}
   * @responsable Iyed Rachdi
   * @date 2026-12-01
   * @role Scène 3D — joueur animé
   */
  #addSkinned(geometry, material) {
    const mesh = new THREE.SkinnedMesh(geometry, material);
    // La sphère englobante au repos ne vaut plus dès que le corps bouge.
    mesh.frustumCulled = false;
    this.group.add(mesh);
    mesh.bind(this.#rig.skeleton, new THREE.Matrix4());
    return mesh;
  }

  /**
   * Donne au corps les couleurs, la coupe et le numéro d'un joueur.
   * @param {{kit: THREE.Color, skin: THREE.Color, hairColor: THREE.Color, hair: string}} look
   * @param {THREE.Material|null} numberMaterial matériau du numéro de dos, ou null sans numéro
   * @responsable Iyed Rachdi
   * @date 2026-12-01
   * @role Scène 3D — joueur animé
   */
  setLook({ kit, skin, hairColor, hair }, numberMaterial) {
    this.#materials.kit.color.copy(kit);
    this.#materials.skin.color.copy(skin);
    this.#materials.hair.color.copy(hairColor);
    this.#hair.geometry = this.#hairGeometries[hair] ?? this.#hairGeometries.classic;
    this.#number.visible = numberMaterial !== null;
    if (numberMaterial) {
      this.#number.material = numberMaterial;
    }
  }

  /**
   * Place le corps sur un joueur, dans le repère du terrain.
   * @param {THREE.Object3D} player
   * @responsable Iyed Rachdi
   * @date 2026-12-01
   * @role Scène 3D — joueur animé
   */
  follow(player) {
    this.group.position.copy(player.position);
    this.group.quaternion.copy(player.quaternion);
  }

  /**
   * Applique la pose courante au squelette.
   * @responsable Iyed Rachdi
   * @date 2026-12-01
   * @role Scène 3D — joueur animé
   */
  applyPose() {
    this.#rig.apply(this.pose);
  }

  /**
   * Hauteur gagnée par le point le plus haut du corps (tête ou mains) sur la posture de repos, en
   * mètres de la maquette : le numéro au-dessus de la tête s'écarte d'autant.
   * @returns {number}
   * @responsable Iyed Rachdi
   * @date 2026-12-01
   * @role Scène 3D — joueur animé
   */
  get rise() {
    this.group.updateWorldMatrix(true, false);
    const top = (name, length) => this.group.worldToLocal(this.#rig.bone(name).getWorldPosition(this.#point)).y
      + length * PLAYER_SIZE.height;
    return Math.max(0, Math.max(top('head', HEAD_TOP), top('handR', HAND_LENGTH), top('handL', HAND_LENGTH)) - PLAYER_SIZE.height);
  }

  /**
   * Os du squelette, par nom (tests et diagnostic).
   * @param {string} name
   * @returns {THREE.Bone}
   * @responsable Iyed Rachdi
   * @date 2026-12-01
   * @role Scène 3D — joueur animé
   */
  bone(name) {
    return this.#rig.bone(name);
  }
}
