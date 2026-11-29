"""Compare les équipes sur les mêmes images avec et sans la règle hors terrain.

Depuis analysis/ : python -m validation.compare_role_evidence <analyse.sqlite> <vidéo> <annotations.json>
L'analyse doit contenir le journal brut PnLCalib. Les rôles visuels sont étiquetés avant leur comparaison
aux sorties du modèle. Le script écrit ses bases de relecture dans un dossier temporaire séparé.
Assistance à l'implémentation : voir ATTRIBUTION.md (§4).
"""
from __future__ import annotations

import argparse
import json
import tempfile
import time
from dataclasses import replace
from pathlib import Path

from football_analysis.chunk_storage import ChunkStore
from football_analysis.incremental_pipeline import analysis_signature, classify_chunks
from football_analysis.models import sha256
from football_analysis.pipeline import AnalysisOptions, ResourceMeter
from football_analysis.role_evidence import team_eligible


def measure(store: ChunkStore, labels: dict, vetoes: list[int], elapsed: float) -> dict:
    """Compte les erreurs sur les trajectoires stables et vérifie aussi chaque observation.

    @responsable Bilel Khlif
    @date 2026-11-29
    @role Validation des équipes — comparaison aux rôles annotés
    """
    teams = {track["id"]: track.get("team") for track in store.iter_tracks()}
    white, striped = set(labels["white"]), set(labels["striped"])
    players = white | striped
    labelled = {track for key in ("white", "striped", "staff", "referee", "goalkeeper", "mixed") for track in labels[key]}
    available = labelled & teams.keys()
    if available != labelled:
        raise ValueError(f"Trajectoires annotées absentes : {sorted(labelled - available)}")
    white_team = max((0, 1), key=lambda team: sum(teams[track] == team for track in white)
                     + sum(teams[track] == 1 - team for track in striped))
    unknown = sum(teams[track] is None for track in players)
    wrong = sum(teams[track] == 1 - white_team for track in white) + sum(teams[track] == white_team for track in striped)
    observations = assigned = 0
    contamination = set()
    prohibited = set(labels["staff"]) | set(labels["referee"])
    for frames in store.iter_ready():
        for frame in frames:
            for obj in frame["objects"]:
                if obj["id"] in players:
                    observations += 1
                    assigned += obj["team"] is not None
                if obj["id"] in prohibited and obj["team"] is not None:
                    contamination.add(obj["id"])
    return {"outfieldTracks": len(players), "correct": len(players) - unknown - wrong, "wrong": wrong,
            "unknown": unknown, "mixedOrUncertainTracks": len(labels["mixed"]), "annotatedTracks": len(labelled),
            "assignedObservations": assigned, "outfieldObservations": observations,
            "outfieldCoverage": assigned / observations if observations else None,
            "nonPlayersWithTeam": sorted(contamination), "withheldTracks": vetoes,
            "withheldAnnotatedNonStaff": sorted((set(vetoes) & labelled) - set(labels["staff"])),
            "classificationSeconds": round(elapsed, 2)}


def compare(database: Path, video: Path, labels: dict) -> dict:
    """Réutilise le détecteur, le suivi et la calibration figés. Seul le vote des équipes change.

    @responsable Bilel Khlif
    @date 2026-11-29
    @role Validation des équipes — relecture isolée
    """
    options = AnalysisOptions(team_backbone="couleur", calibration_method="pnlcalib", device="cpu")
    results = {}
    if not database.is_file():
        raise ValueError(f"Journal brut absent : {database}")
    source_hash = sha256(video)
    with ChunkStore(database) as source, tempfile.TemporaryDirectory(prefix="football-votes-") as temp:
        signature = source.signature()
        if not signature or signature.get("sourceSha256") != source_hash:
            raise ValueError("La vidéo ne correspond pas à la source du journal brut.")
        if signature.get("settings", {}).get("calibration_method") != "pnlcalib" or not source.state("detection_done"):
            raise ValueError("Le journal doit contenir une détection PnLCalib terminée.")
        for enabled in (False, True):
            variant = replace(options, reject_touchline_teams=enabled)
            with ChunkStore(Path(temp) / f"teams-{enabled}.sqlite", source.header(), analysis_signature(video, variant)) as store:
                for chunk in source.iter_raw():
                    store.commit_raw(chunk["seq"], chunk["frames"], chunk["replay"], chunk["checkpoint"])
                store.save_state(timing=source.state("timing"))
                vetoes = [t["id"] for t in store.iter_tracks() if not team_eligible(store.track(t["id"]))] if enabled else []
                start = time.perf_counter()
                classify_chunks(video, store, variant, "cpu", ResourceMeter("cpu"), lambda *_: None)
                results["withBoundaryEvidence" if enabled else "baseline"] = measure(store, labels, vetoes, time.perf_counter() - start)
    return {"sourceSha256": source_hash, "replays": results}


def main() -> None:
    """Écrit les résultats numériques sur la sortie standard.

    @responsable Bilel Khlif
    @date 2026-11-29
    @role Validation des équipes — ligne de commande
    """
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("database", type=Path)
    parser.add_argument("video", type=Path)
    parser.add_argument("labels", type=Path)
    args = parser.parse_args()
    labels = json.loads(args.labels.read_text(encoding="utf-8"))
    print(json.dumps(compare(args.database, args.video, labels), ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
