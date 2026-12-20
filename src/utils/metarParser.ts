import type { AwsDerivedMetar, CrossCheckIssue, ParsedQam, QamConfig } from '../types/qam';

const QAM_LABELS = {
  LOCATION: 'LOCATION  : ',
  DATE: 'DATE      : ',
  TIME: 'TIME       : ',
  DIVIDER: '==================',
  WIND: 'WIND             : ',
  VISIBILITY: 'VISIBILITY    : ',
  RVR: 'RVR                : ',
  WEATHER: 'WEATHER     : ',
  CLOUD: 'CLOUD           : ',
  TT_TD: 'TT/TD            : ',
  QNH: 'QNH                : ',
  QFE: 'QFE                 : ',
  SUPP_INFO: 'SUPP. INFO  : ',
  TREND: 'TREND           : ',
};

const PRECIP_CODES = new Set(['DZ', 'RA', 'SN', 'SG', 'IC', 'PL', 'GR', 'GS', 'UP']);
const DESCRIPTOR_CODES = new Set(['MI', 'BC', 'PR', 'DR', 'BL', 'SH', 'TS', 'FZ']);
const OBSCURATION_OTHER_CODES = new Set(['BR', 'FG', 'FU', 'VA', 'DU', 'SA', 'HZ', 'PO', 'SQ', 'FC', 'SS', 'DS']);

export function parseWeatherToken(token: string): string | null {
  if (!token) return null;
  if (token === 'NSW') return 'NSW';

  let prefix = '';
  let rest = token;

  if (rest.startsWith('-') || rest.startsWith('+')) {
    prefix = rest[0];
    rest = rest.slice(1);
  } else if (rest.startsWith('VC')) {
    prefix = 'VC';
    rest = rest.slice(2);
  }

  if (!rest || rest.length % 2 !== 0 || rest.length > 8) return null;

  const pairs = rest.match(/.{2}/g) || [];
  let descriptor = '';
  let idx = 0;

  const firstPair = pairs[0];
  if (firstPair && DESCRIPTOR_CODES.has(firstPair)) {
    descriptor = firstPair;
    idx = 1;
  }

  const remainingPairs = pairs.slice(idx);
  if (remainingPairs.length === 0) {
    if (descriptor !== 'TS' && !(prefix === 'VC' && descriptor === 'SH')) {
      return null;
    }
  } else {
    for (const p of remainingPairs) {
      if (!PRECIP_CODES.has(p) && !OBSCURATION_OTHER_CODES.has(p)) {
        return null;
      }
    }
  }

  if (prefix === '-') return `FBL ${rest}`;
  if (prefix === '+') return `HVY ${rest}`;
  if (prefix === 'VC') return `VC${rest}`;

  const hasPrecip =
    remainingPairs.some((p) => PRECIP_CODES.has(p)) && descriptor !== 'DR' && descriptor !== 'BL';
  if (hasPrecip) return `MOD ${rest}`;

  return rest;
}

export function formatVisibilityValue(visStr: string): string | null {
  const val = parseInt(visStr, 10);
  if (isNaN(val)) return null;
  if (val === 9999) return '10 KM';
  if (val >= 5000) {
    const km = val / 1000;
    return `${Number.isInteger(km) ? km : parseFloat(km.toFixed(1))} KM`;
  }
  return `${val} M`;
}

export function parseCloudToken(token: string, cbFormat: 'typeFirst' | 'heightFirst' = 'typeFirst'): string | null {
  if (['NSC', 'NCD', 'SKC'].includes(token)) return token;

  const vvMatch = token.match(/^VV(\d{3}|\/\/\/)$/);
  if (vvMatch) {
    if (vvMatch[1] === '///') return 'VV INDC';
    return `VER VIS ${parseInt(vvMatch[1], 10) * 100} FT`;
  }

  const cldMatch = token.match(/^(FEW|SCT|BKN|OVC)(\d{3}|\/\/\/)(CB|TCU|\/\/\/)?$/);
  if (cldMatch) {
    const amount = cldMatch[1];
    const heightStr = cldMatch[2] === '///' ? '/// FT' : `${parseInt(cldMatch[2], 10) * 100} FT`;
    const cloudType = cldMatch[3] && cldMatch[3] !== '///' ? cldMatch[3] : '';

    if (cloudType) {
      return cbFormat === 'heightFirst'
        ? `${amount} ${heightStr} ${cloudType}`
        : `${amount} ${cloudType} ${heightStr}`;
    }
    return `${amount} ${heightStr}`;
  }

  return null;
}

export function parseWindToken(token: string): string | null {
  const m = token.match(/^(VRB|\d{3})(\d{2,3})(?:G(\d{2,3}))?(KT|MPS|KMH)$/);
  if (!m) return null;

  const dir = m[1];
  const spd = m[2];
  const gust = m[3];
  const unit = m[4];

  if (dir === '000' && parseInt(spd, 10) === 0 && !gust) {
    return 'CALM';
  }

  let base = dir === 'VRB' ? `VRB/${spd}${unit}` : `${dir}°/${spd}${unit}`;
  if (gust) base += ` MAX ${gust}${unit}`;
  return base;
}

export function formatQamWindRange(token: string): string | null {
  const m = token.match(/^(VRB|\d{3})(\d{2,3})(?:G(\d{2,3}))?(KT|MPS|KMH)$/);
  if (!m) return null;

  const dir = m[1];
  const spd = m[2];
  const gust = m[3];
  const unit = m[4];

  if (dir === '000' && parseInt(spd, 10) === 0 && !gust) {
    return 'CALM';
  }

  const speedVal = parseInt(spd, 10);
  const minSpd = String(Math.max(1, speedVal - 2)).padStart(2, '0');
  const maxSpd = String(speedVal + 2).padStart(2, '0');
  const speedRange = `${minSpd} - ${maxSpd} ${unit}`;

  let dirPart = 'VRB';
  if (dir !== 'VRB') {
    const dirVal = parseInt(dir, 10);
    const wrapCompass = (deg: number) => {
      let d = deg;
      while (d <= 0) d += 360;
      while (d > 360) d -= 360;
      return String(d).padStart(3, '0');
    };
    dirPart = `${wrapCompass(dirVal - 20)} - ${wrapCompass(dirVal + 20)}`;
  }

  let result = `${dirPart} / ${speedRange}`;
  if (gust) result += ` MAX ${gust}${unit}`;
  return result;
}

export function parseRvrToken(token: string): string | null {
  const m = token.match(/^R(\d{2}[LRC]?)\/([PM]?)(\d{4})(?:V([PM]?)(\d{4}))?([UDN])?$/);
  if (!m) return null;

  const rwy = m[1];
  const tendMap: Record<string, string> = { U: ' UPWARD', D: ' DOWNWARD', N: ' NC' };
  const prefixMap: Record<string, string> = { P: 'ABV ', M: 'BLW ', '': '' };

  const v1 = `${prefixMap[m[2] || '']}${parseInt(m[3], 10)}`;
  let rangeText = `${v1} M`;
  if (m[5]) {
    const v2 = `${prefixMap[m[4] || '']}${parseInt(m[5], 10)}`;
    rangeText = `${v1}-${v2} M`;
  }
  const tendency = m[6] ? tendMap[m[6]] || '' : '';
  return `RWY ${rwy} ${rangeText}${tendency}`;
}

export function formatTrendTokens(trendTokens: string[], cbFormat: 'typeFirst' | 'heightFirst'): string {
  if (!trendTokens || trendTokens.length === 0) return '-';
  if (trendTokens.length === 1 && trendTokens[0] === 'NOSIG') return 'NOSIG';

  return trendTokens
    .map((tok) => {
      if (['NOSIG', 'BECMG', 'TEMPO', 'NSW', 'CAVOK', 'NSC'].includes(tok)) return tok;
      if (/^(FM|TL|AT)\d{4}$/.test(tok)) return tok;
      const w = parseWindToken(tok);
      if (w) return w;
      if (/^\d{4}$/.test(tok)) return formatVisibilityValue(tok) || tok;
      const wx = parseWeatherToken(tok);
      if (wx) return wx;
      const cld = parseCloudToken(tok, cbFormat);
      if (cld) return cld;
      return tok;
    })
    .join(' ');
}

export function parseMetarToQam(rawInput: string, config: QamConfig): ParsedQam {
  const emptyResult: ParsedQam = {
    valid: false,
    rawType: 'KOSONG',
    reportTitle: 'MET REPORT (QAM)',
    location: '-',
    dateStr: `-/${config.month}/${config.year}`,
    timeStr: '- UTC',
    previewClock: '--:--',
    wind: '-',
    visibility: '-',
    rvr: '-',
    weather: '-',
    cloud: '-',
    ttTd: '-',
    qnh: '-',
    qfe: '-',
    suppInfo: config.customSuppInfo ? config.customSuppInfo.toUpperCase() : '-',
    trend: '-',
    numericTemp: null,
    numericDewPoint: null,
    numericQnh: null,
    numericWindKt: null,
    numericWindDir: null,
  };

  try {
    let cleaned = (rawInput || '').toUpperCase().replace(/\s+/g, ' ').trim();
    cleaned = cleaned.replace(/=+$/, '').trim();
    if (!cleaned) return emptyResult;

    const allTokens = cleaned.split(' ').filter(Boolean);
    const trendKeywords = new Set(['NOSIG', 'BECMG', 'TEMPO']);
    let trendIdx = -1;
    let rmkIdx = -1;

    for (let i = 0; i < allTokens.length; i++) {
      if (allTokens[i] === 'RMK' && rmkIdx === -1) {
        rmkIdx = i;
      } else if (trendKeywords.has(allTokens[i]) && trendIdx === -1 && i >= 2) {
        trendIdx = i;
      }
    }

    let bodyTokens: string[] = [];
    let trendTokens: string[] = [];
    let rmkTokens: string[] = [];

    if (trendIdx !== -1 && rmkIdx !== -1) {
      if (trendIdx < rmkIdx) {
        bodyTokens = allTokens.slice(0, trendIdx);
        trendTokens = allTokens.slice(trendIdx, rmkIdx);
        rmkTokens = allTokens.slice(rmkIdx + 1);
      } else {
        bodyTokens = allTokens.slice(0, rmkIdx);
        rmkTokens = allTokens.slice(rmkIdx + 1, trendIdx);
        trendTokens = allTokens.slice(trendIdx);
      }
    } else if (trendIdx !== -1) {
      bodyTokens = allTokens.slice(0, trendIdx);
      trendTokens = allTokens.slice(trendIdx);
    } else if (rmkIdx !== -1) {
      bodyTokens = allTokens.slice(0, rmkIdx);
      rmkTokens = allTokens.slice(rmkIdx + 1);
    } else {
      bodyTokens = allTokens.slice();
    }

    let rawType = 'METAR';
    let location = '';
    let day = '';
    let hour = '';
    let minute = '';
    let timestampFound = false;

    let windMain = '';
    let windRawToken = '';
    let windVar = '';
    let numericWindKt: number | null = null;
    let numericWindDir: number | null = null;
    let isCavok = false;
    const visParts: string[] = [];
    const rvrList: string[] = [];
    const weatherList: string[] = [];
    const cloudList: string[] = [];
    let ttTd = '';
    let numericTemp: number | null = null;
    let numericDewPoint: number | null = null;
    let qnhVal: number | null = null;
    const suppList: string[] = [];

    const ignoredModifiers = new Set(['COR', 'AMD', 'AUTO', 'NIL']);

    for (let i = 0; i < bodyTokens.length; i++) {
      const tok = bodyTokens[i];

      if (i <= 1 && (tok === 'METAR' || tok === 'SPECI')) {
        rawType = tok;
        continue;
      }
      if (ignoredModifiers.has(tok)) continue;

      if (!location && !timestampFound && !windMain && /^[A-Z]{4}$/.test(tok) && tok !== 'CAVOK') {
        location = tok;
        continue;
      }

      const dtMatch = tok.match(/^(\d{2})(\d{2})(\d{2})Z$/);
      if (dtMatch && !timestampFound) {
        day = dtMatch[1];
        hour = dtMatch[2];
        minute = dtMatch[3];
        timestampFound = true;
        continue;
      }

      if (!windMain) {
        const parsedWind = parseWindToken(tok);
        if (parsedWind) {
          windMain = parsedWind;
          windRawToken = tok;
          const wm = tok.match(/^(VRB|\d{3})(\d{2,3})(?:G(\d{2,3}))?(KT|MPS|KMH)$/);
          if (wm) {
            const rawSpd = parseInt(wm[2], 10);
            numericWindKt =
              wm[4] === 'MPS' ? Math.round(rawSpd * 1.94384) : wm[4] === 'KMH' ? Math.round(rawSpd * 0.539957) : rawSpd;
            numericWindDir = wm[1] === 'VRB' ? null : parseInt(wm[1], 10);
          }
          continue;
        }
      }

      const varMatch = tok.match(/^(\d{3})V(\d{3})$/);
      if (varMatch && windMain && !windVar) {
        windVar = `VRB BTN ${varMatch[1]}°/ AND ${varMatch[2]}°/`;
        continue;
      }

      if (tok === 'CAVOK') {
        isCavok = true;
        continue;
      }

      const visMatch = tok.match(/^(\d{4})([NSEW]{1,2})?$/);
      if (visMatch && qnhVal === null && cloudList.length === 0 && weatherList.length === 0) {
        const formattedVis = formatVisibilityValue(visMatch[1]);
        if (formattedVis) {
          visParts.push(visMatch[2] ? `${formattedVis} ${visMatch[2]}` : formattedVis);
          continue;
        }
      }

      const parsedRvr = parseRvrToken(tok);
      if (parsedRvr) {
        rvrList.push(parsedRvr);
        continue;
      }

      const tempMatch = tok.match(/^(M?\d{2})\/(M?\d{2})$/);
      if (tempMatch && !ttTd) {
        const parseNumericT = (t: string) =>
          t.startsWith('M') ? -parseInt(t.slice(1), 10) : parseInt(t, 10);
        numericTemp = parseNumericT(tempMatch[1]);
        numericDewPoint = parseNumericT(tempMatch[2]);

        const formatTemp = (t: string, decimalStr?: string, manualIntStr?: string) => {
          const cleanDec = (decimalStr || '').replace(/[^\d]/g, '');
          const decPart = cleanDec ? `.${cleanDec}` : '';
          const cleanManual = (manualIntStr || '').trim().replace(/[^\d-]/g, '');
          if (/^-?\d{1,2}$/.test(cleanManual)) {
            if (cleanManual.startsWith('-')) {
              const n = parseInt(cleanManual.slice(1), 10);
              return n === 0 ? `0${decPart}°C` : `-${n}${decPart}°C`;
            }
            const padded = cleanManual.padStart(2, '0');
            return `${padded}${decPart}°C`;
          }
          if (t.startsWith('M')) {
            const n = parseInt(t.slice(1), 10);
            return n === 0 ? `0${decPart}°C` : `-${n}${decPart}°C`;
          }
          return `${t}${decPart}°C`;
        };
        ttTd = `${formatTemp(tempMatch[1], config.ttDecimal, config.ttManual)}/${formatTemp(tempMatch[2], config.tdDecimal, config.tdManual)}`;
        continue;
      }

      const qnhMatch = tok.match(/^Q(\d{4})$/);
      if (qnhMatch && qnhVal === null) {
        qnhVal = parseInt(qnhMatch[1], 10);
        continue;
      }

      const reMatch = tok.match(
        /^RE(FZRA|FZDZ|RADZ|SHRA|SHSN|SHGR|SHGS|SHUP|TSRA|TSSN|TSPL|TSGR|TSGS|TSUP|BLSN|DZ|RA|SN|SG|IC|PL|GR|GS|UP|TS|SH|FC|VA|SS|DS)$/,
      );
      if (reMatch) {
        suppList.push(`RECENT ${reMatch[1]}`);
        continue;
      }

      if (tok === 'WS') {
        if (bodyTokens[i + 1] === 'ALL' && bodyTokens[i + 2] === 'RWY') {
          suppList.push('WS ALL RWY');
          i += 2;
          continue;
        }
        if (bodyTokens[i + 1] && /^R(WY)?\d{2}[LRC]?$/.test(bodyTokens[i + 1])) {
          const rwyNum = bodyTokens[i + 1].replace(/^R(WY)?/, '');
          suppList.push(`WS RWY ${rwyNum}`);
          i += 1;
          continue;
        }
        if (bodyTokens[i + 1] === 'RWY' && bodyTokens[i + 2]) {
          suppList.push(`WS RWY ${bodyTokens[i + 2]}`);
          i += 2;
          continue;
        }
      }

      const parsedCloud = parseCloudToken(tok, config.cbFormat);
      if (parsedCloud) {
        cloudList.push(parsedCloud);
        continue;
      }

      const parsedWx = parseWeatherToken(tok);
      if (parsedWx) {
        if (parsedWx !== 'NSW') weatherList.push(parsedWx);
        continue;
      }
    }

    const reportTitle =
      rawType === 'SPECI' && !config.speciAsMet ? 'SPECIAL (QAM)' : 'MET REPORT (QAM)';

    const dateStr = day ? `${day}/${config.month}/${config.year}` : `-/${config.month}/${config.year}`;
    const timeStr = hour && minute ? `${hour}.${minute} UTC` : '- UTC';

    let windFinal = '-';
    if (windMain) {
      windFinal = windVar ? `${windMain} ${windVar}` : formatQamWindRange(windRawToken) || windMain;
    }

    let visFinal = '-';
    if (isCavok) {
      visFinal = config.cavokMode === 'expanded' ? '10 KM' : 'CAVOK';
    } else if (visParts.length > 0) {
      visFinal = visParts.join(' ');
    }

    const rvrFinal = isCavok ? '-' : rvrList.length > 0 ? rvrList.join(', ') : '-';
    const weatherFinal = isCavok ? '-' : weatherList.length > 0 ? weatherList.join(' ') : '-';
    const cloudFinal = isCavok ? '-' : cloudList.length > 0 ? cloudList.join(', ') : '-';
    const ttTdFinal = ttTd || '-';

    const qnhDec = (config.qnhDecimal || '').replace(/[^\d]/g, '');
    const qnhFinal = qnhVal !== null ? `${qnhVal}${qnhDec ? `.${qnhDec}` : ''} hPa` : '-';

    let qfeFinal = '-';
    const qfeManualTrimmed = (config.qfeManual || '').trim();
    if (
      qfeManualTrimmed !== '' &&
      !isNaN(Number(qfeManualTrimmed)) &&
      parseInt(qfeManualTrimmed, 10) > 0
    ) {
      qfeFinal = `${parseInt(qfeManualTrimmed, 10)} hPa`;
    } else if (qnhVal !== null) {
      const qnhNumeric = qnhDec ? Number(`${qnhVal}.${qnhDec}`) : qnhVal;
      const offsetNormalized = String(config.qfeOffset ?? '1')
        .trim()
        .replace(',', '.');
      const parsedOffset = Number(offsetNormalized);
      const offset =
        offsetNormalized === '' || isNaN(parsedOffset) ? 1 : parsedOffset;
      const offsetDecPart =
        offsetNormalized !== '' && !isNaN(parsedOffset) && offsetNormalized.includes('.')
          ? offsetNormalized.split('.')[1] || ''
          : '';
      const decimals = Math.max(qnhDec.length, offsetDecPart.length);
      const qfeNumeric = qnhNumeric - offset;
      qfeFinal =
        decimals > 0
          ? `${qfeNumeric.toFixed(decimals)} hPa`
          : `${Math.round(qfeNumeric)} hPa`;
    }

    if (rmkTokens.length > 0) suppList.push(rmkTokens.join(' '));
    if (config.customSuppInfo) suppList.push(config.customSuppInfo.toUpperCase());
    const suppFinal = suppList.length > 0 ? suppList.join(', ') : '-';
    const trendFinal = formatTrendTokens(trendTokens, config.cbFormat);

    return {
      valid: Boolean(location || timestampFound || windMain),
      rawType,
      reportTitle,
      location: location || '-',
      dateStr,
      timeStr,
      previewClock: hour && minute ? `${hour}:${minute}` : '11:00',
      wind: windFinal,
      visibility: visFinal,
      rvr: rvrFinal,
      weather: weatherFinal,
      cloud: cloudFinal,
      ttTd: ttTdFinal,
      qnh: qnhFinal,
      qfe: qfeFinal,
      suppInfo: suppFinal,
      trend: trendFinal,
      numericTemp,
      numericDewPoint,
      numericQnh: qnhVal,
      numericWindKt,
      numericWindDir,
    };
  } catch {
    return emptyResult;
  }
}

export function buildQamText(parsed: ParsedQam, config: QamConfig): string {
  const monoWrap = Boolean(config.waMonospaceWrap);
  const wrap = (line: string) => (config.waBold && !monoWrap ? `*${line}*` : line);
  const header = (config.headerInstansi || 'BMKG TARDAMU').trim().toUpperCase();

  const bodyLines = [
    wrap(header),
    wrap(parsed.reportTitle),
    wrap(`${QAM_LABELS.LOCATION}${parsed.location}`),
    wrap(`${QAM_LABELS.DATE}${parsed.dateStr}`),
    wrap(`${QAM_LABELS.TIME}${parsed.timeStr}`),
    wrap(QAM_LABELS.DIVIDER),
    wrap(`${QAM_LABELS.WIND}${parsed.wind}`),
    wrap(`${QAM_LABELS.VISIBILITY}${parsed.visibility}`),
    wrap(`${QAM_LABELS.RVR}${parsed.rvr}`),
    wrap(`${QAM_LABELS.WEATHER}${parsed.weather}`),
    wrap(`${QAM_LABELS.CLOUD}${parsed.cloud}`),
    wrap(`${QAM_LABELS.TT_TD}${parsed.ttTd}`),
    wrap(`${QAM_LABELS.QNH}${parsed.qnh}`),
    wrap(`${QAM_LABELS.QFE}${parsed.qfe}`),
    wrap(`${QAM_LABELS.SUPP_INFO}${parsed.suppInfo}`),
    wrap(`${QAM_LABELS.TREND}${parsed.trend}`),
  ];

  const lines = monoWrap ? ['```', ...bodyLines, '```'] : bodyLines;

  if (config.fodName) {
    lines.push('');
    lines.push(`FoD : ${config.fodName}`);
    if (config.includeNip && config.fodNip) {
      lines.push(`NIP. ${config.fodNip}`);
    }
  }

  return lines.join('\n');
}

export function renderWhatsAppNodes(rawText: string): string {
  // Safe HTML escaping and WhatsApp markdown rendering (*bold*, ```monospace```)
  const escaped = String(rawText ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

  return escaped
    .replace(/```([\s\S]*?)```/g, '<code class="block font-mono text-[11.5px] leading-[1.45] whitespace-pre">$1</code>')
    .replace(/\*([^\*\n]+)\*/g, '<strong class="font-bold">$1</strong>');
}

export function buildWmoBulletinClient(rawMetar: string): string {
  const trimmed = String(rawMetar || '').trim().toUpperCase();
  if (!trimmed) return 'Menunggu input sandi METAR / SPECI...';

  if (/^(SA|SP)[A-Z]{2}\d{2}\s+[A-Z]{4}\s+\d{6}/.test(trimmed)) {
    const lines = trimmed
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length >= 2) {
      const body = lines.slice(1).join(' ');
      return `${lines[0]}\n${body.endsWith('=') ? body : `${body}=`}`;
    }
  }

  const clean = trimmed.replace(/\r?\n+/g, ' ').replace(/\s+/g, ' ');
  const m = clean.match(/^(METAR|SPECI)\s+(?:COR\s+)?([A-Z]{4})\s+(\d{6})Z\b/);
  if (!m) {
    return 'Format sandi harus diawali METAR/SPECI, kode ICAO (mis. WATS), dan waktu DDHHMMZ.';
  }

  const prefix = m[1] === 'SPECI' ? 'SPID40' : 'SAID40';
  const bodyLine = clean.endsWith('=') ? clean : `${clean}=`;
  return `${prefix} ${m[2]} ${m[3]}\n${bodyLine}`;
}

export function crossCheckMetarWithAws(
  parsed: ParsedQam,
  aws: AwsDerivedMetar | null,
): CrossCheckIssue[] {
  if (!parsed.valid || !aws) return [];

  const issues: CrossCheckIssue[] = [];

  if (parsed.numericTemp !== null && aws.tempC !== null) {
    const diff = Math.abs(parsed.numericTemp - aws.tempC);
    if (diff >= 2) {
      issues.push({
        field: 'Suhu',
        metarVal: `${parsed.numericTemp}°C`,
        awsVal: `${aws.tempC.toFixed(1)}°C`,
        severity: diff >= 4 ? 'warning' : 'info',
        detail: `Selisih suhu ${diff.toFixed(1)}°C dengan pembacaan AWS terkini.`,
      });
    }
  }

  if (parsed.numericDewPoint !== null && aws.dewPointC !== null) {
    const diff = Math.abs(parsed.numericDewPoint - aws.dewPointC);
    if (diff >= 2) {
      issues.push({
        field: 'Titik Embun',
        metarVal: `${parsed.numericDewPoint}°C`,
        awsVal: `${aws.dewPointC.toFixed(1)}°C`,
        severity: diff >= 4 ? 'warning' : 'info',
        detail: `Selisih titik embun ${diff.toFixed(1)}°C dengan estimasi AWS.`,
      });
    }
  }

  if (parsed.numericQnh !== null && aws.qnhHpa !== null) {
    const diff = Math.abs(parsed.numericQnh - Math.floor(aws.qnhHpa));
    if (diff >= 2) {
      issues.push({
        field: 'QNH',
        metarVal: `${parsed.numericQnh} hPa`,
        awsVal: `${Math.floor(aws.qnhHpa)} hPa`,
        severity: diff >= 3 ? 'warning' : 'info',
        detail: `Selisih QNH ${diff} hPa dengan estimasi tekanan AWS.`,
      });
    }
  }

  if (parsed.numericWindKt !== null && aws.windKt !== null) {
    const diff = Math.abs(parsed.numericWindKt - aws.windKt);
    if (diff >= 5) {
      issues.push({
        field: 'Angin',
        metarVal: `${parsed.numericWindKt} KT`,
        awsVal: `${Math.round(aws.windKt)} KT`,
        severity: diff >= 8 ? 'warning' : 'info',
        detail: `Selisih kecepatan angin ${Math.round(diff)} KT terhadap sensor AWS.`,
      });
    }
  }

  return issues;
}
