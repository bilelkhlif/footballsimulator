"""Comparaison et exécution hors ligne du détecteur sur un panorama plein terrain.

L'analyse de fichiers téléversés conserve ses réglages. Pour l'extrait documenté, seule
la lecture des détecteurs de personnes et de ballon change : trois zones chevauchantes,
mêmes poids et suppression des doublons dans les coordonnées de l'image entière.
Assistance à l'implémentation : voir ATTRIBUTION.md.
"""
from __future__ import annotations

import argparse
from dataclasses import dataclass
import json
import math
from pathlib import Path
from unittest.mock import patch

import supervision as sv

from football_analysis import incremental_pipeline
from football_analysis.detection import FootballDetector
from football_analysis.pipeline import AnalysisOptions, _load_models
from football_analysis.reference_calibration import file_sha256


class PanoramaDetector(FootballDetector):
    """Détecteur du projet appliqué à trois zones contiguës avec recouvrement."""

    def _predict(self, model, frame, confidence):
        width = frame.shape[1]
        tile = math.ceil(width / 2.64)
        predictions = []
        for left in (0, (width - tile) // 2, width - tile):
            detection = super()._predict(model, frame[:, left:left + tile].copy(), confidence)
            detection.xyxy[:, [0, 2]] += left
            predictions.append(detection)
        return sv.Detections.merge(predictions)


@dataclass
class PanoramaOptions(AnalysisOptions):
    """Inclut l'empreinte de la recette dans la signature de reprise SQLite."""

    panorama_recipe_sha256: str = ""


def panorama_models(options, device):
    """Charge les artefacts approuvés par la procédure standard et remplace seulement le découpage."""
    baseline, calibrator, hashes = _load_models(options, device)
    detector = PanoramaDetector(baseline.people_model, baseline.ball_model, baseline.settings, baseline.predict_options)
    return detector, calibrator, hashes


def main():
    """Appelle la chaîne complète, depuis la lecture du fichier jusqu'à la seconde passe des équipes."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("video", type=Path)
    parser.add_argument("database", type=Path)
    parser.add_argument("--models", type=Path, required=True)
    parser.add_argument("--fps", type=float, default=12.5)
    parser.add_argument("--device", default="cuda:0")
    args = parser.parse_args()
    options = PanoramaOptions(models_dir=args.models, target_fps=args.fps, device=args.device,
                              panorama_recipe_sha256=file_sha256(Path(__file__)))

    def report(stage, value, message):
        if value is None or value in (0, 1):
            print(stage, message, flush=True)

    # Le même point d'entrée assure la détection, le suivi et les équipes. Ce remplacement
    # isolé en ligne de commande installe le détecteur réel ci-dessus, sans poids ou images simulés.
    with patch.object(incremental_pipeline, "_load_models", panorama_models):
        result = incremental_pipeline.analyse_to_store(args.video, args.database, options, report)
    print(json.dumps(result["metrics"], ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
