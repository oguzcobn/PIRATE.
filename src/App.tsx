import { useCallback, useEffect, useRef, useState } from 'react';
import { HarborScreen } from './components/HarborScreen';
import { NauticalHUD } from './components/NauticalHUD';
import { ShipModalTab, ShipyardModal } from './components/ShipyardModal';
import { VoyageSummaryModal } from './components/VoyageSummaryModal';
import { AudioChannelPreview } from './game/audio';
import { PirateGameEngine } from './game/engine';
import {
  getRankForXp,
  getShipClassConfig,
  loadAudioSettings,
  loadCaptainProfile,
  saveAudioSettings,
  saveCaptainProfile,
} from './game/storage';
import {
  AudioSettings,
  BannerAnnouncement,
  CaptainProfile,
  ConquestEntry,
  HudSnapshot,
  ShipClassId,
  UpgradeKey,
  VoyageSummary,
} from './game/types';

const MAX_CONQUEST_HISTORY = 30;

function createLogId(kind: ConquestEntry['kind']): string {
  return `${kind}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function appendConquest(list: ConquestEntry[], entry: ConquestEntry): ConquestEntry[] {
  return [entry, ...list].slice(0, MAX_CONQUEST_HISTORY);
}

const INITIAL_HUD: HudSnapshot = {
  phase: 'harbor',
  weatherIdx: 0,
  waveNum: 1,
  score: 0,
  gold: 60,
  hp: 115,
  maxHp: 115,
  sailLevel: 2,
  speedKnots: 12,
  headingDeg: 180,
  windDeg: 26,
  windBonusPct: 0,
  combo: 0,
  ammoIdx: 0,
  ammoId: 'iron',
  enemiesAlive: 0,
  fortsCaptured: 0,
  totalForts: 3,
  sessionSunkCount: 0,
  sessionCapturedFortIds: [],
  sessionDiscoveredIds: [],
  activeBossName: null,
  activeBossHpPct: 0,
  camMode: 0,
  audioEnabled: false,
  upgrades: { damage: 1, reload: 1, speed: 1, armor: 1 },
  canAffordAnyUpgrade: false,
  portCdRatio: 0,
  stbdCdRatio: 0,
  barrelCdRatio: 0,
  mortarCdRatio: 0,
  braceCdRatio: 0,
  braceActive: false,
  fortBonusText: '',
  activeSeaEvent: null,
  waterLevelPct: 0,
  activeLeaks: 0,
  floodSpeedPenaltyPct: 0,
  pumpCdRatio: 0,
  pumpActive: false,
};

export default function App() {
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const enemyBarsRef = useRef<HTMLDivElement | null>(null);
  const popupLayerRef = useRef<HTMLDivElement | null>(null);
  const vignetteRef = useRef<HTMLDivElement | null>(null);
  const radarCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<PirateGameEngine | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const bannerTimerRef = useRef<number | null>(null);

  const [profile, setProfile] = useState<CaptainProfile>(() => loadCaptainProfile());
  const profileRef = useRef(profile);
  profileRef.current = profile;

  const [audioSettings, setAudioSettings] = useState<AudioSettings>(() => loadAudioSettings());
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [hudCollapsed, setHudCollapsed] = useState(false);
  const [shipModalTab, setShipModalTab] = useState<ShipModalTab>('shipyard');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [banner, setBanner] = useState<BannerAnnouncement | null>(null);
  const [summary, setSummary] = useState<VoyageSummary | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMessage(null), 2600);
  }, []);

  const showBanner = useCallback((next: BannerAnnouncement) => {
    setBanner(next);
    if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
    bannerTimerRef.current = window.setTimeout(() => setBanner(null), 3600);
  }, []);

  // Mount isolated 3D WebGL engine once
  useEffect(() => {
    if (!canvasHostRef.current || !enemyBarsRef.current || !popupLayerRef.current || !vignetteRef.current) {
      return;
    }

    const engine = new PirateGameEngine(
      canvasHostRef.current,
      enemyBarsRef.current,
      popupLayerRef.current,
      vignetteRef.current,
      profileRef.current.selectedShipId,
      {
        onHudUpdate: (snapshot) => setHud(snapshot),
        onBanner: (b) => showBanner(b),
        onToast: (m) => showToast(m),
        onIslandDiscovered: (islandId, islandName) => {
          const prev = profileRef.current;
          if (prev.discoveredIslandIds.includes(islandId)) return;
          const updated: CaptainProfile = {
            ...prev,
            discoveredIslandIds: [...prev.discoveredIslandIds, islandId],
          };
          profileRef.current = updated;
          saveCaptainProfile(updated);
          setProfile(updated);
          showToast(`Yeni Ada Keşfedildi: ${islandName}`);
        },
        onShipSunk: (vesselClass, enemyName, points) => {
          const prev = profileRef.current;
          const shipName = getShipClassConfig(prev.selectedShipId).name;
          const nextHistory =
            vesselClass === 'boss'
              ? appendConquest(prev.conquestHistory, {
                  id: createLogId('boss'),
                  kind: 'boss',
                  title: enemyName,
                  detail: `Efsanevi gemi batırıldı · +${points.toLocaleString('tr-TR')} puan`,
                  shipName,
                  timestamp: Date.now(),
                })
              : prev.conquestHistory;

          const updated: CaptainProfile = {
            ...prev,
            totalSunk: prev.totalSunk + 1,
            sunkByClass: {
              ...prev.sunkByClass,
              [vesselClass]: prev.sunkByClass[vesselClass] + 1,
            },
            bossesDefeated: prev.bossesDefeated + (vesselClass === 'boss' ? 1 : 0),
            conquestHistory: nextHistory,
          };
          profileRef.current = updated;
          saveCaptainProfile(updated);
          setProfile(updated);
        },
        onFortConquered: (islandId, fortName, bonusLabel) => {
          const prev = profileRef.current;
          const shipName = getShipClassConfig(prev.selectedShipId).name;
          const conqueredFortIds = prev.conqueredFortIds.includes(islandId)
            ? prev.conqueredFortIds
            : [...prev.conqueredFortIds, islandId];
          const discoveredIslandIds = prev.discoveredIslandIds.includes(islandId)
            ? prev.discoveredIslandIds
            : [...prev.discoveredIslandIds, islandId];

          const updated: CaptainProfile = {
            ...prev,
            totalFortsCaptured: prev.totalFortsCaptured + 1,
            conqueredFortIds,
            discoveredIslandIds,
            conquestHistory: appendConquest(prev.conquestHistory, {
              id: createLogId('fort'),
              kind: 'fort',
              title: fortName,
              detail: `Kale fethedildi · ${bonusLabel}`,
              shipName,
              timestamp: Date.now(),
            }),
          };
          profileRef.current = updated;
          saveCaptainProfile(updated);
          setProfile(updated);
        },
        onContextLost: (lost) => {
          setWebglError(
            lost ? 'WebGL grafik bağlamı geçici olarak kesildi, yeniden bağlanılıyor...' : null,
          );
        },
        onWebGLUnsupported: () => {
          setWebglError(
            'Korsan Deniz Savaşı oyununu çalıştırmak için WebGL destekli modern bir tarayıcı gerekir.',
          );
        },
        onVoyageEnd: (result) => {
          const prev = profileRef.current;
          const prevRank = getRankForXp(prev.totalXp).current;
          const xpEarned = Math.max(
            45,
            Math.round(
              result.score * 0.14 +
                result.sunkCount * 35 +
                result.fortsCaptured * 180 +
                result.bossesDefeated * 260,
            ),
          );
          const treasuryEarned = Math.max(
            30,
            Math.round(
              result.score * 0.045 +
                result.sunkCount * 16 +
                result.fortsCaptured * 95 +
                result.bossesDefeated * 140,
            ),
          );

          const nextTotalXp = prev.totalXp + xpEarned;
          const nextRank = getRankForXp(nextTotalXp).current;
          const isNewBest = result.score > prev.bestScore;
          const nextVoyageNum = prev.voyagesCompleted + 1;
          const shipName = getShipClassConfig(prev.selectedShipId).name;

          const nextHistory =
            result.score > 0
              ? appendConquest(prev.conquestHistory, {
                  id: createLogId('voyage'),
                  kind: 'voyage',
                  title: `Sefer #${nextVoyageNum} · Dalga ${result.waveNum}`,
                  detail: `${result.score.toLocaleString('tr-TR')} puan · ${result.sunkCount} gemi · ${result.fortsCaptured} kale`,
                  shipName,
                  timestamp: Date.now(),
                })
              : prev.conquestHistory;

          // Sunken ships, forts, and bosses are already tallied live via engine callbacks.
          const updated: CaptainProfile = {
            ...prev,
            totalXp: nextTotalXp,
            treasuryGold: prev.treasuryGold + treasuryEarned,
            bestScore: Math.max(prev.bestScore, result.score),
            voyagesCompleted: nextVoyageNum,
            conquestHistory: nextHistory,
          };
          profileRef.current = updated;
          saveCaptainProfile(updated);
          setProfile(updated);

          setSummary({
            ...result,
            xpEarned,
            treasuryEarned,
            isNewBest,
            rankedUp: nextRank.level > prevRank.level,
            newRankTitle: nextRank.title,
          });
        },
      },
    );

    engineRef.current = engine;

    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
      engine.dispose();
      engineRef.current = null;
    };
  }, [showBanner, showToast]);

  // Attach radar canvas reference whenever HUD mounts
  useEffect(() => {
    engineRef.current?.setRadarCanvas(radarCanvasRef.current);
  }, [hud.phase]);

  // Global H shortcut for Cinema / Collapsible Bottom Dock, L for Captain's Log, Escape for Shipyard
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyH' && hud.phase === 'playing') {
        setHudCollapsed((v) => !v);
      } else if (e.code === 'KeyL') {
        if (hud.phase === 'playing') {
          setShipModalTab('log');
          engineRef.current?.setShipyardOpen(true);
        } else if (hud.phase === 'shipyard') {
          if (shipModalTab === 'log') {
            engineRef.current?.setShipyardOpen(false);
          } else {
            setShipModalTab('log');
          }
        }
      } else if (e.code === 'Escape') {
        if (hud.phase === 'shipyard') {
          engineRef.current?.setShipyardOpen(false);
        } else if (hud.phase === 'playing') {
          setShipModalTab('shipyard');
          engineRef.current?.setShipyardOpen(true);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [hud.phase, shipModalTab]);

  const handleSelectShip = useCallback((id: ShipClassId) => {
    setProfile((prev) => {
      if (!prev.unlockedShips.includes(id)) return prev;
      const next = { ...prev, selectedShipId: id };
      saveCaptainProfile(next);
      return next;
    });
    engineRef.current?.selectShipClass(id);
  }, []);

  const handleUnlockShip = useCallback(
    (id: ShipClassId) => {
      const cfg = getShipClassConfig(id);
      setProfile((prev) => {
        if (prev.unlockedShips.includes(id) || prev.treasuryGold < cfg.cost) return prev;
        const next: CaptainProfile = {
          ...prev,
          treasuryGold: prev.treasuryGold - cfg.cost,
          unlockedShips: [...prev.unlockedShips, id],
          selectedShipId: id,
        };
        saveCaptainProfile(next);
        return next;
      });
      engineRef.current?.selectShipClass(id);
      showToast(`${cfg.name} filona katıldı!`);
    },
    [showToast],
  );

  const handleStartVoyage = useCallback(() => {
    setSummary(null);
    setHudCollapsed(false);
    engineRef.current?.startVoyage();
  }, []);

  const handleReturnHarbor = useCallback(() => {
    setSummary(null);
    engineRef.current?.returnToHarbor();
  }, []);

  const handleAudioSettingsChange = useCallback((next: AudioSettings) => {
    setAudioSettings(next);
    saveAudioSettings(next);
    engineRef.current?.applyAudioSettings(next, true);
  }, []);

  const handleToggleAudio = useCallback(() => {
    setAudioSettings((prev) => {
      const next: AudioSettings = { ...prev, enabled: !prev.enabled };
      saveAudioSettings(next);
      engineRef.current?.applyAudioSettings(next, true);
      return next;
    });
  }, []);

  const handlePreviewAudio = useCallback((channel: AudioChannelPreview) => {
    engineRef.current?.previewAudioChannel(channel);
  }, []);

  const rankTitle = getRankForXp(profile.totalXp).current.title;

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#07111C]">
      {/* Dedicated Isolated WebGL Canvas Host */}
      <div
        ref={canvasHostRef}
        className="fixed inset-0 h-full w-full cursor-crosshair touch-none"
      />

      {/* World-Projected Enemy & Fort HP Bars + Damage Popups + Impact Vignette */}
      <div ref={enemyBarsRef} className="pointer-events-none fixed inset-0 z-10 overflow-hidden" />
      <div ref={popupLayerRef} className="pointer-events-none fixed inset-0 z-30 overflow-hidden" />
      <div
        ref={vignetteRef}
        className="pointer-events-none fixed inset-0 z-15 opacity-0 transition-opacity duration-200"
      />

      {/* WebGL Fallback / Context Lost Notice */}
      {webglError && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#07111C]/95 p-6 text-center">
          <div className="nautical-panel max-w-md rounded-2xl p-6">
            <h1 className="font-display text-xl font-bold text-[#D4A847]">3B Grafik Uyarısı</h1>
            <p className="mt-2 text-sm text-[#F3E7CC]/85">{webglError}</p>
          </div>
        </div>
      )}

      {/* Harbor / Title Screen */}
      {hud.phase === 'harbor' && (
        <HarborScreen
          profile={profile}
          weatherIdx={hud.weatherIdx}
          audioSettings={audioSettings}
          onSelectShip={handleSelectShip}
          onUnlockShip={handleUnlockShip}
          onSelectWeather={(idx) => engineRef.current?.applyWeather(idx)}
          onAudioSettingsChange={handleAudioSettingsChange}
          onPreviewAudio={handlePreviewAudio}
          onStartVoyage={handleStartVoyage}
        />
      )}

      {/* Active Voyage Brass Nautical HUD */}
      {(hud.phase === 'playing' || hud.phase === 'shipyard') && (
        <NauticalHUD
          hud={hud}
          rankTitle={rankTitle}
          hudCollapsed={hudCollapsed}
          toastMessage={toastMessage}
          banner={banner}
          radarCanvasRef={radarCanvasRef}
          onToggleCollapse={() => setHudCollapsed((v) => !v)}
          onCycleWeather={() => engineRef.current?.applyWeather(hud.weatherIdx + 1)}
          onToggleCamera={() => engineRef.current?.toggleCameraMode()}
          onToggleAudio={handleToggleAudio}
          onOpenShipyard={() => {
            setShipModalTab('shipyard');
            engineRef.current?.setShipyardOpen(true);
          }}
          onOpenCaptainsLog={() => {
            setShipModalTab('log');
            engineRef.current?.setShipyardOpen(true);
          }}
          onOpenSettings={() => {
            setShipModalTab('settings');
            engineRef.current?.setShipyardOpen(true);
          }}
          onSteer={(dir, active) => engineRef.current?.setSteering(dir, active)}
          onCycleSail={() => engineRef.current?.cycleSail()}
          onSelectAmmo={(idx) => engineRef.current?.selectAmmo(idx)}
          onFirePort={() => engineRef.current?.firePort()}
          onFireStarboard={() => engineRef.current?.fireStarboard()}
          onFireSmart={() => engineRef.current?.fireSmart()}
          onDropBarrel={() => engineRef.current?.dropPowderBarrel()}
          onTriggerMortar={() => engineRef.current?.triggerMortar()}
          onTriggerBrace={() => engineRef.current?.triggerBrace()}
          onTriggerBilgePump={() => engineRef.current?.triggerBilgePump()}
        />
      )}

      {/* Ship Deck Modal: Shipyard Upgrades, Captain's Log & Sound Control Settings */}
      {hud.phase === 'shipyard' && (
        <ShipyardModal
          activeTab={shipModalTab}
          gold={hud.gold}
          upgrades={hud.upgrades}
          profile={profile}
          audioSettings={audioSettings}
          sessionSunkCount={hud.sessionSunkCount}
          sessionCapturedFortIds={hud.sessionCapturedFortIds}
          onTabChange={setShipModalTab}
          onBuy={(key: UpgradeKey) => {
            engineRef.current?.buyUpgrade(key);
          }}
          onAudioSettingsChange={handleAudioSettingsChange}
          onPreviewAudio={handlePreviewAudio}
          onClose={() => engineRef.current?.setShipyardOpen(false)}
        />
      )}

      {/* Voyage Summary / Game Over Modal */}
      {hud.phase === 'gameover' && summary && (
        <VoyageSummaryModal
          summary={summary}
          onRestart={handleStartVoyage}
          onReturnHarbor={handleReturnHarbor}
        />
      )}
    </main>
  );
}
