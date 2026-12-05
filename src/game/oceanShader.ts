import * as THREE from 'three';
import { ARCHIPELAGO_ISLANDS, WEATHER_PRESETS } from './types';

export const BASE_WAVES: [number, number, number, number][] = [
  [0.94, 0.34, 0.18, 72.0],
  [0.78, -0.62, 0.15, 48.0],
  [0.99, -0.14, 0.13, 32.0],
  [0.52, 0.85, 0.11, 22.0],
  [-0.36, 0.93, 0.09, 15.5],
  [0.86, 0.51, 0.08, 10.8],
];

const GLSL_SKY = `
  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }
  float fbm3(vec2 p) {
    float v = 0.0;
    float a = 0.52;
    mat2 r = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 3; i++) {
      v += a * vnoise(p);
      p = r * p * 2.03 + vec2(13.1, 7.7);
      a *= 0.5;
    }
    return v;
  }
  vec3 getSkyColor(vec3 dir, vec3 sunDir, float clouds, float time, float lightning, bool includeDisc) {
    float y = max(dir.y, 0.0);
    float sunElev = sunDir.y;
    float sunset = smoothstep(-0.08, 0.06, sunElev) * (1.0 - smoothstep(0.10, 0.38, sunElev));
    float storm = smoothstep(0.55, 0.95, clouds);

    vec3 zenith = mix(vec3(0.06, 0.25, 0.58), vec3(0.10, 0.13, 0.29), sunset * 0.85);
    vec3 horizon = mix(vec3(0.52, 0.76, 0.92), vec3(0.96, 0.44, 0.16), sunset);
    zenith = mix(zenith, vec3(0.07, 0.10, 0.14), storm * 0.84);
    horizon = mix(horizon, vec3(0.20, 0.25, 0.31), storm * 0.84);

    vec3 sky = mix(zenith, horizon, pow(1.0 - y, 3.0));
    float sunAmt = max(dot(dir, sunDir), 0.0);
    vec3 sunCol = mix(vec3(1.0, 0.42, 0.14), vec3(1.0, 0.95, 0.84), smoothstep(0.0, 0.32, sunElev));
    float vis = 1.0 - storm * 0.8;
    sky += sunCol * pow(sunAmt, 8.0) * 0.35 * vis;
    sky += sunCol * pow(sunAmt, 64.0) * 0.62 * vis;
    if (includeDisc) sky += sunCol * smoothstep(0.9993, 0.9997, sunAmt) * 4.0 * vis;

    if (y > 0.02 && clouds > 0.01) {
      vec2 cuv = dir.xz / (y + 0.18) * 1.12 + vec2(time * 0.013, time * 0.007);
      float cn = fbm3(cuv * 1.4);
      float cm = smoothstep(mix(0.80, 0.20, clouds), mix(0.95, 0.46, clouds), cn) * smoothstep(0.02, 0.16, y);
      vec3 cLit = mix(vec3(0.97, 0.98, 1.0), vec3(1.0, 0.60, 0.34), sunset * 0.9);
      cLit = mix(cLit, vec3(0.38, 0.43, 0.50), storm * 0.78);
      vec3 cDark = mix(vec3(0.46, 0.54, 0.66), vec3(0.32, 0.20, 0.26), sunset * 0.85);
      cDark = mix(cDark, vec3(0.11, 0.14, 0.18), storm * 0.88);
      vec3 cloudCol = mix(cDark, cLit, cn);
      cloudCol += vec3(0.55, 0.72, 1.0) * lightning * (0.45 + cn * 0.8);
      sky = mix(sky, cloudCol, cm * 0.86);
    }

    sky += vec3(0.35, 0.48, 0.72) * lightning * 0.35;
    return sky;
  }
`;

export interface OceanSystem {
  skyDome: THREE.Mesh;
  skyMat: THREE.ShaderMaterial;
  oceanMesh: THREE.Mesh;
  oceanMat: THREE.ShaderMaterial;
  waveUniforms: THREE.Vector4[];
  wakeTrail: THREE.Vector4[];
  splashUniforms: THREE.Vector4[];
  updateWaves: (weatherIdx: number, windAngle: number) => void;
  sampleAt: (x: number, z: number, time: number) => { y: number; nx: number; nz: number };
  triggerSplash: (x: number, z: number, time: number) => void;
  dispose: () => void;
}

export function createOceanAndSky(isMobile: boolean, isSoftwareGl: boolean): OceanSystem {
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uSunDir: { value: new THREE.Vector3(0, 0.6, -0.8) },
      uClouds: { value: 0.26 },
      uTime: { value: 0 },
      uLightning: { value: 0 },
      uFogBoost: { value: 0 },
      uFogColor: { value: new THREE.Color(0x6d8294) },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      precision highp float;
      varying vec3 vDir;
      uniform vec3 uSunDir;
      uniform float uClouds;
      uniform float uTime;
      uniform float uLightning;
      uniform float uFogBoost;
      uniform vec3 uFogColor;
      ${GLSL_SKY}
      void main() {
        vec3 d = normalize(vDir);
        vec3 sky = getSkyColor(d, normalize(uSunDir), uClouds, uTime, uLightning, true);
        float mistBand = (1.0 - smoothstep(0.02, 0.48, max(0.0, d.y))) * uFogBoost;
        sky = mix(sky, uFogColor, clamp(mistBand * 0.92 + uFogBoost * 0.28, 0.0, 0.96));
        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });
  const skyGeo = new THREE.SphereGeometry(2300, 24, 16);
  const skyDome = new THREE.Mesh(skyGeo, skyMat);

  const gridRes = isSoftwareGl ? 88 : isMobile ? 110 : 156;
  const oceanGeo = new THREE.PlaneGeometry(2.0, 2.0, gridRes, gridRes);
  oceanGeo.rotateX(-Math.PI / 2);
  const oPos = oceanGeo.attributes.position;
  for (let i = 0; i < oPos.count; i++) {
    const nx = oPos.getX(i);
    const nz = oPos.getZ(i);
    oPos.setXYZ(
      i,
      Math.sign(nx) * Math.pow(Math.abs(nx), 2.15) * 1300,
      0,
      Math.sign(nz) * Math.pow(Math.abs(nz), 2.15) * 1300,
    );
  }
  oceanGeo.computeBoundingSphere();

  const waveUniforms = Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, 0, 10));
  const wakeTrail = Array.from({ length: 12 }, () => new THREE.Vector4(0, 0, -999, 0));
  const splashUniforms = Array.from({ length: 5 }, () => new THREE.Vector4(0, 0, -999, 0));
  const islandUniforms = ARCHIPELAGO_ISLANDS.map(
    (isl) => new THREE.Vector4(isl.x, isl.z, isl.radius, 1.0),
  );
  let splashHead = 0;

  const oceanMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uWaves: { value: waveUniforms },
      uWakeTrail: { value: wakeTrail },
      uSplashes: { value: splashUniforms },
      uIslands: { value: islandUniforms },
      uSunDir: { value: new THREE.Vector3(0, 0.6, -0.8) },
      uClouds: { value: 0.26 },
      uLightning: { value: 0 },
      uWindFactor: { value: 0.3 },
      uDeepColor: { value: new THREE.Color(0.01, 0.09, 0.21) },
      uShallowColor: { value: new THREE.Color(0.02, 0.42, 0.5) },
      uCameraPos: { value: new THREE.Vector3() },
      uGridOffset: { value: new THREE.Vector2() },
      uShipPos: { value: new THREE.Vector3() },
      uShipDir: { value: new THREE.Vector2(0, 1) },
      uShipSpeed: { value: 0.5 },
      uFogBoost: { value: 0 },
      uFogColor: { value: new THREE.Color(0x6d8294) },
    },
    vertexShader: `
      precision highp float;
      uniform float uTime;
      uniform vec4 uWaves[6];
      uniform vec4 uSplashes[5];
      uniform vec3 uCameraPos;
      uniform vec2 uGridOffset;
      uniform vec3 uShipPos;
      uniform vec2 uShipDir;
      uniform float uShipSpeed;

      varying vec3 vWorldPos;
      varying vec3 vNormal;
      varying float vCrest;
      varying float vWake;

      vec3 gerstner(vec4 w, vec3 p, inout vec3 T, inout vec3 B, float fade) {
        float st = w.z * fade;
        float k = 6.2831853 / w.w;
        float c = sqrt(9.81 / k);
        vec2 d = normalize(w.xy);
        float f = k * (dot(d, p.xz) - c * uTime);
        float a = st / k;
        float sf = sin(f), cf = cos(f);
        T += vec3(-d.x * d.x * st * sf, d.x * st * cf, -d.x * d.y * st * sf);
        B += vec3(-d.x * d.y * st * sf, d.y * st * cf, -d.y * d.y * st * sf);
        return vec3(d.x * a * cf, a * sf, d.y * a * cf);
      }

      void main() {
        vec3 wb = vec3(position.x + uGridOffset.x, 0.0, position.z + uGridOffset.y);
        float dist = length(wb.xz - uCameraPos.xz);
        float fade = 1.0 - smoothstep(220.0, 1150.0, dist);

        vec3 T = vec3(1.0, 0.0, 0.0);
        vec3 B = vec3(0.0, 0.0, 1.0);
        vec3 disp = wb;
        for (int i = 0; i < 6; i++) disp += gerstner(uWaves[i], wb, T, B, fade);

        float wake = 0.0;
        if (uShipSpeed > 0.02) {
          vec2 sDir = normalize(uShipDir);
          vec2 sRight = vec2(-sDir.y, sDir.x);
          vec2 rel = disp.xz - uShipPos.xz;
          float along = dot(rel, sDir);
          float across = abs(dot(rel, sRight));
          float bow = exp(-pow((along - 7.4) / 2.8, 2.0)) * exp(-pow(across / 3.1, 2.0));
          disp.y += bow * 0.65 * uShipSpeed;
          wake += bow * 1.32 * uShipSpeed;

          float behind = -along + 5.0;
          if (behind > 0.0 && behind < 98.0) {
            float armPos = 2.1 + behind * 0.3535;
            float armDist = abs(across - armPos);
            float armEnv = exp(-pow(armDist / (1.8 + behind * 0.055), 2.0)) * exp(-behind * 0.024) * smoothstep(0.0, 4.5, behind);
            disp.y += cos(armDist * 1.3 - uTime * 4.0) * armEnv * 0.40 * uShipSpeed;
            wake += armEnv * 0.94 * uShipSpeed;
          }
        }

        for (int i = 0; i < 5; i++) {
          vec4 sp = uSplashes[i];
          float age = uTime - sp.z;
          if (sp.w > 0.5 && age > 0.0 && age < 3.4) {
            float rd = length(disp.xz - sp.xy);
            float rad = age * 11.5;
            float band = exp(-pow((rd - rad) / 2.2, 2.0));
            float dec = pow(1.0 - age / 3.4, 2.0);
            disp.y += sin((rd - rad) * 2.4) * band * dec * 0.72;
            wake += band * dec * 1.12;
          }
        }

        vNormal = normalize(cross(B, T));
        float jac = clamp(1.0 - (T.x * B.z - T.z * B.x), 0.0, 1.4);
        vCrest = clamp(disp.y * 0.22 + jac * 0.85, 0.0, 1.5);
        vWake = clamp(wake, 0.0, 1.5);
        vWorldPos = disp;
        gl_Position = projectionMatrix * viewMatrix * vec4(disp, 1.0);
      }
    `,
    fragmentShader: `
      precision highp float;
      uniform float uTime;
      uniform vec4 uWakeTrail[12];
      uniform vec4 uIslands[4];
      uniform vec3 uSunDir;
      uniform float uClouds;
      uniform float uLightning;
      uniform float uWindFactor;
      uniform float uFogBoost;
      uniform vec3 uFogColor;
      uniform vec3 uDeepColor;
      uniform vec3 uShallowColor;
      uniform vec3 uCameraPos;
      uniform vec3 uShipPos;
      uniform vec2 uShipDir;

      varying vec3 vWorldPos;
      varying vec3 vNormal;
      varying float vCrest;
      varying float vWake;

      ${GLSL_SKY}

      float ggx(float NoH, float r) {
        float a = r * r;
        float a2 = a * a;
        float d = (NoH * NoH) * (a2 - 1.0) + 1.0;
        return a2 / max(3.14159265 * d * d, 0.0001);
      }

      void main() {
        vec3 V = normalize(uCameraPos - vWorldPos);
        float dist = length(uCameraPos - vWorldPos);

        vec2 p1 = vWorldPos.xz * 0.28 + vec2(uTime * 0.35, uTime * 0.18);
        vec2 p2 = vWorldPos.xz * 0.80 - vec2(uTime * 0.26, -uTime * 0.40);
        float eps = 0.095;
        float h0 = vnoise(p1) * 0.6 + vnoise(p2) * 0.4;
        float hx = vnoise(p1 + vec2(eps, 0.0)) * 0.6 + vnoise(p2 + vec2(eps * 2.2, 0.0)) * 0.4;
        float hz = vnoise(p1 + vec2(0.0, eps)) * 0.6 + vnoise(p2 + vec2(0.0, eps * 2.2)) * 0.4;
        float fade = 1.0 - smoothstep(30.0, 350.0, dist);
        vec3 N = normalize(vNormal + vec3((h0 - hx) * 1.12 * fade, 0.0, (h0 - hz) * 1.12 * fade));

        vec3 sunDir = normalize(uSunDir);
        float storm = smoothstep(0.55, 0.95, uClouds);
        float NoV = max(dot(N, V), 0.0);
        float fresnel = clamp(0.02 + 0.98 * pow(1.0 - NoV, 5.0), 0.02, 0.96);

        vec3 R = reflect(-V, N);
        R.y = max(R.y, 0.01);
        vec3 skyRefl = getSkyColor(R, sunDir, uClouds, uTime, uLightning, false);

        float NoL = max(dot(N, sunDir), 0.0);
        vec3 waterBody = mix(uDeepColor, uShallowColor, clamp(NoL * 0.45 + 0.25, 0.0, 1.0));

        // Multi-island turquoise shoals and breaking shore foam across the archipelago
        float shoalT = 0.0;
        float shoreFoam = 0.0;
        for (int i = 0; i < 4; i++) {
          vec4 isl = uIslands[i];
          float islDist = length(vWorldPos.xz - isl.xy);
          float r = isl.z;
          shoalT = max(shoalT, 1.0 - smoothstep(r * 0.85, r * 2.15, islDist));
          float sf = (1.0 - smoothstep(r * 0.88, r * 1.32, islDist)) * (0.45 + 0.55 * sin(islDist * 1.15 - uTime * 2.6 + float(i)));
          shoreFoam = max(shoreFoam, sf);
        }
        waterBody = mix(waterBody, vec3(0.03, 0.58, 0.59), shoalT * (0.68 - storm * 0.25));

        vec3 sss = vec3(0.04, 0.72, 0.68) * smoothstep(0.18, 1.05, vCrest) * (0.28 + 0.72 * pow(max(dot(V, -sunDir), 0.0), 3.0)) * (0.55 - storm * 0.25);
        vec3 color = mix(waterBody + sss, skyRefl, fresnel);

        vec3 H = normalize(sunDir + V);
        float rough = 0.06 + uWindFactor * 0.06 + smoothstep(20.0, 440.0, dist) * 0.14;
        vec3 sunCol = mix(vec3(1.0, 0.46, 0.18), vec3(1.0, 0.96, 0.88), smoothstep(0.0, 0.3, sunDir.y));
        color += sunCol * (ggx(max(dot(N, H), 0.0), rough) * 0.055) * (1.0 - storm * 0.75);
        color += vec3(0.65, 0.80, 1.0) * uLightning * (0.14 + fresnel * 0.42);

        float trail = 0.0;
        if (dist < 220.0) {
          for (int i = 0; i < 12; i++) {
            vec4 wp = uWakeTrail[i];
            float age = uTime - wp.z;
            if (age >= 0.0 && age < 6.5 && wp.w > 0.05) {
              float d = length(vWorldPos.xz - wp.xy);
              float rad = 2.1 + age * 1.1;
              float f = pow(1.0 - age / 6.5, 2.0);
              trail += exp(-pow(d / rad, 2.0)) * f * wp.w * 0.85;
            }
          }
        }

        float fn = fbm3(vWorldPos.xz * 0.28 + vec2(uTime * 0.18, uTime * 0.12));
        float crestFoam = smoothstep(0.46 - uWindFactor * 0.2, 1.02, vCrest + (fn - 0.5) * 0.5) * smoothstep(0.32, 0.74, fn);
        float totalFoam = clamp(crestFoam * 0.76 + (vWake + trail + shoreFoam) * smoothstep(0.16, 0.72, fn), 0.0, 0.94);
        color = mix(color, vec3(0.92, 0.96, 1.0) * (0.72 + 0.28 * NoL + uLightning * 0.3), totalFoam);

        // Diegetic brass broadside firing arc painted softly on water surface
        vec2 sDir = normalize(uShipDir);
        vec2 sRight = vec2(-sDir.y, sDir.x);
        vec2 sRel = vWorldPos.xz - uShipPos.xz;
        float sDist = length(sRel);
        if (sDist > 12.0 && sDist < 88.0) {
          float sideDot = abs(dot(sRel / sDist, sRight));
          if (sideDot > 0.71) {
            float outerRing = exp(-pow((sDist - 85.0) / 1.7, 2.0));
            float innerTick = exp(-pow((sDist - 48.0) / 1.2, 2.0)) * 0.14;
            float arcFill = smoothstep(0.71, 0.85, sideDot) * 0.055 * (1.0 - sDist / 92.0);
            color += vec3(0.84, 0.66, 0.28) * (outerRing * 0.34 + innerTick + arcFill);
          }
        }

        vec3 skyFogCol = getSkyColor(normalize(vec3(vWorldPos.x - uCameraPos.x, 0.015, vWorldPos.z - uCameraPos.z)), sunDir, uClouds, uTime, uLightning, false);
        vec3 fogCol = mix(skyFogCol, uFogColor, clamp(uFogBoost * 0.92, 0.0, 1.0));
        float baseFog = 1.0 - exp(-pow(dist * (0.00075 + storm * 0.00115), 1.55));
        float denseFog = 1.0 - exp(-pow(dist * 0.0095, 1.45));
        float fogF = max(baseFog, denseFog * uFogBoost);
        color = mix(color, fogCol, clamp(fogF, 0.0, 0.98));

        gl_FragColor = vec4(color, 1.0);
      }
    `,
  });

  const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
  const sampleOut = { y: 0, nx: 0, nz: 0 };

  function updateWaves(weatherIdx: number, windAngle: number): void {
    const preset = WEATHER_PRESETS[weatherIdx % WEATHER_PRESETS.length];
    const windNorm = (preset.wind - 2) / 53;
    const cosR = Math.cos(windAngle);
    const sinR = Math.sin(windAngle);
    for (let i = 0; i < 6; i++) {
      const bw = BASE_WAVES[i];
      const rx = bw[0] * cosR - bw[1] * sinR;
      const rz = bw[0] * sinR + bw[1] * cosR;
      waveUniforms[i].set(
        rx,
        rz,
        Math.min(bw[2] * (0.24 + windNorm * 0.96), 0.27),
        bw[3] * (0.75 + windNorm * 0.55),
      );
    }
    oceanMat.uniforms.uWindFactor.value = windNorm;
  }

  function sampleAt(x: number, z: number, time: number): { y: number; nx: number; nz: number } {
    let dy = 0;
    let ty = 0;
    let by = 0;
    for (let i = 0; i < 6; i++) {
      const w = waveUniforms[i];
      const k = 6.2831853 / w.w;
      const c = Math.sqrt(9.81 / k);
      const len = Math.hypot(w.x, w.y) || 1;
      const dx = w.x / len;
      const dz = w.y / len;
      const f = k * (dx * x + dz * z - c * time);
      const a = w.z / k;
      dy += a * Math.sin(f);
      const cf = Math.cos(f);
      ty += dx * w.z * cf;
      by += dz * w.z * cf;
    }
    sampleOut.y = dy;
    sampleOut.nx = -ty;
    sampleOut.nz = -by;
    return sampleOut;
  }

  function triggerSplash(x: number, z: number, time: number): void {
    splashUniforms[splashHead].set(x, z, time, 1.0);
    splashHead = (splashHead + 1) % splashUniforms.length;
  }

  return {
    skyDome,
    skyMat,
    oceanMesh,
    oceanMat,
    waveUniforms,
    wakeTrail,
    splashUniforms,
    updateWaves,
    sampleAt,
    triggerSplash,
    dispose: () => {
      skyGeo.dispose();
      skyMat.dispose();
      oceanGeo.dispose();
      oceanMat.dispose();
    },
  };
}
