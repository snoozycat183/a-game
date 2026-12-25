import * as THREE from 'three';
import { StageTheme } from './types';

export interface PBRTextureSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap?: THREE.CanvasTexture;
  dispose: () => void;
}

// Fast deterministic periodic hash for truly seamless tiling textures
function periodicHash(ix: number, iy: number, period: number, seed: number): number {
  const x = ((ix % period) + period) % period;
  const y = ((iy % period) + period) % period;
  const s = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return s - Math.floor(s);
}

function periodicValueNoise(u: number, v: number, freq: number, seed: number): number {
  const x = u * freq;
  const y = v * freq;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const n00 = periodicHash(ix, iy, freq, seed);
  const n10 = periodicHash(ix + 1, iy, freq, seed);
  const n01 = periodicHash(ix, iy + 1, freq, seed);
  const n11 = periodicHash(ix + 1, iy + 1, freq, seed);
  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

function tileFbm(u: number, v: number, baseFreq: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let freq = baseFreq;
  for (let i = 0; i < octaves; i++) {
    sum += periodicValueNoise(u, v, freq, seed + i * 19.3) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}

function configureTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  isColor: boolean,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  return tex;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function lerpColor(a: THREE.Color, b: THREE.Color, t: number): [number, number, number] {
  const k = Math.max(0, Math.min(1, t));
  return [
    (a.r + (b.r - a.r) * k) * 255,
    (a.g + (b.g - a.g) * k) * 255,
    (a.b + (b.b - a.b) * k) * 255,
  ];
}

/**
 * Seamless high-resolution terrain PBR maps (desert dunes, alpine snow, grass micro-bump).
 */
export function createTerrainPBRTextures(theme: StageTheme, maxAnisotropy: number): PBRTextureSet {
  const size = 256;
  const [cCanvas, cCtx] = makeCanvas(size, size);
  const [bCanvas, bCtx] = makeCanvas(size, size);
  const [rCanvas, rCtx] = makeCanvas(size, size);

  const cImg = cCtx.createImageData(size, size);
  const bImg = bCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);

  const base = new THREE.Color(theme.groundBase);
  const accent = new THREE.Color(theme.groundAccent);
  const deep = base.clone().multiplyScalar(0.68);
  const highlight = accent.clone().lerp(new THREE.Color(0xffffff), 0.28);

  const seed = 3.1 + theme.index * 17.4;
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = (y * size + x) * 4;
      const n1 = tileFbm(u, v, 6, 4, seed);
      const n2 = tileFbm(u, v, 24, 2, seed + 5.7);

      let h = n1 * 0.72 + n2 * 0.28;
      let rgb: [number, number, number];
      let rough = 215;

      if (theme.index === 1) {
        // Taco Desert: wind-swept sculpted sand dunes with sparkling mineral flecks
        const ripple = Math.sin((u * 8 + v * 3 + n1 * 1.4) * Math.PI * 2) * 0.5 + 0.5;
        h = ripple * 0.52 + n1 * 0.34 + n2 * 0.14;
        rgb = h > 0.55 ? lerpColor(accent, highlight, (h - 0.55) / 0.45) : lerpColor(deep, base, h / 0.55);
        const sparkle = periodicHash(x, y, size, 91) > 0.992 ? 42 : 0;
        rgb[0] += sparkle;
        rgb[1] += sparkle * 0.9;
        rgb[2] += sparkle * 0.6;
        rough = sparkle > 0 ? 75 : 195 + n2 * 45;
      } else if (theme.index === 2) {
        // Slushy Peaks: glistening glacial snow drifts & icy frost ridges
        const drift = Math.sin((u * 4 - v * 2 + n1 * 1.6) * Math.PI * 2) * 0.5 + 0.5;
        h = drift * 0.42 + n1 * 0.42 + n2 * 0.16;
        rgb = h > 0.52 ? lerpColor(accent, new THREE.Color(0xf8fafc), (h - 0.52) / 0.48) : lerpColor(deep, base, h / 0.52);
        const glint = periodicHash(x, y, size, 43) > 0.988 ? 48 : 0;
        rgb[0] += glint;
        rgb[1] += glint;
        rgb[2] += glint;
        rough = glint > 0 ? 45 : 135 + (1 - h) * 70;
      } else {
        // Stage 0 grass micro-bump & subtle tint fallback
        rgb = lerpColor(deep, highlight, h);
        rough = 195 + n2 * 45;
      }

      cImg.data[idx] = clampByte(rgb[0]);
      cImg.data[idx + 1] = clampByte(rgb[1]);
      cImg.data[idx + 2] = clampByte(rgb[2]);
      cImg.data[idx + 3] = 255;

      const bv = clampByte(h * 255);
      bImg.data[idx] = bv;
      bImg.data[idx + 1] = bv;
      bImg.data[idx + 2] = bv;
      bImg.data[idx + 3] = 255;

      const rv = clampByte(rough);
      rImg.data[idx] = rv;
      rImg.data[idx + 1] = rv;
      rImg.data[idx + 2] = rv;
      rImg.data[idx + 3] = 255;
    }
  }

  cCtx.putImageData(cImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  // Add scattered desert pebbles or alpine frost crystals
  if (theme.index === 1 || theme.index === 2) {
    for (let i = 0; i < 65; i++) {
      const px = periodicHash(i, 1, 999, seed) * size;
      const py = periodicHash(i, 2, 999, seed) * size;
      const rad = 1.2 + periodicHash(i, 3, 999, seed) * 2.8;
      cCtx.fillStyle = theme.index === 1 ? 'rgba(120, 62, 22, 0.38)' : 'rgba(186, 230, 253, 0.45)';
      cCtx.beginPath();
      cCtx.ellipse(px, py, rad * 1.2, rad * 0.8, i * 0.7, 0, Math.PI * 2);
      cCtx.fill();
      bCtx.fillStyle = 'rgba(230,230,230,0.45)';
      bCtx.beginPath();
      bCtx.arc(px, py, rad, 0, Math.PI * 2);
      bCtx.fill();
    }
  }

  const repeat = theme.index === 0 ? 22 : 18;
  const map = configureTexture(cCanvas, repeat, repeat, true, maxAnisotropy);
  const bumpMap = configureTexture(bCanvas, repeat, repeat, false, maxAnisotropy);
  const roughnessMap = configureTexture(rCanvas, repeat, repeat, false, maxAnisotropy);

  return {
    map,
    bumpMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      bumpMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/**
 * Rich organic geological rock with strata veins, crevices, quartz flecks & mossy lichen.
 */
export function createRockPBR(baseHex: number, mossHex: number | null, maxAnisotropy: number, repeat = 2): PBRTextureSet {
  const size = 256;
  const [cCanvas, cCtx] = makeCanvas(size, size);
  const [bCanvas, bCtx] = makeCanvas(size, size);
  const [rCanvas, rCtx] = makeCanvas(size, size);

  const cImg = cCtx.createImageData(size, size);
  const bImg = bCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);

  const base = new THREE.Color(baseHex);
  const dark = base.clone().multiplyScalar(0.55);
  const light = base.clone().lerp(new THREE.Color(0xf8fafc), 0.28);
  const moss = mossHex !== null ? new THREE.Color(mossHex) : null;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = (y * size + x) * 4;
      const macro = tileFbm(u, v, 5, 4, 11.2);
      const grain = tileFbm(u, v, 20, 3, 27.8);
      const strata = Math.sin((v * 7 + macro * 1.9) * Math.PI * 2) * 0.5 + 0.5;
      const crackRaw = Math.abs(tileFbm(u, v, 8, 3, 41.5) - 0.5) * 2;
      const crack = THREE.MathUtils.smoothstep(crackRaw, 0.03, 0.14);

      const h = (macro * 0.48 + strata * 0.24 + grain * 0.28) * (0.45 + 0.55 * crack);
      let rgb = h > 0.56 ? lerpColor(base, light, (h - 0.56) / 0.44) : lerpColor(dark, base, h / 0.56);

      // Subtle crystalline quartz specks
      if (periodicHash(x, y, size, 17) > 0.99) {
        rgb = [Math.min(255, rgb[0] + 55), Math.min(255, rgb[1] + 55), Math.min(255, rgb[2] + 60)];
      }

      // Organic moss/lichen patches
      let rough = 210 + (1 - h) * 35;
      if (moss) {
        const mossMask = THREE.MathUtils.smoothstep(tileFbm(u, v, 4, 3, 63.1), 0.58, 0.72);
        if (mossMask > 0) {
          const mCol = lerpColor(moss.clone().multiplyScalar(0.75), moss.clone().lerp(new THREE.Color(0xd9f99d), 0.25), grain);
          rgb[0] += (mCol[0] - rgb[0]) * mossMask * 0.8;
          rgb[1] += (mCol[1] - rgb[1]) * mossMask * 0.8;
          rgb[2] += (mCol[2] - rgb[2]) * mossMask * 0.8;
          rough = 240;
        }
      }

      cImg.data[idx] = clampByte(rgb[0]);
      cImg.data[idx + 1] = clampByte(rgb[1]);
      cImg.data[idx + 2] = clampByte(rgb[2]);
      cImg.data[idx + 3] = 255;

      const bv = clampByte(h * 255);
      bImg.data[idx] = bv;
      bImg.data[idx + 1] = bv;
      bImg.data[idx + 2] = bv;
      bImg.data[idx + 3] = 255;

      const rv = clampByte(rough);
      rImg.data[idx] = rv;
      rImg.data[idx + 1] = rv;
      rImg.data[idx + 2] = rv;
      rImg.data[idx + 3] = 255;
    }
  }

  cCtx.putImageData(cImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const map = configureTexture(cCanvas, repeat, repeat, true, maxAnisotropy);
  const bumpMap = configureTexture(bCanvas, repeat, repeat, false, maxAnisotropy);
  const roughnessMap = configureTexture(rCanvas, repeat, repeat, false, maxAnisotropy);

  return {
    map,
    bumpMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      bumpMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/**
 * Carved temple ashlar stone blocks with mortar seams, weathering & ancient runes.
 */
export function createCarvedStonePBR(baseHex: number, maxAnisotropy: number, repeat = 2): PBRTextureSet {
  const size = 256;
  const [cCanvas, cCtx] = makeCanvas(size, size);
  const [bCanvas, bCtx] = makeCanvas(size, size);
  const [rCanvas, rCtx] = makeCanvas(size, size);

  const base = new THREE.Color(baseHex);
  cCtx.fillStyle = '#' + base.clone().multiplyScalar(0.45).getHexString();
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#202020';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#dcdcdc';
  rCtx.fillRect(0, 0, size, size);

  const rows = 4;
  const cols = 4;
  const rh = size / rows;
  const cw = size / cols;

  for (let row = 0; row < rows; row++) {
    const offset = row % 2 === 0 ? 0 : cw * 0.5;
    for (let col = -1; col <= cols; col++) {
      const bx = col * cw + offset + 3;
      const by = row * rh + 3;
      const bw = cw - 6;
      const bh = rh - 6;
      const shade = 0.82 + periodicHash(col + 2, row, 16, 7.1) * 0.3;
      const blockCol = base.clone().multiplyScalar(shade);
      cCtx.fillStyle = '#' + blockCol.getHexString();
      cCtx.fillRect(bx, by, bw, bh);

      // Soft beveled top/left highlight
      cCtx.fillStyle = 'rgba(255,255,255,0.12)';
      cCtx.fillRect(bx, by, bw, 4);
      cCtx.fillRect(bx, by, 4, bh);
      // Lower shadow bevel
      cCtx.fillStyle = 'rgba(0,0,0,0.22)';
      cCtx.fillRect(bx, by + bh - 4, bw, 4);

      // Bump height per block
      const bVal = Math.round(165 + shade * 45);
      bCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
      bCtx.fillRect(bx, by, bw, bh);
      bCtx.strokeStyle = '#606060';
      bCtx.lineWidth = 2;
      bCtx.strokeRect(bx + 1, by + 1, bw - 2, bh - 2);
    }
  }

  // Layer fine stone grain pitting across the whole sheet
  for (let i = 0; i < 650; i++) {
    const px = periodicHash(i, 1, 999, 13.7) * size;
    const py = periodicHash(i, 2, 999, 13.7) * size;
    const r = 0.8 + periodicHash(i, 3, 999, 13.7) * 2.2;
    cCtx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.14)' : 'rgba(255,255,255,0.1)';
    cCtx.fillRect(px, py, r, r);
    bCtx.fillStyle = i % 2 === 0 ? 'rgba(50,50,50,0.22)' : 'rgba(240,240,240,0.18)';
    bCtx.fillRect(px, py, r, r);
  }

  const map = configureTexture(cCanvas, repeat, repeat, true, maxAnisotropy);
  const bumpMap = configureTexture(bCanvas, repeat, repeat, false, maxAnisotropy);
  const roughnessMap = configureTexture(rCanvas, repeat, repeat, false, maxAnisotropy);
  return {
    map,
    bumpMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      bumpMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/**
 * Furrowed organic tree bark with deep vertical ridges & knots.
 */
export function createBarkPBR(baseHex: number, maxAnisotropy: number): PBRTextureSet {
  const size = 256;
  const [cCanvas, cCtx] = makeCanvas(size, size);
  const [bCanvas, bCtx] = makeCanvas(size, size);

  const cImg = cCtx.createImageData(size, size);
  const bImg = bCtx.createImageData(size, size);

  const base = new THREE.Color(baseHex);
  const dark = base.clone().multiplyScalar(0.42);
  const warm = base.clone().lerp(new THREE.Color(0xd6a574), 0.25);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = (y * size + x) * 4;
      const warp = tileFbm(u, v, 4, 3, 21.3) * 0.16;
      const ridge = Math.sin((u + warp) * 14 * Math.PI * 2) * 0.5 + 0.5;
      const fine = tileFbm(u * 2, v * 0.5, 12, 3, 33.9);
      const h = Math.pow(ridge, 0.72) * 0.68 + fine * 0.32;
      const rgb = h > 0.58 ? lerpColor(base, warm, (h - 0.58) / 0.42) : lerpColor(dark, base, h / 0.58);

      cImg.data[idx] = clampByte(rgb[0]);
      cImg.data[idx + 1] = clampByte(rgb[1]);
      cImg.data[idx + 2] = clampByte(rgb[2]);
      cImg.data[idx + 3] = 255;

      const bv = clampByte(h * 255);
      bImg.data[idx] = bv;
      bImg.data[idx + 1] = bv;
      bImg.data[idx + 2] = bv;
      bImg.data[idx + 3] = 255;
    }
  }
  cCtx.putImageData(cImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  const map = configureTexture(cCanvas, 2, 3, true, maxAnisotropy);
  const bumpMap = configureTexture(bCanvas, 2, 3, false, maxAnisotropy);
  return {
    map,
    bumpMap,
    dispose: () => {
      map.dispose();
      bumpMap.dispose();
    },
  };
}

/**
 * Lush painted overlapping leaf canopy texture with sunlit tips & berry/frost flecks.
 */
export function createFoliagePBR(baseHex: number, stageIndex: number, maxAnisotropy: number): PBRTextureSet {
  const size = 256;
  const [cCanvas, cCtx] = makeCanvas(size, size);
  const [bCanvas, bCtx] = makeCanvas(size, size);

  const base = new THREE.Color(baseHex);
  const dark = base.clone().multiplyScalar(0.5);
  const mid = base.clone();
  const bright = base.clone().offsetHSL(0.02, 0.08, 0.16);

  cCtx.fillStyle = '#' + dark.getHexString();
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#303030';
  bCtx.fillRect(0, 0, size, size);

  // Stamp hundreds of layered seamless leaf ovals
  for (let i = 0; i < 420; i++) {
    const lx = periodicHash(i, 1, 999, 55.1) * size;
    const ly = periodicHash(i, 2, 999, 55.1) * size;
    const ang = periodicHash(i, 3, 999, 55.1) * Math.PI * 2;
    const rx = 8 + periodicHash(i, 4, 999, 55.1) * 11;
    const ry = 4.5 + periodicHash(i, 5, 999, 55.1) * 5.5;
    const tier = i / 420;
    const col =
      stageIndex === 2 && tier > 0.86
        ? '#e0f2fe'
        : tier > 0.65
        ? '#' + bright.getHexString()
        : tier > 0.25
        ? '#' + mid.getHexString()
        : '#' + dark.clone().multiplyScalar(1.15).getHexString();

    const bv = Math.round(70 + tier * 175);
    // Wrap drawing around edges for true seamless tiling
    for (let ox = -1; ox <= 1; ox++) {
      for (let oy = -1; oy <= 1; oy++) {
        const px = lx + ox * size;
        const py = ly + oy * size;
        if (px < -24 || px > size + 24 || py < -24 || py > size + 24) continue;
        cCtx.save();
        cCtx.translate(px, py);
        cCtx.rotate(ang);
        cCtx.fillStyle = col;
        cCtx.beginPath();
        cCtx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        cCtx.fill();
        cCtx.restore();

        bCtx.save();
        bCtx.translate(px, py);
        bCtx.rotate(ang);
        bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
        bCtx.beginPath();
        bCtx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        bCtx.fill();
        bCtx.restore();
      }
    }
  }

  const map = configureTexture(cCanvas, 2, 2, true, maxAnisotropy);
  const bumpMap = configureTexture(bCanvas, 2, 2, false, maxAnisotropy);
  return {
    map,
    bumpMap,
    dispose: () => {
      map.dispose();
      bumpMap.dispose();
    },
  };
}

/**
 * Ripe golden banana peel texture with lengthwise fibers, green tip fade & sugar freckles.
 */
export function createBananaPeelPBR(maxAnisotropy: number): PBRTextureSet {
  const size = 256;
  const [cCanvas, cCtx] = makeCanvas(size, size);
  const [bCanvas, bCtx] = makeCanvas(size, size);

  const grad = cCtx.createLinearGradient(0, 0, size, 0);
  grad.addColorStop(0.0, '#84a92c');
  grad.addColorStop(0.12, '#eab308');
  grad.addColorStop(0.45, '#fde047');
  grad.addColorStop(0.84, '#facc15');
  grad.addColorStop(1.0, '#92400e');
  cCtx.fillStyle = grad;
  cCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#909090';
  bCtx.fillRect(0, 0, size, size);

  // Subtle fibrous banana peel ridges along length
  for (let y = 0; y < size; y += 3) {
    const shade = periodicHash(y, 1, 999, 8.2);
    cCtx.fillStyle = shade > 0.5 ? 'rgba(255,252,210,0.22)' : 'rgba(161,98,7,0.16)';
    cCtx.fillRect(0, y, size, 2);
    const bv = Math.round(120 + shade * 60);
    bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bCtx.fillRect(0, y, size, 2);
  }

  // Natural ripeness freckles
  for (let i = 0; i < 85; i++) {
    const fx = periodicHash(i, 1, 999, 14.3) * size;
    const fy = periodicHash(i, 2, 999, 14.3) * size;
    const r = 1 + periodicHash(i, 3, 999, 14.3) * 2.5;
    cCtx.fillStyle = `rgba(113, 63, 18, ${0.15 + periodicHash(i, 4, 999, 14.3) * 0.42})`;
    cCtx.beginPath();
    cCtx.ellipse(fx, fy, r * 1.3, r * 0.85, i, 0, Math.PI * 2);
    cCtx.fill();
  }

  const map = configureTexture(cCanvas, 1, 1, true, maxAnisotropy);
  const bumpMap = configureTexture(bCanvas, 1, 1, false, maxAnisotropy);
  return {
    map,
    bumpMap,
    dispose: () => {
      map.dispose();
      bumpMap.dispose();
    },
  };
}

/**
 * Tactile layered fur texture with directional hair strands & warm undercoat shadows.
 */
export function createFurPBR(baseHex: number, tipHex: number, maxAnisotropy: number): PBRTextureSet {
  const size = 256;
  const [cCanvas, cCtx] = makeCanvas(size, size);
  const [bCanvas, bCtx] = makeCanvas(size, size);

  const base = new THREE.Color(baseHex);
  const tip = new THREE.Color(tipHex);
  const under = base.clone().multiplyScalar(0.55);

  cCtx.fillStyle = '#' + under.getHexString();
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#383838';
  bCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 1600; i++) {
    const sx = periodicHash(i, 1, 9999, 44.1) * size;
    const sy = periodicHash(i, 2, 9999, 44.1) * size;
    const len = 10 + periodicHash(i, 3, 9999, 44.1) * 18;
    const tilt = (periodicHash(i, 4, 9999, 44.1) - 0.5) * 4;
    const t = periodicHash(i, 5, 9999, 44.1);
    const col = lerpColor(t > 0.5 ? base : under, tip, t * 0.72);
    cCtx.strokeStyle = `rgb(${clampByte(col[0])},${clampByte(col[1])},${clampByte(col[2])})`;
    cCtx.lineWidth = 1.6 + t * 1.4;
    cCtx.lineCap = 'round';
    cCtx.beginPath();
    cCtx.moveTo(sx, sy);
    cCtx.lineTo(sx + tilt, sy + len);
    cCtx.stroke();

    const bv = Math.round(90 + t * 155);
    bCtx.strokeStyle = `rgb(${bv},${bv},${bv})`;
    bCtx.lineWidth = 1.6;
    bCtx.beginPath();
    bCtx.moveTo(sx, sy);
    bCtx.lineTo(sx + tilt, sy + len);
    bCtx.stroke();
  }

  const map = configureTexture(cCanvas, 2, 2, true, maxAnisotropy);
  const bumpMap = configureTexture(bCanvas, 2, 2, false, maxAnisotropy);
  return {
    map,
    bumpMap,
    dispose: () => {
      map.dispose();
      bumpMap.dispose();
    },
  };
}

/**
 * Brushed aerospace armor panels with seam grooves, corner rivets & micro-scratches.
 */
export function createArmorMetalPBR(baseHex: number, stripeHex: number, maxAnisotropy: number): PBRTextureSet {
  const size = 256;
  const [cCanvas, cCtx] = makeCanvas(size, size);
  const [bCanvas, bCtx] = makeCanvas(size, size);
  const [rCanvas, rCtx] = makeCanvas(size, size);

  const base = new THREE.Color(baseHex);
  const stripe = new THREE.Color(stripeHex);

  cCtx.fillStyle = '#' + base.getHexString();
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#909090';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#6e6e6e';
  rCtx.fillRect(0, 0, size, size);

  // Horizontal brushed grain lines
  for (let y = 0; y < size; y++) {
    const n = periodicHash(y, 1, 999, 31.2);
    cCtx.fillStyle = n > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)';
    cCtx.fillRect(0, y, size, 1);
    const rv = Math.round(90 + n * 50);
    rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
    rCtx.fillRect(0, y, size, 1);
  }

  // Subtle accent stripe band
  cCtx.fillStyle = '#' + stripe.getHexString();
  cCtx.globalAlpha = 0.25;
  cCtx.fillRect(0, size * 0.44, size, size * 0.12);
  cCtx.globalAlpha = 1;

  // Armor panel seams
  cCtx.strokeStyle = 'rgba(15, 23, 42, 0.5)';
  cCtx.lineWidth = 3;
  bCtx.strokeStyle = '#181818';
  bCtx.lineWidth = 4;
  for (const offset of [0, 128]) {
    cCtx.strokeRect(offset + 2, 2, 124, 124);
    cCtx.strokeRect(offset + 2, 130, 124, 124);
    bCtx.strokeRect(offset + 2, 2, 124, 124);
    bCtx.strokeRect(offset + 2, 130, 124, 124);
  }

  // Corner rivets with bright metallic rim
  const rivets = [12, 116, 140, 244];
  for (const rx of rivets) {
    for (const ry of rivets) {
      cCtx.fillStyle = 'rgba(255,255,255,0.4)';
      cCtx.beginPath();
      cCtx.arc(rx, ry, 3.2, 0, Math.PI * 2);
      cCtx.fill();
      cCtx.fillStyle = 'rgba(15,23,42,0.5)';
      cCtx.beginPath();
      cCtx.arc(rx + 0.6, ry + 0.6, 2.0, 0, Math.PI * 2);
      cCtx.fill();
      bCtx.fillStyle = '#f5f5f5';
      bCtx.beginPath();
      bCtx.arc(rx, ry, 3, 0, Math.PI * 2);
      bCtx.fill();
    }
  }

  const map = configureTexture(cCanvas, 1, 1, true, maxAnisotropy);
  const bumpMap = configureTexture(bCanvas, 1, 1, false, maxAnisotropy);
  const roughnessMap = configureTexture(rCanvas, 1, 1, false, maxAnisotropy);
  return {
    map,
    bumpMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      bumpMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/**
 * Rich stained oak wood planks with knots, grain rings & iron nail studs for loot chests.
 */
export function createChestWoodPBR(maxAnisotropy: number): PBRTextureSet {
  const size = 256;
  const [cCanvas, cCtx] = makeCanvas(size, size);
  const [bCanvas, bCtx] = makeCanvas(size, size);

  const cImg = cCtx.createImageData(size, size);
  const bImg = bCtx.createImageData(size, size);
  const base = new THREE.Color(0x92400e);
  const dark = new THREE.Color(0x451a03);
  const warm = new THREE.Color(0xd97706);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const plankEdge = (y % 64) < 3 || (y % 64) > 61;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = (y * size + x) * 4;
      const n = tileFbm(u, v, 5, 3, 81.2);
      const rings = Math.sin((v * 18 + n * 4.5) * Math.PI * 2) * 0.5 + 0.5;
      const h = plankEdge ? 0.15 : rings * 0.58 + n * 0.42;
      const rgb = h > 0.6 ? lerpColor(base, warm, (h - 0.6) / 0.4) : lerpColor(dark, base, h / 0.6);

      cImg.data[idx] = clampByte(rgb[0]);
      cImg.data[idx + 1] = clampByte(rgb[1]);
      cImg.data[idx + 2] = clampByte(rgb[2]);
      cImg.data[idx + 3] = 255;

      const bv = clampByte(h * 255);
      bImg.data[idx] = bv;
      bImg.data[idx + 1] = bv;
      bImg.data[idx + 2] = bv;
      bImg.data[idx + 3] = 255;
    }
  }
  cCtx.putImageData(cImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  // Brass corner studs
  for (let py = 32; py < size; py += 64) {
    for (const px of [16, 240]) {
      cCtx.fillStyle = '#fde047';
      cCtx.beginPath();
      cCtx.arc(px, py, 4.5, 0, Math.PI * 2);
      cCtx.fill();
      bCtx.fillStyle = '#ffffff';
      bCtx.beginPath();
      bCtx.arc(px, py, 4.5, 0, Math.PI * 2);
      bCtx.fill();
    }
  }

  const map = configureTexture(cCanvas, 1, 1, true, maxAnisotropy);
  const bumpMap = configureTexture(bCanvas, 1, 1, false, maxAnisotropy);
  return {
    map,
    bumpMap,
    dispose: () => {
      map.dispose();
      bumpMap.dispose();
    },
  };
}

/**
 * Mottled organic alien creature skin with velvety spots & pebbled scale bumps.
 */
export function createCreatureSkinPBR(baseHex: number, spotHex: number, maxAnisotropy: number): PBRTextureSet {
  const size = 256;
  const [cCanvas, cCtx] = makeCanvas(size, size);
  const [bCanvas, bCtx] = makeCanvas(size, size);

  const base = new THREE.Color(baseHex);
  const spot = new THREE.Color(spotHex);
  const light = base.clone().lerp(new THREE.Color(0xffffff), 0.25);

  const cImg = cCtx.createImageData(size, size);
  const bImg = bCtx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = (y * size + x) * 4;
      const n = tileFbm(u, v, 8, 4, 67.3);
      const cell = Math.sin(u * 26 * Math.PI) * Math.sin(v * 26 * Math.PI) * 0.5 + 0.5;
      const h = n * 0.72 + cell * 0.28;
      const rgb = lerpColor(base, light, h * 0.65);
      cImg.data[idx] = clampByte(rgb[0]);
      cImg.data[idx + 1] = clampByte(rgb[1]);
      cImg.data[idx + 2] = clampByte(rgb[2]);
      cImg.data[idx + 3] = 255;

      const bv = clampByte(h * 255);
      bImg.data[idx] = bv;
      bImg.data[idx + 1] = bv;
      bImg.data[idx + 2] = bv;
      bImg.data[idx + 3] = 255;
    }
  }
  cCtx.putImageData(cImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  // Soft spotted creature markings
  for (let i = 0; i < 42; i++) {
    const sx = periodicHash(i, 1, 999, 29.5) * size;
    const sy = periodicHash(i, 2, 999, 29.5) * size;
    const rad = 5 + periodicHash(i, 3, 999, 29.5) * 10;
    cCtx.fillStyle = '#' + spot.getHexString();
    cCtx.globalAlpha = 0.36;
    cCtx.beginPath();
    cCtx.ellipse(sx, sy, rad * 1.15, rad * 0.85, i * 0.9, 0, Math.PI * 2);
    cCtx.fill();
  }
  cCtx.globalAlpha = 1;

  const map = configureTexture(cCanvas, 1, 1, true, maxAnisotropy);
  const bumpMap = configureTexture(bCanvas, 1, 1, false, maxAnisotropy);
  return {
    map,
    bumpMap,
    dispose: () => {
      map.dispose();
      bumpMap.dispose();
    },
  };
}

/**
 * Swirling glowing solar plasma / molten crystal marble texture for wisps & boss cores.
 */
export function createEnergyMarblePBR(baseHex: number, hotHex: number, maxAnisotropy: number): PBRTextureSet {
  const size = 256;
  const [cCanvas, cCtx] = makeCanvas(size, size);
  const [bCanvas, bCtx] = makeCanvas(size, size);

  const cImg = cCtx.createImageData(size, size);
  const bImg = bCtx.createImageData(size, size);
  const base = new THREE.Color(baseHex);
  const hot = new THREE.Color(hotHex);
  const deep = base.clone().multiplyScalar(0.35);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = (y * size + x) * 4;
      const n = tileFbm(u, v, 5, 4, 92.4);
      const swirl = Math.sin((u * 4 + v * 3 + n * 3.8) * Math.PI * 2) * 0.5 + 0.5;
      const h = Math.pow(swirl, 1.3);
      const rgb = h > 0.55 ? lerpColor(base, hot, (h - 0.55) / 0.45) : lerpColor(deep, base, h / 0.55);

      cImg.data[idx] = clampByte(rgb[0]);
      cImg.data[idx + 1] = clampByte(rgb[1]);
      cImg.data[idx + 2] = clampByte(rgb[2]);
      cImg.data[idx + 3] = 255;

      const bv = clampByte(h * 255);
      bImg.data[idx] = bv;
      bImg.data[idx + 1] = bv;
      bImg.data[idx + 2] = bv;
      bImg.data[idx + 3] = 255;
    }
  }
  cCtx.putImageData(cImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  const map = configureTexture(cCanvas, 1, 1, true, maxAnisotropy);
  const bumpMap = configureTexture(bCanvas, 1, 1, false, maxAnisotropy);
  return {
    map,
    bumpMap,
    dispose: () => {
      map.dispose();
      bumpMap.dispose();
    },
  };
}

/**
 * Woven embroidered cloak/mushroom cap texture for stylized heroes.
 */
export function createMushroomCapPBR(baseHex: number, spotHex: number, maxAnisotropy: number): PBRTextureSet {
  const size = 256;
  const [cCanvas, cCtx] = makeCanvas(size, size);
  const [bCanvas, bCtx] = makeCanvas(size, size);

  const base = new THREE.Color(baseHex);
  const dark = base.clone().multiplyScalar(0.65);
  const grad = cCtx.createRadialGradient(size / 2, size / 2, 12, size / 2, size / 2, size * 0.6);
  grad.addColorStop(0, '#' + base.clone().lerp(new THREE.Color(0xffffff), 0.2).getHexString());
  grad.addColorStop(1, '#' + dark.getHexString());
  cCtx.fillStyle = grad;
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Glowing fungal spots
  const spotCol = new THREE.Color(spotHex);
  for (let i = 0; i < 34; i++) {
    const sx = periodicHash(i, 1, 999, 77.2) * size;
    const sy = periodicHash(i, 2, 999, 77.2) * size;
    const r = 6 + periodicHash(i, 3, 999, 77.2) * 14;
    cCtx.fillStyle = '#' + spotCol.getHexString();
    cCtx.globalAlpha = 0.85;
    cCtx.beginPath();
    cCtx.arc(sx, sy, r, 0, Math.PI * 2);
    cCtx.fill();
    bCtx.fillStyle = '#d8d8d8';
    bCtx.beginPath();
    bCtx.arc(sx, sy, r, 0, Math.PI * 2);
    bCtx.fill();
  }
  cCtx.globalAlpha = 1;

  const map = configureTexture(cCanvas, 1, 1, true, maxAnisotropy);
  const bumpMap = configureTexture(bCanvas, 1, 1, false, maxAnisotropy);
  return {
    map,
    bumpMap,
    dispose: () => {
      map.dispose();
      bumpMap.dispose();
    },
  };
}

/**
 * Swirling gas-giant planet texture with wavy jet-stream bands & storm eye.
 */
export function createGasGiantTexture(theme: StageTheme): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const [canvas, ctx] = makeCanvas(w, h);
  const img = ctx.createImageData(w, h);

  const pal =
    theme.index === 0
      ? [new THREE.Color(0x9bd3ca), new THREE.Color(0xeef8f4), new THREE.Color(0x63a6a3)]
      : theme.index === 1
      ? [new THREE.Color(0xf6c28b), new THREE.Color(0xfff1d6), new THREE.Color(0xc96b3b)]
      : [new THREE.Color(0x7cc3ef), new THREE.Color(0xe8f6ff), new THREE.Color(0x4b74bd)];

  for (let y = 0; y < h; y++) {
    const v = y / h;
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const idx = (y * w + x) * 4;
      const turb = tileFbm(u * 2, v, 6, 4, 15.6 + theme.index * 9);
      const band = Math.sin((v * 9 + turb * 0.48) * Math.PI * 2) * 0.5 + 0.5;
      const rgb = band > 0.5 ? lerpColor(pal[0], pal[1], (band - 0.5) * 2) : lerpColor(pal[2], pal[0], band * 2);

      // Storm oval eye
      const dx = (u - 0.62) / 0.085;
      const dy = (v - 0.42) / 0.065;
      const eyeD = Math.sqrt(dx * dx + dy * dy);
      if (eyeD < 1) {
        const k = (1 - eyeD) * 0.65;
        rgb[0] = rgb[0] * (1 - k) + pal[2].r * 255 * k;
        rgb[1] = rgb[1] * (1 - k) + pal[2].g * 255 * k;
        rgb[2] = rgb[2] * (1 - k) + pal[2].b * 255 * k;
      }

      img.data[idx] = clampByte(rgb[0]);
      img.data[idx + 1] = clampByte(rgb[1]);
      img.data[idx + 2] = clampByte(rgb[2]);
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return tex;
}

/**
 * Smooth glowing radial spore/pollen/snow mote.
 */
export function createSoftGlowTexture(): THREE.CanvasTexture {
  const size = 64;
  const [canvas, ctx] = makeCanvas(size, size);
  const grad = ctx.createRadialGradient(size / 2, size / 2, 1, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.75)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Soft feathered radial contact shadow decal so every hero & enemy sits naturally on the ground.
 */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const [canvas, ctx] = makeCanvas(size, size);
  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size * 0.48);
  grad.addColorStop(0, 'rgba(8, 12, 22, 0.62)');
  grad.addColorStop(0.55, 'rgba(8, 12, 22, 0.28)');
  grad.addColorStop(1, 'rgba(8, 12, 22, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
