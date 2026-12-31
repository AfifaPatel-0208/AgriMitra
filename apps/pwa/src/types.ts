export type RouteId =
  | 'home'
  | 'scan'
  | 'advisory'
  | 'retake'
  | 'history'
  | 'alerts'
  | 'chat'
  | 'settings';

export type SyncStatus = 'pending' | 'synced';

export type CropThumbKey = 'tomato' | 'mango' | 'banana' | 'rice' | 'grape' | 'cotton' | 'unclear';

export interface TreatmentTab {
  title: string;
  instruction: string;
  meta: string;
}

export interface TreatmentEntry {
  id: string;
  crop: string;
  disease: string;
  scientificName: string;
  category: string;
  summary: string;
  symptoms: string[];
  organic: TreatmentTab;
  chemical: TreatmentTab;
  prevention: TreatmentTab;
  soilCare: string;
  seasonTag: string;
}

export interface NutrientEntry {
  id: string;
  crop: string;
  deficiency: string;
  summary: string;
  soilFix: string;
  organicFix: string;
  tip: string;
}

export interface RegionalAlert {
  id: string;
  severity: 'high' | 'watch' | 'seasonal';
  blocks: string;
  crop: string;
  title: string;
  message: string;
}

export interface District {
  name: string;
  lat: number;
  lng: number;
  alerts: RegionalAlert[];
}

export interface RegionState {
  name: string;
  code: string;
  districts: District[];
}

export interface RegionsKB {
  version: string;
  lastSynced: string;
  states: RegionState[];
}

export interface TreatmentsKB {
  version: string;
  entries: TreatmentEntry[];
}

export interface NutrientsKB {
  version: string;
  supportedCrops: string[];
  entries: NutrientEntry[];
}

export interface ScanRecord {
  id: string;
  createdAt: string;
  crop: string;
  diagnosis: string;
  treatmentId?: string;
  confidence: number;
  isUnclear: boolean;
  topGuess?: {
    crop: string;
    diagnosis: string;
    treatmentId: string;
    confidence: number;
  };
  nutrientNote?: {
    deficiency: string;
    detail: string;
  };
  regionLabel: string;
  syncStatus: SyncStatus;
  thumbKey: CropThumbKey;
  imageDataUrl?: string;
  inferenceSource: 'tfjs-offline' | 'demo-preview';
}

export interface RegionSelection {
  stateName: string;
  stateCode: string;
  districtName: string;
}
