import * as THREE from 'three';
import { ProceduralTexturePack } from './textures';
import { BossTypeId, UpgradeLevels } from './types';

export interface WarshipBuildConfig {
  scale: number;
  masts: 1 | 2 | 3;
  hullColor: number;
  trimColor: number;
  sailColor: number;
  flagColor: number;
  baseCannonsPerSide: number;
  isPlayer?: boolean;
  bossType?: BossTypeId;
}

export interface HullBreachAnchor {
  threshold: number;
  hasBreachHole: boolean;
  localPos: THREE.Vector3;
  localNormal: THREE.Vector3;
  active: boolean;
}

export interface WaterLeakAnchor {
  threshold: number;
  localPos: THREE.Vector3;
  localNormal: THREE.Vector3;
  active: boolean;
}

export interface CannonMount {
  mesh: THREE.Mesh;
  baseX: number;
  origX: number;
  side: 1 | -1;
}

export interface WarshipVisual {
  group: THREE.Group;
  sails: THREE.Mesh[];
  bonusSails: THREE.Mesh[];
  sailMaterial: THREE.MeshStandardMaterial;
  flagMesh: THREE.Mesh;
  speedPennants: THREE.Mesh[];
  portCannons: CannonMount[];
  stbdCannons: CannonMount[];
  extraCannonsTier1: THREE.Object3D[];
  extraCannonsTier2: THREE.Object3D[];
  armorTier1: THREE.Object3D[];
  armorTier2: THREE.Object3D[];
  armorTier3: THREE.Object3D[];
  armorTier4: THREE.Object3D[];
  damageBreaches: HullBreachAnchor[];
  waterLeaks: WaterLeakAnchor[];
  damageRatio: number;
  waterLevel: number;
  portRecoil: number;
  stbdRecoil: number;
  applyUpgrades: (upgrades: UpgradeLevels, textures: ProceduralTexturePack) => void;
  setDamageRatio: (ratio: number) => void;
  setFloodLevel: (level: number, isPumping?: boolean) => void;
  updateVisuals: (dt: number, simTime: number, sailScaleY: number, windFactor: number) => void;
}

/**
 * Builds a sculpted naval cannon barrel via LatheGeometry with cascabel breech knob,
 * tapered chase, raised astragal reinforcement bands, and flared heavy muzzle lip.
 * Oriented so the muzzle faces +X.
 */
function createCannonBarrelGeometry(
  length: number,
  breechR: number,
  muzzleR: number,
  bandCount: 1 | 2 | 3,
): THREE.LatheGeometry {
  const half = length * 0.5;
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.001, -half - breechR * 0.42),
    new THREE.Vector2(breechR * 0.42, -half - breechR * 0.32),
    new THREE.Vector2(breechR * 0.28, -half - breechR * 0.1),
    new THREE.Vector2(breechR * 1.12, -half),
    new THREE.Vector2(breechR * 1.14, -half + length * 0.08),
    new THREE.Vector2(breechR * 0.96, -half + length * 0.12),
  ];

  // Add raised reinforcement rings along the chase
  for (let b = 0; b < bandCount; b++) {
    const t = 0.28 + (b / Math.max(1, bandCount)) * 0.44;
    const y = -half + length * t;
    const r = THREE.MathUtils.lerp(breechR * 0.94, muzzleR * 0.96, t);
    pts.push(new THREE.Vector2(r, y - length * 0.025));
    pts.push(new THREE.Vector2(r * 1.16, y));
    pts.push(new THREE.Vector2(r, y + length * 0.025));
  }

  // Taper to neck, bold flared muzzle swell, and recessed bore mouth
  pts.push(new THREE.Vector2(muzzleR * 0.88, half - length * 0.13));
  pts.push(new THREE.Vector2(muzzleR * 1.24, half - length * 0.05));
  pts.push(new THREE.Vector2(muzzleR * 1.18, half));
  pts.push(new THREE.Vector2(muzzleR * 0.62, half));
  pts.push(new THREE.Vector2(muzzleR * 0.54, half - length * 0.12));
  pts.push(new THREE.Vector2(0.001, half - length * 0.12));

  const geo = new THREE.LatheGeometry(pts, 10);
  geo.rotateZ(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function createSiegeMortarGeometry(sc: number): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.001, -0.62 * sc),
    new THREE.Vector2(0.36 * sc, -0.58 * sc),
    new THREE.Vector2(0.42 * sc, -0.25 * sc),
    new THREE.Vector2(0.46 * sc, -0.14 * sc),
    new THREE.Vector2(0.39 * sc, -0.04 * sc),
    new THREE.Vector2(0.37 * sc, 0.42 * sc),
    new THREE.Vector2(0.48 * sc, 0.54 * sc),
    new THREE.Vector2(0.45 * sc, 0.66 * sc),
    new THREE.Vector2(0.28 * sc, 0.66 * sc),
    new THREE.Vector2(0.24 * sc, 0.22 * sc),
    new THREE.Vector2(0.001, 0.22 * sc),
  ];
  const geo = new THREE.LatheGeometry(pts, 12);
  geo.computeVertexNormals();
  return geo;
}

export function createDetailedWarship(
  cfg: WarshipBuildConfig,
  textures: ProceduralTexturePack,
): WarshipVisual {
  const g = new THREE.Group();
  const sc = cfg.scale;

  const isGhost = cfg.bossType === 'flying_wraith';
  const isLeviathan = cfg.bossType === 'leviathan';

  const hullMat = new THREE.MeshStandardMaterial({
    color: cfg.hullColor,
    map: textures.woodPlanks,
    roughness: 0.78,
    metalness: 0.06,
  });

  const deckMat = new THREE.MeshStandardMaterial({
    color: 0xb68a5c,
    map: textures.deckPlanks,
    roughness: 0.74,
    metalness: 0.04,
  });

  const trimMat = new THREE.MeshStandardMaterial({
    color: cfg.trimColor,
    roughness: 0.34,
    metalness: 0.72,
  });

  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x2a3544,
    roughness: 0.36,
    metalness: 0.84,
  });

  const bronzeCannonMat = new THREE.MeshStandardMaterial({
    color: 0xd19c3f,
    roughness: 0.25,
    metalness: 0.9,
  });

  const gildedCannonMat = new THREE.MeshStandardMaterial({
    color: 0xf7cf5c,
    map: textures.goldArmor,
    roughness: 0.2,
    metalness: 0.94,
  });

  const steelArmorMat = new THREE.MeshStandardMaterial({
    color: 0xc2d0e0,
    map: textures.ironArmor,
    roughness: 0.26,
    metalness: 0.9,
  });

  const goldArmorMat = new THREE.MeshStandardMaterial({
    color: 0xfad873,
    map: textures.goldArmor,
    roughness: 0.2,
    metalness: 0.94,
  });

  const mastWoodMat = new THREE.MeshStandardMaterial({
    color: 0x7c502b,
    roughness: 0.76,
    metalness: 0.05,
  });

  const windowGlowMat = new THREE.MeshBasicMaterial({
    color: isGhost ? 0x34d399 : 0xfde68a,
  });

  // 1. Primary Silhouette: Tapered Beveled Planked Hull
  const shape = new THREE.Shape();
  shape.moveTo(0, 7.8 * sc);
  shape.quadraticCurveTo(2.25 * sc, 4.6 * sc, 2.65 * sc, 0.5 * sc);
  shape.lineTo(2.25 * sc, -6.8 * sc);
  shape.lineTo(-2.25 * sc, -6.8 * sc);
  shape.lineTo(-2.65 * sc, 0.5 * sc);
  shape.quadraticCurveTo(-2.25 * sc, 4.6 * sc, 0, 7.8 * sc);

  const hullGeo = new THREE.ExtrudeGeometry(shape, {
    depth: 2.25 * sc,
    bevelEnabled: true,
    bevelThickness: 0.22 * sc,
    bevelSize: 0.16 * sc,
    bevelSegments: 2,
  });
  hullGeo.rotateX(Math.PI / 2);
  const hp = hullGeo.attributes.position;
  for (let i = 0; i < hp.count; i++) {
    const vy = hp.getY(i);
    const vz = hp.getZ(i);
    const depthT = THREE.MathUtils.clamp((0.2 - vy) / (2.4 * sc), 0, 1);
    const bowLift = Math.max(0, (vz - 1.8 * sc) / (6.0 * sc)) * 0.58 * sc;
    const sternLift = Math.max(0, (-vz - 2.2 * sc) / (4.8 * sc)) * 0.35 * sc;
    hp.setXYZ(i, hp.getX(i) * (1 - depthT * 0.44), vy + bowLift + sternLift, vz);
  }
  hullGeo.computeVertexNormals();
  const hullMesh = new THREE.Mesh(hullGeo, hullMat);
  hullMesh.position.y = 1.6 * sc;
  hullMesh.castShadow = true;
  hullMesh.receiveShadow = true;
  g.add(hullMesh);

  // 2. Main Deck & Gunwale Bulwarks (Secondary Read)
  const deck = new THREE.Mesh(new THREE.BoxGeometry(4.2 * sc, 0.24 * sc, 11.4 * sc), deckMat);
  deck.position.set(0, 1.85 * sc, -0.4 * sc);
  deck.receiveShadow = true;
  g.add(deck);

  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.24 * sc, 0.65 * sc, 10.6 * sc), trimMat);
    rail.position.set(side * 2.25 * sc, 2.25 * sc, -0.5 * sc);
    g.add(rail);
  }

  // 3. Raised Sterncastle Gallery & Captain's Cabin Windows
  const stern = new THREE.Mesh(new THREE.BoxGeometry(4.1 * sc, 1.85 * sc, 4.3 * sc), hullMat);
  stern.position.set(0, 2.65 * sc, -4.55 * sc);
  stern.castShadow = true;
  g.add(stern);

  const sternDeck = new THREE.Mesh(new THREE.BoxGeometry(4.28 * sc, 0.22 * sc, 4.45 * sc), deckMat);
  sternDeck.position.set(0, 3.62 * sc, -4.55 * sc);
  g.add(sternDeck);

  // Brass gallery trim & glowing aft windows
  const sternGallery = new THREE.Mesh(new THREE.BoxGeometry(3.85 * sc, 0.2 * sc, 0.32 * sc), trimMat);
  sternGallery.position.set(0, 2.32 * sc, -6.75 * sc);
  g.add(sternGallery);

  for (let w = -1; w <= 1; w++) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.68 * sc, 0.56 * sc, 0.14 * sc), windowGlowMat);
    win.position.set(w * 1.05 * sc, 2.86 * sc, -6.72 * sc);
    g.add(win);
  }

  // Ship wheel (Helm) on stern deck
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.45 * sc, 0.06 * sc, 6, 12), trimMat);
  wheel.position.set(0, 4.18 * sc, -3.15 * sc);
  g.add(wheel);

  // 4. Raised Forecastle, Bowsprit & Brass Figurehead
  const forecastle = new THREE.Mesh(new THREE.BoxGeometry(3.3 * sc, 0.95 * sc, 2.8 * sc), hullMat);
  forecastle.position.set(0, 2.32 * sc, 4.55 * sc);
  g.add(forecastle);

  const bowsprit = new THREE.Mesh(new THREE.CylinderGeometry(0.08 * sc, 0.18 * sc, 5.8 * sc, 7), mastWoodMat);
  bowsprit.rotation.x = Math.PI / 2 - 0.3;
  bowsprit.position.set(0, 2.75 * sc, 9.5 * sc);
  g.add(bowsprit);

  const figurehead = new THREE.Mesh(new THREE.ConeGeometry(0.36 * sc, 1.35 * sc, 6), trimMat);
  figurehead.rotation.x = Math.PI / 2 - 0.15;
  figurehead.position.set(0, 2.25 * sc, 8.1 * sc);
  g.add(figurehead);

  // Stern lantern bracket + glowing orb
  const lanternPost = new THREE.Mesh(new THREE.CylinderGeometry(0.06 * sc, 0.08 * sc, 1.2 * sc, 6), trimMat);
  lanternPost.position.set(0, 4.1 * sc, -6.65 * sc);
  g.add(lanternPost);
  const lantern = new THREE.Mesh(new THREE.OctahedronGeometry(0.32 * sc, 0), windowGlowMat);
  lantern.position.set(0, 4.78 * sc, -6.65 * sc);
  g.add(lantern);

  // 5. Broadside Cannons (Sculpted Multi-Caliber Lathe Barrels + Extra Deck Batteries)
  const portCannons: CannonMount[] = [];
  const stbdCannons: CannonMount[] = [];
  const extraCannonsTier1: THREE.Object3D[] = [];
  const extraCannonsTier2: THREE.Object3D[] = [];
  const extraCannonsTier3: THREE.Object3D[] = [];
  const gunportShields: THREE.Mesh[] = [];

  const standardBarrelGeo = createCannonBarrelGeometry(1.44 * sc, 0.21 * sc, 0.145 * sc, 1);
  const heavyBarrelGeo = createCannonBarrelGeometry(1.88 * sc, 0.29 * sc, 0.215 * sc, 2);
  const colossalBarrelGeo = createCannonBarrelGeometry(2.3 * sc, 0.37 * sc, 0.285 * sc, 3);
  const siegeMortarGeo = createSiegeMortarGeometry(sc);

  const initialBarrelGeo = isLeviathan ? heavyBarrelGeo : standardBarrelGeo;

  const baseCount = Math.max(2, cfg.baseCannonsPerSide);
  for (const side of [-1, 1] as const) {
    for (let i = 0; i < baseCount; i++) {
      const t = baseCount === 1 ? 0 : (i / (baseCount - 1)) * 2 - 1;
      const cz = t * 3.3 * sc;
      const bx = side * 2.42 * sc;
      const barrel = new THREE.Mesh(initialBarrelGeo, isLeviathan ? bronzeCannonMat : ironMat);
      barrel.position.set(bx, 1.98 * sc, cz);
      if (side === -1) barrel.rotation.y = Math.PI;
      barrel.castShadow = true;
      g.add(barrel);

      // Armored gunport collar frame
      const portRim = new THREE.Mesh(new THREE.BoxGeometry(0.16 * sc, 0.5 * sc, 0.5 * sc), trimMat);
      portRim.position.set(side * 2.3 * sc, 1.98 * sc, cz);
      g.add(portRim);

      // Heavy armored gunport mantle (revealed at Damage Lv.2+, turns gold at Lv.4+)
      const portShield = new THREE.Mesh(
        new THREE.BoxGeometry(0.22 * sc, 0.68 * sc, 0.68 * sc),
        steelArmorMat,
      );
      portShield.position.set(side * 2.46 * sc, 1.98 * sc, cz);
      portShield.visible = Boolean(isLeviathan);
      g.add(portShield);
      gunportShields.push(portShield);

      const mount: CannonMount = { mesh: barrel, baseX: bx, origX: bx, side };
      if (side === 1) portCannons.push(mount);
      else stbdCannons.push(mount);
    }
  }

  // Upgradeable Extra Cannons — Tier 1 (Upper Deck Heavy Broadside Pair, Lv.2+)
  for (const side of [-1, 1] as const) {
    for (const cz of [-2.35 * sc, 2.35 * sc]) {
      const bx = side * 2.3 * sc;
      const barrel = new THREE.Mesh(heavyBarrelGeo, bronzeCannonMat);
      barrel.position.set(bx, 2.72 * sc, cz);
      if (side === -1) barrel.rotation.y = Math.PI;
      barrel.visible = Boolean(isLeviathan);
      barrel.castShadow = true;
      g.add(barrel);
      extraCannonsTier1.push(barrel);

      // Carriage mount beneath upper deck barrel
      const carriage = new THREE.Mesh(
        new THREE.BoxGeometry(0.65 * sc, 0.28 * sc, 0.56 * sc),
        steelArmorMat,
      );
      carriage.position.set(side * 1.95 * sc, 2.48 * sc, cz);
      carriage.visible = Boolean(isLeviathan);
      g.add(carriage);
      extraCannonsTier1.push(carriage);

      const mount: CannonMount = { mesh: barrel, baseX: bx, origX: bx, side };
      if (side === 1) portCannons.push(mount);
      else stbdCannons.push(mount);
    }
  }

  // Upgradeable Extra Cannons — Tier 2 (Forecastle Heavy Siege Mortar + Stern Heavy Battery, Lv.3+)
  const mortarBase = new THREE.Mesh(
    new THREE.BoxGeometry(1.18 * sc, 0.34 * sc, 1.24 * sc),
    steelArmorMat,
  );
  mortarBase.position.set(0, 2.94 * sc, 4.95 * sc);
  mortarBase.visible = Boolean(isLeviathan);
  g.add(mortarBase);
  extraCannonsTier2.push(mortarBase);

  const bowMortar = new THREE.Mesh(siegeMortarGeo, bronzeCannonMat);
  bowMortar.rotation.x = Math.PI / 4.2;
  bowMortar.position.set(0, 3.45 * sc, 5.05 * sc);
  bowMortar.visible = Boolean(isLeviathan);
  bowMortar.castShadow = true;
  g.add(bowMortar);
  extraCannonsTier2.push(bowMortar);

  const sternHeavyBarrels: THREE.Mesh[] = [];
  for (const side of [-1, 1] as const) {
    const sternCannon = new THREE.Mesh(heavyBarrelGeo, bronzeCannonMat);
    sternCannon.position.set(side * 2.24 * sc, 3.92 * sc, -4.55 * sc);
    if (side === -1) sternCannon.rotation.y = Math.PI;
    sternCannon.visible = Boolean(isLeviathan);
    sternCannon.castShadow = true;
    g.add(sternCannon);
    extraCannonsTier2.push(sternCannon);
    sternHeavyBarrels.push(sternCannon);
  }

  // Upgradeable Extra Cannons — Tier 3 (Twin Colossal Aft Chasers, Lv.5)
  for (const ox of [-1.05 * sc, 1.05 * sc]) {
    const aftChaser = new THREE.Mesh(colossalBarrelGeo, gildedCannonMat);
    aftChaser.rotation.y = Math.PI / 2; // muzzle facing -Z (aft)
    aftChaser.position.set(ox, 3.98 * sc, -6.25 * sc);
    aftChaser.visible = false;
    aftChaser.castShadow = true;
    g.add(aftChaser);
    extraCannonsTier3.push(aftChaser);
  }

  // 6. Upgradeable Visible Steel & Gold-Plated Hull Armor Layers
  const armorTier1: THREE.Object3D[] = [];
  const armorTier2: THREE.Object3D[] = [];
  const armorTier3: THREE.Object3D[] = [];
  const armorTier4: THREE.Object3D[] = [];
  const steelUpgradeableMeshes: THREE.Mesh[] = [];

  for (const side of [-1, 1] as const) {
    // Tier 1 (Armor Lv.2): Thick Forged Steel Midship Cladding + Vertical Structural Armor Ribs + Rub-Rail
    const belt = new THREE.Mesh(new THREE.BoxGeometry(0.28 * sc, 1.18 * sc, 9.2 * sc), steelArmorMat);
    belt.position.set(side * 2.54 * sc, 1.44 * sc, -0.35 * sc);
    belt.visible = Boolean(isLeviathan);
    belt.castShadow = true;
    g.add(belt);
    armorTier1.push(belt);
    steelUpgradeableMeshes.push(belt);

    const rubRail = new THREE.Mesh(
      new THREE.BoxGeometry(0.34 * sc, 0.24 * sc, 9.6 * sc),
      steelArmorMat,
    );
    rubRail.position.set(side * 2.58 * sc, 0.92 * sc, -0.35 * sc);
    rubRail.visible = Boolean(isLeviathan);
    g.add(rubRail);
    armorTier1.push(rubRail);
    steelUpgradeableMeshes.push(rubRail);

    // Protruding vertical steel rib straps along hull flank for bold 3D armor read
    for (const rz of [-4.2, -2.1, 0.0, 2.1, 3.9]) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.14 * sc, 1.38 * sc, 0.34 * sc), steelArmorMat);
      rib.position.set(side * 2.68 * sc, 1.48 * sc, rz * sc);
      rib.visible = Boolean(isLeviathan);
      g.add(rib);
      armorTier1.push(rib);
      steelUpgradeableMeshes.push(rib);
    }

    // Tier 2 (Armor Lv.3): Angled Steel Bow Plates + Sterncastle Side Steel Plating + Twin Ram Tusks
    const bowPlate = new THREE.Mesh(new THREE.BoxGeometry(0.28 * sc, 1.18 * sc, 4.1 * sc), steelArmorMat);
    bowPlate.position.set(side * 1.68 * sc, 1.64 * sc, 5.45 * sc);
    bowPlate.rotation.y = side * -0.44;
    bowPlate.visible = Boolean(isLeviathan);
    g.add(bowPlate);
    armorTier2.push(bowPlate);
    steelUpgradeableMeshes.push(bowPlate);

    const sternSidePlate = new THREE.Mesh(
      new THREE.BoxGeometry(0.24 * sc, 1.62 * sc, 4.35 * sc),
      steelArmorMat,
    );
    sternSidePlate.position.set(side * 2.14 * sc, 2.74 * sc, -4.55 * sc);
    sternSidePlate.visible = Boolean(isLeviathan);
    g.add(sternSidePlate);
    armorTier2.push(sternSidePlate);
    steelUpgradeableMeshes.push(sternSidePlate);

    const ramTusk = new THREE.Mesh(new THREE.ConeGeometry(0.26 * sc, 2.2 * sc, 5), steelArmorMat);
    ramTusk.rotation.x = Math.PI / 2;
    ramTusk.rotation.z = side * -0.18;
    ramTusk.position.set(side * 0.72 * sc, 1.35 * sc, 8.2 * sc);
    ramTusk.visible = Boolean(isLeviathan);
    g.add(ramTusk);
    armorTier2.push(ramTusk);
    steelUpgradeableMeshes.push(ramTusk);

    // Tier 3 (Armor Lv.4): Embossed Gold-Plated Upper Bulwark Shields + Gold Shield Merlons + Gold Bow Shoulder Guards
    const goldShieldWall = new THREE.Mesh(
      new THREE.BoxGeometry(0.26 * sc, 0.72 * sc, 9.8 * sc),
      goldArmorMat,
    );
    goldShieldWall.position.set(side * 2.48 * sc, 2.46 * sc, -0.45 * sc);
    goldShieldWall.visible = Boolean(isLeviathan);
    g.add(goldShieldWall);
    armorTier3.push(goldShieldWall);

    for (const mz of [-3.6, -1.2, 1.2, 3.6]) {
      const merlon = new THREE.Mesh(
        new THREE.BoxGeometry(0.32 * sc, 0.32 * sc, 1.15 * sc),
        goldArmorMat,
      );
      merlon.position.set(side * 2.52 * sc, 2.88 * sc, mz * sc);
      merlon.visible = Boolean(isLeviathan);
      g.add(merlon);
      armorTier3.push(merlon);
    }

    const goldBowGuard = new THREE.Mesh(
      new THREE.BoxGeometry(0.26 * sc, 0.76 * sc, 3.0 * sc),
      goldArmorMat,
    );
    goldBowGuard.position.set(side * 1.76 * sc, 2.46 * sc, 4.75 * sc);
    goldBowGuard.rotation.y = side * -0.34;
    goldBowGuard.visible = Boolean(isLeviathan);
    g.add(goldBowGuard);
    armorTier3.push(goldBowGuard);

    // Gold-plated stern corner bastions (highly visible from rear chase camera!)
    const sternBastion = new THREE.Mesh(
      new THREE.BoxGeometry(0.42 * sc, 1.92 * sc, 0.48 * sc),
      goldArmorMat,
    );
    sternBastion.position.set(side * 2.15 * sc, 2.82 * sc, -6.68 * sc);
    sternBastion.visible = Boolean(isLeviathan);
    g.add(sternBastion);
    armorTier3.push(sternBastion);

    // Tier 4 (Armor Lv.5): Gilded Sovereign Upper Crest Rails
    const sovereignCrest = new THREE.Mesh(
      new THREE.BoxGeometry(0.3 * sc, 0.34 * sc, 4.65 * sc),
      goldArmorMat,
    );
    sovereignCrest.position.set(side * 2.22 * sc, 3.82 * sc, -4.55 * sc);
    sovereignCrest.visible = false;
    g.add(sovereignCrest);
    armorTier4.push(sovereignCrest);
  }

  // Tier 2 Heavy Steel Ramming Prow (Mahmuz) + Stern Transom Steel Shield
  const ramSpike = new THREE.Mesh(new THREE.ConeGeometry(0.62 * sc, 3.8 * sc, 6), steelArmorMat);
  ramSpike.rotation.x = Math.PI / 2;
  ramSpike.position.set(0, 1.18 * sc, 9.45 * sc);
  ramSpike.visible = Boolean(isLeviathan);
  g.add(ramSpike);
  armorTier2.push(ramSpike);
  steelUpgradeableMeshes.push(ramSpike);

  const sternTransomSteel = new THREE.Mesh(
    new THREE.BoxGeometry(4.28 * sc, 0.78 * sc, 0.24 * sc),
    steelArmorMat,
  );
  sternTransomSteel.position.set(0, 1.88 * sc, -6.78 * sc);
  sternTransomSteel.visible = Boolean(isLeviathan);
  g.add(sternTransomSteel);
  armorTier2.push(sternTransomSteel);
  steelUpgradeableMeshes.push(sternTransomSteel);

  // Tier 3 Gold-Plated Stern Transom Crown & Gallery Fascia (prominently visible in chase camera)
  const sternGoldCrown = new THREE.Mesh(
    new THREE.BoxGeometry(4.36 * sc, 0.42 * sc, 0.32 * sc),
    goldArmorMat,
  );
  sternGoldCrown.position.set(0, 3.62 * sc, -6.78 * sc);
  sternGoldCrown.visible = Boolean(isLeviathan);
  g.add(sternGoldCrown);
  armorTier3.push(sternGoldCrown);

  const sternGoldArch = new THREE.Mesh(
    new THREE.BoxGeometry(4.34 * sc, 0.32 * sc, 0.3 * sc),
    goldArmorMat,
  );
  sternGoldArch.position.set(0, 2.34 * sc, -6.8 * sc);
  sternGoldArch.visible = Boolean(isLeviathan);
  g.add(sternGoldArch);
  armorTier3.push(sternGoldArch);

  // Tier 4 (Armor Lv.5) Sovereign Gilded Prow Crest & Aft Sovereign Shield
  const gildedProwCrest = new THREE.Mesh(
    new THREE.ConeGeometry(0.56 * sc, 2.1 * sc, 6),
    goldArmorMat,
  );
  gildedProwCrest.rotation.x = Math.PI / 2 - 0.14;
  gildedProwCrest.position.set(0, 2.35 * sc, 8.5 * sc);
  gildedProwCrest.visible = false;
  g.add(gildedProwCrest);
  armorTier4.push(gildedProwCrest);

  const sternSovereignCrest = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.54 * sc, 0),
    goldArmorMat,
  );
  sternSovereignCrest.scale.set(1.3, 0.85, 0.45);
  sternSovereignCrest.position.set(0, 3.65 * sc, -6.96 * sc);
  sternSovereignCrest.visible = false;
  g.add(sternSovereignCrest);
  armorTier4.push(sternSovereignCrest);

  // 7. Masts, Crow's Nests, Yardarms, Standing Rigging & Stitched Canvas Sails
  const sailTex = isGhost
    ? textures.sailSpectral
    : cfg.isPlayer
      ? textures.sailStandard
      : textures.sailRoyal;

  const sailMaterial = new THREE.MeshStandardMaterial({
    color: cfg.sailColor,
    map: sailTex,
    roughness: 0.72,
    metalness: 0.04,
    side: THREE.DoubleSide,
    emissive: isGhost ? 0x064e3b : 0x000000,
    emissiveIntensity: isGhost ? 0.55 : 0,
  });

  const flagMat = new THREE.MeshBasicMaterial({ color: cfg.flagColor, side: THREE.DoubleSide });
  const mastPositions =
    cfg.masts === 1 ? [0.6] : cfg.masts === 3 ? [3.9, -0.3, -4.3] : [2.5, -2.3];

  const sails: THREE.Mesh[] = [];
  const bonusSails: THREE.Mesh[] = [];
  const speedPennants: THREE.Mesh[] = [];
  let flagMesh!: THREE.Mesh;

  const riggingVerts: number[] = [];

  for (let m = 0; m < mastPositions.length; m++) {
    const mz = mastPositions[m] * sc;
    const mH = (m === 0 ? 12.2 : m === 1 ? 10.6 : 8.8) * sc;

    const mast = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11 * sc, 0.2 * sc, mH, 7),
      mastWoodMat,
    );
    mast.position.set(0, 1.9 * sc + mH * 0.5, mz);
    mast.castShadow = true;
    g.add(mast);

    // Crow's Nest platform
    const nestY = 1.9 * sc + mH * 0.78;
    const nest = new THREE.Mesh(
      new THREE.CylinderGeometry(0.72 * sc, 0.54 * sc, 0.55 * sc, 8),
      hullMat,
    );
    nest.position.set(0, nestY, mz);
    g.add(nest);

    // Main horizontal yardarm
    const yardW = 6.2 * sc;
    const yardY = 1.9 * sc + mH * 0.72;
    const yard = new THREE.Mesh(
      new THREE.CylinderGeometry(0.07 * sc, 0.09 * sc, yardW, 6),
      mastWoodMat,
    );
    yard.rotation.z = Math.PI / 2;
    yard.position.set(0, yardY, mz + 0.16 * sc);
    g.add(yard);

    // Billowing Main Sail
    const sailW = 5.8 * sc;
    const sailH = mH * 0.52;
    const sailGeo = new THREE.PlaneGeometry(sailW, sailH, 4, 4);
    const sp = sailGeo.attributes.position;
    for (let k = 0; k < sp.count; k++) {
      const sx = sp.getX(k) / (sailW * 0.5);
      const sy = sp.getY(k) / (sailH * 0.5);
      sp.setZ(k, (1 - sx * sx * 0.36) * (1 - sy * sy * 0.55) * 1.05 * sc);
    }
    sailGeo.computeVertexNormals();
    const sail = new THREE.Mesh(sailGeo, sailMaterial);
    sail.position.set(0, yardY - sailH * 0.5, mz + 0.28 * sc);
    g.add(sail);
    sails.push(sail);

    // Bonus Topgallant Sail (revealed on Speed Upgrade Lv.2+)
    const topSailW = 3.8 * sc;
    const topSailH = mH * 0.22;
    const topSailGeo = new THREE.PlaneGeometry(topSailW, topSailH, 3, 2);
    const tsp = topSailGeo.attributes.position;
    for (let k = 0; k < tsp.count; k++) {
      const sx = tsp.getX(k) / (topSailW * 0.5);
      tsp.setZ(k, (1 - sx * sx * 0.4) * 0.52 * sc);
    }
    topSailGeo.computeVertexNormals();
    const topSail = new THREE.Mesh(topSailGeo, sailMaterial);
    topSail.position.set(0, nestY + topSailH * 0.58, mz + 0.22 * sc);
    topSail.visible = !cfg.isPlayer && cfg.masts >= 2;
    g.add(topSail);
    bonusSails.push(topSail);

    // Standing rigging shrouds (mast top -> hull rails)
    riggingVerts.push(
      0, nestY, mz, -2.25 * sc, 2.2 * sc, mz - 0.6 * sc,
      0, nestY, mz, 2.25 * sc, 2.2 * sc, mz - 0.6 * sc,
      0, nestY, mz, -2.25 * sc, 2.2 * sc, mz + 0.6 * sc,
      0, nestY, mz, 2.25 * sc, 2.2 * sc, mz + 0.6 * sc,
    );

    if (m === 0) {
      flagMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.3 * sc, 1.2 * sc, 3, 1), flagMat);
      flagMesh.position.set(1.15 * sc, 1.9 * sc + mH - 0.45 * sc, mz);
      g.add(flagMesh);
    } else {
      // Speed pennant for secondary masts (revealed on Speed Lv.3+)
      const pennant = new THREE.Mesh(
        new THREE.PlaneGeometry(2.6 * sc, 0.45 * sc),
        new THREE.MeshBasicMaterial({ color: 0xd4a847, side: THREE.DoubleSide }),
      );
      pennant.position.set(1.3 * sc, 1.9 * sc + mH - 0.35 * sc, mz);
      pennant.visible = false;
      g.add(pennant);
      speedPennants.push(pennant);
    }
  }

  // Forward jib triangular sail (revealed on Speed Upgrade Lv.2+)
  const jibShape = new THREE.Shape();
  jibShape.moveTo(0, 0);
  jibShape.lineTo(0, 5.2 * sc);
  jibShape.lineTo(4.2 * sc, 0.4 * sc);
  jibShape.closePath();
  const jibGeo = new THREE.ShapeGeometry(jibShape);
  jibGeo.rotateY(Math.PI / 2);
  const jibSail = new THREE.Mesh(jibGeo, sailMaterial);
  jibSail.position.set(0, 3.1 * sc, 6.2 * sc);
  jibSail.visible = false;
  g.add(jibSail);
  bonusSails.push(jibSail);

  // Rigging LineSegments
  const rigGeo = new THREE.BufferGeometry();
  rigGeo.setAttribute('position', new THREE.Float32BufferAttribute(riggingVerts, 3));
  const rigLines = new THREE.LineSegments(
    rigGeo,
    new THREE.LineBasicMaterial({ color: 0x29201a, transparent: true, opacity: 0.7 }),
  );
  g.add(rigLines);

  // 8. Dynamic Hull Damage Rig (Progressive Scorch Marks, 3D Splintered Breach Holes & Smoldering Embers)
  const baseHullColor = new THREE.Color(cfg.hullColor);
  const charredHullColor = new THREE.Color(isGhost ? 0x0b1f1c : 0x16110e);
  const baseDeckColor = new THREE.Color(0xb68a5c);
  const charredDeckColor = new THREE.Color(0x2a1d14);
  const baseSailColor = new THREE.Color(cfg.sailColor);
  const reinforcedSailBaseColor = new THREE.Color(0xffffff);
  const sootSailColor = new THREE.Color(isGhost ? 0x183f36 : 0x4b4139);
  let usingReinforcedSails = false;

  const breachDecalMat = new THREE.MeshStandardMaterial({
    map: textures.hullBreach,
    transparent: true,
    depthWrite: false,
    roughness: 0.94,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    side: THREE.DoubleSide,
  });

  const scorchDecalMat = new THREE.MeshStandardMaterial({
    map: textures.scorchMark,
    transparent: true,
    depthWrite: false,
    roughness: 0.96,
    metalness: 0.0,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    side: THREE.DoubleSide,
  });

  const splinterWoodMat = new THREE.MeshStandardMaterial({
    color: 0x6f4a28,
    roughness: 0.9,
    metalness: 0.02,
  });

  const emberMat = new THREE.MeshBasicMaterial({
    color: isGhost ? 0x34d399 : 0xff6b1a,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  interface DamageSiteSpec {
    threshold: number;
    hasBreachHole: boolean;
    size: number;
    pos: [number, number, number];
    normal: [number, number, number];
    rot: [number, number, number];
  }

  const damageSpecs: DamageSiteSpec[] = [
    // 1. Light battle scar: charred blast scorch on main deck
    {
      threshold: 0.14,
      hasBreachHole: false,
      size: 2.35,
      pos: [0.52, 2.01, 1.15],
      normal: [0, 1, 0],
      rot: [-Math.PI / 2, 0, 0.4],
    },
    // 2. Starboard midship hull breach hole
    {
      threshold: 0.22,
      hasBreachHole: true,
      size: 1.55,
      pos: [-2.74, 1.52, 0.95],
      normal: [-1, 0, 0],
      rot: [0, -Math.PI / 2, 0.2],
    },
    // 3. Port midship-aft hull breach hole
    {
      threshold: 0.34,
      hasBreachHole: true,
      size: 1.65,
      pos: [2.74, 1.48, -1.25],
      normal: [1, 0, 0],
      rot: [0, Math.PI / 2, -0.35],
    },
    // 4. Sterncastle deck crater (clearly visible from rear chase camera)
    {
      threshold: 0.44,
      hasBreachHole: true,
      size: 1.9,
      pos: [-0.82, 3.76, -4.35],
      normal: [0, 1, 0],
      rot: [-Math.PI / 2, 0, 1.1],
    },
    // 5. Starboard sterncastle wall breach
    {
      threshold: 0.54,
      hasBreachHole: true,
      size: 1.5,
      pos: [-2.3, 2.68, -4.15],
      normal: [-1, 0, 0],
      rot: [0, -Math.PI / 2, 0.6],
    },
    // 6. Forecastle bow breach
    {
      threshold: 0.64,
      hasBreachHole: true,
      size: 1.75,
      pos: [0.38, 2.83, 4.35],
      normal: [0, 1, 0],
      rot: [-Math.PI / 2, 0, -0.5],
    },
    // 7. Port forward broadside breach
    {
      threshold: 0.74,
      hasBreachHole: true,
      size: 1.7,
      pos: [2.72, 1.62, 2.35],
      normal: [1, 0, 0],
      rot: [0, Math.PI / 2, 0.45],
    },
    // 8. Critical central main deck inferno crater
    {
      threshold: 0.84,
      hasBreachHole: true,
      size: 2.25,
      pos: [-0.36, 2.02, -1.75],
      normal: [0, 1, 0],
      rot: [-Math.PI / 2, 0, -1.2],
    },
  ];

  const damageBreaches: HullBreachAnchor[] = [];
  const damageSiteGroups: {
    group: THREE.Group;
    emberMesh: THREE.Mesh | null;
    anchor: HullBreachAnchor;
    phaseOffset: number;
  }[] = [];

  const unitPlaneGeo = new THREE.PlaneGeometry(1, 1);
  const splinterGeo = new THREE.BoxGeometry(0.11 * sc, 0.05 * sc, 0.56 * sc);

  for (let i = 0; i < damageSpecs.length; i++) {
    const spec = damageSpecs[i];
    const siteGroup = new THREE.Group();
    siteGroup.position.set(spec.pos[0] * sc, spec.pos[1] * sc, spec.pos[2] * sc);
    siteGroup.rotation.set(spec.rot[0], spec.rot[1], spec.rot[2]);
    siteGroup.visible = false;

    // Outer scorch blast mark
    const scorchMesh = new THREE.Mesh(unitPlaneGeo, scorchDecalMat);
    const scorchScale = spec.size * (spec.hasBreachHole ? 1.55 : 1.35) * sc;
    scorchMesh.scale.set(scorchScale, scorchScale, 1);
    siteGroup.add(scorchMesh);

    let emberMesh: THREE.Mesh | null = null;
    if (spec.hasBreachHole) {
      // Jagged blasted breach cavity decal
      const breachMesh = new THREE.Mesh(unitPlaneGeo, breachDecalMat);
      breachMesh.position.z = 0.025 * sc;
      breachMesh.scale.set(spec.size * sc, spec.size * sc, 1);
      siteGroup.add(breachMesh);

      // 3D splintered timber shards protruding outward around the hole rim
      const shardCount = 3;
      for (let s = 0; s < shardCount; s++) {
        const ang = (s / shardCount) * Math.PI * 2 + i * 0.9;
        const r = spec.size * 0.24 * sc;
        const shard = new THREE.Mesh(splinterGeo, splinterWoodMat);
        shard.position.set(Math.cos(ang) * r, Math.sin(ang) * r, 0.09 * sc);
        shard.rotation.set(Math.sin(ang) * 0.55, -Math.cos(ang) * 0.55, ang);
        siteGroup.add(shard);
      }

      // Smoldering ember core glow inside breach (activates on heavier damage)
      emberMesh = new THREE.Mesh(unitPlaneGeo, emberMat);
      emberMesh.position.z = 0.05 * sc;
      emberMesh.scale.set(spec.size * 0.42 * sc, spec.size * 0.42 * sc, 1);
      emberMesh.visible = false;
      siteGroup.add(emberMesh);
    }

    g.add(siteGroup);

    const anchor: HullBreachAnchor = {
      threshold: spec.threshold,
      hasBreachHole: spec.hasBreachHole,
      localPos: new THREE.Vector3(spec.pos[0] * sc, spec.pos[1] * sc, spec.pos[2] * sc),
      localNormal: new THREE.Vector3(spec.normal[0], spec.normal[1], spec.normal[2]).normalize(),
      active: false,
    };
    damageBreaches.push(anchor);
    damageSiteGroups.push({
      group: siteGroup,
      emberMesh,
      anchor,
      phaseOffset: i * 1.73,
    });
  }

  // 9. Hull Waterline Leaks & Rising Bilge/Deck Water Visuals
  const waterLeaks: WaterLeakAnchor[] = [];
  const leakSiteVisuals: {
    group: THREE.Group;
    foamMesh: THREE.Mesh;
    anchor: WaterLeakAnchor;
    phaseOffset: number;
  }[] = [];

  const leakFoamMat = new THREE.MeshBasicMaterial({
    color: 0xdff6ff,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const leakCreviceMat = new THREE.MeshBasicMaterial({
    color: 0x071a26,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    side: THREE.DoubleSide,
  });

  const leakSpecs: {
    threshold: number;
    pos: [number, number, number];
    normal: [number, number, number];
    rotY: number;
  }[] = [
    { threshold: 0.15, pos: [-2.46, 0.78, 1.55], normal: [-1, 0, 0], rotY: -Math.PI / 2 },
    { threshold: 0.32, pos: [2.46, 0.74, -1.35], normal: [1, 0, 0], rotY: Math.PI / 2 },
    { threshold: 0.5, pos: [-2.4, 0.84, -2.55], normal: [-1, 0, 0], rotY: -Math.PI / 2 },
    { threshold: 0.68, pos: [2.38, 0.82, 2.45], normal: [1, 0, 0], rotY: Math.PI / 2 },
  ];

  const leakJetGeo = new THREE.ConeGeometry(0.24 * sc, 1.35 * sc, 6, 1, true);
  leakJetGeo.rotateX(Math.PI / 2);

  for (let i = 0; i < leakSpecs.length; i++) {
    const spec = leakSpecs[i];
    const lGroup = new THREE.Group();
    lGroup.position.set(spec.pos[0] * sc, spec.pos[1] * sc, spec.pos[2] * sc);
    lGroup.rotation.y = spec.rotY;
    lGroup.visible = false;

    const crevice = new THREE.Mesh(unitPlaneGeo, leakCreviceMat);
    crevice.scale.set(0.95 * sc, 0.36 * sc, 1);
    lGroup.add(crevice);

    const foamMesh = new THREE.Mesh(leakJetGeo, leakFoamMat);
    foamMesh.position.set(0, -0.08 * sc, 0.52 * sc);
    foamMesh.rotation.x = 0.22;
    lGroup.add(foamMesh);

    g.add(lGroup);

    const anchor: WaterLeakAnchor = {
      threshold: spec.threshold,
      localPos: new THREE.Vector3(spec.pos[0] * sc, spec.pos[1] * sc, spec.pos[2] * sc),
      localNormal: new THREE.Vector3(spec.normal[0], spec.normal[1], spec.normal[2]).normalize(),
      active: false,
    };
    waterLeaks.push(anchor);
    leakSiteVisuals.push({
      group: lGroup,
      foamMesh,
      anchor,
      phaseOffset: i * 1.41,
    });
  }

  // Rising translucent bilge water pooling across the main deck well when flooding worsens
  const bilgeWaterMat = new THREE.MeshStandardMaterial({
    color: 0x156782,
    roughness: 0.14,
    metalness: 0.22,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const bilgeWaterMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(4.02 * sc, 9.6 * sc),
    bilgeWaterMat,
  );
  bilgeWaterMesh.rotation.x = -Math.PI / 2;
  bilgeWaterMesh.position.set(0, 1.9 * sc, -0.35 * sc);
  bilgeWaterMesh.visible = false;
  bilgeWaterMesh.renderOrder = 3;
  g.add(bilgeWaterMesh);

  let currentDamageRatio = 0;
  let currentWaterLevel = 0;
  let isCurrentlyPumping = false;

  const applyMaterialCharring = (ratio: number) => {
    const charAmt = THREE.MathUtils.clamp(ratio * 0.72, 0, 0.72);
    hullMat.color.copy(baseHullColor).lerp(charredHullColor, charAmt);
    hullMat.roughness = 0.78 + ratio * 0.16;

    deckMat.color.copy(baseDeckColor).lerp(charredDeckColor, charAmt * 0.85);
    // Wet darkened deck sheen when flooded
    const wetDarken = currentWaterLevel * 0.28;
    deckMat.color.multiplyScalar(1 - wetDarken);
    deckMat.roughness = Math.max(0.24, 0.74 + ratio * 0.18 - currentWaterLevel * 0.44);

    const sailBase = usingReinforcedSails ? reinforcedSailBaseColor : baseSailColor;
    sailMaterial.color.copy(sailBase).lerp(sootSailColor, ratio * 0.48);
  };

  const visual: WarshipVisual = {
    group: g,
    sails,
    bonusSails,
    sailMaterial,
    flagMesh,
    speedPennants,
    portCannons,
    stbdCannons,
    extraCannonsTier1,
    extraCannonsTier2,
    armorTier1,
    armorTier2,
    armorTier3,
    armorTier4,
    damageBreaches,
    waterLeaks,
    damageRatio: 0,
    waterLevel: 0,
    portRecoil: 0,
    stbdRecoil: 0,
    applyUpgrades(upgrades: UpgradeLevels, texPack: ProceduralTexturePack) {
      // Visible Armor progression: Forged Steel Layers (Lv.2-3) -> Gold-Plated Bulwarks (Lv.4) -> Full Sovereign Gold Plating (Lv.5)
      for (const obj of armorTier1) obj.visible = upgrades.armor >= 2;
      for (const obj of armorTier2) obj.visible = upgrades.armor >= 3;
      for (const obj of armorTier3) obj.visible = upgrades.armor >= 4;
      for (const obj of armorTier4) obj.visible = upgrades.armor >= 5;

      const primaryPlateMat = upgrades.armor >= 5 ? goldArmorMat : steelArmorMat;
      for (const plateMesh of steelUpgradeableMeshes) {
        plateMesh.material = primaryPlateMat;
      }

      // Visible Firepower / Larger-Caliber Cannon Barrel progression
      for (const obj of extraCannonsTier1) obj.visible = upgrades.damage >= 2;
      for (const obj of extraCannonsTier2) obj.visible = upgrades.damage >= 3;
      for (const obj of extraCannonsTier3) obj.visible = upgrades.damage >= 5;

      const barrelGeo =
        upgrades.damage >= 4
          ? colossalBarrelGeo
          : upgrades.damage >= 2
            ? heavyBarrelGeo
            : standardBarrelGeo;
      const barrelProtrude =
        upgrades.damage >= 4 ? 0.34 * sc : upgrades.damage >= 2 ? 0.16 * sc : 0;
      const mainCannonMat =
        upgrades.damage >= 5
          ? gildedCannonMat
          : upgrades.damage >= 4
            ? bronzeCannonMat
            : ironMat;
      const upperCannonMat = upgrades.damage >= 5 ? gildedCannonMat : bronzeCannonMat;

      for (const shield of gunportShields) {
        shield.visible = upgrades.damage >= 2;
        shield.material = upgrades.damage >= 4 ? goldArmorMat : steelArmorMat;
      }

      const updateMount = (c: CannonMount) => {
        const isUpper = extraCannonsTier1.includes(c.mesh);
        c.mesh.geometry = isUpper && upgrades.damage < 4 ? heavyBarrelGeo : barrelGeo;
        c.mesh.material = isUpper ? upperCannonMat : mainCannonMat;
        c.baseX = c.origX + c.side * barrelProtrude;
        c.mesh.position.x = c.baseX;
      };
      for (const c of portCannons) updateMount(c);
      for (const c of stbdCannons) updateMount(c);

      for (const sb of sternHeavyBarrels) {
        sb.geometry = upgrades.damage >= 4 ? colossalBarrelGeo : heavyBarrelGeo;
        sb.material = upperCannonMat;
      }
      bowMortar.material = upperCannonMat;
      bowMortar.scale.setScalar(upgrades.damage >= 4 ? 1.24 : 1.0);

      // Visible Speed & Sail progression
      for (const bs of bonusSails) bs.visible = upgrades.speed >= 2;
      for (const p of speedPennants) p.visible = upgrades.speed >= 3;
      if (upgrades.speed >= 3) {
        usingReinforcedSails = true;
        sailMaterial.map = texPack.sailReinforced;
        sailMaterial.needsUpdate = true;
      } else {
        usingReinforcedSails = false;
        sailMaterial.map = texPack.sailStandard;
        sailMaterial.needsUpdate = true;
      }
      applyMaterialCharring(currentDamageRatio);
    },
    setDamageRatio(ratio: number) {
      const clamped = THREE.MathUtils.clamp(ratio, 0, 1);
      if (clamped !== 0 && Math.abs(clamped - currentDamageRatio) < 0.008) return;
      if (clamped === 0 && currentDamageRatio === 0) return;
      currentDamageRatio = clamped;
      visual.damageRatio = clamped;

      applyMaterialCharring(clamped);

      for (const site of damageSiteGroups) {
        const active = clamped >= site.anchor.threshold;
        site.anchor.active = active;
        site.group.visible = active;
        if (active) {
          // Smoothly widen breach/scorch scale as damage intensifies past threshold
          const over = THREE.MathUtils.clamp((clamped - site.anchor.threshold) / 0.25, 0, 1);
          const s = 0.78 + over * 0.34;
          site.group.scale.setScalar(s);
        }
        if (site.emberMesh) {
          site.emberMesh.visible = active && clamped >= Math.max(0.52, site.anchor.threshold + 0.14);
        }
      }

      for (const leak of leakSiteVisuals) {
        const leakActive = clamped >= leak.anchor.threshold;
        leak.anchor.active = leakActive;
        leak.group.visible = leakActive;
      }
    },
    setFloodLevel(level: number, isPumping = false) {
      const clamped = THREE.MathUtils.clamp(level, 0, 1);
      isCurrentlyPumping = isPumping;
      if (clamped !== 0 && Math.abs(clamped - currentWaterLevel) < 0.005) return;
      currentWaterLevel = clamped;
      visual.waterLevel = clamped;

      applyMaterialCharring(currentDamageRatio);

      // Show rising deck water pooling once hull flooding climbs past 28%
      const deckPoolT = THREE.MathUtils.clamp((clamped - 0.26) / 0.74, 0, 1);
      bilgeWaterMesh.visible = deckPoolT > 0.02;
      if (bilgeWaterMesh.visible) {
        bilgeWaterMesh.position.y = (1.96 + deckPoolT * 0.34) * sc;
        bilgeWaterMat.opacity = 0.24 + deckPoolT * 0.56;
      }
    },
    updateVisuals(dt: number, simTime: number, sailScaleY: number, windFactor: number) {
      const billow = 0.92 + Math.sin(simTime * 3.1) * 0.08 + windFactor * 0.14;
      for (const s of sails) {
        s.scale.y += (sailScaleY - s.scale.y) * Math.min(1, dt * 6);
        s.scale.z = billow;
      }
      for (const bs of bonusSails) {
        if (bs.visible) {
          bs.scale.y += (sailScaleY - bs.scale.y) * Math.min(1, dt * 6);
        }
      }
      if (flagMesh) {
        flagMesh.rotation.y = Math.sin(simTime * 6.5) * 0.22;
      }
      for (const p of speedPennants) {
        if (p.visible) p.rotation.y = Math.cos(simTime * 7.2) * 0.26;
      }

      // Animate active waterline leak foam jets & deck bilge sloshing
      if (currentDamageRatio >= 0.15) {
        const pressure = 0.65 + currentDamageRatio * 0.65 + currentWaterLevel * 0.45;
        for (const leak of leakSiteVisuals) {
          if (!leak.group.visible) continue;
          const surge = 0.78 + Math.sin(simTime * 11.0 + leak.phaseOffset) * 0.24;
          const pumpDamp = isCurrentlyPumping ? 0.65 : 1.0;
          leak.foamMesh.scale.set(
            (0.75 + currentWaterLevel * 0.45) * surge,
            (0.75 + currentWaterLevel * 0.45) * surge,
            pressure * surge * pumpDamp,
          );
          leak.foamMesh.rotation.z = simTime * 4.5 + leak.phaseOffset;
        }
      }
      if (bilgeWaterMesh.visible) {
        bilgeWaterMesh.rotation.y = Math.sin(simTime * 2.1) * 0.03;
        bilgeWaterMesh.position.x = Math.sin(simTime * 2.6) * 0.08 * sc;
      }

      // Flickering ember glow inside severe hull breaches
      if (currentDamageRatio >= 0.52) {
        const pulse = 0.62 + 0.32 * Math.sin(simTime * 9.5) + 0.06 * Math.cos(simTime * 21.0);
        emberMat.opacity = THREE.MathUtils.clamp(
          pulse * THREE.MathUtils.clamp((currentDamageRatio - 0.45) * 2.0, 0.25, 1),
          0,
          0.95,
        );
        for (const site of damageSiteGroups) {
          if (site.emberMesh && site.emberMesh.visible) {
            const flicker = 0.85 + Math.sin(simTime * 12.5 + site.phaseOffset) * 0.22;
            site.emberMesh.rotation.z = simTime * 1.4 + site.phaseOffset;
            site.emberMesh.scale.setScalar(flicker * 0.72 * sc);
          }
        }
      }

      // Smooth cannon recoil return
      if (visual.portRecoil > 0.001) {
        visual.portRecoil = Math.max(0, visual.portRecoil - dt * 3.8);
        for (const c of portCannons) {
          c.mesh.position.x = c.baseX - visual.portRecoil * 0.55 * sc;
        }
      }
      if (visual.stbdRecoil > 0.001) {
        visual.stbdRecoil = Math.max(0, visual.stbdRecoil - dt * 3.8);
        for (const c of stbdCannons) {
          c.mesh.position.x = c.baseX + visual.stbdRecoil * 0.55 * sc;
        }
      }
    },
  };

  return visual;
}
