"""Garde-fous et mesures de la chronologie tactique.

Assistance à l'implémentation : voir ATTRIBUTION.md (§4).
"""
import unittest
from unittest.mock import patch

from football_analysis.tactical_events import build_tactical_report


def sequence(*, offset=0, shot=0, axis=None, players=8):
    """Génère un flux de positions contrôlées pour tester une seule mesure.

    @responsable Bilel Khlif
    @date 2026-12-02
    @role Tests tactiques — positions et instants de recette
    """
    for index in range(21):
        time = index * .16
        objects = []
        for track in range(players):
            base = (track - (players - 1) / 2) * 4
            if axis == "width":
                x, z = (-1) ** track * 9, base * (1 + time / 4)
            elif axis == "depth":
                x, z = base * (1 + time / 4), (-1) ** track * 9
            else:
                x, z = base + time * 3, (-1) ** track * 5
            objects.append({"id": track + 1, "team": 0, "role": "player",
                            "pitchStatus": "ok", "pitch": [x, z]})
        yield {"time": round(offset + time, 4), "shot": shot, "cut": index == 0, "objects": objects,
               "calibration": {"status": "ok", "holdoutErrorM": .6}}


class TacticalEventsTest(unittest.TestCase):
    """Tests de mesures et de l'absence de mesure hors couverture.

    @responsable Bilel Khlif
    @date 2026-12-02
    @role Tests tactiques — trajectoires, contexte et taille bornée
    """

    def test_collective_shift_has_ordered_positions_and_no_ball_claim(self):
        """Suit les mêmes identifiants du début à la fin du mouvement.

        @responsable Bilel Khlif
        @date 2026-12-02
        @role Tests tactiques — direction et preuves disponibles
        """
        report = build_tactical_report(sequence(), duration=3.3)
        self.assertEqual((report["format"], report["version"]), ("football-tactical-events", 1))
        finding, = report["events"]
        self.assertEqual((finding["start"], finding["time"], finding["end"]), (0.0, 1.6, 3.2))
        self.assertEqual(finding["kind"], "collective-shift")
        self.assertEqual(finding["actors"], list(range(1, 9)))
        self.assertEqual(finding["metrics"]["changeM"], 7.68)
        for a, b in zip(finding["before"], finding["after"]):
            self.assertAlmostEqual(b[0] - a[0], 7.68)
            self.assertEqual(a[1], b[1])
        self.assertEqual(finding["reliability"], "estimated")
        self.assertTrue({"ball", "speed", "possession"}.isdisjoint(finding))

    def test_distinguishes_width_and_depth(self):
        """Vérifie les deux axes et une équipe qui s'élargit sans se déplacer.

        @responsable Bilel Khlif
        @date 2026-12-02
        @role Tests tactiques — évolution de forme
        """
        for axis in ("width", "depth"):
            with self.subTest(axis=axis):
                finding, = build_tactical_report(sequence(axis=axis), duration=3.3)["events"]
                self.assertEqual(finding["kind"], axis)
                self.assertGreater(finding["metrics"]["changeM"], 6.5)

    def test_rejects_discontinuous_unreliable_or_incomplete_windows(self):
        """Refuse les coupures, trous et calibrations sans preuve.

        @responsable Bilel Khlif
        @date 2026-12-02
        @role Tests tactiques — garde-fous temporels
        """
        for violation in ("cut", "shot", "holdout", "gap", "missing", "weak", "duplicated"):
            with self.subTest(violation=violation):
                frames = list(sequence(players=6))
                if violation == "cut":
                    frames[10]["cut"] = True
                elif violation == "shot":
                    for frame in frames[10:]:
                        frame["shot"] = 1
                elif violation == "holdout":
                    frames[10]["calibration"]["holdoutErrorM"] = 2.6
                elif violation == "gap":
                    del frames[9:12]
                elif violation == "missing":
                    del frames[10]["calibration"]["holdoutErrorM"]
                elif violation == "weak":
                    frames[10]["objects"][-1]["identity"] = "uncertain"
                else:
                    frames[10]["objects"].append(frames[10]["objects"][0])
                self.assertEqual(build_tactical_report(iter(frames), duration=3.3)["events"], [])

    def test_limit_preserves_chronological_order_for_a_stream(self):
        """Traverse plusieurs segments et conserve un nombre borné de constats.

        @responsable Bilel Khlif
        @date 2026-12-02
        @role Tests tactiques — segments et mémoire bornée
        """
        frames = (frame for shot in range(20) for frame in sequence(offset=shot * 4, shot=shot))
        with patch("football_analysis.tactical_events.MAX_EVENTS", 4):
            events = build_tactical_report(frames, duration=80)["events"]
        self.assertEqual(len(events), 4)
        self.assertEqual([event["time"] for event in events], sorted(event["time"] for event in events))
        self.assertTrue(all(event["start"] % 4 == 0 for event in events))
