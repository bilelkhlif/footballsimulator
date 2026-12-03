"""Recette longue de l'API et de l'export avec les observations existantes répétées.

Le MP4 d'essai et le rejeu reprennent le même court extrait. Le programme ne charge
aucun modèle et ne mesure aucune inférence sur un match complet original.

Assistance à l'implémentation : voir ATTRIBUTION.md (§4).
"""
from __future__ import annotations

import argparse
from contextlib import contextmanager
from http.client import HTTPConnection
import json
from pathlib import Path
import threading
from time import perf_counter, sleep

from football_analysis.chunk_storage import ChunkStore
from football_analysis.jobs import AnalysisWorker, JobStore
from football_analysis.pipeline import ResourceMeter, probe_video
from football_analysis.reference_calibration import file_sha256
from football_analysis.server import VisualizerServer
from football_analysis.static_export import export_analysis, verify_bundle
from football_analysis.tactical_events import MAX_EVENTS


@contextmanager
def serve(jobs, replay, root):
    """Ouvre une instance neuve de l'API sur les mêmes données persistantes.

    @responsable Bilel Khlif
    @date 2026-12-02
    @role Validation longue — transport, file de traitement et redémarrage
    """
    store = JobStore(jobs)
    assert store.recover() == []
    worker = AnalysisWorker(store, replay, chunked=True)
    worker.start()
    with VisualizerServer(("127.0.0.1", 0), store, worker, root, lambda: {"ok": True},
                          probe=probe_video) as server:
        thread = threading.Thread(target=server.serve_forever)
        thread.start()
        try:
            yield store, server.server_port
        finally:
            server.shutdown()
            thread.join()


def request(port, path, status=200, *, method="GET", body=None, headers=None):
    """Vérifie le code HTTP et lit le corps et ses en-têtes.

    @responsable Bilel Khlif
    @date 2026-12-02
    @role Validation longue — requêtes sur la boucle locale
    """
    conn = HTTPConnection("127.0.0.1", port, timeout=45)
    try:
        conn.request(method, path, body=body, headers=headers or {})
        response = conn.getresponse()
        data = response.read()
        assert response.status == status, (path, response.status, data[:200])
        return response.headers, data
    finally:
        conn.close()


def wait_state(port, uri, status, meter):
    """Attend la transition métier, relèvant la mémoire pendant le travail.

    @responsable Bilel Khlif
    @date 2026-12-02
    @role Validation longue — résultat, interruption et ressources
    """
    start = perf_counter()
    while perf_counter() - start < 180:
        meter.sample()
        job = json.loads(request(port, uri)[1])
        if job["status"] == status:
            return
        assert job["status"] != "failed", job
        sleep(.1)
    raise TimeoutError(status)


def run(video: Path, bundle: Path, output: Path) -> dict:
    """Téléverse, interrompt, reprend, lit et exporte une charge de 90 minutes.

    @responsable Bilel Khlif
    @date 2026-12-02
    @role Validation longue — mesures du stockage et des analyses publiées
    """
    source = probe_video(video)
    manifest = json.loads((bundle / "manifest.json").read_bytes())
    original = manifest["source"]
    length, frame_count = original["duration"], original["frameCount"]
    repeats = round(source["duration"] / length)
    assert source["duration"] >= 5400 and abs(source["duration"] - length * repeats) <= .12
    assert original["fps"] == source["fps"]
    parts = [json.loads((bundle / item["file"]).read_bytes())["frames"] for item in manifest["storage"]["chunks"]]
    count, split = repeats * len(parts), (repeats // 2) * len(parts)
    id_stride = 1 + max(obj["id"] for part in parts for frame in part for obj in frame["objects"])
    x_ratio, y_ratio = source["width"] / original["width"], source["height"] / original["height"]
    ratios = (x_ratio, y_ratio, x_ratio, y_ratio)
    header = {key: manifest[key] for key in ("format", "version", "pitch", "analysis")}
    header["format"] = "football-tracking"
    header["source"] = {**source, "kind": "file", "name": video.name}
    header["analysis"] = {**header["analysis"], "analysedSeconds": source["duration"], "models": {}}
    signature = {"sourceSha256": file_sha256(video), "method": "repeated-observations-workload"}
    limitation = "Rejeu de l'extrait M2 sur une vidéo répétée, uniquement pour mesurer la charge."
    started, release = threading.Event(), threading.Event()
    phases = []
    meter = ResourceMeter("cpu")
    output.mkdir()

    def replay(path, database, progress, name):
        """Réutilise les observations source, avec identifiants et temps disjoints par plan."""
        assert path.stat().st_size == video.stat().st_size and name == video.name
        with ChunkStore(database, header, signature) as store:
            first = (store.checkpoint() or {"seq": -1})["seq"] + 1
            phases.append(first)
            for seq in range(first, count):
                loop, part = divmod(seq, len(parts))
                offset = round(loop * length, 8)
                frames = [{
                    **frame, "index": loop * frame_count + frame["index"],
                    "time": round(offset + frame["time"], 4), "shot": loop,
                    "cut": bool(loop and frame["index"] == 0), "ball": None,
                    "objects": [{
                        **obj, "id": loop * id_stride + obj["id"],
                        "box": [round(value * ratio, 4) for value, ratio in zip(obj["box"], ratios)],
                    } for obj in frame["objects"]],
                } for frame in parts[part]]
                store.commit_raw(seq, frames, [], {"seq": seq, "index": frames[-1]["index"]})
                store.publish(seq, frames)
                if first == 0 and seq + 1 == split:
                    started.set()
                    if not release.wait(45):
                        raise TimeoutError("Interruption de la recette non confirmée.")
                if not (seq + 1) % 3:
                    progress("rejeu", (seq + 1) / count, "Rejeu des observations existantes")
            store.finish(header, {"teams": manifest["teams"], "limitations": [limitation]})
            return store.manifest()

    result = {"workload": limitation, "video": source, "videoBytes": video.stat().st_size,
              "videoSha256": signature["sourceSha256"]}
    root = Path(__file__).resolve().parents[2]
    jobs = output / "jobs"
    with serve(jobs, replay, root) as (store, port):
        then = perf_counter()
        with video.open("rb") as media:
            _, reply = request(port, f"/api/analyses?name={video.name}", 202, method="POST", body=media,
                               headers={"Content-Type": "video/mp4", "Content-Length": str(video.stat().st_size)})
        result["uploadS"] = round(perf_counter() - then, 3)
        job_id = json.loads(reply)["id"]
        uri = f"/api/analyses/{job_id}"
        try:
            while not started.wait(.1) and perf_counter() - then < 180:
                meter.sample()
            assert started.is_set(), store.get(job_id)
            request(port, f"{uri}/interrupt", 202, method="POST", body=b"")
        finally:
            release.set()
        wait_state(port, uri, "interrupted", meter)
        result["untilInterruptS"] = round(perf_counter() - then, 3)
        partial = json.loads(request(port, f"{uri}/manifest")[1])
        assert partial["tactics"] and not partial["complete"] and partial["storage"]["readyChunks"] == split
        result["interruptedStorage"] = partial["storage"]
    with serve(jobs, replay, root) as (store, port):
        assert store.get(job_id)["status"] == "interrupted"
        then = perf_counter()
        request(port, f"{uri}/resume", 202, method="POST", body=b"")
        wait_state(port, uri, "done", meter)
        result["resumeS"] = round(perf_counter() - then, 3)
        final = json.loads(request(port, f"{uri}/manifest")[1])
        assert phases == [0, split] and final["complete"] and final["storage"]["readyChunks"] == count
        assert final["storage"]["frameCount"] == repeats * sum(map(len, parts))
        result["completeStorage"] = final["storage"]
        sizes = []
        for start in (0, 2698, 5398):
            _, data = request(port, f"{uri}/frames?from={start}&to={start + 2}")
            frames = json.loads(data)["frames"]
            assert frames[0]["time"] <= start <= frames[-1]["time"] and frames[-1]["time"] >= start + 1.8
            sizes.append(len(data))
        result["twoSecondWindowBytes"] = sizes
        headers, data = request(port, f"{uri}/video", 206, headers={"Range": "bytes=-1024"})
        assert len(data) == 1024 and headers["Content-Range"].endswith(f"/{video.stat().st_size}")
        then = perf_counter()
        _, report = request(port, f"{uri}/tactics")
        result["coldReportS"] = round(perf_counter() - then, 3)
        then = perf_counter()
        assert request(port, f"{uri}/tactics")[1] == report
        result["cachedReportS"] = round(perf_counter() - then, 3)
        tactics = json.loads(report)
        assert tactics["complete"] and tactics["availableUntil"] == final["storage"]["availableUntil"]
        assert len(tactics["events"]) <= MAX_EVENTS
        result["reportEvents"] = len(tactics["events"])
        result["reportBytes"] = len(report)
    then = perf_counter()
    exported = export_analysis(store.database(job_id), output / "static", video=video,
                               analysis_id="recette-90-minutes", include_tactics=True)
    assert verify_bundle(output / "static") == []
    assert json.loads((output / "static" / "tactics.json").read_bytes()) == tactics
    result["exportAndVerifyS"] = round(perf_counter() - then, 3)
    result["exportFrameCount"] = exported["storage"]["frameCount"]
    result.update(meter.summary())
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("video", type=Path)
    parser.add_argument("bundle", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    print(json.dumps(run(args.video.resolve(), args.bundle.resolve(), args.output.resolve()),
                     ensure_ascii=False, indent=2))
