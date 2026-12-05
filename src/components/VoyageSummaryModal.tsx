import { Award, RotateCcw, Ship } from 'lucide-react';
import { VoyageSummary } from '../game/types';

interface VoyageSummaryModalProps {
  summary: VoyageSummary;
  onRestart: () => void;
  onReturnHarbor: () => void;
}

export function VoyageSummaryModal({
  summary,
  onRestart,
  onReturnHarbor,
}: VoyageSummaryModalProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Sefer Özeti"
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#07111C]/82 p-4"
    >
      <div className="nautical-panel w-full max-w-md rounded-2xl p-6 text-center">
        <p className="text-xs font-bold tracking-[0.2em] text-[#E04F5F] uppercase">
          Geminiz Derin Sulara Gömüldü
        </p>
        <h2 className="font-display mt-1.5 text-2xl font-bold text-[#F3E7CC]">Sefer Özeti</h2>

        {summary.isNewBest && (
          <p className="mt-1 text-xs font-semibold text-[#D4A847]">Yeni Kişisel Skor Rekoru</p>
        )}

        <div className="mt-5 grid grid-cols-2 gap-3 border-y border-[#D4A847]/20 py-4 sm:grid-cols-4">
          <div>
            <div className="text-[11px] text-[#8FA3B8]">Puan</div>
            <div className="font-mono-tabular mt-0.5 text-base font-extrabold text-[#F3E7CC]">
              {summary.score.toLocaleString('tr-TR')}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[#8FA3B8]">Batırılan</div>
            <div className="font-mono-tabular mt-0.5 text-base font-extrabold text-[#E04F5F]">
              {summary.sunkCount}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[#8FA3B8]">Kaleler</div>
            <div className="font-mono-tabular mt-0.5 text-base font-extrabold text-[#2EB872]">
              {summary.fortsCaptured}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[#8FA3B8]">Boss</div>
            <div className="font-mono-tabular mt-0.5 text-base font-extrabold text-[#D4A847]">
              {summary.bossesDefeated}
            </div>
          </div>
        </div>

        <div className="mt-4 flex flex-col gap-1.5 text-xs text-[#8FA3B8]">
          <div className="flex items-center justify-between">
            <span>Kazanılan Kaptan Deneyimi</span>
            <strong className="font-mono-tabular text-[#F3E7CC]">+{summary.xpEarned} XP</strong>
          </div>
          <div className="flex items-center justify-between">
            <span>Kalıcı Hazineye Eklenen</span>
            <strong className="font-mono-tabular text-[#D4A847]">
              +{summary.treasuryEarned} Altın
            </strong>
          </div>
          {summary.rankedUp && (
            <div className="mt-2 flex items-center justify-center gap-2 rounded-lg border border-[#2EB872]/45 bg-[#0D1E1A] px-3 py-2 font-semibold text-[#2EB872]">
              <Award className="h-4 w-4" />
              <span>Yeni Rütbe: {summary.newRankTitle}</span>
            </div>
          )}
        </div>

        <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <button
            type="button"
            onClick={onReturnHarbor}
            className="flex h-11 items-center justify-center gap-2 rounded-xl border border-[#D4A847]/45 bg-[#111B27] text-xs font-bold text-[#F3E7CC] transition-colors hover:border-[#D4A847]"
          >
            <Ship className="h-4 w-4 text-[#D4A847]" />
            <span>Limana Dön</span>
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="flex h-11 items-center justify-center gap-2 rounded-xl bg-[#D4A847] text-xs font-extrabold text-[#07111C] transition-transform hover:brightness-110 active:scale-[0.98]"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Yeniden Yelken Aç</span>
          </button>
        </div>
      </div>
    </div>
  );
}
