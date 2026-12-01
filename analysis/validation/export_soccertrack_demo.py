"""Prépare l'export brut et les visuels du match M7 à partir de l'analyse locale achevée.

Pour les positions 3D publiables, appliquer ensuite soccertrack_calibration.py.
Assistance à l'implémentation : voir ATTRIBUTION.md.
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path
import tempfile

import cv2

from football_analysis.static_export import export_analysis

MATCH_ID = "soccertrack-m7"


def main():
    """Écrit un nouvel export brut avec crédit et images extraites de la vidéo analysée."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("database", type=Path)
    parser.add_argument("video", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--licenses", type=Path, default=Path("demo/media-licenses.json"))
    args = parser.parse_args()
    approval = json.loads(args.licenses.read_text(encoding="utf-8"))["matches"][MATCH_ID]
    media = {key: approval[key] for key in ("author", "license", "licenseUrl", "sourceUrl", "changes")}
    capture = cv2.VideoCapture(str(args.video))
    try:
        capture.set(cv2.CAP_PROP_POS_FRAMES, 624)
        ok, frame = capture.read()
        if not ok:
            raise ValueError("Impossible de lire l'image de l'affiche du match M7.")
    finally:
        capture.release()
    with tempfile.TemporaryDirectory() as temporary:
        extra_files = {}
        for name, width, quality in (("poster.jpg", 1920, 88), ("thumbnail.jpg", 640, 85)):
            target = Path(temporary) / name
            height = round(frame.shape[0] * width / frame.shape[1])
            picture = cv2.resize(frame, (width, height), interpolation=cv2.INTER_AREA)
            if not cv2.imwrite(str(target), picture, [cv2.IMWRITE_JPEG_QUALITY, quality]):
                raise ValueError(f"Échec de l'écriture : {name}")
            extra_files[name] = target
        export_analysis(args.database, args.output, video=args.video, analysis_id=MATCH_ID,
                        title=approval["title"], provenance={"kind": "analysis", "media": media},
                        extra_files=extra_files)


if __name__ == "__main__":
    main()
