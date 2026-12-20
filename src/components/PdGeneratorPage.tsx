import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  AlertTriangle,
  Check,
  Clock,
  CloudHail,
  CloudLightning,
  Copy,
  RotateCcw,
  UserCheck,
  Wind,
  Zap,
} from 'lucide-react';
import { FOD_STAFF_LIST, INDO_MONTHS_FULL } from '../data/stationData';
import { KECAMATAN_POLYGONS } from '../data/sabuRaijuaGeo';
import type { ArchiveRecord, ToastType } from '../types/qam';
import { renderWhatsAppNodes } from '../utils/metarParser';
import { ScrollWheelPicker } from './ScrollWheelPicker';

interface PdGeneratorPageProps {
  activeOnDutyStaffIndex: number | null;
  archiveList?: ArchiveRecord[];
  onToast: (msg: string, type?: ToastType) => void;
  onArchivePd?: (payload: {
    text: string;
    dateIso: string;
    terbitTime: string;
    isUpdate: boolean;
    fodName: string;
  }) => void;
}

type ClickMode = 'utama' | 'meluas';

const WATS_COORDS: [number, number] = [-10.491, 121.848];

const SATELLITE_TILE_URL =
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
const SATELLITE_TILE_ATTRIBUTION = 'Tiles &copy; Esri';

const INTENSITY_OPTIONS = [
  'Hujan Ringan-Sedang',
  'Hujan Sedang-Lebat',
  'Hujan Lebat',
  'Hujan Sangat Lebat',
] as const;

const ACCOMPANYING_OPTIONS = [
  'Kilat/Petir',
  'Angin Kencang',
  'Kilat',
  'Petir',
  'Hujan Es',
] as const;

function IntensityIcon({ level }: { level: (typeof INTENSITY_OPTIONS)[number] }) {
  const drops =
    level === 'Hujan Ringan-Sedang'
      ? [11]
      : level === 'Hujan Sedang-Lebat'
        ? [8.5, 13.5]
        : level === 'Hujan Lebat'
          ? [7, 11.5, 16]
          : [6, 9.8, 13.6, 17.4];

  const heavy = level === 'Hujan Lebat' || level === 'Hujan Sangat Lebat';
  const extreme = level === 'Hujan Sangat Lebat';

  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={heavy ? 2.1 : 1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="w-5 h-5"
      aria-hidden="true"
    >
      <path d="M5.5 13.5A3.5 3.5 0 0 1 6.7 6.7a5 5 0 0 1 9.6-1.1A3.6 3.6 0 0 1 18.2 13.5H5.5Z" />
      {drops.map((x, idx) => (
        <line
          key={x}
          x1={x}
          y1={16}
          x2={extreme ? x - 1.3 : heavy ? x - 0.9 : x - 0.4}
          y2={extreme ? 21.2 : heavy ? 20.6 : idx % 2 === 0 ? 19.6 : 20.2}
        />
      ))}
    </svg>
  );
}

function AccompanyingIcon({ type }: { type: (typeof ACCOMPANYING_OPTIONS)[number] }) {
  if (type === 'Kilat/Petir') {
    return <CloudLightning className="w-5 h-5" aria-hidden="true" />;
  }
  if (type === 'Angin Kencang') {
    return <Wind className="w-5 h-5" aria-hidden="true" />;
  }
  if (type === 'Kilat') {
    return <Zap className="w-5 h-5" aria-hidden="true" />;
  }
  if (type === 'Petir') {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.9}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="w-5 h-5"
        aria-hidden="true"
      >
        <path d="M11 3 5.5 12h4.2L8.5 21 15 11h-4.3L11 3Z" />
        <path d="M17.2 8.2a5.2 5.2 0 0 1 0 7.6" />
        <path d="M19.8 5.8a8.8 8.8 0 0 1 0 12.4" />
      </svg>
    );
  }
  return <CloudHail className="w-5 h-5" aria-hidden="true" />;
}

const HOURS_LIST = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
const MINUTES_5_LIST = Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, '0'));

function getPolygonCenter(coords: [number, number][]): [number, number] {
  const sum = coords.reduce(
    (acc, [lat, lng]) => [acc[0] + lat, acc[1] + lng],
    [0, 0],
  );
  return [sum[0] / coords.length, sum[1] / coords.length];
}

function getWitaNowPresets() {
  const witaMs = Date.now() + 8 * 60 * 60 * 1000;
  const witaDate = new Date(witaMs);
  const rawTotalMins = witaDate.getUTCHours() * 60 + witaDate.getUTCMinutes();
  const roundedStep = Math.round(rawTotalMins / 5) * 5;

  const terbitDate = new Date(witaMs);
  if (roundedStep >= 1440) {
    terbitDate.setUTCDate(terbitDate.getUTCDate() + 1);
  }
  const terbitMins = roundedStep % 1440;
  const mulaiMins = (terbitMins + 10) % 1440;
  const hinggaMins = (terbitMins + 120) % 1440;

  const toHm = (mins: number) => ({
    h: String(Math.floor(mins / 60)).padStart(2, '0'),
    m: String(mins % 60).padStart(2, '0'),
  });

  const dateIso = `${terbitDate.getUTCFullYear()}-${String(
    terbitDate.getUTCMonth() + 1,
  ).padStart(2, '0')}-${String(terbitDate.getUTCDate()).padStart(2, '0')}`;

  return {
    dateIso,
    terbit: toHm(terbitMins),
    mulai: toHm(mulaiMins),
    hingga: toHm(hinggaMins),
  };
}

function formatDateIndonesian(dateIso: string): string {
  const m = dateIso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return dateIso;
  const year = m[1];
  const monthIdx = parseInt(m[2], 10) - 1;
  const day = String(parseInt(m[3], 10)).padStart(2, '0');
  const monthName = INDO_MONTHS_FULL[monthIdx] || m[2];
  return `${day} ${monthName} ${year}`;
}

function formatCuacaPenyerta(items: string[]): string {
  if (items.length === 0) return '';
  if (items.length === 1) return items[0];
  if (items.length === 2) return `${items[0]} dan ${items[1]}`;
  return `${items.slice(0, -1).join(', ')}, dan ${items[items.length - 1]}`;
}

export const PdGeneratorPage: React.FC<PdGeneratorPageProps> = ({
  activeOnDutyStaffIndex,
  archiveList = [],
  onToast,
  onArchivePd,
}) => {
  const initialPresets = useMemo(() => getWitaNowPresets(), []);

  // A. Mode Update
  const [isUpdateMode, setIsUpdateMode] = useState<boolean>(false);

  // B. Interactive GIS Map state
  const [clickMode, setClickMode] = useState<ClickMode>('utama');
  const [utamaList, setUtamaList] = useState<string[]>(['Sabu Barat']);
  const [meluasList, setMeluasList] = useState<string[]>([]);

  // C. Intensitas & Cuaca Penyerta
  const [intensitas, setIntensitas] = useState<string>('Hujan Sedang-Lebat');
  const [cuacaPenyerta, setCuacaPenyerta] = useState<string[]>([
    'Kilat/Petir',
    'Angin Kencang',
  ]);

  // D. Tanggal & Waktu WITA (Scroll Wheel)
  const [dateIso, setDateIso] = useState<string>(initialPresets.dateIso);
  const [terbitHour, setTerbitHour] = useState<string>(initialPresets.terbit.h);
  const [terbitMin, setTerbitMin] = useState<string>(initialPresets.terbit.m);
  const [mulaiHour, setMulaiHour] = useState<string>(initialPresets.mulai.h);
  const [mulaiMin, setMulaiMin] = useState<string>(initialPresets.mulai.m);
  const [hinggaHour, setHinggaHour] = useState<string>(initialPresets.hingga.h);
  const [hinggaMin, setHinggaMin] = useState<string>(initialPresets.hingga.m);

  // E. FoD State
  const [autoScheduleFod, setAutoScheduleFod] = useState<boolean>(true);
  const [fodSelectValue, setFodSelectValue] = useState<string>(() =>
    activeOnDutyStaffIndex !== null ? String(activeOnDutyStaffIndex) : '0',
  );
  const [customFodName, setCustomFodName] = useState<string>('');
  const [includeFod, setIncludeFod] = useState<boolean>(true);

  // Output tabs & manual override
  const [outputTab, setOutputTab] = useState<'text' | 'wa'>('text');
  const [manualPdText, setManualPdText] = useState<string | null>(null);
  const [copiedJustNow, setCopiedJustNow] = useState<boolean>(false);

  // Sync FoD from active schedule if Auto Jadwal is enabled
  useEffect(() => {
    if (autoScheduleFod && activeOnDutyStaffIndex !== null) {
      setFodSelectValue(String(activeOnDutyStaffIndex));
    }
  }, [autoScheduleFod, activeOnDutyStaffIndex]);

  const resolvedFodName = useMemo(() => {
    if (fodSelectValue === 'manual') return customFodName.trim();
    const idx = parseInt(fodSelectValue, 10);
    return (FOD_STAFF_LIST[idx] || FOD_STAFF_LIST[0]).name;
  }, [fodSelectValue, customFodName]);

  const handleToggleKecamatan = useCallback(
    (name: string) => {
      if (clickMode === 'utama') {
        const alreadyUtama = utamaList.includes(name);
        if (alreadyUtama) {
          setUtamaList((prev) => prev.filter((item) => item !== name));
        } else {
          setUtamaList((prev) => [...prev, name]);
          setMeluasList((prev) => prev.filter((item) => item !== name));
        }
      } else {
        if (utamaList.includes(name)) {
          onToast(
            `${name} sudah dipilih sebagai Wilayah Utama. Lepas dari Wilayah Utama jika ingin mengubah.`,
            'warning',
          );
          return;
        }
        const alreadyMeluas = meluasList.includes(name);
        if (alreadyMeluas) {
          setMeluasList((prev) => prev.filter((item) => item !== name));
        } else {
          setMeluasList((prev) => [...prev, name]);
        }
      }
      setManualPdText(null);
    },
    [clickMode, utamaList, meluasList, onToast],
  );

  // Leaflet refs
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const polygonLayersRef = useRef<Record<string, L.Polygon>>({});
  const toggleKecamatanRef = useRef(handleToggleKecamatan);

  useEffect(() => {
    toggleKecamatanRef.current = handleToggleKecamatan;
  }, [handleToggleKecamatan]);

  // Initialize Leaflet Map once
  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container || mapInstanceRef.current) return;

    const map = L.map(container, {
      center: [-10.54, 121.8],
      zoom: 10,
      zoomControl: true,
      attributionControl: true,
    });

    L.tileLayer(SATELLITE_TILE_URL, {
      attribution: SATELLITE_TILE_ATTRIBUTION,
      maxZoom: 18,
    }).addTo(map);

    const bounds = L.latLngBounds([]);
    const layersMap: Record<string, L.Polygon> = {};

    KECAMATAN_POLYGONS.forEach((kec) => {
      const poly = L.polygon(kec.coords, {
        color: '#38bdf8',
        fillColor: '#0ea5e9',
        fillOpacity: 0.16,
        weight: 1.5,
      }).addTo(map);

      poly.on('click', () => {
        toggleKecamatanRef.current(kec.name);
      });

      poly.bindTooltip(kec.name, {
        sticky: true,
        direction: 'top',
      });

      layersMap[kec.name] = poly;
      bounds.extend(poly.getBounds());

      // Permanent subtle district label at polygon centroid
      const center = getPolygonCenter(kec.coords);
      L.marker(center, {
        interactive: false,
        icon: L.divIcon({
          className: 'pd-kec-label',
          html: `<div style="transform:translate(-50%,-50%);white-space:nowrap;font-size:10px;font-weight:700;color:#ffffff;text-shadow:0 1px 3px rgba(0,0,0,0.9),0 0 6px rgba(0,0,0,0.75);pointer-events:none;font-family:var(--font-sans);">${kec.name}</div>`,
          iconSize: [0, 0],
        }),
      }).addTo(map);
    });

    // Bandara / Stamet Tardamu (WATS) Marker
    const watsIcon = L.divIcon({
      className: 'pd-wats-marker',
      html: `<div style="transform:translate(-50%,-50%);display:flex;align-items:center;gap:4px;pointer-events:auto;">
        <span style="width:12px;height:12px;border-radius:9999px;background:#0284c7;border:2px solid #ffffff;box-shadow:0 0 0 3px rgba(2,132,199,0.35),0 2px 6px rgba(0,0,0,0.45);display:inline-block;"></span>
        <span style="font-size:10px;font-weight:700;color:#e0f2fe;background:rgba(15,23,42,0.82);padding:1px 6px;border-radius:6px;border:1px solid rgba(56,189,248,0.45);white-space:nowrap;box-shadow:0 2px 4px rgba(0,0,0,0.35);">WATS</span>
      </div>`,
      iconSize: [0, 0],
    });

    L.marker(WATS_COORDS, { icon: watsIcon, zIndexOffset: 500 })
      .addTo(map)
      .bindPopup(
        '<div style="font-size:12px;line-height:1.4;"><strong>Bandara / Stamet Tardamu (WATS)</strong><br/>Koordinat: -10.491, 121.848</div>',
      )
      .bindTooltip('Bandara / Stamet Tardamu (WATS)');

    polygonLayersRef.current = layersMap;
    map.fitBounds(bounds, { padding: [18, 18] });
    mapInstanceRef.current = map;

    let userInteracted = false;
    const markUserInteracted = () => {
      userInteracted = true;
    };
    container.addEventListener('pointerdown', markUserInteracted, { passive: true });
    container.addEventListener('wheel', markUserInteracted, { passive: true });

    let lastW = container.clientWidth;
    let lastH = container.clientHeight;
    const resizeObserver = new ResizeObserver(() => {
      const nextW = container.clientWidth;
      const nextH = container.clientHeight;
      if (nextW === 0 || nextH === 0) return;
      map.invalidateSize({ animate: false });
      if (!userInteracted && (nextW !== lastW || nextH !== lastH)) {
        map.fitBounds(bounds, { padding: [18, 18], animate: false });
      }
      lastW = nextW;
      lastH = nextH;
    });
    resizeObserver.observe(container);

    return () => {
      resizeObserver.disconnect();
      container.removeEventListener('pointerdown', markUserInteracted);
      container.removeEventListener('wheel', markUserInteracted);
      map.remove();
      mapInstanceRef.current = null;
      polygonLayersRef.current = {};
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update Polygon Styles when Utama / Meluas selections change
  useEffect(() => {
    KECAMATAN_POLYGONS.forEach((kec) => {
      const layer = polygonLayersRef.current[kec.name];
      if (!layer) return;

      if (utamaList.includes(kec.name)) {
        layer.setStyle({
          color: '#e11d48',
          fillColor: '#f43f5e',
          fillOpacity: 0.48,
          weight: 2.5,
        });
      } else if (meluasList.includes(kec.name)) {
        layer.setStyle({
          color: '#d97706',
          fillColor: '#f59e0b',
          fillOpacity: 0.45,
          weight: 2.5,
        });
      } else {
        layer.setStyle({
          color: '#38bdf8',
          fillColor: '#0ea5e9',
          fillOpacity: 0.14,
          weight: 1.5,
        });
      }
    });
  }, [utamaList, meluasList]);

  const handleResetWilayah = () => {
    setUtamaList([]);
    setMeluasList([]);
    setManualPdText(null);
    onToast('Pilihan wilayah kecamatan direset.', 'info');
  };

  const handleToggleCuacaPenyerta = (item: string) => {
    setCuacaPenyerta((prev) =>
      prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item],
    );
    setManualPdText(null);
  };

  const handleSetNowWita = () => {
    const preset = getWitaNowPresets();
    setDateIso(preset.dateIso);
    setTerbitHour(preset.terbit.h);
    setTerbitMin(preset.terbit.m);
    setMulaiHour(preset.mulai.h);
    setMulaiMin(preset.mulai.m);
    setHinggaHour(preset.hingga.h);
    setHinggaMin(preset.hingga.m);
    setManualPdText(null);
    onToast(
      `Waktu diset ke WITA sekarang (Terbit ${preset.terbit.h}:${preset.terbit.m} WITA).`,
    );
  };

  // Build WhatsApp PD message
  const generatedPdText = useMemo(() => {
    const title = isUpdateMode
      ? '*UPDATE Peringatan Dini Cuaca Nusa Tenggara Timur*'
      : '*Peringatan Dini Cuaca Nusa Tenggara Timur*';
    const tanggalStr = formatDateIndonesian(dateIso);
    const terbitStr = `${terbitHour}:${terbitMin}`;
    const mulaiStr = `${mulaiHour}:${mulaiMin}`;
    const hinggaStr = `${hinggaHour}:${hinggaMin}`;

    const penyertaText = formatCuacaPenyerta(cuacaPenyerta);
    const penyertaClause = penyertaText ? ` yang dapat disertai ${penyertaText}` : '';

    const utamaText =
      utamaList.length > 0 ? utamaList.join(', ') : '[Pilih Kecamatan Utama]';

    const lines: string[] = [
      `${title} tgl ${tanggalStr} pkl ${terbitStr} WITA masih berpotensi terjadi ${intensitas}${penyertaClause} pada pkl. ${mulaiStr} WITA di `,
      '',
      `*Kabupaten Sabu Raijua:* ${utamaText}, dan sekitarnya`,
    ];

    if (meluasList.length > 0) {
      lines.push('');
      lines.push('*Dan dapat meluas ke* wilayah ');
      lines.push(`*Kabupaten Sabu Raijua:* ${meluasList.join(', ')}, dan sekitarnya`);
    } else {
      lines.push('');
    }

    lines.push(
      `*Kondisi ini diperkirakan masih akan berlangsung* hingga pkl ${hinggaStr} WITA`,
    );
    lines.push('');
    lines.push('Prakirawan BMKG Nusa Tenggara Timur');
    lines.push('https://nowcasting.bmkg.go.id');

    if (includeFod && resolvedFodName) {
      lines.push('');
      lines.push(`FoD : ${resolvedFodName}`);
    }

    return lines.join('\n');
  }, [
    isUpdateMode,
    dateIso,
    terbitHour,
    terbitMin,
    mulaiHour,
    mulaiMin,
    hinggaHour,
    hinggaMin,
    intensitas,
    cuacaPenyerta,
    utamaList,
    meluasList,
    includeFod,
    resolvedFodName,
  ]);

  const pdOutput = manualPdText !== null ? manualPdText : generatedPdText;
  const isManuallyEdited = manualPdText !== null && manualPdText !== generatedPdText;

  const currentSlotKey = useMemo(() => {
    const dMatch = dateIso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    const dateStr = dMatch ? `${dMatch[3]}/${dMatch[2]}/${dMatch[1]}` : dateIso;
    const rawType = isUpdateMode ? 'PD-UPD' : 'PD';
    return `${rawType}-WATS-${dateStr}-${terbitHour}.${terbitMin} WITA`;
  }, [dateIso, terbitHour, terbitMin, isUpdateMode]);

  const isCurrentArchived = useMemo(
    () => archiveList.some((item) => item.slotKey === currentSlotKey),
    [archiveList, currentSlotKey],
  );

  const handleCopyWhatsapp = async () => {
    if (isCurrentArchived) {
      return;
    }
    const textToCopy = pdOutput;
    if (!textToCopy.trim()) {
      onToast('Teks Peringatan Dini masih kosong.', 'error');
      return;
    }

    let copied = false;
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try {
        await navigator.clipboard.writeText(textToCopy);
        copied = true;
      } catch {
        copied = false;
      }
    }

    if (!copied) {
      try {
        const tempTextarea = document.createElement('textarea');
        tempTextarea.value = textToCopy;
        tempTextarea.setAttribute('readonly', '');
        tempTextarea.style.position = 'fixed';
        tempTextarea.style.top = '-9999px';
        tempTextarea.style.left = '-9999px';
        document.body.appendChild(tempTextarea);
        tempTextarea.focus();
        tempTextarea.select();
        copied = document.execCommand('copy');
        document.body.removeChild(tempTextarea);
      } catch {
        copied = false;
      }
    }

    if (copied) {
      if (onArchivePd) {
        onArchivePd({
          text: textToCopy,
          dateIso,
          terbitTime: `${terbitHour}:${terbitMin}`,
          isUpdate: isUpdateMode,
          fodName: resolvedFodName || '-',
        });
      } else {
        onToast('Teks Peringatan Dini berhasil disalin ke clipboard!');
      }
      setCopiedJustNow(true);
      setTimeout(() => setCopiedJustNow(false), 1800);
    } else {
      onToast('Gagal menyalin otomatis. Pilih teks lalu tekan Ctrl+C.', 'error');
    }
  };


  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch lg:h-[calc(100dvh-104px)] lg:min-h-[540px]">
      {/* LEFT COLUMN (6 cols): Map + Intensitas/Penyerta + FoD */}
      <div className="lg:col-span-6 flex flex-col gap-3 min-w-0 lg:min-h-0 lg:h-full">
        {/* 1. Peta Interaktif GIS Kabupaten Sabu Raijua */}
        <section className="lg:flex-1 flex flex-col lg:min-h-0 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 transition-colors">
          {/* Compact Toolbar: Utama/Meluas | Peringatan Baru/UPDATE | Reset */}
          <div className="flex flex-wrap items-center justify-between gap-1.5 mb-2.5 shrink-0">
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setClickMode('utama')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                  clickMode === 'utama'
                    ? 'bg-rose-600 text-white border-rose-600 shadow-xs'
                    : 'bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/30 hover:bg-rose-100 dark:hover:bg-rose-500/20'
                }`}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-current" />
                <span>Utama ({utamaList.length})</span>
              </button>

              <button
                type="button"
                onClick={() => setClickMode('meluas')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                  clickMode === 'meluas'
                    ? 'bg-amber-500 text-white border-amber-500 shadow-xs'
                    : 'bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30 hover:bg-amber-100 dark:hover:bg-amber-500/20'
                }`}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-current" />
                <span>Meluas ({meluasList.length})</span>
              </button>
            </div>

            <div className="inline-flex items-center gap-1.5">
              <div
                role="tablist"
                aria-label="Mode Peringatan Dini"
                className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={!isUpdateMode}
                  onClick={() => {
                    setIsUpdateMode(false);
                    setManualPdText(null);
                  }}
                  className={`px-2 py-0.5 rounded-md text-[11px] transition-all whitespace-nowrap cursor-pointer ${
                    !isUpdateMode
                      ? 'font-semibold bg-rose-600 text-white shadow-xs'
                      : 'font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Baru
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={isUpdateMode}
                  onClick={() => {
                    setIsUpdateMode(true);
                    setManualPdText(null);
                  }}
                  className={`px-2 py-0.5 rounded-md text-[11px] transition-all whitespace-nowrap cursor-pointer ${
                    isUpdateMode
                      ? 'font-semibold bg-amber-600 text-white shadow-xs'
                      : 'font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  UPDATE
                </button>
              </div>

              <button
                type="button"
                onClick={handleResetWilayah}
                title="Reset Wilayah"
                aria-label="Reset Wilayah"
                className="inline-flex items-center justify-center w-7 h-7 rounded-lg text-slate-500 dark:text-slate-400 hover:bg-rose-50 dark:hover:bg-rose-500/15 hover:text-rose-600 dark:hover:text-rose-400 border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Leaflet Map Container (isolated stacking context so sticky navbar stays on top) */}
          <div className="relative isolate rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-900 flex flex-col lg:flex-1 lg:min-h-[240px]">
            <div ref={mapContainerRef} className="w-full h-[240px] sm:h-[260px] lg:h-full lg:flex-1" />
          </div>

          {/* Quick Chips for 6 Kecamatan */}
          <div className="mt-2 flex flex-wrap gap-1.5 shrink-0">
            {KECAMATAN_POLYGONS.map((kec) => {
              const isUtama = utamaList.includes(kec.name);
              const isMeluas = meluasList.includes(kec.name);
              const lockedInMeluas = clickMode === 'meluas' && isUtama;
              return (
                <button
                  key={kec.name}
                  type="button"
                  disabled={lockedInMeluas}
                  title={
                    lockedInMeluas
                      ? `${kec.name} sudah dipilih sebagai Wilayah Utama.`
                      : undefined
                  }
                  onClick={() => handleToggleKecamatan(kec.name)}
                  className={`px-2 py-1 rounded-lg text-[11px] font-medium border transition-colors ${
                    isUtama
                      ? `bg-rose-600 text-white border-rose-600 font-semibold shadow-xs ${
                          lockedInMeluas ? 'opacity-65 cursor-not-allowed' : 'cursor-pointer'
                        }`
                      : isMeluas
                        ? 'bg-amber-500 text-white border-amber-500 font-semibold shadow-xs cursor-pointer'
                        : 'bg-slate-50 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-sky-400 dark:hover:border-sky-500 cursor-pointer'
                  }`}
                >
                  {kec.name}
                  {isUtama ? ' · U' : isMeluas ? ' · M' : ''}
                </button>
              );
            })}
          </div>
        </section>

        {/* 2. Intensitas Hujan & Cuaca Penyerta (Icon-only with hover tooltip notes) */}
        <section className="shrink-0 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 transition-colors">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div>
              <span className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                <CloudLightning className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                <span>Intensitas Hujan</span>
              </span>
              <div className="flex items-center gap-1.5">
                {INTENSITY_OPTIONS.map((opt, idx) => {
                  const active = intensitas === opt;
                  return (
                    <div key={opt} className="relative group">
                      <button
                        type="button"
                        aria-label={opt}
                        aria-pressed={active}
                        title={opt}
                        onClick={() => {
                          setIntensitas(opt);
                          setManualPdText(null);
                        }}
                        className={`w-10 h-10 rounded-xl border flex flex-col items-center justify-center gap-0.5 transition-all cursor-pointer focus:outline-none focus:ring-2 focus:ring-sky-500/40 ${
                          active
                            ? 'bg-sky-600 text-white border-sky-600 shadow-sm'
                            : 'bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-sky-400 hover:text-sky-600 dark:hover:border-sky-500 dark:hover:text-sky-300'
                        }`}
                      >
                        <IntensityIcon level={opt} />
                        <span className="flex items-center gap-[2px]" aria-hidden="true">
                          {[0, 1, 2, 3].map((bar) => (
                            <span
                              key={bar}
                              className={`w-1 h-1 rounded-full ${
                                bar <= idx
                                  ? active
                                    ? 'bg-white'
                                    : 'bg-sky-500/80 dark:bg-sky-400/80'
                                  : active
                                    ? 'bg-white/30'
                                    : 'bg-slate-300 dark:bg-slate-600'
                              }`}
                            />
                          ))}
                        </span>
                      </button>
                      <span
                        role="tooltip"
                        className="pointer-events-none opacity-0 invisible group-hover:opacity-100 group-hover:visible group-focus-within:opacity-100 group-focus-within:visible transition-opacity duration-150 absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-2.5 py-1 rounded-lg bg-slate-900 dark:bg-slate-800 text-white text-[11px] font-medium whitespace-nowrap shadow-lg border border-slate-700 z-20"
                      >
                        {opt}
                        <span
                          aria-hidden="true"
                          className="absolute top-full left-1/2 -translate-x-1/2 -mt-px border-4 border-transparent border-t-slate-900 dark:border-t-slate-800"
                        />
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div>
              <span className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                Cuaca Penyerta{' '}
                <span className="text-slate-400 font-normal">(Multi)</span>
              </span>
              <div className="flex items-center gap-1.5">
                {ACCOMPANYING_OPTIONS.map((opt) => {
                  const active = cuacaPenyerta.includes(opt);
                  return (
                    <div key={opt} className="relative group">
                      <button
                        type="button"
                        aria-label={opt}
                        aria-pressed={active}
                        title={opt}
                        onClick={() => handleToggleCuacaPenyerta(opt)}
                        className={`w-10 h-10 rounded-xl border flex items-center justify-center transition-all cursor-pointer focus:outline-none focus:ring-2 focus:ring-amber-500/40 ${
                          active
                            ? 'bg-amber-600 text-white border-amber-600 shadow-sm'
                            : 'bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-amber-400 hover:text-amber-600 dark:hover:border-amber-500 dark:hover:text-amber-300'
                        }`}
                      >
                        <AccompanyingIcon type={opt} />
                      </button>
                      <span
                        role="tooltip"
                        className="pointer-events-none opacity-0 invisible group-hover:opacity-100 group-hover:visible group-focus-within:opacity-100 group-focus-within:visible transition-opacity duration-150 absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-2.5 py-1 rounded-lg bg-slate-900 dark:bg-slate-800 text-white text-[11px] font-medium whitespace-nowrap shadow-lg border border-slate-700 z-20"
                      >
                        {opt}
                        <span
                          aria-hidden="true"
                          className="absolute top-full left-1/2 -translate-x-1/2 -mt-px border-4 border-transparent border-t-slate-900 dark:border-t-slate-800"
                        />
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* 3. FoD / Pembuat Peringatan Dini (single compact row) */}
        <section className="shrink-0 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 transition-colors">
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5">
            <div className="inline-flex items-center gap-1.5 shrink-0">
              <UserCheck className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                FoD
              </span>
            </div>

            <select
              aria-label="Pilih FoD Pembuat Peringatan Dini"
              value={fodSelectValue}
              onChange={(e) => {
                if (autoScheduleFod) setAutoScheduleFod(false);
                setFodSelectValue(e.target.value);
                setManualPdText(null);
              }}
              className="flex-1 min-w-[140px] text-xs font-medium bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl px-2.5 py-1.5 focus:border-sky-500 outline-none transition-colors"
            >
              {FOD_STAFF_LIST.map((staff, idx) => (
                <option key={staff.key} value={String(idx)}>
                  {staff.name}
                </option>
              ))}
              <option value="manual">Input Manual...</option>
            </select>

            <div className="flex items-center gap-2.5 shrink-0">
              <label className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300 cursor-pointer select-none whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={autoScheduleFod}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setAutoScheduleFod(checked);
                    if (checked && activeOnDutyStaffIndex !== null) {
                      setFodSelectValue(String(activeOnDutyStaffIndex));
                    }
                    setManualPdText(null);
                  }}
                  className="w-3.5 h-3.5 rounded text-emerald-600 border-emerald-300 focus:ring-emerald-500"
                />
                <span>Auto</span>
              </label>

              <label className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 cursor-pointer select-none whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={includeFod}
                  onChange={(e) => {
                    setIncludeFod(e.target.checked);
                    setManualPdText(null);
                  }}
                  className="w-3.5 h-3.5 rounded text-sky-600 border-slate-300 dark:border-slate-600 focus:ring-sky-500"
                />
                <span>Tampil</span>
              </label>
            </div>
          </div>

          {fodSelectValue === 'manual' && (
            <input
              type="text"
              value={customFodName}
              onChange={(e) => {
                setCustomFodName(e.target.value);
                setManualPdText(null);
              }}
              placeholder="Ketik nama petugas manual, misal: Nama, S.Tr.Met"
              className="mt-2 w-full text-xs bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl px-2.5 py-1.5 focus:border-sky-500 outline-none transition-colors"
            />
          )}
        </section>
      </div>

      {/* RIGHT COLUMN (6 cols): Waktu WITA + Output Pesan Peringatan Dini */}
      <div className="lg:col-span-6 flex flex-col gap-3 min-w-0 lg:min-h-0 lg:h-full">
        {/* 4. Tanggal & Waktu Berlaku (WITA) */}
        <section className="shrink-0 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 transition-colors">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
            <div className="flex items-center gap-1.5 shrink-0">
              <Clock className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
              <h2 className="text-xs font-semibold text-slate-900 dark:text-white">
                Waktu (WITA)
              </h2>
            </div>

            <div className="flex items-center gap-1.5">
              <label htmlFor="pdDateInput" className="sr-only">
                Tanggal Peringatan Dini
              </label>
              <input
                id="pdDateInput"
                type="date"
                value={dateIso}
                onChange={(e) => {
                  setDateIso(e.target.value);
                  setManualPdText(null);
                }}
                className="font-mono text-xs bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 focus:border-sky-500 outline-none transition-colors dark:[color-scheme:dark] [&::-webkit-calendar-picker-indicator]:cursor-pointer [&::-webkit-calendar-picker-indicator]:opacity-75 hover:[&::-webkit-calendar-picker-indicator]:opacity-100"
              />
              <button
                type="button"
                onClick={handleSetNowWita}
                className="inline-flex items-center text-[11px] font-semibold px-2.5 py-1.5 rounded-lg bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-200/80 dark:border-sky-400/25 hover:bg-sky-100 dark:hover:bg-sky-500/25 transition-colors whitespace-nowrap cursor-pointer"
              >
                Sekarang
              </button>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {/* Jam Terbit */}
            <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2 flex flex-col items-center">
              <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-0.5">
                Terbit
              </span>
              <div className="flex items-center gap-0.5">
                <ScrollWheelPicker
                  label="Jam"
                  values={HOURS_LIST}
                  value={terbitHour}
                  onChange={(v) => {
                    setTerbitHour(v);
                    setManualPdText(null);
                  }}
                  compact
                />
                <span className="text-sm font-bold text-slate-400 dark:text-slate-600 pt-3.5 select-none">
                  :
                </span>
                <ScrollWheelPicker
                  label="Mnt"
                  values={MINUTES_5_LIST}
                  value={terbitMin}
                  onChange={(v) => {
                    setTerbitMin(v);
                    setManualPdText(null);
                  }}
                  compact
                />
              </div>
              <span className="mt-1 font-mono text-[11px] font-bold text-sky-700 dark:text-sky-300 tabular-nums">
                {terbitHour}:{terbitMin}
              </span>
            </div>

            {/* Mulai Terjadi */}
            <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2 flex flex-col items-center">
              <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-0.5">
                Mulai
              </span>
              <div className="flex items-center gap-0.5">
                <ScrollWheelPicker
                  label="Jam"
                  values={HOURS_LIST}
                  value={mulaiHour}
                  onChange={(v) => {
                    setMulaiHour(v);
                    setManualPdText(null);
                  }}
                  compact
                />
                <span className="text-sm font-bold text-slate-400 dark:text-slate-600 pt-3.5 select-none">
                  :
                </span>
                <ScrollWheelPicker
                  label="Mnt"
                  values={MINUTES_5_LIST}
                  value={mulaiMin}
                  onChange={(v) => {
                    setMulaiMin(v);
                    setManualPdText(null);
                  }}
                  compact
                />
              </div>
              <span className="mt-1 font-mono text-[11px] font-bold text-amber-700 dark:text-amber-300 tabular-nums">
                {mulaiHour}:{mulaiMin}
              </span>
            </div>

            {/* Hingga Pukul */}
            <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2 flex flex-col items-center">
              <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-0.5">
                Hingga
              </span>
              <div className="flex items-center gap-0.5">
                <ScrollWheelPicker
                  label="Jam"
                  values={HOURS_LIST}
                  value={hinggaHour}
                  onChange={(v) => {
                    setHinggaHour(v);
                    setManualPdText(null);
                  }}
                  compact
                />
                <span className="text-sm font-bold text-slate-400 dark:text-slate-600 pt-3.5 select-none">
                  :
                </span>
                <ScrollWheelPicker
                  label="Mnt"
                  values={MINUTES_5_LIST}
                  value={hinggaMin}
                  onChange={(v) => {
                    setHinggaMin(v);
                    setManualPdText(null);
                  }}
                  compact
                />
              </div>
              <span className="mt-1 font-mono text-[11px] font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
                {hinggaHour}:{hinggaMin}
              </span>
            </div>
          </div>
        </section>

        {/* 5. Pesan Peringatan Dini & Preview WhatsApp */}
        <section className="flex-1 flex flex-col bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 transition-colors min-h-0">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
            <div className="flex items-center gap-1.5">
              <AlertTriangle
                className={`w-3.5 h-3.5 shrink-0 ${
                  isUpdateMode
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              />
              <h2 className="text-xs font-semibold text-slate-900 dark:text-white">
                Pesan Peringatan Dini
              </h2>
              {isManuallyEdited && (
                <>
                  <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-[11px] font-medium text-amber-600 dark:text-amber-400">
                    Manual
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setManualPdText(null);
                      onToast('Teks dikembalikan ke hasil otomatis.');
                    }}
                    className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset</span>
                  </button>
                </>
              )}
            </div>

            {/* Segmented Tab: Teks PD | Preview WA */}
            <div
              className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80"
              role="tablist"
            >
              <button
                type="button"
                role="tab"
                aria-selected={outputTab === 'text'}
                onClick={() => setOutputTab('text')}
                className={`px-2.5 py-0.5 rounded-md text-[11px] transition-all whitespace-nowrap cursor-pointer ${
                  outputTab === 'text'
                    ? 'font-semibold bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                    : 'font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Teks PD
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={outputTab === 'wa'}
                onClick={() => setOutputTab('wa')}
                className={`px-2.5 py-0.5 rounded-md text-[11px] transition-all whitespace-nowrap cursor-pointer ${
                  outputTab === 'wa'
                    ? 'font-semibold bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                    : 'font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Preview WA
              </button>
            </div>
          </div>

          {outputTab === 'text' ? (
            <div className="flex-1 flex flex-col min-h-0">
              <label htmlFor="pdOutput" className="sr-only">
                Hasil Teks Peringatan Dini
              </label>
              <textarea
                id="pdOutput"
                rows={9}
                spellCheck={false}
                value={pdOutput}
                onChange={(e) => setManualPdText(e.target.value)}
                className="flex-1 min-h-[200px] lg:h-full w-full font-mono text-xs leading-[1.48] bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-emerald-300 rounded-xl border border-slate-300 dark:border-slate-800 p-3 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/15 outline-none resize-none shadow-inner"
              />
            </div>
          ) : (
            <div className="flex-1 flex flex-col rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 min-h-0">
              <div className="bg-[#075e54] dark:bg-[#1f2c34] text-white px-3 py-1.5 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2">
                  <div className="w-6 h-6 rounded-full bg-emerald-100 dark:bg-emerald-500/20 text-[#075e54] dark:text-emerald-300 font-bold text-[10px] flex items-center justify-center shrink-0">
                    PD
                  </div>
                  <div className="text-[11px] font-semibold leading-tight">
                    Peringatan Dini Sabu Raijua
                  </div>
                </div>
                <span className="text-[10px] font-mono text-emerald-100/90">Live</span>
              </div>

              <div className="wa-wallpaper p-3 flex-1 max-h-[300px] lg:max-h-none overflow-y-auto">
                <div className="max-w-full ml-auto mr-1 wa-bubble-out rounded-xl rounded-tr-none px-3 pt-2 pb-1.5 font-wa text-[12px] leading-[1.4] break-words">
                  <div
                    className="whitespace-pre-wrap"
                    dangerouslySetInnerHTML={{ __html: renderWhatsAppNodes(pdOutput) }}
                  />
                  <div className="flex items-center justify-end gap-1 mt-1 select-none">
                    <span className="text-[10px] opacity-70 font-mono tabular-nums">
                      {terbitHour}:{terbitMin}
                    </span>
                    <svg
                      className="w-3.5 h-3 text-sky-500 dark:text-sky-400"
                      viewBox="0 0 16 15"
                      fill="currentColor"
                    >
                      <path d="M15.01 3.316l-.478-.372a.365.365 0 0 0-.51.063L8.666 9.879a.32.32 0 0 1-.484.033l-.358-.325a.319.319 0 0 0-.484.032l-.378.483a.418.418 0 0 0 .036.541l1.32 1.266c.143.14.361.125.484-.033l6.272-8.048a.366.366 0 0 0-.064-.512zm-4.1 0l-.478-.372a.365.365 0 0 0-.51.063L4.566 9.879a.32.32 0 0 1-.484.033L1.891 7.769a.366.366 0 0 0-.515.006l-.423.433a.364.364 0 0 0 .006.514l3.258 3.185c.143.14.361.125.484-.033l6.272-8.048a.365.365 0 0 0-.063-.51z" />
                    </svg>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Action Toolbar (matches QAM copy & lock-on-archive behavior) */}
          <div className="mt-2.5 shrink-0">
            <div
              className="relative group"
              title={isCurrentArchived ? 'Data sudah disalin dan diarsip' : undefined}
            >
              {isCurrentArchived && (
                <div
                  role="tooltip"
                  className="pointer-events-none opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-opacity duration-150 absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-800 text-white text-xs font-medium max-w-xs text-center shadow-lg border border-slate-700 z-20 whitespace-nowrap"
                >
                  Data sudah disalin dan diarsip
                </div>
              )}
              <button
                type="button"
                onClick={handleCopyWhatsapp}
                disabled={isCurrentArchived}
                aria-disabled={isCurrentArchived}
                title={isCurrentArchived ? 'Data sudah disalin dan diarsip' : undefined}
                className={`w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl font-semibold text-xs sm:text-sm text-white shadow-sm transition-all ${
                  isCurrentArchived
                    ? 'bg-rose-600 text-white cursor-not-allowed opacity-90 shadow-rose-600/20'
                    : copiedJustNow
                      ? 'bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 active:scale-[0.99] cursor-pointer'
                      : 'bg-emerald-600 hover:bg-emerald-500 active:scale-[0.99] shadow-emerald-600/20 cursor-pointer'
                }`}
              >
                {copiedJustNow && !isCurrentArchived ? (
                  <Check className="w-4 h-4 shrink-0" />
                ) : (
                  <Copy className="w-4 h-4 shrink-0" />
                )}
                <span>
                  {copiedJustNow && !isCurrentArchived ? 'Tersalin!' : 'Salin ke WhatsApp'}
                </span>
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
