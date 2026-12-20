import type { GtsSandiType, GtsScheduleItem } from '../types/qam';

export type WmoHeaderMode = 'NORMAL' | 'RRA' | 'AAA' | 'CCA';
export type TafWmoMode = WmoHeaderMode;

export const GTS_SCHEDULES_STORAGE_KEY = 'bmkg_gts_schedules_v2';
export const GTS_BRIDGE_COLLAPSE_KEY = 'bmkg_gts_bridge_collapsed_v1';
export const GTS_TARGET_URL = 'https://bmkgsatu.bmkg.go.id/gts_messages';

export interface SandiTypeMeta {
  label: string;
  headerHint: string;
  placeholder: string;
  badgeClass: string;
}

export const SANDI_CONFIG: Record<GtsSandiType, SandiTypeMeta> = {
  SYNOP: {
    label: 'SYNOP',
    headerHint:
      'Auto-Header WMO: SMID63 WATS DDHH00 (Utama 00/06/12/18) atau SIID73 WATS DDHH00 (Antara 03/09/15/21) + AAXX DDHH4',
    placeholder:
      'Ketik sandi SYNOP (misal: 97380 32456 10000 10288 20263...) — Header SMID63/SIID73 WATS akan otomatis ditambahkan',
    badgeClass:
      'bg-sky-100 text-sky-800 border-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/30',
  },
  METAR: {
    label: 'METAR',
    headerHint: 'Auto-Header WMO: SAID40 WATS DDHHMM + METAR WATS DDHHMMZ',
    placeholder:
      'Ketik isi METAR (misal: VRB01KT 6000 FEW015 30/27 Q1011 NOSIG=) — Header SAID40 WATS akan otomatis ditambahkan',
    badgeClass:
      'bg-teal-100 text-teal-800 border-teal-200 dark:bg-teal-500/15 dark:text-teal-300 dark:border-teal-500/30',
  },
  TAF: {
    label: 'TAF',
    headerHint: 'Auto-Header WMO: FTID40 WATS DDHHMM + TAF WATS DDHHMMZ DDHH/DDHH',
    placeholder:
      'Ketik prakiraan TAF (misal: 09006KT 9999 SCT014=) — Header FTID40 WATS akan otomatis ditambahkan',
    badgeClass:
      'bg-indigo-100 text-indigo-800 border-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/30',
  },
  WXREV: {
    label: 'WXREV',
    headerHint: 'Auto-Header WMO: WXREV WATS DDHHMM + WXREV MMDD4 97380',
    placeholder:
      'Ketik kelompok sandi WXREV 24 jam (misal: 03225 21309 29871 00225 38607=) — Header WXREV WATS akan otomatis ditambahkan',
    badgeClass:
      'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
  },
};

export const SANDI_FALLBACK_BODIES: Record<GtsSandiType, string> = {
  SYNOP:
    '97380 32456 10000 10288 20263 30083 40101 58012 81101\n  333 56200 81815=',
  METAR: 'VRB01KT 6000 FEW015 30/27 Q1011 NOSIG=',
  TAF: '09006KT 9999 SCT014=',
  WXREV: '03225 21309 29871 00225 38607=',
};

export function getTargetUTCDate(useTomorrowUTC: boolean): Date {
  const d = new Date();
  if (useTomorrowUTC) {
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return d;
}

export function buildAutoHeaderLines(
  type: GtsSandiType,
  hh: string,
  mm: string,
  useTomorrowUTC: boolean,
  wmoMode: WmoHeaderMode = 'NORMAL',
): { wmoHeader: string; secondLinePrefix: string } {
  const targetDate = getTargetUTCDate(useTomorrowUTC);
  const dd = String(targetDate.getUTCDate()).padStart(2, '0');
  const wmoSuffix = wmoMode !== 'NORMAL' ? ` ${wmoMode}` : '';

  if (type === 'METAR') {
    const corPart = wmoMode === 'CCA' ? ' COR' : '';
    return {
      wmoHeader: `SAID40 WATS ${dd}${hh}${mm}${wmoSuffix}`,
      secondLinePrefix: `METAR${corPart} WATS ${dd}${hh}${mm}Z`,
    };
  }

  if (type === 'TAF') {
    const hourNum = parseInt(hh, 10);

    const getRoutineCycle = () => {
      const originDate = new Date(targetDate.getTime());
      let originHour = 23;
      let validStartHour = 0;

      const vStartDate = new Date(targetDate.getTime());
      if (hourNum === 23) {
        originHour = 23;
        validStartHour = 0;
        vStartDate.setUTCDate(vStartDate.getUTCDate() + 1);
      } else if (hourNum < 5) {
        originDate.setUTCDate(originDate.getUTCDate() - 1);
        originHour = 23;
        validStartHour = 0;
      } else if (hourNum < 11) {
        originHour = 5;
        validStartHour = 6;
      } else if (hourNum < 17) {
        originHour = 11;
        validStartHour = 12;
      } else {
        originHour = 17;
        validStartHour = 18;
      }

      const vEndDate = new Date(vStartDate.getTime());
      vEndDate.setUTCDate(vEndDate.getUTCDate() + 1);

      return {
        originDD: String(originDate.getUTCDate()).padStart(2, '0'),
        originHH: String(originHour).padStart(2, '0'),
        vStartDD: String(vStartDate.getUTCDate()).padStart(2, '0'),
        vStartHH: String(validStartHour).padStart(2, '0'),
        vEndDD: String(vEndDate.getUTCDate()).padStart(2, '0'),
        vEndHH: String(validStartHour).padStart(2, '0'),
      };
    };

    if (wmoMode === 'AAA') {
      const cycle = getRoutineCycle();
      const amdStartDD = hourNum === 23 ? cycle.vStartDD : dd;
      const amdStartHH = hourNum === 23 ? cycle.vStartHH : hh;
      return {
        wmoHeader: `FTID40 WATS ${dd}${hh}${mm} AAA`,
        secondLinePrefix: `TAF AMD WATS ${dd}${hh}${mm}Z ${amdStartDD}${amdStartHH}/${cycle.vEndDD}${cycle.vEndHH}`,
      };
    }

    if (wmoMode === 'CCA') {
      const cycle = getRoutineCycle();
      return {
        wmoHeader: `FTID40 WATS ${dd}${hh}${mm} CCA`,
        secondLinePrefix: `TAF COR WATS ${cycle.originDD}${cycle.originHH}00Z ${cycle.vStartDD}${cycle.vStartHH}/${cycle.vEndDD}${cycle.vEndHH}`,
      };
    }

    const startDate = new Date(targetDate.getTime());
    const startHourNum = (hourNum + 1) % 24;
    if (hourNum === 23) {
      startDate.setUTCDate(startDate.getUTCDate() + 1);
    }
    const endDate = new Date(startDate.getTime());
    endDate.setUTCDate(endDate.getUTCDate() + 1);

    const vStartDD = String(startDate.getUTCDate()).padStart(2, '0');
    const vStartHH = String(startHourNum).padStart(2, '0');
    const vEndDD = String(endDate.getUTCDate()).padStart(2, '0');

    return {
      wmoHeader: `FTID40 WATS ${dd}${hh}${mm}${wmoSuffix}`,
      secondLinePrefix: `TAF WATS ${dd}${hh}${mm}Z ${vStartDD}${vStartHH}/${vEndDD}${vStartHH}`,
    };
  }

  if (type === 'WXREV') {
    const mon = String(targetDate.getUTCMonth() + 1).padStart(2, '0');
    return {
      wmoHeader: `WXREV WATS ${dd}${hh}${mm}${wmoSuffix}`,
      secondLinePrefix: `WXREV ${mon}${dd}4 97380`,
    };
  }

  // SYNOP: Utama (00, 06, 12, 18) -> SMID63, Antara (03, 09, 15, 21, dst) -> SIID73
  const isMainSynop = ['00', '06', '12', '18'].includes(hh);
  const ttaaii = isMainSynop ? 'SMID63' : 'SIID73';
  return {
    wmoHeader: `${ttaaii} WATS ${dd}${hh}00${wmoSuffix}`,
    secondLinePrefix: `AAXX ${dd}${hh}4`,
  };
}

export function applyAutoHeaderToText(
  rawText: string,
  type: GtsSandiType,
  hh: string,
  mm: string,
  useTomorrowUTC: boolean,
  wmoMode: WmoHeaderMode = 'NORMAL',
): string {
  const clean = rawText.trim();
  const { wmoHeader, secondLinePrefix } = buildAutoHeaderLines(
    type,
    hh,
    mm,
    useTomorrowUTC,
    wmoMode,
  );
  const targetDate = getTargetUTCDate(useTomorrowUTC);
  const dd = String(targetDate.getUTCDate()).padStart(2, '0');

  if (!clean) {
    return `${wmoHeader}\n${secondLinePrefix}`;
  }

  const lines = clean.split('\n').map((l) => l.trimEnd());
  const firstLineUpper = lines[0].trim().toUpperCase();

  let remainingLines = lines;
  if (/^(SAID40|SPID40|SMID63|SIID73|FTID40|SXID\d{2}|WXREV)\s+WATS\b/.test(firstLineUpper)) {
    remainingLines = lines.slice(1);
  }
  const remainingText = remainingLines.join('\n').trim();

  if (!remainingText) {
    return `${wmoHeader}\n${secondLinePrefix}`;
  }

  const remainingUpper = remainingText.toUpperCase();

  if (type === 'SYNOP') {
    if (/^AAXX\s+\d{5}\b/i.test(remainingUpper)) {
      const updatedBody = remainingText.replace(/^AAXX\s+\d{5}/im, secondLinePrefix);
      return `${wmoHeader}\n${updatedBody}`;
    }
    return `${wmoHeader}\n${secondLinePrefix}\n${remainingText}`;
  }

  if (type === 'METAR') {
    const wmoSuffix = wmoMode !== 'NORMAL' ? ` ${wmoMode}` : '';
    const corPart = wmoMode === 'CCA' ? ' COR' : '';
    if (/^SPECI(?:\s+COR)?\s+WATS\s+\d{6}Z\b/i.test(remainingText)) {
      const speciWmo = `SPID40 WATS ${dd}${hh}${mm}${wmoSuffix}`;
      const updatedBody = remainingText.replace(
        /^SPECI(?:\s+COR)?\s+WATS\s+\d{6}Z/i,
        `SPECI${corPart} WATS ${dd}${hh}${mm}Z`,
      );
      return `${speciWmo}\n${updatedBody}`;
    }
    if (/^METAR(?:\s+COR)?\s+WATS\s+\d{6}Z\b/i.test(remainingText)) {
      const updatedBody = remainingText.replace(
        /^METAR(?:\s+COR)?\s+WATS\s+\d{6}Z/i,
        secondLinePrefix,
      );
      return `${wmoHeader}\n${updatedBody}`;
    }
    if (/^METAR\b/i.test(remainingText)) {
      const withoutPrefix = remainingText.replace(
        /^METAR(?:\s+COR)?\s*(WATS)?\s*/i,
        '',
      );
      return `${wmoHeader}\n${secondLinePrefix} ${withoutPrefix}`;
    }
    return `${wmoHeader}\n${secondLinePrefix} ${remainingText}`;
  }

  if (type === 'TAF') {
    if (/^TAF(?:\s+(?:AMD|COR))?\s+WATS\s+\d{6}Z\s+\d{4}\/\d{4}\b/i.test(remainingText)) {
      const updatedBody = remainingText.replace(
        /^TAF(?:\s+(?:AMD|COR))?\s+WATS\s+\d{6}Z\s+\d{4}\/\d{4}/i,
        secondLinePrefix,
      );
      return `${wmoHeader}\n${updatedBody}`;
    }
    if (/^TAF\b/i.test(remainingText)) {
      const withoutPrefix = remainingText.replace(
        /^TAF(?:\s+(?:AMD|COR))?(?:\s+WATS)?\s*/i,
        '',
      );
      return `${wmoHeader}\n${secondLinePrefix} ${withoutPrefix}`;
    }
    return `${wmoHeader}\n${secondLinePrefix} ${remainingText}`;
  }

  if (type === 'WXREV') {
    if (/^WXREV\s+\d{5}\s+\d{5}\b/i.test(remainingText)) {
      const updatedBody = remainingText.replace(
        /^WXREV\s+\d{5}\s+\d{5}/i,
        secondLinePrefix,
      );
      return `${wmoHeader}\n${updatedBody}`;
    }
    if (/^WXREV\b/i.test(remainingText)) {
      const withoutPrefix = remainingText.replace(/^WXREV\s*/i, '');
      return `${wmoHeader}\n${secondLinePrefix} ${withoutPrefix}`;
    }
    return `${wmoHeader}\n${secondLinePrefix} ${remainingText}`;
  }

  return `${wmoHeader}\n${remainingText}`;
}

export function getCountdownText(targetTimeUTC: string, now: Date): string {
  const [th, tm, ts] = targetTimeUTC.split(':').map(Number);
  const target = new Date(
    Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate(),
      th || 0,
      tm || 0,
      ts || 0,
    ),
  );
  let diffMs = target.getTime() - now.getTime();
  if (diffMs < -60000) {
    target.setUTCDate(target.getUTCDate() + 1);
    diffMs = target.getTime() - now.getTime();
  }
  if (diffMs <= 0) return '00j 00m 00d';

  const totalSec = Math.floor(diffMs / 1000);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return `${String(hrs).padStart(2, '0')}j ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}d`;
}

export function playGtsChime(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.setValueAtTime(1174.66, ctx.currentTime + 0.15);
    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.6);
  } catch {
    // Ignore autoplay restriction errors
  }
}

export function buildGtsInjectionCode(schedules: GtsScheduleItem[]): string {
  const pendingData = schedules
    .filter((item) => !item.sent)
    .map((item) => ({
      type: item.type || 'SYNOP',
      timeUTC: item.timeUTC,
      sandi: item.sandi,
      header: item.header,
    }));

  const payloadJSON = JSON.stringify(pendingData);

  return `(function(){  if(!location.hostname.includes('bmkg.go.id')){    alert('Buka halaman https://bmkgsatu.bmkg.go.id/gts_messages terlebih dahulu sebelum menjalankan skrip ini!');    return;  }  const queue = ${payloadJSON};  if(!queue.length){    alert('Tidak ada jadwal sandi berstatus Menunggu. Tambahkan jadwal di web BMKG Scheduler terlebih dahulu.');    return;  }  if(window.__bmkgGtsTimer) clearInterval(window.__bmkgGtsTimer);  let oldBox = document.getElementById('bmkg-sync-hud');  if(oldBox) oldBox.remove();  const hud = document.createElement('div');  hud.id = 'bmkg-sync-hud';  hud.style.cssText = 'position:fixed;bottom:18px;right:18px;z-index:999999;background:#0f172a;color:#fff;padding:12px 16px;border-radius:12px;font-family:sans-serif;font-size:12px;box-shadow:0 10px 25px rgba(0,0,0,0.3);border:1px solid #0284c7;max-width:340px;';  hud.innerHTML = '<div style="font-weight:bold;color:#38bdf8;margin-bottom:4px;">⚡ Auto-GTS BMKG Aktif (' + queue.length + ' Jadwal)</div><div id="bmkg-hud-clock" style="font-family:monospace;font-size:14px;font-weight:bold;color:#34d399;">00:00:00 UTC</div><div id="bmkg-hud-info" style="color:#cbd5e1;margin-top:4px;">Memantau jadwal UTC (SYNOP/METAR/TAF/WXREV)...</div>';  document.body.appendChild(hud);  function setVal(el, val){    const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set;    setter.call(el, val);    el.dispatchEvent(new Event('input', {bubbles:true}));    el.dispatchEvent(new Event('change', {bubbles:true}));  }  async function triggerSend(item){    const infoEl = document.getElementById('bmkg-hud-info');    infoEl.textContent = 'Mengisi sandi [' + item.type + '] ' + item.header + '...';    const ta = document.querySelector('textarea');    if(!ta){ infoEl.textContent = 'Error: Kolom textarea tidak ditemukan'; return; }    setVal(ta, item.sandi);    await new Promise(r => setTimeout(r, 600));    const btns = Array.from(document.querySelectorAll('button'));    const mainSend = btns.find(b => b.textContent.trim().toLowerCase() === 'send' && !b.closest('.swal2-popup,.modal,[role="dialog"]'));    if(mainSend) mainSend.click();    infoEl.textContent = 'Menunggu pop-up Pengiriman Sandi...';    for(let i=0; i<25; i++){      await new Promise(r => setTimeout(r, 200));      const allSend = Array.from(document.querySelectorAll('button')).filter(b => b.textContent.trim().toLowerCase() === 'send' && b.offsetParent !== null);      if(allSend.length > 1){        allSend[allSend.length - 1].click();        item.done = true;        infoEl.textContent = '✅ [' + item.type + '] Terkirim pada ' + item.timeUTC + ' UTC!';        return;      }    }    infoEl.textContent = 'Pop-up konfirmasi tidak terdeteksi.';  }  window.__bmkgGtsTimer = setInterval(() => {    const now = new Date();    const cur = String(now.getUTCHours()).padStart(2,'0') + ':' + String(now.getUTCMinutes()).padStart(2,'0') + ':' + String(now.getUTCSeconds()).padStart(2,'0');    const cEl = document.getElementById('bmkg-hud-clock');    if(cEl) cEl.textContent = cur + ' UTC';    queue.forEach(item => {      if(!item.done && item.timeUTC === cur){        item.done = true;        triggerSend(item);      }    });  }, 500);})();`;
}

export interface GtsSandiAnalysis {
  isEmpty: boolean;
  detectedType: GtsSandiType | null;
  detectedLabel: string;
  headerCode: string | null;
  status: 'empty' | 'ok' | 'warning' | 'error';
  badgeText: string;
  issues: string[];
  suggestions: string[];
  suggestedSwitchType?: GtsSandiType;
  missingEquals?: boolean;
}

export function analyzeGtsSandi(
  rawText: string,
  selectedType: GtsSandiType,
  selectedHour: string,
  selectedMinute: string,
  autoHeaderEnabled: boolean,
  compareHeaderTime = true,
): GtsSandiAnalysis {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return {
      isEmpty: true,
      detectedType: null,
      detectedLabel: '',
      headerCode: null,
      status: 'empty',
      badgeText: '',
      issues: [],
      suggestions: [],
    };
  }

  const lines = trimmed
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const firstLineUpper = (lines[0] || '').toUpperCase();
  const fullUpper = lines.join(' ').toUpperCase();

  let detectedType: GtsSandiType | null = null;
  let detectedLabel = '';
  let headerCode: string | null = null;
  let hasWmoHeader = false;

  // 1. Identify by WMO Header prefix on line 1
  const wmoPrefixMatch = firstLineUpper.match(
    /^(FTID\d*|SAID\d*|SPID\d*|SMID\d*|SIID\d*|WXREV)\b/,
  );

  if (wmoPrefixMatch) {
    const code = wmoPrefixMatch[1];
    // Distinguish WXREV WMO header line (WXREV WATS DDHHMM) vs body line (WXREV MMDD4 97380)
    const isWxrevBodyOnly = code === 'WXREV' && /^WXREV\s+\d{5}\b/.test(firstLineUpper);

    if (isWxrevBodyOnly) {
      detectedType = 'WXREV';
      detectedLabel = 'WXREV (Tanpa Header WMO)';
    } else {
      hasWmoHeader = true;
      headerCode = code;
      if (code.startsWith('FTID')) {
        detectedType = 'TAF';
        detectedLabel = `TAF (Header ${code})`;
      } else if (code.startsWith('SAID')) {
        detectedType = 'METAR';
        detectedLabel = `METAR (Header ${code})`;
      } else if (code.startsWith('SPID')) {
        detectedType = 'METAR';
        detectedLabel = `SPECI / METAR (Header ${code})`;
      } else if (code.startsWith('SMID')) {
        detectedType = 'SYNOP';
        detectedLabel = `SYNOP Utama (Header ${code})`;
      } else if (code.startsWith('SIID')) {
        detectedType = 'SYNOP';
        detectedLabel = `SYNOP Antara (Header ${code})`;
      } else if (code === 'WXREV') {
        detectedType = 'WXREV';
        detectedLabel = 'WXREV (Header WXREV)';
      }
    }
  } else {
    // Check if line 1 looks like an unrecognized WMO header (e.g. typo like FTDI40 WATS)
    const unknownHeaderMatch = firstLineUpper.match(/^([A-Z]{4}\d{0,2})\s+WATS\b/);
    if (unknownHeaderMatch) {
      headerCode = unknownHeaderMatch[1];
      hasWmoHeader = true;
    }
  }

  // 2. Fallback identification by sandi body keywords & structure
  if (!detectedType) {
    if (/\bTAF(?:\s+(?:AMD|COR))?\b/.test(fullUpper) || /\b\d{4}\/\d{4}\b/.test(fullUpper)) {
      detectedType = 'TAF';
      detectedLabel = hasWmoHeader ? `TAF (Header ${headerCode})` : 'TAF (Isi Sandi)';
    } else if (/\bSPECI\b/.test(fullUpper)) {
      detectedType = 'METAR';
      detectedLabel = hasWmoHeader ? `SPECI (Header ${headerCode})` : 'SPECI / METAR (Isi Sandi)';
    } else if (/\bMETAR\b/.test(fullUpper)) {
      detectedType = 'METAR';
      detectedLabel = hasWmoHeader ? `METAR (Header ${headerCode})` : 'METAR (Isi Sandi)';
    } else if (/\bAAXX\b/.test(fullUpper) || /^97380\s+\d{5}\b/.test(firstLineUpper)) {
      detectedType = 'SYNOP';
      detectedLabel = hasWmoHeader ? `SYNOP (Header ${headerCode})` : 'SYNOP (Isi Sandi)';
    } else if (/\bWXREV\b/.test(fullUpper)) {
      detectedType = 'WXREV';
      detectedLabel = 'WXREV (Isi Sandi)';
    } else if (/\bQ\d{4}\b/.test(fullUpper) && /\bM?\d{2}\/M?\d{2}\b/.test(fullUpper)) {
      detectedType = 'METAR';
      detectedLabel = 'METAR (Pola Sandi)';
    } else if (/\b(TX|TN)\d{2}\/\d{4}Z\b/.test(fullUpper)) {
      detectedType = 'TAF';
      detectedLabel = 'TAF (Pola Sandi)';
    } else if (
      selectedType === 'TAF' &&
      /\b(VRB|\d{3})\d{2,3}(G\d{2,3})?(KT|MPS)\b/.test(fullUpper) &&
      /\b(CAVOK|\d{4}|FEW|SCT|BKN|OVC)\b/.test(fullUpper) &&
      !/\bQ\d{4}\b/.test(fullUpper)
    ) {
      detectedType = 'TAF';
      detectedLabel = 'TAF (Isi Prakiraan)';
    } else if (/^\d{5}(\s+\d{5}){2,}/.test(firstLineUpper) && selectedType === 'WXREV') {
      detectedType = 'WXREV';
      detectedLabel = 'WXREV (Kelompok Angka)';
    }
  }

  const issues: string[] = [];
  const suggestions: string[] = [];
  let hasError = false;
  let suggestedSwitchType: GtsSandiType | undefined;

  const pushIssue = (issue: string, suggestion?: string, isCritical = false) => {
    issues.push(issue);
    if (suggestion && !suggestions.includes(suggestion)) {
      suggestions.push(suggestion);
    }
    if (isCritical) hasError = true;
  };

  // Unrecognized WMO header typo
  if (hasWmoHeader && headerCode && !/^(FTID|SAID|SPID|SMID|SIID|WXREV)/.test(headerCode)) {
    pushIssue(
      `Header WMO "${headerCode}" tidak sesuai standar GTS stasiun WATS.`,
      'Gunakan SMID63/SIID73 (SYNOP), SAID40/SPID40 (METAR/SPECI), FTID40 (TAF), atau WXREV.',
      true,
    );
  }

  // Type mismatch against selected tab
  if (detectedType && detectedType !== selectedType) {
    suggestedSwitchType = detectedType;
    pushIssue(
      `Sandi terdeteksi sebagai ${detectedLabel}, sedangkan tab aktif adalah ${selectedType}.`,
      `Klik tombol pindah ke ${detectedType} atau sesuaikan isi sandi dengan format ${selectedType}.`,
      true,
    );
  } else if (!detectedType) {
    pushIssue(
      `Format sandi belum dapat dikenali secara pasti sebagai ${selectedType}.`,
      `Pastikan awalan atau kelompok sandi sesuai format ${selectedType} (atau klik "+ Sisipkan Header").`,
      false,
    );
  }

  // Check duplicate WMO headers
  if (
    hasWmoHeader &&
    lines.length > 1 &&
    /^(FTID|SAID|SPID|SMID|SIID|SXID)\d*\s+WATS\b/i.test(lines[1])
  ) {
    pushIssue(
      'Terdeteksi baris header WMO ganda pada baris ke-2.',
      'Hapus salah satu baris header WMO agar tidak terkirim ganda.',
      true,
    );
  }

  // Validate WMO Header syntax & timing
  if (hasWmoHeader && headerCode) {
    if (!/\bWATS\b/.test(firstLineUpper)) {
      pushIssue(
        `Kode ICAO stasiun "WATS" tidak ditemukan pada baris header (${headerCode}).`,
        `Perbaiki baris pertama menjadi "${headerCode} WATS DD${selectedHour}${selectedMinute}".`,
        true,
      );
    } else {
      const timeMatch = firstLineUpper.match(/\bWATS\s+(\d{4,8})\b/);
      if (!timeMatch || timeMatch[1].length !== 6) {
        pushIssue(
          'Format waktu pada header WMO harus 6 digit DDHHMM (tanggal, jam, menit UTC).',
          `Ubah format waktu header menjadi 6 digit, misalnya DD${selectedHour}${selectedMinute}.`,
          true,
        );
      } else {
        const hdrHH = timeMatch[1].slice(2, 4);
        const hdrMM = timeMatch[1].slice(4, 6);
        const hhNum = parseInt(hdrHH, 10);
        const mmNum = parseInt(hdrMM, 10);

        if (hhNum > 23 || mmNum > 59) {
          pushIssue(
            `Jam/menit header (${hdrHH}:${hdrMM}) tidak valid.`,
            'Pastikan jam 00-23 dan menit 00-59 UTC.',
            true,
          );
        } else {
          // SYNOP SMID vs SIID hour validation
          if (headerCode.startsWith('SMID') && !['00', '06', '12', '18'].includes(hdrHH)) {
            pushIssue(
              `Header ${headerCode} (SYNOP Utama) digunakan untuk jam ${hdrHH} UTC.`,
              'Jam antara (03/09/15/21 UTC) gunakan header SIID73.',
              false,
            );
          } else if (headerCode.startsWith('SIID') && ['00', '06', '12', '18'].includes(hdrHH)) {
            pushIssue(
              `Header ${headerCode} (SYNOP Antara) digunakan untuk jam utama ${hdrHH} UTC.`,
              'Jam utama (00/06/12/18 UTC) gunakan header SMID63.',
              false,
            );
          }

          if (
            compareHeaderTime &&
            !autoHeaderEnabled &&
            `${hdrHH}${hdrMM}` !== `${selectedHour}${selectedMinute}`
          ) {
            pushIssue(
              `Waktu header (${hdrHH}:${hdrMM} UTC) berbeda dengan Scroll Wheel (${selectedHour}:${selectedMinute} UTC).`,
              'Sesuaikan waktu header atau aktifkan Auto-Header.',
              false,
            );
          }
        }
      }
    }
  }

  // Body-specific checks
  const effectiveType = detectedType || selectedType;
  const bodyLines = hasWmoHeader ? lines.slice(1) : lines;
  const bodyUpper = bodyLines.join(' ').toUpperCase();

  if (effectiveType === 'SYNOP') {
    if (!hasWmoHeader && !/\bAAXX\b/.test(bodyUpper) && !autoHeaderEnabled) {
      pushIssue(
        'Kelompok pembuka AAXX DDHH4 belum ada (Auto-Header sedang nonaktif).',
        `Tambahkan "AAXX DD${selectedHour}4" sebelum kode stasiun 97380.`,
        false,
      );
    }
    if (bodyUpper && !/\b97380\b/.test(bodyUpper)) {
      pushIssue(
        'Nomor stasiun WMO Tardamu (97380) tidak ditemukan pada isi SYNOP.',
        'Pastikan kelompok stasiun 97380 tercantum setelah AAXX DDHH4.',
        true,
      );
    }
    const aaxxMatch = bodyUpper.match(/\bAAXX\s+\d{2}(\d{2})([0-4\/])\b/);
    if (aaxxMatch && hasWmoHeader) {
      const hdrTime = firstLineUpper.match(/\bWATS\s+\d{2}(\d{2})\d{2}\b/);
      if (hdrTime && hdrTime[1] !== aaxxMatch[1]) {
        pushIssue(
          `Jam pada AAXX (${aaxxMatch[1]} UTC) tidak sama dengan jam header WMO (${hdrTime[1]} UTC).`,
          'Samakan jam 2 digit pada header WMO dan kelompok AAXX.',
          false,
        );
      }
    }
  } else if (effectiveType === 'METAR') {
    if (headerCode?.startsWith('SAID') && /\bSPECI\b/.test(bodyUpper)) {
      pushIssue(
        `Header ${headerCode} untuk METAR, tetapi isi sandi diawali SPECI.`,
        'Ganti header menjadi SPID40 untuk SPECI, atau ubah SPECI menjadi METAR.',
        true,
      );
    } else if (headerCode?.startsWith('SPID') && /\bMETAR\b/.test(bodyUpper)) {
      pushIssue(
        `Header ${headerCode} untuk SPECI, tetapi isi sandi diawali METAR.`,
        'Ganti header menjadi SAID40 untuk METAR, atau ubah METAR menjadi SPECI.',
        true,
      );
    }

    if (/\b(METAR|SPECI)\b/.test(bodyUpper)) {
      if (!/\bWATS\b/.test(bodyUpper)) {
        pushIssue(
          'Kode stasiun ICAO "WATS" belum tercantum setelah METAR/SPECI.',
          'Tambahkan WATS setelah kata METAR/SPECI.',
          true,
        );
      }
      if (!/\b\d{6}Z\b/.test(bodyUpper)) {
        pushIssue(
          'Kelompok waktu observasi DDHHMMZ belum ditemukan pada baris METAR/SPECI.',
          `Tambahkan waktu observasi 6 digit + Z (misal DD${selectedHour}${selectedMinute}Z).`,
          true,
        );
      }
    }

    const tokenCount = bodyUpper.split(/\s+/).filter(Boolean).length;
    if (tokenCount >= 3) {
      if (!/\b(VRB|\d{3})\d{2,3}(G\d{2,3})?(KT|MPS)\b/.test(bodyUpper)) {
        pushIssue(
          'Kelompok angin (contoh: 09006KT atau VRB02KT) belum terdeteksi.',
          'Periksa format angin (arah 3 digit + kecepatan + KT).',
          false,
        );
      }
      if (!/\bM?\d{2}\/M?\d{2}\b/.test(bodyUpper)) {
        pushIssue(
          'Kelompok suhu/titik embun (TT/TD, misal 29/25) belum terdeteksi.',
          'Sertakan pasangan suhu dan dew point dengan pemisah "/".',
          false,
        );
      }
      if (!/\bQ\d{4}\b/.test(bodyUpper)) {
        pushIssue(
          'Kelompok tekanan udara QNH (format Qxxxx, misal Q1011) belum terdeteksi.',
          'Sertakan QNH 4 digit diawali huruf Q.',
          false,
        );
      }
    }
  } else if (effectiveType === 'TAF') {
    const hasAaa = /\bAAA\b/.test(firstLineUpper);
    const hasCca = /\bCCA\b/.test(firstLineUpper);
    if (hasAaa && /\bTAF\b/.test(bodyUpper) && !/\bTAF\s+AMD\b/.test(bodyUpper)) {
      pushIssue(
        'Header FTID menggunakan indikator AAA (Amandemen), tetapi isi tidak diawali TAF AMD.',
        'Ubah awalan isi sandi menjadi "TAF AMD WATS ...".',
        true,
      );
    }
    if (hasCca && /\bTAF\b/.test(bodyUpper) && !/\bTAF\s+COR\b/.test(bodyUpper)) {
      pushIssue(
        'Header FTID menggunakan indikator CCA (Koreksi), tetapi isi tidak diawali TAF COR.',
        'Ubah awalan isi sandi menjadi "TAF COR WATS ...".',
        true,
      );
    }

    if (/\bTAF\b/.test(bodyUpper)) {
      if (!/\bWATS\b/.test(bodyUpper)) {
        pushIssue(
          'Kode stasiun ICAO "WATS" belum tercantum pada baris TAF.',
          'Sertakan WATS setelah TAF.',
          true,
        );
      }
      if (!/\b\d{4}\/\d{4}\b/.test(bodyUpper)) {
        pushIssue(
          'Periode berlaku TAF (DDHH/DDHH, misal 1806/1906) belum ditemukan.',
          'Tambahkan kelompok masa berlaku 4 digit/4 digit setelah waktu terbit DDHHMMZ.',
          true,
        );
      }
    }

    if (bodyUpper && !/\b(VRB|\d{3})\d{2,3}(G\d{2,3})?(KT|MPS)\b/.test(bodyUpper)) {
      pushIssue(
        'Kelompok angin prakiraan TAF (misal 09006KT) belum terdeteksi.',
        'Pastikan kelompok angin 3 digit arah + 2 digit kecepatan + KT tercantum.',
        false,
      );
    }
  } else if (effectiveType === 'WXREV') {
    if (/\bWXREV\s+\d{5}\b/.test(bodyUpper) && !/\b97380\b/.test(bodyUpper)) {
      pushIssue(
        'Nomor stasiun WMO 97380 belum tercantum setelah WXREV MMDD4.',
        'Tambahkan 97380 setelah kelompok tanggal MMDD4.',
        true,
      );
    }
  }

  // Trailing "=" check
  const missingEquals = !trimmed.endsWith('=');
  if (missingEquals) {
    pushIssue(
      'Sandi belum diakhiri tanda sama dengan (=).',
      'Tambahkan tanda "=" di akhir sandi.',
      false,
    );
  }

  const status: GtsSandiAnalysis['status'] = hasError
    ? 'error'
    : issues.length > 0
      ? 'warning'
      : 'ok';

  const badgeText = detectedLabel
    ? `Terdeteksi: ${detectedLabel}`
    : 'Format Belum Dikenali';

  return {
    isEmpty: false,
    detectedType,
    detectedLabel: detectedLabel || selectedType,
    headerCode,
    status,
    badgeText,
    issues,
    suggestions,
    suggestedSwitchType,
    missingEquals,
  };
}

