import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { AudioChannelPreview, NavalAudioEngine } from './audio';
import { createOceanAndSky, OceanSystem } from './oceanShader';
import { createDetailedWarship, WarshipVisual } from './shipBuilder';
import { getShipClassConfig, getUpgradeCost, loadAudioSettings, MAX_UPGRADE_LEVEL } from './storage';
import { createProceduralTexturePack, ProceduralTexturePack } from './textures';
import {
  AMMO_CONFIGS,
  ARCHIPELAGO_ISLANDS,
  AudioSettings,
  BannerAnnouncement,
  BossTypeId,
  GamePhase,
  HudSnapshot,
  SeaEventKind,
  ShipClassId,
  UpgradeKey,
  UpgradeLevels,
  WEATHER_PRESETS,
} from './types';
import {
  buildArchipelago,
  createSeagullFlock,
  createStormAtmosphere,
  IslandFortRuntime,
  SeagullFlock,
  StormAtmosphere,
} from './worldBuilder';

interface EnemyShip {
  name: string;
  vesselClass: 'sloop' | 'frigate' | 'boss';
  bossType?: BossTypeId;
  scale: number;
  hp: number;
  maxHp: number;
  speed: number;
  dmg: number;
  gold: number;
  pts: number;
  volley: number;
  firesFireAmmo: boolean;
  hasMortar: boolean;
  visual: WarshipVisual;
  barEl: HTMLDivElement;
  x: number;
  z: number;
  heading: number;
  fireCd: number;
  mortarCd: number;
  orbitDir: number;
  slowTimer: number;
  burnTimer: number;
  sinking: boolean;
  sinkProgress: number;
}

interface Cannonball {
  mesh: THREE.Mesh;
  isPlayer: boolean;
  isMortar?: boolean;
  ammo: 'iron' | 'chain' | 'fire';
  dmg: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
}

interface LootCrate {
  mesh: THREE.Mesh;
  x: number;
  z: number;
  gold: number;
  heal: number;
  age: number;
}

interface PowderBarrel {
  mesh: THREE.Mesh;
  x: number;
  z: number;
  age: number;
}

interface WreckPlank {
  mesh: THREE.Mesh;
  x: number;
  z: number;
  age: number;
}

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onBanner: (banner: BannerAnnouncement) => void;
  onToast: (message: string) => void;
  onIslandDiscovered: (islandId: string, islandName: string) => void;
  onShipSunk: (vesselClass: 'sloop' | 'frigate' | 'boss', enemyName: string, points: number) => void;
  onFortConquered: (islandId: string, fortName: string, bonusLabel: string) => void;
  onVoyageEnd: (result: {
    score: number;
    sunkCount: number;
    waveNum: number;
    fortsCaptured: number;
    bossesDefeated: number;
  }) => void;
  onContextLost: (lost: boolean) => void;
  onWebGLUnsupported: () => void;
}

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class PirateGameEngine {
  private container: HTMLElement;
  private enemyBarsLayer: HTMLElement;
  private popupLayer: HTMLElement;
  private vignetteEl: HTMLElement;
  private radarCanvas: HTMLCanvasElement | null = null;
  private callbacks: EngineCallbacks;

  private isMobile = window.innerWidth < 768;
  private isSoftwareGl = false;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private dirLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private envTex: THREE.Texture | null = null;

  private textures!: ProceduralTexturePack;
  private ocean!: OceanSystem;
  private audio = new NavalAudioEngine();
  private islands: IslandFortRuntime[] = [];
  private palmCrowns: THREE.Object3D[] = [];
  private seagulls!: SeagullFlock;
  private storm!: StormAtmosphere;

  private playerShipId: ShipClassId = 'sloop';
  private playerVisual!: WarshipVisual;
  private muzzleFlashLight!: THREE.PointLight;

  private phase: GamePhase = 'harbor';
  private weatherIdx = 0;
  private waveNum = 1;
  private score = 0;
  private gold = 60;
  private sunkCount = 0;
  private bossesDefeated = 0;
  private bossRotationIdx = 0;
  private allFortsBonusClaimed = false;
  private ammoIdx = 0;
  private combo = 0;
  private comboTimer = 0;
  private windAngle = 0.45;
  private simTime = 0;
  private cameraShake = 0;
  private camMode: 0 | 1 = 0;
  private bannerSeq = 0;
  private seagullCallTimer = 6.5;
  private woodCreakTimer = 4.2;
  private lastAudioSync = 0;
  private coveLootTimer = 14;
  private upgrades: UpgradeLevels = { damage: 1, reload: 1, speed: 1, armor: 1 };
  private sessionDiscoveredIds = new Set<string>();

  // Dynamic Sea Events (Whirlpool, Dense Fog, Riptide Current)
  private seaEvent: {
    active: boolean;
    kind: SeaEventKind;
    title: string;
    warningText: string;
    timer: number;
    duration: number;
    intensity: number;
    x: number;
    z: number;
    radius: number;
    currentAngle: number;
    inDangerZone: boolean;
    vortexRoll: number;
    coreDmgWarnCd: number;
  } = {
    active: false,
    kind: 'whirlpool',
    title: '',
    warningText: '',
    timer: 0,
    duration: 24,
    intensity: 0,
    x: 0,
    z: 0,
    radius: 50,
    currentAngle: 0,
    inDangerZone: false,
    vortexRoll: 0,
    coreDmgWarnCd: 0,
  };
  private nextSeaEventTimer = 18;
  private lastSeaEventKind: SeaEventKind | null = null;
  private sceneFog = new THREE.FogExp2(0x7c93a6, 0.0001);
  private whirlpoolGeo!: THREE.CircleGeometry;
  private whirlpoolMat!: THREE.ShaderMaterial;
  private whirlpoolMesh!: THREE.Mesh;

  private player = {
    x: 0,
    z: 36,
    heading: Math.PI,
    turnRate: 0,
    sailLevel: 2 as 0 | 1 | 2,
    speed: 10,
    hp: 115,
    maxHp: 115,
    portCooldown: 0,
    stbdCooldown: 0,
    maxPortCd: 2.0,
    barrelCd: 0,
    braceTimer: 0,
    braceCd: 0,
    ramCd: 0,
    mortarCd: 0,
    maxMortarCd: 8.5,
    waterLevel: 0,
    activeLeaks: 0,
    pumpTimer: 0,
    pumpCd: 0,
    floodWarnCd: 0,
    criticalFloodCd: 0,
    wakeHead: 0,
    lastWake: -10,
  };

  private camCtrl = {
    yaw: 0.42,
    pitch: 0.28,
    dist: 54,
    targetYaw: 0.42,
    targetPitch: 0.28,
    targetDist: 54,
    targetPos: new THREE.Vector3(),
    isDragging: false,
    lastX: 0,
    lastY: 0,
    downX: 0,
    downY: 0,
  };

  private keys = { left: false, right: false };

  private enemies: EnemyShip[] = [];
  private cannonballs: Cannonball[] = [];
  private loots: LootCrate[] = [];
  private barrels: PowderBarrel[] = [];
  private wrecks: WreckPlank[] = [];

  // Shared geometries & materials
  private ballGeo = new THREE.SphereGeometry(0.44, 7, 7);
  private playerBallMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  private chainBallMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  private fireBallMat = new THREE.MeshBasicMaterial({ color: 0xff5a1f });
  private enemyBallMat = new THREE.MeshBasicMaterial({ color: 0xfb7185 });
  private lootGeo = new THREE.BoxGeometry(2.2, 1.55, 1.55);
  private lootMat = new THREE.MeshStandardMaterial({
    color: 0xd4a847,
    roughness: 0.3,
    metalness: 0.72,
    emissive: 0x6b450a,
  });
  private barrelGeo = new THREE.CylinderGeometry(0.95, 0.95, 1.85, 8);
  private barrelMat = new THREE.MeshStandardMaterial({
    color: 0xb91c1c,
    roughness: 0.5,
    emissive: 0x450a0a,
  });
  private plankGeo = new THREE.BoxGeometry(3.6, 0.3, 0.9);
  private plankMat = new THREE.MeshStandardMaterial({ color: 0x7c502b, roughness: 0.8 });

  private mortarRingMat = new THREE.MeshBasicMaterial({
    color: 0xe04f5f,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  private mortarRing!: THREE.Mesh;
  private mortarTarget = { active: false, x: 0, z: 0, timer: 0 };

  // Zero-GC particle pool
  private pCount = 340;
  private pPos!: Float32Array;
  private pCol!: Float32Array;
  private pVel!: Float32Array;
  private pLife!: Float32Array;
  private pGrav!: Float32Array;
  private pGeo!: THREE.BufferGeometry;
  private pMat!: THREE.PointsMaterial;
  private pHead = 0;

  // Reusable math helpers (Zero-GC loop)
  private _v3 = new THREE.Vector3();
  private _v3b = new THREE.Vector3();
  private _v3c = new THREE.Vector3();
  private _euler = new THREE.Euler(0, 0, 0, 'YXZ');
  private _quat = new THREE.Quaternion();
  private _raycaster = new THREE.Raycaster();
  private _ndc = new THREE.Vector2();
  private _waterPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private _clickPt = new THREE.Vector3();

  private frameId = 0;
  private disposed = false;
  private lastTime = performance.now();
  private lastHudEmit = 0;
  private lastRadarDraw = 0;
  private vignetteTimer: number | null = null;
  private baseDirIntensity = 1.6;

  // Bound event listeners for clean removal
  private onResizeBound: () => void;
  private onKeyDownBound: (e: KeyboardEvent) => void;
  private onKeyUpBound: (e: KeyboardEvent) => void;
  private onPointerDownBound: (e: PointerEvent) => void;
  private onPointerMoveBound: (e: PointerEvent) => void;
  private onPointerUpBound: (e: PointerEvent) => void;
  private onPointerCancelBound: () => void;
  private onWheelBound: (e: WheelEvent) => void;
  private onContextLostBound: (e: Event) => void;
  private onContextRestoredBound: () => void;

  constructor(
    container: HTMLElement,
    enemyBarsLayer: HTMLElement,
    popupLayer: HTMLElement,
    vignetteEl: HTMLElement,
    initialShipId: ShipClassId,
    callbacks: EngineCallbacks,
  ) {
    this.container = container;
    this.enemyBarsLayer = enemyBarsLayer;
    this.popupLayer = popupLayer;
    this.vignetteEl = vignetteEl;
    this.playerShipId = initialShipId;
    this.callbacks = callbacks;

    this.onResizeBound = this.handleResize.bind(this);
    this.onKeyDownBound = this.handleKeyDown.bind(this);
    this.onKeyUpBound = this.handleKeyUp.bind(this);
    this.onPointerDownBound = this.handlePointerDown.bind(this);
    this.onPointerMoveBound = this.handlePointerMove.bind(this);
    this.onPointerUpBound = this.handlePointerUp.bind(this);
    this.onPointerCancelBound = () => {
      this.camCtrl.isDragging = false;
    };
    this.onWheelBound = this.handleWheel.bind(this);
    this.onContextLostBound = (e: Event) => {
      e.preventDefault();
      this.callbacks.onContextLost(true);
    };
    this.onContextRestoredBound = () => {
      this.callbacks.onContextLost(false);
    };

    this.audio.applySettings(loadAudioSettings(), false);
    this.initScene();
  }

  private initScene(): void {
    this.isSoftwareGl = detectSoftwareGl();
    this.camCtrl.dist = this.isMobile ? 62 : 54;
    this.camCtrl.targetDist = this.camCtrl.dist;

    try {
      this.renderer = new THREE.WebGLRenderer({
        antialias: !this.isSoftwareGl && !this.isMobile,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: false,
      });
    } catch {
      this.callbacks.onWebGLUnsupported();
      return;
    }

    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, this.isMobile ? 1.5 : 2),
    );
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      this.isMobile ? 58 : 52,
      window.innerWidth / window.innerHeight,
      0.5,
      3400,
    );

    // Mandatory studio environment reflections for PBR brass, ironclad armor & water trim
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.envTex;
    pmrem.dispose();

    // Warm key sunlight + cool ocean/sky hemisphere fill
    this.dirLight = new THREE.DirectionalLight(0xfff1d6, 1.65);
    this.dirLight.castShadow = !this.isSoftwareGl;
    if (!this.isSoftwareGl) {
      this.dirLight.shadow.mapSize.set(1024, 1024);
      this.dirLight.shadow.camera.near = 20;
      this.dirLight.shadow.camera.far = 420;
      this.dirLight.shadow.camera.left = -110;
      this.dirLight.shadow.camera.right = 110;
      this.dirLight.shadow.camera.top = 110;
      this.dirLight.shadow.camera.bottom = -110;
      this.dirLight.shadow.bias = -0.0005;
      this.dirLight.shadow.normalBias = 0.03;
    }
    this.scene.add(this.dirLight);

    this.hemiLight = new THREE.HemisphereLight(0x9bc7f8, 0x0a2135, 0.82);
    this.scene.add(this.hemiLight);

    // Procedural textures, ocean, archipelago, seagulls, storm
    this.textures = createProceduralTexturePack(this.renderer);
    this.ocean = createOceanAndSky(this.isMobile, this.isSoftwareGl);
    this.scene.add(this.ocean.skyDome);
    this.scene.add(this.ocean.oceanMesh);

    const arch = buildArchipelago(this.scene, this.textures, this.enemyBarsLayer);
    this.islands = arch.islands;
    this.palmCrowns = arch.palmCrowns;

    this.seagulls = createSeagullFlock(this.scene, this.isMobile ? 12 : 18);
    this.storm = createStormAtmosphere(this.scene, this.isMobile);

    // Mortar water ring
    this.mortarRing = new THREE.Mesh(new THREE.RingGeometry(6.8, 9.6, 26), this.mortarRingMat);
    this.mortarRing.rotation.x = -Math.PI / 2;
    this.scene.add(this.mortarRing);

    // Zero-GC Particle System
    this.pCount = this.isMobile ? 220 : 360;
    this.pPos = new Float32Array(this.pCount * 3);
    this.pCol = new Float32Array(this.pCount * 3);
    this.pVel = new Float32Array(this.pCount * 3);
    this.pLife = new Float32Array(this.pCount);
    this.pGrav = new Float32Array(this.pCount);
    for (let i = 0; i < this.pCount; i++) {
      this.pPos[i * 3 + 1] = -999;
      this.pLife[i] = 0;
      this.pGrav[i] = 15.0;
    }
    this.pGeo = new THREE.BufferGeometry();
    this.pGeo.setAttribute('position', new THREE.BufferAttribute(this.pPos, 3));
    this.pGeo.setAttribute('color', new THREE.BufferAttribute(this.pCol, 3));
    this.pMat = new THREE.PointsMaterial({
      size: 1.5,
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    const particlePoints = new THREE.Points(this.pGeo, this.pMat);
    particlePoints.frustumCulled = false;
    this.scene.add(particlePoints);

    // 3D Dynamic Sea Event: Animated Whirlpool Vortex Disc
    this.whirlpoolGeo = new THREE.CircleGeometry(52, 48);
    this.whirlpoolGeo.rotateX(-Math.PI / 2);
    this.whirlpoolMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      uniforms: {
        uTime: { value: 0 },
        uIntensity: { value: 0 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        precision highp float;
        varying vec2 vUv;
        uniform float uTime;
        uniform float uIntensity;
        void main() {
          vec2 p = vUv * 2.0 - 1.0;
          float r = length(p);
          if (r > 1.0) discard;

          float ang = atan(p.y, p.x);
          float swirl1 = sin(ang * 5.0 - r * 17.5 + uTime * 4.6);
          float swirl2 = sin(ang * 8.0 - r * 25.0 + uTime * 6.4);
          float spiralFoam = smoothstep(0.18, 0.92, swirl1 * 0.65 + swirl2 * 0.35);

          float ringMask = smoothstep(0.08, 0.25, r) * (1.0 - smoothstep(0.68, 1.0, r));
          float eyeMask = 1.0 - smoothstep(0.05, 0.28, r);
          float outerCrest = exp(-pow((r - 0.72) / 0.09, 2.0)) * (0.45 + 0.55 * spiralFoam);

          vec3 abyssCol = vec3(0.01, 0.04, 0.09);
          vec3 tealCol = vec3(0.04, 0.34, 0.46);
          vec3 foamCol = vec3(0.84, 0.95, 0.98);

          vec3 col = mix(tealCol, foamCol, clamp(spiralFoam * 0.78 + outerCrest * 0.6, 0.0, 1.0));
          col = mix(col, abyssCol, eyeMask * 0.92);

          float alpha = clamp((eyeMask * 0.88 + ringMask * (0.42 + spiralFoam * 0.52) + outerCrest * 0.45) * uIntensity, 0.0, 0.94);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    this.whirlpoolMesh = new THREE.Mesh(this.whirlpoolGeo, this.whirlpoolMat);
    this.whirlpoolMesh.visible = false;
    this.whirlpoolMesh.renderOrder = 2;
    this.scene.add(this.whirlpoolMesh);

    // Build initial player warship
    this.buildPlayerVessel(this.playerShipId);
    this.applyWeather(0);

    // Bind events
    const dom = this.renderer.domElement;
    window.addEventListener('resize', this.onResizeBound);
    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    dom.addEventListener('pointerdown', this.onPointerDownBound);
    dom.addEventListener('pointermove', this.onPointerMoveBound);
    dom.addEventListener('pointerup', this.onPointerUpBound);
    dom.addEventListener('pointercancel', this.onPointerCancelBound);
    dom.addEventListener('wheel', this.onWheelBound, { passive: false });
    dom.addEventListener('webglcontextlost', this.onContextLostBound);
    dom.addEventListener('webglcontextrestored', this.onContextRestoredBound);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.emitHudSnapshot();
    this.lastTime = performance.now();
    this.scheduleNextFrame();
  }

  public setRadarCanvas(canvas: HTMLCanvasElement | null): void {
    this.radarCanvas = canvas;
  }

  private buildPlayerVessel(shipId: ShipClassId): void {
    if (this.playerVisual) {
      this.scene.remove(this.playerVisual.group);
    }
    this.playerShipId = shipId;
    const cfg = getShipClassConfig(shipId);
    this.playerVisual = createDetailedWarship(
      {
        scale: cfg.scale,
        masts: cfg.masts,
        hullColor: cfg.hullColor,
        trimColor: cfg.trimColor,
        sailColor: cfg.sailColor,
        flagColor: cfg.flagColor,
        baseCannonsPerSide: cfg.baseVolley,
        isPlayer: true,
      },
      this.textures,
    );
    this.muzzleFlashLight = new THREE.PointLight(0xffad42, 0, 44);
    this.muzzleFlashLight.position.set(0, 3.6, 0);
    this.playerVisual.group.add(this.muzzleFlashLight);
    this.playerVisual.applyUpgrades(this.upgrades, this.textures);
    this.playerVisual.setDamageRatio(0);
    this.playerVisual.setFloodLevel(0, false);
    this.playerVisual.group.position.set(this.player.x, 0, this.player.z);
    this.scene.add(this.playerVisual.group);

    this.player.maxHp = cfg.baseHp + (this.upgrades.armor - 1) * 30;
    this.player.hp = this.player.maxHp;
    this.player.waterLevel = 0;
    this.player.activeLeaks = 0;
  }

  public selectShipClass(shipId: ShipClassId): void {
    this.buildPlayerVessel(shipId);
    this.emitHudSnapshot();
  }

  public applyWeather(idx: number): void {
    this.weatherIdx = ((idx % WEATHER_PRESETS.length) + WEATHER_PRESETS.length) % WEATHER_PRESETS.length;
    const preset = WEATHER_PRESETS[this.weatherIdx];
    const eRad = THREE.MathUtils.degToRad(preset.elev);
    const aRad = THREE.MathUtils.degToRad(preset.azim);
    const sunDir = new THREE.Vector3(
      Math.cos(eRad) * Math.sin(aRad),
      Math.sin(eRad),
      Math.cos(eRad) * Math.cos(aRad),
    ).normalize();

    this.ocean.skyMat.uniforms.uSunDir.value.copy(sunDir);
    this.ocean.skyMat.uniforms.uClouds.value = preset.clouds / 100;
    this.ocean.oceanMat.uniforms.uSunDir.value.copy(sunDir);
    this.ocean.oceanMat.uniforms.uClouds.value = preset.clouds / 100;
    this.ocean.oceanMat.uniforms.uDeepColor.value.setRGB(...preset.deep);
    this.ocean.oceanMat.uniforms.uShallowColor.value.setRGB(...preset.shallow);

    this.dirLight.position.copy(sunDir).multiplyScalar(170);
    this.baseDirIntensity = preset.isStorm ? 0.85 : preset.id === 1 ? 1.45 : 1.75;
    this.dirLight.intensity = this.baseDirIntensity;
    this.dirLight.color.setHex(preset.id === 1 ? 0xffa65c : preset.isStorm ? 0xa5b9d1 : 0xfff3db);
    this.hemiLight.intensity = preset.isStorm ? 0.56 : 0.84;

    this.audio.setStormMode(preset.isStorm);
    this.ocean.updateWaves(this.weatherIdx, this.windAngle);
    this.emitHudSnapshot();
  }

  public startVoyage(): void {
    this.audio.unlock();
    this.resetWorldEntities();
    const cfg = getShipClassConfig(this.playerShipId);
    this.phase = 'playing';
    this.waveNum = 1;
    this.score = 0;
    this.gold = 60;
    this.sunkCount = 0;
    this.bossesDefeated = 0;
    this.bossRotationIdx = 0;
    this.allFortsBonusClaimed = false;
    this.combo = 0;
    this.comboTimer = 0;
    this.upgrades = { damage: 1, reload: 1, speed: 1, armor: 1 };
    this.sessionDiscoveredIds.clear();

    this.player.x = 0;
    this.player.z = 36;
    this.player.heading = Math.PI;
    this.player.turnRate = 0;
    this.player.sailLevel = 2;
    this.player.speed = cfg.baseSpeed * 0.7;
    this.player.maxHp = cfg.baseHp;
    this.player.hp = cfg.baseHp;
    this.player.portCooldown = 0;
    this.player.stbdCooldown = 0;
    this.player.barrelCd = 0;
    this.player.braceCd = 0;
    this.player.braceTimer = 0;
    this.player.mortarCd = 0;
    this.player.ramCd = 0;
    this.player.waterLevel = 0;
    this.player.activeLeaks = 0;
    this.player.pumpTimer = 0;
    this.player.pumpCd = 0;
    this.player.floodWarnCd = 0;
    this.player.criticalFloodCd = 0;

    this.playerVisual.applyUpgrades(this.upgrades, this.textures);
    this.playerVisual.setDamageRatio(0);
    this.playerVisual.setFloodLevel(0, false);
    this.clearSeaEvent();
    this.nextSeaEventTimer = 16 + Math.random() * 8;

    // Reset all forts across archipelago
    for (const isl of this.islands) {
      isl.hp = isl.maxHp;
      isl.captured = false;
      isl.fireCd = 3.2;
      isl.healTick = 0;
      if (isl.flagMat) isl.flagMat.color.setHex(0xe04f5f);
      if (isl.barEl) {
        const nameEl = isl.barEl.querySelector('.fort-name');
        if (nameEl) nameEl.textContent = isl.blueprint.name;
      }
    }

    // Seed an initial treasure crate at Merchant Cove for exploration discovery
    const cove = ARCHIPELAGO_ISLANDS.find((i) => i.id === 'merchant');
    if (cove) {
      this.spawnLoot(cove.x + 28, cove.z - 16, 75, false);
    }

    this.camMode = 0;
    this.camCtrl.targetPitch = 0.3;
    this.camCtrl.targetDist = this.isMobile ? 64 : 56;

    this.spawnEnemyWave(1);
    this.emitHudSnapshot();
  }

  public returnToHarbor(): void {
    this.resetWorldEntities();
    this.clearSeaEvent();
    this.phase = 'harbor';
    this.upgrades = { damage: 1, reload: 1, speed: 1, armor: 1 };
    this.player.x = 0;
    this.player.z = 36;
    this.player.heading = Math.PI;
    this.player.waterLevel = 0;
    this.player.activeLeaks = 0;
    this.player.pumpTimer = 0;
    this.player.pumpCd = 0;
    this.playerVisual.applyUpgrades(this.upgrades, this.textures);
    this.playerVisual.setDamageRatio(0);
    this.playerVisual.setFloodLevel(0, false);
    this.camCtrl.targetPitch = 0.28;
    this.camCtrl.targetDist = this.isMobile ? 62 : 52;
    this.emitHudSnapshot();
  }

  public setShipyardOpen(open: boolean): void {
    if (this.phase !== 'playing' && this.phase !== 'shipyard') return;
    this.phase = open ? 'shipyard' : 'playing';
    this.emitHudSnapshot();
  }

  public buyUpgrade(key: UpgradeKey): boolean {
    if (this.upgrades[key] >= MAX_UPGRADE_LEVEL) return false;
    const cost = getUpgradeCost(key, this.upgrades);
    if (this.gold < cost) return false;

    this.gold -= cost;
    this.upgrades = { ...this.upgrades, [key]: this.upgrades[key] + 1 };

    if (key === 'armor') {
      this.player.maxHp += 30;
      this.player.hp = this.player.maxHp;
      this.player.waterLevel = 0;
      this.player.activeLeaks = 0;
    }

    // Immediately show visible hull armor plates, extra cannons, or sails on the 3D ship!
    this.playerVisual.applyUpgrades(this.upgrades, this.textures);
    this.playerVisual.setDamageRatio(1 - this.player.hp / Math.max(1, this.player.maxHp));
    this.playerVisual.setFloodLevel(this.player.waterLevel, this.player.pumpTimer > 0);
    this.audio.play('upgrade');

    const visualNotices: Record<UpgradeKey, string> = {
      damage:
        this.upgrades.damage === 2
          ? 'Borda namluları ağır kalibreye yükseltildi ve üst batarya eklendi!'
          : this.upgrades.damage === 3
            ? 'Baş kuşatma havanı ve kıç ağır topları monte edildi!'
            : this.upgrades.damage === 4
              ? 'Devasa kalibre bronz kuşatma namluları yerleştirildi!'
              : 'Altın kaplama dev kalibre toplar ve kıç bataryası donatıldı!',
      reload: 'Topçu mürettebatı hızlandırıldı!',
      speed:
        this.upgrades.speed === 2
          ? 'Üst gabya ve flok yelkenleri açıldı!'
          : this.upgrades.speed === 3
            ? 'Kızıl-yaldızlı fırtına yelkenleri donatıldı!'
            : 'Dümen ve yelken performansı artırıldı!',
      armor:
        this.upgrades.armor === 2
          ? 'Gövdeye kaburgalı dövme çelik plaka katmanı eklendi!'
          : this.upgrades.armor === 3
            ? 'Baş-kıç çelik zırh plakaları ve ağır çelik mahmuz takıldı!'
            : this.upgrades.armor === 4
              ? 'Altın kaplama küpeşte kalkanları ve kıç burçları eklendi!'
              : 'Tüm gövde altın kaplama kraliyet zırhıyla donatıldı!',
    };
    this.callbacks.onToast(visualNotices[key]);
    this.emitHudSnapshot();
    return true;
  }

  public toggleAudio(): void {
    this.audio.setEnabled(!this.audio.isEnabled());
    this.emitHudSnapshot();
  }

  public applyAudioSettings(settings: AudioSettings, unlock = true): void {
    this.audio.applySettings(settings, unlock);
    this.emitHudSnapshot();
  }

  public previewAudioChannel(channel: AudioChannelPreview): void {
    this.audio.previewChannel(channel, this.playerShipId);
  }

  public toggleCameraMode(): void {
    this.camMode = this.camMode === 0 ? 1 : 0;
    this.camCtrl.targetPitch = this.camMode === 0 ? 0.3 : 0.88;
    this.camCtrl.targetDist = this.camMode === 0 ? (this.isMobile ? 64 : 56) : 122;
    this.emitHudSnapshot();
  }

  public cycleSail(): void {
    this.player.sailLevel = ((this.player.sailLevel + 1) % 3) as 0 | 1 | 2;
    this.audio.play('wood_creak', { shipClass: this.playerShipId, intensity: 0.65 });
    if (this.player.sailLevel === 2) {
      this.audio.play('wind_gust', { shipClass: this.playerShipId });
    }
    this.emitHudSnapshot();
  }

  public selectAmmo(idx: number): void {
    this.ammoIdx = ((idx % AMMO_CONFIGS.length) + AMMO_CONFIGS.length) % AMMO_CONFIGS.length;
    this.emitHudSnapshot();
  }

  public setSteering(dir: 'left' | 'right', active: boolean): void {
    this.keys[dir] = active;
  }

  public firePort(): void {
    this.triggerPlayerBroadside(1);
  }

  public fireStarboard(): void {
    this.triggerPlayerBroadside(-1);
  }

  public fireSmart(): void {
    if (this.phase !== 'playing') return;
    let nearestX = 0;
    let nearestZ = 0;
    let bestD = 999;

    for (const e of this.enemies) {
      if (e.sinking) continue;
      const d = Math.hypot(e.x - this.player.x, e.z - this.player.z);
      if (d < bestD) {
        bestD = d;
        nearestX = e.x;
        nearestZ = e.z;
      }
    }
    for (const isl of this.islands) {
      if (!isl.blueprint.hasFort || isl.captured) continue;
      const d = Math.hypot(isl.blueprint.x - this.player.x, isl.blueprint.z - this.player.z);
      if (d < bestD) {
        bestD = d;
        nearestX = isl.blueprint.x;
        nearestZ = isl.blueprint.z;
      }
    }

    if (bestD < 160) {
      const fx = Math.sin(this.player.heading);
      const fz = Math.cos(this.player.heading);
      const dotPort = (nearestX - this.player.x) * fz + (nearestZ - this.player.z) * -fx;
      this.triggerPlayerBroadside(dotPort >= 0 ? 1 : -1);
    } else {
      this.triggerPlayerBroadside(1);
      this.triggerPlayerBroadside(-1);
    }
  }

  public dropPowderBarrel(): void {
    if (this.phase !== 'playing' || this.player.barrelCd > 0) return;
    this.player.barrelCd = 5.5;
    const fx = Math.sin(this.player.heading);
    const fz = Math.cos(this.player.heading);
    for (const side of [-1.9, 1.9]) {
      const bx = this.player.x - fx * 8.6 + fz * side;
      const bz = this.player.z - fz * 8.6 - fx * side;
      const mesh = new THREE.Mesh(this.barrelGeo, this.barrelMat);
      mesh.position.set(bx, 0, bz);
      this.scene.add(mesh);
      this.barrels.push({ mesh, x: bx, z: bz, age: 0 });
    }
    this.audio.play('splash');
    this.callbacks.onToast('Barut fıçıları suya bırakıldı!');
  }

  public triggerBrace(): void {
    if (this.phase !== 'playing' || this.player.braceCd > 0) return;
    this.player.braceTimer = 2.8;
    this.player.braceCd = 6.5;
    this.flashVignette('rgba(56, 189, 248, 0.48)');
    this.callbacks.onToast('Siper alındı — %65 hasar koruması!');
  }

  public triggerBilgePump(): void {
    if (this.phase !== 'playing' || this.player.pumpCd > 0) return;
    if (this.player.waterLevel <= 0.02) {
      this.callbacks.onToast('Gövde kuru — tahliye edilecek su yok.');
      return;
    }
    this.player.pumpTimer = 3.5;
    this.player.pumpCd = 7.5;
    this.audio.play('splash');
    this.flashVignette('rgba(56, 189, 248, 0.34)');
    this.spawnPopup(this.playerVisual.group.position, 'SU TAHLİYESİ!', 'text-[#38BDF8]');
    this.callbacks.onToast('Sintine pompası çalıştırıldı — gövdedeki su boşaltılıyor!');
    this.emitHudSnapshot();
  }

  public triggerMortar(): void {
    if (this.phase !== 'playing' || this.player.mortarCd > 0) return;
    let tx = this.player.x + Math.sin(this.player.heading) * 68;
    let tz = this.player.z + Math.cos(this.player.heading) * 68;
    let bestD = 185;

    for (const e of this.enemies) {
      if (e.sinking) continue;
      const d = Math.hypot(e.x - this.player.x, e.z - this.player.z);
      if (d < bestD) {
        bestD = d;
        tx = e.x + Math.sin(e.heading) * e.speed * 1.35;
        tz = e.z + Math.cos(e.heading) * e.speed * 1.35;
      }
    }
    for (const isl of this.islands) {
      if (!isl.blueprint.hasFort || isl.captured) continue;
      const d = Math.hypot(isl.blueprint.x - this.player.x, isl.blueprint.z - this.player.z);
      if (d < bestD) {
        bestD = d;
        tx = isl.blueprint.x;
        tz = isl.blueprint.z;
      }
    }

    const reloadBonus = this.hasFortBonus('reload') ? 0.85 : 1.0;
    const dmgBonus = this.hasFortBonus('firepower') ? 1.15 : 1.0;
    this.player.maxMortarCd = Math.max(
      4.2,
      8.5 * Math.pow(0.88, this.upgrades.reload - 1) * reloadBonus,
    );
    this.player.mortarCd = this.player.maxMortarCd;
    this.mortarTarget.active = true;
    this.mortarTarget.x = tx;
    this.mortarTarget.z = tz;
    this.mortarTarget.timer = 1.95;

    const ft = 1.85;
    const mDmg = Math.round((48 + (this.upgrades.damage - 1) * 15) * dmgBonus);
    for (let i = 0; i < 3; i++) {
      const ox = tx + (Math.random() - 0.5) * 11;
      const oz = tz + (Math.random() - 0.5) * 11;
      const sx = this.player.x;
      const sy = this.playerVisual.group.position.y + 3.8;
      const sz = this.player.z;
      const mesh = new THREE.Mesh(this.ballGeo, this.fireBallMat);
      mesh.scale.setScalar(1.38);
      mesh.position.set(sx, sy, sz);
      this.scene.add(mesh);
      this.cannonballs.push({
        mesh,
        isPlayer: true,
        isMortar: true,
        ammo: 'fire',
        dmg: mDmg,
        vx: (ox - sx) / ft,
        vy: (0.5 * 18 * ft * ft - sy) / ft,
        vz: (oz - sz) / ft,
        life: ft + 0.5,
      });
    }
    this.muzzleFlashLight.intensity = 8.5;
    this.cameraShake = Math.max(this.cameraShake, 0.48);
    this.audio.play('mortar');
    this.callbacks.onToast('Havan topu yaylımı hedefe ateşlendi!');
  }

  private hasFortBonus(type: 'repair' | 'reload' | 'firepower'): boolean {
    return this.islands.some((i) => i.captured && i.blueprint.bonusType === type);
  }

  private resetWorldEntities(): void {
    for (const e of this.enemies) {
      this.scene.remove(e.visual.group);
      if (e.barEl.parentNode) e.barEl.parentNode.removeChild(e.barEl);
    }
    this.enemies.length = 0;
    for (const c of this.cannonballs) this.scene.remove(c.mesh);
    this.cannonballs.length = 0;
    for (const l of this.loots) this.scene.remove(l.mesh);
    this.loots.length = 0;
    for (const b of this.barrels) this.scene.remove(b.mesh);
    this.barrels.length = 0;
    for (const w of this.wrecks) this.scene.remove(w.mesh);
    this.wrecks.length = 0;
    for (const isl of this.islands) {
      if (isl.barEl) isl.barEl.style.display = 'none';
    }
    this.mortarTarget.active = false;
    this.mortarRingMat.opacity = 0;
  }

  private spawnBoss(forcedType?: BossTypeId): void {
    const order: BossTypeId[] = ['san_mateo', 'flying_wraith', 'leviathan'];
    const bossType = forcedType ?? order[this.bossRotationIdx % order.length];
    this.bossRotationIdx++;

    const ang = Math.random() * Math.PI * 2;
    const dist = 135;
    const bx = this.player.x + Math.cos(ang) * dist;
    const bz = this.player.z + Math.sin(ang) * dist;

    const specs: Record<
      BossTypeId,
      {
        name: string;
        scale: number;
        masts: 2 | 3;
        hullColor: number;
        trimColor: number;
        sailColor: number;
        flagColor: number;
        hp: number;
        speed: number;
        dmg: number;
        gold: number;
        pts: number;
        volley: number;
        firesFireAmmo: boolean;
        hasMortar: boolean;
      }
    > = {
      san_mateo: {
        name: 'İspanyol Kalyonu "San Mateo"',
        scale: 1.42,
        masts: 3,
        hullColor: 0x451218,
        trimColor: 0xe6b94c,
        sailColor: 0xfef3c7,
        flagColor: 0x991b1b,
        hp: 240 + this.waveNum * 32,
        speed: 7.4,
        dmg: 18,
        gold: 190,
        pts: 900,
        volley: 4,
        firesFireAmmo: false,
        hasMortar: false,
      },
      flying_wraith: {
        name: 'Hayalet Gemi "Uçan Kabus"',
        scale: 1.28,
        masts: 3,
        hullColor: 0x102129,
        trimColor: 0x2dd4bf,
        sailColor: 0x99f6e4,
        flagColor: 0x065f46,
        hp: 220 + this.waveNum * 30,
        speed: 10.6,
        dmg: 16,
        gold: 220,
        pts: 1050,
        volley: 4,
        firesFireAmmo: true,
        hasMortar: false,
      },
      leviathan: {
        name: 'Demir Zırhlı "Kraliyet Leviathanı"',
        scale: 1.48,
        masts: 3,
        hullColor: 0x1f2733,
        trimColor: 0xd4a847,
        sailColor: 0xfde2e2,
        flagColor: 0x7f1d1d,
        hp: 300 + this.waveNum * 38,
        speed: 6.8,
        dmg: 20,
        gold: 260,
        pts: 1300,
        volley: 5,
        firesFireAmmo: false,
        hasMortar: true,
      },
    };

    const spec = specs[bossType];
    const visual = createDetailedWarship(
      {
        scale: spec.scale,
        masts: spec.masts,
        hullColor: spec.hullColor,
        trimColor: spec.trimColor,
        sailColor: spec.sailColor,
        flagColor: spec.flagColor,
        baseCannonsPerSide: spec.volley,
        bossType,
      },
      this.textures,
    );
    visual.group.position.set(bx, 0, bz);
    this.scene.add(visual.group);

    const barEl = this.createEnemyBarElement(spec.name, true);
    this.enemies.push({
      name: spec.name,
      vesselClass: 'boss',
      bossType,
      scale: spec.scale,
      hp: spec.hp,
      maxHp: spec.hp,
      speed: spec.speed,
      dmg: spec.dmg,
      gold: spec.gold,
      pts: spec.pts,
      volley: spec.volley,
      firesFireAmmo: spec.firesFireAmmo,
      hasMortar: spec.hasMortar,
      visual,
      barEl,
      x: bx,
      z: bz,
      heading: Math.atan2(this.player.x - bx, this.player.z - bz),
      fireCd: 2.5,
      mortarCd: 5.5,
      orbitDir: 1,
      slowTimer: 0,
      burnTimer: 0,
      sinking: false,
      sinkProgress: 0,
    });

    this.callbacks.onBanner({
      id: ++this.bannerSeq,
      subtitle: 'EFSANEVİ BOSS AVI',
      title: spec.name,
      tone: 'crimson',
    });
  }

  private createEnemyBarElement(name: string, isBoss: boolean): HTMLDivElement {
    const barEl = document.createElement('div');
    barEl.className = 'world-hp-tag';
    barEl.style.display = 'none';
    barEl.innerHTML = `
      <div class="rounded border ${isBoss ? 'border-[#E04F5F]/75 bg-[#1b0b10]/95 text-[#F3E7CC]' : 'border-[#D4A847]/35 bg-[#09111B]/88 text-[#F3E7CC]'} px-1.5 py-0.5 text-[10px] font-bold whitespace-nowrap">
        ${name} <span class="status-tag text-[#D4A847]"></span>
      </div>
      <div class="h-1.5 ${isBoss ? 'w-24' : 'w-16'} overflow-hidden rounded-full bg-[#07111C] ring-1 ring-[#D4A847]/35">
        <div class="hp-fill h-full w-full ${isBoss ? 'bg-[#D4A847]' : 'bg-[#E04F5F]'}"></div>
      </div>
    `;
    this.enemyBarsLayer.appendChild(barEl);
    return barEl;
  }

  private spawnEnemyWave(waveNum: number): void {
    const count = Math.min(2 + waveNum, 5);
    const hasBoss = waveNum % 2 === 0;

    if (hasBoss) {
      this.spawnBoss();
    }

    for (let i = 0; i < count; i++) {
      const isFrigate = i % 2 === 1 || waveNum >= 2;
      const ang = (i / count) * Math.PI * 2 + Math.random() * 0.45;
      const dist = 108 + Math.random() * 44;
      const ex = this.player.x + Math.cos(ang) * dist;
      const ez = this.player.z + Math.sin(ang) * dist;

      const cfg = isFrigate
        ? {
            name: 'Kraliyet Fırkateyni',
            scale: 1.06,
            masts: 2 as const,
            hullColor: 0x6b2815,
            trimColor: 0xc29340,
            sailColor: 0xfae5df,
            flagColor: 0xdc2626,
            hp: 96 + waveNum * 14,
            speed: 9.2,
            dmg: 13,
            gold: 70,
            pts: 320,
            volley: 3,
          }
        : {
            name: 'Korsan Şalupası',
            scale: 0.84,
            masts: 1 as const,
            hullColor: 0x6e4726,
            trimColor: 0x946b3f,
            sailColor: 0xe6e1d6,
            flagColor: 0x1e293b,
            hp: 60 + waveNum * 9,
            speed: 11.4,
            dmg: 9,
            gold: 45,
            pts: 190,
            volley: 2,
          };

      const visual = createDetailedWarship(
        {
          scale: cfg.scale,
          masts: cfg.masts,
          hullColor: cfg.hullColor,
          trimColor: cfg.trimColor,
          sailColor: cfg.sailColor,
          flagColor: cfg.flagColor,
          baseCannonsPerSide: cfg.volley,
        },
        this.textures,
      );
      visual.group.position.set(ex, 0, ez);
      this.scene.add(visual.group);

      const barEl = this.createEnemyBarElement(cfg.name, false);
      this.enemies.push({
        name: cfg.name,
        vesselClass: isFrigate ? 'frigate' : 'sloop',
        scale: cfg.scale,
        hp: cfg.hp,
        maxHp: cfg.hp,
        speed: cfg.speed,
        dmg: cfg.dmg,
        gold: cfg.gold,
        pts: cfg.pts,
        volley: cfg.volley,
        firesFireAmmo: false,
        hasMortar: false,
        visual,
        barEl,
        x: ex,
        z: ez,
        heading: Math.atan2(this.player.x - ex, this.player.z - ez),
        fireCd: 2.3 + Math.random() * 2.0,
        mortarCd: 9,
        orbitDir: i % 2 === 0 ? 1 : -1,
        slowTimer: 0,
        burnTimer: 0,
        sinking: false,
        sinkProgress: 0,
      });
    }

    if (!hasBoss) {
      this.callbacks.onBanner({
        id: ++this.bannerSeq,
        subtitle: `TEHDİT SEVİYESİ ${waveNum}`,
        title: `Karayip Devriyesi · ${count} Savaş Gemisi`,
        tone: 'gold',
      });
    }
    this.emitHudSnapshot();
  }

  private triggerPlayerBroadside(side: 1 | -1): void {
    if (this.phase !== 'playing') return;
    const reloadBonus = this.hasFortBonus('reload') ? 0.85 : 1.0;
    const cdTime = Math.max(0.7, 1.95 * Math.pow(0.86, this.upgrades.reload - 1) * reloadBonus);
    this.player.maxPortCd = cdTime;

    if (side === 1 && this.player.portCooldown <= 0) {
      this.player.portCooldown = cdTime;
      this.playerVisual.portRecoil = 1.0;
      this.fireBroadside(true, side, null);
    } else if (side === -1 && this.player.stbdCooldown <= 0) {
      this.player.stbdCooldown = cdTime;
      this.playerVisual.stbdRecoil = 1.0;
      this.fireBroadside(true, side, null);
    }
  }

  private fireBroadside(isPlayer: boolean, side: 1 | -1, enemy: EnemyShip | null): void {
    const shipX = isPlayer ? this.player.x : enemy!.x;
    const shipZ = isPlayer ? this.player.z : enemy!.z;
    const heading = isPlayer ? this.player.heading : enemy!.heading;
    const shipSpeed = isPlayer ? this.player.speed : enemy!.speed;
    const shipY = isPlayer ? this.playerVisual.group.position.y : enemy!.visual.group.position.y;

    const fx = Math.sin(heading);
    const fz = Math.cos(heading);
    const rx = fz * side;
    const rz = -fx * side;

    const ammo = isPlayer
      ? AMMO_CONFIGS[this.ammoIdx].id
      : enemy!.firesFireAmmo
        ? 'fire'
        : 'iron';

    const shipCfg = getShipClassConfig(this.playerShipId);
    const extraPlayerVolley = this.upgrades.damage >= 2 ? 1 : 0;
    const count = isPlayer
      ? shipCfg.baseVolley + extraPlayerVolley + (ammo === 'chain' ? 1 : 0)
      : enemy!.volley;

    const fortDmgMult = isPlayer && this.hasFortBonus('firepower') ? 1.15 : 1.0;
    const baseDmg = isPlayer
      ? (shipCfg.baseDamage + (this.upgrades.damage - 1) * 11) * fortDmgMult
      : enemy!.dmg;

    const dmg =
      ammo === 'chain'
        ? Math.round(baseDmg * 0.65)
        : ammo === 'fire'
          ? Math.round(baseDmg * 0.86)
          : Math.round(baseDmg);

    const speed = isPlayer ? (ammo === 'fire' ? 52 : 60) : 46;
    const mat = !isPlayer
      ? ammo === 'fire'
        ? this.fireBallMat
        : this.enemyBallMat
      : ammo === 'chain'
        ? this.chainBallMat
        : ammo === 'fire'
          ? this.fireBallMat
          : this.playerBallMat;

    for (let i = 0; i < count; i++) {
      const offsetAlong = (i - (count - 1) * 0.5) * 2.25;
      const sx = shipX + fx * offsetAlong + rx * 2.9;
      const sz = shipZ + fz * offsetAlong + rz * 2.9;
      const sy = shipY + 2.35;

      const mesh = new THREE.Mesh(this.ballGeo, mat);
      mesh.position.set(sx, sy, sz);
      this.scene.add(mesh);

      const spread = (Math.random() - 0.5) * 0.085;
      const dirX = rx * Math.cos(spread) - rz * Math.sin(spread);
      const dirZ = rx * Math.sin(spread) + rz * Math.cos(spread);

      this.cannonballs.push({
        mesh,
        isPlayer,
        ammo,
        dmg,
        vx: dirX * speed + fx * shipSpeed * 0.3,
        vy: 8.4 + (Math.random() - 0.5) * 2.0,
        vz: dirZ * speed + fz * shipSpeed * 0.3,
        life: 3.2,
      });
      this.spawnParticles(sx, sy, sz, ammo === 'fire' ? 5 : 3, ammo === 'fire' ? 'fire' : 'smoke');
    }

    if (isPlayer) {
      this.cameraShake = Math.max(this.cameraShake, 0.34);
      this.muzzleFlashLight.intensity = 7.0;
    } else if (enemy) {
      if (side === 1) enemy.visual.portRecoil = 1.0;
      else enemy.visual.stbdRecoil = 1.0;
    }
    this.audio.play('cannon', {
      shipClass: isPlayer
        ? this.playerShipId
        : enemy?.vesselClass === 'boss'
          ? 'galleon'
          : enemy?.vesselClass ?? 'sloop',
      caliberTier: isPlayer ? this.upgrades.damage : enemy?.bossType ? 4 : 1,
    });
  }

  private spawnLoot(x: number, z: number, goldAmount: number, withWreck = true): void {
    const mesh = new THREE.Mesh(this.lootGeo, this.lootMat);
    mesh.position.set(x, 0.5, z);
    this.scene.add(mesh);
    this.loots.push({ mesh, x, z, gold: goldAmount, heal: 24, age: 0 });

    if (withWreck) {
      for (let i = 0; i < 3; i++) {
        const m = new THREE.Mesh(this.plankGeo, this.plankMat);
        const wx = x + (Math.random() - 0.5) * 9;
        const wz = z + (Math.random() - 0.5) * 9;
        m.position.set(wx, 0, wz);
        m.rotation.y = Math.random() * Math.PI * 2;
        this.scene.add(m);
        this.wrecks.push({ mesh: m, x: wx, z: wz, age: 0 });
      }
    }
  }

  private registerEnemyKill(e: EnemyShip, msg: string): void {
    e.sinking = true;
    this.sunkCount++;
    if (e.bossType) {
      this.bossesDefeated++;
    }
    this.combo++;
    this.comboTimer = 11.5;
    const mult = Math.min(5, this.combo);
    const earnedPts = e.pts * mult;
    const earnedGold = Math.round(e.gold * (1 + (mult - 1) * 0.25));
    this.score += earnedPts;

    this.spawnParticles(e.x, e.visual.group.position.y + 2.4, e.z, e.bossType ? 34 : 22, 'fire');
    this.spawnLoot(e.x, e.z, earnedGold, true);
    this.spawnPopup(
      e.visual.group.position,
      `${msg} +${earnedPts}${mult > 1 ? ` x${mult}` : ''}`,
      e.bossType ? 'text-[#D4A847]' : 'text-[#2EB872]',
    );

    this.callbacks.onShipSunk(e.vesselClass, e.name, earnedPts);

    if (e.bossType) {
      this.callbacks.onBanner({
        id: ++this.bannerSeq,
        subtitle: 'BOSS AVLANDI',
        title: `${e.name} Derin Sulara Gömüldü`,
        tone: 'emerald',
      });
      this.audio.play('capture');
    }
    this.cameraShake = Math.max(this.cameraShake, e.bossType ? 0.9 : 0.62);
    this.emitHudSnapshot();
  }

  private spawnParticles(
    x: number,
    y: number,
    z: number,
    count: number,
    type: 'water' | 'fire' | 'smoke' | 'dark_smoke',
  ): void {
    const n = this.isMobile ? Math.max(1, Math.round(count * 0.65)) : count;
    const isBuoyantSmoke = type === 'dark_smoke';
    const windDriftX = Math.sin(this.windAngle) * 2.4;
    const windDriftZ = Math.cos(this.windAngle) * 2.4;

    for (let i = 0; i < n; i++) {
      const idx = this.pHead;
      this.pHead = (this.pHead + 1) % this.pCount;

      if (isBuoyantSmoke) {
        this.pLife[idx] = 0.85 + Math.random() * 0.75;
        this.pPos[idx * 3] = x + (Math.random() - 0.5) * 0.55;
        this.pPos[idx * 3 + 1] = y + Math.random() * 0.35;
        this.pPos[idx * 3 + 2] = z + (Math.random() - 0.5) * 0.55;
        this.pVel[idx * 3] = windDriftX + (Math.random() - 0.5) * 1.4;
        this.pVel[idx * 3 + 1] = 2.6 + Math.random() * 2.4;
        this.pVel[idx * 3 + 2] = windDriftZ + (Math.random() - 0.5) * 1.4;
        this.pGrav[idx] = -1.2;
        const shade = 0.14 + Math.random() * 0.16;
        this.pCol[idx * 3] = shade;
        this.pCol[idx * 3 + 1] = shade * 0.96;
        this.pCol[idx * 3 + 2] = shade * 0.92;
      } else {
        this.pLife[idx] = 0.55 + Math.random() * 0.8;
        this.pPos[idx * 3] = x + (Math.random() - 0.5) * 2.2;
        this.pPos[idx * 3 + 1] = y + Math.random() * 1.4;
        this.pPos[idx * 3 + 2] = z + (Math.random() - 0.5) * 2.2;
        const a = Math.random() * Math.PI * 2;
        const s = type === 'water' ? 3 + Math.random() * 7 : 5 + Math.random() * 10;
        this.pVel[idx * 3] = Math.cos(a) * s;
        this.pVel[idx * 3 + 1] = type === 'water' ? 7 + Math.random() * 10 : 4 + Math.random() * 9;
        this.pVel[idx * 3 + 2] = Math.sin(a) * s;
        this.pGrav[idx] = 15.0;

        if (type === 'water') {
          this.pCol[idx * 3] = 0.86;
          this.pCol[idx * 3 + 1] = 0.96;
          this.pCol[idx * 3 + 2] = 1.0;
        } else if (type === 'fire') {
          this.pCol[idx * 3] = 1.0;
          this.pCol[idx * 3 + 1] = 0.44 + Math.random() * 0.44;
          this.pCol[idx * 3 + 2] = 0.1;
        } else {
          this.pCol[idx * 3] = 0.78;
          this.pCol[idx * 3 + 1] = 0.82;
          this.pCol[idx * 3 + 2] = 0.86;
        }
      }
    }
    (this.pGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.pGeo.attributes.color as THREE.BufferAttribute).needsUpdate = true;
  }

  private emitHullBreachSmoke(
    visual: WarshipVisual,
    damageRatio: number,
    dt: number,
    isPlayer: boolean,
  ): void {
    if (damageRatio < 0.22) return;
    const rate = dt * (isPlayer ? 4.2 + damageRatio * 6.8 : 2.2 + damageRatio * 4.0);
    const sparkRate = damageRatio >= 0.58 ? dt * (isPlayer ? 2.4 : 1.1) : 0;

    visual.group.updateMatrixWorld();
    for (const breach of visual.damageBreaches) {
      if (!breach.active || !breach.hasBreachHole) continue;
      if (Math.random() < rate) {
        this._v3b.copy(breach.localPos).applyMatrix4(visual.group.matrixWorld);
        this._v3c.copy(breach.localNormal).transformDirection(visual.group.matrixWorld);
        this.spawnParticles(
          this._v3b.x + this._v3c.x * 0.35,
          this._v3b.y + this._v3c.y * 0.25 + 0.15,
          this._v3b.z + this._v3c.z * 0.35,
          1,
          'dark_smoke',
        );
      }
      if (sparkRate > 0 && Math.random() < sparkRate) {
        this._v3b.copy(breach.localPos).applyMatrix4(visual.group.matrixWorld);
        this.spawnParticles(this._v3b.x, this._v3b.y + 0.15, this._v3b.z, 1, 'fire');
      }
    }
  }

  private spawnDirectionalSpray(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    count: number,
  ): void {
    const n = this.isMobile ? Math.max(1, Math.round(count * 0.65)) : count;
    for (let i = 0; i < n; i++) {
      const idx = this.pHead;
      this.pHead = (this.pHead + 1) % this.pCount;
      this.pLife[idx] = 0.38 + Math.random() * 0.42;
      this.pPos[idx * 3] = x + (Math.random() - 0.5) * 0.35;
      this.pPos[idx * 3 + 1] = y + (Math.random() - 0.5) * 0.22;
      this.pPos[idx * 3 + 2] = z + (Math.random() - 0.5) * 0.35;
      this.pVel[idx * 3] = vx + (Math.random() - 0.5) * 2.2;
      this.pVel[idx * 3 + 1] = vy + Math.random() * 2.1;
      this.pVel[idx * 3 + 2] = vz + (Math.random() - 0.5) * 2.2;
      this.pGrav[idx] = 16.5;
      const foam = 0.8 + Math.random() * 0.18;
      this.pCol[idx * 3] = foam * 0.84;
      this.pCol[idx * 3 + 1] = foam * 0.96;
      this.pCol[idx * 3 + 2] = 1.0;
    }
    (this.pGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.pGeo.attributes.color as THREE.BufferAttribute).needsUpdate = true;
  }

  private emitHullWaterLeaks(
    visual: WarshipVisual,
    waterLevel: number,
    dt: number,
    isPlayer: boolean,
    isPumping: boolean,
  ): void {
    const hasLeaks = visual.damageRatio >= 0.15;
    if (!hasLeaks && !isPumping) return;

    visual.group.updateMatrixWorld();

    if (hasLeaks) {
      const leakRate = dt * (isPlayer ? 6.5 + waterLevel * 8.5 : 3.2 + waterLevel * 4.2);
      for (const leak of visual.waterLeaks) {
        if (!leak.active) continue;
        if (Math.random() < leakRate) {
          this._v3b.copy(leak.localPos).applyMatrix4(visual.group.matrixWorld);
          this._v3c.copy(leak.localNormal).transformDirection(visual.group.matrixWorld);
          const jetSpd = 3.2 + waterLevel * 3.8;
          this.spawnDirectionalSpray(
            this._v3b.x + this._v3c.x * 0.25,
            this._v3b.y,
            this._v3b.z + this._v3c.z * 0.25,
            this._v3c.x * jetSpd,
            2.2 + waterLevel * 2.0,
            this._v3c.z * jetSpd,
            1,
          );
        }
      }
    }

    // Active bilge pump overboard discharge arcs from both midship scuppers
    if (isPlayer && isPumping && Math.random() < dt * 22) {
      const cfg = getShipClassConfig(this.playerShipId);
      const sc = cfg.scale;
      for (const side of [-1, 1] as const) {
        this._v3b.set(side * 2.48 * sc, 1.56 * sc, -0.55 * sc).applyMatrix4(visual.group.matrixWorld);
        this._v3c.set(side, 0, 0).transformDirection(visual.group.matrixWorld);
        this.spawnDirectionalSpray(
          this._v3b.x,
          this._v3b.y,
          this._v3b.z,
          this._v3c.x * 7.8,
          3.4,
          this._v3c.z * 7.8,
          1,
        );
      }
    }
  }

  private spawnPopup(worldPos: THREE.Vector3, text: string, colorClass: string): void {
    this._v3.copy(worldPos).project(this.camera);
    if (this._v3.z > 1) return;
    const sx = (this._v3.x * 0.5 + 0.5) * window.innerWidth;
    const sy = (-this._v3.y * 0.5 + 0.5) * window.innerHeight;
    if (sx < 24 || sx > window.innerWidth - 24 || sy < 24 || sy > window.innerHeight - 24) return;
    const el = document.createElement('div');
    el.className = `damage-popup text-xs sm:text-sm ${colorClass}`;
    el.style.left = `${sx}px`;
    el.style.top = `${sy}px`;
    el.textContent = text;
    this.popupLayer.appendChild(el);
    window.setTimeout(() => {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 1050);
  }

  private flashVignette(colorRgba: string): void {
    this.vignetteEl.style.boxShadow = `inset 0 0 90px ${colorRgba}`;
    this.vignetteEl.style.opacity = '1';
    if (this.vignetteTimer) window.clearTimeout(this.vignetteTimer);
    this.vignetteTimer = window.setTimeout(() => {
      this.vignetteEl.style.opacity = '0';
    }, 240);
  }

  private emitHudSnapshot(): void {
    const forts = this.islands.filter((i) => i.blueprint.hasFort);
    const fortsCaptured = forts.filter((i) => i.captured).length;
    const activeBoss = this.enemies.find((e) => !e.sinking && e.bossType);
    const canAffordAnyUpgrade = (['damage', 'reload', 'speed', 'armor'] as UpgradeKey[]).some(
      (k) => this.upgrades[k] < MAX_UPGRADE_LEVEL && this.gold >= getUpgradeCost(k, this.upgrades),
    );

    const fx = Math.sin(this.player.heading);
    const fz = Math.cos(this.player.heading);
    const windAlign = fx * Math.sin(this.windAngle) + fz * Math.cos(this.windAngle);

    const activeBonuses: string[] = [];
    if (this.hasFortBonus('repair')) activeBonuses.push('Onarım');
    if (this.hasFortBonus('reload')) activeBonuses.push('+15% Doldurma');
    if (this.hasFortBonus('firepower')) activeBonuses.push('+15% Ateş Gücü');

    this.callbacks.onHudUpdate({
      phase: this.phase,
      weatherIdx: this.weatherIdx,
      waveNum: this.waveNum,
      score: this.score,
      gold: this.gold,
      hp: Math.max(0, Math.round(this.player.hp)),
      maxHp: this.player.maxHp,
      sailLevel: this.player.sailLevel,
      speedKnots: Math.round(this.player.speed * 1.35),
      headingDeg: Math.round(((THREE.MathUtils.radToDeg(this.player.heading) % 360) + 360) % 360),
      windDeg: Math.round(((THREE.MathUtils.radToDeg(this.windAngle) % 360) + 360) % 360),
      windBonusPct: Math.round(windAlign * 26),
      combo: this.combo,
      ammoIdx: this.ammoIdx,
      ammoId: AMMO_CONFIGS[this.ammoIdx].id,
      enemiesAlive: this.enemies.filter((e) => !e.sinking).length,
      fortsCaptured,
      totalForts: forts.length,
      sessionSunkCount: this.sunkCount,
      sessionCapturedFortIds: forts.filter((i) => i.captured).map((i) => i.blueprint.id),
      sessionDiscoveredIds: Array.from(this.sessionDiscoveredIds),
      activeBossName: activeBoss ? activeBoss.name : null,
      activeBossHpPct: activeBoss ? Math.max(0, Math.round((activeBoss.hp / activeBoss.maxHp) * 100)) : 0,
      camMode: this.camMode,
      audioEnabled: this.audio.isEnabled(),
      upgrades: { ...this.upgrades },
      canAffordAnyUpgrade,
      portCdRatio: Math.min(1, this.player.portCooldown / Math.max(0.1, this.player.maxPortCd)),
      stbdCdRatio: Math.min(1, this.player.stbdCooldown / Math.max(0.1, this.player.maxPortCd)),
      barrelCdRatio: Math.min(1, this.player.barrelCd / 5.5),
      mortarCdRatio: Math.min(1, this.player.mortarCd / Math.max(0.1, this.player.maxMortarCd)),
      braceCdRatio: Math.min(1, this.player.braceCd / 6.5),
      braceActive: this.player.braceTimer > 0,
      fortBonusText: activeBonuses.join(' · '),
      activeSeaEvent: this.seaEvent.active
        ? {
            kind: this.seaEvent.kind,
            title: this.seaEvent.title,
            warningText: this.seaEvent.warningText,
            remainingSec: Math.max(1, Math.ceil(this.seaEvent.timer)),
            durationSec: this.seaEvent.duration,
            inDangerZone: this.seaEvent.inDangerZone,
          }
        : null,
      waterLevelPct: Math.round(this.player.waterLevel * 100),
      activeLeaks: this.player.activeLeaks,
      floodSpeedPenaltyPct: Math.round(this.player.waterLevel * 52),
      pumpCdRatio: Math.min(1, this.player.pumpCd / 7.5),
      pumpActive: this.player.pumpTimer > 0,
    });
  }

  private clearSeaEvent(): void {
    this.seaEvent.active = false;
    this.seaEvent.timer = 0;
    this.seaEvent.intensity = 0;
    this.seaEvent.inDangerZone = false;
    this.seaEvent.vortexRoll = 0;
    if (this.whirlpoolMesh) {
      this.whirlpoolMesh.visible = false;
      this.whirlpoolMat.uniforms.uIntensity.value = 0;
    }
    this.scene.fog = null;
    if (this.ocean) {
      this.ocean.oceanMat.uniforms.uFogBoost.value = 0;
      this.ocean.skyMat.uniforms.uFogBoost.value = 0;
    }
  }

  private findSafeWhirlpoolLocation(): { x: number; z: number } {
    for (let attempt = 0; attempt < 24; attempt++) {
      const ang = this.player.heading + (Math.random() - 0.5) * 1.9;
      const dist = 58 + Math.random() * 52;
      const cx = THREE.MathUtils.clamp(this.player.x + Math.sin(ang) * dist, -210, 210);
      const cz = THREE.MathUtils.clamp(this.player.z + Math.cos(ang) * dist, -210, 210);
      let safe = true;
      for (const isl of this.islands) {
        if (Math.hypot(cx - isl.blueprint.x, cz - isl.blueprint.z) < isl.blueprint.radius + 48) {
          safe = false;
          break;
        }
      }
      if (safe) return { x: cx, z: cz };
    }
    // Safe central strait fallback
    return { x: 0, z: 0 };
  }

  private triggerRandomSeaEvent(): void {
    const pool: SeaEventKind[] = ['whirlpool', 'dense_fog', 'whirlpool', 'dense_fog', 'squall_current'];
    const filtered = pool.filter((k) => k !== this.lastSeaEventKind);
    const kind = filtered[Math.floor(Math.random() * filtered.length)] ?? 'whirlpool';
    this.lastSeaEventKind = kind;

    const duration = 20 + Math.round(Math.random() * 7);
    this.seaEvent.active = true;
    this.seaEvent.kind = kind;
    this.seaEvent.duration = duration;
    this.seaEvent.timer = duration;
    this.seaEvent.intensity = 0;
    this.seaEvent.inDangerZone = false;
    this.seaEvent.vortexRoll = 0;
    this.seaEvent.coreDmgWarnCd = 0;

    if (kind === 'whirlpool') {
      const pos = this.findSafeWhirlpoolLocation();
      this.seaEvent.x = pos.x;
      this.seaEvent.z = pos.z;
      this.seaEvent.radius = 50;
      this.seaEvent.title = 'Dev Girdap';
      this.seaEvent.warningText = 'Girdap çekimine karşı dümeni kır ve tam yelkenle uzaklaş';
      this.whirlpoolMesh.visible = true;
    } else if (kind === 'dense_fog') {
      this.seaEvent.title = 'Yoğun Sis';
      this.seaEvent.warningText = 'Görüş mesafesi düştü · Akıntı dümeni zorlaştırıyor';
      this.seaEvent.inDangerZone = true;
      this.whirlpoolMesh.visible = false;
    } else {
      this.seaEvent.currentAngle = Math.random() * Math.PI * 2;
      this.seaEvent.title = 'Ters Akıntı Borası';
      this.seaEvent.warningText = 'Şiddetli yan akıntı gemiyi sürüklüyor · Karşı dümen tut';
      this.seaEvent.inDangerZone = true;
      this.whirlpoolMesh.visible = false;
    }

    this.audio.play('thunder');
    this.emitHudSnapshot();
  }

  private updateSeaEvents(dt: number): void {
    if (!this.seaEvent.active) {
      this.nextSeaEventTimer -= dt;
      if (this.nextSeaEventTimer <= 0) {
        this.triggerRandomSeaEvent();
      }
      return;
    }

    this.seaEvent.timer -= dt;
    this.seaEvent.coreDmgWarnCd = Math.max(0, this.seaEvent.coreDmgWarnCd - dt);
    const elapsed = this.seaEvent.duration - this.seaEvent.timer;
    const fadeIn = THREE.MathUtils.clamp(elapsed / 2.6, 0, 1);
    const fadeOut = THREE.MathUtils.clamp(this.seaEvent.timer / 2.8, 0, 1);
    const intensity = Math.min(fadeIn, fadeOut);
    this.seaEvent.intensity = intensity;

    if (this.seaEvent.timer <= 0) {
      this.clearSeaEvent();
      this.nextSeaEventTimer = 22 + Math.random() * 14;
      this.callbacks.onToast('Deniz sakinleşti, sular normale döndü.');
      this.emitHudSnapshot();
      return;
    }

    if (this.seaEvent.kind === 'whirlpool') {
      const wy = this.ocean.sampleAt(this.seaEvent.x, this.seaEvent.z, this.simTime).y;
      this.whirlpoolMesh.visible = true;
      this.whirlpoolMesh.position.set(this.seaEvent.x, wy + 0.36, this.seaEvent.z);
      const scale = 0.58 + intensity * 0.42;
      this.whirlpoolMesh.scale.set(scale, 1, scale);
      this.whirlpoolMat.uniforms.uTime.value = this.simTime;
      this.whirlpoolMat.uniforms.uIntensity.value = intensity;

      // Orbiting water spray particles around vortex rim
      if (Math.random() < dt * 9 * intensity) {
        const a = Math.random() * Math.PI * 2;
        const rr = (10 + Math.random() * 24) * scale;
        this.spawnParticles(
          this.seaEvent.x + Math.cos(a) * rr,
          wy + 0.6,
          this.seaEvent.z + Math.sin(a) * rr,
          1,
          'water',
        );
      }

      // Apply tangential swirl, inward pull & yaw twist to player ship
      const dx = this.seaEvent.x - this.player.x;
      const dz = this.seaEvent.z - this.player.z;
      const dist = Math.hypot(dx, dz) || 1;
      const outerRange = this.seaEvent.radius * 1.25;
      if (dist < outerRange) {
        const pull = Math.pow(1 - dist / outerRange, 1.45) * intensity;
        const nx = dx / dist;
        const nz = dz / dist;
        // Counterclockwise tangential current + inward suction
        const tx = -nz;
        const tz = nx;
        this.player.x += (nx * 11.5 + tx * 15.0) * pull * dt;
        this.player.z += (nz * 11.5 + tz * 15.0) * pull * dt;
        this.player.heading += pull * 1.05 * dt;
        this.seaEvent.vortexRoll = pull * 0.28 * Math.sin(this.simTime * 5.2);
        this.seaEvent.inDangerZone = dist < this.seaEvent.radius;

        if (dist < this.seaEvent.radius * 0.68) {
          this.cameraShake = Math.max(this.cameraShake, pull * 0.28);
        }
        // Central eye hull strain
        if (dist < 13 && intensity > 0.35) {
          this.player.hp = Math.max(1, this.player.hp - 5.5 * dt);
          if (this.seaEvent.coreDmgWarnCd <= 0) {
            this.seaEvent.coreDmgWarnCd = 2.2;
            this.spawnPopup(this.playerVisual.group.position, 'GİRDAP ÇEKİMİ!', 'text-[#38BDF8]');
          }
        }
      } else {
        this.seaEvent.inDangerZone = false;
        this.seaEvent.vortexRoll *= Math.max(0, 1 - dt * 4);
      }

      // Spin nearby enemy ships too
      for (const e of this.enemies) {
        if (e.sinking) continue;
        const edx = this.seaEvent.x - e.x;
        const edz = this.seaEvent.z - e.z;
        const ed = Math.hypot(edx, edz) || 1;
        if (ed < this.seaEvent.radius * 1.15) {
          const ep = Math.pow(1 - ed / (this.seaEvent.radius * 1.15), 1.4) * intensity;
          const enx = edx / ed;
          const enz = edz / ed;
          e.x += (enx * 8.5 - enz * 12.0) * ep * dt;
          e.z += (enz * 8.5 + enx * 12.0) * ep * dt;
          e.heading += ep * 0.85 * dt;
        }
      }

      this.scene.fog = null;
      this.ocean.oceanMat.uniforms.uFogBoost.value = 0;
      this.ocean.skyMat.uniforms.uFogBoost.value = 0;
    } else if (this.seaEvent.kind === 'dense_fog') {
      // Weather-matched atmospheric fog color
      const fogHex = this.weatherIdx === 2 ? 0x324557 : this.weatherIdx === 1 ? 0x9b7c6e : 0x8ea4b5;
      this.sceneFog.color.setHex(fogHex);
      this.sceneFog.density = intensity * 0.0112;
      this.scene.fog = intensity > 0.01 ? this.sceneFog : null;

      this.ocean.oceanMat.uniforms.uFogColor.value.setHex(fogHex);
      this.ocean.skyMat.uniforms.uFogColor.value.setHex(fogHex);
      this.ocean.oceanMat.uniforms.uFogBoost.value = intensity;
      this.ocean.skyMat.uniforms.uFogBoost.value = intensity;

      // Subtle blind cross-swell drift & compass wander
      const driftAngle = this.windAngle + Math.PI * 0.5 + Math.sin(this.simTime * 0.45) * 0.5;
      this.player.x += Math.sin(driftAngle) * 2.5 * intensity * dt;
      this.player.z += Math.cos(driftAngle) * 2.5 * intensity * dt;
      this.player.heading += Math.sin(this.simTime * 1.35) * 0.19 * intensity * dt;
      this.seaEvent.vortexRoll = Math.sin(this.simTime * 2.2) * 0.07 * intensity;
      this.seaEvent.inDangerZone = true;
    } else {
      // Riptide Squall Cross-Current
      this.scene.fog = null;
      this.ocean.oceanMat.uniforms.uFogBoost.value = 0;
      this.ocean.skyMat.uniforms.uFogBoost.value = 0;

      const cx = Math.sin(this.seaEvent.currentAngle);
      const cz = Math.cos(this.seaEvent.currentAngle);
      this.player.x += cx * 6.2 * intensity * dt;
      this.player.z += cz * 6.2 * intensity * dt;
      this.player.heading += Math.sin(this.simTime * 2.4) * 0.36 * intensity * dt;
      this.seaEvent.vortexRoll = Math.cos(this.simTime * 3.8) * 0.14 * intensity;
      this.seaEvent.inDangerZone = true;

      if (Math.random() < dt * 7 * intensity) {
        this.spawnParticles(
          this.player.x + (Math.random() - 0.5) * 18,
          this.playerVisual.group.position.y + 0.8,
          this.player.z + (Math.random() - 0.5) * 18,
          1,
          'water',
        );
      }
    }
  }

  private drawArchipelagoRadar(): void {
    const canvas = this.radarCanvas;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const maxR = cx - 5;
    const range = 250;
    const scale = maxR / range;

    ctx.clearRect(0, 0, w, h);

    // Parchment-ink sea chart grid rings & rhumb lines
    ctx.strokeStyle = 'rgba(212, 168, 71, 0.22)';
    ctx.lineWidth = 1;
    for (const frac of [0.35, 0.7, 1.0]) {
      ctx.beginPath();
      ctx.arc(cx, cy, maxR * frac, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(212, 168, 71, 0.12)';
    ctx.beginPath();
    ctx.moveTo(cx - maxR, cy);
    ctx.lineTo(cx + maxR, cy);
    ctx.moveTo(cx, cy - maxR);
    ctx.lineTo(cx, cy + maxR);
    ctx.stroke();

    // Archipelago Islands & Fort markers
    for (const isl of this.islands) {
      const ix = cx + (isl.blueprint.x - this.player.x) * scale;
      const iz = cy + (isl.blueprint.z - this.player.z) * scale;
      const d = Math.hypot(ix - cx, iz - cy);
      const clamped = d > maxR - 4 ? (maxR - 4) / d : 1;
      const px = cx + (ix - cx) * clamped;
      const pz = cy + (iz - cy) * clamped;

      ctx.fillStyle = !isl.blueprint.hasFort
        ? 'rgba(212, 168, 71, 0.45)'
        : isl.captured
          ? 'rgba(46, 184, 114, 0.55)'
          : 'rgba(224, 79, 95, 0.52)';
      ctx.beginPath();
      ctx.arc(px, pz, Math.max(4.5, isl.blueprint.radius * scale), 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = !isl.blueprint.hasFort
        ? '#D4A847'
        : isl.captured
          ? '#2EB872'
          : '#E04F5F';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    // Loot crates
    ctx.fillStyle = '#D4A847';
    for (const l of this.loots) {
      const lx = cx + (l.x - this.player.x) * scale;
      const lz = cy + (l.z - this.player.z) * scale;
      if (Math.hypot(lx - cx, lz - cy) < maxR - 3) {
        ctx.fillRect(lx - 2, lz - 2, 4, 4);
      }
    }

    // Active Whirlpool vortex icon on the brass sea chart radar
    if (this.seaEvent.active && this.seaEvent.kind === 'whirlpool') {
      const vx = cx + (this.seaEvent.x - this.player.x) * scale;
      const vz = cy + (this.seaEvent.z - this.player.z) * scale;
      const vd = Math.hypot(vx - cx, vz - cy);
      const vClamped = vd > maxR - 6 ? (maxR - 6) / vd : 1;
      const px = cx + (vx - cx) * vClamped;
      const pz = cy + (vz - cy) * vClamped;
      const vr = Math.max(7, this.seaEvent.radius * scale * 0.72);

      ctx.save();
      ctx.translate(px, pz);
      ctx.rotate(-this.simTime * 2.6);
      ctx.strokeStyle = `rgba(56, 189, 248, ${0.45 + 0.45 * this.seaEvent.intensity})`;
      ctx.lineWidth = 1.6;
      for (let arm = 0; arm < 2; arm++) {
        ctx.beginPath();
        ctx.arc(0, 0, vr, arm * Math.PI, arm * Math.PI + Math.PI * 0.72);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(14, 165, 233, 0.32)';
      ctx.beginPath();
      ctx.arc(0, 0, vr * 0.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Enemy fleet & bosses (faded/obscured at long range during Dense Fog)
    const fogActive = this.seaEvent.active && this.seaEvent.kind === 'dense_fog';
    const maxRadarDetectDist = fogActive ? 140 : 999;

    for (const e of this.enemies) {
      if (e.sinking) continue;
      const worldDist = Math.hypot(e.x - this.player.x, e.z - this.player.z);
      if (worldDist > maxRadarDetectDist) continue;
      const ex = cx + (e.x - this.player.x) * scale;
      const ez = cy + (e.z - this.player.z) * scale;
      const d = Math.hypot(ex - cx, ez - cy);
      const clamped = d > maxR - 3 ? (maxR - 3) / d : 1;
      const px = cx + (ex - cx) * clamped;
      const pz = cy + (ez - cy) * clamped;

      ctx.fillStyle = e.bossType ? '#F59E0B' : '#E04F5F';
      ctx.beginPath();
      ctx.arc(px, pz, e.bossType ? 4.4 : 2.8, 0, Math.PI * 2);
      ctx.fill();
      if (e.bossType) {
        ctx.strokeStyle = '#F3E7CC';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
    }

    // Soft fog veil overlay on radar during Dense Sea Fog
    if (fogActive && this.seaEvent.intensity > 0.05) {
      ctx.fillStyle = `rgba(142, 164, 181, ${(this.seaEvent.intensity * 0.24).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(cx, cy, maxR, 0, Math.PI * 2);
      ctx.fill();
    }

    // Player heading chevron at center
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-this.player.heading + Math.PI);
    ctx.fillStyle = '#F3E7CC';
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.lineTo(4, 4.5);
    ctx.lineTo(0, 2);
    ctx.lineTo(-4, 4.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private handleResize(): void {
    this.isMobile = window.innerWidth < 768;
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (this.phase === 'harbor') {
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        this.startVoyage();
      }
      return;
    }
    if (this.phase !== 'playing') return;

    if (e.code === 'KeyA' || e.code === 'ArrowLeft') this.keys.left = true;
    else if (e.code === 'KeyD' || e.code === 'ArrowRight') this.keys.right = true;
    else if (e.code === 'KeyW' || e.code === 'ArrowUp') {
      const nextSail = Math.min(2, this.player.sailLevel + 1) as 0 | 1 | 2;
      if (nextSail !== this.player.sailLevel) {
        this.player.sailLevel = nextSail;
        this.audio.play('wood_creak', { shipClass: this.playerShipId, intensity: 0.6 });
        if (nextSail === 2) this.audio.play('wind_gust', { shipClass: this.playerShipId });
      }
      this.emitHudSnapshot();
    } else if (e.code === 'KeyS' || e.code === 'ArrowDown') {
      const nextSail = Math.max(0, this.player.sailLevel - 1) as 0 | 1 | 2;
      if (nextSail !== this.player.sailLevel) {
        this.player.sailLevel = nextSail;
        this.audio.play('wood_creak', { shipClass: this.playerShipId, intensity: 0.55 });
      }
      this.emitHudSnapshot();
    } else if (e.code === 'Digit1') this.selectAmmo(0);
    else if (e.code === 'Digit2') this.selectAmmo(1);
    else if (e.code === 'Digit3') this.selectAmmo(2);
    else if (e.code === 'KeyF') this.dropPowderBarrel();
    else if (e.code === 'KeyM') this.triggerMortar();
    else if (e.code === 'KeyR') this.triggerBilgePump();
    else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') this.triggerBrace();
    else if (e.code === 'KeyQ') this.triggerPlayerBroadside(1);
    else if (e.code === 'KeyE') this.triggerPlayerBroadside(-1);
    else if (e.code === 'Space') {
      e.preventDefault();
      this.triggerPlayerBroadside(1);
      this.triggerPlayerBroadside(-1);
    }
  }

  private handleKeyUp(e: KeyboardEvent): void {
    if (e.code === 'KeyA' || e.code === 'ArrowLeft') this.keys.left = false;
    else if (e.code === 'KeyD' || e.code === 'ArrowRight') this.keys.right = false;
  }

  private handlePointerDown(e: PointerEvent): void {
    this.audio.unlock();
    this.camCtrl.isDragging = true;
    this.camCtrl.lastX = e.clientX;
    this.camCtrl.lastY = e.clientY;
    this.camCtrl.downX = e.clientX;
    this.camCtrl.downY = e.clientY;
    this.renderer.domElement.setPointerCapture(e.pointerId);
  }

  private handlePointerMove(e: PointerEvent): void {
    if (!this.camCtrl.isDragging) return;
    const dx = e.clientX - this.camCtrl.lastX;
    const dy = e.clientY - this.camCtrl.lastY;
    this.camCtrl.lastX = e.clientX;
    this.camCtrl.lastY = e.clientY;
    this.camCtrl.targetYaw -= dx * 0.0055;
    this.camCtrl.targetPitch = THREE.MathUtils.clamp(
      this.camCtrl.targetPitch + dy * 0.0045,
      0.14,
      1.32,
    );
  }

  private handlePointerUp(e: PointerEvent): void {
    if (
      this.phase === 'playing' &&
      this.camCtrl.isDragging &&
      Math.hypot(e.clientX - this.camCtrl.downX, e.clientY - this.camCtrl.downY) < 7
    ) {
      this._ndc.x = (e.clientX / window.innerWidth) * 2 - 1;
      this._ndc.y = -(e.clientY / window.innerHeight) * 2 + 1;
      this._raycaster.setFromCamera(this._ndc, this.camera);
      if (this._raycaster.ray.intersectPlane(this._waterPlane, this._clickPt)) {
        const fx = Math.sin(this.player.heading);
        const fz = Math.cos(this.player.heading);
        const dotPort =
          (this._clickPt.x - this.player.x) * fz + (this._clickPt.z - this.player.z) * -fx;
        this.triggerPlayerBroadside(dotPort >= 0 ? 1 : -1);
      }
    }
    this.camCtrl.isDragging = false;
  }

  private handleWheel(e: WheelEvent): void {
    e.preventDefault();
    this.camCtrl.targetDist = THREE.MathUtils.clamp(
      this.camCtrl.targetDist * (1 + e.deltaY * 0.001),
      26,
      175,
    );
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) return;
        const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = window.setTimeout(cb, 80);
    }
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private tick(): void {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;

    const isPaused = this.phase === 'shipyard';
    if (!isPaused) {
      this.simTime += dt;
      this.windAngle += dt * 0.014;
    }

    const preset = WEATHER_PRESETS[this.weatherIdx];
    const windNorm = (preset.wind - 2) / 53;

    // Gentle palm frond wind sway & lighthouse rotation
    if (!isPaused) {
      for (let i = 0; i < this.palmCrowns.length; i++) {
        this.palmCrowns[i].rotation.z =
          Math.sin(this.simTime * (1.8 + windNorm * 2.2) + i) * (0.04 + windNorm * 0.08);
      }
      for (const isl of this.islands) {
        if (isl.lighthouseBeam) {
          isl.lighthouseBeam.rotation.y += dt * 0.72;
        }
        if (isl.flagMesh) {
          isl.flagMesh.rotation.y = Math.sin(this.simTime * 5.2) * 0.24;
        }
      }

      this.seagulls.update(dt, this.simTime, this.player.x, this.player.z);
      if (!preset.isStorm) {
        const nearIsland = this.islands.some(
          (isl) =>
            Math.hypot(this.player.x - isl.blueprint.x, this.player.z - isl.blueprint.z) <
            isl.blueprint.radius + 95,
        );
        const gullDecay = nearIsland ? 1.55 : this.phase === 'harbor' ? 0.85 : 1.0;
        this.seagullCallTimer -= dt * gullDecay;
        if (this.seagullCallTimer <= 0) {
          this.seagullCallTimer = (nearIsland ? 6.5 : 10) + Math.random() * 10;
          this.audio.play('seagull');
        }
      }

      // Dynamic wooden hull & mast timber creaking driven by roll, turning, storm & flooding
      const turnStress = Math.abs(this.player.turnRate) * 1.4;
      const floodStress = this.player.waterLevel * 1.25;
      const stormStress = preset.isStorm ? 0.9 : 0;
      this.woodCreakTimer -= dt * (1 + turnStress + floodStress + stormStress);
      if (this.woodCreakTimer <= 0) {
        const creakIntensity = Math.min(
          1.35,
          0.55 + turnStress * 0.35 + floodStress * 0.4 + (preset.isStorm ? 0.25 : 0),
        );
        this.audio.play('wood_creak', {
          shipClass: this.playerShipId,
          intensity: creakIntensity,
        });
        this.woodCreakTimer = (this.phase === 'playing' ? 4.4 : 6.8) + Math.random() * 4.5;
      }

      // Smoothly modulate continuous wind howl & ocean bow-wash with live ship telemetry
      if (now - this.lastAudioSync > 120) {
        this.lastAudioSync = now;
        this.audio.updateShipAmbience({
          speedNorm: this.phase === 'playing' ? Math.min(1.3, this.player.speed / 12) : 0.25,
          windNorm,
          sailLevel: this.phase === 'playing' ? this.player.sailLevel : 1,
          isStorm: preset.isStorm,
          isSquall:
            this.seaEvent.active &&
            (this.seaEvent.kind === 'squall_current' || this.seaEvent.kind === 'whirlpool'),
          shipClass: this.playerShipId,
        });
      }
    }

    // Dynamic Storm Rain & Lightning
    const flash = this.storm.update(dt, preset.isStorm && !isPaused, this.camera.position, () => {
      this.audio.play('thunder');
    });
    this.ocean.skyMat.uniforms.uLightning.value = flash;
    this.ocean.oceanMat.uniforms.uLightning.value = flash;
    this.dirLight.intensity = this.baseDirIntensity + flash * 3.8;

    // Harbor cinematic showcase vs active voyage physics
    if (this.phase === 'harbor') {
      this.camCtrl.targetYaw += dt * 0.13;
      const s = this.ocean.sampleAt(this.player.x, this.player.z, this.simTime);
      this.playerVisual.group.position.set(this.player.x, s.y - 0.15, this.player.z);
      this._euler.set(s.nz * 0.35, this.player.heading, -s.nx * 0.35, 'YXZ');
      this._quat.setFromEuler(this._euler);
      this.playerVisual.group.quaternion.slerp(this._quat, 0.12);
      this.playerVisual.updateVisuals(dt, this.simTime, 0.88, windNorm);
    } else if (this.phase === 'playing') {
      this.updatePlayerAndCombat(dt, windNorm);
    }

    // Update particles
    let anyParticle = false;
    for (let i = 0; i < this.pCount; i++) {
      if (this.pLife[i] > 0) {
        anyParticle = true;
        this.pLife[i] -= dt;
        this.pPos[i * 3] += this.pVel[i * 3] * dt;
        this.pPos[i * 3 + 1] += this.pVel[i * 3 + 1] * dt;
        this.pPos[i * 3 + 2] += this.pVel[i * 3 + 2] * dt;
        this.pVel[i * 3 + 1] -= this.pGrav[i] * dt;
        if (this.pLife[i] <= 0 || this.pPos[i * 3 + 1] < -2) {
          this.pPos[i * 3 + 1] = -999;
        }
      }
    }
    if (anyParticle) {
      (this.pGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }

    // Frame-rate independent smooth exponential camera damping
    this.camCtrl.yaw = THREE.MathUtils.damp(this.camCtrl.yaw, this.camCtrl.targetYaw, 6, dt);
    this.camCtrl.pitch = THREE.MathUtils.damp(this.camCtrl.pitch, this.camCtrl.targetPitch, 6, dt);
    this.camCtrl.dist = THREE.MathUtils.damp(this.camCtrl.dist, this.camCtrl.targetDist, 6, dt);

    this._v3b.set(
      this.playerVisual.group.position.x,
      this.playerVisual.group.position.y + 3.4,
      this.playerVisual.group.position.z,
    );
    this.camCtrl.targetPos.lerp(this._v3b, 1 - Math.exp(-8 * dt));

    this.cameraShake = Math.max(0, this.cameraShake - dt * 1.9);
    const shk = this.cameraShake * this.cameraShake * 1.5;
    const hd = this.camCtrl.dist * Math.cos(this.camCtrl.pitch);
    const cx = this.camCtrl.targetPos.x + hd * Math.sin(this.camCtrl.yaw) + (Math.random() - 0.5) * shk;
    const cz = this.camCtrl.targetPos.z + hd * Math.cos(this.camCtrl.yaw) + (Math.random() - 0.5) * shk;
    const cy = Math.max(
      this.ocean.sampleAt(cx, cz, this.simTime).y + 2.4,
      this.camCtrl.targetPos.y + this.camCtrl.dist * Math.sin(this.camCtrl.pitch) + (Math.random() - 0.5) * shk,
    );

    this.camera.position.set(cx, cy, cz);
    this.camera.lookAt(this.camCtrl.targetPos);

    this.ocean.oceanMat.uniforms.uGridOffset.value.set(
      Math.round(this.player.x / 4) * 4,
      Math.round(this.player.z / 4) * 4,
    );
    this.ocean.oceanMat.uniforms.uCameraPos.value.copy(this.camera.position);
    this.ocean.oceanMat.uniforms.uTime.value = this.simTime;
    this.ocean.skyMat.uniforms.uTime.value = this.simTime;
    this.ocean.skyDome.position.copy(this.camera.position);

    if (this.phase === 'playing' && now - this.lastRadarDraw > 55) {
      this.lastRadarDraw = now;
      this.drawArchipelagoRadar();
    }
    if (now - this.lastHudEmit > 90) {
      this.lastHudEmit = now;
      this.emitHudSnapshot();
    }

    this.renderer.render(this.scene, this.camera);
    this.scheduleNextFrame();
  }

  private updatePlayerAndCombat(dt: number, windNorm: number): void {
    this.updateSeaEvents(dt);

    const shipCfg = getShipClassConfig(this.playerShipId);
    const playerDmgRatio = THREE.MathUtils.clamp(
      1 - this.player.hp / Math.max(1, this.player.maxHp),
      0,
      1,
    );

    // Realistic hull water leaking & rising bilge water dynamics
    let activeLeaks = 0;
    for (const leak of this.playerVisual.waterLeaks) {
      if (playerDmgRatio >= leak.threshold) activeLeaks++;
    }
    this.player.activeLeaks = activeLeaks;

    this.player.pumpTimer = Math.max(0, this.player.pumpTimer - dt);
    this.player.pumpCd = Math.max(0, this.player.pumpCd - dt);
    this.player.floodWarnCd = Math.max(0, this.player.floodWarnCd - dt);
    this.player.criticalFloodCd = Math.max(0, this.player.criticalFloodCd - dt);

    const armorLeakMult = 1 - Math.min(0.32, (this.upgrades.armor - 1) * 0.08);
    const stormLeakMult = WEATHER_PRESETS[this.weatherIdx].isStorm ? 1.24 : 1.0;
    const whirlpoolLeakMult =
      this.seaEvent.active && this.seaEvent.kind === 'whirlpool' && this.seaEvent.inDangerZone
        ? 1.45
        : 1.0;

    if (activeLeaks > 0) {
      let inflow =
        (activeLeaks * 0.0115 + Math.max(0, playerDmgRatio - 0.18) * 0.016) *
        armorLeakMult *
        stormLeakMult *
        whirlpoolLeakMult;
      if (this.player.pumpTimer > 0) {
        inflow *= 0.35;
      }
      this.player.waterLevel = THREE.MathUtils.clamp(this.player.waterLevel + inflow * dt, 0, 1);
    } else if (this.player.waterLevel > 0) {
      // Intact hull: crew steadily bails remaining bilge water
      this.player.waterLevel = Math.max(0, this.player.waterLevel - 0.048 * dt);
    }

    if (this.player.pumpTimer > 0) {
      this.player.waterLevel = Math.max(0, this.player.waterLevel - 0.22 * dt);
    }

    // Critical full-hull flooding causes gradual structural buckling until pumped or repaired
    if (this.player.waterLevel >= 0.98 && this.phase === 'playing') {
      this.player.hp -= 6.5 * dt;
      if (this.player.criticalFloodCd <= 0) {
        this.player.criticalFloodCd = 2.6;
        this.spawnPopup(this.playerVisual.group.position, 'SU DOLDU! [R] TAHLİYE ET!', 'text-[#38BDF8]');
        this.flashVignette('rgba(56, 189, 248, 0.45)');
      }
      if (this.player.hp <= 0) {
        this.player.hp = 0;
        this.phase = 'gameover';
        const fortsCaptured = this.islands.filter((x) => x.captured).length;
        this.callbacks.onVoyageEnd({
          score: this.score,
          sunkCount: this.sunkCount,
          waveNum: this.waveNum,
          fortsCaptured,
          bossesDefeated: this.bossesDefeated,
        });
        this.emitHudSnapshot();
        return;
      }
    }

    // Waterlogged ship progressively loses speed (up to -52%) & rudder agility (up to -36%)
    const floodSpeedMult = 1 - this.player.waterLevel * 0.52;
    const floodTurnMult = 1 - this.player.waterLevel * 0.36;

    const speedMult = 1 + (this.upgrades.speed - 1) * 0.14;
    const helmPenalty =
      this.seaEvent.active && this.seaEvent.kind === 'dense_fog'
        ? 1 - this.seaEvent.intensity * 0.22
        : this.seaEvent.active && this.seaEvent.kind === 'squall_current'
          ? 1 - this.seaEvent.intensity * 0.18
          : 1;
    const targetTurn =
      ((this.keys.left ? 0.92 : 0) - (this.keys.right ? 0.92 : 0)) *
      shipCfg.turnMult *
      helmPenalty *
      floodTurnMult;
    this.player.turnRate += (targetTurn * speedMult - this.player.turnRate) * Math.min(1, dt * 5.0);
    this.player.heading += this.player.turnRate * dt;

    const fx = Math.sin(this.player.heading);
    const fz = Math.cos(this.player.heading);
    const windAlign = fx * Math.sin(this.windAngle) + fz * Math.cos(this.windAngle);
    const baseSpd =
      this.player.sailLevel === 0 ? 0 : this.player.sailLevel === 1 ? shipCfg.baseSpeed * 0.55 : shipCfg.baseSpeed;
    this.player.speed +=
      (baseSpd * (1 + windAlign * 0.26) * speedMult * floodSpeedMult - this.player.speed) *
      Math.min(1, dt * 2.5);

    this.player.x += fx * this.player.speed * dt;
    this.player.z += fz * this.player.speed * dt;

    // Collide smoothly with all 4 archipelago islands & track island discovery sightings
    for (const isl of this.islands) {
      const minDist = isl.blueprint.radius + 6.0;
      const d = Math.hypot(this.player.x - isl.blueprint.x, this.player.z - isl.blueprint.z);
      if (d < isl.blueprint.radius + 92 && !this.sessionDiscoveredIds.has(isl.blueprint.id)) {
        this.sessionDiscoveredIds.add(isl.blueprint.id);
        this.callbacks.onIslandDiscovered(isl.blueprint.id, isl.blueprint.name);
      }
      if (d < minDist) {
        const nx = (this.player.x - isl.blueprint.x) / (d || 1);
        const nz = (this.player.z - isl.blueprint.z) / (d || 1);
        this.player.x = isl.blueprint.x + nx * minDist;
        this.player.z = isl.blueprint.z + nz * minDist;
      }
    }

    // Soft open-archipelago boundary nudge so player never gets lost infinitely far away
    const distOrigin = Math.hypot(this.player.x, this.player.z);
    if (distOrigin > 340) {
      const pull = (distOrigin - 340) * 0.15;
      this.player.x -= (this.player.x / distOrigin) * pull;
      this.player.z -= (this.player.z / distOrigin) * pull;
    }

    // Wake trail update
    if (this.player.speed > 2.5 && this.simTime - this.player.lastWake > 0.4) {
      this.player.lastWake = this.simTime;
      this.ocean.wakeTrail[this.player.wakeHead].set(
        this.player.x - fx * 6.8,
        this.player.z - fz * 6.8,
        this.simTime,
        Math.min(1.25, this.player.speed / 12),
      );
      this.player.wakeHead = (this.player.wakeHead + 1) % this.ocean.wakeTrail.length;
    }

    // 4-point ocean buoyancy pitch, roll & deeper hull draft as bilge water rises
    const rx = -fz;
    const rz = fx;
    const yBow = this.ocean.sampleAt(this.player.x + fx * 6.6, this.player.z + fz * 6.6, this.simTime).y;
    const yStern = this.ocean.sampleAt(this.player.x - fx * 6.2, this.player.z - fz * 6.2, this.simTime).y;
    const yPort = this.ocean.sampleAt(this.player.x + rx * 2.5, this.player.z + rz * 2.5, this.simTime).y;
    const yStbd = this.ocean.sampleAt(this.player.x - rx * 2.5, this.player.z - rz * 2.5, this.simTime).y;

    const damageListRoll =
      playerDmgRatio > 0.55 ? (playerDmgRatio - 0.55) * 0.2 : 0;
    const floodDraftDrop = this.player.waterLevel * 1.18 * shipCfg.scale;
    const waterListRoll =
      this.player.waterLevel * 0.22 * (1 + 0.28 * Math.sin(this.simTime * 1.5));
    const waterPitchTrim = this.player.waterLevel * 0.075;

    this._v3.set(
      this.player.x,
      (yBow + yStern + yPort + yStbd) * 0.25 - 0.15 - floodDraftDrop,
      this.player.z,
    );
    this.playerVisual.group.position.lerp(this._v3, 0.24);
    this._euler.set(
      -Math.atan2(yBow - yStern, 12.8) + waterPitchTrim,
      this.player.heading,
      Math.atan2(yPort - yStbd, 5.0) -
        this.player.turnRate * 0.16 +
        damageListRoll +
        waterListRoll +
        this.seaEvent.vortexRoll,
      'YXZ',
    );
    this._quat.setFromEuler(this._euler);
    this.playerVisual.group.quaternion.slerp(this._quat, 0.16);

    const sailScaleY = this.player.sailLevel === 0 ? 0.16 : this.player.sailLevel === 1 ? 0.62 : 1.0;
    this.playerVisual.setDamageRatio(playerDmgRatio);
    this.playerVisual.setFloodLevel(this.player.waterLevel, this.player.pumpTimer > 0);
    this.playerVisual.updateVisuals(dt, this.simTime, sailScaleY, windNorm);

    // Cooldowns
    this.player.portCooldown = Math.max(0, this.player.portCooldown - dt);
    this.player.stbdCooldown = Math.max(0, this.player.stbdCooldown - dt);
    this.player.barrelCd = Math.max(0, this.player.barrelCd - dt);
    this.player.braceCd = Math.max(0, this.player.braceCd - dt);
    this.player.braceTimer = Math.max(0, this.player.braceTimer - dt);
    this.player.ramCd = Math.max(0, this.player.ramCd - dt);
    this.player.mortarCd = Math.max(0, this.player.mortarCd - dt);
    this.muzzleFlashLight.intensity = Math.max(0, this.muzzleFlashLight.intensity - dt * 28);

    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 0;
    }

    // Dynamic dark smoke & pressurized hull leak sprays / bilge pump discharge
    this.emitHullBreachSmoke(this.playerVisual, playerDmgRatio, dt, true);
    this.emitHullWaterLeaks(
      this.playerVisual,
      this.player.waterLevel,
      dt,
      true,
      this.player.pumpTimer > 0,
    );

    // Periodic drifting treasure crate at Merchant Cove
    this.coveLootTimer -= dt;
    if (this.coveLootTimer <= 0 && this.loots.length < 5) {
      this.coveLootTimer = 26;
      const cove = ARCHIPELAGO_ISLANDS.find((i) => i.id === 'merchant');
      if (cove) {
        const a = Math.random() * Math.PI * 2;
        this.spawnLoot(cove.x + Math.cos(a) * 32, cove.z + Math.sin(a) * 32, 65 + this.waveNum * 10, false);
      }
    }

    this.ocean.oceanMat.uniforms.uShipPos.value.copy(this.playerVisual.group.position);
    this.ocean.oceanMat.uniforms.uShipDir.value.set(fx, fz);
    this.ocean.oceanMat.uniforms.uShipSpeed.value = Math.min(1.3, this.player.speed / 12);

    // Update Enemies
    let aliveEnemies = 0;
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (e.sinking) {
        e.sinkProgress += dt * 0.44;
        e.visual.group.position.y -= dt * 3.8;
        e.visual.group.rotation.z += dt * 0.52;
        e.visual.group.rotation.x += dt * 0.28;
        e.barEl.style.display = 'none';
        if (e.sinkProgress >= 1.45) {
          this.scene.remove(e.visual.group);
          if (e.barEl.parentNode) e.barEl.parentNode.removeChild(e.barEl);
          this.enemies.splice(i, 1);
        }
        continue;
      }
      aliveEnemies++;

      e.slowTimer = Math.max(0, e.slowTimer - dt);
      if (e.burnTimer > 0) {
        e.burnTimer -= dt;
        e.hp -= 13 * dt;
        if (Math.random() < 0.22) {
          this.spawnParticles(e.x, e.visual.group.position.y + 3.2, e.z, 2, 'fire');
        }
        if (e.hp <= 0) {
          this.registerEnemyKill(e, 'YANARAK BATTI!');
          continue;
        }
      }

      const toPx = this.player.x - e.x;
      const toPz = this.player.z - e.z;
      const distP = Math.hypot(toPx, toPz) || 1;
      const angleToP = Math.atan2(toPx, toPz);
      const desiredAngle =
        distP > 68
          ? angleToP
          : distP < 38
            ? angleToP + Math.PI * 0.72 * e.orbitDir
            : angleToP + Math.PI * 0.5 * e.orbitDir;
      let diff = desiredAngle - e.heading;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      e.heading += Math.sign(diff) * Math.min(Math.abs(diff), 0.72 * dt);

      const enemyDmgRatio = THREE.MathUtils.clamp(1 - e.hp / Math.max(1, e.maxHp), 0, 1);
      const enemyWaterLevel = THREE.MathUtils.clamp((enemyDmgRatio - 0.2) / 0.8, 0, 1);
      const effSpd = e.speed * (e.slowTimer > 0 ? 0.36 : 1.0) * (1 - enemyWaterLevel * 0.28);
      const efx = Math.sin(e.heading);
      const efz = Math.cos(e.heading);
      e.x += efx * effSpd * dt;
      e.z += efz * effSpd * dt;

      // Keep enemies clear of all 4 islands
      for (const isl of this.islands) {
        const minD = isl.blueprint.radius + 8.5 * e.scale;
        const edi = Math.hypot(e.x - isl.blueprint.x, e.z - isl.blueprint.z);
        if (edi < minD) {
          e.x = isl.blueprint.x + ((e.x - isl.blueprint.x) / (edi || 1)) * minD;
          e.z = isl.blueprint.z + ((e.z - isl.blueprint.z) / (edi || 1)) * minD;
        }
      }

      const es = this.ocean.sampleAt(e.x, e.z, this.simTime);
      const enemyList =
        (enemyDmgRatio > 0.55 ? (enemyDmgRatio - 0.55) * 0.22 : 0) * e.orbitDir +
        enemyWaterLevel * 0.16 * e.orbitDir;
      const enemyDraftDrop = enemyWaterLevel * 0.85 * e.scale;
      this._v3.set(e.x, es.y - 0.12 - enemyDraftDrop, e.z);
      e.visual.group.position.lerp(this._v3, 0.18);
      this._euler.set(es.nz * 0.38 + enemyWaterLevel * 0.06, e.heading, -es.nx * 0.38 + enemyList, 'YXZ');
      this._quat.setFromEuler(this._euler);
      e.visual.group.quaternion.slerp(this._quat, 0.12);
      e.visual.setDamageRatio(enemyDmgRatio);
      e.visual.setFloodLevel(enemyWaterLevel, false);
      e.visual.updateVisuals(dt, this.simTime, e.slowTimer > 0 ? 0.42 : 0.96, windNorm);
      this.emitHullBreachSmoke(e.visual, enemyDmgRatio, dt, false);
      this.emitHullWaterLeaks(e.visual, enemyWaterLevel, dt, false, false);

      // Ramming (Mahmuz) — enhanced with Armor Lv.3+ steel prow!
      if (this.player.ramCd <= 0 && this.player.speed > 10.2 && distP < 7.6 + 5.2 * e.scale) {
        this.player.ramCd = 1.8;
        const prowBonus = this.upgrades.armor >= 3 ? 1.45 : 1.0;
        const ramDmg = Math.round((44 + (this.upgrades.damage - 1) * 14) * prowBonus);
        e.hp -= ramDmg;
        this.spawnParticles((this.player.x + e.x) * 0.5, 2.4, (this.player.z + e.z) * 0.5, 18, 'fire');
        this.audio.play('hit');
        this.cameraShake = Math.max(this.cameraShake, 0.72);
        this.spawnPopup(
          e.visual.group.position,
          this.upgrades.armor >= 3 ? `ÇELİK MAHMUZ! -${ramDmg}` : `MAHMUZ! -${ramDmg}`,
          'text-[#D4A847]',
        );
        if (e.hp <= 0) {
          this.registerEnemyKill(e, 'PARÇALANDI!');
          continue;
        }
      }

      // Enemy broadside AI
      e.fireCd -= dt;
      if (e.fireCd <= 0 && distP < 88) {
        const portDot = (toPx / distP) * efz + (toPz / distP) * -efx;
        if (Math.abs(portDot) > 0.64) {
          this.fireBroadside(false, portDot > 0 ? 1 : -1, e);
          e.fireCd = (e.bossType ? 2.6 : 3.2) + Math.random() * 1.6;
        }
      }

      // Leviathan boss mortar barrage
      if (e.hasMortar) {
        e.mortarCd -= dt;
        if (e.mortarCd <= 0 && distP < 135 && distP > 36) {
          e.mortarCd = 6.8;
          const ft = 1.8;
          const m = new THREE.Mesh(this.ballGeo, this.fireBallMat);
          m.scale.setScalar(1.3);
          m.position.set(e.x, e.visual.group.position.y + 4.5, e.z);
          this.scene.add(m);
          this.cannonballs.push({
            mesh: m,
            isPlayer: false,
            isMortar: true,
            ammo: 'fire',
            dmg: 22,
            vx: (this.player.x - e.x) / ft,
            vy: (0.5 * 18 * ft * ft - 4.5) / ft,
            vz: (this.player.z - e.z) / ft,
            life: ft + 0.4,
          });
          this.audio.play('mortar');
        }
      }
    }

    if (aliveEnemies === 0 && this.enemies.length === 0) {
      this.waveNum++;
      this.spawnEnemyWave(this.waveNum);
    }

    // Update Cannonballs
    for (let i = this.cannonballs.length - 1; i >= 0; i--) {
      const cb = this.cannonballs[i];
      cb.life -= dt;
      cb.vy -= 18.0 * dt;
      const p = cb.mesh.position;
      p.x += cb.vx * dt;
      p.y += cb.vy * dt;
      p.z += cb.vz * dt;
      let hit = false;

      if (cb.isPlayer) {
        // Check Coastal Forts
        for (const isl of this.islands) {
          if (!isl.blueprint.hasFort || isl.captured) continue;
          if (Math.hypot(p.x - isl.blueprint.x, p.z - isl.blueprint.z) < isl.blueprint.radius * 0.88 && p.y < 28) {
            hit = true;
            isl.hp -= cb.dmg;
            this.spawnParticles(p.x, p.y, p.z, 16, 'fire');
            this.audio.play('hit');
            this.spawnPopup(p, `KALE -${cb.dmg}`, 'text-[#D4A847]');
            if (isl.hp <= 0) {
              isl.hp = 0;
              isl.captured = true;
              if (isl.flagMat) isl.flagMat.color.setHex(0x2eb872);
              if (isl.barEl) {
                const nEl = isl.barEl.querySelector('.fort-name');
                if (nEl) nEl.textContent = `DOST · ${isl.blueprint.name}`;
              }
              this.gold += 220;
              this.score += 1250;
              this.spawnParticles(isl.blueprint.x, 15, isl.blueprint.z, 32, 'fire');
              this.audio.play('capture');
              if (!this.sessionDiscoveredIds.has(isl.blueprint.id)) {
                this.sessionDiscoveredIds.add(isl.blueprint.id);
                this.callbacks.onIslandDiscovered(isl.blueprint.id, isl.blueprint.name);
              }
              this.callbacks.onFortConquered(
                isl.blueprint.id,
                isl.blueprint.name,
                isl.blueprint.bonusLabel,
              );
              this.callbacks.onBanner({
                id: ++this.bannerSeq,
                subtitle: 'KALE ELE GEÇİRİLDİ',
                title: `${isl.blueprint.name} · ${isl.blueprint.bonusLabel}`,
                tone: 'emerald',
              });

              const totalForts = this.islands.filter((x) => x.blueprint.hasFort).length;
              const capturedCount = this.islands.filter((x) => x.captured).length;
              if (capturedCount === totalForts && !this.allFortsBonusClaimed) {
                this.allFortsBonusClaimed = true;
                this.gold += 350;
                this.score += 2000;
                this.callbacks.onToast('Tüm Takımada Kaleleri fethedildi! +350 Altın');
                if (!this.enemies.some((en) => !en.sinking && en.bossType)) {
                  this.spawnBoss('leviathan');
                }
              }
              this.emitHudSnapshot();
            }
            break;
          }
        }

        // Check Enemy Ships
        if (!hit) {
          for (const e of this.enemies) {
            if (e.sinking) continue;
            const distC = Math.hypot(p.x - e.x, p.z - e.z);
            if (distC < (cb.isMortar ? 11.8 : 7.4) * e.scale && Math.abs(p.y - e.visual.group.position.y) < 9.0) {
              hit = true;
              const isCrit = !cb.isMortar && distC < 3.0 * e.scale;
              const dealt = isCrit ? Math.round(cb.dmg * 1.7) : cb.dmg;
              e.hp -= dealt;
              if (cb.ammo === 'chain') {
                e.slowTimer = 6.2;
                this.spawnPopup(p, `YAVAŞLADI -${dealt}`, 'text-[#38BDF8]');
              } else if (cb.ammo === 'fire') {
                e.burnTimer = 5.6;
                this.spawnPopup(p, `${cb.isMortar ? 'HAVAN! -' : 'ALEV! -'}${dealt}`, 'text-orange-400');
              } else if (isCrit) {
                this.spawnPopup(p, `KRİTİK! -${dealt}`, 'text-[#D4A847]');
              } else {
                this.spawnPopup(p, `-${dealt}`, 'text-[#F3E7CC]');
              }
              this.spawnParticles(p.x, p.y, p.z, isCrit || cb.isMortar ? 18 : 11, 'fire');
              this.audio.play('hit');
              if (e.hp <= 0) {
                this.registerEnemyKill(e, `${e.name.toUpperCase()} BATTI!`);
              }
              break;
            }
          }
        }
      } else {
        // Enemy projectile hitting Player
        if (
          Math.hypot(p.x - this.player.x, p.z - this.player.z) < 6.4 &&
          Math.abs(p.y - this.playerVisual.group.position.y) < 7.0
        ) {
          hit = true;
          const armorDr = 1 - Math.min(0.28, (this.upgrades.armor - 1) * 0.06);
          const braceDr = this.player.braceTimer > 0 ? 0.35 : 1.0;
          const finalDmg = Math.max(2, Math.round(cb.dmg * armorDr * braceDr));
          this.player.hp -= finalDmg;

          // Hull impacts open seams & force immediate seawater ingress into the hold
          const nextDmgRatio = THREE.MathUtils.clamp(
            1 - Math.max(0, this.player.hp) / Math.max(1, this.player.maxHp),
            0,
            1,
          );
          if (nextDmgRatio >= 0.14) {
            const ingressBoost = (0.032 + (finalDmg / Math.max(1, this.player.maxHp)) * 0.34) * armorDr;
            this.player.waterLevel = Math.min(1, this.player.waterLevel + ingressBoost);
            this.spawnParticles(p.x, this.playerVisual.group.position.y + 0.9, p.z, 8, 'water');
            if (this.player.floodWarnCd <= 0 && this.player.waterLevel >= 0.12) {
              this.player.floodWarnCd = 8.5;
              this.callbacks.onToast('Gövde hasar aldı — su sızmaya başladı! [R] ile tahliye et.');
            }
          }

          this.spawnParticles(p.x, p.y, p.z, 12, 'fire');
          this.audio.play('hit');
          if (finalDmg >= 12) {
            this.audio.play('wood_creak', { shipClass: this.playerShipId, intensity: 1.25 });
          }
          this.flashVignette(
            this.player.braceTimer > 0 ? 'rgba(56, 189, 248, 0.45)' : 'rgba(224, 79, 95, 0.56)',
          );
          this.cameraShake = Math.max(this.cameraShake, this.player.braceTimer > 0 ? 0.22 : 0.52);
          this.spawnPopup(
            p,
            this.player.braceTimer > 0 ? `SİPER -${finalDmg}` : `-${finalDmg}`,
            this.player.braceTimer > 0 ? 'text-[#38BDF8]' : 'text-[#E04F5F]',
          );

          if (this.player.hp <= 0) {
            this.player.hp = 0;
            this.phase = 'gameover';
            const fortsCaptured = this.islands.filter((x) => x.captured).length;
            this.callbacks.onVoyageEnd({
              score: this.score,
              sunkCount: this.sunkCount,
              waveNum: this.waveNum,
              fortsCaptured,
              bossesDefeated: this.bossesDefeated,
            });
          }
          this.emitHudSnapshot();
        }
      }

      const wy = this.ocean.sampleAt(p.x, p.z, this.simTime).y;
      if (!hit && p.y <= wy) {
        hit = true;
        this.spawnParticles(p.x, wy + 0.5, p.z, 10, 'water');
        this.ocean.triggerSplash(p.x, p.z, this.simTime);
        this.audio.play('splash');
      }

      if (hit || cb.life <= 0) {
        this.scene.remove(cb.mesh);
        this.cannonballs.splice(i, 1);
      }
    }

    // Loot Crates
    for (let i = this.loots.length - 1; i >= 0; i--) {
      const l = this.loots[i];
      l.age += dt;
      l.mesh.position.set(
        l.x,
        this.ocean.sampleAt(l.x, l.z, this.simTime).y + 0.55 + Math.sin(this.simTime * 3 + i) * 0.24,
        l.z,
      );
      l.mesh.rotation.y += dt * 1.4;
      if (Math.hypot(l.x - this.player.x, l.z - this.player.z) < 13.5) {
        this.gold += l.gold;
        this.score += l.gold * 2;
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + l.heal);
        this.player.waterLevel = Math.max(0, this.player.waterLevel - 0.18);
        this.audio.play('loot');
        this.flashVignette('rgba(212, 168, 71, 0.34)');
        this.spawnPopup(l.mesh.position, `+${l.gold} ALTIN · +${l.heal} HP`, 'text-[#D4A847]');
        this.scene.remove(l.mesh);
        this.loots.splice(i, 1);
        this.emitHudSnapshot();
      } else if (l.age > 42) {
        this.scene.remove(l.mesh);
        this.loots.splice(i, 1);
      }
    }

    // Powder Barrels
    for (let i = this.barrels.length - 1; i >= 0; i--) {
      const b = this.barrels[i];
      b.age += dt;
      const wy = this.ocean.sampleAt(b.x, b.z, this.simTime).y;
      b.mesh.position.set(b.x, wy + 0.35, b.z);
      let exploded = false;
      for (const e of this.enemies) {
        if (!e.sinking && Math.hypot(e.x - b.x, e.z - b.z) < 10.8 * e.scale) {
          exploded = true;
          const blast = 68 + (this.upgrades.damage - 1) * 16;
          e.hp -= blast;
          e.burnTimer = 4.2;
          this.spawnParticles(b.x, wy + 2, b.z, 26, 'fire');
          this.spawnParticles(b.x, wy + 1, b.z, 16, 'water');
          this.ocean.triggerSplash(b.x, b.z, this.simTime);
          this.audio.play('cannon');
          this.cameraShake = Math.max(this.cameraShake, 0.82);
          this.spawnPopup(e.visual.group.position, `BARUT! -${blast}`, 'text-[#E04F5F]');
          if (e.hp <= 0) this.registerEnemyKill(e, 'HAVAYA UÇTU!');
          break;
        }
      }
      if (exploded || b.age > 24) {
        this.scene.remove(b.mesh);
        this.barrels.splice(i, 1);
      }
    }

    // Coastal Forts AI & Friendly Repair Haven
    for (const isl of this.islands) {
      if (!isl.blueprint.hasFort) continue;
      const distPF = Math.hypot(this.player.x - isl.blueprint.x, this.player.z - isl.blueprint.z);
      if (!isl.captured) {
        isl.fireCd -= dt;
        if (isl.fireCd <= 0 && distPF < 104) {
          isl.fireCd = 3.5;
          const ft = 1.65;
          const m = new THREE.Mesh(this.ballGeo, this.enemyBallMat);
          m.position.set(isl.blueprint.x, 16, isl.blueprint.z);
          this.scene.add(m);
          this.cannonballs.push({
            mesh: m,
            isPlayer: false,
            ammo: 'iron',
            dmg: 16,
            vx: (this.player.x - isl.blueprint.x) / ft,
            vy: (0.5 * 18 * ft * ft - 16) / ft,
            vz: (this.player.z - isl.blueprint.z) / ft,
            life: 2.6,
          });
          this.audio.play('cannon');
        }
      } else if (distPF < 58 && (this.player.hp < this.player.maxHp || this.player.waterLevel > 0.02)) {
        isl.healTick += dt;
        if (isl.healTick >= 1.0) {
          isl.healTick = 0;
          const healAmt = isl.blueprint.bonusType === 'repair' ? 14 : 9;
          this.player.hp = Math.min(this.player.maxHp, this.player.hp + healAmt);
          this.player.waterLevel = Math.max(0, this.player.waterLevel - 0.16);
          this.spawnPopup(this.playerVisual.group.position, `+${healAmt} TAMİR & TAHLİYE`, 'text-[#2EB872]');
        }
      }

      // Project floating fort HP bar
      if (isl.barEl) {
        this._v3.set(isl.blueprint.x, isl.blueprint.cliffHeight + 20, isl.blueprint.z).project(this.camera);
        if (this._v3.z > 1 || distPF > 220 || this._v3.x < -1.05 || this._v3.x > 1.05) {
          isl.barEl.style.display = 'none';
        } else {
          isl.barEl.style.display = 'flex';
          const px = (this._v3.x * 0.5 + 0.5) * window.innerWidth;
          const py = (-this._v3.y * 0.5 + 0.5) * window.innerHeight;
          isl.barEl.style.transform = `translate3d(${px}px, ${py}px, 0) translate(-50%, -100%)`;
          const fill = isl.barEl.querySelector('.fort-fill') as HTMLElement | null;
          if (fill) {
            fill.style.width = `${isl.captured ? 100 : Math.max(0, Math.round((isl.hp / isl.maxHp) * 100))}%`;
            fill.style.backgroundColor = isl.captured ? '#2EB872' : '#E04F5F';
          }
        }
      }
    }

    // Mortar reticle & floating wreckage
    if (this.mortarTarget.active) {
      this.mortarTarget.timer -= dt;
      this.mortarRing.position.set(
        this.mortarTarget.x,
        this.ocean.sampleAt(this.mortarTarget.x, this.mortarTarget.z, this.simTime).y + 0.75,
        this.mortarTarget.z,
      );
      const sc = 0.84 + 0.28 * Math.sin(this.simTime * 14);
      this.mortarRing.scale.set(sc, sc, 1);
      this.mortarRingMat.opacity = Math.min(0.85, this.mortarTarget.timer);
      if (this.mortarTarget.timer <= 0) {
        this.mortarTarget.active = false;
        this.mortarRingMat.opacity = 0;
      }
    }

    for (let i = this.wrecks.length - 1; i >= 0; i--) {
      const w = this.wrecks[i];
      w.age += dt;
      w.mesh.position.y = this.ocean.sampleAt(w.x, w.z, this.simTime).y + 0.12;
      if (w.age > 20) {
        this.scene.remove(w.mesh);
        this.wrecks.splice(i, 1);
      }
    }

    // GPU-composited floating enemy HP bars
    for (const e of this.enemies) {
      if (e.sinking) continue;
      this._v3
        .set(e.visual.group.position.x, e.visual.group.position.y + 14.5 * e.scale, e.visual.group.position.z)
        .project(this.camera);
      if (this._v3.z > 1 || this._v3.x < -1.05 || this._v3.x > 1.05 || this._v3.y < -1.05 || this._v3.y > 1.05) {
        e.barEl.style.display = 'none';
      } else {
        e.barEl.style.display = 'flex';
        const px = (this._v3.x * 0.5 + 0.5) * window.innerWidth;
        const py = (-this._v3.y * 0.5 + 0.5) * window.innerHeight;
        e.barEl.style.transform = `translate3d(${px}px, ${py}px, 0) translate(-50%, -100%)`;
        const fill = e.barEl.querySelector('.hp-fill') as HTMLElement | null;
        if (fill) fill.style.width = `${Math.max(0, Math.round((e.hp / e.maxHp) * 100))}%`;
        const status = e.barEl.querySelector('.status-tag');
        if (status) {
          status.textContent = e.burnTimer > 0 ? '[YANIK]' : e.slowTimer > 0 ? '[ZİNCİR]' : '';
        }
      }
    }
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    if (this.vignetteTimer) window.clearTimeout(this.vignetteTimer);

    window.removeEventListener('resize', this.onResizeBound);
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);

    if (this.renderer) {
      const dom = this.renderer.domElement;
      dom.removeEventListener('pointerdown', this.onPointerDownBound);
      dom.removeEventListener('pointermove', this.onPointerMoveBound);
      dom.removeEventListener('pointerup', this.onPointerUpBound);
      dom.removeEventListener('pointercancel', this.onPointerCancelBound);
      dom.removeEventListener('wheel', this.onWheelBound);
      dom.removeEventListener('webglcontextlost', this.onContextLostBound);
      dom.removeEventListener('webglcontextrestored', this.onContextRestoredBound);
      if (dom.parentNode) dom.parentNode.removeChild(dom);
      this.renderer.dispose();
    }

    this.resetWorldEntities();
    for (const isl of this.islands) {
      if (isl.barEl && isl.barEl.parentNode) isl.barEl.parentNode.removeChild(isl.barEl);
    }
    this.ocean?.dispose();
    this.seagulls?.dispose();
    this.storm?.dispose();
    this.textures?.dispose();
    this.envTex?.dispose();
    this.audio.dispose();

    this.ballGeo.dispose();
    this.playerBallMat.dispose();
    this.chainBallMat.dispose();
    this.fireBallMat.dispose();
    this.enemyBallMat.dispose();
    this.lootGeo.dispose();
    this.lootMat.dispose();
    this.barrelGeo.dispose();
    this.barrelMat.dispose();
    this.plankGeo.dispose();
    this.plankMat.dispose();
    this.mortarRingMat.dispose();
    this.whirlpoolGeo?.dispose();
    this.whirlpoolMat?.dispose();
    this.pGeo?.dispose();
    this.pMat?.dispose();
  }
}
