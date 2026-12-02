/**
 * Tracés WebGPU d'un seul moment tactique et anneaux sur les joueurs réellement suivis.
 * Assistance à l'implémentation : voir ATTRIBUTION.md (§4).
 */
import * as THREE from 'three';
import { PITCH_SCALE, PLAYER_SIZE } from '../config.mjs';

const ACCENT = 0xa0f5bc;
const REFERENCE = 0xb1c7d1;
const HEIGHT = 0.0035;
const MAX_ACTORS = 32;

/**
 * Enveloppe convexe des joueurs suivis, sans supposer une ligne ou un ordre de maillot.
 * @param {number[][]} points
 * @returns {number[][]}
 * @responsable Bilel Khlif
 * @date 2026-12-02
 * @role Visualiseur de match — contour des observations
 */
export function convexHull(points) {
  const ordered = [...points].sort(([ax, az], [bx, bz]) => ax - bx || az - bz);
  const half = (values) => {
    const contour = [];
    for (const point of values) {
      while (contour.length >= 2) {
        const [ax, az] = contour.at(-2);
        const [bx, bz] = contour.at(-1);
        if ((bx - ax) * (point[1] - az) - (bz - az) * (point[0] - ax) > 0) break;
        contour.pop();
      }
      contour.push(point);
    }
    contour.pop();
    return contour;
  };
  return ordered.length <= 2 ? ordered : [...half(ordered), ...half(ordered.reverse())];
}

/**
 * Convertit les coordonnées métriques en points juste au-dessus du plateau réduit.
 * @param {number[][]} polygon
 * @returns {THREE.Vector3[]}
 * @responsable Bilel Khlif
 * @date 2026-12-02
 * @role Visualiseur de match — repère tactique
 */
function pointsOnPitch(polygon) {
  return polygon.map(([x, z]) => new THREE.Vector3(x * PITCH_SCALE, HEIGHT, z * PITCH_SCALE));
}

/**
 * Dessine un état initial ou final. La surface transparente ne concerne que le contour observé.
 * @param {THREE.Group} group
 * @param {number[][]} locations
 * @param {number} color
 * @param {boolean} fill
 * @responsable Bilel Khlif
 * @date 2026-12-02
 * @role Visualiseur de match — comparaison des formes d'équipe
 */
function drawShape(group, locations, color, fill) {
  const points = pointsOnPitch(convexHull(locations));
  if (points.length < 2) return;
  const outline = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(points),
    new THREE.LineBasicMaterial({ color, transparent: true, opacity: fill ? 0.88 : 0.52 }));
  group.add(outline);
  if (points.length < 3 || !fill) return;
  const vertices = [];
  for (let i = 1; i + 1 < points.length; i += 1) {
    vertices.push(...points[0].toArray(), ...points[i].toArray(), ...points[i + 1].toArray());
  }
  const surface = new THREE.BufferGeometry();
  surface.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  group.add(new THREE.Mesh(surface, new THREE.MeshBasicMaterial({ color, transparent: true,
    side: THREE.DoubleSide, opacity: 0.1, depthWrite: false, polygonOffset: true, polygonOffsetFactor: 1 })));
}

/**
 * Flèche entre les centres des mêmes trajectoires, sans mesure de vitesse.
 * @param {THREE.Group} group
 * @param {number[][]} before
 * @param {number[][]} after
 * @responsable Bilel Khlif
 * @date 2026-12-02
 * @role Visualiseur de match — mouvement collectif estimé
 */
function drawShift(group, before, after) {
  if (!before.length || !after.length) return;
  const center = (points) => {
    const coordinate = (axis) => {
      const values = points.map((point) => point[axis]).sort((a, b) => a - b);
      const midpoint = (values.length - 1) / 2;
      return (values[Math.floor(midpoint)] + values[Math.ceil(midpoint)]) * PITCH_SCALE / 2;
    };
    return new THREE.Vector3(coordinate(0), HEIGHT + 0.001, coordinate(1));
  };
  const from = center(before);
  const to = center(after);
  const direction = to.clone().sub(from);
  const length = direction.length();
  if (length < 0.005) return;
  direction.normalize();
  const neck = to.clone().addScaledVector(direction, -Math.min(0.015, length * 0.42));
  const wing = new THREE.Vector3(-direction.z, 0, direction.x).multiplyScalar(Math.min(0.007, length * 0.22));
  const geometry = new THREE.BufferGeometry().setFromPoints([from, to, neck.clone().add(wing), to, to, neck.clone().sub(wing)]);
  group.add(new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color: ACCENT })));
}

/**
 * Calque indépendant de la vue vidéo et des commandes du terrain.
 * @responsable Bilel Khlif
 * @date 2026-12-02
 * @role Visualiseur de match — rendu WebGPU des moments
 */
export class TacticalOverlay {
  /**
   * Ajoute les anneaux réutilisés et le groupe des dessins au terrain existant.
   * @param {THREE.Group} pitch
   * @responsable Bilel Khlif
   * @date 2026-12-02
   * @role Visualiseur de match — ressources des moments
   */
  constructor(pitch) {
    this.group = new THREE.Group();
    this.group.name = 'tactical-moment';
    this.shapes = new THREE.Group();
    this.rings = new THREE.InstancedMesh(
      new THREE.RingGeometry(PLAYER_SIZE.radius * 1.4, PLAYER_SIZE.radius * 1.64, 24).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: ACCENT, side: THREE.DoubleSide }), MAX_ACTORS,
    );
    this.rings.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.rings.frustumCulled = false;
    this.rings.count = 0;
    this.matrix = new THREE.Matrix4();
    this.group.add(this.shapes, this.rings);
    this.group.visible = false;
    pitch.add(this.group);
    this.event = null;
    this.actors = new Set();
  }

  /**
   * Ferme le moment précédent avant d'afficher le suivant, sans conserver ses géométries.
   * @param {object|null} event
   * @responsable Bilel Khlif
   * @date 2026-12-02
   * @role Visualiseur de match — cycle de vie du calque tactique
   */
  show(event) {
    if (event === this.event) return;
    for (const object of this.shapes.children) {
      object.geometry.dispose();
      object.material.dispose();
    }
    this.shapes.clear();
    this.event = event;
    this.actors = new Set(event?.actors ?? []);
    if (!event) return;
    drawShape(this.shapes, event.before, REFERENCE, false);
    drawShape(this.shapes, event.after, ACCENT, true);
    if (event.kind === 'collective-shift') drawShift(this.shapes, event.before, event.after);
  }

  /**
   * Anime les anneaux depuis la même image que les pions du Visualiseur.
   * @param {object|null} event
   * @param {object[]} objects
   * @responsable Bilel Khlif
   * @date 2026-12-02
   * @role Visualiseur de match — synchronisation des joueurs surlignés
   */
  update(event, objects) {
    this.show(event);
    this.group.visible = Boolean(event);
    if (!event) {
      this.rings.count = 0;
      return;
    }
    let count = 0;
    for (const object of objects) {
      if (!object.pitch || !this.actors.has(object.id) || object.team !== event.team || count >= MAX_ACTORS) continue;
      const [x, z] = object.pitch;
      this.matrix.makeTranslation(x * PITCH_SCALE, HEIGHT + 0.002, z * PITCH_SCALE);
      this.rings.setMatrixAt(count++, this.matrix);
    }
    this.rings.count = count;
    this.rings.instanceMatrix.needsUpdate = true;
  }
}
