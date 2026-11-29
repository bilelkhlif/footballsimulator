"""Indices géométriques de prudence pour l'attribution d'une équipe à une trajectoire.

Le détecteur distingue joueurs, gardiens et arbitres. Une personne en tenue similaire peut recevoir
la mauvaise classe. La couleur du maillot ne peut pas corriger ce rôle. Ici, seules des observations
répétées sur une calibration contrôlée permettent de suspendre l'attribution. Être sur le terrain
ne suffit jamais à confirmer un rôle. Assistance à l'implémentation : voir ATTRIBUTION.md (§4).
"""
from __future__ import annotations

import math

from .contract import PITCH

#: Bande d'incertitude autour des lignes (m). Un seul passage sur le terrain préserve la trajectoire.
BOUNDARY_MARGIN_M = 1.0
#: Minimum de la cohorte de contrôle des rôles et quorum de 4 observations sur 5.
MIN_OBSERVATIONS = 8


def record_role_evidence(span: dict, obj: dict, calibration: dict) -> None:
    """Compte les pieds sur le terrain ou nettement au-delà d'une ligne validée.

    @responsable Bilel Khlif
    @date 2026-11-29
    @role Analyse vidéo — indices de rôle par trajectoire
    """
    if (calibration.get("source") != "pnlcalib" or calibration.get("status") != "ok"
            or (calibration.get("alignment") or 0) < 0.60):
        return
    point = obj.get("pitch")
    if point is not None and all(math.isfinite(value) for value in point):
        boundary = max(abs(point[0]) - PITCH["length"] / 2, abs(point[1]) - PITCH["width"] / 2)
        if 0 < boundary <= BOUNDARY_MARGIN_M:
            return
        key = "outside" if boundary > BOUNDARY_MARGIN_M else "inside"
    elif obj.get("pitchStatus") == "outside-pitch":
        key = "outside"
    else:
        return
    evidence = span.setdefault("roleEvidence", {})
    evidence[key] = evidence.get(key, 0) + 1


def team_eligible(span: dict) -> bool:
    """Conserve les cas ambigus et suspend le vote d'une trajectoire constamment hors jeu.

    @responsable Bilel Khlif
    @date 2026-11-29
    @role Analyse vidéo — réserve et votes des équipes
    """
    evidence = span.get("roleEvidence", {})
    outside = evidence.get("outside", 0)
    return (evidence.get("inside", 0) > 0 or outside < MIN_OBSERVATIONS
            or 5 * outside < 4 * span["observations"])
