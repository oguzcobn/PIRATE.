export type ShipClassId = 'sloop' | 'frigate' | 'galleon';
export type AmmoId = 'iron' | 'chain' | 'fire';
export type UpgradeKey = 'damage' | 'reload' | 'speed' | 'armor';
export type GamePhase = 'harbor' | 'playing' | 'shipyard' | 'gameover';
export type BossTypeId = 'san_mateo' | 'flying_wraith' | 'leviathan';
export type SeaEventKind = 'whirlpool' | 'dense_fog' | 'squall_current';

export interface ActiveSeaEvent {
  kind: SeaEventKind;
  title: string;
  warningText: string;
  remainingSec: number;
  durationSec: number;
  inDangerZone: boolean;
}

export interface AudioSettings {
  enabled: boolean;
  masterVolume: number;
  windVolume: number;
  woodCreakVolume: number;
  cannonVolume: number;
  seagullVolume: number;
}

export interface ShipClassConfig {
  id: ShipClassId;
  name: string;
  vesselTitle: string;
  subtitle: string;
  cost: number;
  scale: number;
  masts: 1 | 2 | 3;
  baseHp: number;
  baseSpeed: number;
  turnMult: number;
  baseDamage: number;
  baseVolley: number;
  hullColor: number;
  trimColor: number;
  sailColor: number;
  flagColor: number;
}

export const SHIP_CLASSES: ShipClassConfig[] = [
  {
    id: 'sloop',
    name: 'Rüzgar Oku',
    vesselTitle: 'Korsan Şalupası',
    subtitle: 'Yüksek hız ve kıvrak dümen',
    cost: 0,
    scale: 0.96,
    masts: 2,
    baseHp: 115,
    baseSpeed: 14.4,
    turnMult: 1.08,
    baseDamage: 24,
    baseVolley: 3,
    hullColor: 0x4b2c17,
    trimColor: 0x9b6637,
    sailColor: 0xf7eedc,
    flagColor: 0x111827,
  },
  {
    id: 'frigate',
    name: 'Kara Şahin',
    vesselTitle: 'Savaş Fırkateyni',
    subtitle: 'Dengeli ateş gücü ve sağlam gövde',
    cost: 420,
    scale: 1.1,
    masts: 2,
    baseHp: 160,
    baseSpeed: 13.0,
    turnMult: 0.96,
    baseDamage: 30,
    baseVolley: 4,
    hullColor: 0x2c1f1a,
    trimColor: 0xc89b3c,
    sailColor: 0xebe0c8,
    flagColor: 0x7f1d1d,
  },
  {
    id: 'galleon',
    name: 'Altın Ejder',
    vesselTitle: 'Ağır Kalyon',
    subtitle: 'Üç direkli yıkıcı borda ve ağır zırh',
    cost: 980,
    scale: 1.24,
    masts: 3,
    baseHp: 225,
    baseSpeed: 11.6,
    turnMult: 0.85,
    baseDamage: 36,
    baseVolley: 5,
    hullColor: 0x3a1c14,
    trimColor: 0xd4a847,
    sailColor: 0xf5e6c4,
    flagColor: 0x0f172a,
  },
];

export interface WeatherPreset {
  id: number;
  name: string;
  wind: number;
  elev: number;
  azim: number;
  clouds: number;
  deep: [number, number, number];
  shallow: [number, number, number];
  isStorm: boolean;
}

export const WEATHER_PRESETS: WeatherPreset[] = [
  {
    id: 0,
    name: 'Karayip Güneşi',
    wind: 16,
    elev: 38,
    azim: 185,
    clouds: 26,
    deep: [0.01, 0.09, 0.21],
    shallow: [0.02, 0.42, 0.50],
    isStorm: false,
  },
  {
    id: 1,
    name: 'Kızıl Gün Batımı',
    wind: 20,
    elev: 7,
    azim: 208,
    clouds: 46,
    deep: [0.018, 0.05, 0.14],
    shallow: [0.06, 0.23, 0.31],
    isStorm: false,
  },
  {
    id: 2,
    name: 'Fırtına Savaşı',
    wind: 38,
    elev: 14,
    azim: 158,
    clouds: 90,
    deep: [0.01, 0.036, 0.068],
    shallow: [0.035, 0.13, 0.165],
    isStorm: true,
  },
];

export interface AmmoConfig {
  id: AmmoId;
  label: string;
  shortDesc: string;
  keyHint: string;
}

export const AMMO_CONFIGS: AmmoConfig[] = [
  { id: 'iron', label: 'Demir', shortDesc: 'Yüksek gövde hasarı', keyHint: '1' },
  { id: 'chain', label: 'Zincir', shortDesc: 'Yelkenleri parçalar ve yavaşlatır', keyHint: '2' },
  { id: 'fire', label: 'Alevli', shortDesc: 'Gövdeyi tutuşturur', keyHint: '3' },
];

export interface IslandBlueprint {
  id: string;
  name: string;
  x: number;
  z: number;
  radius: number;
  cliffHeight: number;
  hasFort: boolean;
  fortMaxHp: number;
  hasLighthouse: boolean;
  volcanic: boolean;
  palmCount: number;
  bonusLabel: string;
  bonusType: 'repair' | 'reload' | 'firepower' | 'treasure';
}

export const ARCHIPELAGO_ISLANDS: IslandBlueprint[] = [
  {
    id: 'redrock',
    name: 'Kızıl Kaya Kalesi',
    x: -102,
    z: -86,
    radius: 26,
    cliffHeight: 10.5,
    hasFort: true,
    fortMaxHp: 280,
    hasLighthouse: false,
    volcanic: false,
    palmCount: 6,
    bonusLabel: 'Onarım Limanı',
    bonusType: 'repair',
  },
  {
    id: 'emerald',
    name: 'Zümrüt Koyu Feneri',
    x: 124,
    z: -108,
    radius: 24,
    cliffHeight: 8.5,
    hasFort: true,
    fortMaxHp: 340,
    hasLighthouse: true,
    volcanic: false,
    palmCount: 9,
    bonusLabel: '+%15 Doldurma',
    bonusType: 'reload',
  },
  {
    id: 'skull',
    name: 'Kafatası Resifi Hisarı',
    x: 98,
    z: 118,
    radius: 28,
    cliffHeight: 13.0,
    hasFort: true,
    fortMaxHp: 440,
    hasLighthouse: false,
    volcanic: true,
    palmCount: 4,
    bonusLabel: '+%15 Top Gücü',
    bonusType: 'firepower',
  },
  {
    id: 'merchant',
    name: 'Tüccar Kayalıkları',
    x: -124,
    z: 96,
    radius: 21,
    cliffHeight: 7.0,
    hasFort: false,
    fortMaxHp: 0,
    hasLighthouse: false,
    volcanic: false,
    palmCount: 8,
    bonusLabel: 'Hazine Koyu',
    bonusType: 'treasure',
  },
];

export interface CaptainRank {
  level: number;
  title: string;
  minXp: number;
}

export const CAPTAIN_RANKS: CaptainRank[] = [
  { level: 1, title: 'Miço', minXp: 0 },
  { level: 2, title: 'Korsan', minXp: 350 },
  { level: 3, title: 'Reis', minXp: 950 },
  { level: 4, title: 'Kaptan', minXp: 1900 },
  { level: 5, title: 'Filo Amirali', minXp: 3400 },
  { level: 6, title: 'Okyanus Efsanesi', minXp: 5500 },
];

export interface SunkByClass {
  sloop: number;
  frigate: number;
  boss: number;
}

export interface ConquestEntry {
  id: string;
  kind: 'fort' | 'boss' | 'voyage';
  title: string;
  detail: string;
  shipName: string;
  timestamp: number;
}

export interface CaptainProfile {
  version: number;
  totalXp: number;
  treasuryGold: number;
  unlockedShips: ShipClassId[];
  selectedShipId: ShipClassId;
  bestScore: number;
  totalSunk: number;
  sunkByClass: SunkByClass;
  totalFortsCaptured: number;
  bossesDefeated: number;
  voyagesCompleted: number;
  discoveredIslandIds: string[];
  conqueredFortIds: string[];
  conquestHistory: ConquestEntry[];
}

export interface UpgradeLevels {
  damage: number;
  reload: number;
  speed: number;
  armor: number;
}

export interface BannerAnnouncement {
  id: number;
  subtitle: string;
  title: string;
  tone: 'gold' | 'crimson' | 'emerald';
}

export interface VoyageSummary {
  score: number;
  sunkCount: number;
  waveNum: number;
  fortsCaptured: number;
  bossesDefeated: number;
  xpEarned: number;
  treasuryEarned: number;
  isNewBest: boolean;
  rankedUp: boolean;
  newRankTitle: string;
}

export interface HudSnapshot {
  phase: GamePhase;
  weatherIdx: number;
  waveNum: number;
  score: number;
  gold: number;
  hp: number;
  maxHp: number;
  sailLevel: 0 | 1 | 2;
  speedKnots: number;
  headingDeg: number;
  windDeg: number;
  windBonusPct: number;
  combo: number;
  ammoIdx: number;
  ammoId: AmmoId;
  enemiesAlive: number;
  fortsCaptured: number;
  totalForts: number;
  sessionSunkCount: number;
  sessionCapturedFortIds: string[];
  sessionDiscoveredIds: string[];
  activeBossName: string | null;
  activeBossHpPct: number;
  camMode: 0 | 1;
  audioEnabled: boolean;
  upgrades: UpgradeLevels;
  canAffordAnyUpgrade: boolean;
  portCdRatio: number;
  stbdCdRatio: number;
  barrelCdRatio: number;
  mortarCdRatio: number;
  braceCdRatio: number;
  braceActive: boolean;
  fortBonusText: string;
  activeSeaEvent: ActiveSeaEvent | null;
  waterLevelPct: number;
  activeLeaks: number;
  floodSpeedPenaltyPct: number;
  pumpCdRatio: number;
  pumpActive: boolean;
}
