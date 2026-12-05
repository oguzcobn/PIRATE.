import { Anchor, BookOpen, Flame, Hammer, Settings, Shield, Wind, X } from 'lucide-react';
import { AudioChannelPreview } from '../game/audio';
import { getUpgradeCost, MAX_UPGRADE_LEVEL } from '../game/storage';
import { AudioSettings, CaptainProfile, UpgradeKey, UpgradeLevels } from '../game/types';
import { AudioSettingsPanel } from './AudioSettingsPanel';
import { CaptainsLogPanel } from './CaptainsLogPanel';

export type ShipModalTab = 'shipyard' | 'log' | 'settings';

interface ShipyardModalProps {
  activeTab: ShipModalTab;
  gold: number;
  upgrades: UpgradeLevels;
  profile: CaptainProfile;
  audioSettings: AudioSettings;
  sessionSunkCount: number;
  sessionCapturedFortIds: string[];
  onTabChange: (tab: ShipModalTab) => void;
  onBuy: (key: UpgradeKey) => void;
  onAudioSettingsChange: (next: AudioSettings) => void;
  onPreviewAudio: (channel: AudioChannelPreview) => void;
  onClose: () => void;
}

const UPGRADE_ITEMS: {
  key: UpgradeKey;
  title: string;
  effect: string;
  visualNext: (nextLevel: number) => string;
  icon: typeof Anchor;
}[] = [
  {
    key: 'damage',
    title: 'Top Bataryası',
    effect: '+11 Borda & +15 Havan Hasarı',
    visualNext: (lvl) =>
      lvl === 2
        ? 'Görünür: Ağır kalibre namlular & üst güverte bataryası'
        : lvl === 3
          ? 'Görünür: Ağır baş havanı & kıç bataryası'
          : lvl === 4
            ? 'Görünür: Devasa kalibre bronz kuşatma namluları'
            : lvl === 5
              ? 'Görünür: Altın kaplama dev namlular & kıç bataryası'
              : 'Maksimum ateş gücü',
    icon: Flame,
  },
  {
    key: 'armor',
    title: 'Gövde Zırhı & Onarım',
    effect: '+30 Max HP, %6 Zırh & Tam Onarım',
    visualNext: (lvl) =>
      lvl === 2
        ? 'Görünür: Kaburgalı dövme çelik gövde plakaları'
        : lvl === 3
          ? 'Görünür: Çelik baş-kıç zırhı & mahmuz (+%45 çarpma)'
          : lvl === 4
            ? 'Görünür: Altın kaplama küpeşte & kıç burç kalkanları'
            : lvl === 5
              ? 'Görünür: Tam altın kaplama kraliyet gövde zırhı'
              : 'Maksimum zırh katmanı',
    icon: Shield,
  },
  {
    key: 'speed',
    title: 'Yelken & Dümen',
    effect: '+%14 Seyir Hızı ve Manevra',
    visualNext: (lvl) =>
      lvl === 2
        ? 'Görünür: Üst gabya ve baş flok yelkenleri'
        : lvl === 3
          ? 'Görünür: Kızıl-yaldızlı fırtına yelkenleri'
          : 'Gelişmiş arma & dümen donanımı',
    icon: Wind,
  },
  {
    key: 'reload',
    title: 'Hızlı Doldurma',
    effect: '-%14 Borda ve Havan Bekleme Süresi',
    visualNext: () => 'Daha sık yaylım ateşi temposu',
    icon: Anchor,
  },
];

export function ShipyardModal({
  activeTab,
  gold,
  upgrades,
  profile,
  audioSettings,
  sessionSunkCount,
  sessionCapturedFortIds,
  onTabChange,
  onBuy,
  onAudioSettingsChange,
  onPreviewAudio,
  onClose,
}: ShipyardModalProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={
        activeTab === 'shipyard'
          ? 'Korsan Tersanesi'
          : activeTab === 'log'
            ? 'Kaptan Günlüğü'
            : 'Ayarlar ve Ses Kontrolü'
      }
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#07111C]/78 p-4"
    >
      <div className="nautical-panel flex max-h-[90vh] w-full max-w-2xl flex-col rounded-2xl p-5">
        {/* Header + Segmented Ship Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D4A847]/25 pb-3.5">
          <div className="flex items-center gap-1 rounded-xl border border-[#D4A847]/25 bg-[#09111B] p-1">
            <button
              type="button"
              onClick={() => onTabChange('shipyard')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold whitespace-nowrap transition-colors ${
                activeTab === 'shipyard'
                  ? 'bg-[#D4A847] text-[#07111C]'
                  : 'text-[#8FA3B8] hover:text-[#F3E7CC]'
              }`}
            >
              <Hammer className="h-3.5 w-3.5" />
              <span>Tersane</span>
            </button>
            <button
              type="button"
              onClick={() => onTabChange('log')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold whitespace-nowrap transition-colors ${
                activeTab === 'log'
                  ? 'bg-[#D4A847] text-[#07111C]'
                  : 'text-[#8FA3B8] hover:text-[#F3E7CC]'
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span>Kaptan Günlüğü</span>
            </button>
            <button
              type="button"
              onClick={() => onTabChange('settings')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold whitespace-nowrap transition-colors ${
                activeTab === 'settings'
                  ? 'bg-[#D4A847] text-[#07111C]'
                  : 'text-[#8FA3B8] hover:text-[#F3E7CC]'
              }`}
            >
              <Settings className="h-3.5 w-3.5" />
              <span>Ayarlar</span>
            </button>
          </div>

          <div className="flex items-center gap-3">
            <div className="font-mono-tabular text-sm font-extrabold text-[#D4A847]">
              {gold} Altın
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Kapat"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#D4A847]/25 text-[#8FA3B8] hover:border-[#D4A847] hover:text-[#F3E7CC]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Active Tab Body */}
        <div className="mt-4 overflow-y-auto pr-0.5">
          {activeTab === 'shipyard' ? (
            <div className="space-y-2.5">
              <p className="text-xs text-[#8FA3B8]">
                Savaş duraklatıldı · Yaptığın her yükseltme 3B gemine anında işlenir
              </p>
              {UPGRADE_ITEMS.map((item) => {
                const lvl = upgrades[item.key];
                const isMax = lvl >= MAX_UPGRADE_LEVEL;
                const cost = getUpgradeCost(item.key, upgrades);
                const canBuy = !isMax && gold >= cost;
                const Icon = item.icon;

                return (
                  <button
                    key={item.key}
                    type="button"
                    disabled={!canBuy}
                    onClick={() => onBuy(item.key)}
                    className={`flex w-full items-center justify-between gap-3 rounded-xl border p-3 text-left transition-colors ${
                      canBuy
                        ? 'border-[#D4A847]/40 bg-[#111B27] hover:border-[#D4A847] hover:bg-[#162435]'
                        : 'cursor-not-allowed border-[#8FA3B8]/15 bg-[#0A131E] opacity-60'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#D4A847]/30 bg-[#09111B] text-[#D4A847]">
                        <Icon className="h-4 w-4" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2 text-xs font-bold text-[#F3E7CC]">
                          <span>{item.title}</span>
                          <span className="font-mono-tabular text-[#D4A847]">
                            Sv.{lvl}/{MAX_UPGRADE_LEVEL}
                          </span>
                        </div>
                        <div className="mt-0.5 text-[11px] text-[#8FA3B8]">{item.effect}</div>
                        {!isMax && (
                          <div className="mt-1 text-[11px] font-medium text-[#2EB872]">
                            {item.visualNext(lvl + 1)}
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="shrink-0 font-mono-tabular text-xs font-extrabold">
                      {isMax ? (
                        <span className="text-[#2EB872]">TAM</span>
                      ) : (
                        <span className={canBuy ? 'text-[#D4A847]' : 'text-[#8FA3B8]'}>
                          {cost} A
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          ) : activeTab === 'log' ? (
            <CaptainsLogPanel
              profile={profile}
              sessionSunkCount={sessionSunkCount}
              sessionCapturedFortIds={sessionCapturedFortIds}
            />
          ) : (
            <AudioSettingsPanel
              settings={audioSettings}
              selectedShipId={profile.selectedShipId}
              onChange={onAudioSettingsChange}
              onPreview={onPreviewAudio}
            />
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-4 h-11 w-full shrink-0 rounded-xl bg-[#D4A847] text-xs font-extrabold tracking-wider text-[#07111C] uppercase transition-transform hover:brightness-110 active:scale-[0.98]"
        >
          Savaşa Dön
        </button>
      </div>
    </div>
  );
}
