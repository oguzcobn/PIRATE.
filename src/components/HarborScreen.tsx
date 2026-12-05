import { Anchor, BookOpen, Compass, Lock, Play, Settings, Shield, Ship, Wind } from 'lucide-react';
import { useState } from 'react';
import { AudioChannelPreview } from '../game/audio';
import { getRankForXp } from '../game/storage';
import {
  AudioSettings,
  CaptainProfile,
  SHIP_CLASSES,
  ShipClassId,
  WEATHER_PRESETS,
} from '../game/types';
import { AudioSettingsPanel } from './AudioSettingsPanel';
import { CaptainsLogPanel } from './CaptainsLogPanel';

interface HarborScreenProps {
  profile: CaptainProfile;
  weatherIdx: number;
  audioSettings: AudioSettings;
  onSelectShip: (id: ShipClassId) => void;
  onUnlockShip: (id: ShipClassId) => void;
  onSelectWeather: (idx: number) => void;
  onAudioSettingsChange: (next: AudioSettings) => void;
  onPreviewAudio: (channel: AudioChannelPreview) => void;
  onStartVoyage: () => void;
}

export function HarborScreen({
  profile,
  weatherIdx,
  audioSettings,
  onSelectShip,
  onUnlockShip,
  onSelectWeather,
  onAudioSettingsChange,
  onPreviewAudio,
  onStartVoyage,
}: HarborScreenProps) {
  const [deckTab, setDeckTab] = useState<'fleet' | 'log' | 'settings'>('fleet');
  const rankInfo = getRankForXp(profile.totalXp);

  return (
    <section
      aria-label="Kaptan Limanı"
      className="fixed inset-0 z-30 flex flex-col justify-between bg-gradient-to-b from-[#07111C]/75 via-[#07111C]/20 to-[#07111C]/92 p-4 sm:p-6"
    >
      {/* Top Captain Identity & Career Ledger Strip */}
      <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-4 border-b border-[#D4A847]/25 pb-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#D4A847]/45 bg-[#111B27] text-[#D4A847]">
            <Compass className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 text-xs text-[#8FA3B8]">
              <span className="font-semibold text-[#D4A847]">{rankInfo.current.title}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular">Rütbe {rankInfo.current.level}</span>
              {rankInfo.next && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-tabular">
                    {profile.totalXp} / {rankInfo.next.minXp} XP
                  </span>
                </>
              )}
            </div>
            <div className="mt-1 h-1.5 w-44 overflow-hidden rounded-full bg-[#111B27] ring-1 ring-[#D4A847]/30">
              <div
                className="h-full bg-[#D4A847] transition-all duration-300"
                style={{ width: `${rankInfo.progressPct}%` }}
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-[#8FA3B8]">
          <div>
            Hazine{' '}
            <strong className="font-mono-tabular text-sm text-[#D4A847]">
              {profile.treasuryGold.toLocaleString('tr-TR')} Altın
            </strong>
          </div>
          <span aria-hidden="true" className="hidden sm:inline">
            ·
          </span>
          <div>
            En Yüksek Skor{' '}
            <strong className="font-mono-tabular text-sm text-[#F3E7CC]">
              {profile.bestScore.toLocaleString('tr-TR')}
            </strong>
          </div>
          <span aria-hidden="true" className="hidden md:inline">
            ·
          </span>
          <div className="hidden md:block">
            Batırılan{' '}
            <strong className="font-mono-tabular text-sm text-[#F3E7CC]">
              {profile.totalSunk}
            </strong>
            <span className="mx-2" aria-hidden="true">
              /
            </span>
            Fethedilen Kale{' '}
            <strong className="font-mono-tabular text-sm text-[#2EB872]">
              {profile.totalFortsCaptured}
            </strong>
          </div>
        </div>
      </div>

      {/* Center Unobstructed 3D Ship Preview with Clean Nautical Title */}
      {deckTab === 'fleet' && (
        <div className="pointer-events-none mx-auto my-auto flex max-w-2xl flex-col items-center text-center">
          <p className="text-xs font-medium tracking-[0.22em] text-[#D4A847] uppercase">
            Karayip Takımadası · 3B Deniz Savaşı
          </p>
          <h1 className="font-display mt-2 text-balance text-3xl font-bold tracking-wide text-[#F3E7CC] drop-shadow-[0_4px_18px_rgba(0,0,0,0.85)] sm:text-5xl">
            Korsan Deniz Savaşı
          </h1>
          <p className="mt-2 max-w-lg text-xs leading-relaxed text-[#F3E7CC]/85 drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)] sm:text-sm">
            Dört adalı açık Karayip sularında kıyı kalelerini ele geçir, efsanevi boss gemilerini avla ve gemini tersanede zırhla donat.
          </p>
        </div>
      )}

      {/* Bottom Harbor Deck: Tabbed Fleet & Captain's Log + Weather & Launch CTA */}
      <div className="nautical-panel mx-auto w-full max-w-5xl rounded-2xl p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#D4A847]/20 pb-2.5">
          <div className="flex items-center gap-1 rounded-xl border border-[#D4A847]/25 bg-[#09111B] p-1">
            <button
              type="button"
              onClick={() => setDeckTab('fleet')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-bold whitespace-nowrap transition-colors ${
                deckTab === 'fleet'
                  ? 'bg-[#D4A847] text-[#07111C]'
                  : 'text-[#8FA3B8] hover:text-[#F3E7CC]'
              }`}
            >
              <Ship className="h-3.5 w-3.5" />
              <span>Gemi Filosu</span>
            </button>
            <button
              type="button"
              onClick={() => setDeckTab('log')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-bold whitespace-nowrap transition-colors ${
                deckTab === 'log'
                  ? 'bg-[#D4A847] text-[#07111C]'
                  : 'text-[#8FA3B8] hover:text-[#F3E7CC]'
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span>Kaptan Günlüğü</span>
            </button>
            <button
              type="button"
              onClick={() => setDeckTab('settings')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-bold whitespace-nowrap transition-colors ${
                deckTab === 'settings'
                  ? 'bg-[#D4A847] text-[#07111C]'
                  : 'text-[#8FA3B8] hover:text-[#F3E7CC]'
              }`}
            >
              <Settings className="h-3.5 w-3.5" />
              <span>Ayarlar</span>
            </button>
          </div>
          <span className="hidden text-xs text-[#8FA3B8] sm:inline">
            {deckTab === 'fleet'
              ? 'Açık gemiye tıkla veya hazine altınıyla yeni gemi aç'
              : deckTab === 'log'
                ? 'Geçmiş fetihler, batırılan gemiler ve keşfedilen adalar'
                : 'Rüzgar, ahşap gıcırtısı, top ateşi ve martı ses seviyeleri'}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-8">
            {deckTab === 'fleet' ? (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                {SHIP_CLASSES.map((ship) => {
                  const isUnlocked = profile.unlockedShips.includes(ship.id);
                  const isSelected = profile.selectedShipId === ship.id;
                  const canAfford = profile.treasuryGold >= ship.cost;

                  return (
                    <button
                      key={ship.id}
                      type="button"
                      onClick={() => {
                        if (isUnlocked) onSelectShip(ship.id);
                        else if (canAfford) onUnlockShip(ship.id);
                      }}
                      disabled={!isUnlocked && !canAfford}
                      className={`group flex flex-col justify-between rounded-xl border p-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-[#D4A847] ${
                        isSelected
                          ? 'border-[#D4A847] bg-[#1A2838]'
                          : isUnlocked
                            ? 'border-[#D4A847]/25 bg-[#0D1724] hover:border-[#D4A847]/60'
                            : canAfford
                              ? 'border-[#2EB872]/50 bg-[#0D1A1E] hover:border-[#2EB872]'
                              : 'cursor-not-allowed border-[#8FA3B8]/15 bg-[#0A131E] opacity-65'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-display text-sm font-bold text-[#F3E7CC] whitespace-nowrap">
                            {ship.name}
                          </span>
                          {!isUnlocked && <Lock className="h-3.5 w-3.5 shrink-0 text-[#D4A847]" />}
                        </div>
                        <div className="mt-0.5 text-[11px] text-[#8FA3B8]">{ship.vesselTitle}</div>
                      </div>

                      <div className="mt-2.5 flex items-center justify-between border-t border-[#D4A847]/15 pt-2 text-[11px] font-mono-tabular">
                        <span className="flex items-center gap-2 text-[#F3E7CC]/85">
                          <span className="inline-flex items-center gap-0.5" title="Gövde Canı">
                            <Shield className="h-3 w-3 text-[#2EB872]" />
                            {ship.baseHp}
                          </span>
                          <span className="inline-flex items-center gap-0.5" title="Borda Topu">
                            <Anchor className="h-3 w-3 text-[#D4A847]" />
                            {ship.baseVolley}x
                          </span>
                          <span className="inline-flex items-center gap-0.5" title="Hız">
                            <Wind className="h-3 w-3 text-[#38BDF8]" />
                            {Math.round(ship.baseSpeed * 1.35)}
                          </span>
                        </span>
                        {!isUnlocked ? (
                          <span className={canAfford ? 'font-bold text-[#2EB872]' : 'text-[#D4A847]'}>
                            {ship.cost} A
                          </span>
                        ) : isSelected ? (
                          <span className="font-semibold text-[#D4A847]">Seçili</span>
                        ) : (
                          <span className="text-[#8FA3B8]">Seç</span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : deckTab === 'log' ? (
              <div className="max-h-[54vh] overflow-y-auto pr-1">
                <CaptainsLogPanel profile={profile} compact />
              </div>
            ) : (
              <div className="max-h-[54vh] overflow-y-auto pr-1">
                <AudioSettingsPanel
                  settings={audioSettings}
                  selectedShipId={profile.selectedShipId}
                  compact
                  onChange={onAudioSettingsChange}
                  onPreview={onPreviewAudio}
                />
              </div>
            )}
          </div>

          {/* Atmosphere & Launch CTA */}
          <div className="flex flex-col gap-3 lg:col-span-4">
            <div>
              <div className="mb-1.5 text-xs font-semibold text-[#F3E7CC]">Deniz Atmosferi</div>
              <div className="grid grid-cols-3 gap-1 rounded-lg border border-[#D4A847]/25 bg-[#09111B] p-1">
                {WEATHER_PRESETS.map((w) => {
                  const active = weatherIdx === w.id;
                  const shortLabel = w.id === 0 ? 'Güneşli' : w.id === 1 ? 'Gün Batımı' : 'Fırtına';
                  return (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => onSelectWeather(w.id)}
                      className={`rounded-md px-2 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-[#D4A847] ${
                        active
                          ? 'bg-[#D4A847] text-[#07111C]'
                          : 'text-[#8FA3B8] hover:text-[#F3E7CC]'
                      }`}
                    >
                      {shortLabel}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={onStartVoyage}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#D4A847] px-6 text-sm font-extrabold tracking-wider text-[#07111C] uppercase transition-transform hover:brightness-110 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F3E7CC]"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>Yelken Aç</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
