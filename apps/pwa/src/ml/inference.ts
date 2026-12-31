import { loadAndCompile, loadLiteRt, Tensor, type CompiledModel } from '@litertjs/core';
import type { CropThumbKey, NutrientEntry, NutrientsKB, ScanRecord } from '../types';

/**
 * 2-Stage Offline LiteRT.js Pipeline (100% Airplane Mode, ~19 MB total):
 * - Stage 0: YOLOv8n 1-class ("leaf") detector (3.21 MB w8a32, [1, 320, 320, 3] RGB [0, 1])
 *     Detects individual leaf boxes on branch/clustered photos, applies NMS, and crops top leaves.
 * - Stage 1a: EfficientNetB0 Disease & Pest (7.96 MB FP16, 71 classes, 20 crops, [0, 255])
 * - Stage 1b: EfficientNetB0 Nutrient Deficiency (7.81 MB FP16, 11 classes, 4 crops, [0, 255])
 * - LiteRT WASM runtime served locally from /litert/ (zero CDN).
 */

export const DISEASE_CONF_THRESHOLD = 0.48;
export const CROP_SCOPED_CONF_THRESHOLD = 0.35;
export const NUTRIENT_CONF_THRESHOLD = 0.7;
export const NUTRIENT_SUPPORTED_CROPS = new Set(['Maize', 'Corn (maize)', 'Banana', 'Rice', 'Lettuce']);

const IMG_SIZE = 224;
const YOLO_SIZE = 320;
const YOLO_CONF_THRESHOLD = 0.25;
const YOLO_IOU_THRESHOLD = 0.45;
const MAX_LEAF_CROPS = 3;

const LEAF_DETECTOR_URL = '/models/leaf_detector/model.tflite';
const DISEASE_MODEL_URL = '/models/disease/model.tflite';
const DISEASE_CLASSES_URL = '/models/disease/classes.json';
const NUTRIENT_MODEL_URL = '/models/nutrients/model.tflite';
const NUTRIENT_CLASSES_URL = '/models/nutrients/classes.json';

interface Box {
  x1: number; // normalized [0..1]
  y1: number;
  x2: number;
  y2: number;
  score: number;
}

interface LoadedRuntime {
  leafDetector: CompiledModel | null;
  diseaseModel: CompiledModel;
  diseaseClasses: string[];
  nutrientModel: CompiledModel | null;
  nutrientClasses: string[];
  nutrientsMap: Map<string, NutrientEntry>;
}

let runtimePromise: Promise<LoadedRuntime | null> | null = null;
let litertInitialized = false;

async function ensureLiteRt(): Promise<void> {
  if (!litertInitialized) {
    await loadLiteRt('/litert/');
    litertInitialized = true;
  }
}

async function loadRuntime(): Promise<LoadedRuntime | null> {
  if (runtimePromise) return runtimePromise;

  runtimePromise = (async () => {
    try {
      await ensureLiteRt();
      const [diseaseModel, diseaseClasses, nutrientClasses, nutrientsKB] = await Promise.all([
        loadAndCompile(DISEASE_MODEL_URL, { accelerator: 'wasm' }),
        fetch(DISEASE_CLASSES_URL).then((r) => r.json() as Promise<string[]>),
        fetch(NUTRIENT_CLASSES_URL).then((r) => r.json() as Promise<string[]>),
        fetch('/data/nutrients.json').then((r) => r.json() as Promise<NutrientsKB>),
      ]);

      let nutrientModel: CompiledModel | null = null;
      try {
        nutrientModel = await loadAndCompile(NUTRIENT_MODEL_URL, { accelerator: 'wasm' });
      } catch (err) {
        console.warn('Nutrient model failed to load; continuing with disease model only:', err);
      }

      let leafDetector: CompiledModel | null = null;
      try {
        leafDetector = await loadAndCompile(LEAF_DETECTOR_URL, { accelerator: 'wasm' });
      } catch (err) {
        console.warn('YOLOv8n leaf detector failed to load; falling back to multi-crop:', err);
      }

      const nutrientsMap = new Map<string, NutrientEntry>();
      for (const entry of nutrientsKB.entries) {
        nutrientsMap.set(entry.id.toLowerCase(), entry);
        const key = entry.deficiency.split(' ')[0].toLowerCase();
        if (!nutrientsMap.has(key)) nutrientsMap.set(key, entry);
      }

      return { leafDetector, diseaseModel, diseaseClasses, nutrientModel, nutrientClasses, nutrientsMap };
    } catch (err) {
      console.error('Failed to load offline LiteRT models:', err);
      runtimePromise = null;
      return null;
    }
  })();

  return runtimePromise;
}

export interface ModelStatus {
  diseaseModelPresent: boolean;
  nutrientModelPresent: boolean;
  leafDetectorPresent: boolean;
  mode: 'tfjs-offline' | 'demo-preview';
}

export async function checkModelAvailability(): Promise<ModelStatus> {
  const check = async (url: string) => {
    try {
      const res = await fetch(url, { method: 'HEAD' });
      return res.ok;
    } catch {
      return false;
    }
  };
  const [diseaseModelPresent, nutrientModelPresent, leafDetectorPresent] = await Promise.all([
    check(DISEASE_MODEL_URL),
    check(NUTRIENT_MODEL_URL),
    check(LEAF_DETECTOR_URL),
  ]);
  return {
    diseaseModelPresent,
    nutrientModelPresent,
    leafDetectorPresent,
    mode: diseaseModelPresent ? 'tfjs-offline' : 'demo-preview',
  };
}

function parseClassLabel(rawLabel: string): { crop: string; diagnosis: string } {
  if (rawLabel === 'Unknown Disease') {
    return { crop: 'Unknown', diagnosis: 'Unknown Disease' };
  }
  const match = rawLabel.match(/^(.+?)\s*\(([^()]+(?:\([^()]+\))?)\)\s*$/);
  if (match) {
    const diagnosis = match[1].trim();
    const rawCrop = match[2].trim();
    const crop = rawCrop === 'Corn (maize)' ? 'Corn' : rawCrop;
    return { crop, diagnosis };
  }
  return { crop: 'Crop', diagnosis: rawLabel };
}

function cropMatchesSelection(parsedCrop: string, selectedCrop: string): boolean {
  const a = parsedCrop.toLowerCase();
  const b = selectedCrop.toLowerCase();
  if (a === b) return true;
  if ((a === 'corn' && b === 'maize') || (a === 'maize' && b === 'corn')) return true;
  return a.includes(b) || b.includes(a);
}

function cropToThumbKey(crop: string): CropThumbKey {
  const c = crop.toLowerCase();
  if (c.includes('mango')) return 'mango';
  if (c.includes('banana')) return 'banana';
  if (c.includes('rice') || c.includes('corn') || c.includes('maize')) return 'rice';
  if (c.includes('grape')) return 'grape';
  if (c.includes('cotton')) return 'cotton';
  if (c.includes('unknown')) return 'unclear';
  return 'tomato';
}

function slugifyId(crop: string, diagnosis: string): string {
  return `${crop}_${diagnosis}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
}

function loadImageElement(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = (e) => reject(e);
    img.src = dataUrl;
  });
}

function imageToYoloTensorData(img: HTMLImageElement): Float32Array {
  const canvas = document.createElement('canvas');
  canvas.width = YOLO_SIZE;
  canvas.height = YOLO_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');
  ctx.drawImage(img, 0, 0, YOLO_SIZE, YOLO_SIZE);
  const { data } = ctx.getImageData(0, 0, YOLO_SIZE, YOLO_SIZE);
  const out = new Float32Array(YOLO_SIZE * YOLO_SIZE * 3);
  for (let i = 0, j = 0; i < data.length; i += 4, j += 3) {
    out[j] = data[i] / 255.0; // YOLOv8 expects [0, 1] RGB float32
    out[j + 1] = data[i + 1] / 255.0;
    out[j + 2] = data[i + 2] / 255.0;
  }
  return out;
}

function boxIoU(a: Box, b: Box): number {
  const ix1 = Math.max(a.x1, b.x1);
  const iy1 = Math.max(a.y1, b.y1);
  const ix2 = Math.min(a.x2, b.x2);
  const iy2 = Math.min(a.y2, b.y2);
  const iw = Math.max(0, ix2 - ix1);
  const ih = Math.max(0, iy2 - iy1);
  const inter = iw * ih;
  const areaA = Math.max(0, a.x2 - a.x1) * Math.max(0, a.y2 - a.y1);
  const areaB = Math.max(0, b.x2 - b.x1) * Math.max(0, b.y2 - b.y1);
  const union = areaA + areaB - inter;
  return union > 0 ? inter / union : 0;
}

function applyNMS(boxes: Box[], iouThreshold: number, maxKeep: number): Box[] {
  const sorted = [...boxes].sort((a, b) => b.score - a.score);
  const kept: Box[] = [];
  for (const box of sorted) {
    if (kept.every((k) => boxIoU(k, box) < iouThreshold)) {
      kept.push(box);
      if (kept.length >= maxKeep) break;
    }
  }
  return kept;
}

async function detectLeafBoxes(detector: CompiledModel, img: HTMLImageElement): Promise<Box[]> {
  const inputData = imageToYoloTensorData(img);
  const inputTensor = new Tensor(inputData, [1, YOLO_SIZE, YOLO_SIZE, 3]);
  try {
    const outputs = await detector.run(inputTensor);
    const outWasm = await outputs[0].moveTo('wasm');
    const raw = outWasm.toTypedArray() as Float32Array;
    const shape = Array.from(outWasm.type.layout.dimensions); // expected [1, 5, N] or [1, N, 5]
    outWasm.delete();
    outputs.forEach((t) => t.delete());

    const candidates: Box[] = [];
    const dim1 = shape[1] ?? 5;
    const dim2 = shape[2] ?? Math.floor(raw.length / 5);

    const isChannelsFirst = dim1 === 5;
    const numBoxes = isChannelsFirst ? dim2 : dim1;

    // Detect if box coords are in pixels [0..320] instead of normalized [0..1]
    let maxCoord = 0;
    for (let i = 0; i < Math.min(numBoxes, 200); i++) {
      const cx = isChannelsFirst ? raw[i] : raw[i * 5];
      if (cx > maxCoord) maxCoord = cx;
    }
    const scaleDiv = maxCoord > 2 ? YOLO_SIZE : 1;

    for (let i = 0; i < numBoxes; i++) {
      const cx = (isChannelsFirst ? raw[i] : raw[i * 5]) / scaleDiv;
      const cy = (isChannelsFirst ? raw[numBoxes + i] : raw[i * 5 + 1]) / scaleDiv;
      const w = (isChannelsFirst ? raw[2 * numBoxes + i] : raw[i * 5 + 2]) / scaleDiv;
      const h = (isChannelsFirst ? raw[3 * numBoxes + i] : raw[i * 5 + 3]) / scaleDiv;
      const score = isChannelsFirst ? raw[4 * numBoxes + i] : raw[i * 5 + 4];

      if (score < YOLO_CONF_THRESHOLD || w < 0.06 || h < 0.06) continue;
      // Add subtle 8% padding around each leaf box so edges/lesions aren't clipped
      const padX = w * 0.08;
      const padY = h * 0.08;
      candidates.push({
        x1: Math.max(0, cx - w / 2 - padX),
        y1: Math.max(0, cy - h / 2 - padY),
        x2: Math.min(1, cx + w / 2 + padX),
        y2: Math.min(1, cy + h / 2 + padY),
        score,
      });
    }

    return applyNMS(candidates, YOLO_IOU_THRESHOLD, MAX_LEAF_CROPS);
  } catch (err) {
    console.warn('YOLOv8n leaf detection failed; using multi-crop fallback:', err);
    return [];
  } finally {
    inputTensor.delete();
  }
}

function rectToFloat32NHWC(
  img: HTMLImageElement,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): Float32Array {
  const canvas = document.createElement('canvas');
  canvas.width = IMG_SIZE;
  canvas.height = IMG_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  const sx = x1 * srcW;
  const sy = y1 * srcH;
  const cropW = Math.max(1, (x2 - x1) * srcW);
  const cropH = Math.max(1, (y2 - y1) * srcH);

  ctx.drawImage(img, sx, sy, cropW, cropH, 0, 0, IMG_SIZE, IMG_SIZE);
  const { data } = ctx.getImageData(0, 0, IMG_SIZE, IMG_SIZE);
  const out = new Float32Array(IMG_SIZE * IMG_SIZE * 3);
  for (let i = 0, j = 0; i < data.length; i += 4, j += 3) {
    out[j] = data[i]; // [0..255] RGB float32 for EfficientNetB0
    out[j + 1] = data[i + 1];
    out[j + 2] = data[i + 2];
  }
  return out;
}

async function runMultiCrop(
  model: CompiledModel,
  crops: Float32Array[],
  numClasses: number,
): Promise<Float32Array> {
  const avg = new Float32Array(numClasses);
  for (const rgbFloat of crops) {
    const inputTensor = new Tensor(rgbFloat, [1, IMG_SIZE, IMG_SIZE, 3]);
    try {
      const outputs = await model.run(inputTensor);
      const wasmOut = await outputs[0].moveTo('wasm');
      const probs = wasmOut.toTypedArray() as Float32Array;
      for (let i = 0; i < Math.min(probs.length, numClasses); i++) {
        avg[i] += probs[i];
      }
      wasmOut.delete();
      outputs.forEach((t) => t.delete());
    } finally {
      inputTensor.delete();
    }
  }
  if (crops.length > 0) {
    for (let i = 0; i < avg.length; i++) avg[i] /= crops.length;
  }
  return avg;
}

function argmax(arr: Float32Array | number[]): { index: number; score: number } {
  let bestIdx = 0;
  let bestVal = arr[0] ?? 0;
  for (let i = 1; i < arr.length; i++) {
    if (arr[i] > bestVal) {
      bestVal = arr[i];
      bestIdx = i;
    }
  }
  return { index: bestIdx, score: bestVal };
}

export interface AnalyzeOptions {
  selectedCrop: string;
  regionLabel: string;
  imageDataUrl?: string;
  simulateUnclear?: boolean;
}

export async function analyzeLeafPhoto(opts: AnalyzeOptions): Promise<ScanRecord> {
  const id = `scan-${Date.now()}`;
  const createdAt = new Date().toISOString();

  if (opts.simulateUnclear) {
    return {
      id,
      createdAt,
      crop: opts.selectedCrop === 'Auto' ? 'Unknown' : opts.selectedCrop,
      diagnosis: 'Unknown Disease',
      confidence: 0.41,
      isUnclear: true,
      regionLabel: opts.regionLabel,
      syncStatus: 'pending',
      thumbKey: 'unclear',
      imageDataUrl: opts.imageDataUrl,
      inferenceSource: 'tfjs-offline',
    };
  }

  // Real 2-stage on-device LiteRT.js pipeline whenever we have an actual image
  if (opts.imageDataUrl) {
    const runtime = await loadRuntime();
    if (runtime) {
      const img = await loadImageElement(opts.imageDataUrl);

      // Stage 0: YOLOv8n leaf bounding-box detection & auto-crop
      const detectedBoxes = runtime.leafDetector
        ? await detectLeafBoxes(runtime.leafDetector, img)
        : [];

      const crops: Float32Array[] =
        detectedBoxes.length > 0
          ? detectedBoxes.map((b) => rectToFloat32NHWC(img, b.x1, b.y1, b.x2, b.y2))
          : [
              // Fallback multi-crop if YOLO finds no clear box
              rectToFloat32NHWC(img, 0, 0, 1, 1),
              rectToFloat32NHWC(img, 0.1, 0.1, 0.9, 0.9),
              rectToFloat32NHWC(img, 0.2, 0.2, 0.8, 0.8),
            ];

      // Stage 1: Disease & Pest + Nutrient Deficiency on auto-cropped leaf regions
      const diseaseProbs = await runMultiCrop(
        runtime.diseaseModel,
        crops,
        runtime.diseaseClasses.length,
      );
      const nutrientProbs = runtime.nutrientModel
        ? await runMultiCrop(runtime.nutrientModel, crops, runtime.nutrientClasses.length)
        : null;

      let chosenIdx = 0;
      let chosenScore = 0;
      let isUnclear = false;

      if (opts.selectedCrop !== 'Auto') {
        const matchingIndices: number[] = [];
        for (let i = 0; i < runtime.diseaseClasses.length; i++) {
          const lbl = runtime.diseaseClasses[i];
          if (lbl === 'Unknown Disease') continue;
          const p = parseClassLabel(lbl);
          if (cropMatchesSelection(p.crop, opts.selectedCrop)) {
            matchingIndices.push(i);
          }
        }
        if (matchingIndices.length > 0) {
          const sum = matchingIndices.reduce((acc, idx) => acc + diseaseProbs[idx], 0);
          chosenIdx = matchingIndices[0];
          let bestRaw = diseaseProbs[chosenIdx];
          for (const idx of matchingIndices) {
            if (diseaseProbs[idx] > bestRaw) {
              bestRaw = diseaseProbs[idx];
              chosenIdx = idx;
            }
          }
          chosenScore = sum > 0 ? bestRaw / sum : 0;
          isUnclear = chosenScore < CROP_SCOPED_CONF_THRESHOLD;
        } else {
          const best = argmax(diseaseProbs);
          chosenIdx = best.index;
          chosenScore = best.score;
          isUnclear =
            runtime.diseaseClasses[chosenIdx] === 'Unknown Disease' ||
            chosenScore < DISEASE_CONF_THRESHOLD;
        }
      } else {
        const best = argmax(diseaseProbs);
        chosenIdx = best.index;
        chosenScore = best.score;
        isUnclear =
          runtime.diseaseClasses[chosenIdx] === 'Unknown Disease' ||
          chosenScore < DISEASE_CONF_THRESHOLD;
      }

      const rawDiseaseLabel = runtime.diseaseClasses[chosenIdx] ?? 'Unknown Disease';
      const parsed = parseClassLabel(rawDiseaseLabel);

      // Compute best non-Unknown candidate so the Unclear screen can still offer a one-tap closest match
      let topGuess: ScanRecord['topGuess'];
      if (isUnclear) {
        let gIdx = -1;
        let gScore = -1;
        for (let i = 0; i < runtime.diseaseClasses.length; i++) {
          const lbl = runtime.diseaseClasses[i];
          if (lbl === 'Unknown Disease') continue;
          if (diseaseProbs[i] > gScore) {
            gScore = diseaseProbs[i];
            gIdx = i;
          }
        }
        if (gIdx >= 0) {
          const gp = parseClassLabel(runtime.diseaseClasses[gIdx]);
          topGuess = {
            crop: gp.crop,
            diagnosis: gp.diagnosis,
            treatmentId: slugifyId(gp.crop, gp.diagnosis),
            confidence: gScore,
          };
        }
      }

      let nutrientNote: ScanRecord['nutrientNote'] | undefined;
      if (nutrientProbs) {
        const nBest = argmax(nutrientProbs);
        const nutrientLabel = runtime.nutrientClasses[nBest.index] ?? 'Healthy';
        if (nutrientLabel !== 'Healthy' && nBest.score >= NUTRIENT_CONF_THRESHOLD) {
          const entry = runtime.nutrientsMap.get(nutrientLabel.toLowerCase());
          nutrientNote = {
            deficiency: `${nutrientLabel} Deficiency (${Math.round(nBest.score * 100)}%)`,
            detail: entry
              ? `${entry.summary} ${entry.soilFix}`
              : `Possible ${nutrientLabel} deficiency detected. Apply balanced soil nutrition or confirm with a local soil test.`,
          };
        }
      }

      return {
        id,
        createdAt,
        crop: parsed.crop,
        diagnosis: parsed.diagnosis,
        treatmentId: slugifyId(parsed.crop, parsed.diagnosis),
        confidence: chosenScore,
        isUnclear,
        topGuess,
        nutrientNote,
        regionLabel: opts.regionLabel,
        syncStatus: 'pending',
        thumbKey: isUnclear ? 'unclear' : cropToThumbKey(parsed.crop),
        imageDataUrl: opts.imageDataUrl,
        inferenceSource: 'tfjs-offline',
      };
    }
  }

  // Fallback specimen preview when user taps Shutter with no camera/uploaded image
  const status = await checkModelAvailability();
  const sampleCrop = opts.selectedCrop === 'Auto' ? 'Tomato' : opts.selectedCrop;
  const fallbackKey = sampleCrop.toLowerCase();
  const treatmentId =
    fallbackKey === 'mango'
      ? 'mango_anthracnose'
      : fallbackKey === 'grape'
        ? 'grape_downy_mildew'
        : fallbackKey === 'cotton'
          ? 'cotton_aphids'
          : fallbackKey === 'rice'
            ? 'rice_leaf_blast'
            : 'tomato_early_blight';

  return {
    id,
    createdAt,
    crop: sampleCrop,
    diagnosis:
      treatmentId === 'mango_anthracnose'
        ? 'Anthracnose'
        : treatmentId === 'grape_downy_mildew'
          ? 'Downy Mildew'
          : treatmentId === 'cotton_aphids'
            ? 'Aphids & Sucking Pests'
            : treatmentId === 'rice_leaf_blast'
              ? 'Leaf Blast'
              : 'Early Blight',
    treatmentId,
    confidence: 0.89,
    isUnclear: false,
    regionLabel: opts.regionLabel,
    syncStatus: 'pending',
    thumbKey: cropToThumbKey(sampleCrop),
    inferenceSource: status.mode,
  };
}
