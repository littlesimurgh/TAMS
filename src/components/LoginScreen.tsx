import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Eye, EyeOff, Moon, Sun } from 'lucide-react';
import { AUTH_USERS } from '../data/stationData';
import { BmkgEmblem } from './BmkgEmblem';

interface LoginScreenProps {
  witaHm: string;
  utcHm: string;
  onToggleTheme: () => void;
  onLoginSuccess: (remember: boolean) => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  witaHm,
  utcHm,
  onToggleTheme,
  onLoginSuccess,
}) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [showPass, setShowPass] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) return;

    let mouseX = 0;
    let mouseY = 0;
    let targetX = 0;
    let targetY = 0;
    let rafId = 0;

    const onMouseMove = (e: MouseEvent) => {
      const w = window.innerWidth || 1;
      const h = window.innerHeight || 1;
      targetX = (e.clientX - w / 2) / (w / 2);
      targetY = (e.clientY - h / 2) / (h / 2);
    };

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches && e.touches[0]) {
        const w = window.innerWidth || 1;
        const h = window.innerHeight || 1;
        targetX = (e.touches[0].clientX - w / 2) / (w / 2);
        targetY = (e.touches[0].clientY - h / 2) / (h / 2);
      }
    };

    const renderParallax = () => {
      mouseX += (targetX - mouseX) * 0.045;
      mouseY += (targetY - mouseY) * 0.045;

      const root = containerRef.current;
      if (root) {
        const layers = root.querySelectorAll<HTMLElement>('.v5-parallax-layer');
        layers.forEach((layer) => {
          const depth = parseFloat(layer.getAttribute('data-depth') || '0.1');
          const x = mouseX * depth * 80;
          const y = mouseY * depth * 80;
          layer.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0)`;
        });
      }

      rafId = requestAnimationFrame(renderParallax);
    };

    window.addEventListener('mousemove', onMouseMove, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    rafId = requestAnimationFrame(renderParallax);

    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('touchmove', onTouchMove);
      cancelAnimationFrame(rafId);
    };
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const user = username.trim();
    if (AUTH_USERS[user] && AUTH_USERS[user] === password) {
      setErrorMsg('');
      onLoginSuccess(remember);
    } else {
      setErrorMsg('User atau password tidak sesuai.');
    }
  };

  return (
    <div
      ref={containerRef}
      className="v5-sky-root relative min-h-screen lg:h-screen w-full overflow-x-hidden overflow-y-auto lg:overflow-hidden grid grid-rows-[auto_1fr_auto] antialiased transition-colors duration-500 selection:bg-sky-400 selection:text-slate-950"
    >
      {/* Realistic Multi-Depth Atmosphere (Parallax Layers) */}
      <div className="pointer-events-none fixed inset-[-5%] w-[110%] h-[110%] z-0 overflow-hidden">
        <div
          className="v5-parallax-layer v5-layer-celestial absolute inset-0 will-change-transform"
          data-depth="0.04"
        />
        <div
          className="v5-parallax-layer v5-layer-stars absolute inset-0 will-change-transform"
          data-depth="0.08"
        />
        <div
          className="v5-parallax-layer v5-celestial-orb absolute top-[10%] right-[12%] sm:right-[18%] w-24 h-24 sm:w-[140px] sm:h-[140px] rounded-full will-change-transform transition-all duration-500"
          data-depth="0.14"
        />
        <div
          className="v5-parallax-layer v5-clouds-far absolute inset-0 will-change-transform"
          data-depth="0.22"
        />
        <div
          className="v5-parallax-layer v5-clouds-near absolute inset-0 will-change-transform"
          data-depth="0.38"
        />
      </div>

      {/* Header Navigation */}
      <header className="relative z-20 px-5 sm:px-11 py-4 sm:py-6 flex items-center justify-between gap-4 border-b border-white/60 dark:border-white/15 bg-white/40 dark:bg-[#030712]/45 backdrop-blur-md">
        <div className="flex items-center gap-3 sm:gap-4 min-w-0">
          <span className="font-mono text-xs font-bold tracking-[0.12em] uppercase px-3 py-1.5 rounded bg-sky-500/15 dark:bg-sky-400/12 border border-sky-600/35 dark:border-sky-400/35 text-sky-800 dark:text-sky-400 whitespace-nowrap shrink-0">
            BMKG TARDAMU
          </span>
          <span className="hidden sm:inline-flex items-center gap-2 font-mono text-xs tracking-[0.06em] text-emerald-800 dark:text-emerald-400 font-semibold whitespace-nowrap shrink-0">
            <span className="w-2 h-2 rounded-full bg-emerald-500 dark:bg-emerald-400 shadow-[0_0_10px_#34d399]" />
            <span>GTS LINK ACTIVE</span>
          </span>
        </div>

        <button
          type="button"
          onClick={onToggleTheme}
          title="Ubah Suasana Siang / Malam"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-md text-xs font-mono font-medium bg-white/75 dark:bg-[#0b1221]/65 border border-white/65 dark:border-white/15 text-slate-900 dark:text-slate-100 backdrop-blur-md hover:border-sky-500/60 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Sun className="w-3.5 h-3.5 block dark:hidden text-amber-500" />
          <Moon className="w-3.5 h-3.5 hidden dark:block text-sky-400" />
          <span className="dark:hidden">Day Mode</span>
          <span className="hidden dark:inline">Night Mode</span>
        </button>
      </header>

      {/* Main Grid Frame */}
      <main className="relative z-10 w-full max-w-[1480px] mx-auto px-5 sm:px-10 lg:px-12 py-8 sm:py-10 grid grid-cols-1 lg:grid-cols-[1.15fr_0.85fr] items-center gap-10 lg:gap-16">
        {/* Left Hero Context */}
        <section className="flex flex-col gap-5 sm:gap-6">
          <div className="font-mono text-xs sm:text-[13px] tracking-[0.16em] uppercase text-sky-950 dark:text-sky-400 font-semibold flex items-center gap-3">
            <span className="w-6 h-0.5 bg-sky-700 dark:bg-sky-400 shrink-0" />
            <span>WATS · 97380 · Sabu Raijua</span>
          </div>

          <h1 className="font-syne text-[clamp(2.65rem,5.2vw,4.75rem)] font-extrabold leading-[1.08] tracking-[-0.015em] uppercase text-slate-900 dark:text-slate-50 drop-shadow-[0_2px_15px_rgba(255,255,255,0.45)] dark:drop-shadow-[0_4px_20px_rgba(0,0,0,0.4)]">
            Stamet
            <span className="block mt-1 text-sky-950/85 dark:text-sky-300">Tardamu</span>
          </h1>

          <p className="text-sm sm:text-[1.05rem] text-slate-800 dark:text-slate-400 max-w-[540px] leading-[1.65] font-medium dark:font-normal">
            Portal operasional dan observasi meteorologi penerbangan Stasiun Meteorologi Tardamu
            (WATS / 97380): Generator QAM, Arsip Laporan, AWS Live Monitoring, dan Auto-GTS.
          </p>

          <div className="grid grid-cols-3 gap-4 mt-2 pt-5 sm:pt-6 border-t border-slate-900/15 dark:border-white/15">
            <div className="flex flex-col gap-1">
              <span className="font-mono text-[10px] sm:text-[11px] tracking-[0.12em] uppercase text-slate-700 dark:text-slate-400 font-semibold">
                Station ID
              </span>
              <span className="font-mono tabular-nums text-sm sm:text-[1.05rem] font-bold text-slate-950 dark:text-slate-100">
                97380 / WATS
              </span>
            </div>
            <div className="flex flex-col gap-1">
              <span className="font-mono text-[10px] sm:text-[11px] tracking-[0.12em] uppercase text-slate-700 dark:text-slate-400 font-semibold">
                Session Sync
              </span>
              <span className="font-mono tabular-nums text-sm sm:text-[1.05rem] font-bold text-slate-950 dark:text-slate-100">
                {witaHm} WITA
              </span>
            </div>
            <div className="flex flex-col gap-1">
              <span className="font-mono text-[10px] sm:text-[11px] tracking-[0.12em] uppercase text-slate-700 dark:text-slate-400 font-semibold">
                Universal Time
              </span>
              <span className="font-mono tabular-nums text-sm sm:text-[1.05rem] font-bold text-slate-950 dark:text-slate-100">
                {utcHm} UTC
              </span>
            </div>
          </div>
        </section>

        {/* Right Atmospheric Glass Login Card */}
        <section className="v5-card-terminal relative bg-white/75 dark:bg-[#0b1221]/65 border border-white/65 dark:border-white/15 rounded-2xl p-6 sm:p-10 backdrop-blur-2xl shadow-[0_25px_60px_-15px_rgba(2,132,199,0.18)] dark:shadow-[0_30px_80px_-20px_rgba(0,0,0,0.55)] select-text">
          <div className="flex items-center gap-4 mb-7">
            <div className="w-[52px] h-[52px] rounded-[10px] bg-white dark:bg-[#030712]/70 border border-slate-200/80 dark:border-white/15 flex items-center justify-center p-1 shrink-0">
              <BmkgEmblem className="w-9 h-9" clipId="loginEmblemClip" />
            </div>
            <div className="min-w-0">
              <h2 className="font-syne text-xl sm:text-[1.35rem] font-bold tracking-[-0.02em] text-slate-900 dark:text-slate-50 truncate">
                Stamet Tardamu
              </h2>
              <p className="text-xs sm:text-[0.8rem] text-slate-600 dark:text-slate-400 mt-0.5">
                Portal Operasional &amp; Observasi Meteorologi
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col gap-5">
            <div className="flex flex-col gap-2">
              <label
                htmlFor="loginUsername"
                className="font-mono text-[11px] tracking-[0.08em] uppercase text-slate-600 dark:text-slate-400 flex items-center justify-between"
              >
                <span>ID Stasiun / Username</span>
                <span className="text-sky-600 dark:text-sky-400 font-semibold">[SYS.REQ]</span>
              </label>
              <input
                type="text"
                id="loginUsername"
                autoComplete="username"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Masukkan ID user"
                className="w-full bg-white/85 dark:bg-[#030712]/60 border border-slate-300/80 dark:border-white/15 rounded-lg px-4 py-3 text-sm font-mono text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none focus:border-sky-600 dark:focus:border-sky-400 focus:ring-2 focus:ring-sky-500/25 transition-all"
              />
            </div>

            <div className="flex flex-col gap-2">
              <label
                htmlFor="loginPassword"
                className="font-mono text-[11px] tracking-[0.08em] uppercase text-slate-600 dark:text-slate-400 flex items-center justify-between"
              >
                <span>Password</span>
                <span>SECURE KEY</span>
              </label>
              <div className="relative">
                <input
                  type={showPass ? 'text' : 'password'}
                  id="loginPassword"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan password"
                  className="w-full bg-white/85 dark:bg-[#030712]/60 border border-slate-300/80 dark:border-white/15 rounded-lg pl-4 pr-11 py-3 text-sm font-mono text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none focus:border-sky-600 dark:focus:border-sky-400 focus:ring-2 focus:ring-sky-500/25 transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 p-1 flex items-center justify-center"
                  title="Tampilkan / Sembunyikan Password"
                  aria-label="Tampilkan atau sembunyikan password"
                >
                  {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 flex-wrap">
              <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(e) => setRemember(e.target.checked)}
                  className="w-4 h-4 rounded accent-sky-600 dark:accent-sky-400 border-slate-300 dark:border-slate-700"
                />
                <span>Ingat sesi perangkat</span>
              </label>
              <span className="font-mono tabular-nums text-[11px] font-medium text-sky-700 dark:text-sky-400">
                {witaHm} WITA · {utcHm} UTC
              </span>
            </div>

            {errorMsg && (
              <div className="text-xs font-medium text-rose-700 dark:text-rose-300 bg-rose-50/90 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 rounded-lg px-3.5 py-2.5">
                {errorMsg}
              </div>
            )}

            <button
              type="submit"
              className="mt-1.5 w-full inline-flex items-center justify-center gap-3 px-5 py-3.5 rounded-lg bg-sky-600 hover:bg-sky-500 dark:bg-sky-400 dark:hover:bg-sky-300 text-white dark:text-[#040914] font-mono text-[0.85rem] font-bold uppercase tracking-[0.1em] active:scale-[0.99] transition-all cursor-pointer shadow-md shadow-sky-600/20 dark:shadow-sky-400/15"
            >
              <span>Masuk</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        </section>
      </main>

      {/* Footer Meta */}
      <footer className="relative z-20 px-5 sm:px-11 py-4 border-t border-white/60 dark:border-white/15 bg-white/45 dark:bg-[#030712]/55 backdrop-blur-md flex flex-col sm:flex-row items-center justify-between gap-2 font-mono text-[11px] text-slate-700 dark:text-slate-400">
        <div className="flex items-center gap-5 sm:gap-6">
          <span>LAT: 10°29&apos;S</span>
          <span>LON: 121°51&apos;E</span>
          <span>ELEV: 24M</span>
        </div>
        <div className="text-center sm:text-right">
          <span>METEOROLOGICAL OBSERVATION SYSTEM // WATS-97380</span>
        </div>
      </footer>
    </div>
  );
};
