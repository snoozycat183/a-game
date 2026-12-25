import * as THREE from 'three';
import {
  createArmorMetalPBR,
  createBananaPeelPBR,
  createBarkPBR,
  createChestWoodPBR,
  createContactShadowTexture,
  createCreatureSkinPBR,
  createEnergyMarblePBR,
  createFurPBR,
  createMushroomCapPBR,
  createRockPBR,
  createSoftGlowTexture,
  PBRTextureSet,
} from './textures';
import { ItemDef, SurvivorId } from './types';

let _sharedShadowTex: THREE.CanvasTexture | null = null;
let _sharedGlowTex: THREE.CanvasTexture | null = null;
let _sharedStarTex: THREE.CanvasTexture | null = null;

function getSharedShadowTex(): THREE.CanvasTexture {
  if (!_sharedShadowTex) _sharedShadowTex = createContactShadowTexture();
  return _sharedShadowTex;
}

function getSharedGlowTex(): THREE.CanvasTexture {
  if (!_sharedGlowTex) _sharedGlowTex = createSoftGlowTexture();
  return _sharedGlowTex;
}

function getSharedStarTex(): THREE.CanvasTexture {
  if (!_sharedStarTex) {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    ctx.translate(size / 2, size / 2);
    ctx.lineJoin = 'round';

    const drawStar = (outer: number, inner: number, stroke: string, fill: string, lw: number) => {
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
        const r = i % 2 === 0 ? outer : inner;
        const x = Math.cos(a) * r;
        const y = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lw;
      ctx.stroke();
    };

    // Bold sticker outline + crisp white-hot inner comic star
    drawStar(56, 24, '#f8fafc', '#0f172a', 8);
    drawStar(46, 20, '#0f172a', '#ffffff', 5);
    drawStar(22, 10, '#ffffff', '#ffffff', 1);

    _sharedStarTex = new THREE.CanvasTexture(canvas);
    _sharedStarTex.colorSpace = THREE.SRGBColorSpace;
  }
  return _sharedStarTex;
}

const ANISO = 6;

interface SharedPBRCache {
  bananaPeel: PBRTextureSet;
  barkDark: PBRTextureSet;
  furDark: PBRTextureSet;
  furSilver: PBRTextureSet;
  armorWhite: PBRTextureSet;
  armorOrange: PBRTextureSet;
  armorDark: PBRTextureSet;
  rockGolem: PBRTextureSet;
  chestWood: PBRTextureSet;
  monkeySkin: PBRTextureSet;
  lemurSkin: PBRTextureSet;
  lemurBelly: PBRTextureSet;
  wispEnergy: PBRTextureSet;
  crimsonEnergy: PBRTextureSet;
  mushroomCap: PBRTextureSet;
  heroArmor: Partial<Record<SurvivorId, { pri: PBRTextureSet; sec: PBRTextureSet; glow?: PBRTextureSet }>>;
  bossPbr: Map<number, { armor: PBRTextureSet; core: PBRTextureSet }>;
}

let _pbr: SharedPBRCache | null = null;

function getPBR(): SharedPBRCache {
  if (!_pbr) {
    _pbr = {
      bananaPeel: createBananaPeelPBR(ANISO),
      barkDark: createBarkPBR(0x4b2109, ANISO),
      furDark: createFurPBR(0x4a2f21, 0x7c5138, ANISO),
      furSilver: createFurPBR(0x9aa3b2, 0xd8dee9, ANISO),
      armorWhite: createArmorMetalPBR(0xf1f5f9, 0xff6b00, ANISO),
      armorOrange: createArmorMetalPBR(0xff6b00, 0xfef08a, ANISO),
      armorDark: createArmorMetalPBR(0x1e293b, 0x64748b, ANISO),
      rockGolem: createRockPBR(0x7b8794, 0x65a30d, ANISO, 2),
      chestWood: createChestWoodPBR(ANISO),
      monkeySkin: createCreatureSkinPBR(0xefc39c, 0xdca37a, ANISO),
      lemurSkin: createCreatureSkinPBR(0xa855f7, 0x6b21a8, ANISO),
      lemurBelly: createCreatureSkinPBR(0xe9d5ff, 0xd8b4fe, ANISO),
      wispEnergy: createEnergyMarblePBR(0xf97316, 0xfef08a, ANISO),
      crimsonEnergy: createEnergyMarblePBR(0xef4444, 0xfef08a, ANISO),
      mushroomCap: createMushroomCapPBR(0x10b981, 0xa7f3d0, ANISO),
      heroArmor: {},
      bossPbr: new Map(),
    };
  }
  return _pbr;
}

function getBossPBR(accentColor: number): { armor: PBRTextureSet; core: PBRTextureSet } {
  const cache = getPBR().bossPbr;
  let entry = cache.get(accentColor);
  if (!entry) {
    entry = {
      armor: createArmorMetalPBR(0x1e293b, accentColor, ANISO),
      core: createEnergyMarblePBR(accentColor, 0xffffff, ANISO),
    };
    cache.set(accentColor, entry);
  }
  return entry;
}

function getHeroPBR(id: Exclude<SurvivorId, 'monkey' | 'commander' | 'flatjack'>) {
  const pbr = getPBR();
  if (!pbr.heroArmor[id]) {
    if (id === 'pyroclast') {
      pbr.heroArmor[id] = {
        pri: createRockPBR(0x292524, 0xea580c, ANISO, 1),
        sec: createArmorMetalPBR(0xea580c, 0xfef08a, ANISO),
        glow: createEnergyMarblePBR(0xfb923c, 0xfef08a, ANISO),
      };
    } else if (id === 'volt9') {
      pbr.heroArmor[id] = {
        pri: createArmorMetalPBR(0xeab308, 0x0f172a, ANISO),
        sec: createArmorMetalPBR(0x334155, 0x38bdf8, ANISO),
        glow: createEnergyMarblePBR(0x38bdf8, 0xffffff, ANISO),
      };
    } else if (id === 'vesper') {
      pbr.heroArmor[id] = {
        pri: createCreatureSkinPBR(0x4c1d95, 0x7c3aed, ANISO),
        sec: createArmorMetalPBR(0xe2e8f0, 0xc084fc, ANISO),
        glow: createEnergyMarblePBR(0xc084fc, 0xffffff, ANISO),
      };
    } else if (id === 'brutex') {
      pbr.heroArmor[id] = {
        pri: createArmorMetalPBR(0x991b1b, 0xfef08a, ANISO),
        sec: createArmorMetalPBR(0x1e293b, 0x991b1b, ANISO),
        glow: createEnergyMarblePBR(0xf59e0b, 0xfef08a, ANISO),
      };
    } else {
      pbr.heroArmor[id] = {
        pri: createCreatureSkinPBR(0xecfdf5, 0xa7f3d0, ANISO),
        sec: pbr.mushroomCap,
        glow: createEnergyMarblePBR(0x34d399, 0xecfdf5, ANISO),
      };
    }
  }
  return pbr.heroArmor[id]!;
}

export interface CharacterRig {
  group: THREE.Group;
  isBillboard2D: boolean;
  muzzleOffset: THREE.Vector3;
  bodyBaseY?: number;
  sprite?: THREE.Sprite;
  spriteTextures?: {
    idle: THREE.CanvasTexture;
    run: THREE.CanvasTexture;
    attack: THREE.CanvasTexture;
  };
  head?: THREE.Object3D;
  leftLeg?: THREE.Object3D;
  rightLeg?: THREE.Object3D;
  leftArm?: THREE.Object3D;
  rightArm?: THREE.Object3D;
  weaponPivot?: THREE.Object3D;
  muzzleFlash?: THREE.Mesh;
  hoverBody?: THREE.Object3D;
  dispose: () => void;
}

/**
 * Generates crisp, bold-outlined 2D front-facing cutout sprite frames for Flatjack
 * so he always reads as a true flat 2D character living inside a 3D world!
 */
function createFlatjackFrame(pose: 'idle' | 'run' | 'attack'): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  ctx.save();
  ctx.translate(size / 2, size * 0.9);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const bounce = pose === 'run' ? -18 : pose === 'attack' ? -8 : 0;
  const tilt = pose === 'run' ? 0.06 : pose === 'attack' ? -0.04 : 0;
  ctx.translate(0, bounce);
  ctx.rotate(tilt);

  // Subtle white paper-cutout sticker border glow behind the whole figure
  const drawBody = (outlineOnly: boolean) => {
    const strokeW = outlineOnly ? 26 : 12;
    ctx.strokeStyle = outlineOnly ? '#f8fafc' : '#0f172a';
    ctx.lineWidth = strokeW;

    // Flowing scarf behind torso
    ctx.fillStyle = '#0ea5e9';
    ctx.beginPath();
    ctx.moveTo(-48, -195);
    ctx.quadraticCurveTo(-150, -170, -162, pose === 'run' ? -95 : -120);
    ctx.quadraticCurveTo(-105, -110, -52, -148);
    ctx.closePath();
    ctx.stroke();
    if (!outlineOnly) ctx.fill();

    // Boots
    const leftLegY = pose === 'run' ? -26 : 0;
    const rightLegY = pose === 'run' ? 6 : 0;
    ctx.fillStyle = '#1e293b';
    // Left boot
    ctx.beginPath();
    ctx.roundRect(-62, -60 + leftLegY, 48, 56, 18);
    ctx.stroke();
    if (!outlineOnly) ctx.fill();
    // Right boot
    ctx.beginPath();
    ctx.roundRect(14, -60 + rightLegY, 48, 56, 18);
    ctx.stroke();
    if (!outlineOnly) ctx.fill();

    // Tunic / Torso
    ctx.fillStyle = '#06b6d4';
    ctx.beginPath();
    ctx.moveTo(-66, -205);
    ctx.lineTo(66, -205);
    ctx.lineTo(82, -55);
    ctx.lineTo(-82, -55);
    ctx.closePath();
    ctx.stroke();
    if (!outlineOnly) ctx.fill();

    // Belt + brass buckle
    if (!outlineOnly) {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-74, -115, 148, 22);
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 6;
      ctx.fillRect(-20, -119, 40, 30);
      ctx.strokeRect(-20, -119, 40, 30);
      ctx.lineWidth = strokeW;
    }

    // Left waving arm
    ctx.fillStyle = '#fed7aa';
    ctx.beginPath();
    const lArmX = pose === 'attack' ? -118 : -106;
    const lArmY = pose === 'attack' ? -220 : -150;
    ctx.moveTo(-68, -190);
    ctx.quadraticCurveTo(lArmX, -190, lArmX, lArmY);
    ctx.arc(lArmX, lArmY, 22, 0, Math.PI * 2);
    ctx.stroke();
    if (!outlineOnly) ctx.fill();

    // Right arm holding star wand
    ctx.fillStyle = '#fed7aa';
    const rArmY = pose === 'attack' ? -215 : -170;
    ctx.beginPath();
    ctx.arc(105, rArmY, 22, 0, Math.PI * 2);
    ctx.stroke();
    if (!outlineOnly) ctx.fill();

    // Star Wand
    const wandTopX = pose === 'attack' ? 168 : 138;
    const wandTopY = pose === 'attack' ? -305 : -290;
    ctx.strokeStyle = outlineOnly ? '#f8fafc' : '#78350f';
    ctx.lineWidth = outlineOnly ? 28 : 14;
    ctx.beginPath();
    ctx.moveTo(105, rArmY);
    ctx.lineTo(wandTopX, wandTopY);
    ctx.stroke();
    ctx.strokeStyle = outlineOnly ? '#f8fafc' : '#0f172a';
    ctx.lineWidth = strokeW;

    // Wand star head
    ctx.fillStyle = pose === 'attack' ? '#fde047' : '#f472b6';
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI * 2 - Math.PI / 2;
      const rad = i % 2 === 0 ? (pose === 'attack' ? 42 : 34) : 16;
      const sx = wandTopX + Math.cos(ang) * rad;
      const sy = wandTopY + Math.sin(ang) * rad;
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.closePath();
    ctx.stroke();
    if (!outlineOnly) ctx.fill();

    // Big expressive head
    ctx.fillStyle = '#ffe4c4';
    ctx.beginPath();
    ctx.ellipse(0, -295, 108, 96, 0, 0, Math.PI * 2);
    ctx.stroke();
    if (!outlineOnly) ctx.fill();

    // Spiky hair crest + headband
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.moveTo(-108, -315);
    ctx.lineTo(-125, -372);
    ctx.lineTo(-65, -365);
    ctx.lineTo(-42, -422);
    ctx.lineTo(0, -378);
    ctx.lineTo(48, -426);
    ctx.lineTo(75, -362);
    ctx.lineTo(128, -372);
    ctx.lineTo(106, -312);
    ctx.quadraticCurveTo(0, -342, -108, -315);
    ctx.closePath();
    ctx.stroke();
    if (!outlineOnly) ctx.fill();

    if (!outlineOnly) {
      // Cyan headband stripe
      ctx.fillStyle = '#22d3ee';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.roundRect(-102, -338, 204, 24, 10);
      ctx.fill();
      ctx.stroke();

      // Rosy cheeks
      ctx.fillStyle = 'rgba(244, 114, 182, 0.55)';
      ctx.beginPath();
      ctx.ellipse(-56, -268, 16, 10, 0, 0, Math.PI * 2);
      ctx.ellipse(56, -268, 16, 10, 0, 0, Math.PI * 2);
      ctx.fill();

      // Big expressive cartoon eyes
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.ellipse(-36, -290, 14, 21, 0, 0, Math.PI * 2);
      ctx.ellipse(36, -290, 14, 21, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-40, -298, 5.5, 0, Math.PI * 2);
      ctx.arc(32, -298, 5.5, 0, Math.PI * 2);
      ctx.fill();

      // Big grin / battle shout
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 8;
      if (pose === 'attack') {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(0, -258, 22, 0, Math.PI);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(0, -268, 20, 0.15 * Math.PI, 0.85 * Math.PI);
        ctx.stroke();
      }

      // Cel-shaded cyan highlight on tunic
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.beginPath();
      ctx.roundRect(-48, -192, 24, 62, 10);
      ctx.fill();
    }
  };

  drawBody(true);
  drawBody(false);

  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function addContactShadow(parent: THREE.Group, radius: number): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(radius * 2.4, radius * 2.4);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: getSharedShadowTex(),
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0.05;
  parent.add(mesh);
  return mesh;
}

function buildBananaCannon(): THREE.Group {
  const cannon = new THREE.Group();
  const pbr = getPBR();

  // Ultra-smooth plump curved banana body with ripe freckled fibrous peel PBR
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.05, -0.35),
    new THREE.Vector3(0, 0.2, 0.35),
    new THREE.Vector3(0, 0.14, 1.05),
    new THREE.Vector3(0, -0.08, 1.65),
  ]);
  const bananaGeo = new THREE.TubeGeometry(curve, 32, 0.26, 20, false);
  const bananaMat = new THREE.MeshPhysicalMaterial({
    map: pbr.bananaPeel.map,
    bumpMap: pbr.bananaPeel.bumpMap,
    bumpScale: 0.08,
    roughness: 0.34,
    metalness: 0.02,
    clearcoat: 0.58,
    clearcoatRoughness: 0.22,
  });
  const bananaMesh = new THREE.Mesh(bananaGeo, bananaMat);
  bananaMesh.castShadow = true;
  cannon.add(bananaMesh);

  // Smooth rounded rear cap
  const backCap = new THREE.Mesh(new THREE.SphereGeometry(0.255, 20, 16), bananaMat);
  backCap.position.set(0, -0.05, -0.35);
  cannon.add(backCap);

  // Smooth textured dark brown banana stem tip muzzle rim
  const tipGeo = new THREE.CylinderGeometry(0.17, 0.24, 0.26, 24);
  tipGeo.rotateX(Math.PI / 2 + 0.3);
  const brownMat = new THREE.MeshStandardMaterial({
    map: pbr.barkDark.map,
    bumpMap: pbr.barkDark.bumpMap,
    bumpScale: 0.12,
    roughness: 0.78,
    metalness: 0.02,
  });
  const tip = new THREE.Mesh(tipGeo, brownMat);
  tip.position.set(0, -0.09, 1.68);
  cannon.add(tip);

  // Glowing smooth yellow muzzle ring inside banana bore
  const muzzleGeo = new THREE.TorusGeometry(0.12, 0.038, 14, 28);
  const muzzleMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfacc15,
    emissiveIntensity: 1.4,
    roughness: 0.18,
  });
  const muzzle = new THREE.Mesh(muzzleGeo, muzzleMat);
  muzzle.position.set(0, -0.11, 1.81);
  cannon.add(muzzle);

  // Rounded bark-textured stem grip / handle
  const stemGeo = new THREE.CapsuleGeometry(0.12, 0.32, 10, 18);
  const stem = new THREE.Mesh(stemGeo, brownMat);
  stem.position.set(0, -0.22, -0.34);
  stem.rotation.x = -0.5;
  cannon.add(stem);

  // Smooth brushed steel mounting bands
  const bandMat = new THREE.MeshStandardMaterial({
    map: pbr.armorWhite.map,
    bumpMap: pbr.armorWhite.bumpMap,
    bumpScale: 0.06,
    roughnessMap: pbr.armorWhite.roughnessMap,
    roughness: 0.32,
    metalness: 0.88,
  });
  const bandGeo = new THREE.TorusGeometry(0.262, 0.042, 14, 32);
  const band = new THREE.Mesh(bandGeo, bandMat);
  band.position.set(0, 0.19, 0.52);
  cannon.add(band);

  const band2 = new THREE.Mesh(bandGeo, bandMat);
  band2.position.set(0, 0.12, 1.08);
  band2.rotation.x = 0.22;
  cannon.add(band2);

  return cannon;
}

export function createSurvivorRig(id: SurvivorId): CharacterRig {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  if (id === 'flatjack') {
    const idleTex = createFlatjackFrame('idle');
    const runTex = createFlatjackFrame('run');
    const attackTex = createFlatjackFrame('attack');
    const mat = new THREE.SpriteMaterial({
      map: idleTex,
      transparent: true,
      alphaTest: 0.08,
      depthWrite: true,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(2.55, 2.55, 1);
    sprite.position.y = 1.28;
    group.add(sprite);
    addContactShadow(group, 0.72);
    disposables.push(idleTex, runTex, attackTex, mat);
    return {
      group,
      isBillboard2D: true,
      muzzleOffset: new THREE.Vector3(0.65, 1.45, 0.35),
      sprite,
      spriteTextures: { idle: idleTex, run: runTex, attack: attackTex },
      dispose: () => disposables.forEach((d) => d.dispose()),
    };
  }

  addContactShadow(group, id === 'monkey' || id === 'brutex' ? 1.25 : 0.85);

  const registerMat = (mat: THREE.Material) => {
    disposables.push(mat);
    return mat;
  };
  const makePart = (geo: THREE.BufferGeometry, mat: THREE.Material, cast = true) => {
    disposables.push(geo);
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = cast;
    m.receiveShadow = true;
    return m;
  };

  if (id === 'monkey') {
    const pbr = getPBR();
    // Ultra-smooth, completely rounded silverback gorilla with directional fur & banana peel PBR!
    const furDark = registerMat(new THREE.MeshStandardMaterial({
      map: pbr.furDark.map,
      bumpMap: pbr.furDark.bumpMap,
      bumpScale: 0.18,
      roughness: 0.86,
      metalness: 0.02,
    }));
    const furSilver = registerMat(new THREE.MeshStandardMaterial({
      map: pbr.furSilver.map,
      bumpMap: pbr.furSilver.bumpMap,
      bumpScale: 0.16,
      roughness: 0.8,
      metalness: 0.04,
    }));
    const skin = registerMat(new THREE.MeshStandardMaterial({
      map: pbr.monkeySkin.map,
      bumpMap: pbr.monkeySkin.bumpMap,
      bumpScale: 0.08,
      roughness: 0.68,
      metalness: 0.0,
    }));
    const nostrilMat = registerMat(new THREE.MeshStandardMaterial({ color: 0x5c3624, roughness: 0.8, metalness: 0.0 }));
    const yellow = registerMat(new THREE.MeshPhysicalMaterial({
      map: pbr.bananaPeel.map,
      bumpMap: pbr.bananaPeel.bumpMap,
      bumpScale: 0.06,
      roughness: 0.32,
      metalness: 0.02,
      clearcoat: 0.55,
    }));
    const whiteMat = registerMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.2, metalness: 0.0 }));
    const eyeMat = registerMat(new THREE.MeshPhysicalMaterial({ color: 0x0f172a, roughness: 0.06, metalness: 0.15, clearcoat: 1.0 }));

    const body = new THREE.Group();
    body.position.y = 1.45;
    group.add(body);

    // Smooth barrel chest
    const chest = makePart(new THREE.SphereGeometry(0.96, 28, 22), furDark);
    chest.scale.set(1.14, 1.06, 0.94);
    chest.position.y = 0.2;
    body.add(chest);

    // Rounded silverback saddle
    const saddle = makePart(new THREE.SphereGeometry(0.82, 24, 18), furSilver);
    saddle.scale.set(1.06, 0.88, 0.74);
    saddle.position.set(0, 0.42, -0.34);
    body.add(saddle);

    // Smooth plush round belly (replaces cylinder!)
    const belly = makePart(new THREE.SphereGeometry(0.76, 26, 20), furDark);
    belly.scale.set(1.02, 0.94, 0.9);
    belly.position.set(0, -0.42, 0.08);
    body.add(belly);

    // Soft tan chest patch
    const patch = makePart(new THREE.SphereGeometry(0.56, 22, 18), skin);
    patch.scale.set(1.05, 0.92, 0.42);
    patch.position.set(0, 0.02, 0.72);
    body.add(patch);

    // Smooth rounded mini-banana bandolier across chest
    for (let i = -1; i <= 1; i++) {
      const mini = makePart(new THREE.CapsuleGeometry(0.085, 0.24, 10, 16), yellow);
      mini.position.set(i * 0.29, 0.22 + i * 0.15, 0.91);
      mini.rotation.z = 0.58;
      body.add(mini);
    }

    // Smooth sculpted round head with expressive face & zero sharp edges
    const head = new THREE.Group();
    head.position.set(0, 1.24, 0.26);
    body.add(head);

    const skull = makePart(new THREE.SphereGeometry(0.58, 28, 22), furDark);
    skull.scale.set(1.04, 1.08, 1.04);
    head.add(skull);

    // Rounded hair tuft crest on top
    const crest = makePart(new THREE.SphereGeometry(0.28, 20, 16), furDark);
    crest.scale.set(0.95, 0.85, 1.15);
    crest.position.set(0, 0.5, -0.05);
    head.add(crest);

    // Smooth plump face mask
    const faceMask = makePart(new THREE.SphereGeometry(0.42, 24, 18), skin);
    faceMask.scale.set(1.08, 0.96, 0.65);
    faceMask.position.set(0, 0.02, 0.34);
    head.add(faceMask);

    // Smooth rounded snout + gentle smile + nostrils
    const snout = makePart(new THREE.SphereGeometry(0.32, 24, 18), skin);
    snout.scale.set(1.12, 0.76, 0.92);
    snout.position.set(0, -0.14, 0.48);
    head.add(snout);

    const noseL = makePart(new THREE.SphereGeometry(0.045, 12, 10), nostrilMat);
    noseL.position.set(-0.08, -0.06, 0.75);
    const noseR = noseL.clone();
    noseR.position.x = 0.08;
    head.add(noseL, noseR);

    // Smooth curved brow ridge (replaces box!)
    const brow = makePart(new THREE.CapsuleGeometry(0.115, 0.44, 12, 18), furDark);
    brow.rotation.z = Math.PI / 2;
    brow.position.set(0, 0.24, 0.48);
    head.add(brow);

    // Expressive glossy eyes with sclera & bright catchlight specks
    const makeEye = (x: number) => {
      const eGroup = new THREE.Group();
      eGroup.position.set(x, 0.1, 0.56);
      const sclera = makePart(new THREE.SphereGeometry(0.095, 16, 14), whiteMat, false);
      const pupil = makePart(new THREE.SphereGeometry(0.068, 16, 14), eyeMat, false);
      pupil.position.z = 0.045;
      const glint = makePart(new THREE.SphereGeometry(0.026, 10, 8), whiteMat, false);
      glint.position.set(-0.024, 0.028, 0.102);
      eGroup.add(sclera, pupil, glint);
      return eGroup;
    };
    head.add(makeEye(-0.18), makeEye(0.18));

    // Smooth sculpted ears
    const earL = makePart(new THREE.SphereGeometry(0.16, 18, 14), furDark);
    earL.scale.set(0.65, 1.0, 0.9);
    earL.position.set(-0.56, 0.04, 0.04);
    const earInnerL = makePart(new THREE.SphereGeometry(0.1, 14, 12), skin, false);
    earInnerL.scale.set(0.55, 0.9, 0.75);
    earInnerL.position.set(-0.59, 0.04, 0.07);
    const earR = earL.clone();
    earR.position.x = 0.56;
    const earInnerR = earInnerL.clone();
    earInnerR.position.x = 0.59;
    head.add(earL, earInnerL, earR, earInnerR);

    // Smooth legs + plump rounded feet
    const leftLeg = new THREE.Group();
    leftLeg.position.set(-0.46, 0.78, 0);
    const llMesh = makePart(new THREE.CapsuleGeometry(0.28, 0.44, 12, 20), furDark);
    llMesh.position.y = -0.34;
    const lfMesh = makePart(new THREE.SphereGeometry(0.27, 18, 14), skin);
    lfMesh.scale.set(1.05, 0.58, 1.38);
    lfMesh.position.set(0, -0.66, 0.14);
    leftLeg.add(llMesh, lfMesh);
    group.add(leftLeg);

    const rightLeg = new THREE.Group();
    rightLeg.position.set(0.46, 0.78, 0);
    const rlMesh = makePart(new THREE.CapsuleGeometry(0.28, 0.44, 12, 20), furDark);
    rlMesh.position.y = -0.34;
    const rfMesh = lfMesh.clone();
    rightLeg.add(rlMesh, rfMesh);
    group.add(rightLeg);

    // Smooth rounded shoulder caps + arms + plump hands + smooth Banana Cannon
    const leftArm = new THREE.Group();
    leftArm.position.set(-1.12, 0.55, 0.08);
    const lShoulder = makePart(new THREE.SphereGeometry(0.36, 20, 16), furDark);
    const laMesh = makePart(new THREE.CapsuleGeometry(0.28, 0.76, 12, 20), furDark);
    laMesh.position.y = -0.45;
    laMesh.rotation.z = 0.14;
    const lHand = makePart(new THREE.SphereGeometry(0.26, 18, 14), skin);
    lHand.position.set(0.08, -0.92, 0.06);
    leftArm.add(lShoulder, laMesh, lHand);
    body.add(leftArm);

    const rightArm = new THREE.Group();
    rightArm.position.set(1.12, 0.55, 0.18);
    const rShoulder = makePart(new THREE.SphereGeometry(0.36, 20, 16), furDark);
    const raMesh = makePart(new THREE.CapsuleGeometry(0.28, 0.72, 12, 20), furDark);
    raMesh.position.set(0, -0.32, 0.25);
    raMesh.rotation.x = Math.PI * 0.42;
    const rHand = makePart(new THREE.SphereGeometry(0.25, 18, 14), skin);
    rHand.position.set(0, -0.45, 0.62);
    rightArm.add(rShoulder, raMesh, rHand);

    const bananaCannon = buildBananaCannon();
    bananaCannon.position.set(0.05, -0.4, 0.35);
    const monkeyFlash = makePart(
      new THREE.SphereGeometry(0.32, 16, 12),
      registerMat(new THREE.MeshBasicMaterial({ color: 0xfef08a })),
      false
    );
    monkeyFlash.position.set(0, -0.1, 2.02);
    monkeyFlash.visible = false;
    bananaCannon.add(monkeyFlash);
    rightArm.add(bananaCannon);
    body.add(rightArm);

    return {
      group,
      isBillboard2D: false,
      muzzleOffset: new THREE.Vector3(1.15, 1.5, 2.2),
      bodyBaseY: 1.45,
      head,
      leftLeg,
      rightLeg,
      leftArm,
      rightArm,
      weaponPivot: bananaCannon,
      muzzleFlash: monkeyFlash,
      hoverBody: body,
      dispose: () => disposables.forEach((d) => d.dispose()),
    };
  }

  if (id === 'commander') {
    const pbr = getPBR();
    // Brushed aerospace Commando armor with panel seams, rivets & micro-scratches
    const armor = registerMat(new THREE.MeshStandardMaterial({
      map: pbr.armorWhite.map,
      bumpMap: pbr.armorWhite.bumpMap,
      bumpScale: 0.12,
      roughnessMap: pbr.armorWhite.roughnessMap,
      flatShading: false,
      roughness: 0.5,
      metalness: 0.32,
    }));
    const undersuit = registerMat(new THREE.MeshStandardMaterial({
      map: pbr.armorDark.map,
      bumpMap: pbr.armorDark.bumpMap,
      bumpScale: 0.1,
      roughnessMap: pbr.armorDark.roughnessMap,
      flatShading: false,
      roughness: 0.75,
      metalness: 0.2,
    }));
    const trim = registerMat(new THREE.MeshStandardMaterial({
      map: pbr.armorOrange.map,
      bumpMap: pbr.armorOrange.bumpMap,
      bumpScale: 0.1,
      roughnessMap: pbr.armorOrange.roughnessMap,
      flatShading: false,
      roughness: 0.42,
      metalness: 0.3,
    }));
    const visor = registerMat(new THREE.MeshPhysicalMaterial({
      color: 0xfacc15,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.9,
      flatShading: false,
      roughness: 0.14,
      metalness: 0.45,
      clearcoat: 1.0,
    }));

    const body = new THREE.Group();
    body.position.y = 1.25;
    group.add(body);

    const torso = makePart(new THREE.BoxGeometry(0.76, 0.78, 0.46), armor);
    torso.position.y = 0.2;
    body.add(torso);

    const abdomen = makePart(new THREE.CylinderGeometry(0.28, 0.3, 0.36, 10), undersuit);
    abdomen.position.y = -0.3;
    body.add(abdomen);

    const chestPlate = makePart(new THREE.BoxGeometry(0.56, 0.24, 0.5), trim);
    chestPlate.position.set(0, 0.34, 0.02);
    body.add(chestPlate);

    // Jetpack
    const pack = makePart(new THREE.BoxGeometry(0.52, 0.58, 0.28), undersuit);
    pack.position.set(0, 0.22, -0.34);
    body.add(pack);
    const thruster = makePart(new THREE.CylinderGeometry(0.08, 0.11, 0.18, 8), visor);
    thruster.position.set(-0.14, -0.1, -0.35);
    const thrusterR = thruster.clone();
    thrusterR.position.x = 0.14;
    body.add(thruster, thrusterR);

    // Dome helmet & glowing visor inside animated head group
    const head = new THREE.Group();
    head.position.set(0, 0.9, 0.02);
    body.add(head);

    const helmet = makePart(new THREE.SphereGeometry(0.32, 16, 14), armor);
    head.add(helmet);

    const visorMesh = makePart(new THREE.SphereGeometry(0.27, 14, 10, -Math.PI * 0.45, Math.PI * 0.9, Math.PI * 0.3, Math.PI * 0.36), visor);
    visorMesh.position.set(0, 0.02, 0.09);
    head.add(visorMesh);

    // Pauldrons
    const pauldronL = makePart(new THREE.SphereGeometry(0.22, 10, 10), trim);
    pauldronL.position.set(-0.48, 0.48, 0);
    const pauldronR = pauldronL.clone();
    pauldronR.position.x = 0.48;
    body.add(pauldronL, pauldronR);

    // Legs
    const leftLeg = new THREE.Group();
    leftLeg.position.set(-0.22, 0.8, 0);
    const ll = makePart(new THREE.CapsuleGeometry(0.14, 0.52, 6, 8), armor);
    ll.position.y = -0.38;
    leftLeg.add(ll);
    group.add(leftLeg);

    const rightLeg = new THREE.Group();
    rightLeg.position.set(0.22, 0.8, 0);
    const rl = makePart(new THREE.CapsuleGeometry(0.14, 0.52, 6, 8), armor);
    rl.position.y = -0.38;
    rightLeg.add(rl);
    group.add(rightLeg);

    // Twin pulse pistols
    const makePistol = () => {
      const gun = new THREE.Group();
      const receiver = makePart(new THREE.BoxGeometry(0.12, 0.18, 0.52), undersuit);
      receiver.position.set(0, -0.05, 0.36);
      const barrel = makePart(new THREE.BoxGeometry(0.08, 0.08, 0.36), trim);
      barrel.position.set(0, 0.03, 0.62);
      gun.add(receiver, barrel);
      return gun;
    };

    const leftArm = new THREE.Group();
    leftArm.position.set(-0.52, 0.36, 0.05);
    const la = makePart(new THREE.CapsuleGeometry(0.12, 0.42, 6, 8), undersuit);
    la.rotation.x = Math.PI / 2;
    la.position.z = 0.22;
    leftArm.add(la, makePistol());
    body.add(leftArm);

    const rightArm = new THREE.Group();
    rightArm.position.set(0.52, 0.36, 0.05);
    const ra = makePart(new THREE.CapsuleGeometry(0.12, 0.42, 6, 8), undersuit);
    ra.rotation.x = Math.PI / 2;
    ra.position.z = 0.22;
    const cmdFlash = makePart(new THREE.SphereGeometry(0.18, 12, 10), registerMat(new THREE.MeshBasicMaterial({ color: 0xfde047 })), false);
    cmdFlash.position.set(0, 0.03, 0.9);
    cmdFlash.visible = false;
    rightArm.add(ra, makePistol(), cmdFlash);
    body.add(rightArm);

    return {
      group,
      isBillboard2D: false,
      muzzleOffset: new THREE.Vector3(0.45, 1.55, 0.95),
      bodyBaseY: 1.25,
      head,
      leftLeg,
      rightLeg,
      leftArm,
      rightArm,
      muzzleFlash: cmdFlash,
      hoverBody: body,
      dispose: () => disposables.forEach((d) => d.dispose()),
    };
  }

  // Stylized multi-part builders for the remaining 5 distinct survivors
  const palette: Record<Exclude<SurvivorId, 'monkey' | 'commander' | 'flatjack'>, { primary: number; secondary: number; glow: number; heavy?: boolean }> = {
    pyroclast: { primary: 0x292524, secondary: 0xea580c, glow: 0xfb923c },
    volt9: { primary: 0xeab308, secondary: 0x334155, glow: 0x38bdf8, heavy: true },
    vesper: { primary: 0x4c1d95, secondary: 0xe2e8f0, glow: 0xc084fc },
    brutex: { primary: 0x991b1b, secondary: 0x1e293b, glow: 0xfef08a, heavy: true },
    myco: { primary: 0xecfdf5, secondary: 0x059669, glow: 0x34d399 },
  };

  const spec = palette[id];
  const heroPbr = getHeroPBR(id);
  const priMat = registerMat(new THREE.MeshStandardMaterial({
    map: heroPbr.pri.map,
    bumpMap: heroPbr.pri.bumpMap,
    bumpScale: 0.16,
    roughnessMap: heroPbr.pri.roughnessMap,
    flatShading: false,
    roughness: spec.heavy ? 0.52 : 0.76,
    metalness: spec.heavy ? 0.42 : 0.1,
  }));
  const secMat = registerMat(new THREE.MeshStandardMaterial({
    map: heroPbr.sec.map,
    bumpMap: heroPbr.sec.bumpMap,
    bumpScale: 0.16,
    roughnessMap: heroPbr.sec.roughnessMap,
    flatShading: false,
    roughness: id === 'myco' ? 0.52 : 0.48,
    metalness: id === 'myco' ? 0.05 : 0.35,
  }));
  const glowMat = registerMat(new THREE.MeshStandardMaterial({
    map: heroPbr.glow?.map,
    emissiveMap: heroPbr.glow?.map,
    color: spec.glow,
    emissive: spec.glow,
    emissiveIntensity: 1.05,
    flatShading: false,
    roughness: 0.24,
  }));

  const body = new THREE.Group();
  body.position.y = spec.heavy ? 1.4 : 1.25;
  group.add(body);

  // Primary torso
  const torso = makePart(
    id === 'pyroclast'
      ? new THREE.ConeGeometry(0.58, 1.45, 10)
      : new THREE.BoxGeometry(spec.heavy ? 1.1 : 0.72, spec.heavy ? 1.0 : 0.82, spec.heavy ? 0.85 : 0.48),
    priMat
  );
  torso.position.y = id === 'pyroclast' ? 0.1 : 0.22;
  body.add(torso);

  // Core / insignia
  const core = makePart(new THREE.OctahedronGeometry(spec.heavy ? 0.25 : 0.16, 0), glowMat);
  core.position.set(0, 0.32, spec.heavy ? 0.46 : 0.28);
  body.add(core);

  // Distinct head silhouette per hero
  if (id === 'myco') {
    const cap = makePart(new THREE.ConeGeometry(0.86, 0.56, 12), secMat);
    cap.position.y = 0.98;
    body.add(cap);
    const rim = makePart(new THREE.CylinderGeometry(0.6, 0.75, 0.16, 12), glowMat);
    rim.position.y = 0.72;
    body.add(rim);
  } else if (id === 'pyroclast') {
    const head = makePart(new THREE.SphereGeometry(0.28, 12, 12), secMat);
    head.position.y = 0.96;
    body.add(head);
    const halo = makePart(new THREE.TorusGeometry(0.58, 0.05, 8, 24), glowMat);
    halo.position.set(0, 0.85, -0.2);
    body.add(halo);
  } else if (id === 'volt9') {
    const head = makePart(new THREE.BoxGeometry(0.58, 0.4, 0.48), secMat);
    head.position.y = 0.95;
    body.add(head);
    const optic = makePart(new THREE.CylinderGeometry(0.12, 0.12, 0.12, 12), glowMat);
    optic.rotation.x = Math.PI / 2;
    optic.position.set(0, 0.95, 0.24);
    body.add(optic);
    const ant = makePart(new THREE.CylinderGeometry(0.03, 0.03, 0.5, 6), secMat);
    ant.position.set(0.2, 1.32, 0);
    body.add(ant);
  } else if (id === 'vesper') {
    const hood = makePart(new THREE.ConeGeometry(0.36, 0.65, 10), priMat);
    hood.position.set(0, 0.98, 0);
    body.add(hood);
    const scarf = makePart(new THREE.BoxGeometry(0.28, 0.75, 0.08), glowMat);
    scarf.position.set(0, 0.3, -0.35);
    scarf.rotation.x = 0.25;
    body.add(scarf);
  } else {
    // Brute-X
    const head = makePart(new THREE.BoxGeometry(0.62, 0.46, 0.56), priMat);
    head.position.y = 0.92;
    body.add(head);
    const slit = makePart(new THREE.BoxGeometry(0.46, 0.1, 0.12), glowMat);
    slit.position.set(0, 0.92, 0.28);
    body.add(slit);
    // Twin shoulder rocket pods
    const podL = makePart(new THREE.BoxGeometry(0.38, 0.42, 0.62), secMat);
    podL.position.set(-0.74, 0.75, 0);
    const podR = podL.clone();
    podR.position.x = 0.74;
    body.add(podL, podR);
  }

  // Legs
  const leftLeg = new THREE.Group();
  leftLeg.position.set(spec.heavy ? -0.32 : -0.2, 0.85, 0);
  const rightLeg = new THREE.Group();
  rightLeg.position.set(spec.heavy ? 0.32 : 0.2, 0.85, 0);
  if (id !== 'pyroclast') {
    const ll = makePart(new THREE.CapsuleGeometry(spec.heavy ? 0.2 : 0.13, 0.52, 6, 8), secMat);
    ll.position.y = -0.36;
    const rl = makePart(new THREE.CapsuleGeometry(spec.heavy ? 0.2 : 0.13, 0.52, 6, 8), secMat);
    rl.position.y = -0.36;
    leftLeg.add(ll);
    rightLeg.add(rl);
  }
  group.add(leftLeg, rightLeg);

  // Arms + weapon silhouette
  const leftArm = new THREE.Group();
  leftArm.position.set(spec.heavy ? -0.78 : -0.5, 0.42, 0.05);
  const rightArm = new THREE.Group();
  rightArm.position.set(spec.heavy ? 0.78 : 0.5, 0.42, 0.05);
  const armL = makePart(new THREE.CapsuleGeometry(spec.heavy ? 0.19 : 0.11, 0.48, 6, 8), priMat);
  armL.rotation.x = Math.PI * 0.4;
  armL.position.z = 0.22;
  const armR = armL.clone();
  leftArm.add(armL);
  rightArm.add(armR);

  if (id === 'vesper') {
    const bow = makePart(new THREE.TorusGeometry(0.65, 0.045, 8, 20, Math.PI * 1.1), glowMat);
    bow.rotation.y = Math.PI / 2;
    bow.rotation.z = -Math.PI * 0.55;
    bow.position.set(0, 0, 0.45);
    leftArm.add(bow);
  } else {
    const barrel = makePart(new THREE.CylinderGeometry(spec.heavy ? 0.14 : 0.09, spec.heavy ? 0.16 : 0.11, spec.heavy ? 0.85 : 0.65, 10), secMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0, 0.52);
    rightArm.add(barrel);
  }

  const heroFlash = makePart(new THREE.SphereGeometry(0.2, 12, 10), registerMat(new THREE.MeshBasicMaterial({ color: spec.glow })), false);
  heroFlash.position.set(0, 0, 0.98);
  heroFlash.visible = false;
  rightArm.add(heroFlash);

  body.add(leftArm, rightArm);

  return {
    group,
    isBillboard2D: false,
    muzzleOffset: new THREE.Vector3(0.45, 1.5, 1.05),
    bodyBaseY: spec.heavy ? 1.4 : 1.25,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    muzzleFlash: heroFlash,
    hoverBody: body,
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}

export function createEnemyMesh(
  kind: 'lemur' | 'wisp' | 'golem' | 'boss',
  accentColor: number
): THREE.Group {
  const g = new THREE.Group();
  const make = (geo: THREE.BufferGeometry, mat: THREE.Material) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  };

  const pbr = getPBR();

  if (kind === 'lemur') {
    // Plump smooth rounded lavender creature with mottled alien skin PBR
    const skin = new THREE.MeshPhysicalMaterial({
      map: pbr.lemurSkin.map,
      bumpMap: pbr.lemurSkin.bumpMap,
      bumpScale: 0.14,
      roughness: 0.48,
      metalness: 0.04,
      clearcoat: 0.35,
    });
    const belly = new THREE.MeshStandardMaterial({
      map: pbr.lemurBelly.map,
      bumpMap: pbr.lemurBelly.bumpMap,
      bumpScale: 0.08,
      roughness: 0.58,
      metalness: 0.02,
    });
    const dark = new THREE.MeshStandardMaterial({
      map: pbr.lemurSkin.map,
      color: 0x7e22ce,
      bumpMap: pbr.lemurSkin.bumpMap,
      bumpScale: 0.12,
      roughness: 0.65,
      metalness: 0.05,
    });
    const eye = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 1.3, roughness: 0.15 });
    const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

    const torso = make(new THREE.CapsuleGeometry(0.46, 0.54, 14, 24), skin);
    torso.position.y = 0.96;
    const tummy = make(new THREE.SphereGeometry(0.36, 20, 16), belly);
    tummy.scale.set(0.95, 1.05, 0.6);
    tummy.position.set(0, 0.92, 0.28);

    const head = new THREE.Group();
    head.position.set(0, 1.62, 0.18);
    const skull = make(new THREE.SphereGeometry(0.4, 24, 20), skin);
    skull.scale.set(1.06, 0.96, 1.08);
    const snout = make(new THREE.SphereGeometry(0.22, 18, 14), belly);
    snout.scale.set(1.05, 0.78, 1.08);
    snout.position.set(0, -0.06, 0.3);
    const earL = make(new THREE.SphereGeometry(0.14, 14, 12), dark);
    earL.scale.set(0.7, 1.25, 0.75);
    earL.position.set(-0.28, 0.34, -0.04);
    earL.rotation.z = 0.32;
    const earR = earL.clone();
    earR.position.x = 0.28;
    earR.rotation.z = -0.32;
    const eL = make(new THREE.SphereGeometry(0.095, 16, 14), eye);
    eL.position.set(-0.17, 0.08, 0.34);
    const gL = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), glintMat);
    gL.position.set(-0.025, 0.03, 0.08);
    eL.add(gL);
    const eR = eL.clone();
    eR.position.x = 0.17;
    head.add(skull, snout, earL, earR, eL, eR);

    const legL = make(new THREE.CapsuleGeometry(0.16, 0.34, 10, 16), dark);
    legL.position.set(-0.24, 0.34, 0);
    const legR = legL.clone();
    legR.position.x = 0.24;

    const tail = make(new THREE.CapsuleGeometry(0.12, 0.76, 10, 16), skin);
    tail.rotation.x = -Math.PI * 0.58;
    tail.position.set(0, 0.76, -0.64);
    const tailTip = make(new THREE.SphereGeometry(0.13, 14, 12), belly);
    tailTip.position.set(0, -0.44, 0);
    tail.add(tailTip);

    g.add(torso, tummy, head, legL, legR, tail);
    g.userData.anim = { kind, torso, head, legL, legR, tail };
    addContactShadow(g, 0.68);
  } else if (kind === 'wisp') {
    // Luminous smooth celestial spirit orb with swirling plasma marble core & brushed iron ring
    const ringMat = new THREE.MeshStandardMaterial({
      map: pbr.armorDark.map,
      bumpMap: pbr.armorDark.bumpMap,
      bumpScale: 0.1,
      roughnessMap: pbr.armorDark.roughnessMap,
      roughness: 0.34,
      metalness: 0.85,
    });
    const ember = new THREE.MeshPhysicalMaterial({
      map: pbr.wispEnergy.map,
      bumpMap: pbr.wispEnergy.bumpMap,
      bumpScale: 0.12,
      emissive: 0xf97316,
      emissiveMap: pbr.wispEnergy.map,
      emissiveIntensity: 1.25,
      roughness: 0.18,
      clearcoat: 0.9,
    });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xfde047, emissive: 0xfacc15, emissiveIntensity: 1.1, roughness: 0.2 });

    const core = make(new THREE.SphereGeometry(0.56, 28, 22), ember);
    core.position.y = 2.6;

    const mask = make(new THREE.TorusGeometry(0.82, 0.085, 16, 42), ringMat);
    mask.position.y = 2.6;
    mask.rotation.x = Math.PI / 2;

    const halo = make(new THREE.TorusGeometry(1.04, 0.055, 14, 42), goldMat);
    halo.position.y = 2.6;
    // Tiny orbiting ember pearls on the halo
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const pearl = new THREE.Mesh(new THREE.SphereGeometry(0.1, 14, 12), goldMat);
      pearl.position.set(Math.cos(a) * 1.04, Math.sin(a) * 1.04, 0);
      halo.add(pearl);
    }

    g.add(core, mask, halo);
    g.userData.anim = { kind, core, mask, halo };
    addContactShadow(g, 0.55);
  } else if (kind === 'golem') {
    // Sculpted smooth mossy river-stone guardian with swirling crimson crystal core
    const rock = new THREE.MeshStandardMaterial({
      map: pbr.rockGolem.map,
      bumpMap: pbr.rockGolem.bumpMap,
      bumpScale: 0.26,
      roughnessMap: pbr.rockGolem.roughnessMap,
      roughness: 0.88,
      metalness: 0.08,
    });
    const trim = new THREE.MeshStandardMaterial({
      map: pbr.armorDark.map,
      bumpMap: pbr.armorDark.bumpMap,
      bumpScale: 0.14,
      roughnessMap: pbr.armorDark.roughnessMap,
      roughness: 0.52,
      metalness: 0.45,
    });
    const core = new THREE.MeshPhysicalMaterial({
      map: pbr.crimsonEnergy.map,
      emissive: 0xef4444,
      emissiveMap: pbr.crimsonEnergy.map,
      emissiveIntensity: 1.45,
      roughness: 0.12,
      clearcoat: 1.0,
    });

    const chest = new THREE.Group();
    chest.position.y = 2.35;
    const boulder = make(new THREE.SphereGeometry(1.12, 26, 20), rock);
    boulder.scale.set(1.12, 1.02, 0.86);
    const domeL = make(new THREE.SphereGeometry(0.56, 20, 16), trim);
    domeL.position.set(-1.05, 0.52, 0);
    const domeR = domeL.clone();
    domeR.position.x = 1.05;
    chest.add(boulder, domeL, domeR);

    const legL = make(new THREE.CapsuleGeometry(0.36, 0.78, 12, 20), rock);
    legL.position.set(-0.56, 0.76, 0);
    const legR = legL.clone();
    legR.position.x = 0.56;

    const armL = new THREE.Group();
    armL.position.set(-1.38, 2.15, 0.08);
    const aLMesh = make(new THREE.CapsuleGeometry(0.3, 1.0, 12, 18), rock);
    aLMesh.position.y = -0.35;
    const fistL = make(new THREE.SphereGeometry(0.42, 20, 16), trim);
    fistL.position.y = -1.02;
    armL.add(aLMesh, fistL);

    const armR = new THREE.Group();
    armR.position.set(1.38, 2.15, 0.08);
    const aRMesh = aLMesh.clone();
    const fistR = fistL.clone();
    armR.add(aRMesh, fistR);

    const eyeRing = make(new THREE.TorusGeometry(0.38, 0.08, 14, 28), trim);
    eyeRing.position.set(0, 2.62, 0.92);
    const eye = make(new THREE.SphereGeometry(0.33, 22, 18), core);
    eye.position.set(0, 2.62, 0.88);

    g.add(chest, legL, legR, armL, armR, eyeRing, eye);
    g.userData.anim = { kind, chest, legL, legR, armL, armR, eye };
    addContactShadow(g, 1.55);
  } else {
    // Stage Boss: Grand smooth sculpted obsidian riveted armor & radiant plasma Titan
    const bp = getBossPBR(accentColor);
    const armor = new THREE.MeshPhysicalMaterial({
      map: bp.armor.map,
      bumpMap: bp.armor.bumpMap,
      bumpScale: 0.18,
      roughnessMap: bp.armor.roughnessMap,
      roughness: 0.36,
      metalness: 0.65,
      clearcoat: 0.65,
    });
    const trim = new THREE.MeshPhysicalMaterial({
      map: bp.core.map,
      emissive: accentColor,
      emissiveMap: bp.core.map,
      emissiveIntensity: 1.35,
      roughness: 0.16,
      clearcoat: 1.0,
    });
    const goldRing = new THREE.MeshStandardMaterial({
      map: pbr.armorOrange.map,
      color: 0xfde047,
      bumpMap: pbr.armorOrange.bumpMap,
      bumpScale: 0.08,
      roughness: 0.24,
      metalness: 0.86,
    });

    const torso = make(new THREE.SphereGeometry(2.05, 30, 24), armor);
    torso.scale.set(1.06, 1.14, 0.82);
    torso.position.y = 4.2;

    const shoulderL = make(new THREE.SphereGeometry(1.18, 24, 18), armor);
    shoulderL.position.set(-2.35, 5.2, 0);
    const sGlowL = make(new THREE.TorusGeometry(1.15, 0.1, 12, 28), trim);
    sGlowL.rotation.y = Math.PI / 2;
    shoulderL.add(sGlowL);
    const shoulderR = shoulderL.clone();
    shoulderR.position.x = 2.35;

    const crown = make(new THREE.TorusGeometry(1.62, 0.22, 16, 48), goldRing);
    crown.position.y = 6.95;
    crown.rotation.x = Math.PI / 2;
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const gem = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 12), trim);
      gem.position.set(Math.cos(a) * 1.62, Math.sin(a) * 1.62, 0);
      crown.add(gem);
    }

    const core = make(new THREE.SphereGeometry(0.95, 26, 20), trim);
    core.position.set(0, 4.4, 1.48);

    const legL = make(new THREE.CapsuleGeometry(0.62, 1.5, 14, 22), armor);
    legL.position.set(-1.05, 1.38, 0);
    const legR = legL.clone();
    legR.position.x = 1.05;

    g.add(torso, shoulderL, shoulderR, crown, core, legL, legR);
    g.userData.anim = { kind, torso, shoulderL, shoulderR, crown, core, legL, legR };
    addContactShadow(g, 3.25);
  }

  return g;
}

export function createChestMesh(): { group: THREE.Group; lid: THREE.Object3D; glow: THREE.Mesh } {
  const g = new THREE.Group();
  const pbr = getPBR();
  const baseMat = new THREE.MeshStandardMaterial({
    map: pbr.chestWood.map,
    bumpMap: pbr.chestWood.bumpMap,
    bumpScale: 0.22,
    flatShading: false,
    roughness: 0.72,
    metalness: 0.14,
  });
  const lidMat = new THREE.MeshStandardMaterial({
    map: pbr.chestWood.map,
    color: 0xfde68a,
    bumpMap: pbr.chestWood.bumpMap,
    bumpScale: 0.2,
    flatShading: false,
    roughness: 0.56,
    metalness: 0.22,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: 0xfde047,
    emissive: 0xfacc15,
    emissiveIntensity: 1.15,
    flatShading: false,
    roughness: 0.22,
  });

  const brassMat = new THREE.MeshStandardMaterial({
    map: pbr.armorOrange.map,
    color: 0xfde047,
    bumpMap: pbr.armorOrange.bumpMap,
    bumpScale: 0.08,
    roughnessMap: pbr.armorOrange.roughnessMap,
    roughness: 0.28,
    metalness: 0.88,
  });

  const base = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.85, 1.15), baseMat);
  base.position.y = 0.425;
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);

  // Handcrafted brass corner straps on chest base
  for (const sx of [-0.62, 0.62]) {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.87, 1.2), brassMat);
    strap.position.set(sx, 0.43, 0);
    g.add(strap);
  }

  const glow = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.14, 1.06), glowMat);
  glow.position.y = 0.86;
  g.add(glow);

  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, 0.88, -0.55);
  const lid = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.46, 1.22), lidMat);
  lid.position.set(0, 0.23, 0.55);
  lid.castShadow = true;
  lidPivot.add(lid);

  for (const sx of [-0.62, 0.62]) {
    const lidStrap = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.48, 1.26), brassMat);
    lidStrap.position.set(sx, 0.23, 0.55);
    lidPivot.add(lidStrap);
  }
  const clasp = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 12), brassMat);
  clasp.scale.set(1.1, 1.3, 0.55);
  clasp.position.set(0, 0.02, 1.18);
  lidPivot.add(clasp);

  g.add(lidPivot);

  addContactShadow(g, 1.15);
  return { group: g, lid: lidPivot, glow };
}

export function createItemOrb(item: ItemDef): THREE.Group {
  const g = new THREE.Group();
  const pbr = getPBR();
  const col = new THREE.Color(item.color);
  const orb = new THREE.Mesh(
    new THREE.SphereGeometry(0.46, 22, 18),
    new THREE.MeshPhysicalMaterial({
      map: pbr.wispEnergy.map,
      color: col,
      emissive: col,
      emissiveIntensity: 0.9,
      flatShading: false,
      roughness: 0.14,
      metalness: 0.18,
      clearcoat: 1.0,
    })
  );
  orb.position.y = 1.0;
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.62, 0.04, 8, 20),
    new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.7 })
  );
  ring.position.y = 1.0;
  ring.rotation.x = Math.PI / 2;
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.22, 6.5, 10, 1, true),
    new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.26, depthWrite: false, side: THREE.DoubleSide })
  );
  beam.position.y = 3.25;
  g.add(orb, ring, beam);
  return g;
}

interface BulletGeoCache {
  bananaTube: THREE.TubeGeometry;
  bananaTip: THREE.SphereGeometry;
  pulseCore: THREE.CapsuleGeometry;
  pulseTail: THREE.ConeGeometry;
  paperPlane: THREE.PlaneGeometry;
  arrowHead: THREE.ConeGeometry;
  arrowShaft: THREE.CylinderGeometry;
  arrowFin: THREE.BoxGeometry;
  boltCore: THREE.SphereGeometry;
  boltShell: THREE.SphereGeometry;
  boltRing: THREE.TorusGeometry;
  boltTail: THREE.ConeGeometry;
  flakCore: THREE.SphereGeometry;
  flakTail: THREE.ConeGeometry;
  sporeBody: THREE.SphereGeometry;
  sporeBubble: THREE.SphereGeometry;
  rocketBody: THREE.CylinderGeometry;
  rocketNose: THREE.ConeGeometry;
  rocketFin: THREE.BoxGeometry;
  rocketFlame: THREE.ConeGeometry;
  enemyCore: THREE.SphereGeometry;
  enemyShell: THREE.SphereGeometry;
  enemyRing: THREE.TorusGeometry;
}

let _bulletGeos: BulletGeoCache | null = null;

function getBulletGeos(): BulletGeoCache {
  if (!_bulletGeos) {
    const bananaCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.38, -0.02, 0),
      new THREE.Vector3(-0.14, 0.16, 0),
      new THREE.Vector3(0.14, 0.16, 0),
      new THREE.Vector3(0.38, -0.02, 0),
    ]);
    const pulseCore = new THREE.CapsuleGeometry(0.085, 0.72, 6, 12);
    pulseCore.rotateX(Math.PI / 2);
    const pulseTail = new THREE.ConeGeometry(0.14, 1.35, 10, 1, true);
    pulseTail.rotateX(-Math.PI / 2);
    const arrowHead = new THREE.ConeGeometry(0.14, 0.42, 8);
    arrowHead.rotateX(Math.PI / 2);
    const arrowShaft = new THREE.CylinderGeometry(0.036, 0.036, 0.92, 8);
    arrowShaft.rotateX(Math.PI / 2);
    const boltTail = new THREE.ConeGeometry(0.24, 1.25, 12, 1, true);
    boltTail.rotateX(-Math.PI / 2);
    const flakTail = new THREE.ConeGeometry(0.11, 0.78, 8, 1, true);
    flakTail.rotateX(-Math.PI / 2);
    const rocketBody = new THREE.CylinderGeometry(0.15, 0.16, 0.72, 14);
    rocketBody.rotateX(Math.PI / 2);
    const rocketNose = new THREE.ConeGeometry(0.155, 0.36, 14);
    rocketNose.rotateX(Math.PI / 2);
    const rocketFlame = new THREE.ConeGeometry(0.13, 0.58, 10);
    rocketFlame.rotateX(-Math.PI / 2);

    _bulletGeos = {
      bananaTube: new THREE.TubeGeometry(bananaCurve, 18, 0.12, 12, false),
      bananaTip: new THREE.SphereGeometry(0.075, 10, 8),
      pulseCore,
      pulseTail,
      paperPlane: new THREE.PlaneGeometry(0.95, 0.95),
      arrowHead,
      arrowShaft,
      arrowFin: new THREE.BoxGeometry(0.025, 0.18, 0.24),
      boltCore: new THREE.SphereGeometry(0.22, 16, 12),
      boltShell: new THREE.SphereGeometry(0.38, 16, 12),
      boltRing: new THREE.TorusGeometry(0.46, 0.042, 8, 24),
      boltTail,
      flakCore: new THREE.SphereGeometry(0.13, 12, 10),
      flakTail,
      sporeBody: new THREE.SphereGeometry(0.26, 16, 12),
      sporeBubble: new THREE.SphereGeometry(0.1, 10, 8),
      rocketBody,
      rocketNose,
      rocketFin: new THREE.BoxGeometry(0.035, 0.26, 0.28),
      rocketFlame,
      enemyCore: new THREE.SphereGeometry(0.22, 14, 10),
      enemyShell: new THREE.SphereGeometry(0.38, 14, 10),
      enemyRing: new THREE.TorusGeometry(0.48, 0.045, 8, 22),
    };
  }
  return _bulletGeos;
}

function makeGlowHalo(colorHex: string | number, size: number, opacity = 0.78): THREE.Sprite {
  const mat = new THREE.SpriteMaterial({
    map: getSharedGlowTex(),
    color: colorHex,
    transparent: true,
    opacity,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const s = new THREE.Sprite(mat);
  s.scale.set(size, size, 1);
  return s;
}

export function createProjectileMesh(
  kind: 'banana' | 'pulse' | 'paper' | 'bolt' | 'flak' | 'arrow' | 'spore' | 'rocket' | 'enemy',
  colorHex: string | number
): THREE.Object3D {
  const geos = getBulletGeos();
  const pbr = getPBR();
  const col = new THREE.Color(colorHex);
  const g = new THREE.Group();

  if (kind === 'banana') {
    const peel = new THREE.Mesh(
      geos.bananaTube,
      new THREE.MeshPhysicalMaterial({
        map: pbr.bananaPeel.map,
        bumpMap: pbr.bananaPeel.bumpMap,
        bumpScale: 0.05,
        emissive: 0xca8a04,
        emissiveIntensity: 0.38,
        roughness: 0.3,
        clearcoat: 0.65,
      })
    );
    const tipMat = new THREE.MeshStandardMaterial({ map: pbr.barkDark.map, roughness: 0.78 });
    const tipL = new THREE.Mesh(geos.bananaTip, tipMat);
    tipL.position.set(-0.4, -0.04, 0);
    const tipR = tipL.clone();
    tipR.position.x = 0.4;
    const halo = makeGlowHalo(colorHex, 1.35, 0.48);
    g.add(peel, tipL, tipR, halo);
    return g;
  }

  if (kind === 'paper') {
    // Bold 2D comic cutout star shuriken living in 3D!
    const mat = new THREE.MeshBasicMaterial({
      map: getSharedStarTex(),
      color: col,
      transparent: true,
      alphaTest: 0.1,
      side: THREE.DoubleSide,
    });
    const star = new THREE.Mesh(geos.paperPlane, mat);
    star.rotation.x = Math.PI / 2;
    const halo = makeGlowHalo(colorHex, 1.5, 0.55);
    g.add(star, halo);
    return g;
  }

  if (kind === 'pulse') {
    // Sleek glowing energy bullet tracer: bright white-hot core + colored plasma tail cone + flare halo
    const core = new THREE.Mesh(
      geos.pulseCore,
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    const tail = new THREE.Mesh(
      geos.pulseTail,
      new THREE.MeshBasicMaterial({
        color: col,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    tail.position.z = -0.58;
    const halo = makeGlowHalo(colorHex, 1.15, 0.68);
    halo.position.z = 0.12;
    g.add(tail, core, halo);
    return g;
  }

  if (kind === 'arrow') {
    // Sculpted homing arcane arrow with crystal head, shaft & 3 glowing fletching fins
    const head = new THREE.Mesh(
      geos.arrowHead,
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    head.position.z = 0.48;
    const shaft = new THREE.Mesh(
      geos.arrowShaft,
      new THREE.MeshBasicMaterial({ color: col })
    );
    const finMat = new THREE.MeshBasicMaterial({
      color: col,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    });
    for (let i = 0; i < 3; i++) {
      const fin = new THREE.Mesh(geos.arrowFin, finMat);
      fin.position.z = -0.36;
      fin.rotation.z = (i / 3) * Math.PI * 2;
      fin.position.x = Math.sin(fin.rotation.z) * 0.08;
      fin.position.y = Math.cos(fin.rotation.z) * 0.08;
      g.add(fin);
    }
    const halo = makeGlowHalo(colorHex, 1.25, 0.62);
    halo.position.z = 0.35;
    g.add(shaft, head, halo);
    return g;
  }

  if (kind === 'bolt') {
    // Incandescent plasma lance/orb with spinning electric ring & trailing flare cone
    const core = new THREE.Mesh(
      geos.boltCore,
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    const shell = new THREE.Mesh(
      geos.boltShell,
      new THREE.MeshBasicMaterial({
        color: col,
        transparent: true,
        opacity: 0.68,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    const ring = new THREE.Mesh(
      geos.boltRing,
      new THREE.MeshBasicMaterial({ color: col })
    );
    ring.rotation.x = Math.PI * 0.35;
    const tail = new THREE.Mesh(
      geos.boltTail,
      new THREE.MeshBasicMaterial({
        color: col,
        transparent: true,
        opacity: 0.52,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    tail.position.z = -0.58;
    const halo = makeGlowHalo(colorHex, 1.85, 0.78);
    g.add(tail, shell, core, ring, halo);
    g.userData.spinRing = ring;
    return g;
  }

  if (kind === 'flak') {
    // Hot molten brass buckshot slug with blazing fiery tracer cone
    const core = new THREE.Mesh(
      geos.flakCore,
      new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: col, emissiveIntensity: 1.4, metalness: 0.85, roughness: 0.2 })
    );
    const tail = new THREE.Mesh(
      geos.flakTail,
      new THREE.MeshBasicMaterial({
        color: col,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    tail.position.z = -0.36;
    const halo = makeGlowHalo(colorHex, 0.9, 0.65);
    g.add(tail, core, halo);
    return g;
  }

  if (kind === 'spore') {
    // Bioluminescent toxic spore pod with orbiting bubble droplets
    const body = new THREE.Mesh(
      geos.sporeBody,
      new THREE.MeshPhysicalMaterial({
        map: pbr.mushroomCap.map,
        color: col,
        emissive: col,
        emissiveIntensity: 0.95,
        roughness: 0.25,
        clearcoat: 0.85,
      })
    );
    const bGroup = new THREE.Group();
    const bMat = new THREE.MeshBasicMaterial({ color: 0xa7f3d0, transparent: true, opacity: 0.85 });
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const b = new THREE.Mesh(geos.sporeBubble, bMat);
      b.position.set(Math.cos(a) * 0.36, Math.sin(a) * 0.14, Math.sin(a) * 0.36);
      bGroup.add(b);
    }
    const halo = makeGlowHalo(colorHex, 1.45, 0.65);
    g.add(body, bGroup, halo);
    g.userData.spinRing = bGroup;
    return g;
  }

  if (kind === 'rocket') {
    // Detailed mini-missile: brushed fuselage, painted nose cone, 4 tail fins, blazing exhaust cone
    const body = new THREE.Mesh(
      geos.rocketBody,
      new THREE.MeshStandardMaterial({
        map: pbr.armorWhite.map,
        bumpMap: pbr.armorWhite.bumpMap,
        bumpScale: 0.08,
        roughness: 0.35,
        metalness: 0.78,
      })
    );
    const nose = new THREE.Mesh(
      geos.rocketNose,
      new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.45, roughness: 0.28, metalness: 0.35 })
    );
    nose.position.z = 0.54;
    const finMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.6 });
    for (let i = 0; i < 4; i++) {
      const fin = new THREE.Mesh(geos.rocketFin, finMat);
      const a = (i / 4) * Math.PI * 2;
      fin.rotation.z = a;
      fin.position.set(Math.sin(a) * 0.2, Math.cos(a) * 0.2, -0.26);
      g.add(fin);
    }
    const flame = new THREE.Mesh(
      geos.rocketFlame,
      new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        transparent: true,
        opacity: 0.92,
      })
    );
    flame.position.z = -0.6;
    const halo = makeGlowHalo(0xf97316, 1.75, 0.82);
    halo.position.z = -0.48;
    g.add(body, nose, flame, halo);
    g.userData.flame = flame;
    return g;
  }

  // Menacing layered enemy orb: bright core + translucent crimson/accent shell + orbiting ring + glow halo
  const core = new THREE.Mesh(
    geos.enemyCore,
    new THREE.MeshBasicMaterial({ color: 0xfef08a })
  );
  const shell = new THREE.Mesh(
    geos.enemyShell,
    new THREE.MeshBasicMaterial({
      color: col,
      transparent: true,
      opacity: 0.76,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  const ring = new THREE.Mesh(
    geos.enemyRing,
    new THREE.MeshBasicMaterial({ color: col })
  );
  ring.rotation.x = Math.PI * 0.4;
  const halo = makeGlowHalo(colorHex, 1.65, 0.74);
  g.add(shell, core, ring, halo);
  g.userData.spinRing = ring;
  return g;
}
