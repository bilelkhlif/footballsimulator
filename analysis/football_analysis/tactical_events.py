"""Mesures tactiques estimées à partir du suivi calibré des joueurs.

Le calcul lit un flux d'images. Une fenêtre glissante bornée, des cohortes
identiques avant et après et des seuils en mètres limitent les mesures fragiles.
Ni ballon, ni possession, ni intention du joueur ne sont déduits.
Assistance à l'implémentation : voir ATTRIBUTION.md (§4).
"""
from __future__ import annotations

from collections import defaultdict, deque
from dataclasses import dataclass
import heapq
import math
from statistics import median
from typing import Iterable

from .contract import PITCH

FORMAT = "football-tactical-events"
VERSION = 1
MAX_EVENTS = 256
WINDOW_S = 3.2
EDGE_S = .64
SAMPLE_S = .12
STEP_S = .8
PAUSE_BETWEEN_S = .64
MAX_GAP_S = .32
MIN_PLAYERS = 6
MAX_TEAM_PLAYERS = 12
MIN_COVERAGE = .8
MAX_HOLDOUT_M = 2.5
MAX_OBSERVATIONS = 96

Point = tuple[float, float]


@dataclass(frozen=True)
class Sample:
    """Image horodatée avec positions utilisables et identités à écarter.

    @responsable Bilel Khlif
    @date 2026-12-02
    @role Analyse tactique — état d'une image
    """

    time: float
    players: dict[int, tuple[int, Point]]
    excluded: set[int]


def _finite(value) -> bool:
    """Reconnaît un nombre JSON utilisable, booléens exclus.

    @responsable Bilel Khlif
    @date 2026-12-02
    @role Analyse tactique — contrôle des mesures
    """
    return type(value) in (float, int) and math.isfinite(value)


def _sample(frame: dict, time: float) -> Sample:
    """Garde les joueurs de champ identifiés, calibrés et dans le gabarit du terrain.

    @responsable Bilel Khlif
    @date 2026-12-02
    @role Analyse tactique — contrôle des personnes suivies
    """
    players = {}
    seen = set()
    excluded = set()
    for player in frame["objects"]:
        if not isinstance(player, dict):
            continue
        track = player.get("id")
        if type(track) is not int or track < 0:
            continue
        team, point = player.get("team"), player.get("pitch")
        if track in seen or player.get("identity") == "uncertain":
            excluded.add(track)
        seen.add(track)
        if track in excluded or player.get("role") != "player" or type(team) is not int or team not in (0, 1):
            continue
        if player.get("pitchStatus") != "ok" or not isinstance(point, (list, tuple)) or len(point) != 2:
            continue
        x, z = point
        if (_finite(x) and _finite(z)
                and abs(x) <= PITCH["length"] / 2 and abs(z) <= PITCH["width"] / 2):
            players[track] = team, (x, z)
    for track in excluded:
        players.pop(track, None)
    return Sample(time, players, excluded)


def _quantile(values, fraction: float) -> float:
    """Calcule le quantile interpolé d'une cohorte observée.

    @responsable Bilel Khlif
    @date 2026-12-02
    @role Analyse tactique — largeur et profondeur robustes
    """
    ordered = sorted(values)
    position = (len(ordered) - 1) * fraction
    lower, upper = math.floor(position), math.ceil(position)
    return ordered[lower] + (ordered[upper] - ordered[lower]) * (position - lower)


def _geometry(points: list[Point]) -> dict:
    """Mesure les axes, le centre médian et l'écart au coéquipier le plus proche.

    @responsable Bilel Khlif
    @date 2026-12-02
    @role Analyse tactique — géométrie de la cohorte
    """
    along, across = zip(*points)
    return {
        "width": _quantile(across, .85) - _quantile(across, .15),
        "depth": _quantile(along, .85) - _quantile(along, .15),
        "relative-spacing": median(min(math.dist(point, other) for j, other in enumerate(points) if i != j)
                                   for i, point in enumerate(points)),
        "centroid": (median(along), median(across)),
    }


def _cohorts(window: deque[Sample]) -> tuple[dict, dict]:
    """Relève les mêmes trajectoires au début et à la fin, sans combler les absences.

    @responsable Bilel Khlif
    @date 2026-12-02
    @role Analyse tactique — couverture de la fenêtre
    """
    beginning = [sample for sample in window if sample.time - window[0].time <= EDGE_S + 1e-6]
    ending = [sample for sample in window if window[-1].time - sample.time <= EDGE_S + 1e-6]
    if min(len(beginning), len(ending)) < 3:
        return {}, {}
    actors = defaultdict(list)
    excluded = set()
    for sample in window:
        excluded.update(sample.excluded)
        for track, (team, point) in sample.players.items():
            actors[track].append((sample.time, team, point))
    groups = ({}, {})
    for track, observations in sorted(actors.items()):
        team = observations[0][1]
        if (track in excluded or len(observations) < MIN_COVERAGE * len(window)
                or any(group != team for _, group, _ in observations)):
            continue
        first = [point for time, _, point in observations if time <= beginning[-1].time]
        last = [point for time, _, point in observations if time >= ending[0].time]
        if len(first) < MIN_COVERAGE * len(beginning) or len(last) < MIN_COVERAGE * len(ending):
            continue
        if any(math.dist(prev[2], current[2]) > 7 for prev, current in zip(observations, observations[1:])
               if current[0] - prev[0] <= MAX_GAP_S):
            continue
        groups[team][track] = (tuple(map(median, zip(*first))), tuple(map(median, zip(*last))),
                               len(observations) / len(window))
    return groups


def _find_change(before: list[Point], after: list[Point]) -> tuple | None:
    """Retient un changement de forme, puis le déplacement si la forme reste stable.

    @responsable Bilel Khlif
    @date 2026-12-02
    @role Analyse tactique — choix de la mesure présentée
    """
    a, b = _geometry(before), _geometry(after)
    candidates = []
    for kind, threshold, rising, falling, label in (
        ("width", 6.5, "Le bloc s’élargit", "Le bloc se resserre en largeur", "La largeur estimée"),
        ("depth", 6.5, "Le bloc s’étire en longueur", "Le bloc se resserre en longueur", "La profondeur estimée"),
        ("relative-spacing", 3, "Les joueurs s’espacent", "Les joueurs se rapprochent", "L’écart médian au coéquipier le plus proche"),
    ):
        delta = b[kind] - a[kind]
        if abs(delta) >= threshold:
            candidates.append((abs(delta) / threshold, kind, rising if delta > 0 else falling,
                               label, a[kind], b[kind], delta, None))
    if candidates:
        return max(candidates, key=lambda change: change[0])
    dx = b["centroid"][0] - a["centroid"][0]
    dz = b["centroid"][1] - a["centroid"][1]
    distance = math.hypot(dx, dz)
    if distance >= 5:
        supporting = sum(((p[0] - q[0]) * dx + (p[1] - q[1]) * dz) >= 1.5 * distance
                         for p, q in zip(after, before))
        if supporting >= .7 * len(before):
            return (distance / 5, "collective-shift", "Le bloc se déplace ensemble",
                    "Déplacement du centre médian", a["centroid"], b["centroid"], distance, supporting)
    return None


def _event(team: int, group: dict, window: deque[Sample]) -> tuple[float, dict] | None:
    """Produit une trouvaille et les points qui correspondent aux mêmes identifiants.

    @responsable Bilel Khlif
    @date 2026-12-02
    @role Analyse tactique — résumé explicable au joueur
    """
    if not MIN_PLAYERS <= len(group) <= MAX_TEAM_PLAYERS:
        return None
    before, after, coverage = map(list, zip(*group.values()))
    change = _find_change(before, after)
    if change is None:
        return None
    strength, kind, title, label, first, last, delta, supporting = change
    begin, end = window[0].time, window[-1].time
    points_before = [[round(x, 2), round(z, 2)] for x, z in before]
    points_after = [[round(x, 2), round(z, 2)] for x, z in after]
    if supporting is not None:
        distance = f"{delta:.1f}".replace(".", ",")
        evidence = (f"Le centre médian se déplace de {distance} m. "
                    f"{supporting} des {len(group)} joueurs suivis se déplacent dans ce sens.")
        first, last = [round(p, 2) for p in first], [round(p, 2) for p in last]
    else:
        first_m, last_m = f"{first:.1f}".replace(".", ","), f"{last:.1f}".replace(".", ",")
        evidence = f"{label} passe de {first_m} à {last_m} m sur {len(group)} joueurs de champ suivis."
        first, last = round(first, 2), round(last, 2)
    return strength, {
        "id": f"{kind}-{team}-{round(end * 1000)}", "kind": kind, "team": team,
        "start": begin, "time": window[len(window) // 2].time, "end": end, "actors": list(group),
        "title": title, "evidence": evidence,
        "reliability": "estimated", "before": points_before, "after": points_after,
        "metrics": {"beforeM": first, "afterM": last, "changeM": round(delta, 2),
                    "coverage": round(min(coverage), 3), "samples": len(window),
                    "supporting": supporting, "edgeSeconds": EDGE_S},
    }


def build_tactical_report(frames: Iterable[dict], *, duration: float) -> dict:
    """Produit des mesures sur un itérable monotone, sans charger le match entier.

    Une coupure, une perte de calibration ou une lacune interrompt la fenêtre.
    Les événements les plus nets occupent au plus MAX_EVENTS entrées.

    @responsable Bilel Khlif
    @date 2026-12-02
    @role Analyse tactique — chronologie différée
    """
    if not _finite(duration) or duration < 0:
        raise ValueError("Durée tactique invalide.")
    window = deque(maxlen=math.ceil(WINDOW_S / SAMPLE_S) + 3)
    events = []
    previous = None
    shot = None
    last_check = -math.inf
    last_end = [-math.inf, -math.inf]
    for frame in frames:
        if not isinstance(frame, dict):
            window.clear()
            continue
        time, next_shot = frame.get("time"), frame.get("shot")
        if not _finite(time) or not 0 <= time <= duration or (previous is not None and time <= previous):
            window.clear()
            continue
        calibration, objects = frame.get("calibration"), frame.get("objects")
        error = calibration.get("holdoutErrorM") if isinstance(calibration, dict) else None
        if (type(next_shot) is not int or not _finite(error) or not 0 <= error <= MAX_HOLDOUT_M
                or calibration.get("status") != "ok" or not isinstance(objects, list) or len(objects) > MAX_OBSERVATIONS):
            window.clear()
            previous = time
            shot = None
            continue
        if frame.get("cut") or next_shot != shot or (previous is not None and time - previous > MAX_GAP_S):
            window.clear()
        previous, shot = time, next_shot
        if window and time - window[-1].time < SAMPLE_S - 1e-6:
            continue
        window.append(_sample(frame, time))
        while window and time - window[0].time > WINDOW_S + SAMPLE_S:
            window.popleft()
        if time - window[0].time < WINDOW_S - 1e-6 or time - last_check < STEP_S - 1e-6:
            continue
        last_check = time
        for team, group in enumerate(_cohorts(window)):
            if window[0].time < last_end[team]:
                continue
            result = _event(team, group, window)
            if result is not None:
                strength, finding = result
                entry = (strength, finding["id"], finding)
                if len(events) < MAX_EVENTS:
                    heapq.heappush(events, entry)
                elif entry[:2] > events[0][:2]:
                    heapq.heapreplace(events, entry)
                last_end[team] = time + PAUSE_BETWEEN_S
    timeline = sorted((entry[2] for entry in events), key=lambda event: (event["time"], event["team"]))
    return {"format": FORMAT, "version": VERSION, "duration": duration, "events": timeline}
