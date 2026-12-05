import * as THREE from 'three';
import { ProceduralTexturePack } from './textures';
import { ARCHIPELAGO_ISLANDS, IslandBlueprint } from './types';

export interface IslandFortRuntime {
  blueprint: IslandBlueprint;
  group: THREE.Group;
  hp: number;
  maxHp: number;
  captured: boolean;
  fireCd: number;
  healTick: number;
  flagMat: THREE.MeshBasicMaterial | null;
  flagMesh: THREE.Mesh | null;
  lighthouseBeam: THREE.Group | null;
  barEl: HTMLDivElement | null;
}

export interface SeagullFlock {
  group: THREE.Group;
  update: (dt: number, simTime: number, playerX: number, playerZ: number) => void;
  dispose: () => void;
}

export interface StormAtmosphere {
  rainPoints: THREE.Points;
  boltLine: THREE.Line;
  boltMat: THREE.LineBasicMaterial;
  lightningFlash: number;
  nextStrikeTimer: number;
  update: (
    dt: number,
    isStorm: boolean,
    cameraPos: THREE.Vector3,
    onThunder: () => void,
  ) => number;
  dispose: () => void;
}

function createPalmTree(
  height: number,
  leanAngle: number,
  leanDir: number,
  trunkMat: THREE.Material,
  frondMat: THREE.Material,
): THREE.Group {
  const tree = new THREE.Group();
  const segs = 4;
  let curY = 0;
  let curX = 0;
  let curZ = 0;
  const dx = Math.cos(leanDir);
  const dz = Math.sin(leanDir);

  for (let i = 0; i < segs; i++) {
    const segH = height / segs;
    const rBot = 0.42 * (1 - i * 0.16);
    const rTop = 0.42 * (1 - (i + 1) * 0.16);
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, segH + 0.15, 6), trunkMat);
    const tilt = leanAngle * (i + 0.6) * 0.35;
    seg.position.set(curX + dx * tilt * segH * 0.5, curY + segH * 0.5, curZ + dz * tilt * segH * 0.5);
    seg.rotation.z = -dx * tilt;
    seg.rotation.x = dz * tilt;
    tree.add(seg);
    curX += dx * tilt * segH;
    curZ += dz * tilt * segH;
    curY += segH;
  }

  // Crown of 6 arched palm fronds + coconuts
  const crown = new THREE.Group();
  crown.position.set(curX, curY, curZ);
  for (let f = 0; f < 6; f++) {
    const a = (f / 6) * Math.PI * 2 + (height % 1);
    const frondWrap = new THREE.Group();
    frondWrap.rotation.y = a;

    const leaf1 = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.08, 3.2), frondMat);
    leaf1.position.set(0, 0.25, 1.55);
    leaf1.rotation.x = -0.22;
    frondWrap.add(leaf1);

    const leaf2 = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.07, 2.2), frondMat);
    leaf2.position.set(0, -0.35, 3.7);
    leaf2.rotation.x = 0.48;
    frondWrap.add(leaf2);

    crown.add(frondWrap);
  }
  tree.add(crown);
  return tree;
}

export function buildArchipelago(
  scene: THREE.Scene,
  textures: ProceduralTexturePack,
  enemyBarsLayer: HTMLElement,
): { islands: IslandFortRuntime[]; palmCrowns: THREE.Object3D[] } {
  const sandMat = new THREE.MeshStandardMaterial({ color: 0xd8c196, roughness: 0.92 });
  const limestoneMat = new THREE.MeshStandardMaterial({ color: 0x6f685f, roughness: 0.92 });
  const volcanicMat = new THREE.MeshStandardMaterial({ color: 0x3b3536, roughness: 0.95 });
  const lushGrassMat = new THREE.MeshStandardMaterial({ color: 0x3f6e3a, roughness: 0.88 });
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6d4c31, roughness: 0.9 });
  const frondMat = new THREE.MeshStandardMaterial({ color: 0x2f7d3b, roughness: 0.78 });
  const pierWoodMat = new THREE.MeshStandardMaterial({
    color: 0x734b2b,
    map: textures.deckPlanks,
    roughness: 0.82,
  });
  const fortStoneMat = new THREE.MeshStandardMaterial({
    color: 0xd5cdc0,
    map: textures.stoneFort,
    roughness: 0.86,
  });
  const fortRoofMat = new THREE.MeshStandardMaterial({ color: 0x8d2424, roughness: 0.65 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.8 });

  const islands: IslandFortRuntime[] = [];
  const palmCrowns: THREE.Object3D[] = [];

  for (let idx = 0; idx < ARCHIPELAGO_ISLANDS.length; idx++) {
    const bp = ARCHIPELAGO_ISLANDS[idx];
    const g = new THREE.Group();
    g.position.set(bp.x, 0, bp.z);

    // 1. Anchored sandy shoal & beach shelf (extends well below ocean floor)
    const beach = new THREE.Mesh(
      new THREE.CylinderGeometry(bp.radius * 0.78, bp.radius * 1.15, 5.2, 20),
      sandMat,
    );
    beach.position.y = -1.2;
    beach.receiveShadow = true;
    g.add(beach);

    // 2. Sculpted central rock & grassy ridge
    const rockMat = bp.volcanic ? volcanicMat : limestoneMat;
    const mainCliff = new THREE.Mesh(
      new THREE.DodecahedronGeometry(bp.radius * 0.62, 1),
      rockMat,
    );
    mainCliff.scale.set(1.12, bp.cliffHeight / (bp.radius * 0.62), 1.04);
    mainCliff.position.y = bp.cliffHeight * 0.36;
    mainCliff.castShadow = true;
    mainCliff.receiveShadow = true;
    g.add(mainCliff);

    const grassCap = new THREE.Mesh(
      new THREE.CylinderGeometry(bp.radius * 0.42, bp.radius * 0.56, 1.8, 12),
      lushGrassMat,
    );
    grassCap.position.y = bp.cliffHeight * 0.62;
    g.add(grassCap);

    // Peripheral coastal boulders / sea stacks
    for (let r = 0; r < 5; r++) {
      const a = (r / 5) * Math.PI * 2 + idx * 0.9;
      const dist = bp.radius * (0.68 + (r % 2) * 0.16);
      const boulder = new THREE.Mesh(
        new THREE.DodecahedronGeometry(2.4 + (r % 3) * 1.1, 0),
        rockMat,
      );
      boulder.position.set(Math.cos(a) * dist, 0.8, Math.sin(a) * dist);
      boulder.rotation.set(r, r * 1.4, 0);
      g.add(boulder);
    }

    // Wooden dock pier facing archipelago center
    const pierAngle = Math.atan2(-bp.x, -bp.z);
    const pierGroup = new THREE.Group();
    pierGroup.rotation.y = pierAngle;
    const pierDeck = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.35, 11), pierWoodMat);
    pierDeck.position.set(0, 1.5, bp.radius * 0.85);
    pierGroup.add(pierDeck);
    for (const px of [-1.4, 1.4]) {
      for (const pz of [bp.radius * 0.65, bp.radius * 0.88, bp.radius * 1.08]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 4.6, 6), trunkMat);
        post.position.set(px, -0.2, pz);
        pierGroup.add(post);
      }
    }
    g.add(pierGroup);

    // 3. Palm Trees swaying around the beaches & slopes
    for (let p = 0; p < bp.palmCount; p++) {
      const a = (p / bp.palmCount) * Math.PI * 2 + idx * 0.6;
      const dist = bp.radius * (0.48 + ((p * 37) % 10) * 0.025);
      const palm = createPalmTree(
        6.5 + (p % 3) * 1.8,
        0.52 + (p % 2) * 0.18,
        a,
        trunkMat,
        frondMat,
      );
      palm.position.set(Math.cos(a) * dist, 1.2 + (dist < bp.radius * 0.56 ? 2.4 : 0), Math.sin(a) * dist);
      g.add(palm);
      const crown = palm.children[palm.children.length - 1];
      if (crown) palmCrowns.push(crown);
    }

    // 4. Coastal Fort Bastion (on fortified islands)
    let flagMat: THREE.MeshBasicMaterial | null = null;
    let flagMesh: THREE.Mesh | null = null;
    let barEl: HTMLDivElement | null = null;

    if (bp.hasFort) {
      const fortBaseY = bp.cliffHeight * 0.72;
      const bastion = new THREE.Mesh(
        new THREE.CylinderGeometry(5.6, 6.4, 5.2, 8),
        fortStoneMat,
      );
      bastion.position.y = fortBaseY + 2.2;
      bastion.castShadow = true;
      g.add(bastion);

      // Crenellations & coastal cannon barrels
      for (let c = 0; c < 6; c++) {
        const ca = (c / 6) * Math.PI * 2;
        const merlon = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.1, 0.8), fortStoneMat);
        merlon.position.set(Math.cos(ca) * 5.3, fortBaseY + 5.2, Math.sin(ca) * 5.3);
        merlon.rotation.y = -ca;
        g.add(merlon);

        if (c % 2 === 0) {
          const fortCannon = new THREE.Mesh(
            new THREE.CylinderGeometry(0.22, 0.3, 2.4, 6),
            ironMat,
          );
          fortCannon.rotation.z = Math.PI / 2;
          fortCannon.rotation.y = -ca;
          fortCannon.position.set(Math.cos(ca) * 6.0, fortBaseY + 4.3, Math.sin(ca) * 6.0);
          g.add(fortCannon);
        }
      }

      const keepTower = new THREE.Mesh(
        new THREE.CylinderGeometry(2.8, 3.3, 6.8, 10),
        fortStoneMat,
      );
      keepTower.position.y = fortBaseY + 7.2;
      g.add(keepTower);

      const roof = new THREE.Mesh(new THREE.ConeGeometry(3.4, 2.8, 10), fortRoofMat);
      roof.position.y = fortBaseY + 11.8;
      g.add(roof);

      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 6.0, 6), trunkMat);
      pole.position.y = fortBaseY + 15.2;
      g.add(pole);

      flagMat = new THREE.MeshBasicMaterial({ color: 0xe04f5f, side: THREE.DoubleSide });
      flagMesh = new THREE.Mesh(new THREE.PlaneGeometry(4.0, 2.2), flagMat);
      flagMesh.position.set(2.0, fortBaseY + 17.0, 0);
      g.add(flagMesh);

      barEl = document.createElement('div');
      barEl.className = 'world-hp-tag';
      barEl.style.display = 'none';
      barEl.innerHTML = `
        <div class="rounded border border-[#D4A847]/45 bg-[#09111B]/90 px-2 py-0.5 text-[10px] font-bold tracking-wide text-[#F3E7CC] whitespace-nowrap">
          <span class="fort-name">${bp.name}</span>
          <span class="fort-bonus ml-1.5 text-[#D4A847]">${bp.bonusLabel}</span>
        </div>
        <div class="h-1.5 w-24 overflow-hidden rounded-full bg-[#07111C] ring-1 ring-[#D4A847]/40">
          <div class="fort-fill h-full w-full bg-[#E04F5F]"></div>
        </div>
      `;
      enemyBarsLayer.appendChild(barEl);
    }

    // 5. Rotating Lighthouse on Zümrüt Koyu
    let lighthouseBeam: THREE.Group | null = null;
    if (bp.hasLighthouse) {
      const lhX = 9.5;
      const lhZ = -6.5;
      const lhBase = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 2.1, 14, 10), fortStoneMat);
      lhBase.position.set(lhX, 7.2, lhZ);
      g.add(lhBase);

      const lhStripe = new THREE.Mesh(new THREE.CylinderGeometry(1.58, 1.82, 4.2, 10), fortRoofMat);
      lhStripe.position.set(lhX, 7.8, lhZ);
      g.add(lhStripe);

      const lanternGlass = new THREE.Mesh(
        new THREE.CylinderGeometry(1.3, 1.3, 2.2, 10),
        new THREE.MeshBasicMaterial({ color: 0xfef3c7 }),
      );
      lanternGlass.position.set(lhX, 15.2, lhZ);
      g.add(lanternGlass);

      const cap = new THREE.Mesh(new THREE.ConeGeometry(1.6, 1.8, 10), fortRoofMat);
      cap.position.set(lhX, 17.1, lhZ);
      g.add(cap);

      lighthouseBeam = new THREE.Group();
      lighthouseBeam.position.set(lhX, 15.2, lhZ);
      const beamCone = new THREE.Mesh(
        new THREE.ConeGeometry(7.5, 42, 12, 1, true),
        new THREE.MeshBasicMaterial({
          color: 0xfde68a,
          transparent: true,
          opacity: 0.14,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        }),
      );
      beamCone.rotation.z = Math.PI / 2;
      beamCone.position.x = 21;
      lighthouseBeam.add(beamCone);
      g.add(lighthouseBeam);
    }

    scene.add(g);
    islands.push({
      blueprint: bp,
      group: g,
      hp: bp.fortMaxHp,
      maxHp: bp.fortMaxHp,
      captured: false,
      fireCd: 3.2 + idx * 0.7,
      healTick: 0,
      flagMat,
      flagMesh,
      lighthouseBeam,
      barEl,
    });
  }

  return { islands, palmCrowns };
}

export function createSeagullFlock(scene: THREE.Scene, count: number): SeagullFlock {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.65 });
  const tipMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 });

  const bodyGeo = new THREE.ConeGeometry(0.16, 0.9, 5);
  bodyGeo.rotateX(Math.PI / 2);
  const wingGeo = new THREE.BoxGeometry(0.95, 0.05, 0.34);

  interface Bird {
    root: THREE.Group;
    leftWing: THREE.Group;
    rightWing: THREE.Group;
    anchorX: number;
    anchorZ: number;
    followPlayer: boolean;
    orbitR: number;
    altitude: number;
    speed: number;
    phase: number;
    flapSpeed: number;
  }

  const birds: Bird[] = [];
  for (let i = 0; i < count; i++) {
    const root = new THREE.Group();
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    root.add(body);

    const leftWing = new THREE.Group();
    const lMesh = new THREE.Mesh(wingGeo, bodyMat);
    lMesh.position.x = -0.48;
    const lTip = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.05, 0.24), tipMat);
    lTip.position.x = -1.05;
    leftWing.add(lMesh, lTip);

    const rightWing = new THREE.Group();
    const rMesh = new THREE.Mesh(wingGeo, bodyMat);
    rMesh.position.x = 0.48;
    const rTip = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.05, 0.24), tipMat);
    rTip.position.x = 1.05;
    rightWing.add(rMesh, rTip);

    root.add(leftWing, rightWing);
    const scale = 0.85 + (i % 4) * 0.14;
    root.scale.setScalar(scale);
    group.add(root);

    const followPlayer = i < 4;
    const isl = ARCHIPELAGO_ISLANDS[i % ARCHIPELAGO_ISLANDS.length];
    birds.push({
      root,
      leftWing,
      rightWing,
      anchorX: isl.x,
      anchorZ: isl.z,
      followPlayer,
      orbitR: followPlayer ? 22 + i * 7 : isl.radius + 12 + (i % 5) * 7,
      altitude: 16 + (i % 6) * 4.5,
      speed: (0.28 + (i % 4) * 0.07) * (i % 2 === 0 ? 1 : -1),
      phase: (i / count) * Math.PI * 2,
      flapSpeed: 5.5 + (i % 3) * 1.4,
    });
  }

  scene.add(group);

  return {
    group,
    update(dt: number, simTime: number, playerX: number, playerZ: number) {
      for (const b of birds) {
        b.phase += b.speed * dt;
        const cx = b.followPlayer ? playerX : b.anchorX;
        const cz = b.followPlayer ? playerZ : b.anchorZ;
        const x = cx + Math.cos(b.phase) * b.orbitR;
        const z = cz + Math.sin(b.phase) * b.orbitR;
        const y = b.altitude + Math.sin(simTime * 1.2 + b.phase * 2) * 2.2;
        b.root.position.set(x, y, z);
        // Tangent heading along circular flight path
        const dirSign = b.speed >= 0 ? 1 : -1;
        b.root.rotation.y = Math.atan2(-Math.sin(b.phase) * dirSign, Math.cos(b.phase) * dirSign);
        b.root.rotation.z = -dirSign * 0.22;

        // Alternate soaring glide & active wingbeats
        const glideMask = Math.max(0.15, Math.sin(simTime * 0.7 + b.phase) * 0.5 + 0.5);
        const flap = Math.sin(simTime * b.flapSpeed + b.phase * 3) * 0.52 * glideMask;
        b.leftWing.rotation.z = flap;
        b.rightWing.rotation.z = -flap;
      }
    },
    dispose() {
      bodyGeo.dispose();
      wingGeo.dispose();
      bodyMat.dispose();
      tipMat.dispose();
    },
  };
}

export function createStormAtmosphere(
  scene: THREE.Scene,
  isMobile: boolean,
): StormAtmosphere {
  const count = isMobile ? 380 : 720;
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    positions[i * 3] = (Math.random() - 0.5) * 150;
    positions[i * 3 + 1] = Math.random() * 68;
    positions[i * 3 + 2] = (Math.random() - 0.5) * 150;
  }

  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const rainMat = new THREE.PointsMaterial({
    color: 0xcbe4ff,
    size: 0.48,
    transparent: true,
    opacity: 0.58,
    depthWrite: false,
  });
  const rainPoints = new THREE.Points(rainGeo, rainMat);
  rainPoints.visible = false;
  rainPoints.frustumCulled = false;
  scene.add(rainPoints);

  // Jagged procedural 3D lightning bolt in distant storm clouds
  const boltVerts = new Float32Array(10 * 3);
  const boltGeo = new THREE.BufferGeometry();
  boltGeo.setAttribute('position', new THREE.BufferAttribute(boltVerts, 3));
  const boltMat = new THREE.LineBasicMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const boltLine = new THREE.Line(boltGeo, boltMat);
  boltLine.frustumCulled = false;
  scene.add(boltLine);

  const storm: StormAtmosphere = {
    rainPoints,
    boltLine,
    boltMat,
    lightningFlash: 0,
    nextStrikeTimer: 4.5,
    update(dt: number, isStorm: boolean, cameraPos: THREE.Vector3, onThunder: () => void) {
      rainPoints.visible = isStorm;
      if (!isStorm) {
        storm.lightningFlash = Math.max(0, storm.lightningFlash - dt * 5);
        boltMat.opacity = 0;
        return storm.lightningFlash;
      }

      // Move rain volume around camera with slanted wind fall
      const posAttr = rainGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < count; i++) {
        let rx = posAttr.getX(i) + dt * 16;
        let ry = posAttr.getY(i) - dt * 66;
        let rz = posAttr.getZ(i) + dt * 8;
        if (ry < 0) {
          ry = 64 + Math.random() * 10;
          rx = cameraPos.x + (Math.random() - 0.5) * 145;
          rz = cameraPos.z + (Math.random() - 0.5) * 145;
        }
        posAttr.setXYZ(i, rx, ry, rz);
      }
      posAttr.needsUpdate = true;

      // Lightning strikes & sky flash decay
      storm.lightningFlash = Math.max(0, storm.lightningFlash - dt * 3.4);
      boltMat.opacity = Math.max(0, storm.lightningFlash * 0.95);

      storm.nextStrikeTimer -= dt;
      if (storm.nextStrikeTimer <= 0) {
        storm.nextStrikeTimer = 5.5 + Math.random() * 6.5;
        storm.lightningFlash = 1.0;

        // Generate jagged sky-to-sea bolt at medium-far distance
        const ang = Math.random() * Math.PI * 2;
        const dist = 175 + Math.random() * 120;
        let bx = cameraPos.x + Math.cos(ang) * dist;
        let bz = cameraPos.z + Math.sin(ang) * dist;
        const bAttr = boltGeo.attributes.position as THREE.BufferAttribute;
        for (let s = 0; s < 10; s++) {
          const y = (1 - s / 9) * 145;
          bx += (Math.random() - 0.5) * 16;
          bz += (Math.random() - 0.5) * 16;
          bAttr.setXYZ(s, bx, y, bz);
        }
        bAttr.needsUpdate = true;
        onThunder();
      }
      return storm.lightningFlash;
    },
    dispose() {
      rainGeo.dispose();
      rainMat.dispose();
      boltGeo.dispose();
      boltMat.dispose();
    },
  };

  return storm;
}
