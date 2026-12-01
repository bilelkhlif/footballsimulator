"""Contrôle restreint des rôles de M7 à partir des maillots réellement filmés.

Le pilote utilise la palette observée de ce match : joueurs de champ bleus ou blancs,
gardien rouge à gauche, officiels en noir ou en rose. Les autres matchs et le serveur
local gardent les poids et les décisions d'origine. Aucun identifiant ni boîte n'est ajouté.
Assistance à l'implémentation : voir ATTRIBUTION.md.
"""
from __future__ import annotations

import argparse
from collections import Counter, defaultdict
import json
from pathlib import Path
import shutil
import tempfile

import cv2
import numpy as np

from football_analysis.metrics import detection_metrics, team_metrics, tracking_metrics
from football_analysis.static_export import _bundle_file, _read_json, _write_json, verify_bundle
from validation.soccertrack_calibration import SOURCE, VIDEO_SHA256, require_sha256


def jersey_signature(image, bounds):
    """Parts de pixels de cinq familles de couleurs, à l'intérieur du torse."""
    x0, y0, x1, y1 = bounds
    width, height = x1 - x0, y1 - y0
    crop = image[max(0, round(y0 + .24 * height)):round(y0 + .60 * height),
                 max(0, round(x0 + .15 * width)):round(x1 - .15 * width)]
    if not crop.size:
        return None
    hue, saturation, value = cv2.cvtColor(crop, cv2.COLOR_BGR2HSV).reshape(-1, 3).T
    return np.array([
        ((value >= 130) & (saturation < 60)).mean(),
        ((94 <= hue) & (hue <= 129) & (saturation >= 72) & (value >= 56)).mean(),
        (((hue < 13) | (hue > 170)) & (saturation > 120) & (value > 125)).mean(),
        ((131 <= hue) & (hue <= 178) & (saturation > 70) & (value > 110)).mean(),
        ((value < 91) & (saturation < 148)).mean(),
    ])


def supported_role(signatures, locations):
    """Décide seulement si la médiane de la trajectoire soutient un rôle spécifique au clip."""
    if len(signatures) < 8 or len(locations) < 6:
        return None
    white, blue, red, pink, dark = np.median(signatures, axis=0)
    x, y = np.median(locations, axis=0)
    if white >= .16 or blue >= .20:
        return None
    if red >= .16 and x < -30:
        return "goalkeeper", 1  # Gardien rouge de l'équipe bleue sur ce clip.
    if (pink >= .18 and abs(y) >= 27) or (dark >= .18 and abs(x) < 32 and abs(y) < 27):
        return "referee", None
    return None


def observe(video, frames):
    """Lit chaque instant analysé et relève les couleurs sur les boîtes de suivi, sans annotations."""
    require_sha256(video, VIDEO_SHA256)
    capture = cv2.VideoCapture(str(video))
    colors, positions = defaultdict(list), defaultdict(list)
    seen = -1
    try:
        for frame in frames:
            while seen < frame["index"]:
                if not capture.grab():
                    raise ValueError(f"Vidéo tronquée à l'indice {frame['index']}.")
                seen += 1
            ok, image = capture.retrieve()
            if not ok:
                raise ValueError(f"Vidéo illisible à l'indice {seen}.")
            for obj in frame["objects"]:
                signature = jersey_signature(image, obj["box"])
                if signature is not None:
                    colors[obj["id"]].append(signature)
                if obj["pitch"] is not None:
                    positions[obj["id"]].append(obj["pitch"])
    finally:
        capture.release()
    return {track: result for track, signatures in colors.items()
            if (result := supported_role(signatures, positions[track])) is not None}


def apply_roles(source, output):
    """Prépare un nouvel export. Les images, boîtes, positions et instants restent intacts."""
    problems = verify_bundle(source)
    if problems:
        raise ValueError(problems[0])
    if output.exists():
        raise FileExistsError(output)
    manifest = _read_json(source / "manifest.json")
    if manifest["analysis"]["calibration"]["source"] != SOURCE:
        raise ValueError("Un export calibré de M7 est requis.")
    storage = manifest["storage"]
    chapters = [(entry, _read_json(_bundle_file(source, entry["file"]))) for entry in storage["chunks"]]
    frames = [frame for _, chunk in chapters for frame in chunk["frames"]]
    decisions = observe(_bundle_file(source, manifest["video"]["file"]), frames)
    changes = Counter()

    def classify(observation):
        revised = decisions.get(observation["id"])
        if revised and revised != (observation["role"], observation["team"]):
            role, team = revised
            changes[f"{observation['role']} -> {role}"] += 1
            observation.update(role=role, team=team, teamConfidence=None)

    for frame in frames:
        for obj in frame["objects"]:
            classify(obj)
    tracks_entry = storage["tracks"]
    document = _read_json(_bundle_file(source, tracks_entry["file"]))
    for track in document["tracks"]:
        classify(track)
        if track["id"] in decisions:
            track.pop("teamVotes", None)
    for team in manifest["teams"]:
        team["tracks"] = sum(track["team"] == team["id"] for track in document["tracks"])
    manifest["metrics"]["detection"] = detection_metrics(frames)
    manifest["metrics"]["tracking"] = tracking_metrics(frames)
    manifest["metrics"]["teams"] = team_metrics(frames)
    manifest["provenance"]["roleReview"] = {
        "method": "Codex : palette visible de M7, parts de pixels du torse, médianes par trajectoire et zone générale.",
        "changes": dict(changes), "changedTrackIds": list(decisions),
        "scope": "La palette est spécifique au match M7. Aucun identifiant ni aucune boîte ajoutés.",
    }
    with tempfile.TemporaryDirectory(dir=output.parent) as temporary:
        stage = Path(temporary) / output.name
        stage.mkdir()
        for entry in [manifest["video"], *manifest.get("files", {}).values()]:
            shutil.copyfile(_bundle_file(source, entry["file"]), _bundle_file(stage, entry["file"]))
        tracks_entry["sha256"], tracks_entry["bytes"] = _write_json(_bundle_file(stage, tracks_entry["file"]), document)
        for entry, chunk in chapters:
            target = _bundle_file(stage, entry["file"])
            target.parent.mkdir(parents=True, exist_ok=True)
            entry["sha256"], entry["bytes"] = _write_json(target, chunk)
        _write_json(stage / "manifest.json", manifest)
        problems = verify_bundle(stage)
        if problems:
            raise ValueError(problems[0])
        stage.rename(output)
    return manifest["provenance"]["roleReview"]


def main():
    """Exécute le contrôle de rôles sur l'export calibré."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    print(json.dumps(apply_roles(args.source, args.output), indent=2))


if __name__ == "__main__":
    main()
