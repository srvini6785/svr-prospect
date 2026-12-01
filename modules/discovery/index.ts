export interface DiscoveryFilters {
  country?: string; state?: string; city?: string; neighborhood?: string;
  radiusKm?: number; cnae?: string; segment?: string; size?: string;
  status?: string; hasWebsite?: boolean; minScore?: number;
}

export interface BusinessCandidate {
  legalName: string; tradeName?: string; country: string; state?: string; city?: string;
  neighborhood?: string; address?: string; phone?: string; email?: string; website?: string;
  cnae?: string; segment?: string; size?: string; source: string; sourceRef?: string;
  license?: string; confidence: number;
}

export function normalizePhone(raw?: string): string | undefined {
  if (!raw) return undefined;
  return raw.replace(/\D/g, '');
}

export function normalizeDomain(raw?: string): string | undefined {
  if (!raw) return undefined;
  try { return new URL(raw.startsWith('http') ? raw : 'https://' + raw).hostname.toLowerCase(); }
  catch { return undefined; }
}

export function dedupeKey(b: BusinessCandidate): string {
  const phone = normalizePhone(b.phone) ?? '';
  const domain = normalizeDomain(b.website) ?? '';
  return `${b.country}|${b.legalName.toLowerCase().trim()}|${phone}|${domain}`;
}

export async function runDiscovery(filters: DiscoveryFilters): Promise<BusinessCandidate[]> {
  // adapters: CNPJ, OSM, CSV/JSON. Zero-budget: only free sources enabled.
  const results: BusinessCandidate[] = [];
  // placeholder adapter hook; real adapters registered elsewhere
  return results;
}
