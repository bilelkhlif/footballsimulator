"""Compare la calibration publiée d'une démonstration à celle de PnLCalib, sur les mêmes images.

Pour chaque image échantillonnée (une par seconde par défaut), l'alignement des lignes et le contrôle des
confusions (validation/line_alignment.py) sont mesurés pour la calibration publiée (Roboflow Sports, 32 points)
et pour PnLCalib (points et lignes, HRNet), avec le temps de calcul et la mémoire GPU maximale.

PnLCalib n'est pas copié dans le dépôt : son code (GPL-2.0 ou ultérieure) et ses poids SV_kp et SV_lines
(CC BY 4.0) sont lus dans un dossier local, et les poids chargés en mode restreint (weights_only=True).
Ses dépendances absentes de l'environnement d'analyse (shapely, lsq-ellipse) peuvent être installées à part,
avec --deps. Voir docs/visualiseur/visualiseur-banc-calibration.md.

Usage : python -m validation.compare_calibration --pnlcalib <dossier PnLCalib> [--deps <dossier>]
        ../demo/matches/<id> […] [--every 1.0] [--out comparaison.json]
Assistance à l'implémentation : voir ATTRIBUTION.md (§4).
"""
from __future__ import annotations

import argparse
import hashlib
import importlib
import json
import sys
import time
from pathlib import Path

import cv2
import numpy as np

from validation.line_alignment import confusion_check, read_frame, sample_frames, summarise

#: Empreintes SHA-256 des poids de PnLCalib v1.0.0 utilisés par le banc (relevées le 29 novembre 2026).
PNLCALIB_WEIGHTS = {
    "SV_kp": "7ea78fa76aaf94976a8eca428d6e3c59697a93430cba1a4603e20284b61f5113",
    "SV_lines": "d72f4ed71734a2e3df9fa084f666e9b8adaef21bf69bac8952d6d3f970ff7455",
}


def sha256(path: Path) -> str:
    """Empreinte SHA-256 d'un fichier.

    @responsable Bilel Khlif
    @date 2026-11-29
    @role Validation de la calibration — intégrité des poids
    """
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(1 << 20), b""):
            digest.update(block)
    return digest.hexdigest()


class PnLCalib:
    """PnLCalib chargé depuis un dossier local : deux HRNet (points et lignes), puis optimisation par image.

    @responsable Bilel Khlif
    @date 2026-11-29
    @role Validation de la calibration — méthode candidate
    """

    def __init__(self, root: Path, width: int, height: int, device: str = "cuda:0"):
        """Vérifie les poids, puis charge les deux réseaux en mode restreint.

        @responsable Bilel Khlif
        @date 2026-11-29
        @role Validation de la calibration — méthode candidate
        """
        import torch
        import torchvision.transforms as transforms
        import yaml

        for name, expected in PNLCALIB_WEIGHTS.items():
            actual = sha256(root / name)
            if actual != expected:
                raise ValueError(f"Poids {name} inattendus : {actual}")
        sys.path.insert(0, str(root))
        self.module = importlib.import_module("inference")
        self.module.device = device
        self.module.transform2 = transforms.Resize((540, 960))
        hrnet = importlib.import_module("model.cls_hrnet")
        hrnet_lines = importlib.import_module("model.cls_hrnet_l")
        calib = importlib.import_module("utils.utils_calib")
        self.torch = torch
        self.models = []
        for config, factory, weights in (("hrnetv2_w48.yaml", hrnet.get_cls_net, "SV_kp"),
                                         ("hrnetv2_w48_l.yaml", hrnet_lines.get_cls_net, "SV_lines")):
            cfg = yaml.safe_load((root / "config" / config).read_text(encoding="utf-8"))
            model = factory(cfg)
            model.load_state_dict(torch.load(root / weights, map_location=device, weights_only=True))
            self.models.append(model.to(device).eval())
        self.camera = calib.FramebyFrameCalib(iwidth=width, iheight=height, denormalize=True)

    def homography(self, frame: np.ndarray) -> np.ndarray | None:
        """Homographie image → terrain (m, origine au centre) de l'image, ou None sans calibration.

        @responsable Bilel Khlif
        @date 2026-11-29
        @role Validation de la calibration — méthode candidate
        """
        params = self.module.inference(self.camera, frame, self.models[0], self.models[1],
                                       0.3434, 0.7867, True)
        if params is None:
            return None
        projection = self.module.projection_from_cam_params(params)
        pitch_to_image = projection[:, [0, 1, 3]]
        try:
            return np.linalg.inv(pitch_to_image)
        except np.linalg.LinAlgError:
            return None


def compare_bundle(bundle: Path, method: PnLCalib, every: float) -> dict:
    """Mesures des deux calibrations, image par image, et leurs bilans.

    @responsable Bilel Khlif
    @date 2026-11-29
    @role Validation de la calibration — comparaison sur une démonstration
    """
    video, frames, analysed = sample_frames(bundle, every)
    capture = cv2.VideoCapture(str(video))
    published, candidate, seconds = [], [], []
    method.torch.cuda.reset_peak_memory_stats()
    for frame in frames:
        image = read_frame(capture, frame["time"])
        if image is None:
            continue
        accepted = frame["status"] == "ok" and frame["homography"] is not None
        measure = confusion_check(image, np.array(frame["homography"]), frame["boxes"]) if accepted else {}
        published.append({"time": round(frame["time"], 3), "accepted": accepted, **measure})
        start = time.perf_counter()
        homography = method.homography(image)
        seconds.append(time.perf_counter() - start)
        measure = confusion_check(image, homography, frame["boxes"]) if homography is not None else {}
        candidate.append({"time": round(frame["time"], 3), "accepted": homography is not None, **measure,
                          "homography": None if homography is None else homography.round(6).tolist()})
    capture.release()
    return {"bundle": bundle.name, "published": summarise(published, analysed), "pnlcalib": summarise(candidate, analysed),
            "pnlcalibSecondsPerFrame": round(float(np.median(seconds)), 3) if seconds else None,
            "peakGpuMemoryMiB": round(method.torch.cuda.max_memory_allocated() / 2**20),
            "frames": {"published": published, "pnlcalib": candidate}}


def main() -> None:
    """Point d'entrée en ligne de commande.

    @responsable Bilel Khlif
    @date 2026-11-29
    @role Validation de la calibration — ligne de commande
    """
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("bundles", nargs="+", type=Path)
    parser.add_argument("--pnlcalib", type=Path, required=True)
    parser.add_argument("--deps", type=Path)
    parser.add_argument("--every", type=float, default=1.0)
    parser.add_argument("--out", type=Path)
    args = parser.parse_args()
    if args.deps:
        sys.path.insert(0, str(args.deps))
    results = []
    for bundle in args.bundles:
        method = PnLCalib(args.pnlcalib, 1280, 720)
        results.append(compare_bundle(bundle, method, args.every))
        row = results[-1]
        print(row["bundle"], "| publiée", json.dumps(row["published"], ensure_ascii=False), "| PnLCalib",
              json.dumps(row["pnlcalib"], ensure_ascii=False), f"| {row['pnlcalibSecondsPerFrame']} s/image",
              f"| {row['peakGpuMemoryMiB']} Mio", flush=True)
    if args.out:
        args.out.write_text(json.dumps(results, ensure_ascii=False, indent=1), encoding="utf-8")


if __name__ == "__main__":
    main()
