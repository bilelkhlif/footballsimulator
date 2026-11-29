"""Exploratory open-weight vision-language role scoring on the frozen benchmark.

Assistance à l'implémentation : voir ATTRIBUTION.md.
"""
import argparse
from pathlib import Path
from time import perf_counter

import numpy as np
from PIL import Image

from benchmark_roles import (
    CLASSES, metrics, read_annotations, read_json, selective_predictions, text_digest, verified, write_json,
)

REVISION = "2fc06364715b967f1860aea9cf38778875588b17"
HASHES = {
    "config.json": "b90b86f35c8e6925ef74ee04d0e758f0a845c83a42089ad82bbaa948de9b4204",
    "chat_template.jinja": "273d8e0e683b885071fb17e08d71e5f2a5ddfb5309756181681de4f5a1822d80",
    "tokenizer.json": "5f9e4d4901a92b997e463c1f46055088b6cca5ca61a6522d1b9f64c4bb81cb42",
    "tokenizer_config.json": "49e2b6e395f959f077f1e992b338919c0d4a9732fc6e613995e06557f843500c",
    "preprocessor_config.json": "27225450ac9c6529872ee1924fcb0962ff5634834f817040f444118116f4e516",
    "video_preprocessor_config.json": "7768af27c1fafa9cc9011c1dc20067e03f8915e03b63504550e11d5066986d13",
    "model.safetensors.index.json": "d8a08838a613b025eb7952ed9db11696213e57e76a375661ef5c12f9dd5dcf4e",
    "model.safetensors-00001-of-00001.safetensors": "04b1c301231dd422b8860db31311ab2721511346a32cb1e079c4c4e5f1fe4696",
}
LETTERS = "ABCDEFG"
QUESTION = (
    "These are three chronological crops from one tracked person at an association football match. "
    "Which role is supported across the views? Use what the person is doing. Shirt color alone cannot "
    "identify a role. Answer with exactly one letter. A: outfield player involved in play. "
    "B: goalkeeper with evidence such as gloves, goal position or action. "
    "C: match referee or assistant, for example carrying a referee flag. "
    "D: team coaching or medical staff. E: attendant who is collecting or returning balls. "
    "F: another identifiable non-playing person or an obvious non-person detection. "
    "G: unknown, ambiguous, identity swap, or too blurred or occluded."
)


def montage(directory, names):
    combined = Image.new("RGB", (224 * len(names), 224), (127, 127, 127))
    for column, name in enumerate(names):
        with Image.open(directory / "crops" / name) as crop:
            combined.paste(crop.convert("RGB").resize((224, 224), Image.Resampling.BICUBIC), (column * 224, 0))
    return combined


def evaluate(directory, annotations, snapshot):
    import torch
    import transformers
    from football_analysis.models import require_secure_torch
    from transformers import AutoProcessor, Qwen3_5ForConditionalGeneration

    require_secure_torch()
    for filename, expected in HASHES.items():
        verified(snapshot / filename, expected)
    cohort = read_json(directory / "cohort.json")["rows"]
    labels = read_annotations(annotations, cohort)
    fixed_rows = [(row, label) for row, label in zip(cohort, labels, strict=True) if row["split"] != "train"]
    torch.cuda.reset_peak_memory_stats()
    start = perf_counter()
    processor = AutoProcessor.from_pretrained(snapshot, local_files_only=True, trust_remote_code=False)
    model = Qwen3_5ForConditionalGeneration.from_pretrained(
        snapshot, local_files_only=True, use_safetensors=True, trust_remote_code=False, dtype=torch.bfloat16,
    ).eval().to("cuda")
    ids = [processor.tokenizer.encode(letter, add_special_tokens=False) for letter in LETTERS]
    if any(len(tokens) != 1 for tokens in ids):
        raise ValueError("Each choice must correspond to one token")
    choices = [tokens[0] for tokens in ids]
    message = [{"role": "user", "content": [{"type": "image"}, {"type": "text", "text": QUESTION}]}]
    prompt = processor.apply_chat_template(message, tokenize=False, add_generation_prompt=True, enable_thinking=False)
    loaded = perf_counter()
    scores = []
    with torch.inference_mode():
        for index, (row, _) in enumerate(fixed_rows, start=1):
            inputs = processor(text=[prompt], images=[montage(directory, row["crops"])], return_tensors="pt").to("cuda")
            logits = model(**inputs, logits_to_keep=1, use_cache=False).logits[0, 0, choices]
            scores.append(logits.float().softmax(dim=-1).cpu().numpy())
            if index % 12 == 0:
                print(f"{index}/{len(fixed_rows)} tracks", flush=True)
    probabilities = np.stack(scores)
    predictions = selective_predictions(CLASSES, probabilities)
    subsets = {}
    for index, (row, _) in enumerate(fixed_rows):
        for key in (row["split"], row["match"]):
            subsets.setdefault(key, []).append(index)
    result = {
        "revision": REVISION, "sha256": HASHES, "prompt": QUESTION, "classes": CLASSES,
        "annotationSha256": text_digest(annotations), "cohortSha256": text_digest(directory / "cohort.json"),
        "torch": torch.__version__, "transformers": transformers.__version__, "device": torch.cuda.get_device_name(),
        "resources": {"tracks": len(fixed_rows), "loadSeconds": round(loaded - start, 3),
                      "inferenceSeconds": round(perf_counter() - loaded, 3),
                      "peakAllocatedMiB": round(torch.cuda.max_memory_allocated() / 2**20, 2),
                      "peakReservedMiB": round(torch.cuda.max_memory_reserved() / 2**20, 2)},
        "scores": {key: metrics([fixed_rows[i][0] for i in indices], [fixed_rows[i][1] for i in indices],
                                [predictions[i] for i in indices], gate=True) for key, indices in subsets.items()},
        "trackPredictions": [
            {"match": row["match"], "track": row["track"], "label": label, "prediction": predicted,
             "classProbabilities": [round(float(score), 6) for score in probs]}
            for (row, label), predicted, probs in zip(fixed_rows, predictions, probabilities, strict=True)
        ],
    }
    write_json(directory / "qwen-results.json", result)
    print(result["resources"])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path)
    parser.add_argument("annotations", type=Path)
    parser.add_argument("snapshot", type=Path)
    args = parser.parse_args()
    evaluate(args.directory, args.annotations, args.snapshot)


if __name__ == "__main__":
    main()
