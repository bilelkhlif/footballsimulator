"""Indices de rôle et attribution prudente. Assistance : voir ATTRIBUTION.md (§4)."""
import unittest

from football_analysis.role_evidence import record_role_evidence, team_eligible


class RoleEvidenceTest(unittest.TestCase):
    """Un joueur peut sortir temporairement. Les images non étalonnées ne sont pas des preuves.

    @responsable Bilel Khlif
    @date 2026-11-29
    @role Tests — indices de rôle
    """

    def test_consistent_sightings_beyond_any_touchline_withhold_the_team(self):
        """La règle est symétrique et ne dépend ni de la couleur ni de l'emplacement de la caméra.

        @responsable Bilel Khlif
        @date 2026-11-29
        @role Tests — positions hors du terrain
        """
        cam = {"status": "ok", "source": "pnlcalib", "alignment": 0.76}
        for point in ([0, 36], [0, -36], [55, 0], [-55, 0]):
            with self.subTest(point=point):
                track = {"observations": 10}
                for _ in range(8):
                    record_role_evidence(track, {"pitch": point}, cam)
                self.assertFalse(team_eligible(track))
                record_role_evidence(track, {"pitch": [0, 0]}, cam)
                self.assertTrue(team_eligible(track))

    def test_insufficient_or_weak_evidence_does_not_change_team_eligibility(self):
        """Un doute de calibration ou une personne à moins d'un mètre des lignes ne suffit pas.

        @responsable Bilel Khlif
        @date 2026-11-29
        @role Tests — incertitude géométrique
        """
        track = {"observations": 12}
        reliable = {"status": "ok", "source": "pnlcalib", "alignment": 0.76}
        for _ in range(12):
            record_role_evidence(track, {"pitch": [0, 34.5]}, reliable)
            record_role_evidence(track, {"pitchStatus": "outside-pitch"}, {**reliable, "alignment": 0.51})
            record_role_evidence(track, {"pitchStatus": "outside-pitch"}, {**reliable, "source": "points"})
        self.assertNotIn("roleEvidence", track)
        self.assertTrue(team_eligible(track))
        for _ in range(8):
            record_role_evidence(track, {"pitchStatus": "outside-pitch"}, reliable)
        self.assertTrue(team_eligible(track))
