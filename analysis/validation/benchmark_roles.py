"""Match-separated role benchmark on verified, frozen static exports.

Assistance à l'implémentation : voir ATTRIBUTION.md.
"""
import argparse
import csv
from collections import defaultdict
from hashlib import file_digest, sha256
import json
from pathlib import Path
from time import perf_counter

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
FIXTURES = ROOT / "tests" / "fixtures" / "archive-demo" / "matches"
MATCHES = {
    "samsunspor-altinordu-2023": "train",
    "samsunspor-rizespor-2024": "train",
    "bresil-afrique-du-sud-2016": "train",
    "samsunspor-trabzonspor-2025": "dev",
    "samsunspor-fenerbahce-2025": "test",
    "france-allemagne-2018": "test",
}
CLASSES = ("player", "goalkeeper", "referee", "staff", "ball_boy", "other", "unknown")
FIELDS = ("match", "track", "split", "role", "reviewer", "note")
DINO_REVISION = "ed25f3a31f01632728cabb09d1542f84ab7b0056"
DINO_HASHES = {
    "config.json": "1809f83e3bdb1609a501a610ad4a742f4fd8ae44d72ca4aa0df52d1f2ac8628d",
    "preprocessor_config.json": "14e780d86fa1861f8751f868d7f45425b5feb55c38ca26f152ca5097ab30f828",
    "model.safetensors": "ae1e99fcefd534ed978cdeb8326f08030c96e28b7a81ffcbc98a857c84d14be1",
}


def digest(path):
    with path.open("rb") as source:
        return file_digest(source, "sha256").hexdigest()


def text_digest(path):
    return sha256(path.read_text(encoding="utf-8-sig").encode()).hexdigest()


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def write_json(path, data):
    path.write_text(json.dumps(data, indent=2, allow_nan=False) + "\n", encoding="utf-8", newline="\n")


def verified(path, expected):
    if digest(path) != expected:
        raise ValueError(f"SHA-256 mismatch: {path}")
    return path


def ranked_tracks(match, observations, summaries):
    eligible = sorted(
        (track for track in observations if len(observations[track]) >= 8),
        key=lambda track: sha256(f"role-v1:{match}:{track}".encode()).digest(),
    )
    first_per_shot = {}
    for track in eligible:
        first_per_shot.setdefault(summaries[track]["shot"], track)
    return list(dict.fromkeys([*first_per_shot.values(), *eligible]))[:36]


def archive_match(match):
    directory = FIXTURES / match
    manifest = read_json(directory / "manifest.json")
    video = verified(directory / manifest["video"]["file"], manifest["video"]["sha256"])
    track_file = manifest["storage"]["tracks"]
    tracks = read_json(verified(directory / track_file["file"], track_file["sha256"]))
    summaries = {track["id"]: track for track in tracks["tracks"]}
    observations = defaultdict(list)
    for chunk in manifest["storage"]["chunks"]:
        frames = read_json(verified(directory / chunk["file"], chunk["sha256"]))["frames"]
        for frame in frames:
            for person in frame["objects"]:
                observations[person["id"]].append((frame["index"], frame["time"], person["box"], person["team"]))
    history = {"shots": manifest["metrics"]["tracking"]["shots"], **manifest["metrics"]["processing"]}
    return video, observations, summaries, history


def patch_box(frame, box, margin_x, margin_y):
    x0, y0, x1, y1 = box
    dx, dy = x1 - x0, y1 - y0
    left, top = max(0, int(x0 - dx * margin_x)), max(0, int(y0 - dy * margin_y))
    right = min(frame.shape[1], int(np.ceil(x1 + dx * margin_x)))
    bottom = min(frame.shape[0], int(np.ceil(y1 + dy * margin_y)))
    patch = frame[top:bottom, left:right].copy()
    if not patch.size:
        raise ValueError(f"Empty crop for box {box}")
    return patch, (left, top)


def draw_text(image, content, origin):
    cv2.putText(image, content, origin, cv2.FONT_HERSHEY_SIMPLEX, .48, (255, 255, 255), 1, cv2.LINE_AA)


def make_row(video, match, track, samples, crop_directory):
    cell = np.zeros((145, 392, 3), dtype=np.uint8)
    draw_text(cell, f"track {track} | {len(samples)} obs.", (6, 17))
    names = []
    for slot, quantile in enumerate((.15, .5, .85)):
        index, seconds, box, _ = samples[round(quantile * (len(samples) - 1))]
        if not video.set(cv2.CAP_PROP_POS_FRAMES, index):
            raise ValueError(f"Cannot seek to {match} frame {index}")
        ok, frame = video.read()
        if not ok:
            raise ValueError(f"Cannot decode {match} frame {index}")
        name = f"{match}-{track}-{slot}.png"
        patch, _ = patch_box(frame, box, .1, .1)
        height, width = patch.shape[:2]
        side = max(width, height)
        square = np.full((side, side, 3), 127, dtype=np.uint8)
        top, left = (side - height) // 2, (side - width) // 2
        square[top:top + height, left:left + width] = patch
        if not cv2.imwrite(str(crop_directory / name), square):
            raise OSError(f"Cannot write {name}")
        names.append(name)
        context, (left, top) = patch_box(frame, box, 1.0, .35)
        x0, y0, x1, y1 = map(round, box)
        cv2.rectangle(context, (x0 - left, y0 - top), (x1 - left, y1 - top), (255, 255, 0), 1)
        x = slot * 130
        cell[24:121, x:x + 128] = cv2.resize(context, (128, 97), interpolation=cv2.INTER_CUBIC)
        draw_text(cell, f"{seconds:.2f}s", (x + 4, 138))
    return cell, names


def prepare(directory):
    directory.mkdir(parents=True, exist_ok=True)
    crop_directory = directory / "crops"
    crop_directory.mkdir(exist_ok=True)
    cohort, history = [], {}
    for match, split in MATCHES.items():
        source, observations, summaries, history[match] = archive_match(match)
        tracks = ranked_tracks(match, observations, summaries)
        video = cv2.VideoCapture(str(source))
        cells = []
        try:
            for track in sorted(tracks):
                samples, summary = observations[track], summaries[track]
                cell, names = make_row(video, match, track, samples, crop_directory)
                cells.append(cell)
                cohort.append({"match": match, "track": track, "split": split,
                               "observations": len(samples), "shot": summary["shot"],
                               "baseline": summary["role"], "team": summary["team"],
                               "assignedObservations": sum(t in (0, 1) for _, _, _, t in samples),
                               "crops": names})
        finally:
            video.release()
        for offset in range(0, len(cells), 18):
            rows = cells[offset:offset + 18]
            rows += [np.zeros_like(rows[0])] * (-len(rows) % 3)
            sheet = np.vstack([np.hstack(rows[i:i + 3]) for i in range(0, len(rows), 3)])
            if not cv2.imwrite(str(directory / f"{split}-{match}-{offset // 18 + 1}.jpg"), sheet):
                raise OSError(f"Cannot write {match} contact sheet")
    write_json(directory / "cohort.json", {"rows": cohort, "historicalProcessing": history})
    with (directory / "template.csv").open("w", encoding="utf-8", newline="") as file:
        writer = csv.DictWriter(file, FIELDS, lineterminator="\n")
        writer.writeheader()
        for row in cohort:
            writer.writerow({field: row[field] for field in FIELDS[:3]})
    print(f"{len(cohort)} tracks across {len(history)} matches")


def read_annotations(path, cohort):
    expected = {(row["match"], row["track"]): MATCHES[row["match"]] for row in cohort}
    if len(expected) != len(cohort) or any(expected[row["match"], row["track"]] != row["split"] for row in cohort):
        raise ValueError("Cohort must preserve the frozen match partition and unique tracks")
    annotations = {}
    with path.open(encoding="utf-8-sig", newline="") as file:
        reader = csv.DictReader(file)
        if tuple(reader.fieldnames or ()) != FIELDS:
            raise ValueError("Invalid annotations columns")
        for entry in reader:
            key = entry["match"], int(entry["track"])
            if key in annotations or expected.get(key) != entry["split"]:
                raise ValueError(f"Duplicate or incorrect annotation partition: {key}")
            if entry["role"] not in CLASSES or not entry["reviewer"].strip():
                raise ValueError(f"Missing reviewer or invalid role: {key}")
            annotations[key] = entry["role"]
    if annotations.keys() != expected.keys():
        raise ValueError("Annotations must cover the complete frozen cohort")
    return [annotations[row["match"], row["track"]] for row in cohort]


def load_encoder(name, dinov2):
    from transformers import BitImageProcessor, Dinov2Model, SiglipImageProcessor, SiglipVisionModel
    from football_analysis.models import backbone_directory, require_secure_torch

    require_secure_torch()
    if name == "siglip":
        path = backbone_directory(name)
        processor_type, model_type = SiglipImageProcessor, SiglipVisionModel
    else:
        for filename, expected in DINO_HASHES.items():
            verified(dinov2 / filename, expected)
        path = dinov2
        processor_type, model_type = BitImageProcessor, Dinov2Model
    processor = processor_type.from_pretrained(path, local_files_only=True)
    if name == "dinov2":
        processor.size = {"height": 224, "width": 224}
        processor.do_center_crop = False
    model = model_type.from_pretrained(path, local_files_only=True, use_safetensors=True, trust_remote_code=False)
    return model.eval(), processor


def encode(name, dinov2, directory, cohort, device):
    import torch
    from PIL import Image

    cuda = device == "cuda"
    start = perf_counter()
    if cuda:
        torch.cuda.reset_peak_memory_stats()
    model, processor = load_encoder(name, dinov2)
    model.to(device)
    names = [name for row in cohort for name in row["crops"]]
    batches = []
    with torch.inference_mode():
        for start_at in range(0, len(names), 16):
            images = []
            for file in names[start_at:start_at + 16]:
                with Image.open(directory / "crops" / file) as image:
                    images.append(image.convert("RGB"))
            inputs = processor(images, return_tensors="pt").to(device)
            output = model(**inputs)
            vectors = output.pooler_output if name == "siglip" else output.last_hidden_state[:, 0]
            batches.append(torch.nn.functional.normalize(vectors.float()).cpu().numpy())
    vectors = np.concatenate(batches).reshape(len(cohort), 3, -1).mean(axis=1)
    vectors /= np.maximum(np.linalg.norm(vectors, axis=1, keepdims=True), 1e-12)
    resources = {"encodeSeconds": round(perf_counter() - start, 3), "crops": len(names),
                 "peakAllocatedMiB": round(torch.cuda.max_memory_allocated() / 2**20, 2) if cuda else None,
                 "peakReservedMiB": round(torch.cuda.max_memory_reserved() / 2**20, 2) if cuda else None}
    return vectors, resources


def selective_predictions(classes, probabilities):
    top = np.argsort(-probabilities, axis=1, kind="stable")
    predicted = []
    for row, (first, second, *_rest) in zip(probabilities, top, strict=True):
        if row[first] < .60 or row[first] - row[second] < .15:
            predicted.append("unknown")
        else:
            predicted.append(str(classes[first]))
    return predicted


def metrics(rows, labels, predictions, gate):
    from sklearn.metrics import confusion_matrix, precision_recall_fscore_support

    precision, recall, f1, support = precision_recall_fscore_support(
        labels, predictions, labels=CLASSES, zero_division=0)
    players = [i for i, label in enumerate(labels) if label == "player"]
    nonplayers = [i for i, label in enumerate(labels) if label not in ("player", "unknown")]
    admitted = [row["team"] in (0, 1) and (not gate or guess in ("player", "unknown"))
                for row, guess in zip(rows, predictions, strict=True)]
    grouped_as_outfield = [i for i in nonplayers if admitted[i] and rows[i]["baseline"] == "player"]
    assigned_player_obs = sum(rows[i]["assignedObservations"] for i in players)
    player_obs = sum(rows[i]["observations"] for i in players)
    rejected_player_obs = sum(rows[i]["assignedObservations"] for i in players if not admitted[i])
    present = [i for i, label in enumerate(CLASSES) if label in labels or label in predictions]
    return {
        "tracks": len(rows),
        "macroF1": round(float(np.mean(f1[present])), 6),
        "perClass": {
            label: {"precision": round(float(precision[i]), 6), "recall": round(float(recall[i]), 6),
                    "f1": round(float(f1[i]), 6), "support": int(support[i])}
            for i, label in enumerate(CLASSES)
        },
        "confusionMatrix": confusion_matrix(labels, predictions, labels=CLASSES).tolist(),
        "unknown": predictions.count("unknown"),
        "unknownRate": round(predictions.count("unknown") / len(rows), 6),
        "nonPlayerTeamTracks": sum(admitted[i] for i in nonplayers),
        "nonPlayerTracks": len(nonplayers),
        "nonPlayerTeamObservations": sum(rows[i]["assignedObservations"] for i in nonplayers if admitted[i]),
        "nonPlayerOutfieldTracks": len(grouped_as_outfield),
        "nonPlayerOutfieldObservations": sum(rows[i]["assignedObservations"] for i in grouped_as_outfield),
        "nonPlayerTeamTrackRate": round(sum(admitted[i] for i in nonplayers) / len(nonplayers), 6)
        if nonplayers else None,
        "playerObservations": player_obs,
        "playerTeamObservations": assigned_player_obs,
        "rejectedPlayerTeamObservations": rejected_player_obs,
        "rejectedPlayerTeamObservationRate": round(rejected_player_obs / assigned_player_obs, 6)
        if assigned_player_obs else None,
    }


def evaluate(directory, annotations, dinov2, device):
    import platform

    import sklearn
    import torch
    import transformers
    from sklearn.linear_model import LogisticRegression

    data = read_json(directory / "cohort.json")
    cohort = data["rows"]
    labels = read_annotations(annotations, cohort)
    train = [i for i, row in enumerate(cohort) if row["split"] == "train" and labels[i] != "unknown"]
    result = {"classes": CLASSES, "annotationSha256": text_digest(annotations),
              "cohortSha256": text_digest(directory / "cohort.json"),
              "python": platform.python_version(), "torch": torch.__version__,
              "transformers": transformers.__version__, "sklearn": sklearn.__version__,
              "device": torch.cuda.get_device_name() if device == "cuda" else "cpu",
              "trainSupport": {label: sum(labels[i] == label for i in train) for label in CLASSES},
              "historicalProcessing": data["historicalProcessing"], "models": {}}
    predictions = {"roboflow-siglip": [row["baseline"] for row in cohort]}
    resources, forced_predictions = {}, {}
    for name in ("siglip", "dinov2"):
        vectors, resources[name] = encode(name, dinov2, directory, cohort, device)
        start = perf_counter()
        head = LogisticRegression(C=1, class_weight="balanced", max_iter=1000, random_state=0)
        head.fit(vectors[train], [labels[i] for i in train])
        resources[name]["headSeconds"] = round(perf_counter() - start, 4)
        probabilities = head.predict_proba(vectors)
        predictions[name] = selective_predictions(head.classes_, probabilities)
        forced_predictions[name] = [str(label) for label in head.classes_[probabilities.argmax(axis=1)]]
        if device == "cuda":
            torch.cuda.empty_cache()
        print(f"{name}: {resources[name]}", flush=True)
    subsets = {name: [i for i, row in enumerate(cohort) if row["split"] == name] for name in ("dev", "test")}
    subsets.update({match: [i for i, row in enumerate(cohort) if row["match"] == match]
                    for match, split in MATCHES.items() if split != "train"})
    for name, guesses in predictions.items():
        result["models"][name] = {
            "resources": resources.get(name),
            "scores": {key: metrics([cohort[i] for i in indices], [labels[i] for i in indices],
                                    [guesses[i] for i in indices], gate=name != "roboflow-siglip")
                       for key, indices in subsets.items()},
        }
        if name in forced_predictions:
            result["models"][name]["forcedChoiceDiagnostic"] = {
                key: metrics([cohort[i] for i in indices], [labels[i] for i in indices],
                             [forced_predictions[name][i] for i in indices], gate=False)
                for key, indices in subsets.items()
            }
    result["selectedOnDev"] = min(resources, key=lambda name: (-result["models"][name]["scores"]["dev"]["macroF1"], name))
    write_json(directory / "results.json", result)
    write_json(directory / "predictions.json", [
        {"match": row["match"], "track": row["track"], "label": labels[i],
         **{name: guesses[i] for name, guesses in predictions.items()}}
        for i, row in enumerate(cohort)
    ])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    prepare_args = commands.add_parser("prepare")
    prepare_args.add_argument("directory", type=Path)
    run = commands.add_parser("evaluate")
    run.add_argument("directory", type=Path)
    run.add_argument("annotations", type=Path)
    run.add_argument("dinov2", type=Path, help=f"Local DINOv2 snapshot {DINO_REVISION}")
    run.add_argument("--device", choices=("cuda", "cpu"), default="cuda")
    args = parser.parse_args()
    if args.command == "prepare":
        prepare(args.directory)
    else:
        evaluate(args.directory, args.annotations, args.dinov2, args.device)


if __name__ == "__main__":
    main()
