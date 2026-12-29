# Model 1 — Disease & Pest (`EfficientNetB0` FP16 TF.js)

Place converted TF.js graph model artifacts (`model.json` and `group1-shard*.bin`, ~8.0 MB total) in this folder once exported by Rehan.

Input contract (from `ARCHITECTURE.md`):
- `[1, 224, 224, 3]` RGB `float32`, **`[0, 255]`** (do NOT divide by 255)
- Output: `[71]` softmax probabilities matching `models/labels.txt`
- Gate rule: `confidence >= 0.60` and class !== `Unknown Disease`
