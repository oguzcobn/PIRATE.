import { Compass, Flag, MapPin, Skull } from 'lucide-react';
import { useMemo, useState } from 'react';
import { ARCHIPELAGO_ISLANDS, CaptainProfile, ConquestEntry } from '../game/types';
import { ArchipelagoMiniMap } from './ArchipelagoMiniMap';

interface CaptainsLogPanelProps {
  profile: CaptainProfile;
  sessionSunkCount?: number;
  sessionCapturedFortIds?: string[];
  compact?: boolean;
}

type LogFilter = 'all' | 'fort' | 'boss' | 'voyage';

function getQuadrantLabel(x: number, z: number): string {
  const ns = z < 0 ? 'Kuzey' : 'Güney';
  const ew = x < 0 ? 'batı' : 'doğu';
  return `${ns}${ew}`;
}

function formatLogDate(timestamp: number): string {
  try {
    return new Intl.DateTimeFormat('tr-TR', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(timestamp));
  } catch {
    return '';
  }
}

export function CaptainsLogPanel({
  profile,
  sessionSunkCount,
  sessionCapturedFortIds = [],
  compact = false,
}: CaptainsLogPanelProps) {
  const [filter, setFilter] = useState<LogFilter>('all');
  const [highlightedIslandId, setHighlightedIslandId] = useState<string | null>(null);

  const discoveredSet = useMemo(
    () => new Set(profile.discoveredIslandIds),
    [profile.discoveredIslandIds],
  );
  const conqueredSet = useMemo(
    () => new Set([...profile.conqueredFortIds, ...sessionCapturedFortIds]),
    [profile.conqueredFortIds, sessionCapturedFortIds],
  );

  const filteredHistory = useMemo(() => {
    if (filter === 'all') return profile.conquestHistory;
    return profile.conquestHistory.filter((entry) => entry.kind === filter);
  }, [profile.conquestHistory, filter]);

  const totalFortsCount = ARCHIPELAGO_ISLANDS.filter((i) => i.hasFort).length;
  const discoveredCount = ARCHIPELAGO_ISLANDS.filter((i) => discoveredSet.has(i.id)).length;
  const conqueredUniqueCount = ARCHIPELAGO_ISLANDS.filter(
    (i) => i.hasFort && conqueredSet.has(i.id),
  ).length;

  const kindLabel = (kind: ConquestEntry['kind']): { text: string; color: string } => {
    if (kind === 'fort') return { text: 'Kale Fethi', color: 'text-[#2EB872]' };
    if (kind === 'boss') return { text: 'Boss Avı', color: 'text-[#D4A847]' };
    return { text: 'Sefer', color: 'text-[#38BDF8]' };
  };

  return (
    <div className={compact ? 'space-y-3' : 'space-y-4'}>
      {/* 1. Batırılan Gemiler & Kariyer Özet Şeridi */}
      <div className="grid grid-cols-3 gap-3 border-b border-[#D4A847]/20 pb-3">
        <div>
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#8FA3B8]">
            <Skull className="h-3.5 w-3.5 text-[#E04F5F]" />
            <span>Batırılan Gemi</span>
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono-tabular text-xl font-extrabold text-[#F3E7CC]">
              {profile.totalSunk.toLocaleString('tr-TR')}
            </span>
            {sessionSunkCount !== undefined && sessionSunkCount > 0 && (
              <span className="font-mono-tabular text-[11px] font-semibold text-[#D4A847]">
                Bu sefer: {sessionSunkCount}
              </span>
            )}
          </div>
          <div className="mt-0.5 text-[10px] font-mono-tabular text-[#8FA3B8]">
            Şalupa {profile.sunkByClass.sloop} · Fırkateyn {profile.sunkByClass.frigate} · Boss{' '}
            {profile.sunkByClass.boss}
          </div>
        </div>

        <div className="border-l border-[#D4A847]/15 pl-3">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#8FA3B8]">
            <Compass className="h-3.5 w-3.5 text-[#38BDF8]" />
            <span>Keşfedilen Ada</span>
          </div>
          <div className="mt-1 font-mono-tabular text-xl font-extrabold text-[#F3E7CC]">
            {discoveredCount}
            <span className="text-sm font-semibold text-[#8FA3B8]">
              /{ARCHIPELAGO_ISLANDS.length}
            </span>
          </div>
          <div className="mt-0.5 text-[10px] text-[#8FA3B8]">
            {discoveredCount === ARCHIPELAGO_ISLANDS.length
              ? 'Tüm takımada haritalandı'
              : 'Adalara yaklaşarak haritala'}
          </div>
        </div>

        <div className="border-l border-[#D4A847]/15 pl-3">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#8FA3B8]">
            <Flag className="h-3.5 w-3.5 text-[#2EB872]" />
            <span>Kale Fetihleri</span>
          </div>
          <div className="mt-1 font-mono-tabular text-xl font-extrabold text-[#2EB872]">
            {conqueredUniqueCount}
            <span className="text-sm font-semibold text-[#8FA3B8]">/{totalFortsCount}</span>
          </div>
          <div className="mt-0.5 text-[10px] font-mono-tabular text-[#8FA3B8]">
            Toplam {profile.totalFortsCaptured} fetih · {profile.bossesDefeated} boss
          </div>
        </div>
      </div>

      {/* 2. Pusula Temalı Takımada Mini-Haritası & Keşif Kaydı */}
      <div>
        <div className="mb-2 flex items-center justify-between text-xs">
          <span className="font-display font-bold tracking-wide text-[#D4A847]">
            Takımada Haritası ve Keşif Kaydı
          </span>
          <span className="font-mono-tabular text-[11px] text-[#8FA3B8]">
            {discoveredCount}/{ARCHIPELAGO_ISLANDS.length} Ada · {conqueredUniqueCount}/
            {totalFortsCount} Kale
          </span>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
          <div className={compact ? 'shrink-0 sm:w-[196px]' : 'shrink-0 sm:w-[232px]'}>
            <ArchipelagoMiniMap
              discoveredIds={discoveredSet}
              conqueredFortIds={conqueredSet}
              highlightedIslandId={highlightedIslandId}
              onHighlightIsland={setHighlightedIslandId}
              compact={compact}
            />
          </div>

          <div className="min-w-0 flex-1 space-y-2">
            {ARCHIPELAGO_ISLANDS.map((isl) => {
              const isDiscovered = discoveredSet.has(isl.id);
              const isConquered = isl.hasFort && conqueredSet.has(isl.id);
              const isHighlighted = highlightedIslandId === isl.id;
              const bearing = getQuadrantLabel(isl.x, isl.z);

              return (
                <div
                  key={isl.id}
                  onMouseEnter={() => setHighlightedIslandId(isl.id)}
                  onMouseLeave={() => setHighlightedIslandId(null)}
                  className={`flex items-start justify-between gap-2 rounded-xl border px-3 py-2 transition-colors ${
                    isHighlighted
                      ? 'border-[#F3E7CC]/70 bg-[#142233]'
                      : isDiscovered
                        ? 'border-[#D4A847]/30 bg-[#0D1724]'
                        : 'border-[#8FA3B8]/15 bg-[#09111B]/70'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <MapPin
                        className={`h-3.5 w-3.5 shrink-0 ${
                          isConquered
                            ? 'text-[#2EB872]'
                            : isDiscovered
                              ? 'text-[#D4A847]'
                              : 'text-[#8FA3B8]/50'
                        }`}
                      />
                      <span
                        className={`truncate text-xs font-bold ${
                          isDiscovered ? 'font-display text-[#F3E7CC]' : 'text-[#8FA3B8]'
                        }`}
                      >
                        {isDiscovered ? isl.name : 'Keşfedilmemiş Ada'}
                      </span>
                    </div>
                    <div className="mt-0.5 pl-5 text-[11px] text-[#8FA3B8]">
                      {isDiscovered ? (
                        <>
                          <span>{bearing}</span>
                          <span className="mx-1.5" aria-hidden="true">
                            ·
                          </span>
                          <span className="text-[#D4A847]/90">{isl.bonusLabel}</span>
                        </>
                      ) : (
                        <span>{bearing} yönünde · Siste gizli</span>
                      )}
                    </div>
                  </div>

                  <div className="shrink-0 text-right text-[10px] font-semibold whitespace-nowrap">
                    {!isDiscovered ? (
                      <span className="text-[#8FA3B8]/70">Haritasız</span>
                    ) : isl.hasFort ? (
                      isConquered ? (
                        <span className="text-[#2EB872]">Fethedildi</span>
                      ) : (
                        <span className="text-[#E04F5F]">Düşman Kalesi</span>
                      )
                    ) : (
                      <span className="text-[#38BDF8]">Doğal Koy</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* 3. Geçmiş Fetihler Kronolojisi */}
      <div>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <span className="font-display text-xs font-bold tracking-wide text-[#D4A847]">
            Geçmiş Fetihler
          </span>
          <div className="flex items-center gap-1 rounded-lg border border-[#D4A847]/20 bg-[#09111B] p-0.5 text-[11px]">
            {(
              [
                { id: 'all', label: 'Tümü' },
                { id: 'fort', label: 'Kaleler' },
                { id: 'boss', label: 'Bosslar' },
                { id: 'voyage', label: 'Seferler' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`rounded-md px-2 py-0.5 font-semibold whitespace-nowrap transition-colors ${
                  filter === tab.id
                    ? 'bg-[#D4A847] text-[#07111C]'
                    : 'text-[#8FA3B8] hover:text-[#F3E7CC]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div
          className={`overflow-y-auto rounded-xl border border-[#D4A847]/20 bg-[#09111B]/80 ${
            compact ? 'max-h-32' : 'max-h-48'
          }`}
        >
          {filteredHistory.length === 0 ? (
            <div className="px-4 py-6 text-center text-xs text-[#8FA3B8]">
              {profile.conquestHistory.length === 0
                ? 'Henüz kayıtlı bir fetih yok. Adalara yelken açıp kaleleri ele geçirdikçe günlüğün dolacak.'
                : 'Bu kategoride henüz kayıt bulunmuyor.'}
            </div>
          ) : (
            <ul className="divide-y divide-[#D4A847]/15">
              {filteredHistory.map((entry) => {
                const badge = kindLabel(entry.kind);
                return (
                  <li
                    key={entry.id}
                    className="flex items-start justify-between gap-3 px-3.5 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className={`font-semibold whitespace-nowrap ${badge.color}`}>
                          {badge.text}
                        </span>
                        <span aria-hidden="true" className="text-[#8FA3B8]/60">
                          ·
                        </span>
                        <span className="truncate font-bold text-[#F3E7CC]">{entry.title}</span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-[#8FA3B8]">
                        <span>{entry.detail}</span>
                        <span className="mx-1.5" aria-hidden="true">
                          ·
                        </span>
                        <span className="text-[#F3E7CC]/75">{entry.shipName}</span>
                      </div>
                    </div>
                    <time className="shrink-0 font-mono-tabular text-[10px] text-[#8FA3B8] whitespace-nowrap">
                      {formatLogDate(entry.timestamp)}
                    </time>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
