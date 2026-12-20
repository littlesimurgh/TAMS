import type { GtsSandiType } from '../types/qam';

export interface DecodedElement {
  label: string;
  value: string;
  raw?: string;
  note?: string;
}

export interface DecodedSection {
  title: string;
  elements: DecodedElement[];
}

export interface DecodedSandiResult {
  kind: 'METAR' | 'SPECI' | 'SYNOP' | 'TAF' | 'WXREV' | 'UNKNOWN';
  title: string;
  narrativeParagraphs: string[];
  narrativeItems?: string[];
  sections: DecodedSection[];
  unknownTokens: string[];
}

const KNOWN_STATIONS: Record<string, string> = {
  WATS: 'Stamet Tardamu, Sabu Raijua',
  '97380': 'Stamet Tardamu, Sabu Raijua (WATS)',
  WATT: 'Stamet El Tari, Kupang',
  '97372': 'Stamet El Tari, Kupang (WATT)',
  WATR: 'Stamet D.C. Saudale, Rote',
  '97378': 'Stamet D.C. Saudale, Rote (WATR)',
  WATU: 'Stamet Frans Seda, Maumere',
  '97290': 'Stamet Frans Seda, Maumere (WATU)',
  WATG: 'Stamet Komodo, Labuan Bajo',
  WATB: 'Stamet Umbu Mehang Kunda, Waingapu',
  '97340': 'Stamet Umbu Mehang Kunda, Waingapu (WATB)',
  WATC: 'Stamet H. Hasan Aroeboesman, Ende',
  WATI: 'Stamet Mali, Alor',
  WATK: 'Stamet Tambolaka, Sumba Barat Daya',
};

const COMPASS_8_INDO = [
  'Utara',
  'Timur Laut',
  'Timur',
  'Tenggara',
  'Selatan',
  'Barat Daya',
  'Barat',
  'Barat Laut',
];

function degreesToCompassIndo(deg: number): string {
  const normalized = ((deg % 360) + 360) % 360;
  const idx = Math.round(normalized / 45) % 8;
  return COMPASS_8_INDO[idx];
}

const COMPASS_EN_TO_ID: Record<string, string> = {
  N: 'Utara',
  NNE: 'Utara-Timur Laut',
  NE: 'Timur Laut',
  ENE: 'Timur-Timur Laut',
  E: 'Timur',
  ESE: 'Timur-Tenggara',
  SE: 'Tenggara',
  SSE: 'Selatan-Tenggara',
  S: 'Selatan',
  SSW: 'Selatan-Barat Daya',
  SW: 'Barat Daya',
  WSW: 'Barat-Barat Daya',
  W: 'Barat',
  WNW: 'Barat-Barat Laut',
  NW: 'Barat Laut',
  NNW: 'Utara-Barat Laut',
};

function translateCompassEn(raw: string): string {
  const clean = raw.trim().toUpperCase();
  if (COMPASS_EN_TO_ID[clean]) return COMPASS_EN_TO_ID[clean];
  if (clean.includes('-')) {
    const parts = clean.split('-').map((p) => COMPASS_EN_TO_ID[p.trim()] || p.trim());
    return parts.join(' hingga ');
  }
  if (clean.includes('/')) {
    const parts = clean.split('/').map((p) => COMPASS_EN_TO_ID[p.trim()] || p.trim());
    return parts.join(' / ');
  }
  return raw;
}

const DIR_PATTERN = '(?:NNE|ENE|ESE|SSE|SSW|WSW|WNW|NNW|NE|SE|SW|NW|N|E|S|W)(?:[-/](?:NNE|ENE|ESE|SSE|SSW|WSW|WNW|NNW|NE|SE|SW|NW|N|E|S|W))*';

function translateRemarkClause(clause: string): string {
  const raw = clause.trim();
  if (!raw) return '';
  let upper = raw.toUpperCase();
  const translated: string[] = [];

  const consume = (regex: RegExp, formatter: (m: RegExpMatchArray) => string) => {
    upper = upper.replace(regex, (...args) => {
      const match = args.slice(0, -2) as unknown as RegExpMatchArray;
      translated.push(formatter(match));
      return ' ';
    });
  };

  consume(
    /\bCB\s+(?:OVER\s+THE\s+FIELD|OVER\s+FIELD|OVER\s+STN|OVERHEAD|OHD)\b/g,
    () => 'awan Cumulonimbus (CB) tepat di atas area bandara',
  );
  consume(
    /\bTCU\s+(?:OVER\s+THE\s+FIELD|OVER\s+FIELD|OVER\s+STN|OVERHEAD|OHD)\b/g,
    () => 'awan Towering Cumulus (TCU) tepat di atas area bandara',
  );
  consume(
    /\bTS\s+(?:OVER\s+THE\s+FIELD|OVER\s+FIELD|OVER\s+STN|OVERHEAD|OHD)\b/g,
    () => 'badai guntur (TS) tepat di atas area bandara',
  );
  consume(
    new RegExp(`\\bCB\\s+DSNT\\s+(${DIR_PATTERN})\\b`, 'g'),
    (m) => `awan Cumulonimbus (CB) di kejauhan arah ${translateCompassEn(m[1])}`,
  );
  consume(
    new RegExp(`\\bCB\\s+(?:IN|TO|AT)\\s+(${DIR_PATTERN})(?:\\s+(?:AND|&)\\s+(${DIR_PATTERN}))?\\b`, 'g'),
    (m) =>
      m[2]
        ? `awan Cumulonimbus (CB) terpantau di arah ${translateCompassEn(m[1])} dan ${translateCompassEn(m[2])}`
        : `awan Cumulonimbus (CB) terpantau di arah ${translateCompassEn(m[1])}`,
  );
  consume(
    new RegExp(`\\bTCU\\s+(?:IN|TO|AT)\\s+(${DIR_PATTERN})(?:\\s+(?:AND|&)\\s+(${DIR_PATTERN}))?\\b`, 'g'),
    (m) =>
      m[2]
        ? `awan Towering Cumulus (TCU) terpantau di arah ${translateCompassEn(m[1])} dan ${translateCompassEn(m[2])}`
        : `awan Towering Cumulus (TCU) terpantau di arah ${translateCompassEn(m[1])}`,
  );
  consume(
    new RegExp(`\\bTS\\s+(?:IN|TO|AT)\\s+(${DIR_PATTERN})\\b`, 'g'),
    (m) => `badai guntur (TS) terpantau di arah ${translateCompassEn(m[1])}`,
  );
  consume(
    new RegExp(`\\bLTG\\s+(?:IN|TO|AT)\\s+(${DIR_PATTERN})\\b`, 'g'),
    (m) => `kilat terpantau di arah ${translateCompassEn(m[1])}`,
  );
  consume(
    new RegExp(`\\bMOV\\s+(${DIR_PATTERN})\\b`, 'g'),
    (m) => `bergerak ke arah ${translateCompassEn(m[1])}`,
  );

  // Clean leftover connectors / whitespace
  const leftover = upper
    .replace(/\s{2,}/g, ' ')
    .replace(/^[,;\s]+|[,;\s]+$/g, '')
    .trim();

  if (translated.length === 0) {
    return raw;
  }
  if (leftover && !/^(AND|&)$/i.test(leftover)) {
    return `${translated.join(', ')} (${leftover})`;
  }
  return translated.join(', ');
}

function translateRemarkText(rmkRaw: string): string {
  const cleaned = rmkRaw.trim();
  if (!cleaned) return '-';
  const clauses = cleaned.split(/\s*,\s*/).filter(Boolean);
  const translated = clauses.map(translateRemarkClause).filter(Boolean);
  return translated.length > 0 ? translated.join('; ') : cleaned;
}

// WMO Code Table 0700 (56 DL DM DH cloud movement direction)
const WMO_CLOUD_DIR: Record<string, string> = {
  '0': 'diam atau tidak terlihat',
  '1': 'NE / Timur Laut',
  '2': 'E / Timur',
  '3': 'SE / Tenggara',
  '4': 'S / Selatan',
  '5': 'SW / Barat Daya',
  '6': 'W / Barat',
  '7': 'NW / Barat Laut',
  '8': 'N / Utara',
  '9': 'tidak diketahui / tidak dapat ditentukan',
  '/': 'tidak diketahui',
};

// WMO Code Table 1600 (h: height of base of lowest cloud)
const WMO_H_CODE: Record<string, string> = {
  '0': '0–50 meter (0–160 ft)',
  '1': '50–100 meter (160–330 ft)',
  '2': '100–200 meter (330–650 ft)',
  '3': '200–300 meter (650–980 ft)',
  '4': '300–600 meter (980–1.970 ft)',
  '5': '600–1.000 meter (1.970–3.280 ft)',
  '6': '1.000–1.500 meter (3.280–4.920 ft)',
  '7': '1.500–2.000 meter (4.920–6.560 ft)',
  '8': '2.000–2.500 meter (6.560–8.200 ft)',
  '9': '≥ 2.500 meter (≥ 8.200 ft) atau tidak ada awan',
  '/': 'tidak diketahui / tertutup kabut',
};

// WMO Code Table 0500 (C: genus of cloud in 8NsChshs)
const WMO_CLOUD_GENUS: Record<string, string> = {
  '0': 'Cirrus (Ci)',
  '1': 'Cirrocumulus (Cc)',
  '2': 'Cirrostratus (Cs)',
  '3': 'Altocumulus (Ac)',
  '4': 'Altostratus (As)',
  '5': 'Nimbostratus (Ns)',
  '6': 'Stratocumulus (Sc)',
  '7': 'Stratus (St)',
  '8': 'Cumulus (Cu)',
  '9': 'Cumulonimbus (Cb)',
  '/': 'jenis awan tidak dapat ditentukan',
};

// WMO Code Table 0513 (CL: Low clouds)
const WMO_CL: Record<string, string> = {
  '0': 'Tidak ada awan rendah (CL)',
  '1': 'Cumulus humilis / fractus (kecil, cuaca baik)',
  '2': 'Cumulus mediocris atau congestus',
  '3': 'Cumulonimbus calvus (tanpa landasan/anvil)',
  '4': 'Stratocumulus cumulogenitus',
  '5': 'Stratocumulus (selain cumulogenitus)',
  '6': 'Stratus nebulosus atau fractus cuaca baik',
  '7': 'Stratus fractus atau Cumulus fractus cuaca buruk',
  '8': 'Cumulus dan Stratocumulus berbeda ketinggian',
  '9': 'Cumulonimbus capillatus (dengan landasan/anvil)',
  '/': 'Awan rendah tidak terlihat / tidak diketahui',
};

// WMO Code Table 0515 (CM: Middle clouds)
const WMO_CM: Record<string, string> = {
  '0': 'Tidak ada awan menengah (CM)',
  '1': 'Altostratus translucidus',
  '2': 'Altostratus opacus atau Nimbostratus',
  '3': 'Altocumulus translucidus satu lapisan',
  '4': 'Altocumulus translucidus berbercak / lenticularis',
  '5': 'Altocumulus berlapis meluas bertahap',
  '6': 'Altocumulus cumulogenitus / cumulonimbogenitus',
  '7': 'Altocumulus berlapis tebal / bersama As atau Ns',
  '8': 'Altocumulus castellanus atau floccus',
  '9': 'Altocumulus langit kacau / beberapa ketinggian',
  '/': 'Awan menengah tidak terlihat / tidak diketahui',
};

// WMO Code Table 0509 (CH: High clouds)
const WMO_CH: Record<string, string> = {
  '0': 'Tidak ada awan tinggi (CH)',
  '1': 'Cirrus fibratus / uncinus tidak meluas',
  '2': 'Cirrus spissatus / castellanus / floccus',
  '3': 'Cirrus spissatus cumulonimbogenitus',
  '4': 'Cirrus uncinus / fibratus meluas progresif',
  '5': 'Cirrus/Cirrostratus meluas (< 45° di atas horizon)',
  '6': 'Cirrus/Cirrostratus meluas (≥ 45° di atas horizon)',
  '7': 'Cirrostratus menutupi seluruh langit',
  '8': 'Cirrostratus tidak meluas dan tidak penuh',
  '9': 'Cirrocumulus dominan',
  '/': 'Awan tinggi tidak terlihat / tidak diketahui',
};

// WMO Code Table 0200 (a: 3-hr pressure tendency characteristic)
const WMO_PRESSURE_TENDENCY: Record<string, string> = {
  '0': 'Naik lalu turun (akhir ≥ awal)',
  '1': 'Naik lalu tetap / naik melambat',
  '2': 'Naik terus-menerus secara stabil',
  '3': 'Turun/tetap lalu naik (akhir > awal)',
  '4': 'Tetap / tidak berubah',
  '5': 'Turun lalu naik (akhir ≤ awal)',
  '6': 'Turun lalu tetap / turun melambat',
  '7': 'Turun terus-menerus secara stabil',
  '8': 'Tetap/naik lalu turun (akhir < awal)',
  '/': 'Tidak diketahui',
};

// WMO Code Table 1819 (iR: precipitation group indicator)
const WMO_IR: Record<string, string> = {
  '0': 'Grup hujan (6RRRtR) ada di Seksi 1 dan Seksi 3',
  '1': 'Grup hujan (6RRRtR) hanya di Seksi 1',
  '2': 'Grup hujan (6RRRtR) hanya di Seksi 3',
  '3': 'Grup hujan dihilangkan (tidak ada curah hujan)',
  '4': 'Grup hujan dihilangkan (data tidak tersedia)',
};

// WMO Code Table 1860 (ix: station operation & weather group indicator)
const WMO_IX: Record<string, string> = {
  '1': 'Stasiun berawak, grup 7wwW1W2 disertakan',
  '2': 'Stasiun berawak, grup 7 dihilangkan (tidak ada cuaca signifikan)',
  '3': 'Stasiun berawak, grup 7 dihilangkan (data tidak tersedia)',
  '4': 'Stasiun otomatis, grup 7wwW1W2 disertakan',
  '5': 'Stasiun otomatis, grup 7 dihilangkan (tidak ada cuaca signifikan)',
  '6': 'Stasiun otomatis, grup 7 dihilangkan (data tidak tersedia)',
  '7': 'Stasiun otomatis, grup 7waWa1Wa2 disertakan',
};

// WMO Code Table 4019 (tR: precipitation duration)
const WMO_TR: Record<string, string> = {
  '1': '6 jam',
  '2': '12 jam',
  '3': '18 jam',
  '4': '24 jam',
  '5': '1 jam',
  '6': '2 jam',
  '7': '3 jam',
  '8': '9 jam',
  '9': '15 jam',
  '/': 'durasi tidak diketahui',
};

// WMO Code Table 4561 (W1/W2 past weather)
const WMO_PAST_WX: Record<string, string> = {
  '0': 'Cerah / awan menutupi ≤ setengah langit',
  '1': 'Awan menutupi sebagian langit (> setengah lalu berkurang atau sebaliknya)',
  '2': 'Awan menutupi > setengah langit sepanjang periode',
  '3': 'Badai debu / pasir atau salju tertiup',
  '4': 'Kabut atau kabut es / asap tebal',
  '5': 'Gerimis',
  '6': 'Hujan',
  '7': 'Salju atau hujan campur salju',
  '8': 'Hujan deras bersifat lokal (shower)',
  '9': 'Badai guntur (thunderstorm)',
  '/': 'Tidak diketahui',
};

// WMO Code Table 4677 (ww: present weather — core codes)
const WMO_WW: Record<string, string> = {
  '00': 'Perkembangan awan tidak teramati',
  '01': 'Awan cenderung melarut / berkurang',
  '02': 'Kondisi langit secara umum tidak berubah',
  '03': 'Awan cenderung terbentuk / berkembang',
  '04': 'Jarak pandang berkurang karena asap (smoke)',
  '05': 'Kabut kering (haze)',
  '06': 'Debu melayang luas di udara',
  '07': 'Debu atau pasir tertiup angin di dekat stasiun',
  '10': 'Mist / halimun',
  '13': 'Kilat terlihat tanpa terdengar guntur',
  '14': 'Presipitasi terlihat di kejauhan (virga)',
  '15': 'Presipitasi terlihat di kejauhan (> 5 km)',
  '16': 'Presipitasi di dekat stasiun (< 5 km)',
  '17': 'Badai guntur terdengar tanpa hujan di stasiun',
  '18': 'Squall / embusan angin kencang mendadak',
  '19': 'Awan corong (funnel cloud / puting beliung)',
  '20': 'Gerimis terjadi dalam 1 jam terakhir',
  '21': 'Hujan terjadi dalam 1 jam terakhir',
  '25': 'Hujan lokal (shower) terjadi dalam 1 jam terakhir',
  '28': 'Kabut terjadi dalam 1 jam terakhir',
  '29': 'Badai guntur terjadi dalam 1 jam terakhir',
  '45': 'Kabut (langit tidak terlihat)',
  '46': 'Kabut mulai menipis (langit tidak terlihat)',
  '50': 'Gerimis ringan terputus-putus',
  '51': 'Gerimis ringan terus-menerus',
  '52': 'Gerimis sedang terputus-putus',
  '53': 'Gerimis sedang terus-menerus',
  '54': 'Gerimis lebat terputus-putus',
  '55': 'Gerimis lebat terus-menerus',
  '60': 'Hujan ringan terputus-putus',
  '61': 'Hujan ringan terus-menerus',
  '62': 'Hujan sedang terputus-putus',
  '63': 'Hujan sedang terus-menerus',
  '64': 'Hujan lebat terputus-putus',
  '65': 'Hujan lebat terus-menerus',
  '80': 'Hujan lokal (shower) ringan',
  '81': 'Hujan lokal (shower) sedang hingga lebat',
  '82': 'Hujan lokal (shower) sangat lebat',
  '91': 'Hujan ringan saat pengamatan (badai guntur 1 jam lalu)',
  '92': 'Hujan sedang/lebat saat pengamatan (badai guntur 1 jam lalu)',
  '95': 'Badai guntur ringan atau sedang dengan hujan',
  '96': 'Badai guntur ringan/sedang dengan hujan es',
  '97': 'Badai guntur lebat dengan hujan',
  '99': 'Badai guntur lebat dengan hujan es',
};

const METAR_WX_CODE: Record<string, string> = {
  RA: 'hujan',
  DZ: 'gerimis',
  TS: 'badai guntur / petir',
  SH: 'hujan lokal (shower)',
  BR: 'halimun (mist)',
  FG: 'kabut (fog)',
  HZ: 'kabut kering (haze)',
  FU: 'asap (smoke)',
  DU: 'debu melayang',
  SA: 'pasir',
  SQ: 'embusan angin kencang mendadak (squall)',
  FC: 'awan corong / puting beliung',
  GR: 'hujan es (hail)',
  GS: 'hujan es kecil',
  SN: 'salju',
  SG: 'butiran salju',
  PL: 'pelet es',
  UP: 'presipitasi tak diketahui',
  VA: 'abu vulkanik',
  NSW: 'tidak ada cuaca signifikan',
};

const METAR_CLOUD_AMOUNT: Record<string, string> = {
  FEW: 'sedikit (FEW, 1–2 oktas)',
  SCT: 'tersebar (SCT, 3–4 oktas)',
  BKN: 'berawan tebal/pecah (BKN, 5–7 oktas)',
  OVC: 'tertutup penuh (OVC, 8 oktas)',
};

function decodeSynopVV(vv: string): string {
  if (vv === '//') return 'tidak diketahui';
  const n = parseInt(vv, 10);
  if (Number.isNaN(n)) return `kode ${vv} belum dikenali`;
  if (n === 0) return '< 0,1 km (< 100 m)';
  if (n >= 1 && n <= 50) return `${(n / 10).toFixed(1).replace('.', ',')} km (${n * 100} m)`;
  if (n >= 56 && n <= 80) return `${n - 50} km`;
  if (n >= 81 && n <= 88) return `${30 + (n - 80) * 5} km`;
  if (n === 89) return '> 70 km';
  const coarseMap: Record<number, string> = {
    90: '< 50 m',
    91: '50 m',
    92: '200 m',
    93: '500 m',
    94: '1 km',
    95: '2 km',
    96: '4 km',
    97: '10 km',
    98: '20 km',
    99: '≥ 50 km',
  };
  if (coarseMap[n]) return coarseMap[n];
  return `kode ${vv} belum dikenali`;
}

// WMO Table 1677 for hshs in 8NsChshs
function decodeSynopHshs(hshs: string): { meters: string; feet: string } | null {
  if (hshs === '//') return null;
  const n = parseInt(hshs, 10);
  if (Number.isNaN(n)) return null;
  if (n === 0) return { meters: '< 30 m', feet: '< 100 ft' };
  if (n >= 1 && n <= 50) {
    const m = n * 30;
    const ft = Math.round(m * 3.28084 / 50) * 50;
    return { meters: `${m.toLocaleString('id-ID')} m`, feet: `±${ft.toLocaleString('id-ID')} ft` };
  }
  if (n >= 56 && n <= 80) {
    const m = (n - 50) * 300;
    const ft = Math.round(m * 3.28084 / 100) * 100;
    return { meters: `${m.toLocaleString('id-ID')} m`, feet: `±${ft.toLocaleString('id-ID')} ft` };
  }
  if (n >= 81 && n <= 88) {
    const m = 9000 + (n - 80) * 1500;
    const ft = Math.round(m * 3.28084 / 500) * 500;
    return { meters: `${m.toLocaleString('id-ID')} m`, feet: `±${ft.toLocaleString('id-ID')} ft` };
  }
  if (n === 89) return { meters: '> 21.000 m', feet: '> 68.900 ft' };
  const coarse: Record<number, { meters: string; feet: string }> = {
    90: { meters: '0–50 m', feet: '0–160 ft' },
    91: { meters: '50–100 m', feet: '160–330 ft' },
    92: { meters: '100–200 m', feet: '330–650 ft' },
    93: { meters: '200–300 m', feet: '650–980 ft' },
    94: { meters: '300–600 m', feet: '980–1.970 ft' },
    95: { meters: '600–1.000 m', feet: '1.970–3.280 ft' },
    96: { meters: '1.000–1.500 m', feet: '3.280–4.920 ft' },
    97: { meters: '1.500–2.000 m', feet: '4.920–6.560 ft' },
    98: { meters: '2.000–2.500 m', feet: '6.560–8.200 ft' },
    99: { meters: '≥ 2.500 m', feet: '≥ 8.200 ft' },
  };
  return coarse[n] || null;
}

function decodeSignedTempTenths(sn: string, ttt: string): string | null {
  if (!/^\d{3}$/.test(ttt)) return null;
  const val = parseInt(ttt, 10) / 10;
  const sign = sn === '1' ? '-' : '';
  return `${sign}${val.toFixed(1).replace('.', ',')} °C`;
}

function decodeSynopPressure(p4: string): string | null {
  if (!/^\d{4}$/.test(p4)) return null;
  const raw = parseInt(p4, 10);
  // If leading digit is 0 (or 1..4), it's 10xx.x hPa; if 5..9, it's 9xx.x hPa
  const hpa = p4.startsWith('0') || raw < 5000 ? 1000 + raw / 10 : raw / 10;
  return `${hpa.toFixed(1).replace('.', ',')} hPa`;
}

function decodeSynopRainfall(rrr: string, tr: string): string {
  const dur = WMO_TR[tr] || `kode tR=${tr}`;
  if (rrr === '///') return `tidak diketahui (periode ${dur})`;
  const n = parseInt(rrr, 10);
  if (Number.isNaN(n)) return `kode ${rrr} (periode ${dur})`;
  if (n === 990) return `tidak terukur / trace (< 0,1 mm) dalam ${dur}`;
  if (n >= 991 && n <= 999) {
    return `${((n - 990) / 10).toFixed(1).replace('.', ',')} mm dalam ${dur}`;
  }
  if (n === 989) return `≥ 989 mm dalam ${dur}`;
  return `${n} mm dalam ${dur}`;
}

function decodeCloudAmountOktas(nChar: string): string {
  if (nChar === '/') return 'tidak dapat ditentukan';
  if (nChar === '9') return 'langit tertutup kabut / tak terlihat (kode 9)';
  const n = parseInt(nChar, 10);
  if (Number.isNaN(n)) return `kode ${nChar}`;
  if (n === 0) return '0 oktas (cerah tanpa awan)';
  if (n === 8) return '8 oktas (tertutup penuh)';
  return `${n} oktas (${n}/8 bagian langit)`;
}

function decodeMetarWeatherToken(tok: string): string | null {
  if (!/^(\+|-|VC|RE)?(MI|PR|BC|DR|BL|SH|TS|FZ)?(DZ|RA|SN|SG|IC|PL|GR|GS|UP|BR|FG|FU|VA|DU|SA|HZ|PO|SQ|FC|SS|DS|NSW)+$/.test(tok)) {
    return null;
  }
  if (tok === 'NSW') return 'tidak ada cuaca signifikan';

  let rest = tok;
  const parts: string[] = [];
  let intensity = '';

  if (rest.startsWith('RE')) {
    parts.push('baru saja terjadi (recent)');
    rest = rest.slice(2);
  } else if (rest.startsWith('VC')) {
    parts.push('di sekitar stasiun (vicinity)');
    rest = rest.slice(2);
  } else if (rest.startsWith('-')) {
    intensity = 'ringan';
    rest = rest.slice(1);
  } else if (rest.startsWith('+')) {
    intensity = 'lebat';
    rest = rest.slice(1);
  }

  const descMatch = rest.match(/^(TSRA|TSSN|SHRA|SHSN|FZRA|FZDZ|BLSN|BLDU|DRSA)/);
  if (descMatch) {
    const comboMap: Record<string, string> = {
      TSRA: 'badai guntur disertai hujan',
      TSSN: 'badai guntur disertai salju',
      SHRA: 'hujan lokal (shower)',
      SHSN: 'salju lokal',
      FZRA: 'hujan beku',
      FZDZ: 'gerimis beku',
      BLSN: 'salju tertiup angin',
      BLDU: 'debu tertiup angin',
      DRSA: 'pasir melayang rendah',
    };
    parts.push(comboMap[descMatch[1]] || descMatch[1]);
    rest = rest.slice(descMatch[1].length);
  }

  while (rest.length >= 2) {
    const code2 = rest.slice(0, 2);
    if (METAR_WX_CODE[code2]) {
      parts.push(METAR_WX_CODE[code2]);
      rest = rest.slice(2);
    } else {
      return null;
    }
  }

  if (rest.length > 0 || parts.length === 0) return null;
  const base = parts.join(' ');
  return intensity ? `${base} ${intensity}` : base;
}

function parseTokensFromRaw(rawText: string): string[] {
  return rawText
    .replace(/\r?\n/g, ' ')
    .replace(/=/g, ' ')
    .split(/\s+/)
    .map((t) => t.trim().toUpperCase())
    .filter(Boolean);
}

function extractWmoHeader(tokens: string[]): { headerStr: string | null; consumedCount: number } {
  if (tokens.length >= 3 && /^[A-Z]{4}\d{2}$/.test(tokens[0]) && /^[A-Z]{4}$/.test(tokens[1]) && /^\d{6}$/.test(tokens[2])) {
    let count = 3;
    let extra = '';
    if (tokens[3] && /^(RRA|AAA|CCA|COR|AMD|RTD|[ACRP][A-Z]{2})$/.test(tokens[3])) {
      extra = ` ${tokens[3]}`;
      count = 4;
    }
    return {
      headerStr: `${tokens[0]} ${tokens[1]} ${tokens[2]}${extra}`,
      consumedCount: count,
    };
  }
  return { headerStr: null, consumedCount: 0 };
}

function decodeMetarSpeci(rawText: string): DecodedSandiResult {
  const tokens = parseTokensFromRaw(rawText);
  const { headerStr, consumedCount } = extractWmoHeader(tokens);
  const body = tokens.slice(consumedCount);

  let kind: 'METAR' | 'SPECI' = 'METAR';
  let station = '-';
  let stationName = '';
  let obsTime = '-';
  const flags: string[] = [];
  let wind = '-';
  let windNarrative = '';
  let windVar = '';
  let visibility = '-';
  let visNarrative = '';
  const wxList: string[] = [];
  const cloudList: string[] = [];
  let tempStr = '-';
  let tdStr = '-';
  let qnhStr = '-';
  const trendParts: string[] = [];
  const rmkTokens: string[] = [];
  const unknownTokens: string[] = [];

  let inTrend = false;
  let inRemark = false;

  for (let i = 0; i < body.length; i++) {
    const tok = body[i];

    if (tok === 'RMK' && !inRemark) {
      inRemark = true;
      inTrend = false;
      continue;
    }
    if (inRemark) {
      rmkTokens.push(tok);
      continue;
    }

    if (i === 0 && (tok === 'METAR' || tok === 'SPECI')) {
      kind = tok;
      continue;
    }
    if (tok === 'COR' || tok === 'AUTO' || tok === 'AMD') {
      flags.push(tok === 'COR' ? 'Koreksi (COR)' : tok === 'AUTO' ? 'Otomatis (AUTO)' : 'Amandemen (AMD)');
      continue;
    }
    if (tok === 'NOSIG') {
      trendParts.push('tidak ada perubahan cuaca signifikan dalam 2 jam ke depan (NOSIG)');
      continue;
    }
    if (tok === 'BECMG' || tok === 'TEMPO') {
      inTrend = true;
      trendParts.push(tok === 'BECMG' ? 'menjadi (BECMG):' : 'sementara (TEMPO):');
      continue;
    }
    if (inTrend) {
      trendParts.push(tok);
      continue;
    }

    if (station === '-' && /^[A-Z]{4}$/.test(tok) && !['VRB', 'AUTO', 'SPEC', 'META'].includes(tok)) {
      station = tok;
      stationName = KNOWN_STATIONS[tok] || '';
      continue;
    }
    const timeMatch = tok.match(/^(\d{2})(\d{2})(\d{2})Z$/);
    if (timeMatch && obsTime === '-') {
      obsTime = `Tanggal ${timeMatch[1]}, pukul ${timeMatch[2]}:${timeMatch[3]} UTC`;
      continue;
    }

    const windMatch = tok.match(/^(VRB|\d{3})(\d{2,3})(?:G(\d{2,3}))?(KT|MPS)$/);
    if (windMatch && wind === '-') {
      const [, dir, spd, gust, unitRaw] = windMatch;
      const unit = unitRaw === 'KT' ? 'knot' : 'm/s';
      const spdNum = parseInt(spd, 10);
      if (dir === '000' && spdNum === 0) {
        wind = 'tenang (calm)';
        windNarrative = 'angin tenang (calm)';
      } else {
        const dirText =
          dir === 'VRB'
            ? 'arah berubah-ubah (VRB)'
            : `dari arah ${dir}° (${degreesToCompassIndo(parseInt(dir, 10))})`;
        const gustText = gust ? `, dengan hembusan (gust) hingga ${parseInt(gust, 10)} ${unit}` : '';
        wind = `${dir === 'VRB' ? 'Berubah-ubah' : `${dir}° (${degreesToCompassIndo(parseInt(dir, 10))})`}, ${spdNum} ${unit}${gust ? ` (gust ${parseInt(gust, 10)} ${unit})` : ''}`;
        windNarrative = `angin bertiup ${dirText} dengan kecepatan ${spdNum} ${unit}${gustText}`;
      }
      continue;
    }

    const varMatch = tok.match(/^(\d{3})V(\d{3})$/);
    if (varMatch) {
      windVar = `arah angin bervariasi antara ${varMatch[1]}° hingga ${varMatch[2]}°`;
      continue;
    }

    if (tok === 'CAVOK') {
      visibility = 'CAVOK (jarak pandang ≥ 10 km, tanpa awan rendah < 5.000 ft/CB, tanpa cuaca signifikan)';
      visNarrative = 'jarak pandang mendatar ≥ 10 km dalam kondisi CAVOK';
      continue;
    }

    if (/^\d{4}$/.test(tok) && visibility === '-' && cloudList.length === 0) {
      const vNum = parseInt(tok, 10);
      if (tok === '9999') {
        visibility = '≥ 10 km (9999)';
        visNarrative = 'jarak pandang mendatar ≥ 10 km';
      } else if (vNum >= 1000) {
        const km = (vNum / 1000).toFixed(vNum % 1000 === 0 ? 0 : 1).replace('.', ',');
        visibility = `${km} km (${vNum.toLocaleString('id-ID')} meter)`;
        visNarrative = `jarak pandang mendatar ${km} km`;
      } else {
        visibility = `${vNum.toLocaleString('id-ID')} meter`;
        visNarrative = `jarak pandang mendatar ${vNum.toLocaleString('id-ID')} meter`;
      }
      continue;
    }

    if (tok === 'NSC' || tok === 'SKC' || tok === 'NCD' || tok === 'CLR') {
      const labelMap: Record<string, string> = {
        NSC: 'tidak ada awan signifikan (NSC)',
        SKC: 'langit cerah tanpa awan (SKC)',
        NCD: 'tidak terdeteksi awan (NCD)',
        CLR: 'langit cerah (CLR)',
      };
      cloudList.push(labelMap[tok]);
      continue;
    }

    const cloudMatch = tok.match(/^(FEW|SCT|BKN|OVC)(\d{3}|\/\/\/)(CB|TCU)?$/);
    if (cloudMatch) {
      const [, amt, hCode, special] = cloudMatch;
      const amtText = METAR_CLOUD_AMOUNT[amt] || amt;
      const hFt = hCode === '///' ? 'ketinggian tak terukur' : `${(parseInt(hCode, 10) * 100).toLocaleString('id-ID')} kaki (ft)`;
      const spText =
        special === 'CB'
          ? ' jenis Cumulonimbus (CB)'
          : special === 'TCU'
            ? ' jenis Towering Cumulus (TCU)'
            : '';
      cloudList.push(`${amtText} pada ketinggian ${hFt}${spText}`);
      continue;
    }

    const tempMatch = tok.match(/^(M?\d{2})\/(M?\d{2})$/);
    if (tempMatch && tempStr === '-') {
      const parseT = (v: string) =>
        v.startsWith('M') ? `-${parseInt(v.slice(1), 10)} °C` : `${parseInt(v, 10)} °C`;
      tempStr = parseT(tempMatch[1]);
      tdStr = parseT(tempMatch[2]);
      continue;
    }

    const qnhMatch = tok.match(/^Q(\d{4})$/);
    if (qnhMatch && qnhStr === '-') {
      qnhStr = `${parseInt(qnhMatch[1], 10)} hPa`;
      continue;
    }

    const decodedWx = decodeMetarWeatherToken(tok);
    if (decodedWx) {
      wxList.push(decodedWx);
      continue;
    }

    unknownTokens.push(tok);
  }

  // Extract raw RMK text preserving original punctuation (e.g. commas)
  let rmkRaw = '';
  let rmkDecoded = '';
  if (rmkTokens.length > 0) {
    const rmkMatch = rawText.match(/\bRMK\b\s*([\s\S]*?)=?\s*$/i);
    rmkRaw = rmkMatch ? rmkMatch[1].replace(/=\s*$/, '').trim() : rmkTokens.join(' ');
    rmkDecoded = translateRemarkText(rmkRaw);
  }

  const narrativeParts: string[] = [];
  const labelHeader = kind === 'SPECI' ? 'Laporan cuaca penerbangan khusus (SPECI)' : 'Laporan cuaca penerbangan rutin (METAR)';
  narrativeParts.push(
    `${labelHeader} untuk stasiun ${stationName ? `${stationName} (${station})` : station}${obsTime !== '-' ? ` pada ${obsTime}` : ''}${flags.length > 0 ? ` [${flags.join(', ')}]` : ''}.`,
  );

  const condParts: string[] = [];
  if (windNarrative) condParts.push(`${windNarrative}${windVar ? ` (${windVar})` : ''}`);
  if (visNarrative) condParts.push(visNarrative);
  if (wxList.length > 0) condParts.push(`cuaca signifikan berupa ${wxList.join(', ')}`);
  if (cloudList.length > 0) condParts.push(`tutupan awan ${cloudList.join('; ')}`);
  if (condParts.length > 0) {
    narrativeParts.push(`Kondisi cuaca menunjukkan ${condParts.join(', ')}.`);
  }

  const thermoParts: string[] = [];
  if (tempStr !== '-' && tdStr !== '-') thermoParts.push(`suhu udara tercatat ${tempStr} dengan titik embun ${tdStr}`);
  if (qnhStr !== '-') thermoParts.push(`tekanan QNH sebesar ${qnhStr}`);
  if (trendParts.length > 0) thermoParts.push(`tren cuaca: ${trendParts.join(' ')}`);
  if (thermoParts.length > 0) {
    narrativeParts.push(`${thermoParts.join(', ')}.`);
  }
  if (rmkDecoded) {
    narrativeParts.push(`Catatan tambahan (RMK): ${rmkDecoded}.`);
  }

  return {
    kind,
    title: kind === 'SPECI' ? 'SPECI (Laporan Khusus Penerbangan)' : 'METAR (Laporan Rutin Penerbangan)',
    narrativeParagraphs: [
      narrativeParts.slice(0, 2).join(' '),
      ...(narrativeParts.length > 2 ? [narrativeParts.slice(2).join(' ')] : []),
    ],
    sections: [
      {
        title: `Rincian Unsur ${kind}`,
        elements: [
          ...(headerStr ? [{ label: 'Header WMO', value: headerStr, raw: headerStr }] : []),
          {
            label: 'Stasiun ICAO',
            value: stationName ? `${station} — ${stationName}` : station,
          },
          { label: 'Waktu Pengamatan', value: obsTime },
          { label: 'Angin', value: wind + (windVar ? ` (${windVar})` : '') },
          { label: 'Jarak Pandang', value: visibility },
          { label: 'Cuaca Signifikan', value: wxList.length > 0 ? wxList.join(', ') : '-' },
          { label: 'Awan', value: cloudList.length > 0 ? cloudList.join('; ') : '-' },
          {
            label: 'Suhu / Titik Embun',
            value: tempStr !== '-' || tdStr !== '-' ? `${tempStr} / ${tdStr}` : '-',
          },
          { label: 'Tekanan QNH', value: qnhStr },
          { label: 'Tren Cuaca', value: trendParts.length > 0 ? trendParts.join(' ') : '-' },
          ...(rmkRaw
            ? [
                {
                  label: 'Catatan (RMK)',
                  value: rmkDecoded,
                  raw: rmkRaw,
                },
              ]
            : []),
        ],
      },
    ],
    unknownTokens,
  };
}

interface AviationChunkDecoded {
  wind: string;
  windNarrative: string;
  visibility: string;
  visNarrative: string;
  wxList: string[];
  cloudList: string[];
  unknown: string[];
}

function decodeAviationWeatherChunk(tokens: string[]): AviationChunkDecoded {
  let wind = '';
  let windNarrative = '';
  let windVar = '';
  let visibility = '';
  let visNarrative = '';
  const wxList: string[] = [];
  const cloudList: string[] = [];
  const unknown: string[] = [];

  for (const tok of tokens) {
    const windMatch = tok.match(/^(VRB|\d{3})(\d{2,3})(?:G(\d{2,3}))?(KT|MPS)$/);
    if (windMatch && !wind) {
      const [, dir, spd, gust, unitRaw] = windMatch;
      const unit = unitRaw === 'KT' ? 'knot' : 'm/s';
      const spdNum = parseInt(spd, 10);
      if (dir === '000' && spdNum === 0) {
        wind = 'tenang (calm)';
        windNarrative = 'angin tenang (calm)';
      } else {
        const dirText =
          dir === 'VRB'
            ? 'arah berubah-ubah (VRB)'
            : `dari arah ${dir}° (${degreesToCompassIndo(parseInt(dir, 10))})`;
        const gustText = gust ? `, dengan hembusan (gust) hingga ${parseInt(gust, 10)} ${unit}` : '';
        wind = `${dir === 'VRB' ? 'Berubah-ubah' : `${dir}° (${degreesToCompassIndo(parseInt(dir, 10))})`}, ${spdNum} ${unit}${gust ? ` (gust ${parseInt(gust, 10)} ${unit})` : ''}`;
        windNarrative = `angin bertiup ${dirText} dengan kecepatan ${spdNum} ${unit}${gustText}`;
      }
      continue;
    }

    const varMatch = tok.match(/^(\d{3})V(\d{3})$/);
    if (varMatch) {
      windVar = `arah angin bervariasi antara ${varMatch[1]}° hingga ${varMatch[2]}°`;
      continue;
    }

    if (tok === 'CAVOK') {
      visibility = 'CAVOK (jarak pandang ≥ 10 km, tanpa awan rendah < 5.000 ft/CB, tanpa cuaca signifikan)';
      visNarrative = 'jarak pandang mendatar ≥ 10 km (CAVOK)';
      continue;
    }

    if (/^\d{4}$/.test(tok) && !visibility && cloudList.length === 0) {
      const vNum = parseInt(tok, 10);
      if (tok === '9999') {
        visibility = '≥ 10 km (9999)';
        visNarrative = 'jarak pandang mendatar ≥ 10 km';
      } else if (vNum >= 1000) {
        const km = (vNum / 1000).toFixed(vNum % 1000 === 0 ? 0 : 1).replace('.', ',');
        visibility = `${km} km (${vNum.toLocaleString('id-ID')} meter)`;
        visNarrative = `jarak pandang mendatar ${km} km`;
      } else {
        visibility = `${vNum.toLocaleString('id-ID')} meter`;
        visNarrative = `jarak pandang mendatar ${vNum.toLocaleString('id-ID')} meter`;
      }
      continue;
    }

    if (tok === 'NSC' || tok === 'SKC' || tok === 'NCD' || tok === 'CLR') {
      const labelMap: Record<string, string> = {
        NSC: 'tidak ada awan signifikan (NSC)',
        SKC: 'langit cerah tanpa awan (SKC)',
        NCD: 'tidak terdeteksi awan (NCD)',
        CLR: 'langit cerah (CLR)',
      };
      cloudList.push(labelMap[tok]);
      continue;
    }

    const cloudMatch = tok.match(/^(FEW|SCT|BKN|OVC)(\d{3}|\/\/\/)(CB|TCU)?$/);
    if (cloudMatch) {
      const [, amt, hCode, special] = cloudMatch;
      const amtText = METAR_CLOUD_AMOUNT[amt] || amt;
      const hFt = hCode === '///' ? 'ketinggian tak terukur' : `${(parseInt(hCode, 10) * 100).toLocaleString('id-ID')} kaki (ft)`;
      const spText =
        special === 'CB'
          ? ' jenis Cumulonimbus (CB)'
          : special === 'TCU'
            ? ' jenis Towering Cumulus (TCU)'
            : '';
      cloudList.push(`${amtText} pada ketinggian ${hFt}${spText}`);
      continue;
    }

    const decodedWx = decodeMetarWeatherToken(tok);
    if (decodedWx) {
      wxList.push(decodedWx);
      continue;
    }

    unknown.push(tok);
  }

  if (windVar) {
    wind = wind ? `${wind} (${windVar})` : windVar;
    windNarrative = windNarrative ? `${windNarrative} (${windVar})` : windVar;
  }

  return { wind, windNarrative, visibility, visNarrative, wxList, cloudList, unknown };
}

function formatTafShortPeriod(period: string): string {
  const m = period.match(/^(\d{2})(\d{2})\/(\d{2})(\d{2})$/);
  if (!m) return period;
  const [, d1, h1, d2, h2] = m;
  if (d1 === d2) {
    return `tgl ${d1}, ${h1}:00–${h2}:00 UTC`;
  }
  return `tgl ${d1} pkl ${h1}:00 – tgl ${d2} pkl ${h2}:00 UTC`;
}

function formatTafExtremeTemp(tok: string, kind: 'TX' | 'TN'): string | null {
  const m = tok.match(/^(TX|TN)(M?\d{2})\/(\d{2})(\d{2})Z$/);
  if (!m || m[1] !== kind) return null;
  const valStr = m[2].startsWith('M') ? `-${parseInt(m[2].slice(1), 10)} °C` : `${parseInt(m[2], 10)} °C`;
  return `${valStr} (tgl ${m[3]}, pukul ${m[4]}:00 UTC)`;
}

function decodeTaf(rawText: string): DecodedSandiResult {
  const tokens = parseTokensFromRaw(rawText);
  const { headerStr, consumedCount } = extractWmoHeader(tokens);
  const body = tokens.slice(consumedCount);

  let station = '-';
  let stationName = '';
  let issueTime = '-';
  let validityPeriod = '-';
  let validityNarrative = '';
  const flags: string[] = [];
  let maxTemp = '';
  let minTemp = '';

  const isChangeStart = (tok: string | undefined): boolean =>
    Boolean(
      tok &&
        (tok === 'TEMPO' ||
          tok === 'BECMG' ||
          /^FM\d{6}$/.test(tok) ||
          tok === 'PROB30' ||
          tok === 'PROB40'),
    );

  // Parse TAF header metadata before base weather tokens
  let cursor = 0;
  if (body[cursor] === 'TAF') cursor += 1;
  while (cursor < body.length && /^(AMD|COR|CNL|NIL|RTD)$/.test(body[cursor])) {
    const f = body[cursor];
    flags.push(
      f === 'AMD'
        ? 'Amandemen (AMD)'
        : f === 'COR'
          ? 'Koreksi (COR)'
          : f === 'CNL'
            ? 'Dibatalkan (CNL)'
            : f === 'NIL'
              ? 'Kosong (NIL)'
              : f,
    );
    cursor += 1;
  }

  if (cursor < body.length && /^[A-Z]{4}$/.test(body[cursor])) {
    station = body[cursor];
    stationName = KNOWN_STATIONS[station] || '';
    cursor += 1;
  }

  if (cursor < body.length) {
    const tMatch = body[cursor].match(/^(\d{2})(\d{2})(\d{2})Z$/);
    if (tMatch) {
      issueTime = `Tanggal ${tMatch[1]}, pukul ${tMatch[2]}:${tMatch[3]} UTC`;
      cursor += 1;
    }
  }

  if (cursor < body.length) {
    const vMatch = body[cursor].match(/^(\d{2})(\d{2})\/(\d{2})(\d{2})$/);
    if (vMatch) {
      validityPeriod = `${vMatch[1]}${vMatch[2]}/${vMatch[3]}${vMatch[4]}`;
      validityNarrative = `berlaku dari tanggal ${vMatch[1]} pukul ${vMatch[2]}:00 UTC hingga tanggal ${vMatch[3]} pukul ${vMatch[4]}:00 UTC`;
      cursor += 1;
    }
  }

  // Split remaining tokens into base condition + change groups
  const baseTokens: string[] = [];
  interface RawChangeGroup {
    kindLabel: string;
    rawPrefix: string;
    tokens: string[];
  }
  const changeGroups: RawChangeGroup[] = [];
  let currentGroup: RawChangeGroup | null = null;

  for (let i = cursor; i < body.length; i++) {
    const tok = body[i];

    // Extract TX/TN extreme temperatures anywhere cleanly
    if (/^TXM?\d{2}\/\d{4}Z$/.test(tok)) {
      maxTemp = formatTafExtremeTemp(tok, 'TX') || tok;
      continue;
    }
    if (/^TNM?\d{2}\/\d{4}Z$/.test(tok)) {
      minTemp = formatTafExtremeTemp(tok, 'TN') || tok;
      continue;
    }

    if (isChangeStart(tok)) {
      if (tok === 'PROB30' || tok === 'PROB40') {
        const pct = tok === 'PROB30' ? '30%' : '40%';
        const nextTok = body[i + 1];
        if (nextTok === 'TEMPO') {
          const periodTok = body[i + 2];
          if (periodTok && /^\d{4}\/\d{4}$/.test(periodTok)) {
            currentGroup = {
              kindLabel: `Peluang ${pct} perubahan sementara (${formatTafShortPeriod(periodTok)})`,
              rawPrefix: `${tok} TEMPO ${periodTok}`,
              tokens: [],
            };
            i += 2;
          } else {
            currentGroup = {
              kindLabel: `Peluang ${pct} perubahan sementara`,
              rawPrefix: `${tok} TEMPO`,
              tokens: [],
            };
            i += 1;
          }
        } else if (nextTok && /^\d{4}\/\d{4}$/.test(nextTok)) {
          currentGroup = {
            kindLabel: `Peluang ${pct} (${formatTafShortPeriod(nextTok)})`,
            rawPrefix: `${tok} ${nextTok}`,
            tokens: [],
          };
          i += 1;
        } else {
          currentGroup = {
            kindLabel: `Peluang ${pct}`,
            rawPrefix: tok,
            tokens: [],
          };
        }
        changeGroups.push(currentGroup);
        continue;
      }

      if (tok === 'TEMPO' || tok === 'BECMG') {
        const label = tok === 'TEMPO' ? 'Perubahan sementara' : 'Berubah bertahap';
        const periodTok = body[i + 1];
        if (periodTok && /^\d{4}\/\d{4}$/.test(periodTok)) {
          currentGroup = {
            kindLabel: `${label} (${formatTafShortPeriod(periodTok)})`,
            rawPrefix: `${tok} ${periodTok}`,
            tokens: [],
          };
          i += 1;
        } else {
          currentGroup = {
            kindLabel: label,
            rawPrefix: tok,
            tokens: [],
          };
        }
        changeGroups.push(currentGroup);
        continue;
      }

      const fmMatch = tok.match(/^FM(\d{2})(\d{2})(\d{2})$/);
      if (fmMatch) {
        currentGroup = {
          kindLabel: `Mulai tgl ${fmMatch[1]} pukul ${fmMatch[2]}:${fmMatch[3]} UTC`,
          rawPrefix: tok,
          tokens: [],
        };
        changeGroups.push(currentGroup);
        continue;
      }
    }

    if (currentGroup) {
      currentGroup.tokens.push(tok);
    } else {
      baseTokens.push(tok);
    }
  }

  const baseDecoded = decodeAviationWeatherChunk(baseTokens);
  const unknownTokens: string[] = [...baseDecoded.unknown];

  // Build base narrative paragraph
  const baseNarrParts: string[] = [
    `Prakiraan cuaca bandara (TAF) untuk stasiun ${stationName ? `${stationName} (${station})` : station}${issueTime !== '-' ? ` yang diterbitkan pada ${issueTime}` : ''}${validityNarrative ? `, ${validityNarrative}` : ''}${flags.length > 0 ? ` [${flags.join(', ')}]` : ''}.`,
  ];

  const baseCondSummary: string[] = [];
  if (baseDecoded.windNarrative) baseCondSummary.push(baseDecoded.windNarrative);
  if (baseDecoded.visNarrative) baseCondSummary.push(baseDecoded.visNarrative);
  if (baseDecoded.wxList.length > 0) baseCondSummary.push(`cuaca signifikan berupa ${baseDecoded.wxList.join(', ')}`);
  if (baseDecoded.cloudList.length > 0) baseCondSummary.push(`awan ${baseDecoded.cloudList.join('; ')}`);
  if (baseCondSummary.length > 0) {
    baseNarrParts.push(`Kondisi dasar diperkirakan ${baseCondSummary.join(', ')}.`);
  }

  const tempSummary: string[] = [];
  if (maxTemp) tempSummary.push(`suhu maksimum ${maxTemp}`);
  if (minTemp) tempSummary.push(`suhu minimum ${minTemp}`);
  if (tempSummary.length > 0) {
    baseNarrParts.push(`Prakiraan suhu ekstrem mencatat ${tempSummary.join(' dan ')}.`);
  }

  // Decode each change group into narrative bullet item + detail card
  const narrativeItems: string[] = [];
  const changeElements: DecodedElement[] = [];

  for (const grp of changeGroups) {
    const d = decodeAviationWeatherChunk(grp.tokens);
    const parts: string[] = [];
    if (d.windNarrative) parts.push(d.windNarrative);
    if (d.visNarrative) parts.push(d.visNarrative);
    if (d.wxList.length > 0) parts.push(`cuaca ${d.wxList.join(', ')}`);
    if (d.cloudList.length > 0) parts.push(`awan ${d.cloudList.join('; ')}`);
    const desc =
      parts.length > 0
        ? parts.join(', ')
        : d.unknown.length > 0
          ? d.unknown.join(' ')
          : 'tidak ada rincian tambahan';

    if (d.unknown.length > 0) {
      unknownTokens.push(...d.unknown.map((u) => `(${grp.rawPrefix}) ${u}`));
    }

    narrativeItems.push(`${grp.kindLabel}: ${desc}.`);
    changeElements.push({
      label: grp.kindLabel,
      value: desc,
      raw: grp.rawPrefix,
      note: grp.tokens.length > 0 ? grp.tokens.join(' ') : undefined,
    });
  }

  const sections: DecodedSection[] = [
    {
      title: 'Ringkasan & Kondisi Dasar TAF',
      elements: [
        ...(headerStr ? [{ label: 'Header WMO', value: headerStr, raw: headerStr }] : []),
        {
          label: 'Stasiun ICAO',
          value: stationName ? `${station} — ${stationName}` : station,
        },
        { label: 'Waktu Terbit', value: issueTime },
        {
          label: 'Periode Berlaku',
          value: validityNarrative
            ? `${validityPeriod} (${validityNarrative})`
            : '-',
        },
        { label: 'Angin (Dasar)', value: baseDecoded.wind || '-' },
        { label: 'Jarak Pandang (Dasar)', value: baseDecoded.visibility || '-' },
        {
          label: 'Cuaca Signifikan (Dasar)',
          value: baseDecoded.wxList.length > 0 ? baseDecoded.wxList.join(', ') : '-',
        },
        {
          label: 'Awan (Dasar)',
          value: baseDecoded.cloudList.length > 0 ? baseDecoded.cloudList.join('; ') : '-',
        },
        ...(maxTemp ? [{ label: 'Suhu Maksimum (TX)', value: maxTemp }] : []),
        ...(minTemp ? [{ label: 'Suhu Minimum (TN)', value: minTemp }] : []),
      ],
    },
  ];

  if (changeElements.length > 0) {
    sections.push({
      title: 'Grup Perubahan Prakiraan (TEMPO / BECMG / FM / PROB)',
      elements: changeElements,
    });
  }

  return {
    kind: 'TAF',
    title: 'TAF (Prakiraan Cuaca Bandar Udara)',
    narrativeParagraphs: [baseNarrParts.join(' ')],
    narrativeItems: narrativeItems.length > 0 ? narrativeItems : undefined,
    sections,
    unknownTokens,
  };
}

function decodeSynop(rawText: string): DecodedSandiResult {
  const tokens = parseTokensFromRaw(rawText);
  const { headerStr, consumedCount } = extractWmoHeader(tokens);
  const body = tokens.slice(consumedCount);

  let yy = '';
  let gg = '';
  let iw = '';
  let windUnit = 'knot';
  let stationId = '-';
  let stationName = '';

  let irCode = '';
  let ixCode = '';
  let hCode = '';
  let vvCode = '';

  let totalCloudN = '-';
  let windDirText = '-';
  let windSpdText = '-';
  let windNarrative = '';

  let airTemp = '-';
  let dewPoint = '-';
  let qfeText = '-';
  let qffText = '-';
  let pressureTendency = '-';
  let rainfall = '-';
  let presentWx = '-';
  let pastWx = '-';
  let nhText = '-';
  let clText = '-';
  let cmText = '-';
  let chText = '-';

  // Seksi 3
  let hasSection3 = false;
  let cloudMoveText = '';
  const cloudMoveParts: string[] = [];
  const sec3Layers: { raw: string; text: string }[] = [];
  const sec3Extras: DecodedElement[] = [];
  let evapNarrative = '';
  let sunshineNarrative = '';
  const radiationParts: { raw: string; text: string }[] = [];
  const unknownTokens: string[] = [];

  const sec3Index = body.indexOf('333');
  const sec1Tokens = sec3Index >= 0 ? body.slice(0, sec3Index) : body;
  const sec3Tokens = sec3Index >= 0 ? body.slice(sec3Index + 1) : [];
  hasSection3 = sec3Index >= 0;

  let cursor = 0;

  // Check AAXX YYGGiw
  if (sec1Tokens[cursor] === 'AAXX') {
    cursor += 1;
    const yygg = sec1Tokens[cursor];
    if (yygg && /^\d{4}[0-4/]$/.test(yygg)) {
      yy = yygg.slice(0, 2);
      gg = yygg.slice(2, 4);
      iw = yygg[4];
      windUnit = iw === '3' || iw === '4' ? 'knot' : iw === '0' || iw === '1' ? 'm/s' : 'satuan tak diketahui';
      cursor += 1;
    }
  }

  // Station number (IIiii)
  if (sec1Tokens[cursor] && /^\d{5}$/.test(sec1Tokens[cursor])) {
    stationId = sec1Tokens[cursor];
    stationName = KNOWN_STATIONS[stationId] || '';
    cursor += 1;
  }

  // iR ix h VV
  if (sec1Tokens[cursor] && /^[0-4/][1-7/][\d/][\d/]{2}$/.test(sec1Tokens[cursor])) {
    const grp = sec1Tokens[cursor];
    irCode = grp[0];
    ixCode = grp[1];
    hCode = grp[2];
    vvCode = grp.slice(3, 5);
    cursor += 1;
  }

  // Nddff
  if (sec1Tokens[cursor] && /^[\d/]{5}$/.test(sec1Tokens[cursor])) {
    const grp = sec1Tokens[cursor];
    const nChar = grp[0];
    const ddStr = grp.slice(1, 3);
    const ffStr = grp.slice(3, 5);
    totalCloudN = decodeCloudAmountOktas(nChar);

    if (ddStr === '00' && ffStr === '00') {
      windDirText = 'Tenang (calm)';
      windSpdText = `0 ${windUnit}`;
      windNarrative = 'angin dalam keadaan tenang (calm)';
    } else if (ddStr === '99') {
      windDirText = 'Berubah-ubah (variable)';
      windSpdText = `${parseInt(ffStr, 10)} ${windUnit}`;
      windNarrative = `angin bertiup dengan arah berubah-ubah berkecepatan ${parseInt(ffStr, 10)} ${windUnit}`;
    } else if (/^\d{2}$/.test(ddStr) && /^\d{2}$/.test(ffStr)) {
      const deg = parseInt(ddStr, 10) * 10;
      const spd = parseInt(ffStr, 10);
      const compass = degreesToCompassIndo(deg);
      windDirText = `${deg}° (${compass})`;
      windSpdText = `${spd} ${windUnit}`;
      windNarrative = `angin bertiup dari arah ${deg}° (${compass}) dengan kecepatan ${spd} ${windUnit}`;
    } else {
      windDirText = ddStr === '//' ? 'tidak diketahui' : `kode ${ddStr}`;
      windSpdText = ffStr === '//' ? 'tidak diketahui' : `kode ${ffStr}`;
    }
    cursor += 1;
  }

  // Remaining Section 1 groups (keyed by leading digit)
  for (let i = cursor; i < sec1Tokens.length; i++) {
    const tok = sec1Tokens[i];
    if (tok === '555' || tok === '444' || tok === '222') {
      sec3Extras.push({ label: `Seksi ${tok}`, value: 'Grup tambahan terdeteksi (belum di-decode)', raw: tok });
      break;
    }
    if (/^1[01]\d{3}$/.test(tok)) {
      airTemp = decodeSignedTempTenths(tok[1], tok.slice(2)) || '-';
    } else if (/^2[01]\d{3}$/.test(tok)) {
      dewPoint = decodeSignedTempTenths(tok[1], tok.slice(2)) || '-';
    } else if (/^3\d{4}$/.test(tok)) {
      qfeText = decodeSynopPressure(tok.slice(1)) || '-';
    } else if (/^4\d{4}$/.test(tok)) {
      qffText = decodeSynopPressure(tok.slice(1)) || '-';
    } else if (/^5[0-8/][\d/]{3}$/.test(tok)) {
      const a = tok[1];
      const ppp = tok.slice(2);
      const aText = WMO_PRESSURE_TENDENCY[a] || `kode a=${a}`;
      const pppVal = /^\d{3}$/.test(ppp) ? `${(parseInt(ppp, 10) / 10).toFixed(1).replace('.', ',')} hPa` : 'tidak diketahui';
      pressureTendency = `${aText} (perubahan ${pppVal})`;
    } else if (/^6[\d/]{3}[\d/]$/.test(tok)) {
      rainfall = decodeSynopRainfall(tok.slice(1, 4), tok[4]);
    } else if (/^7[\d/]{2}[\d/]{2}$/.test(tok)) {
      const ww = tok.slice(1, 3);
      const w1 = tok[3];
      const w2 = tok[4];
      presentWx = ww === '//' ? 'tidak dilaporkan' : WMO_WW[ww] || `kode ww=${ww} (belum dikenali)`;
      const w1Text = WMO_PAST_WX[w1] || `kode ${w1}`;
      const w2Text = WMO_PAST_WX[w2] || `kode ${w2}`;
      pastWx = w1 === w2 ? w1Text : `W1: ${w1Text}; W2: ${w2Text}`;
    } else if (/^8[\d/][\d/][\d/][\d/]$/.test(tok)) {
      nhText = decodeCloudAmountOktas(tok[1]);
      clText = WMO_CL[tok[2]] || `kode CL=${tok[2]}`;
      cmText = WMO_CM[tok[3]] || `kode CM=${tok[3]}`;
      chText = WMO_CH[tok[4]] || `kode CH=${tok[4]}`;
    } else {
      unknownTokens.push(tok);
    }
  }

  // Decode Section 3 groups
  for (const tok of sec3Tokens) {
    if (tok === '555') break;

    if (/^56[\d/]{3}$/.test(tok)) {
      const dl = tok[2];
      const dm = tok[3];
      const dh = tok[4];
      const dlText = WMO_CLOUD_DIR[dl] || `kode ${dl}`;
      const dmText = WMO_CLOUD_DIR[dm] || `kode ${dm}`;
      const dhText = WMO_CLOUD_DIR[dh] || `kode ${dh}`;
      cloudMoveText = `Awan rendah: ${dlText}; Awan menengah: ${dmText}; Awan tinggi: ${dhText}`;
      cloudMoveParts.push(
        `arah pergerakan awan rendah ${dlText}, awan menengah ${dmText}, dan awan tinggi ${dhText}`,
      );
    } else if (/^8[\d/][\d/][\d/]{2}$/.test(tok)) {
      const ns = tok[1];
      const c = tok[2];
      const hshs = tok.slice(3, 5);
      const nsText = ns === '/' ? 'tidak diketahui' : `${ns} oktas`;
      const cText = WMO_CLOUD_GENUS[c] || `kode awan ${c}`;
      const hDecoded = decodeSynopHshs(hshs);
      const hText = hDecoded ? `${hDecoded.meters} (${hDecoded.feet})` : 'ketinggian tidak diketahui';
      sec3Layers.push({
        raw: tok,
        text: `${nsText} awan ${cText} pada ketinggian dasar ${hText}`,
      });
    } else if (/^1[01]\d{3}$/.test(tok)) {
      sec3Extras.push({
        label: 'Suhu Maksimum (Seksi 3)',
        value: decodeSignedTempTenths(tok[1], tok.slice(2)) || '-',
        raw: tok,
      });
    } else if (/^2[01]\d{3}$/.test(tok)) {
      sec3Extras.push({
        label: 'Suhu Minimum (Seksi 3)',
        value: decodeSignedTempTenths(tok[1], tok.slice(2)) || '-',
        raw: tok,
      });
    } else if (/^5[89]\d{3}$/.test(tok)) {
      const dir = tok[1] === '8' ? 'naik' : 'turun';
      const val = (parseInt(tok.slice(2), 10) / 10).toFixed(1).replace('.', ',');
      sec3Extras.push({
        label: 'Perubahan Tekanan 24 Jam',
        value: `${dir} ${val} hPa`,
        raw: tok,
      });
    } else if (tok === '55508' || /^555\d{2}$/.test(tok)) {
      radiationParts.push({
        raw: tok,
        text:
          tok === '55508'
            ? `${tok} (indikator grup tambahan BMKG)`
            : `${tok} (indikator/grup tambahan BMKGSoft)`,
      });
    } else if (/^55\d{3}$/.test(tok)) {
      const sss = parseInt(tok.slice(2), 10);
      if (sss <= 240) {
        const jam = (sss / 10).toFixed(1).replace('.', ',');
        sec3Extras.push({
          label: 'Lama Penyinaran Matahari',
          value: `${jam} jam`,
          raw: tok,
        });
        sunshineNarrative = `lama penyinaran matahari 24 jam selama ${jam} jam`;
      } else {
        radiationParts.push({
          raw: tok,
          text: `${tok} (kode tambahan/radiasi BMKGSoft: ${tok.slice(2)})`,
        });
      }
    } else if (/^51\d{3}$/.test(tok)) {
      radiationParts.push({
        raw: tok,
        text: `${tok} (kode radiasi tambahan: ${tok.slice(2)})`,
      });
    } else if (/^5[02347]\d{3}$/.test(tok)) {
      const eee = parseInt(tok.slice(1, 4), 10);
      const ie = tok[4];
      const evapMm = (eee / 10).toFixed(1).replace('.', ',');
      const ieMap: Record<string, string> = {
        '0': 'panci terbuka',
        '1': 'lysimeter',
        '2': 'evaporimeter Piche',
        '3': 'panci evaporasi Kelas A',
        '4': 'evaporimeter lainnya',
      };
      const ieDesc = ieMap[ie] || `indikator alat iE=${ie}`;
      sec3Extras.push({
        label: 'Penguapan 24 Jam',
        value: `${evapMm} mm (${ieDesc})`,
        raw: tok,
        note: ie === '0' ? 'Standar BMKG (iE=0)' : undefined,
      });
      evapNarrative = `penguapan 24 jam sebesar ${evapMm} mm (${ieDesc})`;
    } else if (/^6[\d/]{3}[\d/]$/.test(tok)) {
      sec3Extras.push({
        label: 'Curah Hujan (Seksi 3)',
        value: decodeSynopRainfall(tok.slice(1, 4), tok[4]),
        raw: tok,
      });
    } else if (/^7\d{4}$/.test(tok)) {
      const r24 = parseInt(tok.slice(1), 10);
      sec3Extras.push({
        label: 'Curah Hujan 24 Jam',
        value: r24 === 9999 ? 'tidak terukur (< 0,1 mm)' : `${(r24 / 10).toFixed(1).replace('.', ',')} mm`,
        raw: tok,
      });
    } else {
      unknownTokens.push(`(Seksi 3) ${tok}`);
    }
  }

  // Build natural 1-2 paragraph Indonesian narrative covering BOTH Section 1 and Section 3
  const p1Parts: string[] = [];
  const waktuLabel = yy && gg ? `tanggal ${yy} pukul ${gg}:00 UTC` : 'waktu pengamatan tidak lengkap';
  p1Parts.push(
    `Laporan sinoptik (SYNOP) dari ${stationName ? `${stationName} (nomor stasiun ${stationId})` : `stasiun ${stationId}`} untuk ${waktuLabel}${headerStr ? ` dengan header buletin ${headerStr}` : ''}.`,
  );

  const weatherSummary: string[] = [];
  if (totalCloudN !== '-') weatherSummary.push(`tutupan awan total sebesar ${totalCloudN}`);
  if (windNarrative) weatherSummary.push(windNarrative);
  if (vvCode) weatherSummary.push(`jarak pandang mendatar ${decodeSynopVV(vvCode)}`);
  if (presentWx !== '-' && presentWx !== 'tidak dilaporkan') weatherSummary.push(`cuaca saat ini: ${presentWx.toLowerCase()}`);
  if (weatherSummary.length > 0) {
    p1Parts.push(`Kondisi udara permukaan mencatat ${weatherSummary.join(', ')}.`);
  }

  const p2Parts: string[] = [];
  const thermoSummary: string[] = [];
  if (airTemp !== '-') thermoSummary.push(`suhu udara ${airTemp}`);
  if (dewPoint !== '-') thermoSummary.push(`titik embun ${dewPoint}`);
  if (qfeText !== '-') thermoSummary.push(`tekanan stasiun (QFE) ${qfeText}`);
  if (qffText !== '-') thermoSummary.push(`tekanan permukaan laut (QFF) ${qffText}`);
  if (pressureTendency !== '-') thermoSummary.push(`kecenderungan tekanan 3 jam: ${pressureTendency.toLowerCase()}`);
  if (rainfall !== '-') thermoSummary.push(`curah hujan ${rainfall}`);
  if (thermoSummary.length > 0) {
    p2Parts.push(`Parameter termodinamika meliputi ${thermoSummary.join(', ')}.`);
  }

  const cloudDetails: string[] = [];
  if (clText !== '-') cloudDetails.push(`awan rendah ${clText}`);
  if (cmText !== '-') cloudDetails.push(`awan menengah ${cmText}`);
  if (chText !== '-') cloudDetails.push(`awan tinggi ${chText}`);
  if (cloudDetails.length > 0) {
    p2Parts.push(`Komposisi awan terdiri dari ${cloudDetails.join(', ')}.`);
  }

  if (cloudMoveParts.length > 0 || sec3Layers.length > 0 || evapNarrative || sunshineNarrative) {
    const sec3Narr: string[] = [];
    if (cloudMoveParts.length > 0) sec3Narr.push(cloudMoveParts.join(', '));
    if (sec3Layers.length > 0) sec3Narr.push(`lapisan awan yang teramati berupa ${sec3Layers.map((l) => l.text).join('; ')}`);
    if (evapNarrative) sec3Narr.push(evapNarrative);
    if (sunshineNarrative) sec3Narr.push(sunshineNarrative);
    const joinedSec3 =
      sec3Narr.length === 1
        ? sec3Narr[0]
        : sec3Narr.length === 2
          ? `${sec3Narr[0]} serta ${sec3Narr[1]}`
          : `${sec3Narr.slice(0, -1).join(', ')}, serta ${sec3Narr[sec3Narr.length - 1]}`;
    p2Parts.push(`Berdasarkan Seksi 3, tercatat ${joinedSec3}.`);
  }

  const sec1Elements: DecodedElement[] = [
    ...(headerStr ? [{ label: 'Header Buletin', value: headerStr, raw: headerStr }] : []),
    {
      label: 'Waktu & Satuan Angin',
      value: yy && gg ? `Tanggal ${yy}, pukul ${gg}:00 UTC (i_w=${iw}, satuan ${windUnit})` : '-',
      raw: yy && gg ? `AAXX ${yy}${gg}${iw}` : undefined,
    },
    {
      label: 'Stasiun',
      value: stationName ? `${stationId} — ${stationName}` : stationId,
      raw: stationId !== '-' ? stationId : undefined,
    },
    {
      label: 'Angin',
      value: windDirText !== '-' ? `${windDirText}, ${windSpdText}` : '-',
    },
    {
      label: 'Jarak Pandang (VV)',
      value: vvCode ? decodeSynopVV(vvCode) : '-',
      raw: vvCode ? `VV=${vvCode}` : undefined,
    },
    {
      label: 'Dasar Awan Terendah (h)',
      value: hCode ? WMO_H_CODE[hCode] || `kode h=${hCode}` : '-',
      raw: irCode && ixCode && hCode ? `${irCode}${ixCode}${hCode}${vvCode}` : undefined,
      note:
        irCode || ixCode
          ? `iR=${irCode} (${WMO_IR[irCode] || '-'}), ix=${ixCode} (${WMO_IX[ixCode] || '-'})`
          : undefined,
    },
    {
      label: 'Tutupan Awan Total (N)',
      value: totalCloudN,
    },
    {
      label: 'Suhu / Titik Embun',
      value: airTemp !== '-' || dewPoint !== '-' ? `${airTemp} / ${dewPoint}` : '-',
    },
    {
      label: 'Tekanan QFE / QFF',
      value: qfeText !== '-' || qffText !== '-' ? `QFE ${qfeText} · QFF ${qffText}` : '-',
    },
    {
      label: 'Kecenderungan Tekanan (5appp)',
      value: pressureTendency,
    },
    {
      label: 'Curah Hujan (6RRRtR)',
      value: rainfall,
    },
    {
      label: 'Cuaca Sekarang & Lalu (7wwW1W2)',
      value:
        presentWx !== '-' || pastWx !== '-'
          ? `Sekarang: ${presentWx}${pastWx !== '-' ? ` · Lalu: ${pastWx}` : ''}`
          : '-',
    },
    {
      label: 'Awan Rendah/Menengah/Tinggi (8NhCLCMCH)',
      value:
        nhText !== '-' || clText !== '-'
          ? `Nh: ${nhText} · CL: ${clText} · CM: ${cmText} · CH: ${chText}`
          : '-',
    },
  ];

  const sections: DecodedSection[] = [
    {
      title: 'Seksi 1 — Data Utama Sinoptik',
      elements: sec1Elements,
    },
  ];

  if (hasSection3 || cloudMoveText || sec3Layers.length > 0 || sec3Extras.length > 0 || radiationParts.length > 0) {
    const sec3Elements: DecodedElement[] = [
      ...(cloudMoveText
        ? [{ label: 'Arah Gerak Awan (56DLDMDH)', value: cloudMoveText }]
        : []),
      ...sec3Layers.map((layer, idx) => ({
        label: `Lapisan Awan #${idx + 1} (${layer.raw})`,
        value: layer.text,
      })),
      ...sec3Extras,
      ...(radiationParts.length > 0
        ? [
            {
              label: 'Parameter Radiasi / Tambahan (BMKGSoft)',
              value: radiationParts.map((p) => p.text).join(' · '),
              raw: radiationParts.map((p) => p.raw).join(' '),
            },
          ]
        : []),
    ];

    sections.push({
      title: 'Seksi 3 — Grup Tambahan (333)',
      elements:
        sec3Elements.length > 0
          ? sec3Elements
          : [{ label: 'Status Seksi 3', value: 'Grup 333 ada, namun belum ada sub-grup yang dikenali.' }],
    });
  }

  return {
    kind: 'SYNOP',
    title: 'SYNOP (Laporan Pengamatan Sinoptik Permukaan)',
    narrativeParagraphs: [p1Parts.join(' '), ...(p2Parts.length > 0 ? [p2Parts.join(' ')] : [])],
    sections,
    unknownTokens,
  };
}

export function decodeGtsSandi(rawText: string, preferredType?: GtsSandiType): DecodedSandiResult {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return {
      kind: 'UNKNOWN',
      title: 'Sandi Kosong',
      narrativeParagraphs: ['Masukkan teks sandi terlebih dahulu untuk melihat hasil terjemahan.'],
      sections: [],
      unknownTokens: [],
    };
  }

  const upper = trimmed.toUpperCase();

  // Auto-detect based on strong signatures in text first
  const isSynop = /\bAAXX\b/.test(upper) || /\b(SMID|SIID)\d{2}\b/.test(upper) || /\b97380\b/.test(upper);
  const isSpeci = /\bSPECI\b/.test(upper) || /\bSPID\d{2}\b/.test(upper);
  const isMetar = /\bMETAR\b/.test(upper) || /\bSAID\d{2}\b/.test(upper);
  const isTaf = /\bTAF\b/.test(upper) || /\bFTID\d{2}\b/.test(upper);
  const isWxrev = /\bWXREV\b/.test(upper);

  if (isSynop && !isMetar && !isSpeci) {
    return decodeSynop(trimmed);
  }
  if (isSpeci || isMetar) {
    return decodeMetarSpeci(trimmed);
  }
  if (isTaf && !isSynop && !isMetar && !isSpeci) {
    return decodeTaf(trimmed);
  }
  if (isWxrev) {
    return {
      kind: 'WXREV',
      title: 'WXREV (Weather Review)',
      narrativeParagraphs: [
        'Terdeteksi sebagai laporan WXREV. Pastikan header buletin dan penutup tanda "=" sudah sesuai format stasiun.',
      ],
      sections: [
        {
          title: 'Ringkasan WXREV',
          elements: [{ label: 'Isi Sandi', value: trimmed }],
        },
      ],
      unknownTokens: [],
    };
  }

  // Fallback to selected dropdown type
  if (preferredType === 'SYNOP') return decodeSynop(trimmed);
  if (preferredType === 'METAR') return decodeMetarSpeci(trimmed);
  if (preferredType === 'TAF') return decodeTaf(trimmed);

  return {
    kind: 'UNKNOWN',
    title: 'Jenis Sandi Belum Dikenali',
    narrativeParagraphs: [
      'Format teks belum dikenali sebagai METAR/SPECI, TAF, maupun SYNOP. Pastikan sandi diawali kata kunci seperti METAR, SPECI, TAF, atau AAXX.',
    ],
    sections: [],
    unknownTokens: [],
  };
}
