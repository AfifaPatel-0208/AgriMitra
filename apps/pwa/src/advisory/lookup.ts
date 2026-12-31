import type { District, NutrientsKB, RegionsKB, RegionalAlert, RegionSelection, TreatmentEntry, TreatmentsKB } from '../types';

export interface LoadedKnowledgeBase {
  treatments: TreatmentsKB;
  nutrients: NutrientsKB;
  regions: RegionsKB;
}

export async function loadKnowledgeBase(): Promise<LoadedKnowledgeBase> {
  const [treatments, nutrients, regions] = await Promise.all([
    fetch('/data/treatments.json').then((r) => r.json() as Promise<TreatmentsKB>),
    fetch('/data/nutrients.json').then((r) => r.json() as Promise<NutrientsKB>),
    fetch('/data/regions.json').then((r) => r.json() as Promise<RegionsKB>),
  ]);
  return { treatments, nutrients, regions };
}

export function findTreatment(kb: TreatmentsKB, id?: string, crop?: string): TreatmentEntry {
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');

  if (id) {
    const exact = kb.entries.find((e) => e.id === id);
    if (exact) return exact;

    // Match normalized crop + disease names from the real 71-class model output
    const targetNorm = norm(id);
    const fuzzy = kb.entries.find(
      (e) =>
        norm(`${e.crop}_${e.disease}`) === targetNorm ||
        targetNorm.includes(norm(e.id)) ||
        norm(e.id).includes(targetNorm),
    );
    if (fuzzy) return fuzzy;

    // Clean offline advisory card when the trained model detects a healthy leaf
    if (targetNorm.includes('healthy')) {
      const displayCrop = crop || 'Crop';
      return {
        id: id,
        crop: displayCrop,
        disease: 'Healthy',
        scientificName: 'No active pathogen detected',
        category: 'Healthy foliage',
        summary: `This ${displayCrop} leaf looks healthy with no strong disease or pest symptoms detected offline.`,
        symptoms: [],
        organic: {
          title: 'Maintain Preventive Care',
          instruction: 'Continue regular field scouting and apply light compost tea or neem oil preventively only during humid weather.',
          meta: 'No curative spray required',
        },
        chemical: {
          title: 'No Chemical Spray Needed',
          instruction: 'Avoid unnecessary pesticide sprays on healthy foliage to save cost and protect beneficial insects.',
          meta: 'Check canopy again in 7 days',
        },
        prevention: {
          title: 'Routine Canopy & Water Hygiene',
          instruction: 'Keep good airflow between rows, irrigate at the root zone in the morning, and clear fallen leaf debris.',
          meta: 'Balanced nutrition reduces disease risk',
        },
        soilCare: 'Maintain soil organic matter with compost/FYM and balanced NPK doses for strong natural immunity.',
        seasonTag: 'Healthy monitoring',
      };
    }
  }

  if (crop) {
    // Only fall back to a same-crop entry when no specific different disease ID was requested.
    if (!id) {
      const byCrop = kb.entries.find((e) => e.crop.toLowerCase() === crop.toLowerCase());
      if (byCrop) return byCrop;
    }

    // Safe fallback advisory when a real model class is not yet individually listed in treatments.json
    const readableIssue = id
      ? id.replace(new RegExp(`^${norm(crop)}_?`), '').replace(/_/g, ' ').trim() || 'Detected Stress'
      : 'Detected Stress';
    return {
      id: id || `${norm(crop)}_general`,
      crop,
      disease: readableIssue.replace(/\b\w/g, (c) => c.toUpperCase()),
      scientificName: 'Offline model match',
      category: 'Plant health advisory',
      summary: `AgriMitra's offline model flagged ${readableIssue} on ${crop}. Follow safe first-response hygiene below and confirm severe cases with your local KVK officer.`,
      symptoms: [],
      organic: {
        title: 'Safe First-Response Bio Care',
        instruction: 'Prune and isolate severely affected leaves. Spray neem oil (3–5 mL/L water) in the late afternoon to slow spread.',
        meta: 'Safe low-risk first step while monitoring',
      },
      chemical: {
        title: 'Verify Before Chemical Spray',
        instruction: 'Confirm exact label dosage with your local agriculture office / KVK before applying synthetic fungicides or insecticides.',
        meta: 'Avoid unverified chemical mixtures',
      },
      prevention: {
        title: 'Sanitation & Airflow',
        instruction: 'Avoid overhead evening watering, disinfect pruning tools, and monitor surrounding plants over the next 5–7 days.',
        meta: 'Early containment prevents field-wide loss',
      },
      soilCare: 'Keep soil evenly moist (not waterlogged) and avoid heavy excess urea during active leaf stress.',
      seasonTag: 'General field protocol',
    };
  }

  return kb.entries[0];
}

export function getAlertsForRegion(regions: RegionsKB, sel: RegionSelection): RegionalAlert[] {
  const state = regions.states.find((s) => s.name === sel.stateName);
  const district = state?.districts.find((d) => d.name === sel.districtName);
  return district?.alerts ?? state?.districts[0]?.alerts ?? regions.states[0]?.districts[0]?.alerts ?? [];
}

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function findNearestDistrict(
  regions: RegionsKB,
  lat: number,
  lng: number,
): (RegionSelection & { distanceKm: number }) | null {
  let best: { sel: RegionSelection; distanceKm: number } | null = null;
  for (const state of regions.states) {
    for (const d of state.districts as District[]) {
      const distanceKm = haversineKm(lat, lng, d.lat, d.lng);
      if (!best || distanceKm < best.distanceKm) {
        best = {
          sel: { stateName: state.name, stateCode: state.code, districtName: d.name },
          distanceKm,
        };
      }
    }
  }
  return best ? { ...best.sel, distanceKm: Math.round(best.distanceKm) } : null;
}

export function matchOfflineSymptoms(kb: TreatmentsKB, selectedSymptomIds: string[]): TreatmentEntry[] {
  if (selectedSymptomIds.length === 0) return [];
  return kb.entries
    .map((entry) => ({
      entry,
      hits: entry.symptoms.filter((s) => selectedSymptomIds.includes(s)).length,
    }))
    .filter((x) => x.hits > 0)
    .sort((a, b) => b.hits - a.hits)
    .map((x) => x.entry);
}

export function formatShortDate(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleString('en-IN', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}
