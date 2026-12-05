import {
  ARCHIPELAGO_ISLANDS,
  AudioSettings,
  CAPTAIN_RANKS,
  CaptainProfile,
  CaptainRank,
  ConquestEntry,
  SHIP_CLASSES,
  ShipClassConfig,
  ShipClassId,
  UpgradeKey,
  UpgradeLevels,
} from './types';

const STORAGE_KEY = 'korsan_takimada_profile_v1';
const AUDIO_STORAGE_KEY = 'korsan_takimada_audio_v1';
const VALID_ISLAND_IDS = new Set(ARCHIPELAGO_ISLANDS.map((i) => i.id));

export const DEFAULT_AUDIO_SETTINGS: AudioSettings = {
  enabled: true,
  masterVolume: 0.8,
  windVolume: 0.75,
  woodCreakVolume: 0.82,
  cannonVolume: 0.85,
  seagullVolume: 0.72,
};

const DEFAULT_PROFILE: CaptainProfile = {
  version: 2,
  totalXp: 0,
  treasuryGold: 120,
  unlockedShips: ['sloop'],
  selectedShipId: 'sloop',
  bestScore: 0,
  totalSunk: 0,
  sunkByClass: { sloop: 0, frigate: 0, boss: 0 },
  totalFortsCaptured: 0,
  bossesDefeated: 0,
  voyagesCompleted: 0,
  discoveredIslandIds: [],
  conqueredFortIds: [],
  conquestHistory: [],
};

export function loadCaptainProfile(): CaptainProfile {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const legacyBest = parseInt(localStorage.getItem('pirate_naval_best') || '0', 10) || 0;
      return { ...DEFAULT_PROFILE, bestScore: legacyBest };
    }
    const parsed = JSON.parse(raw) as Partial<CaptainProfile>;
    const unlocked: ShipClassId[] =
      Array.isArray(parsed.unlockedShips) && parsed.unlockedShips.length > 0
        ? parsed.unlockedShips.filter(
            (s): s is ShipClassId => s === 'sloop' || s === 'frigate' || s === 'galleon',
          )
        : ['sloop'];
    if (!unlocked.includes('sloop')) unlocked.unshift('sloop');
    const selected: ShipClassId =
      parsed.selectedShipId && unlocked.includes(parsed.selectedShipId)
        ? parsed.selectedShipId
        : 'sloop';

    const discoveredIslandIds = Array.isArray(parsed.discoveredIslandIds)
      ? Array.from(new Set(parsed.discoveredIslandIds.filter((id) => VALID_ISLAND_IDS.has(id))))
      : [];

    const conqueredFortIds = Array.isArray(parsed.conqueredFortIds)
      ? Array.from(new Set(parsed.conqueredFortIds.filter((id) => VALID_ISLAND_IDS.has(id))))
      : [];

    const conquestHistory: ConquestEntry[] = Array.isArray(parsed.conquestHistory)
      ? parsed.conquestHistory
          .filter(
            (e): e is ConquestEntry =>
              Boolean(e) &&
              typeof e.id === 'string' &&
              typeof e.title === 'string' &&
              (e.kind === 'fort' || e.kind === 'boss' || e.kind === 'voyage'),
          )
          .slice(0, 30)
      : [];

    const totalSunk = Math.max(0, Number(parsed.totalSunk) || 0);
    const bossesDefeated = Math.max(0, Number(parsed.bossesDefeated) || 0);
    const rawByClass = parsed.sunkByClass;
    const sunkByClass =
      rawByClass && typeof rawByClass === 'object'
        ? {
            sloop: Math.max(0, Number(rawByClass.sloop) || 0),
            frigate: Math.max(0, Number(rawByClass.frigate) || 0),
            boss: Math.max(0, Number(rawByClass.boss) || 0),
          }
        : {
            sloop: Math.max(0, totalSunk - bossesDefeated),
            frigate: 0,
            boss: bossesDefeated,
          };

    return {
      version: 2,
      totalXp: Math.max(0, Number(parsed.totalXp) || 0),
      treasuryGold: Math.max(0, Number(parsed.treasuryGold) || 0),
      unlockedShips: unlocked,
      selectedShipId: selected,
      bestScore: Math.max(0, Number(parsed.bestScore) || 0),
      totalSunk,
      sunkByClass,
      totalFortsCaptured: Math.max(0, Number(parsed.totalFortsCaptured) || 0),
      bossesDefeated,
      voyagesCompleted: Math.max(0, Number(parsed.voyagesCompleted) || 0),
      discoveredIslandIds,
      conqueredFortIds,
      conquestHistory,
    };
  } catch {
    return { ...DEFAULT_PROFILE };
  }
}

export function saveCaptainProfile(profile: CaptainProfile): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage quota errors in private browsing
  }
}

export function getRankForXp(xp: number): {
  current: CaptainRank;
  next: CaptainRank | null;
  progressPct: number;
} {
  let current = CAPTAIN_RANKS[0];
  let next: CaptainRank | null = CAPTAIN_RANKS[1] ?? null;

  for (let i = 0; i < CAPTAIN_RANKS.length; i++) {
    if (xp >= CAPTAIN_RANKS[i].minXp) {
      current = CAPTAIN_RANKS[i];
      next = CAPTAIN_RANKS[i + 1] ?? null;
    }
  }

  if (!next) {
    return { current, next: null, progressPct: 100 };
  }
  const span = Math.max(1, next.minXp - current.minXp);
  const progressPct = Math.min(100, Math.max(0, Math.round(((xp - current.minXp) / span) * 100)));
  return { current, next, progressPct };
}

export function getShipClassConfig(id: ShipClassId): ShipClassConfig {
  return SHIP_CLASSES.find((s) => s.id === id) ?? SHIP_CLASSES[0];
}

export const MAX_UPGRADE_LEVEL = 5;

export function getUpgradeCost(key: UpgradeKey, upgrades: UpgradeLevels): number {
  const baseMap: Record<UpgradeKey, number> = {
    damage: 65,
    reload: 75,
    speed: 65,
    armor: 55,
  };
  const lvl = upgrades[key];
  return Math.round(baseMap[key] * Math.pow(1.48, lvl - 1));
}

function clamp01(val: unknown, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(1, Math.max(0, n));
}

export function loadAudioSettings(): AudioSettings {
  try {
    const raw = localStorage.getItem(AUDIO_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_AUDIO_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<AudioSettings>;
    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : DEFAULT_AUDIO_SETTINGS.enabled,
      masterVolume: clamp01(parsed.masterVolume, DEFAULT_AUDIO_SETTINGS.masterVolume),
      windVolume: clamp01(parsed.windVolume, DEFAULT_AUDIO_SETTINGS.windVolume),
      woodCreakVolume: clamp01(parsed.woodCreakVolume, DEFAULT_AUDIO_SETTINGS.woodCreakVolume),
      cannonVolume: clamp01(parsed.cannonVolume, DEFAULT_AUDIO_SETTINGS.cannonVolume),
      seagullVolume: clamp01(parsed.seagullVolume, DEFAULT_AUDIO_SETTINGS.seagullVolume),
    };
  } catch {
    return { ...DEFAULT_AUDIO_SETTINGS };
  }
}

export function saveAudioSettings(settings: AudioSettings): void {
  try {
    localStorage.setItem(AUDIO_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors in private browsing
  }
}
