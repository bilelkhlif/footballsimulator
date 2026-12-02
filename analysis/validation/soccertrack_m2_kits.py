"""Relit les maillots visibles dans l'extrait M2 après la classification SigLIP.

La palette vient de l'extrait M2, avant la comparaison aux labels GSR/MOT. Le
suivi (boîtes, instants et identifiants) reste celui de la chaîne de vision.
Assistance à l'implémentation : voir ATTRIBUTION.md.
"""
from __future__ import annotations

import argparse
from collections import Counter, defaultdict
import json
from pathlib import Path
from shutil import copytree
from tempfile import TemporaryDirectory

import cv2
import numpy as np

from football_analysis.metrics import detection_metrics, position_metrics, team_metrics, tracking_metrics
from football_analysis.static_export import _bundle_file, _read_json, _write_json, verify_bundle
from validation.soccertrack_calibration import SOURCE, require_sha256

ID = "soccertrack-m2"
VIDEO_SHA256 = "1a9601f515bf02c4cd5d18443526b342d153efe30ccf41550f0727eccaa843d9"
COLORS = {0: "#2051b3", 1: "#eeedf7"}


def jersey_signature(image, box):
    """Mesure les parts de chaque couleur sur la région centrale du torse.

    @responsable Bilel Khlif
    @date 2026-12-02
    @role Visualiseur — couleurs de maillots observées dans la vidéo M2
    """
    x, y, right, bottom = box
    width, height = right - x, bottom - y
    crop = image[max(0, round(y + .23 * height)):round(y + .57 * height),
                 max(0, round(x + .24 * width)):round(right - .24 * width)]
    if not crop.size:
        return None
    hue, saturation, value = cv2.cvtColor(crop, cv2.COLOR_BGR2HSV).reshape(-1, 3).T
    return (
        np.mean((saturation <= 110) & (value >= 140)),
        np.mean((hue >= 95) & (hue <= 134) & (saturation >= 165) & (value >= 100)),
        np.mean((hue > 21) & (hue < 46) & (saturation >= 110) & (value >= 110)),
        np.mean(((hue < 14) | (hue > 168)) & (saturation >= 120) & (value >= 125)),
        np.mean((hue > 105) & (hue < 155) & (value > 25) & (value < 105)),
    )


def classify_track(colors, positions, original_role):
    """Choisit un groupe ou s'abstient pour les couleurs non concluantes.

    @responsable Bilel Khlif
    @date 2026-12-02
    @role Visualiseur — vote robuste par trajectoire sur la palette M2
    """
    if len(colors) < 8 or len(positions) < 6:
        return original_role, None, False
    white, blue, yellow, red, navy = np.median(colors, axis=0)
    x, y = np.median(positions, axis=0)
    if abs(x) > 53.5 or abs(y) > 35.0:
        return original_role, None, True
    if yellow >= .25 and x < -28:
        return "goalkeeper", 0, False
    if red >= .25 and x > 28:
        return "goalkeeper", 1, False
    if navy >= .22 and blue < .20 and white < .30:
        return "referee", None, False
    if white >= max(.38, blue + .16):
        return "player", 1, False
    if blue >= max(.30, white + .12):
        return "player", 0, False
    return original_role, None, False


def read_jerseys(video, frames):
    """Associe les couleurs mesurées et les positions existantes aux trajectoires.

    @responsable Bilel Khlif
    @date 2026-12-02
    @role Visualiseur — lecture des maillots dans les images originales M2
    """
    require_sha256(video, VIDEO_SHA256)
    reader = cv2.VideoCapture(str(video))
    signatures, positions = defaultdict(list), defaultdict(list)
    index = -1
    try:
        for frame in frames:
            while index < frame["index"]:
                if not reader.grab():
                    raise ValueError(f"Vidéo tronquée à l'image {frame['index']}.")
                index += 1
            ok, image = reader.retrieve()
            if not ok:
                raise ValueError(f"Image illisible : {index}.")
            for obj in frame["objects"]:
                signature = jersey_signature(image, obj["box"])
                if signature is not None:
                    signatures[obj["id"]].append(signature)
                if obj["pitch"] is not None:
                    positions[obj["id"]].append(obj["pitch"])
    finally:
        reader.release()
    return signatures, positions


def apply_kits(source, output):
    """Écrit un nouvel export épinglé M2 sans modifier sa vidéo ni ses identités.

    @responsable Bilel Khlif
    @date 2026-12-02
    @role Visualiseur — export du contrôle de maillots
    """
    problems = verify_bundle(source)
    if problems:
        raise ValueError(problems[0])
    manifest = _read_json(source / "manifest.json")
    if manifest["id"] != ID or manifest["analysis"]["calibration"]["source"] != SOURCE:
        raise ValueError("Un export calibré de M2 est requis.")
    if output.exists():
        raise FileExistsError(output)
    storage = manifest["storage"]
    chunks = [(entry, _read_json(_bundle_file(source, entry["file"]))) for entry in storage["chunks"]]
    frames = [frame for _, chunk in chunks for frame in chunk["frames"]]
    tracks = _read_json(_bundle_file(source, storage["tracks"]["file"]))
    colors, positions = read_jerseys(_bundle_file(source, manifest["video"]["file"]), frames)
    decisions = {track["id"]: classify_track(colors[track["id"]], positions[track["id"]], track["role"])
                 for track in tracks["tracks"]}
    changes = Counter()
    for frame in frames:
        if frame["ball"] is not None:
            changes["ballMasked"] += 1
            frame["ball"] = None
        for obj in frame["objects"]:
            role, team, outside = decisions[obj["id"]]
            if obj.get("identity") == "uncertain":
                role, team = obj["role"], None
            changes["teamChanged"] += obj["team"] != team
            changes["roleChanged"] += obj["role"] != role
            obj.update(role=role, team=team, teamConfidence=None)
            if outside or (obj["pitch"] is not None and
                           (abs(obj["pitch"][0]) > 53.5 or abs(obj["pitch"][1]) > 35.0)):
                obj.update(pitch=None, pitchStatus="outside-pitch")
                changes["outsideMasked"] += 1
    for track in tracks["tracks"]:
        role, team, _ = decisions[track["id"]]
        track.update(role=role, team=team, teamConfidence=None)
        track.pop("teamVotes", None)
    for team in manifest["teams"]:
        team["color"] = COLORS[team["id"]]
        team["tracks"] = sum(track["team"] == team["id"] for track in tracks["tracks"])
    manifest["provenance"]["media"]["title"] = manifest["title"]
    manifest["limitations"] = [
        "Ballon masqué dans le suivi M2 : les détections n'ont pas de référence indépendante pour cet extrait.",
        *(note for note in manifest["limitations"] if not note.startswith("L'altitude du ballon")),
    ]
    manifest["metrics"].update(detection=detection_metrics(frames), tracking=tracking_metrics(frames),
                               teams=team_metrics(frames),
                               positions={**position_metrics(frames), "medianSpeed": None, "implausibleSpeedShare": None})
    manifest["provenance"]["kitReview"] = {
        "method": "Codex : du torse visible en HSV à la médiane par trajectoire, équipes blanche et bleue de M2.",
        "changes": dict(changes),
        "limits": "Une couleur ambiguë ne devient pas une équipe. Les positions hors limites sont masquées. "
                  "Aucun label de référence n'alimente cette correction.",
    }
    with TemporaryDirectory(dir=output.parent) as temporary:
        target = Path(temporary) / output.name
        copytree(source, target)
        for entry, document in [*chunks, (storage["tracks"], tracks)]:
            entry["sha256"], entry["bytes"] = _write_json(_bundle_file(target, entry["file"]), document)
        _write_json(target / "manifest.json", manifest)
        problems = verify_bundle(target)
        if problems:
            raise ValueError(problems[0])
        target.rename(output)
    return manifest["provenance"]["kitReview"]


def main():
    """Applique la revue de la palette à un export calibré de M2.

    @responsable Bilel Khlif
    @date 2026-12-02
    @role Visualiseur — commande de préparation hors ligne
    """
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    print(json.dumps(apply_kits(args.source, args.output), ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
