export interface DiscoveryFilters {
  city?: string;
  segment?: string;
  status?: string;
  limit?: number;
}

export interface DiscoveredCompany {
  name: string;
  segment: string;
  city: string;
  state: string;
  status: string;
  confidence: number;
  score: number;
  phone: string;
  hasWhatsapp: boolean;
  source: string;
  sourceId?: string;
  sourceUrl?: string;
  sourceDate?: string;
  evidence: string[];
  osmId?: string;
  address?: string;
  lat?: number;
  lon?: number;
  website?: string;
  email?: string;
  instagram?: string;
  mapsUrl?: string;
}

interface GeoPoint {
  lat: number;
  lon: number;
  displayName: string;
  city: string;
  state: string;
  bbox: [number, number, number, number]; // south, north, west, east
}

interface RawPlace {
  name: string;
  lat?: number;
  lon?: number;
  tags: Record<string, string>;
  osmType?: string;
  osmId?: string | number;
  source: string;
  sourceUrl?: string;
}

const UA = 'SVR-Prospect/1.0 (+https://svr-prospect.mcviniciussto.workers.dev)';
const NOMINATIM = 'https://nominatim.openstreetmap.org/search';
const NOMINATIM_LOOKUP = 'https://nominatim.openstreetmap.org/lookup';
const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://z.overpass-api.de/api/interpreter',
];
const PHOTON = 'https://photon.komoot.io/api/';

const SEGMENT_TAGS: Record<string, string[]> = {
  alimentacao: ['amenity=restaurant', 'amenity=cafe', 'amenity=fast_food', 'amenity=bar', 'amenity=bakery', 'shop=bakery', 'shop=convenience'],
  beleza: ['shop=hairdresser', 'shop=beauty', 'shop=cosmetics', 'amenity=barbershop'],
  saude: ['amenity=clinic', 'amenity=dentist', 'amenity=doctors', 'amenity=pharmacy', 'healthcare=*'],
  educacao: ['amenity=school', 'amenity=college', 'amenity=kindergarten', 'amenity=training', 'amenity=university'],
  automotivo: ['shop=car_repair', 'shop=car', 'shop=car_parts', 'shop=motorcycle', 'amenity=fuel'],
  varejo: ['shop=supermarket', 'shop=clothes', 'shop=convenience', 'shop=department_store', 'shop=variety_store'],
  servicos: ['office=*', 'craft=*', 'shop=*'],
  tecnologia: ['office=it', 'office=software', 'office=company', 'shop=computer'],
  construcao: ['shop=hardware', 'shop=doityourself', 'craft=builder', 'craft=electrician', 'craft=plumber'],
  imobiliaria: ['office=estate_agent', 'office=property_management'],
  pet: ['shop=pet', 'amenity=veterinary', 'shop=pet_grooming'],
  fitness: ['leisure=fitness_centre', 'leisure=sports_centre', 'amenity=gym'],
};

const SEGMENT_KEYWORDS: Record<string, string[]> = {
  alimentacao: ['restaurante', 'lanchonete', 'padaria', 'cafe', 'comida', 'pizza', 'hamburguer', 'mercado'],
  beleza: ['barbearia', 'salao de beleza', 'cabeleireiro', 'estetica', 'manicure'],
  saude: ['clinica', 'dentista', 'farmacia', 'consultorio', 'medico', 'fisioterapia'],
  educacao: ['escola', 'curso', 'treinamento', 'faculdade'],
  automotivo: ['oficina', 'auto pecas', 'mecanica', 'lava car'],
  varejo: ['loja', 'mercado', 'supermercado', 'comercio'],
  servicos: ['empresa', 'servicos', 'escritorio'],
  tecnologia: ['informatica', 'software', 'tecnologia'],
  construcao: ['construcao', 'materiais', 'reforma'],
  imobiliaria: ['imobiliaria', 'imoveis'],
  pet: ['pet shop', 'veterinaria'],
  fitness: ['academia', 'crossfit', 'fitness'],
};

function normalizeText(v: string): string {
  return v
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}

function withTimeout(ms: number): { signal?: AbortSignal; cleanup: () => void } {
  try {
    const fn = (AbortSignal as any)?.timeout;
    if (typeof fn === 'function') return { signal: fn(ms), cleanup: () => {} };
  } catch { /* ignore */ }
  try {
    if (typeof AbortController !== 'undefined') {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), ms);
      return { signal: ctrl.signal, cleanup: () => clearTimeout(t) };
    }
  } catch { /* ignore */ }
  return { cleanup: () => {} };
}

async function fetchJson(url: string, init: RequestInit = {}, timeoutMs = 15000): Promise<any> {
  const t = withTimeout(timeoutMs);
  try {
    const res = await fetch(url, { ...init, signal: init.signal ?? t.signal });
    const text = await res.text();
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} ${res.statusText} em ${new URL(url).hostname}: ${text.slice(0, 140)}`);
    }
    try {
      return JSON.parse(text);
    } catch {
      throw new Error(`Resposta inválida de ${new URL(url).hostname}`);
    }
  } finally {
    t.cleanup();
  }
}

function segmentKey(segment: string): string {
  const n = normalizeText(segment);
  if (n.includes('barbear') || n.includes('cabel') || n.includes('salao') || n.includes('estet') || n.includes('beleza') || n.includes('manicure')) return 'beleza';
  if (n.includes('restaur') || n.includes('lanch') || n.includes('padar') || n.includes('cafe') || n.includes('comida') || n.includes('pizza') || n.includes('burger') || n.includes('aliment')) return 'alimentacao';
  if (n.includes('clinic') || n.includes('odonto') || n.includes('dent') || n.includes('medic') || n.includes('saude') || n.includes('farm') || n.includes('fisio')) return 'saude';
  if (n.includes('academ') || n.includes('fit') || n.includes('cross') || n.includes('gym')) return 'fitness';
  if (n.includes('pet') || n.includes('vet')) return 'pet';
  if (n.includes('auto') || n.includes('mecan') || n.includes('carro') || n.includes('oficina')) return 'automotivo';
  if (n.includes('imob') || n.includes('imovel')) return 'imobiliaria';
  if (n.includes('constru') || n.includes('reforma') || n.includes('material') || n.includes('obra')) return 'construcao';
  if (n.includes('escola') || n.includes('curso') || n.includes('treina') || n.includes('educa')) return 'educacao';
  if (n.includes('tec') || n.includes('software') || n.includes('informat')) return 'tecnologia';
  if (n.includes('loja') || n.includes('varejo') || n.includes('comerc') || n.includes('mercado')) return 'varejo';
  if (n.includes('servic')) return 'servicos';
  return 'servicos';
}

function segmentToTags(segment: string): string[] {
  const key = segmentKey(segment);
  return SEGMENT_TAGS[key] ?? SEGMENT_TAGS['servicos'] ?? ['shop'];
}

function segmentToKeyword(segment: string): string {
  const key = segmentKey(segment);
  const kws = SEGMENT_KEYWORDS[key] || [segment];
  // prefer the original segment text if it's meaningful, else first keyword
  const raw = String(segment || '').trim();
  if (raw.length >= 3) return raw;
  return kws[0] || 'empresa';
}

function inferSegment(tags: Record<string, string>, fallback: string): string {
  const v = (k: string) => tags[k] || '';
  if (['hairdresser', 'beauty', 'cosmetics'].includes(v('shop')) || v('amenity') === 'barbershop' || v('amenity') === 'beauty') return 'Beleza';
  if (['restaurant', 'cafe', 'fast_food', 'bar', 'pub', 'bakery', 'food_court', 'ice_cream'].includes(v('amenity')) || ['bakery', 'convenience', 'supermarket', 'butcher', 'deli', 'pastry'].includes(v('shop'))) return 'Alimentação';
  if (['clinic', 'dentist', 'doctors', 'pharmacy', 'hospital', 'veterinary'].includes(v('amenity')) || tags['healthcare']) return 'Saúde';
  if (['school', 'college', 'kindergarten', 'university', 'training', 'language_school'].includes(v('amenity'))) return 'Educação';
  if (['car_repair', 'car', 'car_parts', 'motorcycle', 'tyres'].includes(v('shop')) || v('amenity') === 'fuel') return 'Automotivo';
  if (v('leisure') === 'fitness_centre' || v('amenity') === 'gym' || v('leisure') === 'sports_centre' || v('sport') === 'fitness') return 'Fitness';
  if (['pet', 'pet_grooming'].includes(v('shop')) || v('amenity') === 'veterinary') return 'Pet';
  if (v('office') === 'estate_agent') return 'Imobiliária';
  if (['hardware', 'doityourself', 'trade'].includes(v('shop')) || ['builder', 'electrician', 'plumber', 'carpenter'].includes(v('craft'))) return 'Construção';
  if (['it', 'software', 'computer', 'telecommunication'].includes(v('office')) || v('shop') === 'computer') return 'Tecnologia';
  if (tags['office'] || tags['craft']) return 'Serviços';
  if (tags['shop']) return 'Varejo';
  const key = segmentKey(fallback);
  const labels: Record<string, string> = { beleza: 'Beleza', alimentacao: 'Alimentação', saude: 'Saúde', educacao: 'Educação', automotivo: 'Automotivo', fitness: 'Fitness', pet: 'Pet', imobiliaria: 'Imobiliária', construcao: 'Construção', tecnologia: 'Tecnologia', varejo: 'Varejo', servicos: 'Serviços' };
  return labels[key] || fallback || 'Serviços';
}

async function geocodeCity(cityInput: string): Promise<GeoPoint> {
  const q = String(cityInput || '').trim();
  if (!q) throw new Error('Informe uma cidade ou região para pesquisar.');
  const params = new URLSearchParams({
    q: q.includes('Brasil') || /brazil/i.test(q) ? q : `${q}, Brasil`,
    format: 'jsonv2',
    addressdetails: '1',
    limit: '1',
    countrycodes: 'br',
  });
  const data = await fetchJson(`${NOMINATIM}?${params.toString()}`, {
    headers: { 'User-Agent': UA, 'Accept-Language': 'pt-BR,pt;q=0.9' },
  }, 12000);
  if (!Array.isArray(data) || !data[0]) {
    throw new Error(`Não encontrei a cidade/região "${q}". Tente no formato "Cidade, UF" (ex: Colombo, PR).`);
  }
  const hit = data[0];
  const addr = hit.address || {};
  const city = addr.city || addr.town || addr.municipality || addr.village || addr.city_district || addr.county || String(hit.display_name || q).split(',')[0]?.trim() || q;
  const state = String(addr.state_code || addr['ISO3166-2-lvl4']?.split('-')[1] || addr.state || '').toUpperCase().slice(0, 2);
  const bb = Array.isArray(hit.boundingbox) ? hit.boundingbox.map((n: string) => Number(n)) : [];
  const bbox: [number, number, number, number] = bb.length === 4 && bb.every((n: number) => Number.isFinite(n))
    ? [bb[0], bb[1], bb[2], bb[3]]
    : [Number(hit.lat) - 0.08, Number(hit.lat) + 0.08, Number(hit.lon) - 0.08, Number(hit.lon) + 0.08];
  return {
    lat: Number(hit.lat),
    lon: Number(hit.lon),
    displayName: String(hit.display_name || q),
    city: String(city).slice(0, 80),
    state: state || 'PR',
    bbox,
  };
}

function clampBbox(geo: GeoPoint): [number, number, number, number] {
  const [south, north, west, east] = geo.bbox;
  const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
  const cy = (south + north) / 2;
  const cx = (west + east) / 2;
  const halfLat = clamp((north - south) / 2, 0.01, 0.12);
  const halfLon = clamp((east - west) / 2, 0.01, 0.12);
  return [cy - halfLat, cy + halfLat, cx - halfLon, cx + halfLon];
}

function buildOverpassQuery(geo: GeoPoint, tags: string[], limit: number): string {
  const [s, n, w, e] = clampBbox(geo).map((v) => v.toFixed(6)) as [string, string, string, string];
  const bbox = `${s},${w},${n},${e}`;
  const filters = tags.flatMap((tag) => {
    const [k, v] = tag.split('=');
    if (!k) return [] as string[];
    if (v === '*') {
      return [
        `node["${k}"]["name"](${bbox});`,
        `way["${k}"]["name"](${bbox});`,
        `relation["${k}"]["name"](${bbox});`,
      ];
    }
    return [
      `node["${k}"="${v}"]["name"](${bbox});`,
      `way["${k}"="${v}"]["name"](${bbox});`,
      `relation["${k}"="${v}"]["name"](${bbox});`,
    ];
  });
  const uniq = Array.from(new Set(filters)).slice(0, 36);
  return `[out:json][timeout:25];(${uniq.join('')});out center tags ${Math.max(40, limit * 4)};`;
}

async function overpassSearch(geo: GeoPoint, segment: string, limit: number): Promise<RawPlace[]> {
  const tags = segmentToTags(segment);
  const query = buildOverpassQuery(geo, tags, limit);
  let lastErr: any = null;
  for (const endpoint of OVERPASS_ENDPOINTS) {
    try {
      const data = await fetchJson(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8', 'User-Agent': UA, 'Accept': 'application/json' },
        body: new URLSearchParams({ data: query }).toString(),
      }, 20000);
      const elements = Array.isArray(data?.elements) ? data.elements : [];
      return elements.map((el: any) => {
        const tagsObj: Record<string, string> = el?.tags || {};
        const osmType = String(el.type || 'node');
        const osmId = el.id != null ? String(el.id) : undefined;
        return {
          name: String(tagsObj.name || tagsObj.brand || '').trim(),
          lat: Number.isFinite(Number(el.lat)) ? Number(el.lat) : (Number.isFinite(Number(el.center?.lat)) ? Number(el.center.lat) : undefined),
          lon: Number.isFinite(Number(el.lon)) ? Number(el.lon) : (Number.isFinite(Number(el.center?.lon)) ? Number(el.center.lon) : undefined),
          tags: tagsObj,
          osmType,
          osmId,
          source: 'OpenStreetMap (Overpass)',
          sourceUrl: osmId ? `https://www.openstreetmap.org/${osmType}/${osmId}` : undefined,
        } satisfies RawPlace;
      }).filter((p: RawPlace) => p.name);
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error('Falha ao consultar Overpass.');
}

async function nominatimSearch(geo: GeoPoint, segment: string, limit: number): Promise<RawPlace[]> {
  const keyword = segmentToKeyword(segment);
  const q = `${keyword} em ${geo.city} ${geo.state}`.trim();
  const params = new URLSearchParams({
    q,
    format: 'jsonv2',
    addressdetails: '1',
    extratags: '1',
    namedetails: '1',
    limit: String(Math.max(10, Math.min(40, limit * 2))),
    countrycodes: 'br',
    viewbox: `${geo.bbox[2]},${geo.bbox[0]},${geo.bbox[3]},${geo.bbox[1]}`,
    bounded: '0',
  });
  const data = await fetchJson(`${NOMINATIM}?${params.toString()}`, {
    headers: { 'User-Agent': UA, 'Accept-Language': 'pt-BR,pt;q=0.9' },
  }, 15000);
  const items = Array.isArray(data) ? data : [];
  return items.map((hit: any) => {
    const extratags: Record<string, string> = hit?.extratags || {};
    const addr: Record<string, string> = hit?.address || {};
    const osmType = String(hit.osm_type || 'node');
    const osmId = hit.osm_id != null ? String(hit.osm_id) : undefined;
    const category = String(hit.category || hit.class || '');
    const type = String(hit.type || '');
    const tags: Record<string, string> = { ...extratags };
    if (category && type && !tags[category]) tags[category] = type;
    // map address into tags so downstream pickers work
    if (addr.road && !tags['addr:street']) tags['addr:street'] = addr.road;
    if (addr.house_number && !tags['addr:housenumber']) tags['addr:housenumber'] = String(addr.house_number);
    if (addr.suburb && !tags['addr:neighbourhood']) tags['addr:neighbourhood'] = String(addr.suburb);
    if (addr.neighbourhood && !tags['addr:neighbourhood']) tags['addr:neighbourhood'] = String(addr.neighbourhood);
    const cityVal = addr.city || addr.town || addr.municipality;
    if (cityVal) tags['addr:city'] = String(cityVal);
    if (addr.state) tags['addr:state'] = String(addr.state);
    const name = String(hit.namedetails?.name || hit.name || hit.display_name?.split(',')[0] || '').trim();
    return {
      name,
      lat: Number.isFinite(Number(hit.lat)) ? Number(hit.lat) : undefined,
      lon: Number.isFinite(Number(hit.lon)) ? Number(hit.lon) : undefined,
      tags,
      osmType,
      osmId,
      source: 'OpenStreetMap (Nominatim)',
      sourceUrl: osmId ? `https://www.openstreetmap.org/${osmType}/${osmId}` : undefined,
    } satisfies RawPlace;
  }).filter((p: RawPlace) => p.name && p.name.length >= 2);
}

async function photonSearch(geo: GeoPoint, segment: string, limit: number): Promise<RawPlace[]> {
  const keyword = segmentToKeyword(segment);
  const params = new URLSearchParams({
    q: `${keyword} ${geo.city}`,
    lat: String(geo.lat),
    lon: String(geo.lon),
    limit: String(Math.max(10, Math.min(40, limit * 2))),
    lang: 'pt',
  });
  // Photon supports osm_tag filter: osm_tag=shop:hairdresser etc. Try to add one primary tag if specific.
  const key = segmentKey(segment);
  const primaryTag = (SEGMENT_TAGS[key] || []).find((t) => !t.endsWith('=*'));
  if (primaryTag) params.set('osm_tag', primaryTag.replace('=', ':'));
  const data = await fetchJson(`${PHOTON}?${params.toString()}`, {
    headers: { 'User-Agent': UA, 'Accept': 'application/json' },
  }, 12000);
  const features = Array.isArray(data?.features) ? data.features : [];
  return features.map((f: any) => {
    const p = f?.properties || {};
    const g = f?.geometry?.coordinates || [];
    const osmType = String(p.osm_type || 'N').toLowerCase() === 'n' ? 'node' : String(p.osm_type || '').toLowerCase() === 'w' ? 'way' : String(p.osm_type || '').toLowerCase() === 'r' ? 'relation' : String(p.osm_type || 'node');
    const osmId = p.osm_id != null ? String(p.osm_id) : undefined;
    const tags: Record<string, string> = {};
    if (p.osm_key && p.osm_value) tags[String(p.osm_key)] = String(p.osm_value);
    if (p.street) tags['addr:street'] = String(p.street);
    if (p.housenumber) tags['addr:housenumber'] = String(p.housenumber);
    if (p.city) tags['addr:city'] = String(p.city);
    if (p.state) tags['addr:state'] = String(p.state);
    if (p.postcode) tags['addr:postcode'] = String(p.postcode);
    if (p.district) tags['addr:neighbourhood'] = String(p.district);
    const name = String(p.name || '').trim();
    return {
      name,
      lat: Number.isFinite(Number(g[1])) ? Number(g[1]) : undefined,
      lon: Number.isFinite(Number(g[0])) ? Number(g[0]) : undefined,
      tags,
      osmType,
      osmId,
      source: 'OpenStreetMap (Photon)',
      sourceUrl: osmId ? `https://www.openstreetmap.org/${osmType}/${osmId}` : undefined,
    } satisfies RawPlace;
  }).filter((p: RawPlace) => p.name && p.name.length >= 2);
}

function pickPhone(tags: Record<string, string>): string {
  const raw = tags.phone || tags['contact:phone'] || tags['contact:mobile'] || tags.mobile || tags.telephone || '';
  return String(raw).split(';')[0]?.trim().slice(0, 40) || '';
}

function pickWebsite(tags: Record<string, string>): string {
  const raw = tags.website || tags['contact:website'] || tags.url || tags['brand:website'] || '';
  const v = String(raw).split(';')[0]?.trim();
  if (!v) return '';
  if (/^https?:\/\//i.test(v)) return v.slice(0, 200);
  if (/^[a-z0-9.-]+\.[a-z]{2,}/i.test(v)) return `https://${v}`.slice(0, 200);
  return '';
}

function pickEmail(tags: Record<string, string>): string {
  const raw = tags.email || tags['contact:email'] || '';
  const v = (String(raw).split(';')[0] || '').trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? v.slice(0, 120) : '';
}

function pickInstagram(tags: Record<string, string>): string {
  const raw = tags['contact:instagram'] || tags.instagram || '';
  const v = String(raw).split(';')[0]?.trim();
  if (!v) return '';
  if (/^https?:\/\//i.test(v)) return v.slice(0, 200);
  const handle = v.replace(/^@/, '').trim();
  if (/^[a-zA-Z0-9._]{2,60}$/.test(handle)) return `https://instagram.com/${handle}`;
  return '';
}

function hasWhatsapp(tags: Record<string, string>, _phone: string): boolean {
  const w = String(tags['contact:whatsapp'] || tags.whatsapp || '').toLowerCase().trim();
  if (!w) return false;
  if (w.includes('wa.me') || w.includes('whatsapp') || w === 'yes' || w === 'true') return true;
  const digits = w.replace(/\D/g, '');
  return digits.length >= 10;
}

function buildAddress(tags: Record<string, string>, geo: GeoPoint): string {
  const parts = [
    tags['addr:street'],
    tags['addr:housenumber'],
    tags['addr:neighbourhood'] || tags['addr:suburb'] || tags['addr:district'],
    tags['addr:city'] || geo.city,
    tags['addr:state'] || geo.state,
  ].filter(Boolean).map((x) => String(x).trim());
  const seen = new Set<string>();
  const deduped = parts.filter((p) => { const k = normalizeText(p); if (seen.has(k)) return false; seen.add(k); return true; });
  return deduped.join(', ').slice(0, 180);
}

function computeScore(c: { phone: string; website?: string; email?: string; address?: string; lat?: number; instagram?: string }): { score: number; confidence: number; evidence: string[] } {
  let score = 35;
  const evidence: string[] = ['Registro público no OpenStreetMap'];
  if (c.phone) { score += 15; evidence.push('Telefone público encontrado'); }
  if (c.website) { score += 8; evidence.push('Website informado na fonte'); } else { score += 18; evidence.push('Sem website informado na fonte'); }
  if (c.email) { score += 5; evidence.push('E-mail público encontrado'); }
  if (c.instagram) { score += 4; evidence.push('Instagram público encontrado'); }
  if (c.address) { score += 5; evidence.push('Endereço estruturado'); }
  if (c.lat != null) { score += 3; evidence.push('Coordenadas geográficas'); }
  score = Math.max(0, Math.min(100, score));
  const confidence = Math.max(40, Math.min(95, 42 + evidence.length * 7));
  return { score, confidence, evidence };
}

function normalizeName(name: string): string {
  return normalizeText(name)
    .replace(/\b(ltda|me|epp|eireli|s\/a|sa|ss|microempresa)\b/g, '')
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildMapsUrl(lat?: number, lon?: number, name?: string): string | undefined {
  if (lat == null || lon == null || !Number.isFinite(lat) || !Number.isFinite(lon)) return undefined;
  const q = encodeURIComponent(name ? `${name}` : `${lat},${lon}`);
  return `https://www.google.com/maps/search/?api=1&query=${q}&query_place_id=`;
}

function buildMapsUrlFromCoords(lat?: number, lon?: number): string | undefined {
  if (lat == null || lon == null || !Number.isFinite(lat) || !Number.isFinite(lon)) return undefined;
  return `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=18/${lat}/${lon}`;
}

function placeToCompany(place: RawPlace, geo: GeoPoint, segmentFallback: string, statusFilter: string): DiscoveredCompany | null {
  const name = String(place.name || '').trim().slice(0, 140);
  if (!name) return null;
  const tags = place.tags || {};
  const phone = pickPhone(tags);
  const website = pickWebsite(tags);
  const email = pickEmail(tags);
  const instagram = pickInstagram(tags);
  const address = buildAddress(tags, geo);
  const seg = inferSegment(tags, segmentFallback);
  const lat = Number.isFinite(Number(place.lat)) ? Number(place.lat) : undefined;
  const lon = Number.isFinite(Number(place.lon)) ? Number(place.lon) : undefined;
  const computed = computeScore({ phone, website: website || undefined, email: email || undefined, address, lat, instagram: instagram || undefined });
  const hasSite = Boolean(website);
  const status = hasSite ? 'Com site' : 'Sem site';
  if (statusFilter === 'Sem site' && hasSite) return null;
  if (statusFilter === 'Com site' && !hasSite) return null;
  const osmId = place.osmId != null && place.osmType ? `${place.osmType}/${place.osmId}` : (place.osmId != null ? String(place.osmId) : undefined);
  return {
    name,
    segment: seg,
    city: geo.city,
    state: geo.state,
    status,
    confidence: computed.confidence,
    score: computed.score,
    phone,
    hasWhatsapp: hasWhatsapp(tags, phone),
    source: place.source || 'OpenStreetMap',
    sourceId: osmId,
    sourceUrl: place.sourceUrl || (osmId ? `https://www.openstreetmap.org/${osmId}` : undefined),
    sourceDate: new Date().toISOString().slice(0, 10),
    evidence: computed.evidence,
    osmId,
    address,
    lat,
    lon,
    website: website || undefined,
    email: email || undefined,
    instagram: instagram || undefined,
    mapsUrl: buildMapsUrlFromCoords(lat, lon),
  };
}

function dedupePlaces(places: DiscoveredCompany[]): DiscoveredCompany[] {
  const seen = new Set<string>();
  const out: DiscoveredCompany[] = [];
  for (const p of places) {
    const key1 = p.sourceId ? `sid:${p.sourceId}` : '';
    const key2 = `name:${normalizeName(p.name)}|city:${normalizeText(p.city)}|street:${normalizeText((p.address || '').split(',')[0] || '')}`;
    if ((key1 && seen.has(key1)) || seen.has(key2)) continue;
    if (key1) seen.add(key1);
    seen.add(key2);
    out.push(p);
  }
  return out;
}

export interface DiscoveryResult {
  items: DiscoveredCompany[];
  source: string;
  sources: string[];
  warnings: string[];
  geo: { city: string; state: string; lat: number; lon: number; displayName: string };
}

export async function discoverCompanies(filters: DiscoveryFilters): Promise<DiscoveryResult> {
  const city = String(filters.city || '').trim();
  const segment = String(filters.segment || 'Serviços').trim() || 'Serviços';
  const statusFilterRaw = String(filters.status || 'Sem site').trim();
  const statusFilter = /com site/i.test(statusFilterRaw) && !/sem/i.test(statusFilterRaw) ? 'Com site' : (/todos/i.test(statusFilterRaw) ? 'Todos' : 'Sem site');
  const limit = Math.max(1, Math.min(50, Number(filters.limit || 20) || 20));

  const geo = await geocodeCity(city);
  const warnings: string[] = [];
  const sources: string[] = [];
  let raw: RawPlace[] = [];

  // 1) Overpass (richest)
  try {
    raw = await overpassSearch(geo, segment, limit);
    if (raw.length) sources.push('OpenStreetMap Overpass');
  } catch (err: any) {
    warnings.push(`Overpass indisponível: ${String(err?.message || err).slice(0, 140)}`);
  }

  // 2) Nominatim search fallback/supplement
  if (raw.length < limit) {
    try {
      const n = await nominatimSearch(geo, segment, limit);
      if (n.length) { sources.push('OpenStreetMap Nominatim'); raw = raw.concat(n); }
    } catch (err: any) {
      warnings.push(`Nominatim search indisponível: ${String(err?.message || err).slice(0, 140)}`);
    }
  }

  // 3) Photon fallback/supplement
  if (raw.length < limit) {
    try {
      const p = await photonSearch(geo, segment, limit);
      if (p.length) { sources.push('Photon (Komoot/OSM)'); raw = raw.concat(p); }
    } catch (err: any) {
      warnings.push(`Photon indisponível: ${String(err?.message || err).slice(0, 140)}`);
    }
  }

  const mapped = raw
    .map((p) => placeToCompany(p, geo, segment, statusFilter))
    .filter((x): x is DiscoveredCompany => Boolean(x));

  const deduped = dedupePlaces(mapped).slice(0, limit);

  const source = sources.length ? sources.join(' + ') : 'OpenStreetMap';
  return {
    items: deduped,
    source,
    sources,
    warnings,
    geo: { city: geo.city, state: geo.state, lat: geo.lat, lon: geo.lon, displayName: geo.displayName },
  };
}

export function discoverySummary(result: DiscoveryResult, filters: DiscoveryFilters) {
  return {
    total: result.items.length,
    withPhone: result.items.filter((i) => i.phone).length,
    withWebsite: result.items.filter((i) => i.website).length,
    withoutWebsite: result.items.filter((i) => !i.website).length,
    source: result.source,
    warnings: result.warnings,
    query: { city: filters.city || '', segment: filters.segment || '', status: filters.status || '' },
  };
}
