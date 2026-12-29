import type { CropThumbKey, ScanRecord } from '../types';

/**
 * Model I/O contract (from ARCHITECTURE.md):
 * - Input tensor: [1, 224, 224, 3] RGB float32 in [0, 255] — do NOT divide by 255!
 * - Model 1 (Disease & Pest, 71 classes, 20 crops, 8.0 MB FP16): gate >= 0.60 and !== 'Unknown Disease'
 * - Model 2 (Nutrient Deficiency, 11 classes, 4 crops, 7.8 MB FP16): crop-scoped to Maize/Banana/Rice/Lettuce, gate >= 0.70 and !== 'Healthy'
 *
 * Until Rehan pushes converted TF.js weights into /public/models/, this module
 * honestly reports preview mode and lets you test both confident and safety-gate flows.
 */

export const DISEASE_CONF_THRESHOLD = 0.6;
export const NUTRIENT_CONF_THRESHOLD = 0.7;
export const NUTRIENT_SUPPORTED_CROPS = new Set(['Maize', 'Banana', 'Rice', 'Lettuce']);

export interface ModelStatus {
  diseaseModelPresent: boolean;
  nutrientModelPresent: boolean;
  mode: 'tfjs-offline' | 'demo-preview';
}

export async function checkModelAvailability(): Promise<ModelStatus> {
  const check = async (url: string) => {
    try {
      const res = await fetch(url, { method: 'HEAD' });
      return res.ok && (res.headers.get('content-type') || '').includes('json');
    } catch {
      return false;
    }
  };
  const [diseaseModelPresent, nutrientModelPresent] = await Promise.all([
    check('/models/disease/model.json'),
    check('/models/nutrients/model.json'),
  ]);
  return {
    diseaseModelPresent,
    nutrientModelPresent,
    mode: diseaseModelPresent ? 'tfjs-offline' : 'demo-preview',
  };
}

export interface AnalyzeOptions {
  selectedCrop: string; // 'Auto' or specific crop name
  regionLabel: string;
  imageDataUrl?: string;
  simulateUnclear?: boolean;
}

export async function analyzeLeafPhoto(opts: AnalyzeOptions): Promise<ScanRecord> {
  const status = await checkModelAvailability();
  const id = `scan-${Date.now()}`;
  const createdAt = new Date().toISOString();

  // Safety-gate preview path (triggers Screen 4: Retake & Offline Symptom Check)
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
      inferenceSource: status.mode,
    };
  }

  // Pick realistic sample result scoped to selected crop (placeholder until TF.js weights land)
  const cropMap: Record<
    string,
    { crop: string; diagnosis: string; treatmentId?: string; conf: number; thumbKey: CropThumbKey; nutrient?: { deficiency: string; detail: string } }
  > = {
    Auto: {
      crop: 'Tomato',
      diagnosis: 'Early Blight',
      treatmentId: 'tomato_early_blight',
      conf: 0.89,
      thumbKey: 'tomato',
      nutrient: {
        deficiency: 'Mild Nitrogen Note',
        detail: 'Mild lower-leaf yellowing suggests low Nitrogen. Avoid excess urea during active fungal spread.',
      },
    },
    Tomato: {
      crop: 'Tomato',
      diagnosis: 'Early Blight',
      treatmentId: 'tomato_early_blight',
      conf: 0.89,
      thumbKey: 'tomato',
    },
    Mango: {
      crop: 'Mango',
      diagnosis: 'Anthracnose',
      treatmentId: 'mango_anthracnose',
      conf: 0.84,
      thumbKey: 'mango',
    },
    Grape: {
      crop: 'Grape',
      diagnosis: 'Downy Mildew',
      treatmentId: 'grape_downy_mildew',
      conf: 0.86,
      thumbKey: 'grape',
    },
    Cotton: {
      crop: 'Cotton',
      diagnosis: 'Aphids & Sucking Pests',
      treatmentId: 'cotton_aphids',
      conf: 0.82,
      thumbKey: 'cotton',
    },
    Rice: {
      crop: 'Rice',
      diagnosis: 'Leaf Blast',
      treatmentId: 'rice_leaf_blast',
      conf: 0.76,
      thumbKey: 'rice',
      nutrient: {
        deficiency: 'Zinc (Zn) Check',
        detail: 'Rusty patches near older blades can overlap with Zn deficiency. Verify 2–3 weeks post-transplant.',
      },
    },
    Banana: {
      crop: 'Banana',
      diagnosis: 'Potassium Deficiency',
      conf: 0.78,
      thumbKey: 'banana',
      nutrient: {
        deficiency: 'Potassium (K) Deficiency',
        detail: 'Scorched margins on older leaves. Apply split SOP/MOP doses or wood ash with compost.',
      },
    },
    Maize: {
      crop: 'Maize',
      diagnosis: 'Nitrogen Deficiency',
      conf: 0.81,
      thumbKey: 'rice',
      nutrient: {
        deficiency: 'Nitrogen (N) Deficiency',
        detail: 'V-shaped yellowing along older midribs. Side-dress urea or apply vermicompost drench.',
      },
    },
    Lettuce: {
      crop: 'Lettuce',
      diagnosis: 'Magnesium Deficiency',
      conf: 0.74,
      thumbKey: 'tomato',
      nutrient: {
        deficiency: 'Magnesium (Mg) Deficiency',
        detail: 'Interveinal yellowing on outer older leaves. Apply Epsom salt foliar spray (5 g/L).',
      },
    },
    Potato: {
      crop: 'Tomato',
      diagnosis: 'Early Blight',
      treatmentId: 'tomato_early_blight',
      conf: 0.83,
      thumbKey: 'tomato',
    },
  };

  const match = cropMap[opts.selectedCrop] ?? cropMap.Auto;
  const allowNutrient = NUTRIENT_SUPPORTED_CROPS.has(match.crop) || opts.selectedCrop === 'Auto';

  return {
    id,
    createdAt,
    crop: match.crop,
    diagnosis: match.diagnosis,
    treatmentId: match.treatmentId,
    confidence: match.conf,
    isUnclear: match.conf < DISEASE_CONF_THRESHOLD,
    nutrientNote: allowNutrient ? match.nutrient : undefined,
    regionLabel: opts.regionLabel,
    syncStatus: 'pending',
    thumbKey: match.thumbKey,
    imageDataUrl: opts.imageDataUrl,
    inferenceSource: status.mode,
  };
}
