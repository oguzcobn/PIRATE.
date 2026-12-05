import {
  BookOpen,
  Camera,
  ChevronDown,
  ChevronUp,
  CloudFog,
  CloudLightning,
  CloudSun,
  Droplets,
  Hammer,
  Orbit,
  Settings,
  Sun,
  Volume2,
  VolumeX,
  Wind,
} from 'lucide-react';
import { RefObject } from 'react';
import { AMMO_CONFIGS, BannerAnnouncement, HudSnapshot, WEATHER_PRESETS } from '../game/types';

interface NauticalHUDProps {
  hud: HudSnapshot;
  rankTitle: string;
  hudCollapsed: boolean;
  toastMessage: string | null;
  banner: BannerAnnouncement | null;
  radarCanvasRef: RefObject<HTMLCanvasElement | null>;
  onToggleCollapse: () => void;
  onCycleWeather: () => void;
  onToggleCamera: () => void;
  onToggleAudio: () => void;
  onOpenShipyard: () => void;
  onOpenCaptainsLog: () => void;
  onOpenSettings: () => void;
  onSteer: (dir: 'left' | 'right', active: boolean) => void;
  onCycleSail: () => void;
  onSelectAmmo: (idx: number) => void;
  onFirePort: () => void;
  onFireStarboard: () => void;
  onFireSmart: () => void;
  onDropBarrel: () => void;
  onTriggerMortar: () => void;
  onTriggerBrace: () => void;
  onTriggerBilgePump: () => void;
}

export function NauticalHUD({
  hud,
  rankTitle,
  hudCollapsed,
  toastMessage,
  banner,
  radarCanvasRef,
  onToggleCollapse,
  onCycleWeather,
  onToggleCamera,
  onToggleAudio,
  onOpenShipyard,
  onOpenCaptainsLog,
  onOpenSettings,
  onSteer,
  onCycleSail,
  onSelectAmmo,
  onFirePort,
  onFireStarboard,
  onFireSmart,
  onDropBarrel,
  onTriggerMortar,
  onTriggerBrace,
  onTriggerBilgePump,
}: NauticalHUDProps) {
  const hpPct = Math.max(0, Math.min(100, Math.round((hud.hp / Math.max(1, hud.maxHp)) * 100)));
  const hpColor =
    hpPct > 50 ? 'bg-[#2EB872]' : hpPct > 25 ? 'bg-[#D4A847]' : 'bg-[#E04F5F]';
  const weather = WEATHER_PRESETS[hud.weatherIdx];
  const sailText = ['DUR', 'YARIM', 'TAM'][hud.sailLevel];
  const seaEvent = hud.activeSeaEvent;
  const seaEventPct = seaEvent
    ? Math.max(0, Math.min(100, (seaEvent.remainingSec / Math.max(1, seaEvent.durationSec)) * 100))
    : 0;
  const isWhirlpoolDanger = seaEvent?.kind === 'whirlpool' && seaEvent.inDangerZone;
  const waterPct = hud.waterLevelPct;
  const isCriticalFlood = waterPct >= 65;
  const waterBarColor = isCriticalFlood
    ? 'bg-[#E04F5F]'
    : waterPct >= 35
      ? 'bg-[#D4A847]'
      : 'bg-[#38BDF8]';

  return (
    <>
      {/* ===================================================================== */}
      {/* TOP NAUTICAL BAR (CLEAN SINGLE-ROW METRICS, ZERO PILLS, ZERO BLUR)    */}
      {/* ===================================================================== */}
      <header className="pointer-events-none fixed inset-x-0 top-3 z-20 flex flex-col gap-2 px-3 sm:px-4">
        <div className="flex items-center justify-between gap-2">
          {/* Left: Unboxed Nautical Telemetry Strip */}
          <div className="nautical-bar pointer-events-auto flex items-center gap-3 rounded-xl px-3.5 py-2 text-xs sm:gap-4">
            <div className="flex items-baseline gap-2 whitespace-nowrap">
              <span className="font-display font-bold text-[#D4A847]">T{hud.waveNum}</span>
              <span className="font-mono-tabular text-base font-extrabold text-[#F3E7CC] sm:text-lg">
                {hud.score.toLocaleString('tr-TR')}
              </span>
              {hud.combo >= 2 && (
                <span className="font-mono-tabular text-xs font-extrabold text-[#E04F5F]">
                  x{Math.min(5, hud.combo)}
                </span>
              )}
            </div>

            <div className="h-4 w-px bg-[#D4A847]/25" />

            <div className="font-mono-tabular whitespace-nowrap text-[#D4A847]">
              <strong>{hud.gold}</strong> <span className="text-[11px] text-[#8FA3B8]">Altın</span>
            </div>

            <div className="hidden h-4 w-px bg-[#D4A847]/25 sm:block" />

            {/* Hull HP Inline Bar */}
            <div className="hidden items-center gap-2 whitespace-nowrap sm:flex">
              <span className="text-[11px] font-semibold text-[#8FA3B8]">Gövde</span>
              <div className="h-2 w-24 overflow-hidden rounded-full bg-[#07111C] ring-1 ring-[#D4A847]/30">
                <div
                  className={`h-full transition-all duration-150 ${hpColor}`}
                  style={{ width: `${hpPct}%` }}
                />
              </div>
              <span className="font-mono-tabular font-bold text-[#F3E7CC]">
                {hud.hp}/{hud.maxHp}
              </span>
            </div>

            {waterPct > 0 && (
              <>
                <div className="hidden h-4 w-px bg-[#D4A847]/25 sm:block" />
                <div className="hidden items-center gap-1.5 whitespace-nowrap sm:flex">
                  <Droplets
                    className={`h-3.5 w-3.5 ${isCriticalFlood ? 'text-[#E04F5F]' : 'text-[#38BDF8]'}`}
                  />
                  <span className="text-[11px] font-semibold text-[#8FA3B8]">Su</span>
                  <div className="h-2 w-14 overflow-hidden rounded-full bg-[#07111C] ring-1 ring-[#38BDF8]/35">
                    <div
                      className={`h-full transition-all duration-150 ${waterBarColor}`}
                      style={{ width: `${waterPct}%` }}
                    />
                  </div>
                  <span
                    className={`font-mono-tabular font-bold ${
                      isCriticalFlood ? 'text-[#E04F5F]' : 'text-[#38BDF8]'
                    }`}
                  >
                    %{waterPct}
                  </span>
                </div>
              </>
            )}

            <div className="hidden h-4 w-px bg-[#D4A847]/25 lg:block" />

            <div className="hidden items-center gap-2 text-[11px] text-[#8FA3B8] whitespace-nowrap lg:flex">
              <span>{rankTitle}</span>
              <span aria-hidden="true">·</span>
              <span>
                Kaleler{' '}
                <strong className="font-mono-tabular text-[#2EB872]">
                  {hud.fortsCaptured}/{hud.totalForts}
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Filo <strong className="font-mono-tabular text-[#E04F5F]">{hud.enemiesAlive}</strong>
              </span>
              {hud.fortBonusText && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#D4A847]">{hud.fortBonusText}</span>
                </>
              )}
            </div>
          </div>

          {/* Right: Functional Utility Controls */}
          <div className="pointer-events-auto flex items-center gap-1.5">
            <button
              type="button"
              onClick={onCycleWeather}
              title="Hava Durumu Değiştir"
              className="nautical-bar hidden h-10 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-[#F3E7CC] whitespace-nowrap transition-colors hover:border-[#D4A847] md:flex"
            >
              {weather.id === 0 ? (
                <Sun className="h-3.5 w-3.5 text-[#D4A847]" />
              ) : weather.id === 1 ? (
                <CloudSun className="h-3.5 w-3.5 text-orange-400" />
              ) : (
                <CloudLightning className="h-3.5 w-3.5 text-[#38BDF8]" />
              )}
              <span>{weather.name}</span>
            </button>

            <button
              type="button"
              onClick={onToggleCamera}
              title="Kamera Açısı"
              className="nautical-bar flex h-10 items-center gap-1.5 rounded-xl px-2.5 text-xs font-semibold text-[#F3E7CC] whitespace-nowrap transition-colors hover:border-[#D4A847]"
            >
              <Camera className="h-4 w-4 text-[#D4A847]" />
              <span className="hidden sm:inline">{hud.camMode === 0 ? 'Takip' : 'Kuş Bakışı'}</span>
            </button>

            <button
              type="button"
              onClick={onToggleAudio}
              title={hud.audioEnabled ? 'Sesi Kapat' : 'Sesi Aç'}
              className="nautical-bar flex h-10 w-10 items-center justify-center rounded-xl text-[#F3E7CC] transition-colors hover:border-[#D4A847]"
            >
              {hud.audioEnabled ? (
                <Volume2 className="h-4 w-4 text-[#D4A847]" />
              ) : (
                <VolumeX className="h-4 w-4 text-[#8FA3B8]" />
              )}
            </button>

            <button
              type="button"
              onClick={onOpenSettings}
              title="Ayarlar · Ses Kontrolü"
              className="nautical-bar flex h-10 w-10 items-center justify-center rounded-xl text-[#F3E7CC] transition-colors hover:border-[#D4A847]"
            >
              <Settings className="h-4 w-4 text-[#D4A847]" />
            </button>

            <button
              type="button"
              onClick={onOpenCaptainsLog}
              title="Kaptan Günlüğü (L)"
              className="nautical-bar flex h-10 items-center gap-1.5 rounded-xl px-2.5 text-xs font-semibold text-[#F3E7CC] whitespace-nowrap transition-colors hover:border-[#D4A847]"
            >
              <BookOpen className="h-4 w-4 text-[#D4A847]" />
              <span className="hidden sm:inline">Günlük</span>
            </button>

            <button
              type="button"
              onClick={onOpenShipyard}
              className={`flex h-10 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold whitespace-nowrap transition-colors ${
                hud.canAffordAnyUpgrade
                  ? 'border-[#D4A847] bg-[#D4A847] text-[#07111C] hover:brightness-110'
                  : 'border-[#D4A847]/45 bg-[#111B27] text-[#F3E7CC] hover:border-[#D4A847]'
              }`}
            >
              <Hammer className="h-3.5 w-3.5" />
              <span>Tersane</span>
            </button>
          </div>
        </div>

        {/* Mobile Compact HP Row + Active Sea Event Warning + Active Boss Health Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="nautical-bar pointer-events-auto flex items-center gap-2 rounded-lg px-2.5 py-1 text-[11px] sm:hidden">
            <span className="font-bold text-[#8FA3B8]">HP</span>
            <div className="h-1.5 w-20 overflow-hidden rounded-full bg-[#07111C]">
              <div className={`h-full ${hpColor}`} style={{ width: `${hpPct}%` }} />
            </div>
            <span className="font-mono-tabular font-bold text-[#F3E7CC]">{hud.hp}</span>
            <span aria-hidden="true" className="text-[#8FA3B8]">
              ·
            </span>
            <span className="text-[#2EB872]">
              Kale {hud.fortsCaptured}/{hud.totalForts}
            </span>
            {waterPct > 0 && (
              <>
                <span aria-hidden="true" className="text-[#8FA3B8]">
                  ·
                </span>
                <span
                  className={`font-mono-tabular font-bold ${
                    isCriticalFlood ? 'text-[#E04F5F]' : 'text-[#38BDF8]'
                  }`}
                >
                  Su %{waterPct}
                </span>
              </>
            )}
          </div>

          {waterPct >= 15 && (
            <div
              role="status"
              aria-live="polite"
              className={`nautical-bar relative flex max-w-full items-center gap-2 overflow-hidden rounded-xl px-3 py-1.5 text-xs ${
                isCriticalFlood ? 'border-[#E04F5F]/80' : 'border-[#38BDF8]/70'
              }`}
            >
              <Droplets
                className={`h-3.5 w-3.5 shrink-0 ${
                  isCriticalFlood ? 'text-[#E04F5F]' : 'text-[#38BDF8]'
                }`}
              />
              <span
                className={`font-display font-bold whitespace-nowrap ${
                  isCriticalFlood ? 'text-[#E04F5F]' : 'text-[#38BDF8]'
                }`}
              >
                {hud.pumpActive
                  ? 'Su Tahliyesi'
                  : isCriticalFlood
                    ? 'Kritik Su Baskını'
                    : 'Gövde Su Alıyor'}
              </span>
              <span aria-hidden="true" className="text-[#8FA3B8]/70">
                ·
              </span>
              <span className="truncate text-[11px] font-medium text-[#F3E7CC]/90">
                {hud.activeLeaks > 0 ? `${hud.activeLeaks} sızıntı` : 'Sızıntı kapalı'} · Hız -%
                {hud.floodSpeedPenaltyPct}
                {!hud.pumpActive && hud.pumpCdRatio <= 0 ? ' · [R] Tahliye' : ''}
              </span>
              <span
                className={`font-mono-tabular ml-1 shrink-0 text-[11px] font-bold ${
                  isCriticalFlood ? 'text-[#E04F5F]' : 'text-[#38BDF8]'
                }`}
              >
                %{waterPct}
              </span>
              <div className="absolute inset-x-0 bottom-0 h-0.5 bg-[#07111C]">
                <div
                  className={`h-full transition-all duration-200 ${waterBarColor}`}
                  style={{ width: `${waterPct}%` }}
                />
              </div>
            </div>
          )}

          {seaEvent && (
            <div
              role="status"
              aria-live="polite"
              className={`nautical-bar relative flex max-w-full items-center gap-2 overflow-hidden rounded-xl px-3 py-1.5 text-xs ${
                isWhirlpoolDanger
                  ? 'border-[#E04F5F]/80'
                  : seaEvent.kind === 'whirlpool'
                    ? 'border-[#38BDF8]/70'
                    : seaEvent.kind === 'dense_fog'
                      ? 'border-[#94A3B8]/65'
                      : 'border-[#D4A847]/70'
              }`}
            >
              {seaEvent.kind === 'whirlpool' ? (
                <Orbit
                  className={`h-3.5 w-3.5 shrink-0 ${
                    isWhirlpoolDanger ? 'text-[#E04F5F]' : 'text-[#38BDF8]'
                  }`}
                />
              ) : seaEvent.kind === 'dense_fog' ? (
                <CloudFog className="h-3.5 w-3.5 shrink-0 text-[#CBD5E1]" />
              ) : (
                <Wind className="h-3.5 w-3.5 shrink-0 text-[#D4A847]" />
              )}

              <span
                className={`font-display font-bold whitespace-nowrap ${
                  isWhirlpoolDanger
                    ? 'text-[#E04F5F]'
                    : seaEvent.kind === 'whirlpool'
                      ? 'text-[#38BDF8]'
                      : seaEvent.kind === 'dense_fog'
                        ? 'text-[#CBD5E1]'
                        : 'text-[#D4A847]'
                }`}
              >
                {seaEvent.title}
              </span>

              <span aria-hidden="true" className="text-[#8FA3B8]/70">
                ·
              </span>

              <span className="truncate text-[11px] font-medium text-[#F3E7CC]/90">
                {seaEvent.warningText}
              </span>

              <span className="font-mono-tabular ml-1 shrink-0 text-[11px] font-bold text-[#8FA3B8]">
                {seaEvent.remainingSec}sn
              </span>

              <div className="absolute inset-x-0 bottom-0 h-0.5 bg-[#07111C]">
                <div
                  className={`h-full transition-all duration-300 ${
                    isWhirlpoolDanger
                      ? 'bg-[#E04F5F]'
                      : seaEvent.kind === 'whirlpool'
                        ? 'bg-[#38BDF8]'
                        : seaEvent.kind === 'dense_fog'
                          ? 'bg-[#CBD5E1]'
                          : 'bg-[#D4A847]'
                  }`}
                  style={{ width: `${seaEventPct}%` }}
                />
              </div>
            </div>
          )}

          {hud.activeBossName && (
            <div className="nautical-bar mx-auto flex items-center gap-3 rounded-xl border-[#E04F5F]/65 px-4 py-1.5 text-xs">
              <span className="font-display font-bold text-[#F3E7CC] whitespace-nowrap">
                {hud.activeBossName}
              </span>
              <div className="h-2 w-32 overflow-hidden rounded-full bg-[#07111C] ring-1 ring-[#E04F5F]/45 sm:w-44">
                <div
                  className="h-full bg-gradient-to-r from-[#E04F5F] to-[#D4A847] transition-all duration-150"
                  style={{ width: `${hud.activeBossHpPct}%` }}
                />
              </div>
              <span className="font-mono-tabular font-bold text-[#D4A847]">
                %{hud.activeBossHpPct}
              </span>
            </div>
          )}

          {toastMessage && (
            <div className="nautical-bar ml-auto rounded-lg px-3 py-1 text-xs font-medium text-[#D4A847]">
              {toastMessage}
            </div>
          )}
        </div>
      </header>

      {/* ===================================================================== */}
      {/* WAVE / FORT CAPTURE / BOSS ANNOUNCEMENT BANNER                        */}
      {/* ===================================================================== */}
      {banner && (
        <div
          key={banner.id}
          className="banner-animate pointer-events-none fixed left-1/2 top-24 z-30"
        >
          <div
            className={`nautical-panel rounded-xl px-6 py-2.5 text-center ${
              banner.tone === 'crimson'
                ? 'border-[#E04F5F]/75'
                : banner.tone === 'emerald'
                  ? 'border-[#2EB872]/75'
                  : 'border-[#D4A847]/75'
            }`}
          >
            <div
              className={`text-[10px] font-bold tracking-[0.2em] uppercase ${
                banner.tone === 'crimson'
                  ? 'text-[#E04F5F]'
                  : banner.tone === 'emerald'
                    ? 'text-[#2EB872]'
                    : 'text-[#D4A847]'
              }`}
            >
              {banner.subtitle}
            </div>
            <div className="font-display mt-0.5 text-base font-bold text-[#F3E7CC] sm:text-lg whitespace-nowrap">
              {banner.title}
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* ARCHIPELAGO SEA CHART RADAR (BOTTOM-LEFT DESKTOP)                     */}
      {/* ===================================================================== */}
      <aside
        aria-label="Takımada Deniz Haritası"
        className={`nautical-panel fixed bottom-4 left-4 z-20 hidden flex-col items-center gap-1.5 rounded-2xl p-2.5 transition-transform duration-300 md:flex ${
          hudCollapsed ? 'translate-y-[140%]' : 'translate-y-0'
        }`}
      >
        <div className="flex w-full items-center justify-between px-1 text-[10px] font-semibold text-[#D4A847]">
          <span className="font-display tracking-wider">Harita</span>
          <span className="font-mono-tabular text-[#8FA3B8]">250m</span>
        </div>
        <div className="relative rounded-full border-2 border-[#D4A847]/45 bg-[#08131F] p-0.5">
          <canvas ref={radarCanvasRef} width={120} height={120} className="block rounded-full" />
          <span className="pointer-events-none absolute top-1 left-1/2 -translate-x-1/2 font-mono-tabular text-[9px] font-bold text-[#D4A847]/80">
            K
          </span>
        </div>
        <div className="flex items-center gap-2 text-[9px] text-[#8FA3B8]">
          <span className="text-[#E04F5F]">Düşman</span>
          <span>·</span>
          <span className="text-[#2EB872]">Dost Kale</span>
          <span>·</span>
          {seaEvent?.kind === 'whirlpool' ? (
            <span className="text-[#38BDF8]">Girdap</span>
          ) : (
            <span className="text-[#D4A847]">Hazine</span>
          )}
        </div>
      </aside>

      {/* ===================================================================== */}
      {/* COLLAPSIBLE UNIFIED BOTTOM BRASS CONTROL DOCK (ZERO CENTER OCCLUSION) */}
      {/* ===================================================================== */}
      <div className="pointer-events-none fixed inset-x-0 bottom-3 z-20 flex flex-col items-center px-3 sm:bottom-4">
        {/* Collapse / Expand Handle (Cinema Mode) */}
        <button
          type="button"
          onClick={onToggleCollapse}
          title="Kontrolleri Gizle / Göster (H)"
          className="nautical-bar pointer-events-auto mb-1.5 flex items-center gap-1.5 rounded-lg px-3 py-1 text-[11px] font-semibold text-[#8FA3B8] transition-colors hover:border-[#D4A847] hover:text-[#F3E7CC]"
        >
          {hudCollapsed ? (
            <>
              <ChevronUp className="h-3.5 w-3.5 text-[#D4A847]" />
              <span>Kontrolleri Göster (H)</span>
            </>
          ) : (
            <>
              <ChevronDown className="h-3.5 w-3.5 text-[#D4A847]" />
              <span>Gizle</span>
            </>
          )}
        </button>

        {/* Main Brass Dock */}
        <div
          className={`nautical-panel pointer-events-auto flex w-full max-w-[920px] flex-wrap items-center justify-between gap-2.5 rounded-2xl px-3 py-2.5 transition-transform duration-300 sm:flex-nowrap sm:px-4 ${
            hudCollapsed ? 'translate-y-[140%]' : 'translate-y-0'
          }`}
        >
          {/* Zone 1: Helm Steering + Sail Level */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                onSteer('left', true);
              }}
              onPointerUp={() => onSteer('left', false)}
              onPointerLeave={() => onSteer('left', false)}
              onPointerCancel={() => onSteer('left', false)}
              title="İskeleye Dön (A)"
              className="flex h-11 w-10 items-center justify-center rounded-xl border border-[#D4A847]/30 bg-[#111B27] text-sm font-bold text-[#F3E7CC] active:bg-[#D4A847] active:text-[#07111C]"
            >
              ◀
            </button>
            <button
              type="button"
              onClick={onCycleSail}
              title="Yelken Hızı (W/S)"
              className="flex h-11 min-w-[64px] flex-col items-center justify-center rounded-xl border border-[#D4A847]/35 bg-[#0A131E] px-2.5 text-[10px] font-bold text-[#D4A847]"
            >
              <span className="text-[9px] text-[#8FA3B8]">YELKEN</span>
              <span className="font-mono-tabular text-xs text-[#F3E7CC]">{sailText}</span>
            </button>
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                onSteer('right', true);
              }}
              onPointerUp={() => onSteer('right', false)}
              onPointerLeave={() => onSteer('right', false)}
              onPointerCancel={() => onSteer('right', false)}
              title="Sancağa Dön (D)"
              className="flex h-11 w-10 items-center justify-center rounded-xl border border-[#D4A847]/30 bg-[#111B27] text-sm font-bold text-[#F3E7CC] active:bg-[#D4A847] active:text-[#07111C]"
            >
              ▶
            </button>
          </div>

          {/* Zone 2: Live Rotating Brass Wind Compass */}
          <div className="hidden items-center gap-2.5 border-x border-[#D4A847]/20 px-3 lg:flex">
            <div className="relative flex h-11 w-11 items-center justify-center rounded-full border border-[#D4A847]/55 bg-[#08121D]">
              <svg viewBox="0 0 44 44" className="h-10 w-10">
                <circle cx="22" cy="22" r="19" fill="none" stroke="rgba(212,168,71,0.3)" strokeWidth="1" />
                <text x="22" y="8" textAnchor="middle" fill="#D4A847" fontSize="6" fontWeight="700">
                  K
                </text>
                {/* Wind direction cyan vector */}
                <g transform={`rotate(${hud.windDeg} 22 22)`}>
                  <path d="M22 6 L25 14 L22 12 L19 14 Z" fill="#38BDF8" />
                </g>
                {/* Ship heading brass needle */}
                <g transform={`rotate(${hud.headingDeg} 22 22)`}>
                  <polygon points="22,10 24.5,22 22,20 19.5,22" fill="#D4A847" />
                  <polygon points="22,34 24,22 22,24 20,22" fill="#8FA3B8" />
                </g>
                <circle cx="22" cy="22" r="2" fill="#F3E7CC" />
              </svg>
            </div>
            <div className="text-[11px] leading-tight">
              <div className="font-mono-tabular font-bold text-[#F3E7CC]">
                {hud.speedKnots} kn
                {hud.floodSpeedPenaltyPct >= 8 && (
                  <span className="ml-1 text-[10px] text-[#E04F5F]">
                    (-%{hud.floodSpeedPenaltyPct})
                  </span>
                )}
              </div>
              <div className="font-mono-tabular text-[#38BDF8]">
                Rüzgar {hud.windBonusPct >= 0 ? '+' : ''}
                {hud.windBonusPct}%
              </div>
            </div>
          </div>

          {/* Zone 3: Ammo Selector & Tactical Abilities */}
          <div className="flex items-center gap-1.5">
            <div className="flex items-center rounded-xl border border-[#D4A847]/25 bg-[#09111B] p-0.5">
              {AMMO_CONFIGS.map((ammo, idx) => {
                const active = hud.ammoIdx === idx;
                return (
                  <button
                    key={ammo.id}
                    type="button"
                    onClick={() => onSelectAmmo(idx)}
                    title={`${ammo.label} (${ammo.keyHint}) — ${ammo.shortDesc}`}
                    className={`rounded-lg px-2 py-1.5 text-[11px] font-bold whitespace-nowrap transition-colors ${
                      active
                        ? ammo.id === 'fire'
                          ? 'bg-orange-500 text-[#07111C]'
                          : ammo.id === 'chain'
                            ? 'bg-[#38BDF8] text-[#07111C]'
                            : 'bg-[#D4A847] text-[#07111C]'
                        : 'text-[#8FA3B8] hover:text-[#F3E7CC]'
                    }`}
                  >
                    {ammo.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={onDropBarrel}
              disabled={hud.barrelCdRatio > 0}
              title="Barut Fıçısı Bırak (F)"
              className="relative h-10 overflow-hidden rounded-xl border border-[#E04F5F]/45 bg-[#1B1218] px-2.5 text-[11px] font-bold text-[#F3E7CC] whitespace-nowrap disabled:opacity-60"
            >
              <div className="cd-sweep" style={{ transform: `scaleY(${hud.barrelCdRatio})` }} />
              <span className="relative">Barut</span>
            </button>

            <button
              type="button"
              onClick={onTriggerMortar}
              disabled={hud.mortarCdRatio > 0}
              title="Havan Topu Yaylımı (M)"
              className="relative h-10 overflow-hidden rounded-xl border border-[#D4A847]/45 bg-[#191610] px-2.5 text-[11px] font-bold text-[#D4A847] whitespace-nowrap disabled:opacity-60"
            >
              <div className="cd-sweep" style={{ transform: `scaleY(${hud.mortarCdRatio})` }} />
              <span className="relative">Havan</span>
            </button>

            <button
              type="button"
              onClick={onTriggerBrace}
              disabled={hud.braceCdRatio > 0}
              title="Siper Al (Shift)"
              className={`relative h-10 overflow-hidden rounded-xl border px-2.5 text-[11px] font-bold whitespace-nowrap disabled:opacity-60 ${
                hud.braceActive
                  ? 'border-[#38BDF8] bg-[#38BDF8]/25 text-[#F3E7CC]'
                  : 'border-[#38BDF8]/40 bg-[#0E1B26] text-[#38BDF8]'
              }`}
            >
              <div className="cd-sweep" style={{ transform: `scaleY(${hud.braceCdRatio})` }} />
              <span className="relative">Siper</span>
            </button>

            <button
              type="button"
              onClick={onTriggerBilgePump}
              disabled={hud.pumpCdRatio > 0 || waterPct === 0}
              title="Sintine Pompası — Gövdedeki Suyu Tahliye Et (R)"
              className={`relative h-10 overflow-hidden rounded-xl border px-2.5 text-[11px] font-bold whitespace-nowrap transition-colors disabled:opacity-50 ${
                hud.pumpActive
                  ? 'border-[#38BDF8] bg-[#38BDF8] text-[#07111C]'
                  : waterPct >= 20
                    ? 'border-[#38BDF8] bg-[#0F2638] text-[#F3E7CC] hover:bg-[#14344C]'
                    : 'border-[#38BDF8]/35 bg-[#0E1B26] text-[#8FA3B8]'
              }`}
            >
              <div className="cd-sweep" style={{ transform: `scaleY(${hud.pumpCdRatio})` }} />
              <span className="relative">Tahliye</span>
            </button>
          </div>

          {/* Zone 4: Broadside Fire Controls */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onFirePort}
              disabled={hud.portCdRatio > 0}
              title="Sol Borda Ateşi (Q)"
              className="relative hidden h-11 items-center gap-1.5 overflow-hidden rounded-xl bg-[#D4A847] px-3.5 text-xs font-extrabold text-[#07111C] whitespace-nowrap transition-transform active:scale-95 disabled:opacity-55 sm:flex"
            >
              <div className="cd-sweep" style={{ transform: `scaleY(${hud.portCdRatio})` }} />
              <span className="relative">Sol</span>
              <span className="relative font-mono-tabular text-[10px] opacity-75">Q</span>
            </button>

            <button
              type="button"
              onClick={onFireStarboard}
              disabled={hud.stbdCdRatio > 0}
              title="Sağ Borda Ateşi (E)"
              className="relative hidden h-11 items-center gap-1.5 overflow-hidden rounded-xl bg-[#E04F5F] px-3.5 text-xs font-extrabold text-[#F3E7CC] whitespace-nowrap transition-transform active:scale-95 disabled:opacity-55 sm:flex"
            >
              <div className="cd-sweep" style={{ transform: `scaleY(${hud.stbdCdRatio})` }} />
              <span className="relative">Sağ</span>
              <span className="relative font-mono-tabular text-[10px] opacity-80">E</span>
            </button>

            <button
              type="button"
              onClick={onFireSmart}
              disabled={hud.portCdRatio > 0 && hud.stbdCdRatio > 0}
              className="relative flex h-11 items-center overflow-hidden rounded-xl bg-[#D4A847] px-4 text-xs font-extrabold tracking-wider text-[#07111C] uppercase whitespace-nowrap active:scale-95 disabled:opacity-55 sm:hidden"
            >
              <div
                className="cd-sweep"
                style={{ transform: `scaleY(${Math.min(hud.portCdRatio, hud.stbdCdRatio)})` }}
              />
              <span className="relative">Ateş Et</span>
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
