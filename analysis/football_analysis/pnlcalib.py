"""Calibration du terrain par PnLCalib (points et lignes), contrôlée image par image sur les lignes visibles.

PnLCalib (M. Gutiérrez-Pérez et A. Agudo) n'est pas copié dans ce dépôt : son code (GPL-2.0 ou ultérieure,
compatible avec l'AGPL-3.0 de ce serveur) et ses poids SV_kp et SV_lines (CC BY 4.0) sont lus dans un dossier
local (--pnlcalib-dir). Les poids sont vérifiés par taille et SHA-256 (models.lock.json, « pnlcalib ») avant
tout chargement, puis chargés en mode restreint (weights_only=True). Ses dépendances shapely et lsq-ellipse
s'installent à part (analysis/README.md).

Chaque calibration est contrôlée sur l'image même (line_alignment.py) : les marquages projetés doivent
s'aligner sur les lignes visibles (MIN_ALIGNMENT), et aucune confusion connue (ligne médiane prise pour une
ligne de but, rond central pour un arc de réparation) ne doit s'aligner aussi bien. Sinon la calibration est
refusée : aucune position n'est donnée pour cette image plutôt qu'une position plausible mais fausse.

Banc du 29 novembre 2026 : docs/visualiseur/visualiseur-banc-calibration.md.
Assistance à l'implémentation : voir ATTRIBUTION.md (§4).
"""
from __future__ import annotations

import importlib
import subprocess
import sys
from pathlib import Path
from typing import Callable

import cv2
import numpy as np

from .calibration import CalibrationResult, failed
from .line_alignment import confusion_check
from .models import MODEL_LOCK, require_secure_torch, verify_file

#: Alignement minimal d'une image pour que sa calibration soit gardée. Sur l'image synthétique à vérité
#: connue, un décalage de 3 m obtient 0,49 et un décalage de 1 m 0,53 ; sur Samsunspor–Altınordu, les
#: 30 images calibrées par PnLCalib obtiennent toutes au moins 0,54 (banc du 29 novembre 2026). Les critères
#: d'une démonstration demandent en plus une médiane de 0,60.
MIN_ALIGNMENT = 0.50

#: Taille à laquelle l'alignement est mesuré : sa tolérance de 4 px est réglée pour 1280 × 720.
GATE_SIZE = (1280, 720)

#: Seuils de détection des points et des lignes de PnLCalib (valeurs de son inference.py).
KEYPOINT_THRESHOLD, LINE_THRESHOLD = 0.3434, 0.7867


def describe() -> dict:
    """Description des poids de PnLCalib pour la provenance d'une analyse.

    @responsable Bilel Khlif
    @date 2026-11-29
    @role Analyse vidéo — calibration PnLCalib (provenance)
    """
    lock = MODEL_LOCK["pnlcalib"]
    return {"method": "pnlcalib", "repository": lock["repository"], "commit": lock["commit"], "license": lock["license"],
            "weightsLicense": lock["weightsLicense"],
            "weights": {name: entry["sha256"] for name, entry in lock["weights"].items()}}


def verify_checkout(root: Path) -> None:
    """Vérifie que le code local correspond à la révision déclarée dans la provenance.

    @responsable Bilel Khlif
    @date 2026-11-29
    @role Analyse vidéo — provenance du code PnLCalib
    """
    try:
        head = subprocess.run(["git", "rev-parse", "HEAD"], cwd=root, capture_output=True, text=True,
                              timeout=10, check=True).stdout.strip()
        pinned = MODEL_LOCK["pnlcalib"]["commit"]
        if head != pinned:
            raise ValueError(f"Révision PnLCalib inattendue : {head}. Révision requise : {pinned}.")
        subprocess.run(["git", "diff", "--quiet", "HEAD", "--"], cwd=root, capture_output=True,
                       timeout=10, check=True)
    except (OSError, subprocess.SubprocessError) as error:
        raise ValueError("PnLCalib exige la copie Git épinglée, sans modification des fichiers du dépôt.") from error


class PnLCalibCalibrator:
    """Même interface que PitchCalibrator : calibrate(image) renvoie un CalibrationResult.

    @responsable Bilel Khlif
    @date 2026-11-29
    @role Analyse vidéo — calibration PnLCalib
    """

    def __init__(self, estimate: Callable[[np.ndarray], np.ndarray | None], min_alignment: float = MIN_ALIGNMENT):
        """Prépare le calibreur autour d'une fonction qui rend l'homographie image → terrain, ou None.

        La fonction est injectée : les tests contrôlent le filtre sans les poids ; load() construit la vraie.

        @responsable Bilel Khlif
        @date 2026-11-29
        @role Analyse vidéo — calibration PnLCalib
        """
        self.estimate = estimate
        self.min_alignment = min_alignment

    @classmethod
    def load(cls, root: Path, device: str) -> "PnLCalibCalibrator":
        """Vérifie les poids, charge les deux réseaux de PnLCalib et construit l'estimation.

        @responsable Bilel Khlif
        @date 2026-11-29
        @role Analyse vidéo — calibration PnLCalib (chargement)
        """
        root = Path(root).resolve()
        verify_checkout(root)
        require_secure_torch()
        import torch
        import torchvision.transforms as transforms
        import yaml

        weights = MODEL_LOCK["pnlcalib"]["weights"]
        for entry in weights.values():
            verify_file(root / entry["file"], entry)
        sys.path.insert(0, str(root))
        inference = importlib.import_module("inference")
        inference.device = device
        inference.transform2 = transforms.Resize((540, 960))
        networks = []
        for config, module, entry in (("hrnetv2_w48.yaml", "model.cls_hrnet", weights["keypoints"]),
                                      ("hrnetv2_w48_l.yaml", "model.cls_hrnet_l", weights["lines"])):
            cfg = yaml.safe_load((root / "config" / config).read_text(encoding="utf-8"))
            network = importlib.import_module(module).get_cls_net(cfg)
            network.load_state_dict(torch.load(root / entry["file"], map_location=device, weights_only=True))
            networks.append(network.to(device).eval())
        calib = importlib.import_module("utils.utils_calib")
        cameras: dict[tuple[int, int], object] = {}

        def estimate(frame: np.ndarray) -> np.ndarray | None:
            """Homographie image → terrain (m, origine au centre) d'une image, ou None.

            @responsable Bilel Khlif
            @date 2026-11-29
            @role Analyse vidéo — calibration PnLCalib (inférence)
            """
            size = (frame.shape[1], frame.shape[0])
            camera = cameras.setdefault(size, calib.FramebyFrameCalib(iwidth=size[0], iheight=size[1], denormalize=True))
            params = inference.inference(camera, frame, networks[0], networks[1], KEYPOINT_THRESHOLD, LINE_THRESHOLD, True)
            if params is None:
                return None
            pitch_to_image = inference.projection_from_cam_params(params)[:, [0, 1, 3]]
            try:
                return np.linalg.inv(pitch_to_image)
            except np.linalg.LinAlgError:
                return None

        return cls(estimate)

    def calibrate(self, frame: np.ndarray) -> CalibrationResult:
        """Calibre une image BGR, puis garde la calibration seulement si elle s'aligne sans ambiguïté.

        @responsable Bilel Khlif
        @date 2026-11-29
        @role Analyse vidéo — calibration PnLCalib (contrôle)
        """
        homography = self.estimate(frame)
        if homography is None:
            return _failed("pnlcalib-no-camera")
        return self._validate(frame, homography)

    def validate_stabilized(self, frame: np.ndarray, measured: CalibrationResult,
                            stabilized: CalibrationResult) -> CalibrationResult:
        """Vérifie la matrice affichée et revient à la mesure validée si le lissage dévie.

        @responsable Bilel Khlif
        @date 2026-11-29
        @role Analyse vidéo — contrôle de la calibration affichée
        """
        if not measured.ok or stabilized is measured:
            return measured
        checked = self._validate(frame, stabilized.image_to_pitch)
        if not checked.ok:
            return measured
        checked.measured_image_to_pitch = measured.image_to_pitch
        checked.measurement_rejected = stabilized.measurement_rejected
        return checked

    def _validate(self, frame: np.ndarray, homography: np.ndarray) -> CalibrationResult:
        """Mesure l'alignement de la matrice fournie sur l'image courante.

        @responsable Bilel Khlif
        @date 2026-11-29
        @role Analyse vidéo — calibration PnLCalib (contrôle)
        """
        height, width = frame.shape[:2]
        scale_x, scale_y = GATE_SIZE[0] / width, GATE_SIZE[1] / height
        small = frame if (width, height) == GATE_SIZE else cv2.resize(frame, GATE_SIZE, interpolation=cv2.INTER_AREA)
        to_full = np.diag([1.0 / scale_x, 1.0 / scale_y, 1.0])
        check = confusion_check(small, np.asarray(homography, dtype=float) @ to_full)
        if check["alignment"] is None:
            return _failed("lines-not-visible", check)
        if check["alignment"] < self.min_alignment:
            return _failed("lines-misaligned", check)
        if check["confused"]:
            return _failed("ambiguous-landmarks", check)
        error_px = float(check["medianDistancePx"]) / scale_x
        centre = np.array([[[width / 2.0, height / 2.0]], [[width / 2.0 + error_px, height / 2.0]]])
        ends = cv2.perspectiveTransform(centre, np.asarray(homography, dtype=float)).reshape(2, 2)
        return CalibrationResult(status="ok", keypoints=check["points"], inliers=int(round(check["points"] * check["precision"])),
                                 fit_error_px=error_px, fit_error_m=float(np.linalg.norm(ends[1] - ends[0])),
                                 image_to_pitch=np.asarray(homography, dtype=float), source="pnlcalib",
                                 alignment=float(check["alignment"]))


def _failed(reason: str, check: dict | None = None) -> CalibrationResult:
    """Refus d'une calibration de PnLCalib, avec sa cause et l'alignement mesuré.

    @responsable Bilel Khlif
    @date 2026-11-29
    @role Analyse vidéo — calibration PnLCalib (refus)
    """
    result = failed(reason, (check or {}).get("points", 0))
    result.source = "pnlcalib"
    result.alignment = None if not check or check.get("alignment") is None else float(check["alignment"])
    return result
