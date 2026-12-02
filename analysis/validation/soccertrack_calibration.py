"""Calibre un export réel SoccerTrack sans changer les observations du suivi.

Les paramètres de l'objectif et les repères manuels viennent de SoccerTrack v2.
Les boîtes, rôles, équipes, identifiants et instants restent ceux de l'analyse.
Les positions 3D sont des projections des pieds sur le plan du terrain.
Assistance à l'implémentation : voir ATTRIBUTION.md.
"""
from __future__ import annotations

import argparse
import ast
from dataclasses import dataclass
import json
import math
from pathlib import Path
import shutil
import tempfile

import cv2
import numpy as np
from scipy.interpolate import RBFInterpolator

from football_analysis.calibration import estimate_homography, foot_points, pitch_status
from football_analysis.metrics import calibration_metrics, position_metrics
from football_analysis.static_export import _bundle_file, _digest_file, _read_json, _write_json, verify_bundle

IMAGE_SIZE = (4096, 1080)
FPS = 25
FRAME_COUNT = 726
HALF_PITCH = np.array([52.5, 34.0])
SOURCE = "soccertrack-fixed"
VIDEO_SHA256 = "3f245b6cafcdd1c3f507f5c62639649933c9beb246b29f595aa96c986819cbfe"
KEYPOINTS_SHA256 = "1856d7906084f89f56bfa68b2e09eb45e20bff892c50f0ecb445e1509b6b4e28"
INTRINSICS_SHA256 = "1ad3071516e4993969512f0da57f81c7ddc1a2f5293cb1a4d37bc5f82f96977a"
GSR_SAMPLE_SHA256 = "a0bdbb057179ddd0554478d1097e67bf8779a55f01aa8a8bf8cb77283b621244"


@dataclass(frozen=True)
class CameraProfile:
    """Épinglage des données et du format d'un panorama de match.

    @responsable Bilel Khlif
    @date 2026-12-01
    @role Visualiseur — calibration propre à chaque caméra
    """

    keypoints_sha256: str
    intrinsics_sha256: str
    video_sha256: str
    image_size: tuple[int, int]
    fps: float
    frame_count: int


M7 = CameraProfile(KEYPOINTS_SHA256, INTRINSICS_SHA256, VIDEO_SHA256, IMAGE_SIZE, FPS, FRAME_COUNT)


def require_sha256(path: Path, expected: str) -> None:
    """Vérifie l'empreinte de la version et du match attendus.

    @responsable Bilel Khlif
    @date 2026-12-01
    @role Visualiseur — provenance de la calibration épinglée
    """
    if _digest_file(path)[0] != expected:
        raise ValueError(f"Empreinte différente du fichier SoccerTrack attendu : {path.name}")


def quantiles(errors: np.ndarray) -> dict:
    """Résume une distribution d'erreurs sans éliminer ses cas extrêmes.

    @responsable Bilel Khlif
    @date 2026-12-01
    @role Visualiseur — mesures de calibration
    """
    return dict(zip(("median", "p90", "p99", "max"), np.quantile(errors, (.5, .9, .99, 1)).round(3).tolist()))


class FixedCamera:
    """Modélise la caméra panoramique de ce match, avec et sans correction résiduelle.

    @responsable Bilel Khlif
    @date 2026-12-01
    @role Visualiseur — calibration hors ligne du match de référence
    """

    def __init__(self, keypoints: Path, intrinsics: Path, profile: CameraProfile = M7):
        """Ajuste sur 48 repères de cette caméra et réserve les 17 autres au contrôle.

        @responsable Bilel Khlif
        @date 2026-12-01
        @role Visualiseur — ajustement et comparaison de calibration
        """
        self.profile = profile
        require_sha256(keypoints, profile.keypoints_sha256)
        require_sha256(intrinsics, profile.intrinsics_sha256)
        with np.load(intrinsics, allow_pickle=False) as matrices:
            self.lens = matrices["K"]
            self.distortion = matrices["D"]
            self.rectified_lens = matrices["Knew"]
        self.inverse_rectified_lens = np.linalg.inv(self.rectified_lens)
        pairs = sorted((ast.literal_eval(label), raw) for label, raw in _read_json(keypoints).items())
        pitch = np.array([point for point, _ in pairs], dtype=np.float64) - HALF_PITCH
        raw = np.array([point for _, point in pairs], dtype=np.float64)
        rectified = self.rectify(raw)
        held_out = np.arange(len(pitch)) % 4 == 0
        training = ~held_out
        self.homography = estimate_homography(rectified[training], pitch[training], profile.image_size)
        if self.homography.image_to_pitch is None:
            raise ValueError(f"Ajustement refusé : {self.homography.reason}")
        self.inverse_homography = np.linalg.inv(self.homography.image_to_pitch)
        base = self.homography.project(rectified)
        self.residual = RBFInterpolator(base[training] / HALF_PITCH, (pitch - base)[training],
                                        smoothing=0.001, kernel="thin_plate_spline")
        self.report = {"fitLandmarks": int(training.sum()), "validationLandmarks": int(held_out.sum()),
                       "split": "Repères triés par (x, y). Indices multiples de 4 réservés à la validation.",
                       "lens": "Paramètres d'objectif SoccerTrack utilisés tels que publiés, ajustés avec tous les repères.",
                       "method": "Rectification fisheye, homographie, correction locale par plaque mince.",
                       "baseline": {}, "selected": {}, "selectedFit": {}}
        for name, method, mask in (("baseline", False, held_out), ("selected", True, held_out),
                                   ("selectedFit", True, training)):
            predicted = self.project(raw[mask], residual=method)
            predicted_raw = self.reproject(pitch[mask], residual=method)
            self.report[name] = {"pitchM": quantiles(np.linalg.norm(predicted - pitch[mask], axis=1)),
                                 "rawPx": quantiles(np.linalg.norm(predicted_raw - raw[mask], axis=1))}

    def rectify(self, raw: np.ndarray) -> np.ndarray:
        """Applique la correction de l'objectif aux coordonnées de la vidéo.

        @responsable Bilel Khlif
        @date 2026-12-01
        @role Visualiseur — rectification du panorama
        """
        return cv2.fisheye.undistortPoints(raw.astype(np.float64).reshape(-1, 1, 2), self.lens,
                                          self.distortion, P=self.rectified_lens).reshape(-1, 2)

    def project(self, raw: np.ndarray, *, residual: bool = True) -> np.ndarray:
        """Projette des pixels vidéo au sol, en mètres centrés.

        @responsable Bilel Khlif
        @date 2026-12-01
        @role Visualiseur — positions estimées du joueur
        """
        if raw.size == 0:
            return np.zeros((0, 2))
        base = self.homography.project(self.rectify(raw))
        return base + self.residual(base / HALF_PITCH) if residual else base

    def reproject(self, pitch: np.ndarray, *, residual: bool = True) -> np.ndarray:
        """Inverse la projection pour mesurer l'erreur sur les pixels de la vidéo originale.

        @responsable Bilel Khlif
        @date 2026-12-01
        @role Visualiseur — superposition indépendante des repères
        """
        if pitch.size == 0:
            return np.zeros((0, 2))
        guess = pitch.copy()
        if residual:
            for _ in range(50):
                correction = pitch - self.residual(guess / HALF_PITCH)
                if np.max(np.linalg.norm(correction - guess, axis=1)) < 0.001:
                    break
                guess = correction
            if np.max(np.linalg.norm(guess + self.residual(guess / HALF_PITCH) - pitch, axis=1)) > 0.005:
                raise ValueError("La projection inverse n'a pas convergé.")
        rectified = cv2.perspectiveTransform(guess.reshape(-1, 1, 2), self.inverse_homography)
        normalized = cv2.perspectiveTransform(rectified, self.inverse_rectified_lens)
        return cv2.fisheye.distortPoints(normalized, self.lens, self.distortion).reshape(-1, 2)


class FixedView:
    """Vérifie que les détails fixes autour du terrain restent au même endroit.

    @responsable Bilel Khlif
    @date 2026-12-01
    @role Visualiseur — rejet des images sans calibration vérifiée
    """

    def __init__(self, frame: np.ndarray):
        """Extrait des motifs texturés des bandes de décor, en dehors du jeu.

        @responsable Bilel Khlif
        @date 2026-12-01
        @role Visualiseur — références des contrôles de cadre
        """
        gray = self.grey(frame)
        self.patches = []
        for y in (20, 48, 216, 244):
            for x in range(80, 1000, 100):
                patch = gray[y - 10:y + 10, x - 12:x + 12]
                if np.std(patch) >= 14:
                    self.patches.append((x, y, patch))
        if len(self.patches) < 6:
            raise ValueError("Pas assez de motifs fixes pour vérifier le cadre.")

    @staticmethod
    def grey(frame: np.ndarray) -> np.ndarray:
        """Réduit l'image à un quart de sa résolution pour comparer le décor.

        @responsable Bilel Khlif
        @date 2026-12-01
        @role Visualiseur — contrôle du cadre panoramique
        """
        return cv2.cvtColor(cv2.resize(frame, (1024, 270), interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2GRAY)

    def accepts(self, frame: np.ndarray) -> bool:
        """Exige un vote des trois quarts des motifs à moins de quatre pixels d'origine.

        @responsable Bilel Khlif
        @date 2026-12-01
        @role Visualiseur — contrôle de déplacement ou de coupure
        """
        gray = self.grey(frame)
        matches = 0
        for x, y, ref in self.patches:
            search = gray[y - 14:y + 14, x - 16:x + 16]
            _, correlation, _, (dx, dy) = cv2.minMaxLoc(cv2.matchTemplate(search, ref, cv2.TM_CCOEFF_NORMED))
            matches += correlation >= 0.85 and abs(dx - 4) <= 1 and abs(dy - 4) <= 1
        return matches >= math.ceil(0.75 * len(self.patches))


def gsr_report(camera: FixedCamera, source: Path) -> dict:
    """Compare la projection des pieds aux positions indépendantes du fournisseur.

    @responsable Bilel Khlif
    @date 2026-12-01
    @role Visualiseur — contrôle externe de projection GSR, jamais utilisé pour l'ajustement
    """
    require_sha256(source, GSR_SAMPLE_SHA256)
    frames = _read_json(source)["frames"]
    entries = [obj for frame in frames.values() for obj in frame
               if obj["role"] in ("player", "goalkeeper") and obj["box"] and obj["pitch"]]
    xywh = np.array([obj["box"] for obj in entries], dtype=np.float64)
    feet = np.c_[xywh[:, 0] + xywh[:, 2] / 2, xywh[:, 1] + xywh[:, 3]]
    reference = np.array([obj["pitch"] for obj in entries], dtype=np.float64)
    return {"personObservations": len(entries), "frames": len(frames),
            "baselinePitchM": quantiles(np.linalg.norm(camera.project(feet, residual=False) - reference, axis=1)),
            "selectedPitchM": quantiles(np.linalg.norm(camera.project(feet) - reference, axis=1))}


def calibrate_frames(frames: list[dict], video: Path, camera: FixedCamera) -> dict:
    """Calibre les images vérifiables, vide les positions sur les autres.

    Le ballon garde sa boîte mesurée. Le passage par le plan du sol ne donne pas son altitude.

    @responsable Bilel Khlif
    @date 2026-12-01
    @role Visualiseur — export du suivi 3D et refus de calibration
    """
    profile = camera.profile
    require_sha256(video, profile.video_sha256)
    capture = cv2.VideoCapture(str(video))
    image_index = -1
    fixed_view = None
    rejected = []
    try:
        shape = (int(capture.get(cv2.CAP_PROP_FRAME_WIDTH)), int(capture.get(cv2.CAP_PROP_FRAME_HEIGHT)))
        if shape != profile.image_size or capture.get(cv2.CAP_PROP_FPS) != profile.fps \
                or int(capture.get(cv2.CAP_PROP_FRAME_COUNT)) != profile.frame_count:
            raise ValueError("Taille, cadence ou nombre d'images différent de la vidéo épinglée.")
        for frame in frames:
            index = frame["index"]
            if index <= image_index or index >= profile.frame_count or abs(frame["time"] - index / profile.fps) >= 0.001:
                raise ValueError(f"Indice ou horodatage incohérent : image {index}, temps {frame['time']}.")
            while image_index < index:
                if not capture.grab():
                    raise ValueError(f"Vidéo tronquée : image {index} indisponible.")
                image_index += 1
            readable, current = capture.retrieve()
            if not readable:
                raise ValueError(f"Image {index} illisible.")
            if fixed_view is None:
                if index != 0:
                    raise ValueError("L'analyse doit commencer à la première image de la vidéo.")
                fixed_view = FixedView(current)
            valid = not (frame["cut"] and index != 0) and fixed_view.accepts(current)
            if valid:
                summary = camera.report
                frame["calibration"] = {
                    "status": "ok", "source": SOURCE, "keypoints": summary["fitLandmarks"],
                    "inliers": camera.homography.inliers, "fitErrorPx": summary["selectedFit"]["rawPx"]["median"],
                    "fitErrorM": summary["selectedFit"]["pitchM"]["median"],
                    "holdoutErrorPx": summary["selected"]["rawPx"]["median"],
                    "holdoutErrorM": summary["selected"]["pitchM"]["median"],
                }
                objects = frame["objects"]
                projections = camera.project(foot_points(np.array([obj["box"] for obj in objects], dtype=float).reshape(-1, 4)))
                for obj, point in zip(objects, projections):
                    status = pitch_status(point) if np.isfinite(point).all() else "outside-pitch"
                    obj.update(pitch=point.round(2).tolist() if status == "ok" else None, pitchStatus=status)
            else:
                rejected.append(index)
                frame["calibration"] = {"status": "failed", "source": SOURCE, "keypoints": 0,
                                        "reason": "unverified-fixed-camera"}
                for obj in frame["objects"]:
                    obj.update(pitch=None, pitchStatus="no-calibration")
            for obj in frame["objects"]:
                obj.pop("distanceM", None)
            if frame["ball"] is not None:
                frame["ball"].update(pitch=None, pitchStatus="no-calibration")
    finally:
        capture.release()
    return {"analysedFrames": len(frames), "acceptedFrames": len(frames) - len(rejected),
            "rejectedFrames": len(rejected), "rejectedSourceIndices": rejected,
            "maxTimestampErrorMs": round(max(abs(frame["time"] - frame["index"] / profile.fps) for frame in frames) * 1000, 3)}


def export_calibration(source: Path, output: Path, camera: FixedCamera) -> dict:
    """Prépare un nouvel export vérifié, sans modifier l'analyse d'origine.

    @responsable Bilel Khlif
    @date 2026-12-01
    @role Visualiseur — réécriture des segments et de leurs empreintes
    """
    problems = verify_bundle(source)
    if problems:
        raise ValueError(problems[0])
    manifest = _read_json(source / "manifest.json")
    if manifest["provenance"]["analysis"]["sourceSha256"] != camera.profile.video_sha256:
        raise ValueError("L'analyse de départ n'a pas traité la vidéo épinglée.")
    if output.exists():
        raise ValueError(f"Le dossier de destination existe déjà : {output.name}")
    storage = manifest["storage"]
    chapters = [(entry, _read_json(_bundle_file(source, entry["file"]))) for entry in storage["chunks"]]
    frames = [frame for _, chunk in chapters for frame in chunk["frames"]]
    report = calibrate_frames(frames, _bundle_file(source, manifest["video"]["file"]), camera)
    manifest["analysis"]["calibration"] = {"source": SOURCE, "stabilized": False, "measurements": False}
    manifest["metrics"]["calibration"] = {**calibration_metrics(frames), "source": SOURCE,
                                         "p90HoldoutErrorPx": camera.report["selected"]["rawPx"]["p90"],
                                         "p90HoldoutErrorM": camera.report["selected"]["pitchM"]["p90"]}
    positions = position_metrics(frames)
    report["positionDiagnostics"] = positions
    manifest["metrics"]["positions"] = {**positions, "medianSpeed": None, "implausibleSpeedShare": None}
    manifest["limitations"] = [
        "Positions estimées par projection des pieds sur le plan du terrain, à partir des boîtes détectées.",
        "L'altitude du ballon n'est pas mesurée. Seule sa détection sur la vidéo est affichée.",
        "Vitesses, distances et possession ne sont pas affichées pour cet extrait de référence.",
        *(note for note in manifest["limitations"] if not note.startswith((
            "Stabilisation :", "Calibration automatique ", "Le ballon est placé ")) and "déplacements mesurés dépassent" not in note),
    ]
    manifest["provenance"]["calibration"] = {"source": SOURCE, "keypointsSha256": camera.profile.keypoints_sha256,
                                            "intrinsicsSha256": camera.profile.intrinsics_sha256, **camera.report, **report}
    output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=output.parent) as staging:
        bundle = Path(staging) / output.name
        bundle.mkdir()
        for entry in [manifest["video"], *manifest.get("files", {}).values()]:
            target = _bundle_file(bundle, entry["file"])
            target.parent.mkdir(exist_ok=True, parents=True)
            shutil.copyfile(_bundle_file(source, entry["file"]), target)
        entry = storage["tracks"]
        tracks = _read_json(_bundle_file(source, entry["file"]))
        for track in tracks["tracks"]:
            track.pop("distanceM", None)
        entry["sha256"], entry["bytes"] = _write_json(_bundle_file(bundle, entry["file"]), tracks)
        for entry, chunk in chapters:
            entry["sha256"], entry["bytes"] = _write_json(_bundle_file(bundle, entry["file"]), chunk)
        _write_json(bundle / "manifest.json", manifest)
        problems = verify_bundle(bundle)
        if problems:
            raise ValueError(problems[0])
        bundle.rename(output)
    return report


def main() -> None:
    """Exécute l'adaptateur de calibration ou produit une comparaison hors ligne.

    @responsable Bilel Khlif
    @date 2026-12-01
    @role Visualiseur — commande reproductible de publication
    """
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", nargs="?", type=Path, help="export statique natif de l'analyse CV")
    parser.add_argument("output", nargs="?", type=Path, help="nouveau dossier d'export calibré")
    parser.add_argument("--keypoints", required=True, type=Path)
    parser.add_argument("--intrinsics", required=True, type=Path)
    parser.add_argument("--profile", type=Path, help="format vidéo et SHA-256 de la caméra de l'extrait ; défaut : M7")
    parser.add_argument("--gsr", type=Path, help="référence indépendante M7 utilisée uniquement pour les mesures")
    parser.add_argument("--evidence", type=Path, help="fichier de mesures JSON à écrire en plus de stdout")
    args = parser.parse_args()
    if (args.source is None) != (args.output is None):
        parser.error("fournissez l'export source et sa destination, ou omettez les deux pour mesurer seulement")
    profile = M7
    if args.profile is not None:
        data = _read_json(args.profile)
        data["image_size"] = tuple(data["image_size"])
        profile = CameraProfile(**data)
    camera = FixedCamera(args.keypoints, args.intrinsics, profile)
    report = camera.report.copy()
    if args.gsr is not None:
        report["gsr"] = gsr_report(camera, args.gsr)
    if args.source is not None:
        report["video"] = export_calibration(args.source, args.output, camera)
    if args.evidence is not None:
        _write_json(args.evidence, report)
    print(json.dumps(report, ensure_ascii=False, indent=2, allow_nan=False))


if __name__ == "__main__":
    main()
