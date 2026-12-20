import type { GtsQueueRow } from '../lib/supabase';
import type { ArchiveRecord } from '../types/qam';

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function formatDateDdMmYyyyUtc(d: Date): string {
  return `${pad2(d.getUTCDate())}/${pad2(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
}

function formatWmoTimeUtc(d: Date): string {
  return `${pad2(d.getUTCDate())}${pad2(d.getUTCHours())}${pad2(d.getUTCMinutes())}`;
}

export function createDemoArchiveSeeds(): ArchiveRecord[] {
  const now = new Date();
  const latestSlot = new Date(now.getTime());
  latestSlot.setUTCMinutes(now.getUTCMinutes() < 30 ? 0 : 30, 0, 0);

  const prevSlot = new Date(latestSlot.getTime() - 30 * 60 * 1000);

  const latestDate = formatDateDdMmYyyyUtc(latestSlot);
  const latestTime = `${pad2(latestSlot.getUTCHours())}.${pad2(latestSlot.getUTCMinutes())} UTC`;
  const latestZ = formatWmoTimeUtc(latestSlot);

  const prevDate = formatDateDdMmYyyyUtc(prevSlot);
  const prevTime = `${pad2(prevSlot.getUTCHours())}.${pad2(prevSlot.getUTCMinutes())} UTC`;
  const prevZ = formatWmoTimeUtc(prevSlot);

  return [
    {
      id: `demo-archive-1-${Date.now()}`,
      slotKey: `METAR-WATS-${latestDate}-${latestTime}`,
      savedAt: latestSlot.toISOString(),
      rawType: 'METAR',
      location: 'WATS',
      dateStr: latestDate,
      timeStr: latestTime,
      wind: '120° / 08 KT',
      visibility: '9999 m',
      weather: 'Nil',
      cloud: 'FEW 1800 ft',
      ttTd: '29 / 25 °C',
      qnh: '1010 hPa',
      qfe: '1009 hPa',
      trend: 'NOSIG',
      fodName: 'Petugas Demo (Simulasi)',
      metarRaw: `METAR WATS ${latestZ}Z 12008KT 9999 FEW018 29/25 Q1010 NOSIG=`,
      qamText: [
        '*BMKG TARDAMU — [DEMO]*',
        `METEOROLOGICAL REPORT (METAR) WATS`,
        `Tanggal : ${latestDate}  Jam : ${latestTime}`,
        `Wind    : 120° / 08 KT`,
        `Vis     : 10 km`,
        `Weather : Nil`,
        `Cloud   : FEW 1800 ft`,
        `TT/TD   : 29 / 25 °C`,
        `QNH/QFE : 1010 / 1009 hPa`,
        `Trend   : NOSIG`,
        `FoD     : Petugas Demo (Simulasi)`,
      ].join('\n'),
      syncedCloud: false,
    },
    {
      id: `demo-archive-2-${Date.now()}`,
      slotKey: `SPECI-WATS-${prevDate}-${prevTime}`,
      savedAt: prevSlot.toISOString(),
      rawType: 'SPECI',
      location: 'WATS',
      dateStr: prevDate,
      timeStr: prevTime,
      wind: '160° / 14 KT (G24)',
      visibility: '4000 m',
      weather: 'TSRA',
      cloud: 'FEW 1600 ft CB, SCT 1800 ft',
      ttTd: '26 / 24 °C',
      qnh: '1009 hPa',
      qfe: '1008 hPa',
      trend: 'TEMPO 3000 TSRA',
      fodName: 'Petugas Demo (Simulasi)',
      metarRaw: `SPECI WATS ${prevZ}Z 16014G24KT 4000 TSRA FEW016CB SCT018 26/24 Q1009 TEMPO 3000 TSRA=`,
      qamText: [
        '*BMKG TARDAMU — [DEMO]*',
        `SPECIAL REPORT (SPECI) WATS`,
        `Tanggal : ${prevDate}  Jam : ${prevTime}`,
        `Wind    : 160° / 14 KT (G24)`,
        `Vis     : 4000 m`,
        `Weather : Badai Guntur dengan Hujan`,
        `Cloud   : FEW CB 1600 ft, SCT 1800 ft`,
        `TT/TD   : 26 / 24 °C`,
        `QNH/QFE : 1009 / 1008 hPa`,
        `Trend   : TEMPO 3000 TSRA`,
        `FoD     : Petugas Demo (Simulasi)`,
      ].join('\n'),
      syncedCloud: false,
    },
  ];
}

export function createDemoGtsQueueSeeds(): GtsQueueRow[] {
  const nowMs = Date.now();
  const sentDate = new Date(nowMs - 20 * 60 * 1000);
  const failedDate = new Date(nowMs - 5 * 60 * 1000);
  const sentZ = formatWmoTimeUtc(sentDate);
  const failedZ = formatWmoTimeUtc(failedDate);

  return [
    {
      id: `demo-gts-failed-${nowMs}`,
      sandi: `SMID40 WATS ${failedZ}\nAAXX ${failedZ}4 97380 31565 61208 10285 20245 40100 52005 70200 82301=`,
      scheduled_at: failedDate.toISOString(),
      status: 'failed',
      sent_at: null,
      error_msg: 'Simulasi: koneksi ke BMKGSoft timeout (Mode Demo).',
    },
    {
      id: `demo-gts-sent-${nowMs}`,
      sandi: `SAID40 WATS ${sentZ}\nMETAR WATS ${sentZ}Z 12008KT 9999 FEW018 29/25 Q1010 NOSIG=`,
      scheduled_at: sentDate.toISOString(),
      status: 'sent',
      sent_at: new Date(sentDate.getTime() + 18 * 1000).toISOString(),
      error_msg: null,
    },
  ];
}
