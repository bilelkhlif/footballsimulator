"""Contrôles de la revue de maillots sur le clip M2.

Assistance à l'implémentation : voir ATTRIBUTION.md (§4).
"""
import unittest

from validation.soccertrack_m2_kits import classify_track


class M2KitReviewTest(unittest.TestCase):
    """Préserve les abstentions et la cohérence des maillots sur une trajectoire.

    @responsable Bilel Khlif
    @date 2026-12-02
    @role Tests de l'export M2 — revue par couleurs
    """

    def test_clear_kits_and_uncertain_tracks(self):
        """Deux maillots clairs, un mélange et une trajectoire brève.

        @responsable Bilel Khlif
        @date 2026-12-02
        @role Tests de l'export M2 — séparation et abstention
        """
        position = [(0, 0)] * 8
        self.assertEqual(classify_track([(.7, .02, 0, 0, 0)] * 8, position, "player"), ("player", 1, False))
        self.assertEqual(classify_track([(.2, .55, 0, 0, 0)] * 8, position, "player"), ("player", 0, False))
        self.assertEqual(classify_track([(.4, .42, 0, 0, 0)] * 8, position, "player"), ("player", None, False))
        self.assertEqual(classify_track([(.7, .02, 0, 0, 0)] * 4, position, "player"), ("player", None, False))

    def test_official_and_outside_ground(self):
        """Une personne hors du terrain n'obtient ni équipe ni position jouable.

        @responsable Bilel Khlif
        @date 2026-12-02
        @role Tests de l'export M2 — séparation des rôles et masquage
        """
        dark = [(.15, .01, 0, 0, .4)] * 8
        self.assertEqual(classify_track(dark, [(3, 4)] * 8, "player"), ("referee", None, False))
        self.assertEqual(classify_track(dark, [(3, 36)] * 8, "player"), ("player", None, True))
        self.assertEqual(classify_track([(0, 0, .55, 0, 0)] * 8, [(-38, 2)] * 8, "player"),
                         ("goalkeeper", 0, False))
