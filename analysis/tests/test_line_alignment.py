"""Alignement des lignes du terrain (validation/line_alignment.py) : la mesure distingue une calibration
juste d'une calibration décalée ou qui confond deux repères, sur une image synthétique.

Assistance à l'implémentation : voir ATTRIBUTION.md (§4).
"""
import unittest

import cv2
import numpy as np

from validation.line_alignment import alignment, confusion_check, pitch_line_points, project, summarise


def broadcast_view() -> np.ndarray:
    """Homographie terrain → image d'une vue de tribune : la moitié centrale du terrain en trapèze.

    @responsable Bilel Khlif
    @date 2026-11-29
    @role Tests — alignement des lignes
    """
    pitch = np.float32([[-30, -34], [30, -34], [30, 34], [-30, 34]])
    image = np.float32([[60, 690], [1220, 690], [930, 170], [350, 170]])
    return cv2.getPerspectiveTransform(pitch, image)


def drawn_pitch(pitch_to_image: np.ndarray) -> np.ndarray:
    """Pelouse verte de 1280 × 720 avec les marquages tracés en blanc par la vraie calibration.

    @responsable Bilel Khlif
    @date 2026-11-29
    @role Tests — alignement des lignes
    """
    image = np.full((720, 1280, 3), (40, 140, 40), dtype=np.uint8)
    points = project(pitch_line_points(0.05), pitch_to_image)
    for x, y in points[np.isfinite(points).all(axis=1)]:
        if 0 <= x < 1280 and 0 <= y < 720:
            cv2.circle(image, (int(round(x)), int(round(y))), 1, (235, 235, 235), -1)
    return image


def shifted(pitch_to_image: np.ndarray, dx: float) -> np.ndarray:
    """Calibration image → terrain décalée de dx mètres le long du terrain.

    @responsable Bilel Khlif
    @date 2026-11-29
    @role Tests — alignement des lignes
    """
    move = np.array([[1, 0, dx], [0, 1, 0], [0, 0, 1]], dtype=float)
    return move @ np.linalg.inv(pitch_to_image)


class LineAlignmentTest(unittest.TestCase):
    """La vraie calibration s'aligne ; une calibration décalée ou confondue ne s'aligne pas.

    @responsable Bilel Khlif
    @date 2026-11-29
    @role Tests — alignement des lignes
    """

    @classmethod
    def setUpClass(cls):
        """Image synthétique commune aux tests.

        @responsable Bilel Khlif
        @date 2026-11-29
        @role Tests — alignement des lignes
        """
        cls.view = broadcast_view()
        cls.image = drawn_pitch(cls.view)

    def test_true_calibration_is_aligned(self):
        """La calibration qui a tracé les lignes : précision et rappel élevés.

        @responsable Bilel Khlif
        @date 2026-11-29
        @role Tests — alignement des lignes
        """
        result = alignment(self.image, np.linalg.inv(self.view))
        self.assertGreater(result["points"], 1000)
        self.assertGreater(result["precision"], 0.95)
        self.assertGreater(result["recall"], 0.90)

    def test_shifted_or_confused_calibration_is_poorly_aligned(self):
        """Décalage de 1 m ou 3 m, ou ligne médiane prise pour la ligne de but (52,5 m) : alignement bas,
        alors que la précision seule note la confusion plus haut qu'un décalage de 1 m.

        @responsable Bilel Khlif
        @date 2026-11-29
        @role Tests — alignement des lignes
        """
        for dx in (1.0, 3.0, 52.5):
            with self.subTest(dx=dx):
                self.assertLess(alignment(self.image, shifted(self.view, dx))["alignment"], 0.60)
        self.assertGreater(alignment(self.image, shifted(self.view, 52.5))["precision"],
                           alignment(self.image, shifted(self.view, 1.0))["precision"])

    def test_confusions_are_detected(self):
        """La calibration juste devance nettement ses confusions ; une calibration confondue est jugée fausse.

        @responsable Bilel Khlif
        @date 2026-11-29
        @role Tests — alignement des lignes
        """
        true = confusion_check(self.image, np.linalg.inv(self.view))
        self.assertFalse(true["confused"])
        self.assertGreater(true["alignment"] - true["bestConfusion"], 0.30)
        for dx in (52.5, -41.5):
            with self.subTest(dx=dx):
                self.assertTrue(confusion_check(self.image, shifted(self.view, dx))["confused"])

    def test_players_are_excluded_and_few_points_are_not_scored(self):
        """Une boîte de joueur retire ses points ; une calibration qui sort presque tout de l'image n'est pas notée.

        @responsable Bilel Khlif
        @date 2026-11-29
        @role Tests — alignement des lignes
        """
        whole = alignment(self.image, np.linalg.inv(self.view))
        boxed = alignment(self.image, np.linalg.inv(self.view), [[0, 0, 1280, 500]])
        self.assertLess(boxed["points"], whole["points"])
        far = alignment(self.image, shifted(self.view, 400.0))
        self.assertIsNone(far["precision"])

    def test_summary_follows_the_criteria(self):
        """Bilan : médiane des images acceptées, part acceptée, part des acceptées sous 0,30.

        @responsable Bilel Khlif
        @date 2026-11-29
        @role Tests — alignement des lignes
        """
        rows = [{"accepted": True, "precision": 0.8, "recall": 0.7, "alignment": 0.75, "confused": False},
                {"accepted": True, "precision": 0.6, "recall": 0.3, "alignment": 0.4, "confused": True},
                {"accepted": True, "precision": 0.9, "recall": 0.8, "alignment": 0.85, "confused": False},
                {"accepted": False}]
        summary = summarise(rows, analysed=40)
        self.assertEqual(summary["acceptedShare"], 0.75)
        self.assertEqual(summary["medianAlignment"], 0.75)
        self.assertEqual(summary["falseAcceptedShare"], 0.333)


if __name__ == "__main__":
    unittest.main()
