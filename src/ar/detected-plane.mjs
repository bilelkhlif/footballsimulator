/**
 * Visée et contrôle de l'encombrement du plateau sur un XRPlane sélectionné.
 * Assistance à l'implémentation : voir ATTRIBUTION.md (§4).
 */
import { Matrix4, Vector3 } from 'three';
import { BOARD_LENGTH, BOARD_WIDTH } from '../config.mjs';
import { computeSurfacePlacement } from './ar-placement.mjs';

const BOARD_MARGIN = 0.002;
const MIN_UPWARD_NORMAL = Math.cos(7.5 * Math.PI / 180);

/**
 * Écarte les plans non horizontaux et les polygones trop petits pour une pose avec marge.
 * @responsable Bilel Khlif
 * @date 2026-12-05
 * @role WebXR — dimensionnement d'un plan détecté
 */
function usableBoundary(plane, scale) {
  if (!Number.isFinite(scale) || scale <= 0 || plane?.orientation !== 'horizontal' || !plane.planeSpace) return null;
  const { polygon } = plane;
  if (polygon?.length < 3 || !polygon?.every((point) => [point?.x, point?.y, point?.z].every(Number.isFinite)
    && Math.abs(point.y) <= 1e-4)) return null;

  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  let twiceArea = 0;
  for (let index = 0; index < polygon.length; index += 1) {
    const { x, z } = polygon[index];
    const next = polygon[(index + 1) % polygon.length];
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minZ = Math.min(minZ, z);
    maxZ = Math.max(maxZ, z);
    twiceArea += x * next.z - z * next.x;
  }
  const width = BOARD_WIDTH * scale + 2 * BOARD_MARGIN;
  const length = BOARD_LENGTH * scale + 2 * BOARD_MARGIN;
  return maxX - minX >= width && maxZ - minZ >= width && Math.abs(twiceArea) / 2 >= width * length
    ? polygon : null;
}

/**
 * Filtre provisoire pour la liste des plans. La pose vérifie ensuite le contour à l'endroit visé.
 * @responsable Bilel Khlif
 * @date 2026-12-05
 * @role WebXR — surfaces proposées à l’utilisateur
 */
export function isUsableHorizontalPlane(plane, scale = 1) {
  try {
    return usableBoundary(plane, scale) !== null;
  } catch {
    return false;
  }
}

/**
 * Cherche une intersection entre un segment du contour et le rectangle centré du plateau.
 * @responsable Bilel Khlif
 * @date 2026-12-05
 * @role WebXR — contrôle du contour du plan
 */
function crossesBoard(start, end, halfLength, halfWidth) {
  let enter = 0;
  let leave = 1;
  for (const [axis, limit] of [['x', halfLength], ['z', halfWidth]]) {
    const delta = end[axis] - start[axis];
    if (Math.abs(delta) < 1e-9) {
      if (Math.abs(start[axis]) > limit) return false;
      continue;
    }
    const from = (-limit - start[axis]) / delta;
    const to = (limit - start[axis]) / delta;
    enter = Math.max(enter, Math.min(from, to));
    leave = Math.min(leave, Math.max(from, to));
    if (enter > leave) return false;
  }
  return true;
}

/**
 * Vérifie que le centre est intérieur et que le contour ne coupe aucune partie du plateau.
 * Les décrochements des polygones concaves sont ainsi aussi écartés.
 * @responsable Bilel Khlif
 * @date 2026-12-05
 * @role WebXR — encombrement du plateau à la position visée
 */
function containsBoard(polygon, center, planeToFloor, yaw, scale) {
  const halfLength = BOARD_LENGTH * scale / 2 + BOARD_MARGIN;
  const halfWidth = BOARD_WIDTH * scale / 2 + BOARD_MARGIN;
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const corners = polygon.map(({ x, z }) => {
    const point = new Vector3(x, 0, z).applyMatrix4(planeToFloor).sub(center);
    return { x: cos * point.x - sin * point.z, z: sin * point.x + cos * point.z };
  });
  let inside = false;
  for (let index = 0; index < corners.length; index += 1) {
    const start = corners[index];
    const end = corners[(index + 1) % corners.length];
    if (crossesBoard(start, end, halfLength, halfWidth)) return false;
    if ((start.z > 0) !== (end.z > 0) && start.x - start.z * (end.x - start.x) / (end.z - start.z) > 0) {
      inside = !inside;
    }
  }
  return inside;
}

/**
 * Croise le rayon -Z de la vue avec le plan de la frame en cours et valide le plateau entier.
 * @responsable Bilel Khlif
 * @date 2026-12-05
 * @role WebXR — calcul de la pose sur le plan sélectionné
 */
export function locateSelectedPlane(frame, plane, referenceSpace, scale = 1) {
  try {
    if (!frame.detectedPlanes?.has(plane)) return null;
    const boundary = usableBoundary(plane, scale);
    if (!boundary) return null;
    const pose = frame.getPose(plane.planeSpace, referenceSpace);
    const viewer = frame.getViewerPose(referenceSpace);
    const planeMatrix = pose?.transform?.matrix;
    const viewerMatrix = viewer?.transform?.matrix;
    if (pose?.emulatedPosition || viewer?.emulatedPosition || planeMatrix?.length !== 16 || viewerMatrix?.length !== 16
      || !planeMatrix.every(Number.isFinite) || !viewerMatrix.every(Number.isFinite)) return null;

    // Le draft Plane Detection définit +Y comme normale et y=0 sur tout le contour.
    if (planeMatrix[5] < MIN_UPWARD_NORMAL) return null;
    const planeToFloor = new Matrix4().fromArray(planeMatrix);
    const determinant = planeToFloor.determinant();
    if (!Number.isFinite(determinant) || Math.abs(determinant - 1) > 0.01) return null;
    const floorToPlane = planeToFloor.clone().invert();
    const origin = new Vector3(viewerMatrix[12], viewerMatrix[13], viewerMatrix[14]);
    const localOrigin = origin.clone().applyMatrix4(floorToPlane);
    const direction = new Vector3(-viewerMatrix[8], -viewerMatrix[9], -viewerMatrix[10]).transformDirection(floorToPlane);
    if (localOrigin.y <= 0 || direction.y >= -1e-4) return null;
    const point = localOrigin.addScaledVector(direction, -localOrigin.y / direction.y).applyMatrix4(planeToFloor);
    const placement = computeSurfacePlacement(point, origin);
    if (!containsBoard(boundary, point, planeToFloor, placement.rotationY, scale)) return null;
    return { transform: { matrix: planeToFloor.setPosition(point).elements }, placement };
  } catch {
    return null;
  }
}
