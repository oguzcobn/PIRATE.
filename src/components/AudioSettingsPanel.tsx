import {
  Bird,
  Flame,
  Play,
  RotateCcw,
  Ship,
  Volume2,
  VolumeX,
  Wind,
} from 'lucide-react';
import { AudioChannelPreview } from '../game/audio';
import { DEFAULT_AUDIO_SETTINGS, getShipClassConfig } from '../game/storage';
import { AudioSettings, ShipClassId } from '../game/types';

interface AudioSettingsPanelProps {
  settings: AudioSettings;
  selectedShipId: ShipClassId;
  compact?: boolean;
  onChange: (next: AudioSettings) => void;
  onPreview: (channel: AudioChannelPreview) => void;
}

const SOUND_CHANNELS: {
  key: 'windVolume' | 'woodCreakVolume' | 'cannonVolume' | 'seagullVolume';
  preview: AudioChannelPreview;
  label: string;
  description: string;
  icon: typeof Wind;
}[] = [
  {
    key: 'windVolume',
    preview: 'wind',
    label: 'Rüzgar Uğultusu ve Deniz',
    description: 'Yelken rüzgarı, dalgalar ve fırtına uğultusu',
    icon: Wind,
  },
  {
    key: 'woodCreakVolume',
    preview: 'wood',
    label: 'Gıcırdayan Ahşap Gövde',
    description: 'Tekne omurgası, direk ve dümen zorlanmaları',
    icon: Ship,
  },
  {
    key: 'cannonVolume',
    preview: 'cannon',
    label: 'Top Ateşi ve Çarpışma',
    description: 'Gemi kalibresine özel borda ateşi, havan ve isabetler',
    icon: Flame,
  },
  {
    key: 'seagullVolume',
    preview: 'seagull',
    label: 'Martı Sesleri',
    description: 'Takımada kıyıları ve gökyüzü martı çağrıları',
    icon: Bird,
  },
];

export function AudioSettingsPanel({
  settings,
  selectedShipId,
  compact = false,
  onChange,
  onPreview,
}: AudioSettingsPanelProps) {
  const shipCfg = getShipClassConfig(selectedShipId);

  const updateField = <K extends keyof AudioSettings>(key: K, value: AudioSettings[K]) => {
    onChange({ ...settings, [key]: value });
  };

  return (
    <div className={compact ? 'space-y-2.5' : 'space-y-3.5'}>
      {/* Section Header + Master Power & Reset */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D4A847]/20 pb-2.5">
        <div>
          <h2 className="font-display text-sm font-bold text-[#F3E7CC]">Ses Kontrolü</h2>
          <p className="text-[11px] text-[#8FA3B8]">
            {shipCfg.name} ({shipCfg.vesselTitle}) gemisine özel deniz ve gövde sesleri
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => updateField('enabled', !settings.enabled)}
            className={`flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-bold whitespace-nowrap transition-colors ${
              settings.enabled
                ? 'border-[#D4A847] bg-[#D4A847] text-[#07111C]'
                : 'border-[#8FA3B8]/30 bg-[#09111B] text-[#8FA3B8] hover:border-[#D4A847]/60 hover:text-[#F3E7CC]'
            }`}
          >
            {settings.enabled ? (
              <>
                <Volume2 className="h-3.5 w-3.5" />
                <span>Sesler Açık</span>
              </>
            ) : (
              <>
                <VolumeX className="h-3.5 w-3.5" />
                <span>Sessiz</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => onChange({ ...DEFAULT_AUDIO_SETTINGS })}
            title="Varsayılan ses seviyelerine sıfırla"
            className="flex h-9 items-center gap-1 rounded-lg border border-[#D4A847]/25 bg-[#09111B] px-2.5 text-xs font-semibold text-[#8FA3B8] whitespace-nowrap transition-colors hover:border-[#D4A847] hover:text-[#F3E7CC]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Sıfırla</span>
          </button>
        </div>
      </div>

      {/* Master Volume Control */}
      <div
        className={`rounded-xl border border-[#D4A847]/30 bg-[#111B27] px-3.5 py-2.5 transition-opacity ${
          settings.enabled ? 'opacity-100' : 'opacity-50'
        }`}
      >
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-bold text-[#F3E7CC]">Ana Ses Seviyesi</span>
          <span className="font-mono-tabular font-bold text-[#D4A847]">
            %{Math.round(settings.masterVolume * 100)}
          </span>
        </div>
        <input
          type="range"
          min={0}
          max={100}
          value={Math.round(settings.masterVolume * 100)}
          disabled={!settings.enabled}
          aria-label="Ana Ses Seviyesi"
          onChange={(e) => updateField('masterVolume', Number(e.target.value) / 100)}
          className="mt-2 h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-[#07111C] accent-[#D4A847] disabled:cursor-not-allowed"
        />
      </div>

      {/* Individual Ship & Sea Channel Sliders */}
      <div
        className={`grid grid-cols-1 gap-2 ${compact ? 'sm:grid-cols-2' : ''} transition-opacity ${
          settings.enabled ? 'opacity-100' : 'opacity-50'
        }`}
      >
        {SOUND_CHANNELS.map((ch) => {
          const Icon = ch.icon;
          const pct = Math.round(settings[ch.key] * 100);

          return (
            <div
              key={ch.key}
              className="rounded-xl border border-[#D4A847]/20 bg-[#0B1420] px-3 py-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <Icon className="h-3.5 w-3.5 shrink-0 text-[#D4A847]" />
                  <div className="min-w-0">
                    <div className="truncate text-xs font-bold text-[#F3E7CC]">{ch.label}</div>
                    {!compact && (
                      <div className="truncate text-[11px] text-[#8FA3B8]">{ch.description}</div>
                    )}
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <span className="font-mono-tabular w-9 text-right text-xs font-bold text-[#D4A847]">
                    %{pct}
                  </span>
                  <button
                    type="button"
                    disabled={!settings.enabled || pct === 0}
                    onClick={() => onPreview(ch.preview)}
                    title={`${ch.label} sesini dinle`}
                    className="flex h-7 items-center gap-1 rounded-lg border border-[#D4A847]/30 bg-[#111B27] px-2 text-[11px] font-semibold text-[#F3E7CC] whitespace-nowrap transition-colors hover:border-[#D4A847] hover:text-[#D4A847] disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <Play className="h-2.5 w-2.5 fill-current" />
                    <span>Dinle</span>
                  </button>
                </div>
              </div>

              <input
                type="range"
                min={0}
                max={100}
                value={pct}
                disabled={!settings.enabled}
                aria-label={ch.label}
                onChange={(e) => updateField(ch.key, Number(e.target.value) / 100)}
                className="mt-2 h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-[#07111C] accent-[#D4A847] disabled:cursor-not-allowed"
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}
