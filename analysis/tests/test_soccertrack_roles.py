"""Vérifie les seuils prudents de la recette de rôles M7.

Assistance à l'implémentation : voir ATTRIBUTION.md.
"""
import unittest

from validation.soccertrack_roles import supported_role


class SoccertrackRoleTest(unittest.TestCase):
    """Vérifie que les déclencheurs restent limités aux situations annoncées.

    @responsable Bilel Khlif
    @date 2026-12-01
    @role Tests des rôles observés pour SoccerTrack M7
    """

    def test_blue_or_white_jerseys_and_short_tracks_keep_the_original_role(self):
        """Préserve les joueurs de champ et s'abstient avec trop peu d'images.

        @responsable Bilel Khlif
        @date 2026-12-01
        @role Tests des rôles observés pour SoccerTrack M7
        """
        self.assertIsNone(supported_role([[.05, .6, 0, 0, .3]] * 9, [[7, 4]] * 9))
        self.assertIsNone(supported_role([[.6, .05, 0, 0, .3]] * 9, [[7, 4]] * 9))
        self.assertIsNone(supported_role([[.01, 0, .5, 0, 0]] * 3, [[-38, 2]] * 3))

    def test_keepers_and_officials_require_color_and_position_to_agree(self):
        """La couleur seule ne suffit pas à changer le rôle.

        @responsable Bilel Khlif
        @date 2026-12-01
        @role Tests des rôles observés pour SoccerTrack M7
        """
        red = [[.01, 0, .5, 0, 0]] * 9
        dark = [[.03, .06, 0, 0, .4]] * 9
        pink = [[.03, .06, .1, .4, .02]] * 9
        self.assertEqual(supported_role(red, [[-38, 2]] * 9), ("goalkeeper", 1))
        self.assertIsNone(supported_role(red, [[2, 2]] * 9))
        self.assertEqual(supported_role(dark, [[7, 4]] * 9), ("referee", None))
        self.assertIsNone(supported_role(dark, [[47, 4]] * 9))
        self.assertEqual(supported_role(pink, [[12, 33]] * 9), ("referee", None))
        self.assertIsNone(supported_role(pink, [[12, 10]] * 9))
