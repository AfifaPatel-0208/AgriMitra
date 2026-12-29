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
  if (id) {
    const exact = kb.entries.find((e) => e.id === id);
    if (exact) return exact;
  }
  if (crop) {
    const byCrop = kb.entries.find((e) => e.crop.toLowerCase() === crop.toLowerCase());
    if (byCrop) return byCrop;
  }
  return kb.entries[0];
}

export function getAlertsForRegion(regions: RegionsKB, sel: RegionSelection): RegionalAlert[] {
  const state = regions.states.find((s) => s.name === sel.stateName);
  const district = state?.districts.find((d) => d.name === sel.districtName);
  return district?.alerts ?? regions.states[0]?.districts[0]?.alerts ?? [];
}

export function findNearestDistrict(
  regions: RegionsKB,
  lat: number,
  lng: number,
): RegionSelection | null {
  let best: { sel: RegionSelection; dist2: number } | null = null;
  for (const state of regions.states) {
    for (const d of state.districts as District[]) {
      const dist2 = (d.lat - lat) ** 2 + (d.lng - lng) ** 2;
      if (!best || dist2 < best.dist2) {
        best = {
          sel: { stateName: state.name, stateCode: state.code, districtName: d.name },
          dist2,
        };
      }
    }
  }
  return best?.sel ?? null;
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
