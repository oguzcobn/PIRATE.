import * as THREE from 'three';

export interface ProceduralTexturePack {
  woodPlanks: THREE.CanvasTexture;
  deckPlanks: THREE.CanvasTexture;
  ironArmor: THREE.CanvasTexture;
  goldArmor: THREE.CanvasTexture;
  stoneFort: THREE.CanvasTexture;
  sailStandard: THREE.CanvasTexture;
  sailReinforced: THREE.CanvasTexture;
  sailRoyal: THREE.CanvasTexture;
  sailSpectral: THREE.CanvasTexture;
  hullBreach: THREE.CanvasTexture;
  scorchMark: THREE.CanvasTexture;
  dispose: () => void;
}

function finalizeColorTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function makeWoodTexture(baseHex: string, plankDark: string, seamColor: string): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  const plankH = 32;
  for (let row = 0; row < 8; row++) {
    const y = row * plankH;
    // Slight plank tone variation
    ctx.fillStyle = row % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.06)';
    ctx.fillRect(0, y, 256, plankH);

    // Horizontal wood grain fibers
    ctx.strokeStyle = plankDark;
    ctx.lineWidth = 1;
    for (let g = 0; g < 6; g++) {
      const gy = y + 4 + g * 4.5;
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.bezierCurveTo(85, gy + Math.sin(row + g) * 2.4, 170, gy - Math.cos(row + g) * 2.4, 256, gy);
      ctx.stroke();
    }

    // Plank seam
    ctx.fillStyle = seamColor;
    ctx.fillRect(0, y, 256, 2);

    // Vertical butt joint + iron nails
    const jointX = ((row * 97 + 44) % 210) + 20;
    ctx.fillRect(jointX, y, 2, plankH);
    ctx.fillStyle = 'rgba(18, 18, 22, 0.72)';
    ctx.fillRect(jointX - 5, y + 7, 2, 2);
    ctx.fillRect(jointX - 5, y + plankH - 9, 2, 2);
    ctx.fillRect(jointX + 5, y + 7, 2, 2);
    ctx.fillRect(jointX + 5, y + plankH - 9, 2, 2);
  }
  return c;
}

function makeIronArmorTexture(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, '#78889c');
  grad.addColorStop(0.28, '#536275');
  grad.addColorStop(0.68, '#3a4656');
  grad.addColorStop(1, '#262f3b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 128);

  // Subtle brushed steel grain
  ctx.strokeStyle = 'rgba(235, 245, 255, 0.14)';
  for (let i = 0; i < 48; i++) {
    const y = ((i * 37) % 126) + 1;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y + ((i % 3) - 1) * 1.5);
    ctx.stroke();
  }

  // Beveled plate panels with bright upper highlight & dark lower seam
  for (const px of [2, 130]) {
    ctx.strokeStyle = 'rgba(220, 234, 248, 0.35)';
    ctx.lineWidth = 2;
    ctx.strokeRect(px + 2, 4, 120, 120);
    ctx.strokeStyle = '#11161d';
    ctx.lineWidth = 3.5;
    ctx.strokeRect(px, 2, 124, 124);
  }

  // Heavy forged steel rivets
  const rivetPositions = [14, 46, 78, 110, 142, 174, 206, 238];
  for (const rx of rivetPositions) {
    for (const ry of [15, 64, 113]) {
      if (ry === 64 && rx !== 14 && rx !== 110 && rx !== 142 && rx !== 238) continue;
      ctx.fillStyle = '#0d1218';
      ctx.beginPath();
      ctx.arc(rx + 1.2, ry + 1.2, 4.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#c5d3e3';
      ctx.beginPath();
      ctx.arc(rx, ry, 3.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return c;
}

function makeGoldArmorTexture(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, '#fae084');
  grad.addColorStop(0.32, '#dfae3b');
  grad.addColorStop(0.7, '#b7811c');
  grad.addColorStop(1, '#7c510d');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 128);

  // Fine brushed gold sheen lines
  ctx.strokeStyle = 'rgba(255, 248, 210, 0.22)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 40; i++) {
    const y = ((i * 29) % 124) + 2;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }

  // Embossed double filigree panel borders
  for (const px of [2, 130]) {
    ctx.strokeStyle = '#5a3908';
    ctx.lineWidth = 3.5;
    ctx.strokeRect(px, 2, 124, 124);
    ctx.strokeStyle = 'rgba(255, 242, 185, 0.58)';
    ctx.lineWidth = 2;
    ctx.strokeRect(px + 6, 8, 112, 112);

    // Embossed diamond medallion in center of each gold plate
    const mx = px + 62;
    const my = 64;
    ctx.strokeStyle = 'rgba(92, 54, 8, 0.65)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(mx, my - 22);
    ctx.lineTo(mx + 28, my);
    ctx.lineTo(mx, my + 22);
    ctx.lineTo(mx - 28, my);
    ctx.closePath();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 236, 158, 0.24)';
    ctx.fill();
  }

  // Polished gold dome studs
  const studs = [14, 46, 78, 110, 142, 174, 206, 238];
  for (const sx of studs) {
    for (const sy of [15, 113]) {
      ctx.fillStyle = '#4e3006';
      ctx.beginPath();
      ctx.arc(sx + 1, sy + 1, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff0b3';
      ctx.beginPath();
      ctx.arc(sx, sy, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return c;
}

function makeStoneFortTexture(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#b9b0a1';
  ctx.fillRect(0, 0, 256, 256);

  const rowH = 32;
  for (let r = 0; r < 8; r++) {
    const y = r * rowH;
    const offset = (r % 2) * 32;
    for (let col = -1; col < 5; col++) {
      const x = col * 64 + offset;
      const shade = 165 + ((r * 17 + col * 31) % 30);
      ctx.fillStyle = `rgb(${shade}, ${shade - 8}, ${shade - 20})`;
      ctx.fillRect(x + 2, y + 2, 60, rowH - 4);
    }
  }
  return c;
}

function makeSailTexture(
  bgHex: string,
  stripeHex: string,
  emblem: 'compass' | 'crimson_gold' | 'royal_cross' | 'spectral',
): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 256, 256);

  // Stitched canvas vertical panels
  ctx.strokeStyle = 'rgba(40, 30, 20, 0.18)';
  ctx.lineWidth = 2;
  for (let x = 32; x < 256; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }
  // Horizontal reefing bands
  ctx.strokeStyle = 'rgba(40, 30, 20, 0.14)';
  for (let y = 64; y < 256; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }

  // Border trim
  ctx.strokeStyle = stripeHex;
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 240, 240);

  // Center insignia
  ctx.save();
  ctx.translate(128, 128);
  if (emblem === 'compass') {
    ctx.fillStyle = stripeHex;
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 2);
      ctx.beginPath();
      ctx.moveTo(0, -48);
      ctx.lineTo(12, 0);
      ctx.lineTo(0, -10);
      ctx.lineTo(-12, 0);
      ctx.closePath();
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(0, 0, 12, 0, Math.PI * 2);
    ctx.fill();
  } else if (emblem === 'crimson_gold') {
    // Upgraded crimson/gold chevron & star
    ctx.fillStyle = '#d4a847';
    ctx.beginPath();
    ctx.arc(0, 0, 44, 0, Math.PI * 2);
    ctx.strokeStyle = '#d4a847';
    ctx.lineWidth = 7;
    ctx.stroke();
    for (let i = 0; i < 8; i++) {
      ctx.rotate(Math.PI / 4);
      ctx.beginPath();
      ctx.moveTo(0, -40);
      ctx.lineTo(8, -10);
      ctx.lineTo(-8, -10);
      ctx.closePath();
      ctx.fill();
    }
  } else if (emblem === 'royal_cross') {
    ctx.fillStyle = stripeHex;
    ctx.fillRect(-16, -64, 32, 128);
    ctx.fillRect(-64, -16, 128, 32);
  } else {
    // Spectral ghost emblem
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(0, 0, 42, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(52, 211, 153, 0.35)';
    ctx.beginPath();
    ctx.moveTo(0, -52);
    ctx.lineTo(36, 28);
    ctx.lineTo(-36, 28);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  return c;
}

function makeHullBreachTexture(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);

  const cx = 128;
  const cy = 128;

  // Outer feathered blast soot halo
  const sootGrad = ctx.createRadialGradient(cx, cy, 24, cx, cy, 118);
  sootGrad.addColorStop(0, 'rgba(10, 8, 7, 0.96)');
  sootGrad.addColorStop(0.45, 'rgba(20, 14, 10, 0.78)');
  sootGrad.addColorStop(0.76, 'rgba(28, 18, 12, 0.28)');
  sootGrad.addColorStop(1, 'rgba(18, 12, 8, 0)');
  ctx.fillStyle = sootGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, 118, 0, Math.PI * 2);
  ctx.fill();

  // Radial splintered raw wood shards around impact rim
  const shards = 18;
  for (let i = 0; i < shards; i++) {
    const angle = (i / shards) * Math.PI * 2 + (i % 3) * 0.08;
    const len = 54 + ((i * 23) % 34);
    const width = 0.12 + ((i * 7) % 5) * 0.022;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);

    // Raw pale fractured timber
    ctx.fillStyle = i % 2 === 0 ? '#a67b4b' : '#7d532c';
    ctx.beginPath();
    ctx.moveTo(28, -len * width * 0.55);
    ctx.lineTo(len, 0);
    ctx.lineTo(28, len * width * 0.55);
    ctx.closePath();
    ctx.fill();

    // Charred tip accent
    ctx.strokeStyle = 'rgba(15, 10, 8, 0.85)';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.restore();
  }

  // Deep jagged dark cannonball cavity
  ctx.save();
  ctx.translate(cx, cy);
  ctx.beginPath();
  const pts = 16;
  for (let i = 0; i <= pts; i++) {
    const a = (i / pts) * Math.PI * 2;
    const r = 40 + ((i * 19) % 15) - 6;
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = '#060506';
  ctx.fill();

  // Subtle glowing ember crust along inner broken rim
  ctx.strokeStyle = 'rgba(235, 92, 24, 0.72)';
  ctx.lineWidth = 4;
  ctx.stroke();

  // Dark inner void core
  ctx.beginPath();
  ctx.arc(0, 0, 29, 0, Math.PI * 2);
  ctx.fillStyle = '#030304';
  ctx.fill();
  ctx.restore();

  return c;
}

function makeScorchMarkTexture(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);

  const cx = 128;
  const cy = 128;

  // Irregular multi-lobe soot & char cloud
  const lobes: [number, number, number, number][] = [
    [0, 0, 106, 0.82],
    [-26, -14, 72, 0.55],
    [28, -18, 68, 0.5],
    [16, 26, 76, 0.48],
    [-22, 24, 62, 0.45],
  ];
  for (const [ox, oy, rad, alpha] of lobes) {
    const g = ctx.createRadialGradient(cx + ox, cy + oy, rad * 0.08, cx + ox, cy + oy, rad);
    g.addColorStop(0, `rgba(12, 9, 7, ${alpha})`);
    g.addColorStop(0.55, `rgba(26, 17, 12, ${alpha * 0.52})`);
    g.addColorStop(1, 'rgba(20, 14, 10, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx + ox, cy + oy, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fine charred plank fractures radiating from blast center
  ctx.strokeStyle = 'rgba(8, 6, 5, 0.78)';
  ctx.lineWidth = 2.4;
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + 0.25;
    const len = 46 + ((i * 29) % 44);
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 10, cy + Math.sin(a) * 10);
    ctx.lineTo(
      cx + Math.cos(a + 0.08) * (len * 0.55),
      cy + Math.sin(a + 0.08) * (len * 0.55),
    );
    ctx.lineTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len);
    ctx.stroke();
  }

  // Faint singed copper-amber ash center
  const core = ctx.createRadialGradient(cx, cy, 4, cx, cy, 38);
  core.addColorStop(0, 'rgba(92, 42, 16, 0.45)');
  core.addColorStop(1, 'rgba(20, 12, 8, 0)');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(cx, cy, 38, 0, Math.PI * 2);
  ctx.fill();

  return c;
}

function finalizeDecalTexture(canvas: HTMLCanvasElement, anisotropy: number): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTexturePack(renderer: THREE.WebGLRenderer): ProceduralTexturePack {
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy() || 1);

  const woodPlanks = finalizeColorTexture(
    makeWoodTexture('#5c361d', 'rgba(34,18,8,0.45)', 'rgba(20,10,5,0.75)'),
    maxAniso,
    2,
    2,
  );
  const deckPlanks = finalizeColorTexture(
    makeWoodTexture('#8f6239', 'rgba(56,34,16,0.35)', 'rgba(32,18,8,0.65)'),
    maxAniso,
    2,
    3,
  );
  const ironArmor = finalizeColorTexture(makeIronArmorTexture(), maxAniso, 3, 1);
  const goldArmor = finalizeColorTexture(makeGoldArmorTexture(), maxAniso, 3, 1);
  const stoneFort = finalizeColorTexture(makeStoneFortTexture(), maxAniso, 3, 2);

  const sailStandard = finalizeColorTexture(makeSailTexture('#f4e9d3', '#232833', 'compass'), maxAniso);
  const sailReinforced = finalizeColorTexture(makeSailTexture('#231618', '#b91c1c', 'crimson_gold'), maxAniso);
  const sailRoyal = finalizeColorTexture(makeSailTexture('#f7ece3', '#991b1b', 'royal_cross'), maxAniso);
  const sailSpectral = finalizeColorTexture(makeSailTexture('#13242b', '#10b981', 'spectral'), maxAniso);
  const hullBreach = finalizeDecalTexture(makeHullBreachTexture(), maxAniso);
  const scorchMark = finalizeDecalTexture(makeScorchMarkTexture(), maxAniso);

  const all = [
    woodPlanks,
    deckPlanks,
    ironArmor,
    goldArmor,
    stoneFort,
    sailStandard,
    sailReinforced,
    sailRoyal,
    sailSpectral,
    hullBreach,
    scorchMark,
  ];

  return {
    woodPlanks,
    deckPlanks,
    ironArmor,
    goldArmor,
    stoneFort,
    sailStandard,
    sailReinforced,
    sailRoyal,
    sailSpectral,
    hullBreach,
    scorchMark,
    dispose: () => {
      for (const t of all) t.dispose();
    },
  };
}
