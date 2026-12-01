"""Évalue une analyse sur des repères et des silhouettes relevés dans la vidéo source.

Le fichier de référence est préparé sans afficher les résultats du pipeline. L'appariement
se fait sur le pied dans l'image et ne connaît ni le rôle, ni le maillot, ni les identités.
Assistance à l'implémentation : voir ATTRIBUTION.md.
"""
from __future__ import annotations

import argparse
from collections import Counter, defaultdict
import json
from pathlib import Path

import numpy as np
from scipy.optimize import linear_sum_assignment

from football_analysis.chunk_storage import ChunkStore
from football_analysis.reference_calibration import file_sha256


def foot(observation):
    """Milieu inférieur de la boîte de détection."""
    x0, _, x1, y1 = observation["box"]
    return [(x0 + x1) / 2, y1]


def project(matrix, points):
    """Applique l'homographie à un tableau de points, en ignorant les projections singulières."""
    homogeneous = np.column_stack((points, np.ones(len(points)))) @ matrix.T
    with np.errstate(divide="ignore", invalid="ignore"):
        return homogeneous[:, :2] / homogeneous[:, 2, None]


def errors(values):
    """Quantiles sur les seuls points projetables, avec le dénominateur."""
    return {
        "samples": len(values),
        "median": round(float(np.median(values)), 3) if values else None,
        "p90": round(float(np.percentile(values, 90)), 3) if values else None,
    }


def compare_frame(expected, actual, radius):
    """Apparie une fois chaque pied visible à 18 px au plus par défaut (vidéo 1280 × 720)."""
    truth, observations = expected["persons"], actual["objects"]
    if not truth or not observations:
        return []
    distance = np.linalg.norm(
        np.array([person["foot"] for person in truth])[:, None]
        - np.array([foot(person) for person in observations])[None, :],
        axis=2,
    )
    # La pénalité donne la priorité au nombre de paires valides, puis à leur distance.
    cost = np.where(distance <= radius, distance, (len(truth) + len(observations)) * radius)
    rows, columns = linear_sum_assignment(cost)
    return [
        (truth[row], observations[col])
        for row, col in zip(rows, columns)
        if distance[row, col] <= radius
    ]


def evaluate(reference, frames, teams, *, radius=18, ball_radius=12):
    """Mesure détection, rôles, maillots, identités et projection sur les mêmes images."""
    detection, reviewed_detection, shirts, identity, ball = (Counter() for _ in range(5))
    roles = defaultdict(Counter)
    pixel_error, metric_error, player_error = [], [], []
    registered = {frame["index"]: frame for frame in frames}
    for label in reference["frames"]:
        frame = registered.get(label["index"])
        if frame is None or abs(frame["time"] - label["time"]) > 0.001:
            raise ValueError(f"Image de référence absente ou désynchronisée : {label['index']}")
        pairs = compare_frame(label, frame, radius)
        counts = {"tp": len(pairs), "fn": len(label["persons"]) - len(pairs), "fp": len(frame["objects"]) - len(pairs)}
        detection.update(counts)
        if label.get("officialsReviewed", True):
            reviewed_detection.update(counts)
        for expected, actual in pairs:
            roles[expected["role"]][actual["role"]] += 1
            if expected.get("pitch") is not None and actual.get("pitch") is not None:
                player_error.append(float(np.linalg.norm(np.subtract(actual["pitch"], expected["pitch"]))))
            if expected["role"] == "player" and expected.get("kit"):
                team = teams.get(str(actual.get("team")))
                outcome = "unknown" if team is None else "correct" if team == expected["kit"] else "wrong"
                shirts[outcome] += 1
        expected_ball = label.get("ball")
        actual_ball = frame.get("ball")
        if expected_ball is not None:
            placed = False
            if actual_ball is not None:
                x0, y0, x1, y1 = actual_ball["box"]
                placed = np.linalg.norm(np.subtract(expected_ball, [(x0+x1)/2, (y0+y1)/2])) <= ball_radius
                ball["fp"] += int(not placed)
            ball["tp"] += int(placed)
            ball["fn"] += int(not placed)
        elif label.get("ballAbsent") and actual_ball is not None:
            ball["fp"] += 1

        calibration = frame.get("calibration", {})
        holdout = label.get("markings", [])
        if calibration.get("status") in {"ok", "held"} and calibration.get("homography") and holdout:
            matrix = np.array(calibration["homography"]).reshape(3, 3)
            image = np.array([mark["pixel"] for mark in holdout])
            ground = np.array([mark["pitch"] for mark in holdout])
            try:
                reprojection = project(np.linalg.inv(matrix), ground)
            except np.linalg.LinAlgError:
                continue
            for values, reference_points, result in ((reprojection, image, pixel_error),
                                                       (project(matrix, image), ground, metric_error)):
                distances = np.linalg.norm(values - reference_points, axis=1)
                result.extend(distances[np.isfinite(distances)].tolist())

    previous = {}
    for label in reference.get("identityFrames", []):
        frame = registered.get(label["index"])
        if frame is None or abs(frame["time"] - label["time"]) > 0.001:
            raise ValueError(f"Image d'identité absente ou désynchronisée : {label['index']}")
        observation_ids = {expected["id"]: actual["id"] for expected, actual in compare_frame(label, frame, radius)}
        for named_id, track_id in observation_ids.items():
            if named_id in previous:
                identity["comparisons"] += 1
                identity["switches"] += int(previous[named_id] != track_id)
        identity["matched"] += len(observation_ids)
        identity["annotated"] += len(label["persons"])
        previous = observation_ids

    status = Counter(frame.get("calibration", {}).get("status", "absent") for frame in frames)
    def detection_rates(counts):
        tp, fp, fn = counts["tp"], counts["fp"], counts["fn"]
        return {**counts, "precision": round(tp / (tp + fp), 4) if tp + fp else None,
                "recall": round(tp / (tp + fn), 4) if tp + fn else None}

    return {
        "referenceFrames": len(reference["frames"]),
        "detection": detection_rates(detection),
        "detectionWithOfficialsReviewed": detection_rates(reviewed_detection),
        "matchedRoleConfusion": dict(roles),
        "matchedOutfieldKits": dict(shirts),
        "identity": dict(identity),
        "ball": dict(ball),
        "calibrationStatuses": dict(sorted(status.items())),
        "landmarkReprojectionPx": errors(pixel_error),
        "landmarkProjectionM": errors(metric_error),
        "matchedPlayerProjectionM": errors(player_error),
    }


def main():
    """Évalue une base SQLite existante sans relancer l'inférence."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("video", type=Path)
    parser.add_argument("database", type=Path)
    parser.add_argument("reference", type=Path)
    parser.add_argument("--teams", required=True, nargs=2, metavar=("TEAM_0", "TEAM_1"),
                        help="Correspondance des couleurs lues dans le manifeste avant évaluation")
    parser.add_argument("--radius", default=18, type=float, help="Distance maximale pour apparier les pieds, en pixels")
    parser.add_argument("--ball-radius", default=12, type=float, help="Distance maximale pour apparier le ballon")
    args = parser.parse_args()
    if not args.database.exists() or not (args.radius > 0 and args.ball_radius > 0):
        parser.error("Export ou base d'analyse existante et rayons strictement positifs requis")
    reference = json.loads(args.reference.read_text(encoding="utf-8"))
    if reference["sourceSha256"] != file_sha256(args.video):
        parser.error("La vidéo ne correspond pas à la référence")
    if args.database.is_dir():
        manifest = json.loads((args.database / "manifest.json").read_text(encoding="utf-8"))
        if manifest["video"]["sha256"] != reference["sourceSha256"]:
            parser.error("La vidéo ne correspond pas à l'export")
        frames = [
            frame
            for chunk in manifest["storage"]["chunks"]
            for frame in json.loads((args.database / chunk["file"]).read_text(encoding="utf-8"))["frames"]
        ]
    else:
        with ChunkStore(args.database) as store:
            if store.signature()["sourceSha256"] != reference["sourceSha256"]:
                parser.error("La vidéo ne correspond pas à l'analyse")
            frames = [frame for chunk in store.iter_ready() for frame in chunk]
    teams = dict(zip(("0", "1"), args.teams))
    print(json.dumps(evaluate(reference, frames, teams, radius=args.radius, ball_radius=args.ball_radius), indent=2))


if __name__ == "__main__":
    main()
