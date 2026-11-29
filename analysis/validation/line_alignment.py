"""Alignement des calibrations publiées d'une démonstration, image par image : ligne de commande.

La mesure elle-même est dans football_analysis/line_alignment.py (utilisée aussi par l'analyse).

Usage : python -m validation.line_alignment ../demo/matches/<id> [--every 1.0] [--out mesures.json]
Assistance à l'implémentation : voir ATTRIBUTION.md (§4).
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import cv2
import numpy as np

from football_analysis.line_alignment import (  # noqa: F401 (réexportés pour les outils de validation)
    CONFUSION_MARGIN, CONFUSIONS, MIN_POINTS, TOLERANCE_PX, alignment, confusion_check, line_mask,
    pitch_line_points, project)


def summarise(rows: list[dict], analysed: int) -> dict:
    """Bilan d'une démonstration au regard des critères : alignement médian des images acceptées, part des
    calibrations acceptées, part des acceptées fausses (une confusion connue s'aligne aussi bien).

    @responsable Bilel Khlif
    @date 2026-11-29
    @role Validation de la calibration — bilan d'une démonstration
    """
    accepted = [row for row in rows if row["accepted"]]
    scored = [row for row in accepted if row.get("alignment") is not None]
    median = lambda key: round(float(np.median([row[key] for row in scored])), 3) if scored else None  # noqa: E731
    return {
        "sampledFrames": len(rows), "acceptedShare": round(len(accepted) / len(rows), 3) if rows else None,
        "analysedFrames": analysed, "scoredFrames": len(scored),
        "medianAlignment": median("alignment"), "medianPrecision": median("precision"), "medianRecall": median("recall"),
        "falseAcceptedShare": round(sum(bool(row.get("confused")) for row in scored) / len(scored), 3) if scored else None,
    }


def sample_frames(bundle: Path, every: float) -> tuple[Path, list[dict], int]:
    """Images analysées d'une démonstration exportée, une par intervalle de temps : instant, homographie,
    statut et boîtes des joueurs.

    @responsable Bilel Khlif
    @date 2026-11-29
    @role Validation de la calibration — lecture d'une démonstration exportée
    """
    manifest = json.loads((bundle / "manifest.json").read_text(encoding="utf-8"))
    frames = []
    for chunk in sorted((bundle / "chunks").glob("*.json")):
        frames.extend(json.loads(chunk.read_text(encoding="utf-8"))["frames"])
    frames.sort(key=lambda frame: frame["time"])
    chosen, next_time = [], 0.0
    for frame in frames:
        if frame["time"] + 1e-6 >= next_time:
            calibration = frame.get("calibration") or {}
            chosen.append({"time": frame["time"], "status": calibration.get("status"),
                           "homography": calibration.get("homography"),
                           "boxes": [obj["box"] for obj in frame.get("objects", []) if obj.get("box")]})
            next_time = frame["time"] + every
    return bundle / manifest["video"]["file"] if isinstance(manifest.get("video"), dict) and manifest["video"].get("file") \
        else bundle / "video.mp4", chosen, len(frames)


def read_frame(capture: cv2.VideoCapture, time: float) -> np.ndarray | None:
    """Image de la vidéo à un instant, en secondes.

    @responsable Bilel Khlif
    @date 2026-11-29
    @role Validation de la calibration — lecture de la vidéo
    """
    capture.set(cv2.CAP_PROP_POS_MSEC, time * 1000.0)
    ok, frame = capture.read()
    return frame if ok else None


def evaluate_bundle(bundle: Path, every: float = 1.0) -> dict:
    """Alignement des calibrations publiées d'une démonstration, image par image, et son bilan.

    @responsable Bilel Khlif
    @date 2026-11-29
    @role Validation de la calibration — démonstration exportée
    """
    video, frames, analysed = sample_frames(bundle, every)
    capture = cv2.VideoCapture(str(video))
    rows = []
    for frame in frames:
        image = read_frame(capture, frame["time"])
        accepted = frame["status"] == "ok" and frame["homography"] is not None
        measure = confusion_check(image, np.array(frame["homography"]), frame["boxes"]) if accepted and image is not None else {}
        rows.append({"time": round(frame["time"], 3), "accepted": accepted, **measure})
    capture.release()
    return {"bundle": bundle.name, "summary": summarise(rows, analysed), "frames": rows}


def main() -> None:
    """Point d'entrée en ligne de commande.

    @responsable Bilel Khlif
    @date 2026-11-29
    @role Validation de la calibration — ligne de commande
    """
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("bundles", nargs="+", type=Path)
    parser.add_argument("--every", type=float, default=1.0)
    parser.add_argument("--out", type=Path)
    args = parser.parse_args()
    results = [evaluate_bundle(bundle, args.every) for bundle in args.bundles]
    for result in results:
        print(result["bundle"], json.dumps(result["summary"], ensure_ascii=False))
    if args.out:
        args.out.write_text(json.dumps(results, ensure_ascii=False, indent=1), encoding="utf-8")


if __name__ == "__main__":
    main()
