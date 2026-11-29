"""Calibration par PnLCalib (football_analysis/pnlcalib.py) : filtre sur les lignes visibles, traçabilité de la
méthode, stabilisation, reprise et réglages. L'estimation de PnLCalib est injectée : ni poids ni GPU.

Assistance à l'implémentation : voir ATTRIBUTION.md (§4).
"""
import tempfile
import unittest
from dataclasses import replace
from pathlib import Path

import cv2
import numpy as np

from football_analysis.calibration import HomographyStabilizer, calibration_from_record
from football_analysis.incremental_pipeline import analysis_signature, validate_options
from football_analysis.pipeline import AnalysisOptions
from football_analysis.pnlcalib import PnLCalibCalibrator, describe

try:
    from test_line_alignment import broadcast_view, drawn_pitch, shifted
except ImportError:  # lancé comme module du paquet tests
    from tests.test_line_alignment import broadcast_view, drawn_pitch, shifted


class PnLCalibGateTest(unittest.TestCase):
    """Une calibration n'est gardée que si elle s'aligne sur les lignes visibles, sans confusion.

    @responsable Bilel Khlif
    @date 2026-11-29
    @role Tests — calibration PnLCalib
    """

    @classmethod
    def setUpClass(cls):
        """Image synthétique de 1280 × 720 et sa vraie calibration.

        @responsable Bilel Khlif
        @date 2026-11-29
        @role Tests — calibration PnLCalib
        """
        cls.view = broadcast_view()
        cls.image = drawn_pitch(cls.view)
        cls.truth = np.linalg.inv(cls.view)

    def test_true_calibration_is_kept_and_traced(self):
        """La vraie calibration passe ; la méthode et l'alignement figurent dans l'enregistrement.

        @responsable Bilel Khlif
        @date 2026-11-29
        @role Tests — calibration PnLCalib
        """
        result = PnLCalibCalibrator(lambda frame: self.truth).calibrate(self.image)
        self.assertTrue(result.ok)
        self.assertEqual(result.source, "pnlcalib")
        self.assertGreater(result.alignment, 0.9)
        self.assertLess(result.fit_error_px, 2.0)
        record = result.to_dict()
        self.assertEqual(record["source"], "pnlcalib")
        self.assertGreater(record["alignment"], 0.9)
        self.assertIn("homography", record)

    def test_confused_or_missing_calibration_is_refused(self):
        """Ligne médiane prise pour la ligne de but, décalage de 3 m, ou aucune caméra : refus motivé.

        @responsable Bilel Khlif
        @date 2026-11-29
        @role Tests — calibration PnLCalib
        """
        confused = PnLCalibCalibrator(lambda frame: shifted(self.view, 52.5)).calibrate(self.image)
        self.assertFalse(confused.ok)
        self.assertIn(confused.reason, ("ambiguous-landmarks", "lines-misaligned"))
        self.assertEqual(confused.to_dict()["source"], "pnlcalib")
        off = PnLCalibCalibrator(lambda frame: shifted(self.view, 3.0)).calibrate(self.image)
        self.assertEqual(off.reason, "lines-misaligned")
        none = PnLCalibCalibrator(lambda frame: None).calibrate(self.image)
        self.assertEqual(none.reason, "pnlcalib-no-camera")
        self.assertNotIn("homography", none.to_dict())

    def test_full_hd_frame_is_checked_at_the_gate_size(self):
        """Une image en 1920 × 1080 est contrôlée comme en 1280 × 720, erreur rendue en pixels d'origine.

        @responsable Bilel Khlif
        @date 2026-11-29
        @role Tests — calibration PnLCalib
        """
        big = cv2.resize(self.image, (1920, 1080), interpolation=cv2.INTER_LINEAR)
        to_small = np.diag([1280 / 1920, 720 / 1080, 1.0])
        result = PnLCalibCalibrator(lambda frame: self.truth @ to_small).calibrate(big)
        self.assertTrue(result.ok)
        self.assertGreater(result.alignment, 0.8)

    def test_singular_measurement_is_refused_without_aborting_analysis(self):
        """Une matrice singulière ne doit pas lever une erreur de lecture du score.

        @responsable Bilel Khlif
        @date 2026-11-29
        @role Tests — calibration PnLCalib
        """
        result = PnLCalibCalibrator(lambda frame: np.zeros((3, 3))).calibrate(self.image)
        self.assertFalse(result.ok)
        self.assertEqual(result.reason, "lines-not-visible")

    def test_displayed_homography_is_checked_after_smoothing(self):
        """La validation de la mesure ne suffit pas si le filtre affiche une autre matrice.

        @responsable Bilel Khlif
        @date 2026-11-29
        @role Tests — vérification de la matrice affichée
        """
        calibrator = PnLCalibCalibrator(lambda frame: self.truth)
        measured = calibrator.calibrate(self.image)
        shifted_three_m = replace(measured, image_to_pitch=shifted(self.view, 3.0))
        self.assertIs(calibrator.validate_stabilized(self.image, measured, shifted_three_m), measured)
        shifted_one_m = replace(measured, image_to_pitch=shifted(self.view, 1.0))
        checked = calibrator.validate_stabilized(self.image, measured, shifted_one_m)
        self.assertLess(checked.alignment, measured.alignment)
        np.testing.assert_array_equal(calibration_from_record(checked.to_dict()).image_to_pitch, self.truth)

    def test_stabilizer_and_resume_keep_the_method(self):
        """La stabilisation et la reprise d'une analyse gardent la méthode et l'alignement.

        @responsable Bilel Khlif
        @date 2026-11-29
        @role Tests — calibration PnLCalib
        """
        calibrator = PnLCalibCalibrator(lambda frame: self.truth)
        stabilizer = HomographyStabilizer((1280, 720))
        first = stabilizer.update(self.image, calibrator.calibrate(self.image), new_shot=True)
        second = stabilizer.update(self.image, calibrator.calibrate(self.image), new_shot=False)
        for result in (first, second):
            self.assertEqual(result.source, "pnlcalib")
            self.assertGreater(result.alignment, 0.9)
        restored = calibration_from_record(second.to_dict())
        self.assertEqual((restored.source, round(restored.alignment, 3)), ("pnlcalib", round(second.alignment, 3)))


class PnLCalibOptionsTest(unittest.TestCase):
    """Réglages et provenance d'une analyse calibrée par PnLCalib.

    @responsable Bilel Khlif
    @date 2026-11-29
    @role Tests — calibration PnLCalib
    """

    def test_options_require_the_local_folder(self):
        """Méthode inconnue ou PnLCalib sans dossier : refusés avant toute analyse.

        @responsable Bilel Khlif
        @date 2026-11-29
        @role Tests — calibration PnLCalib
        """
        with self.assertRaises(ValueError):
            validate_options(AnalysisOptions(calibration_method="lignes"))
        with self.assertRaises(ValueError):
            validate_options(AnalysisOptions(calibration_method="pnlcalib"))
        with tempfile.TemporaryDirectory() as folder:
            validate_options(AnalysisOptions(calibration_method="pnlcalib", pnlcalib_dir=Path(folder)))

    def test_signature_names_the_method_and_its_weights(self):
        """La provenance distingue les deux méthodes et épingle les poids de PnLCalib, sans chemin local.

        @responsable Bilel Khlif
        @date 2026-11-29
        @role Tests — calibration PnLCalib
        """
        with tempfile.TemporaryDirectory() as folder:
            video = Path(folder) / "clip.mp4"
            video.write_bytes(b"video")
            points = analysis_signature(video, AnalysisOptions())
            lines = analysis_signature(video, AnalysisOptions(calibration_method="pnlcalib", pnlcalib_dir=Path(folder)))
        self.assertEqual(points["settings"]["calibration_method"], "points")
        self.assertEqual(lines["settings"]["calibration_method"], "pnlcalib")
        self.assertNotIn("pnlcalib_dir", lines["settings"])
        self.assertEqual(lines["weights"]["pnlcalib-keypoints"], describe()["weights"]["keypoints"])
        self.assertIn("pnlcalib", lines["implementation"])


if __name__ == "__main__":
    unittest.main()
