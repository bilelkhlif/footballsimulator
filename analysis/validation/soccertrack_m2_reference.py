"""Prépare le contrôle M2 à partir des seuls labels indépendants MOT et GSR.

Assistance à l'implémentation : voir ATTRIBUTION.md.
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np

from validation.soccertrack_calibration import require_sha256
from validation.soccertrack_m2_kits import VIDEO_SHA256
from validation.soccertrack_reference_set import crosswalk, read_mot

FIRST, FRAME_COUNT, FPS = 100, 750, 25


def compile_reference(video, mot, gsr):
    """Rapproche deux annotations à l'indice source, indépendamment des prédictions.

    @responsable Bilel Khlif
    @date 2026-12-02
    @role Visualiseur — jeu de contrôle indépendant du match M2
    """
    require_sha256(video, VIDEO_SHA256)
    indices = list(range(0, FRAME_COUNT, 2))
    mot_frames = read_mot(mot, {index + FIRST for index in indices})
    gsr_frames = json.loads(gsr.read_text(encoding="utf-8"))["frames"]
    mot = {index: mot_frames[index + FIRST] for index in indices}
    gsr = {str(index): gsr_frames[str(index + FIRST)] for index in indices}
    labels, distances = crosswalk(mot, gsr)
    identity = []
    for index in indices:
        players = {person["id"]: person for person in gsr[str(index)]}
        observations = []
        for track, foot in sorted(mot[index].items()):
            player = players[labels[track]]
            observations.append({"id": track, "foot": foot, "role": player["role"],
                                 "kit": player["team"], "pitch": player["pitch"]})
        identity.append({"index": index, "time": index / FPS, "persons": observations,
                         "officialsReviewed": False})
    samples = np.linspace(0, len(identity) - 1, 25, dtype=int)
    return {
        "sourceSha256": VIDEO_SHA256,
        "method": "Pieds MOT et identités/positions GSR à l'indice vidéo source zéro. "
                  "Appariement et sélection des 25 images sans lecture de prédiction.",
        "motToGsr": labels,
        "motToGsrMedianPx": [round(distance, 3) for distance in distances],
        "frames": [identity[index] for index in samples],
        "identityFrames": identity,
    }


def main():
    """Écrit la référence de comparaison sur disque.

    @responsable Bilel Khlif
    @date 2026-12-02
    @role Visualiseur — commande du contrôle hors ligne M2
    """
    parser = argparse.ArgumentParser(description=__doc__)
    for arg in ("video", "mot", "gsr", "output"):
        parser.add_argument(arg, type=Path)
    args = parser.parse_args()
    document = compile_reference(args.video, args.mot, args.gsr)
    args.output.write_text(json.dumps(document, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
