"""Lecture cohérente des preuves tactiques dans la base de suivi existante.

Ce lecteur ne participe ni à l'inférence ni à l'écriture des points de reprise.
L'empreinte de la chaîne d'analyse reste donc identique pour les reprises existantes.

Assistance à l'implémentation : voir ATTRIBUTION.md (§4).
"""
from __future__ import annotations

from contextlib import contextmanager
import math
from typing import Iterator

from .chunk_storage import ChunkStore


class TacticalChunkView(ChunkStore):
    """Réutilise le lecteur de segments avec un instantané SQLite par rapport.

    @responsable Bilel Khlif
    @date 2026-12-02
    @role Analyse vidéo — accès aux preuves tactiques sur une analyse longue
    """

    @contextmanager
    def read_snapshot(self) -> Iterator[None]:
        """Garde les métadonnées et les segments dans la même révision en lecture.

        @responsable Bilel Khlif
        @date 2026-12-02
        @role Analyse vidéo — cohérence des rapports avec les publications concurrentes
        """
        with self._connection:
            self._connection.execute("BEGIN")
            yield

    def tactical_report(self, manifest: dict) -> dict:
        """Mesure les images publiées en gardant au plus un segment décomprimé.

        Le manifeste doit être lu dans le même instantané, ou décrire une analyse terminée.

        @responsable Bilel Khlif
        @date 2026-12-02
        @role Analyse vidéo — calcul tactique séquentiel
        """
        from .tactical_events import build_tactical_report

        storage = manifest["storage"]
        available = storage["availableUntil"]
        duration = manifest.get("source", {}).get("duration")
        if not isinstance(duration, (int, float)) or not math.isfinite(duration):
            duration = available
        frames = (frame for _, _, _, chunk in self.iter_ready_chunks() for frame in chunk)
        report = build_tactical_report(frames, duration=max(duration, available))
        return {**report, "complete": manifest["complete"], "availableUntil": available,
                "revision": storage["revision"]}
