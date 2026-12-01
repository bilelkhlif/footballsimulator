"""Prépare la référence SoccerTrack M7, sans lire une seule prédiction du projet.

Les boîtes MOT servent à la détection et les identifiants MOT aux échanges de suivi. Les
étiquettes et positions GSR sont associées aux identifiants MOT sur la série, par proximité
des pieds, avec un appariement bijectif et la distance médiane comme coût. Les deux
annotations ont été obtenues avec la vidéo, indépendamment des modèles de ce projet.
Assistance à l'implémentation : voir ATTRIBUTION.md.
"""
from __future__ import annotations

import argparse
from collections import defaultdict
import csv
import json
from pathlib import Path

import numpy as np
from scipy.optimize import linear_sum_assignment


def foot(box):
    """Pied au milieu de la base d'une boîte xywh."""
    x, y, width, height = box
    return [round(x + width / 2, 2), round(y + height, 2)]


def read_mot(path, indices):
    """Lit les boîtes du fichier MOT d'origine, aux indices zéro demandés."""
    frames = defaultdict(dict)
    with path.open(encoding="utf-8-sig", newline="") as stream:
        for row in csv.reader(stream):
            index, track = map(int, row[:2])
            if index > max(indices):
                break
            if index in indices:
                frames[index][track] = foot(list(map(float, row[2:6])))
    return frames


def crosswalk(mot, gsr):
    """Identifie la meilleure correspondance entre les deux jeux de labels indépendants."""
    mot_ids = sorted(mot[0])
    gsr_ids = sorted(person["id"] for person in gsr["0"])
    distances = []
    for index in sorted(mot):
        sample = {person["id"]: foot(person["box"]) for person in gsr[str(index)]}
        delta = (np.array([mot[index][key] for key in mot_ids])[:, None]
                 - np.array([sample[key] for key in gsr_ids])[None, :])
        distances.append(np.linalg.norm(delta, axis=2))
    median = np.median(distances, axis=0)
    rows, cols = linear_sum_assignment(median)
    if len(rows) != 22 or max(median[rows, cols]) > 50:
        raise ValueError("Correspondance MOT–GSR ambiguë")
    return {mot_ids[row]: gsr_ids[col] for row, col in zip(rows, cols)}, list(median[rows, cols])


def compile_reference(mot_path, gsr_path, observer_path):
    """Produit les données nécessaires à l'évaluation et à une revue image par image."""
    gsr = json.loads(gsr_path.read_text(encoding="utf-8"))["frames"]
    observer = json.loads(observer_path.read_text(encoding="utf-8"))
    observed = {record["frame"]: record for record in observer["frames"]}
    # Cadence de la recette vidéo : une image analysée sur deux, sans réindexer.
    identity_indices = set(range(0, 726, 2))
    # Aucun de ces indices ne faisait partie des six images du pilote de détection.
    sampled_indices = {index for index in observed if index in identity_indices}
    sampled_indices |= {56, 118, 176, 236, 294, 352, 410, 476, 542, 608, 674, 716}
    mot = read_mot(mot_path, identity_indices)
    mapping, distances = crosswalk(mot, gsr)
    frames, identity = [], []
    for index in sorted(identity_indices):
        keyed = {person["id"]: person for person in gsr[str(index)]}
        points = []
        for track, point in sorted(mot[index].items()):
            participant = keyed[mapping[track]]
            points.append({
                "id": f"mot-{track}", "role": participant["role"],
                "kit": "blue" if participant["team"] == "left" else "white",
                "foot": point, "pitch": [round(value, 4) for value in participant["pitch"]],
            })
        time = index / observer["fps"]
        identity.append({"index": index, "time": time,
                         "persons": [{"id": point["id"], "foot": point["foot"]} for point in points]})
        if index not in sampled_indices:
            continue
        observed_frame = observed.get(index)
        if observed_frame:
            points.extend({"id": person["id"], "foot": foot(person["bbox"]), "role": "referee"}
                          for person in observed_frame["officials"])
        ball = observed_frame.get("matchBall") if observed_frame else None
        frames.append({"index": index, "time": time, "persons": points,
                       "officialsReviewed": observed_frame is not None,
                       "ball": ball["point"] if ball else None})
    return {
        "sourceSha256": observer["videoSha256"],
        "fps": observer["fps"],
        "method": "SoccerTrack v2 MOT and GSR. Assistant-only source-frame review for officials and ball.",
        "motToGsr": mapping,
        "motToGsrMedianPx": [round(value, 2) for value in distances],
        "observerReview": observer["reviewer"],
        "frames": frames,
        "identityFrames": identity,
    }


def main():
    """Charge les trois sources d'annotations, sans accès réseau."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("mot", type=Path)
    parser.add_argument("gsr", type=Path)
    parser.add_argument("observer", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    document = compile_reference(args.mot, args.gsr, args.observer)
    args.output.write_text(json.dumps(document, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
