"""Alignement des lignes du terrain : une calibration est-elle cohérente avec l'image ?

Les marquages d'un terrain de 105 × 68 m (loi 1 de l'IFAB) sont échantillonnés tous les 20 cm, projetés
dans l'image par la calibration, puis comparés aux lignes blanches détectées sur la pelouse. Deux parts :

- précision : part des points projetés (dans l'image, sur la pelouse, hors des joueurs) qui tombent à
  4 px au plus d'une ligne détectée ; c'est la mesure retenue par les critères des démonstrations
  (docs/visualiseur/visualiseur-criteres-demonstration.md) ;
- rappel : part des pixels de ligne détectés qui tombent à 4 px au plus d'une ligne projetée. Une
  projection dégénérée, tassée sur une seule ligne, a une bonne précision et un mauvais rappel ;
- alignement : moyenne harmonique des deux, la mesure retenue par les critères ;
- confusion : la même mesure pour les calibrations confondues connues, décalées le long du terrain de
  52,5 m (ligne médiane prise pour une ligne de but) ou de 41,5 m (rond central pris pour un arc de
  réparation). Si l'une s'aligne aussi bien que la calibration, celle-ci est jugée fausse.

Validation de la mesure sur une image synthétique à vérité connue : la précision seule note 0,59 la
confusion de la ligne médiane et de la ligne de but, plus qu'un décalage de 1 m (0,48), car les lignes de
touche restent alignées ; l'alignement (0,45 contre 1,00 pour la vraie calibration) et la confusion la
distinguent.

Aucune annotation n'est nécessaire, et aucun modèle : la mesure vaut pour n'importe quelle méthode de
calibration (Roboflow Sports, PnLCalib…). Elle mesure la cohérence, pas l'exactitude en mètres.

Utilisée par l'analyse pour filtrer les calibrations de PnLCalib (pnlcalib.py), et par les outils de
validation (validation/line_alignment.py, validation/compare_calibration.py).
Assistance à l'implémentation : voir ATTRIBUTION.md (§4).
"""
from __future__ import annotations

import cv2
import numpy as np

#: Demi-longueur et demi-largeur du terrain, en mètres ; origine au centre, x le long du terrain.
HALF_LENGTH, HALF_WIDTH = 52.5, 34.0
#: Distance maximale, en pixels, entre un point projeté et une ligne détectée (image de 1280 × 720).
TOLERANCE_PX = 4.0
#: Nombre minimal de points projetés visibles pour qu'une image soit notée.
MIN_POINTS = 200
#: Décalages, le long du terrain, des calibrations confondues connues (m).
CONFUSIONS = (52.5, -52.5, 41.5, -41.5)
#: Écart d'alignement en dessous duquel une confusion est jugée aussi plausible que la calibration.
CONFUSION_MARGIN = 0.10


def pitch_line_points(step: float = 0.2) -> np.ndarray:
    """Points des marquages du terrain, en mètres : lignes de touche et de but, ligne médiane, rond
    central, surfaces de réparation et de but, arcs de cercle.

    @responsable Bilel Khlif
    @date 2026-11-29
    @role Validation de la calibration — géométrie du terrain
    """
    parts: list[np.ndarray] = []

    def segment(x0: float, y0: float, x1: float, y1: float) -> None:
        count = max(2, int(np.hypot(x1 - x0, y1 - y0) / step) + 1)
        t = np.linspace(0.0, 1.0, count)
        parts.append(np.stack([x0 + (x1 - x0) * t, y0 + (y1 - y0) * t], axis=1))

    def arc(cx: float, cy: float, radius: float, start: float, end: float) -> None:
        count = max(8, int(radius * abs(end - start) / step) + 1)
        angle = np.linspace(start, end, count)
        parts.append(np.stack([cx + radius * np.cos(angle), cy + radius * np.sin(angle)], axis=1))

    length, width = HALF_LENGTH, HALF_WIDTH
    segment(-length, -width, length, -width)
    segment(-length, width, length, width)
    segment(-length, -width, -length, width)
    segment(length, -width, length, width)
    segment(0.0, -width, 0.0, width)
    arc(0.0, 0.0, 9.15, 0.0, 2 * np.pi)
    half = float(np.arccos(5.5 / 9.15))  # le point de réparation est à 5,5 m de la surface
    for side in (-1.0, 1.0):
        box, goal = side * (length - 16.5), side * (length - 5.5)
        segment(side * length, -20.16, box, -20.16)
        segment(side * length, 20.16, box, 20.16)
        segment(box, -20.16, box, 20.16)
        segment(side * length, -9.16, goal, -9.16)
        segment(side * length, 9.16, goal, 9.16)
        segment(goal, -9.16, goal, 9.16)
        spot = side * (length - 11.0)
        centre = np.pi if side > 0 else 0.0
        arc(spot, 0.0, 9.15, centre - half, centre + half)
    return np.concatenate(parts)


def line_mask(frame: np.ndarray, boxes: list[list[float]] | None = None) -> tuple[np.ndarray, np.ndarray]:
    """Lignes blanches détectées sur la pelouse, et zone où les compter (pelouse, hors des joueurs).

    @responsable Bilel Khlif
    @date 2026-11-29
    @role Validation de la calibration — lignes visibles
    """
    hsv = cv2.cvtColor(frame, cv2.COLOR_BGR2HSV)
    hue, saturation, value = cv2.split(hsv)
    grass = ((hue >= 30) & (hue <= 90) & (saturation >= 40) & (value >= 40)).astype(np.uint8) * 255
    pitch = cv2.morphologyEx(grass, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (25, 25)))
    # Pelouse resserrée de 4 px : les bords des tribunes et des panneaux ne comptent pas comme lignes.
    pitch = cv2.erode(pitch, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9)))
    gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
    # Lignes fines et pâles de loin : chapeau haut-de-forme de 7 px, seuil 12. Pas de filtre de saturation :
    # la compression teinte de vert les lignes fines (réglé sur une vraie vidéo, voir les critères).
    tophat = cv2.morphologyEx(gray, cv2.MORPH_TOPHAT, cv2.getStructuringElement(cv2.MORPH_RECT, (7, 7)))
    lines = ((tophat >= 12) & (pitch > 0)).astype(np.uint8) * 255
    count, labels, stats, _ = cv2.connectedComponentsWithStats(lines, connectivity=8)
    lines[np.isin(labels, np.flatnonzero(stats[:, cv2.CC_STAT_AREA] < 10))] = 0
    valid = pitch.copy()
    height, width = gray.shape
    for x0, y0, x1, y1 in boxes or []:
        left, top = max(0, int(x0) - 3), max(0, int(y0) - 3)
        right, bottom = min(width, int(x1) + 4), min(height, int(y1) + 4)
        lines[top:bottom, left:right] = 0
        valid[top:bottom, left:right] = 0
    return lines, valid


def project(points: np.ndarray, pitch_to_image: np.ndarray) -> np.ndarray:
    """Projette des points du terrain (m) dans l'image (px) ; NaN pour un point derrière la caméra.

    @responsable Bilel Khlif
    @date 2026-11-29
    @role Validation de la calibration — projection
    """
    homogeneous = np.c_[points, np.ones(len(points))] @ pitch_to_image.T
    scale = homogeneous[:, 2:3]
    sign = np.sign(np.median(scale))
    projected = homogeneous[:, :2] / scale
    projected[(scale[:, 0] * sign) <= 1e-9] = np.nan
    return projected


def alignment(frame: np.ndarray, image_to_pitch: np.ndarray, boxes: list[list[float]] | None = None,
              tolerance: float = TOLERANCE_PX, masks: tuple[np.ndarray, np.ndarray] | None = None) -> dict:
    """Précision, rappel et alignement d'une calibration (homographie image → terrain) sur une image.

    @responsable Bilel Khlif
    @date 2026-11-29
    @role Validation de la calibration — mesure par image
    """
    lines, valid = masks if masks is not None else line_mask(frame, boxes)
    height, width = lines.shape
    empty = {"points": 0, "precision": None, "recall": None, "alignment": None, "medianDistancePx": None}
    try:
        pitch_to_image = np.linalg.inv(np.asarray(image_to_pitch, dtype=float).reshape(3, 3))
    except (ValueError, np.linalg.LinAlgError):
        return empty
    if not np.isfinite(pitch_to_image).all():
        return empty
    projected = project(pitch_line_points(), pitch_to_image)
    keep = np.isfinite(projected).all(axis=1)
    keep[keep] &= (projected[keep, 0] >= 0) & (projected[keep, 0] < width) & (projected[keep, 1] >= 0) & (projected[keep, 1] < height)
    pixels = np.round(projected[keep]).astype(int)
    pixels[:, 0] = pixels[:, 0].clip(0, width - 1)
    pixels[:, 1] = pixels[:, 1].clip(0, height - 1)
    pixels = pixels[valid[pixels[:, 1], pixels[:, 0]] > 0]
    if len(pixels) < MIN_POINTS:
        return {**empty, "points": int(len(pixels))}
    to_lines = cv2.distanceTransform((lines == 0).astype(np.uint8), cv2.DIST_L2, 3)
    distances = to_lines[pixels[:, 1], pixels[:, 0]]
    drawn = np.zeros_like(lines)
    drawn[pixels[:, 1], pixels[:, 0]] = 255
    drawn = cv2.dilate(drawn, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3)))
    to_projection = cv2.distanceTransform((drawn == 0).astype(np.uint8), cv2.DIST_L2, 3)
    detected = (lines > 0) & (valid > 0)
    recall = float((to_projection[detected] <= tolerance).mean()) if detected.any() else 0.0
    precision = float((distances <= tolerance).mean())
    harmonic = 0.0 if precision + recall == 0 else 2 * precision * recall / (precision + recall)
    return {"points": int(len(pixels)), "precision": precision, "recall": recall, "alignment": harmonic,
            "medianDistancePx": float(np.median(distances))}


def confusion_check(frame: np.ndarray, image_to_pitch: np.ndarray, boxes: list[list[float]] | None = None) -> dict:
    """Alignement de la calibration et de ses confusions connues (décalages le long du terrain) ; la
    calibration est jugée fausse si une confusion s'aligne à moins de CONFUSION_MARGIN d'elle.

    @responsable Bilel Khlif
    @date 2026-11-29
    @role Validation de la calibration — confusions de repères
    """
    masks = line_mask(frame, boxes)
    own = alignment(frame, image_to_pitch, boxes, masks=masks)
    if own["alignment"] is None:
        return {**own, "bestConfusion": None, "confused": None}
    rivals = []
    for shift in CONFUSIONS:
        move = np.array([[1.0, 0.0, shift], [0.0, 1.0, 0.0], [0.0, 0.0, 1.0]])
        rival = alignment(frame, move @ np.asarray(image_to_pitch, dtype=float).reshape(3, 3), boxes, masks=masks)
        if rival["alignment"] is not None:
            rivals.append(rival["alignment"])
    best = max(rivals, default=0.0)
    return {**own, "bestConfusion": best, "confused": bool(best >= own["alignment"] - CONFUSION_MARGIN)}
