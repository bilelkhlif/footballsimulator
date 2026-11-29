"""Mode « couleur » des équipes (teams.py) : couleur du maillot, trois groupes, arbitres mis à part.

Images synthétiques de maillots blanc, rayé noir et rouge, et cyan, sur pelouse : le cas de
Samsunspor–Altınordu, où SigLIP réunissait les deux équipes contre les arbitres. Ni GPU ni poids.

Assistance à l'implémentation : voir ATTRIBUTION.md (§4).
"""
import unittest

import numpy as np

from football_analysis.streaming_teams import FrozenTeamModel
from football_analysis.teams import OTHER, build_classifier, colour_features, split_teams


def shirt(kind: str, rng: np.random.Generator) -> np.ndarray:
    """Joueur de 60 × 24 pixels (BGR) sur pelouse : maillot blanc, rayé noir et rouge, ou cyan.

    @responsable Bilel Khlif
    @date 2026-11-29
    @role Tests — équipes (mode couleur)
    """
    image = np.empty((60, 24, 3), dtype=np.float32)
    image[:] = (60, 150, 60)  # pelouse
    torso = image[8:34, 5:19]
    if kind == "blanc":
        torso[:] = (235, 235, 235)
    elif kind == "cyan":
        torso[:] = (210, 190, 40)
    else:
        torso[:] = (25, 25, 25)
        torso[:, ::4] = (30, 30, 200)
    return np.clip(image + rng.normal(0, 4, image.shape), 0, 255).astype(np.uint8)


class ColourTeamsTest(unittest.TestCase):
    """Deux équipes de couleurs franches et des arbitres d'une troisième couleur.

    @responsable Bilel Khlif
    @date 2026-11-29
    @role Tests — équipes (mode couleur)
    """

    def test_features_separate_kits_and_ignore_grass(self):
        """Blanc, rayé et cyan donnent des couleurs distinctes ; la pelouse n'en fait pas partie.

        @responsable Bilel Khlif
        @date 2026-11-29
        @role Tests — équipes (mode couleur)
        """
        rng = np.random.default_rng(0)
        white, striped, cyan = (colour_features(shirt(kind, rng)[8:34, 5:19]) for kind in ("blanc", "rayé", "cyan"))
        self.assertGreater(white[0], 0.85)       # clarté médiane du blanc
        self.assertLess(striped[0], 0.35)        # rayé sombre
        self.assertGreater(np.linalg.norm(cyan - white), 0.1)
        whole = colour_features(shirt("blanc", rng))
        self.assertGreater(whole[0], 0.8, "la pelouse autour du joueur est retirée")

    def test_three_groups_with_referees_set_apart(self):
        """Trois groupes : les deux équipes, et le petit groupe cyan en « autres », sans contrôle des distances.

        @responsable Bilel Khlif
        @date 2026-11-29
        @role Tests — équipes (mode couleur)
        """
        rng = np.random.default_rng(1)
        kinds = ["blanc"] * 45 + ["rayé"] * 45 + ["cyan"] * 10
        features = np.stack([colour_features(shirt(kind, rng)[8:34, 5:19]) for kind in kinds])
        labels, centers = split_teams(features, features.astype(np.float64), seed=0, colour=True)
        self.assertEqual(centers.shape[0], 3)
        self.assertEqual(set(labels[90:].tolist()), {OTHER})
        self.assertEqual(len(set(labels[:45].tolist())), 1)
        self.assertEqual(len(set(labels[45:90].tolist())), 1)
        self.assertNotEqual(labels[0], labels[45])

    def test_frozen_model_in_colour_mode(self):
        """Le modèle figé apprend, prédit, et se recharge en mode couleur ; les arbitres n'ont pas d'équipe.

        @responsable Bilel Khlif
        @date 2026-11-29
        @role Tests — équipes (mode couleur)
        """
        rng = np.random.default_rng(2)
        crops = {track: [shirt(kind, rng) for _ in range(6)]
                 for track, kind in enumerate(["blanc"] * 7 + ["rayé"] * 7 + ["cyan"] * 2)}
        model = FrozenTeamModel("couleur", "cpu", seed=0, classifier_factory=build_classifier)
        assignments = model.fit(crops)
        self.assertTrue(model.ready)
        whites = {assignments[track].team for track in range(7)}
        stripes = {assignments[track].team for track in range(7, 14)}
        self.assertEqual(len(whites), 1)
        self.assertEqual(len(stripes), 1)
        self.assertNotEqual(whites, stripes)
        self.assertEqual({assignments[track].team for track in (14, 15)}, {None})
        predicted = model.predict({100: [shirt("rayé", rng)], 101: [shirt("cyan", rng)]})
        self.assertEqual(predicted[100], [next(iter(stripes))])
        self.assertEqual(predicted[101], [None])
        reloaded = FrozenTeamModel.load(model.dump(), classifier_factory=build_classifier, device="cpu")
        self.assertEqual(reloaded.predict({100: [shirt("blanc", rng)]})[100], [next(iter(whites))])


if __name__ == "__main__":
    unittest.main()
