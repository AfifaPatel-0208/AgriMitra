# Model 2 — Nutrient Deficiency (`EfficientNetB0` FP16 TF.js)

Place converted TF.js graph model artifacts (`model.json` and `group1-shard*.bin`, ~7.8 MB total) in this folder once exported by Rehan.

Input contract (from `ARCHITECTURE.md`):
- `[1, 224, 224, 3]` RGB `float32`, **`[0, 255]`** (do NOT divide by 255)
- Output: `[11]` softmax probabilities matching `models/nutrient_labels.txt`
- Crop scope: `Maize`, `Banana`, `Rice`, `Lettuce` only (gated by Model 1 or user selection)
- Gate rule: `confidence >= 0.70` and class !== `Healthy`
