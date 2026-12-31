<div align="center">

# 🌱 AgriMitra

**Offline-first, hyper-local crop disease, pest, and nutrient deficiency advisory PWA.**

**🌐 Live Demo:** **[https://agrimitra-ashy.vercel.app/](https://agrimitra-ashy.vercel.app/)**

*Built for real fields with zero mobile signal — runs a **3-model, 2-stage Edge AI pipeline (18.98 MB total)** directly in the browser, returns expert-verified treatment & soil plans instantly, and syncs automatically when internet returns.*

![Offline-First](https://img.shields.io/badge/Offline--First-100%25%20Airplane%20Mode-4B671C?style=for-the-badge)
![Edge AI](https://img.shields.io/badge/Edge%20AI-3%20Models%20%7C%2018.98%20MB-587529?style=for-the-badge)
![LiteRT.js](https://img.shields.io/badge/Runtime-LiteRT.js%20WASM-71951E?style=for-the-badge)
![PWA](https://img.shields.io/badge/App-Responsive%20PWA-F4BE38?style=for-the-badge&logoColor=251A00)
![FastAPI](https://img.shields.io/badge/Sync%20API-FastAPI%20%2B%20SQLite-009688?style=for-the-badge)

</div>

---

## 🚨 The Problem

Most hackathon crop apps wrap a single cloud Vision API call — **the second a farmer loses signal in the field, the app dies.** Worse, letting an LLM guess pesticide dosages risks crop damage and farmer safety.

**AgriMitra** separates the job into three rock-solid layers:
1. **Eyes (On-Device ML):** 3 custom-trained, quantized models run **100% offline** in the browser via **LiteRT.js + XNNPACK WASM** (zero CDN).
2. **Handbook (Verified Local KB):** Curated, versioned `treatments.json`, `nutrients.json`, and `regions.json` — **zero hallucinated dosages**, instant lookup, filtered by locality & season.
3. **Network (Sync + Online Copilot):** Queues scans in **IndexedDB**, syncs idempotently to **FastAPI + SQLite** on reconnect, pulls hyper-local outbreak alerts, and routes online follow-ups through a **rate-limited, cached, circuit-broken Gemini proxy**.

---

## 📸 App & Live Offline AI Results

### Responsive Home Dashboard (Desktop & Mobile PWA)
![AgriMitra Home Dashboard](docs/screenshots/home.png)

### Live 2-Stage Offline Detection Results (`YOLOv8n` → `EfficientNetB0`)
| Clustered Branch Scan — **Apple Scab (95% match)** | Responsible AI Safety Gate — **Unclear Scan Abstention** |
| :---: | :---: |
| ![Apple Scab 95% match live offline result](docs/screenshots/result-apple-scab-95.png) | ![Unclear Scan safety gate and offline symptom check](docs/screenshots/result-safety-gate.png) |

---

## 🧠 2-Stage, 3-Model Offline AI Pipeline (`18.98 MB` Total)

```mermaid
flowchart TD
    A["Farmer Camera / Gallery Photo"] --> B["Stage 0: YOLOv8n Leaf Detector\n(3.21 MB w8a32 • 320×320 • 81.5% Precision)"]
    B --> C["NMS + Top-3 Auto-Cropped Leaf Regions\n(Fallback: Multi-Crop Averaging)"]
    C --> D["Stage 1a: EfficientNetB0 — Disease & Pest\n(7.96 MB FP16 • 71 classes • 91.37% test acc)"]
    C --> E["Stage 1b: EfficientNetB0 — Nutrient Deficiency\n(7.81 MB FP16 • 11 classes • 79.58% val acc)"]
    D --> F["Confidence Gate & Safety Merger\n(Unknown Disease + Crop-Scoped Normalization)"]
    E --> F
    F -->|"Confident (Offline)"| G["Curated Local KB\ntreatments.json + nutrients.json + regions.json"]
    F -->|"Low Clarity / Unsupported"| H["Retake Guide + Offline Symptom Check\n(or Gemini Copilot when Online)"]
    G --> I["Unified Advisory Card\n(Diagnosis + Organic/Chemical Fix + Soil Care)"]
    H --> I
    I --> J["IndexedDB Persistent Queue\n(navigator.storage.persist())"]
    J -->|"On Reconnect"| K["FastAPI + SQLite Sync API\n(Idempotent Scan Sync + Outbreak Alerts)"]
```

### Trained Model Benchmarks

| Stage | Model | Size | Dataset | Verified Metric |
| :--- | :--- | :---: | :--- | :--- |
| **Stage 0** | **`YOLOv8n` Leaf Detector** (`1` class: `leaf`) | **`3.21 MB`** | 3 merged Roboflow datasets (`~24,000` files: multi-crop, Mango, Cotton) | **`81.5%` precision · `74.1%` mAP50** (`3,568` val boxes) |
| **Stage 1a** | **`EfficientNetB0` Disease & Pest** (`71` classes, `20` crops + `Unknown Disease`) | **`7.96 MB`** | `rashidthihan/plant-disease-dataset` (`28,500` balanced images) | **`91.37%` held-out test acc · `0.912` macro F1** (`4,275` unseen test imgs) |
| **Stage 1b** | **`EfficientNetB0` Nutrient Deficiency** (`11` classes: N, P, K, Fe, Mg, Mn, Zn, B, Ca, S + Healthy) | **`7.81 MB`** | 4 merged Kaggle datasets (Maize, Banana, Rice NPK, Lettuce NPK; capped at `1,500`/class) | **`79.58%` val acc** (`val_loss: 0.6076`, zero overfitting) |

> **Total offline model payload: `18.98 MB`** — precached inside the PWA Service Worker (`dist/sw.js`) alongside the local LiteRT WASM runtime.

### Live Clustered-Branch Test Results (Zero Internet)

Tested end-to-end in the browser on realistic multi-leaf clustered branch photos:

| Clustered Branch Photo | Crop Selected | Offline Result | Match % | Secondary Nutrient Note |
| :--- | :--- | :--- | :---: | :--- |
| Tomato Early Blight branch | Tomato | **Tomato — Early blight** *(exact match)* | `48%` | Potassium Deficiency (`94%`) |
| Potato Early Blight branch | Potato | **Potato — Late blight** *(blight detected)* | **`92%`** | Potassium Deficiency (`81%`) |
| Apple Scab branch | Apple | **Apple — Apple scab** *(exact match)* | **`95%`** | — |
| Mango Anthracnose branch | Mango | Mango — Gall Midge *(right crop)* | `45%` | — |
| Unrecognized / busy foliage | Auto detect | **Unclear Scan** *(abstained safely)* | — | Offline Symptom Check |

### Supported Crops (`22` Unique Crops Across Both Classifiers)
- **Tier-1 Demo Crops (`91–100%` F1 on single-leaf test set):** **Mango** (`1.000` F1 across all 8 classes!), **Jackfruit**, **Grape**, **Cotton** *(incl. Aphids pest)*, **Potato**, **Corn (Maize)**, **Apple**, **Peach**, **Cherry**, **Strawberry**, **Pepper (bell)**, **Tomato** *(10 classes incl. Spider mites)*
- **Additional Coverage:** Sugarcane, Rice, Cauliflower, Pumpkin, Orange, Blueberry, Raspberry, Soybean, plus **Banana** & **Lettuce** (nutrients) + **`Unknown Disease`** (`95.7%` precision).

---

## 🛡️ Responsible & Ethical AI Safeguards

- **Abstention over Hallucination:** Dedicated `Unknown Disease` class (`0.957` precision, `0.924` F1) + confidence thresholds prompt a retake or offline symptom check instead of guessing unsafe treatments.
- **No LLM-Invented Chemical Dosages:** Organic, chemical, and soil-care treatments come strictly from a curated, versioned local knowledge base.
- **Data Hygiene & Leakage Prevention:**
  - Model 1 is strictly pre-split & balanced (`280` train / `60` val / `60` test per class).
  - Model 2 excluded duplicate Banana `RAW` images to prevent train/test leakage, dropped ambiguous/unlabeled folders (`ALLAB`, Rice LCC `swap1–4`), and capped classes at `1,500` images for balance.
- **Transparent Limitations:** Public-to-field domain shift and weak classes (e.g., `Hispa (Rice)` `0.321` F1) are documented openly in [`models/README.md`](models/README.md).
- **Hardened API Proxy:** `api/resilience.py` protects the shared Gemini key under **100+ simultaneous users** via TTL response caching, per-IP & global sliding-window rate limits, per-IP & key cooldowns, bounded concurrency semaphore, exponential backoff retries, and a circuit breaker. API keys stay strictly inside gitignored `api/.env`.

---

## ✨ Key Features

- **100% Offline-First PWA:** Installable on mobile & desktop (with a 1-tap **"Add to Home Screen"** install HUD), Workbox Service Worker precaches models, WASM, images, and KBs.
- **10 Indian Languages (Default: हिन्दी):** Works offline across **हिन्दी, English, मराठी, தமிழ், বাংলা, తెలుగు, ગુજરાતી, ਪੰਜਾਬੀ, ಕನ್ನಡ, and മലയാളം**, with an instant switcher in Settings.
- **Automatic Offline Voice Read-Aloud:** Automatically speaks diagnoses, treatments, soil care, and nutrient notes in the selected language (`hi-IN`, `mr-IN`, `ta-IN`, `ml-IN`, etc.) via built-in browser TTS — designed for farmers of all literacy levels.
- **Plain-Language Curated Advisories:** Replaces scary Latin names with everyday common & Hindi local names across **13 Tier-1 crop treatments** and **11 nutrient fixes**, plus 1-tap WhatsApp-ready Share.
- **Hyper-Local Locality GPS:** High-accuracy Geolocation + OpenStreetMap Nominatim reverse-geocoding (`Locality, District, State ±X m`) when online, with **11-state / 19-district** Haversine offline fallback (`regions.json`).
- **Offline Queue & Auto-Sync:** Scans persist in **IndexedDB** (`navigator.storage.persist()`) and flush to `/api/sync-scans` (FastAPI + SQLite or Vercel Serverless) on reconnect.
- **Single-Project Vercel Deploy:** Includes `apps/pwa/vercel.json` and serverless functions (`apps/pwa/api/gemini-fallback.ts`, `apps/pwa/api/sync-scans.ts`) so both PWA and rate-limited Gemini proxy deploy in one click.

---

## 🛠️ Tech Stack

- **Frontend PWA:** React 18, TypeScript, Vite 6, Tailwind CSS, `vite-plugin-pwa` (Workbox), `lucide-react`
- **Edge AI Runtime:** Google **`@litertjs/core` (`2.6.0`)** + local XNNPACK WASM (zero CDN)
- **ML Training:** TensorFlow / Keras (`EfficientNetB0`), Ultralytics (`YOLOv8n`), LiteRT quantization (`FP16` / `w8a32`)
- **Backend & Sync:** Python, **FastAPI**, **SQLite**, `httpx` (pooled), `pydantic`
- **Online Copilot:** Gemini API (`gemini-3.5-flash-lite`) via protected server-side proxy

---

## 📂 Repository Structure

```text
AgriMitra/
├── README.md                  # Project showcase, benchmarks & team details
├── ARCHITECTURE.md            # Full system design, I/O contracts & Responsible AI notes
├── docs/screenshots/          # Live app & offline inference screenshots
├── models/                    # Trained .tflite exports, label orders & model card
│   ├── README.md
│   ├── agrimitra_leaf_yolo_w8a32.tflite
│   ├── agrimitra_model_fp16.tflite
│   ├── agrimitra_nutrients_fp16.tflite
│   ├── classes.json / labels.txt
│   └── nutrient_classes.json / nutrient_labels.txt
├── apps/pwa/                  # Responsive offline-first Progressive Web App
│   ├── public/models/         # Local .tflite models bundled for offline precaching
│   ├── public/litert/         # Local LiteRT.js WASM runtime (zero CDN)
│   ├── public/data/           # Curated treatments.json, nutrients.json & regions.json
│   └── src/                   # UI screens, 2-stage inference engine, IndexedDB & sync
└── api/                       # FastAPI + SQLite sync backend & Gemini proxy
    ├── main.py                # Sync, alerts & resilient Gemini endpoints
    ├── database.py            # SQLite helper with idempotent scan upserts
    ├── schema.sql             # scans & alerts table schema
    ├── resilience.py          # Rate limiter, cooldowns, TTL cache & circuit breaker
    └── .env.example           # Env configuration template (secrets stay gitignored)
```

---

## 🚀 Quickstart

### 1. Run the Offline-First PWA
```bash
cd apps/pwa
npm install
npm run dev
```
Open `http://localhost:5173/`. To test full **Airplane Mode**, run `npm run build && npm run preview`, load once, then disconnect internet.

### 2. Run the Sync & AI Proxy Backend (Optional)
```bash
cd api
pip install -r requirements.txt
cp .env.example .env   # Add GEMINI_API_KEY for online follow-up chat
uvicorn main:app --reload --port 8000
```
Interactive API docs: `http://127.0.0.1:8000/docs`

---

## 📄 Documentation
- **[`ARCHITECTURE.md`](ARCHITECTURE.md)** — Full system diagram, model I/O contracts, storage safety & roadmap
- **[`models/README.md`](models/README.md)** — Detailed training provenance, metrics & known limitations
- **[`api/README.md`](api/README.md)** — Backend endpoints & configuration

---

## 👥 Team HuntX

| Member | Role |
| :--- | :--- |
| **Rehan Ansari** | **Lead & ML** — Model architecture, dataset auditing, training, quantization & 2-stage offline Edge AI pipeline |
| **Afifa Patel** | **PWA Development & API Integration** — Offline-first Progressive Web App, IndexedDB sync & backend integration |
| **Nomaan Ali Shaikh** | **UI/UX** — Visual design system, responsive farmer-first interface & outdoor daylight usability |
| **Preetam Pandey** | **Pitching** — Storytelling, problem framing, hackathon presentation & live demo flow |

---

<div align="center">

**Built with care by Team HuntX for resilient, offline-first Indian agriculture. 🌾**

</div>
