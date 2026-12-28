# AgriMitra — Architecture Plan

> **Offline-first, hyper-local crop disease, pest, and nutrient deficiency advisory PWA.**
> Diagnose problems from a single phone photo **without internet**, return a verified treatment and soil care plan instantly, and sync automatically when connected.

---

## Status Summary

> **ML Models Status:** Both custom `EfficientNetB0` models (**Disease & Pest** and **Nutrient Deficiency**) are **already trained** and verified (FP16 quantized, **15.8 MB total**). The model weights and TF.js/TFLite artifacts will be pushed to this repository once the PWA integration and final packaging are done.

| Component | Status |
|---|---|
| Model 1 — Disease & Pest (`EfficientNetB0`, 71 classes, 20 crops) | **Trained** (`91.37%` test acc, `8.0 MB` FP16) — will be pushed once ready |
| Model 2 — Nutrient Deficiency (`EfficientNetB0`, 11 classes, 4 crops) | **Trained** (`79.58%` val acc, `7.8 MB` FP16) — will be pushed once ready |
| Offline Knowledge Base (`treatments.json`, `nutrients.json`, `regions.json`) | Planned |
| Offline-First PWA (`apps/pwa/`) | Planned |
| Sync & Gemini Online Proxy (`api/`) | Planned |

---

## 1. System Architecture (Offline-First + Online-Enhanced)

```mermaid
flowchart TD
    A["Farmer Camera / Photo Upload"] --> B["Preprocess Once (224x224 RGB float32, [0..255])"]
    B --> C["Model 1: Disease & Pest\nEfficientNetB0 (8.0 MB, 71 classes, 91.37% test acc)"]
    B --> D["Model 2: Nutrient Deficiency\nEfficientNetB0 (7.8 MB, 11 classes, 79.58% val acc)"]
    C --> E["Confidence Merger & Safety Gate\n(Unknown Disease + Thresholds)"]
    D --> E
    E -->|"Confident (Offline)"| F["Local Knowledge Base\ntreatments.json + nutrients.json\nFiltered by Region (GPS/District) & Season"]
    E -->|"Low Conf / Unsupported Crop"| G{"Online?"}
    G -->|"No (Offline)"| H["Retake Prompt + Offline Symptom Check"]
    G -->|"Yes (Online)"| I["Serverless Proxy -> Gemini API\n(Key hidden server-side)"]
    F --> J["Unified Advisory Card\n(Diagnosis + Treatment + Soil Care + Prevention)"]
    H --> J
    I --> J
    J --> K["IndexedDB Scan Queue (status: pending)\n+ navigator.storage.persist()"]
    K -->|"On Reconnect (online event / Sync)"| L["Sync API\nPush scans + Pull regional alerts & KB patches"]
```

---

## 2. Repository Structure

```text
AgriMitra/
├── ARCHITECTURE.md            # System architecture & model handoff contract
├── README.md                  # Quickstart, pitch, demo crops & team roles
├── .gitignore                 # Ignores node_modules, .env, large .keras files
├── models/                    # Training metadata & label orders (weights pushed when ready)
│   ├── README.md              # Exact I/O contract & training metrics
│   ├── classes.json           # Model 1 class order (71 classes)
│   ├── labels.txt
│   ├── nutrient_classes.json  # Model 2 class order (11 classes)
│   └── nutrient_labels.txt
├── apps/
│   └── pwa/                   # Offline-first Progressive Web App (React + Vite + vite-plugin-pwa)
│       ├── public/
│       │   ├── models/
│       │   │   ├── disease/   # TF.js graph model (~8.0 MB FP16)
│       │   │   └── nutrients/ # TF.js graph model (~7.8 MB FP16)
│       │   └── data/
│       │       ├── treatments.json  # Curated organic/chemical/prevention KB (71 classes)
│       │       ├── nutrients.json   # Curated soil & deficiency fix KB (11 classes)
│       │       └── regions.json     # Region/state -> prevalent diseases & seasonal tips
│       └── src/
│           ├── ml/            # TF.js loader, shared preprocessor, confidence merger
│           ├── db/            # IndexedDB queue (scans, pending sync, cached alerts)
│           ├── sync/          # online/offline listener, retry queue, KB patch updater
│           ├── advisory/      # Region/season lookup + offline symptom checker
│           ├── components/    # Camera scanner, Unified Report Card, History, Alerts
│           └── App.tsx
└── api/                       # Tiny serverless backend (Vercel Functions / FastAPI)
    ├── gemini-fallback.ts     # Proxies Gemini Vision/Q&A (keeps GEMINI_API_KEY secret)
    ├── sync-scans.ts          # Receives queued offline scans from IndexedDB
    └── alerts.ts              # Serves hyper-local district outbreak alerts + KB version
```

---

## 3. Model I/O Contract

Both models are **already trained** and share the exact same input contract so a single camera photo feeds both in parallel:

| Field | Model 1 (Disease & Pest) | Model 2 (Nutrient Deficiency) |
|---|---|---|
| **Backbone** | `EfficientNetB0` (2-stage fine-tuned) | `EfficientNetB0` (3-stage fine-tuned) |
| **Dataset** | `rashidthihan/plant-disease-dataset` (28,500 images) | Merged 4-crop dataset: Maize, Banana, Rice, Lettuce (capped at 1,500/class) |
| **Input tensor** | `[1, 224, 224, 3]` RGB `float32`, **`[0, 255]`** | `[1, 224, 224, 3]` RGB `float32`, **`[0, 255]`** |
| **Normalization** | **Do NOT divide by 255** (built into model) | **Do NOT divide by 255** (built into model) |
| **Output tensor** | `[71]` softmax (`models/labels.txt`) | `[11]` softmax (`models/nutrient_labels.txt`) |
| **Export size** | `8.0 MB` (FP16) | `7.8 MB` (FP16) |
| **Accuracy** | **91.37%** test acc (`0.912` macro F1) | **79.58%** val acc |
| **Gate rule** | `>= 0.60` & not `Unknown Disease` | `>= 0.70` & not `Healthy` (secondary note) |

*(Total offline model payload: **15.8 MB**.)*

### Quick TF.js Inference Snippet (PWA)

```js
const diseaseModel = await tf.loadGraphModel('/models/disease/model.json');
const nutrientModel = await tf.loadGraphModel('/models/nutrients/model.json');

const input = tf.browser.fromPixels(imgElement)
  .resizeBilinear([224, 224])
  .toFloat()       // [0, 255] RGB — do NOT divide by 255!
  .expandDims(0);  // [1, 224, 224, 3]

const diseaseProbs = await diseaseModel.executeAsync(input).data();
const nutrientProbs = await nutrientModel.executeAsync(input).data();
```

---

## 4. Offline-First, Hyper-Local & Sync Design

- **Hyper-local region matching (offline):** Captures state/district via GPS (with manual selection fallback) at scan time and filters `regions.json` + `treatments.json` so farmers only see relevant regional/seasonal threats and advice. When online, sync pulls updated district outbreak alerts and versioned KB patches.
- **Storage persistence & sync safety:** Calls `navigator.storage.persist()` on install to prevent automatic browser eviction of IndexedDB/model caches. Because manually clearing browser site data while offline permanently deletes unsynced IndexedDB records, AgriMitra syncs immediately on the slightest reconnect and surfaces a clear *"N scans pending sync"* indicator.
- **Online-enhanced Gemini proxy:** When connected, low-confidence scans, `Unknown Disease` results, unsupported crops (e.g., Wheat, pulses), and farmer follow-up questions route through `api/gemini-fallback.ts` so `GEMINI_API_KEY` is never exposed in the frontend bundle.

---

## 5. Responsible & Reliable AI Safeguards

- **Abstention over hallucination:** Dedicated `Unknown Disease` class (`0.957` precision, `0.924` F1) + confidence thresholds prompt a retake or online review instead of issuing unreliable predictions.
- **Safe, curated dosages:** Chemical/organic treatment dosages come from a curated, updatable local knowledge base — never invented on the fly by an LLM.
- **Data hygiene & leakage prevention:**
  - Model 1 uses a pre-split, strictly balanced dataset (`280` train / `60` val / `60` test per class) evaluated on `4,275` held-out test images.
  - Model 2 excluded duplicate Banana `RAW` images to prevent train/test leakage, dropped ambiguous/unlabeled folders (`ALLAB`, Rice LCC `swap1–4`), and capped classes at `1,500` images to prevent class imbalance.
- **Transparent limitations:** Weak classes (e.g., `Hispa (Rice)`, `0.321` F1; `LeafBlast (Rice)`, `0.559` F1) and public-to-field domain shift are documented openly. Consent-based, human-in-the-loop field verification during sync is planned to improve local accuracy over time.

---

## 6. Build Milestones (Before Jan 2)

1. **Repo & Docs Setup** — Push `ARCHITECTURE.md` (done), then add `README.md`, `.gitignore`, and `models/` metadata.
2. **Model Packaging** — Convert `.keras` backups to FP16 TF.js graph models and push weights + label files once ready.
3. **Knowledge Base** — Populate `treatments.json`, `nutrients.json`, and `regions.json`.
4. **Offline PWA Core** — Camera UI, dual-model inference, confidence merger, Unified Advisory Card, Service Worker precache, IndexedDB queue.
5. **Sync + Online Copilot** — `api/` endpoints for scan sync, district alerts, and server-side Gemini fallback.
6. **Airplane-Mode Demo QA** — Live phone test with Tier-1 crops (`Mango`, `Jackfruit`, `Grape`, `Cotton`, `Potato`, `Corn`, `Apple`, `Pepper`, `Tomato`).
