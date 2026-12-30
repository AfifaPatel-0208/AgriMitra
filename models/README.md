# AgriMitra Trained Models

Both FP16-quantized `.tflite` models are bundled directly into the offline-first PWA (`apps/pwa/public/models/`) alongside their local WASM runtime (`apps/pwa/public/tflite/`).

## Artifacts
| File | Role | Size | Accuracy |
|---|---|---|---|
| `agrimitra_leaf_yolo_w8a32.tflite` | **Stage 0 — Leaf Detector (`YOLOv8n`)** (`1` class: `leaf`, `320×320`) | `3.21 MB` | **81.5%** precision / **74.1%** mAP50 |
| `agrimitra_model_fp16.tflite` | **Stage 1a — Disease & Pest** (`71` classes, `20` crops + `Unknown Disease`) | `7.96 MB` | **91.37%** held-out test acc (`0.912` macro F1) |
| `agrimitra_nutrients_fp16.tflite` | **Stage 1b — Nutrient Deficiency** (`11` classes, `4` crops merged) | `7.81 MB` | **79.58%** val acc |
| `classes.json` / `labels.txt` | Exact `0..70` index mapping for Model 1 | — | — |
| `nutrient_classes.json` / `nutrient_labels.txt` | Exact `0..10` index mapping for Model 2 | — | — |

## Input / Output Contract
- **Input:** `[1, 224, 224, 3]` RGB `float32`, pixel range **`[0, 255]`** *(do NOT divide by 255 — `EfficientNetB0` handles scaling internally).*
- **Model 1 Output:** `[71]` softmax probabilities (`>= 0.60` & not `Unknown Disease` to show diagnosis).
- **Model 2 Output:** `[11]` softmax probabilities (`>= 0.70` & not `Healthy` to attach secondary nutrient advisory).

## Dataset Hygiene & Known Limitations
- **Model 1:** `rashidthihan/plant-disease-dataset` (`19,950` train / `4,275` val / `4,275` test). Tier-1 demo crops (`Mango` = `1.000` F1 across all 8 classes, `Jackfruit`, `Grape`, `Cotton`, `Potato`, `Corn`, `Apple`, `Peach`, `Cherry`, `Strawberry`, `Pepper`, `Tomato`). Known weak classes: `Hispa (Rice)` (`0.321` F1), `Healthy (Rice)` (`0.552`), `LeafBlast (Rice)` (`0.559`).
- **Model 2:** Merged from 4 Kaggle datasets (`Maize`, `Banana Augmented` — `RAW` excluded to avoid leakage, `Rice NPK`, `Lettuce NPK`). Dropped ambiguous `ALLAB` and unlabeled Rice LCC `swap1–4`; capped at `1,500` images/class for balance.
- **Note:** Raw `.keras` master backups are excluded from Git via `.gitignore` (`*.keras`).
