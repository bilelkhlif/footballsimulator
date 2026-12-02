"""Vérifie les refus de calibration du panorama et la préservation des observations.

Les images de ce test sont des tableaux générés. Assistance à l'implémentation : ATTRIBUTION.md.
"""
from pathlib import Path
import unittest
from unittest.mock import Mock, patch

import cv2
import numpy as np

from validation.soccertrack_calibration import M7, FixedView, calibrate_frames


class SoccerTrackCalibrationTest(unittest.TestCase):
    """Contrôles sans vidéo sous licence ni GPU.

    @responsable Bilel Khlif
    @date 2026-12-01
    @role Tests de l'export SoccerTrack
    """

    def test_static_view_rejects_shift_and_cut(self):
        """Les motifs du décor valident les images stables et refusent un déplacement.

        @responsable Bilel Khlif
        @date 2026-12-01
        @role Tests du contrôle de cadrage SoccerTrack
        """
        coarse = np.random.default_rng(24).integers(0, 256, (270, 1024, 3), dtype=np.uint8)
        frame = cv2.resize(coarse, (4096, 1080), interpolation=cv2.INTER_NEAREST)
        fixed = FixedView(frame)
        self.assertTrue(fixed.accepts(frame))
        self.assertFalse(fixed.accepts(np.roll(frame, 16, axis=1)))
        self.assertFalse(fixed.accepts(np.zeros_like(frame)))

    def test_detections_retained_and_positions_hidden_on_cut(self):
        """Garde les coordonnées 2D et retire les mesures héritées du premier export.

        @responsable Bilel Khlif
        @date 2026-12-01
        @role Tests de l'export SoccerTrack et du refus des images
        """
        capture = Mock()
        capture.get.side_effect = {cv2.CAP_PROP_FRAME_WIDTH: 4096, cv2.CAP_PROP_FRAME_HEIGHT: 1080,
                                   cv2.CAP_PROP_FPS: 25, cv2.CAP_PROP_FRAME_COUNT: 726}.__getitem__
        capture.grab.return_value = True
        capture.retrieve.return_value = True, np.zeros((4, 4, 3), np.uint8)
        camera = Mock()
        camera.profile = M7
        camera.report = {"fitLandmarks": 48, "selectedFit": {"rawPx": {"median": 0.2}, "pitchM": {"median": 0.01}},
                         "selected": {"rawPx": {"median": 5.6}, "pitchM": {"median": 0.4}}}
        camera.homography.inliers = 48
        camera.project.return_value = np.array([[8.5, 20.25]])
        detection = {"id": 21, "role": "player", "team": 1, "box": [500, 270, 510, 298], "distanceM": 8}
        ball = {"box": [860, 377, 862, 381], "pitch": [8.0, 1.0], "pitchStatus": "ok"}
        frames = [{"index": i, "time": i / 25, "cut": True, "objects": [dict(detection)], "ball": dict(ball)}
                  for i in (0, 2)]
        with patch("validation.soccertrack_calibration.require_sha256"), \
                patch("validation.soccertrack_calibration.cv2.VideoCapture", return_value=capture), \
                patch("validation.soccertrack_calibration.FixedView") as view:
            view.return_value.accepts.return_value = True
            report = calibrate_frames(frames, Path("match.mp4"), camera)
        self.assertEqual(report["acceptedFrames"], 1)
        self.assertEqual(report["rejectedSourceIndices"], [2])
        self.assertEqual(frames[0]["objects"][0]["pitch"], [8.5, 20.25])
        self.assertEqual(frames[1]["calibration"]["status"], "failed")
        self.assertEqual(frames[1]["objects"][0]["pitchStatus"], "no-calibration")
        self.assertIsNone(frames[1]["objects"][0]["pitch"])
        for frame in frames:
            person = frame["objects"][0]
            self.assertEqual((person["id"], person["role"], person["team"]), (21, "player", 1))
            self.assertEqual(person["box"], detection["box"])
            self.assertNotIn("distanceM", person)
            self.assertEqual(frame["ball"]["box"], ball["box"])
            self.assertIsNone(frame["ball"]["pitch"])
        capture.release.assert_called_once()


if __name__ == "__main__":
    unittest.main()
