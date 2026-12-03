"""Vérifie les constats tactiques sur les références MOT et GSR des deux extraits.

Les pieds MOT relient les identifiants de suivi aux coordonnées de référence
du fournisseur. Le garde de publication mesure signe, déplacement et écart sur la
même cohorte aux mêmes instants. Aucun de ces labels ne produit un constat.
Assistance à l'implémentation : voir ATTRIBUTION.md (§4).
"""
from __future__ import annotations

import argparse
from collections import Counter
import json
import math
from pathlib import Path
from statistics import median

from football_analysis.tactical_events import SAMPLE_S, _geometry, _quantile, build_tactical_report
from validation.score_reference_demo import compare_frame
from validation.soccertrack_reference_set import crosswalk, read_mot

MATCHES = {"soccertrack-m7": (0, "right", "left"), "soccertrack-m2": (100, "left", "right")}


def load_reference_frames(bundle, manifest, labels):
    """Joint les trajectoires de référence à l'index de source sans les réestimer.

    @responsable Bilel Khlif
    @date 2026-12-02
    @role Validation tactique — alignement indépendant des observations
    """
    match = manifest["id"]
    offset, *_ = MATCHES[match]
    frames = [frame for entry in manifest["storage"]["chunks"]
              for frame in json.loads((bundle / entry["file"]).read_text(encoding="utf-8"))["frames"]]
    gsr = json.loads((labels / f"{match}-annotations-gsr.json").read_text(encoding="utf-8"))["frames"]
    mot = read_mot(labels / f"{match}-annotations-mot.csv", {row["index"] + offset for row in frames})
    relative_mot = {index - offset: places for index, places in mot.items()}
    gsr = {str(index): gsr[str(index + offset)] for index in relative_mot}
    mapping, distances = crosswalk(relative_mot, gsr)
    evaluation = {}
    for frame in frames:
        index = frame["index"]
        source = {actor["id"]: actor for actor in gsr[str(index)]}
        expected = {"persons": [
            {**source[mapping[track]], "foot": foot}
            for track, foot in relative_mot[index].items()
        ]}
        matches = compare_frame(expected, frame, 32)
        pairs = {actual["id"]: reference for reference, actual in matches}
        evaluation[frame["time"]] = source, pairs
    return frames, evaluation, round(max(distances), 2)


def event_samples(frames, event):
    """Reprend l'échantillonnage temporel de la fenêtre signalée.

    @responsable Bilel Khlif
    @date 2026-12-02
    @role Validation tactique — mêmes instants avant et après
    """
    times = []
    for frame in frames:
        time = frame["time"]
        if event["start"] <= time <= event["end"] and (not times or time - times[-1] >= SAMPLE_S - 1e-6):
            times.append(time)
    if len(times) != event["metrics"]["samples"]:
        raise ValueError("Échantillons de contrôle désynchronisés.")
    return times


def independent_cohort(event, times, reference, side):
    """Exige une correspondance stable joueur par joueur et la même équipe.

    @responsable Bilel Khlif
    @date 2026-12-02
    @role Validation tactique — correspondance de la cohorte observée
    """
    edge = event["metrics"]["edgeSeconds"]
    beginning = [time for time in times if time - times[0] <= edge + 1e-6]
    ending = [time for time in times if times[-1] - time <= edge + 1e-6]
    ids, errors, before, after = [], [], [], []
    for actor in event["actors"]:
        matches = [reference[time][1][actor] for time in times if actor in reference[time][1]]
        common = Counter(row["id"] for row in matches).most_common(1)
        if not common or common[0][1] < .65 * len(times):
            return None
        player, count = common[0]
        if player in ids:
            return None
        cohort = [reference[time][0][player] for time in times]
        if any(record["role"] != "player" or record["team"] != side for record in cohort):
            return None
        ids.append(player)
        errors.append(count / len(times))
        before.append(tuple(map(median, zip(*(reference[time][0][player]["pitch"] for time in beginning)))))
        after.append(tuple(map(median, zip(*(reference[time][0][player]["pitch"] for time in ending)))))
    return before, after, min(errors)


def validate_event(event, frames, reference, side):
    """Confirme le sens et l'ordre de grandeur, ou écarte le constat.

    @responsable Bilel Khlif
    @date 2026-12-02
    @role Validation tactique — comparaison quantitative indépendante
    """
    times = event_samples(frames, event)
    details = independent_cohort(event, times, reference, side)
    if details is None:
        return {"verified": False, "reason": "correspondance de la cohorte insuffisante"}
    before, after, matched = details
    a, b = _geometry(before), _geometry(after)
    kind = event["kind"]
    provisional = event["metrics"]
    predicted = provisional["changeM"]
    errors = [math.dist(p, q) for pixels, labels in ((event["before"], before), (event["after"], after))
              for p, q in zip(pixels, labels)]
    point_p90 = _quantile(errors, .90)
    agreement = None
    if kind == "collective-shift":
        dx, dz = (b["centroid"][i] - a["centroid"][i] for i in range(2))
        ref_change = math.hypot(dx, dz)
        px, pz = (provisional["afterM"][i] - provisional["beforeM"][i] for i in range(2))
        agreement = (dx * px + dz * pz) / (ref_change * math.hypot(px, pz)) if ref_change else 0
        supporting = sum((p[0] - q[0]) * dx + (p[1] - q[1]) * dz >= 1.5 * ref_change
                         for p, q in zip(after, before))
        same = ref_change >= 3.5 and agreement >= .8 and supporting >= .7 * len(before)
    else:
        ref_change = b[kind] - a[kind]
        threshold = 2 if kind == "relative-spacing" else 4
        same = ref_change * predicted > 0 and abs(ref_change) >= threshold
    delta_error = abs(ref_change - predicted)
    verified = same and delta_error <= max(2.5, .35 * abs(predicted)) and point_p90 <= 3.8
    return {"verified": verified, "reason": None if verified else "écart de mesure ou de direction",
            "referenceChangeM": round(ref_change, 2), "absoluteChangeErrorM": round(delta_error, 2),
            "positionErrorP90M": round(point_p90, 2), "matchedActorMinShare": round(matched, 3),
            "directionCosine": round(agreement, 3) if agreement is not None else None}


def main():
    """Écrit la preuve complète et, sur demande, le rapport filtré de l'extrait.

    @responsable Bilel Khlif
    @date 2026-12-02
    @role Validation tactique — recette de publication reproductible
    """
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("bundle", type=Path)
    parser.add_argument("--labels", type=Path, required=True)
    parser.add_argument("--evidence", type=Path, required=True)
    parser.add_argument("--approved", type=Path)
    args = parser.parse_args()
    manifest = json.loads((args.bundle / "manifest.json").read_text(encoding="utf-8"))
    frames, reference, worst_distance = load_reference_frames(args.bundle, manifest, args.labels)
    report = build_tactical_report(iter(frames), duration=manifest["source"]["duration"])
    evidence = {"match": manifest["id"], "sourceFootCrosswalkWorstMedianPx": worst_distance, "candidates": []}
    _, *sides = MATCHES[manifest["id"]]
    approved = []
    for event in report["events"]:
        check = validate_event(event, frames, reference, sides[event["team"]])
        evidence["candidates"].append({"event": event["id"], "kind": event["kind"], "time": event["time"],
                                       "measuredChangeM": event["metrics"]["changeM"], **check})
        if check["verified"]:
            approved.append({**event, "validation": {key: check[key] for key in
                             ("verified", "referenceChangeM", "positionErrorP90M", "matchedActorMinShare")}})
    args.evidence.write_text(json.dumps(evidence, ensure_ascii=False, indent=2) + "\n",
                             encoding="utf-8", newline="\n")
    if args.approved is not None:
        report["events"] = approved
        args.approved.write_text(json.dumps(report, ensure_ascii=False, separators=(",", ":")) + "\n",
                                 encoding="utf-8", newline="\n")
    print(f"{manifest['id']}: {len(approved)}/{len(evidence['candidates'])} constats corroborés.")


if __name__ == "__main__":
    main()
