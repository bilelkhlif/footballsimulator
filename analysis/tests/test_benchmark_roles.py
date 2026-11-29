"""Tests des partitions et du refus conservateur du banc de rôles.

Assistance à l'implémentation : voir ATTRIBUTION.md.
"""
import csv
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

import numpy as np

from validation.benchmark_roles import FIELDS, metrics, read_annotations, selective_predictions, text_digest


class RoleBenchmarkTest(unittest.TestCase):
    """Invariants du banc sur des jeux de données réduits.

    @responsable Bilel Khlif
    @date 2026-11-29
    @role Tests de l'analyse vidéo — banc de rôles
    """

    def test_partition_is_checked_against_the_fixed_match_even_when_files_agree(self):
        """Une trajectoire finale recopiée dans l'apprentissage fait échouer le banc.

        @responsable Bilel Khlif
        @date 2026-11-29
        @role Tests de l'analyse vidéo — partitions
        """
        match = "samsunspor-fenerbahce-2025"
        row = {"match": match, "track": 1, "split": "train"}
        with TemporaryDirectory() as directory:
            path = Path(directory) / "review.csv"
            with path.open("w", newline="", encoding="utf-8") as handle:
                writer = csv.DictWriter(handle, FIELDS)
                writer.writeheader()
                writer.writerow({**row, "role": "player", "reviewer": "test"})
            with self.assertRaisesRegex(ValueError, "frozen match partition"):
                read_annotations(path, [row])
            with self.assertRaisesRegex(ValueError, "incorrect annotation partition"):
                read_annotations(path, [{**row, "split": "test"}])

    def test_abstention_preserves_an_assignment_and_gate_charges_player_rejection(self):
        """L'abstention et le rejet explicite ont des coûts différents.

        @responsable Bilel Khlif
        @date 2026-11-29
        @role Tests de l'analyse vidéo — abstention
        """
        guesses = selective_predictions(("player", "other", "referee"), np.array([
            [.2, .7, .1], [.55, .4, .05], [.62, .28, .1], [.61, .03, .36],
        ]))
        self.assertEqual(guesses, ["other", "unknown", "player", "player"])
        rows = [{"team": 0, "baseline": "player", "observations": n, "assignedObservations": n}
                for n in (9, 12, 21, 14)]
        report = metrics(rows, ["player", "other", "player", "unknown"], guesses, gate=True)
        self.assertEqual(report["nonPlayerTeamObservations"], 12)
        self.assertEqual(report["nonPlayerOutfieldTracks"], 1)
        self.assertEqual(report["rejectedPlayerTeamObservations"], 9)
        self.assertEqual(report["playerTeamObservations"], 30)
        self.assertEqual(report["rejectedPlayerTeamObservationRate"], .3)
        rows[1]["baseline"] = "goalkeeper"
        goalkeeper = metrics(rows, ["player", "goalkeeper", "player", "unknown"], guesses, gate=True)
        self.assertEqual(goalkeeper["nonPlayerTeamObservations"], 12)
        self.assertEqual(goalkeeper["nonPlayerOutfieldTracks"], 0)

    def test_evidence_digest_ignores_csv_line_endings_and_utf8_bom(self):
        """Les exports CSV Excel et les fins de ligne Git donnent la même empreinte textuelle.

        @responsable Bilel Khlif
        @date 2026-11-29
        @role Tests de l'analyse vidéo — reproductibilité
        """
        with TemporaryDirectory() as directory:
            path = Path(directory) / "review.csv"
            path.write_bytes(b"match,track\nmatch-a,1\n")
            baseline = text_digest(path)
            path.write_bytes(b"\xef\xbb\xbfmatch,track\r\nmatch-a,1\r\n")
            self.assertEqual(text_digest(path), baseline)
