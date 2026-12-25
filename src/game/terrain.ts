import * as THREE from 'three';
import {
  createArmorMetalPBR,
  createBarkPBR,
  createCarvedStonePBR,
  createEnergyMarblePBR,
  createFoliagePBR,
  createGasGiantTexture,
  createRockPBR,
  createSoftGlowTexture,
  createTerrainPBRTextures,
} from './textures';
import { StageTheme } from './types';

export const PLAY_RADIUS = 176;
export const WORLD_SIZE = 480;

/**
 * Deterministic rolling alien terrain height function shared by
 * mesh generation, physics grounding, prop placement, and enemies.
 */
export function groundHeightAt(x: number, z: number, stageIndex = 0): number {
  const r = Math.hypot(x, z);
  const seed = stageIndex * 1.7;
  const centerFlat = THREE.MathUtils.smoothstep(r, 8, 30);
  const h1 = Math.sin(x * 0.036 + seed) * Math.cos(z * 0.036 - seed * 0.6) * 4.2;
  const h2 = Math.sin(x * 0.082 - z * 0.062 + seed) * 1.5;
  const h3 = Math.cos(x * 0.018 + z * 0.022) * 3.4;
  const rimT = THREE.MathUtils.smoothstep(r, PLAY_RADIUS - 8, PLAY_RADIUS + 46);
  const rim = rimT * rimT * 38;
  return (h1 + h2 + h3) * centerFlat + rim;
}

export function createSkyTexture(theme: StageTheme): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 4;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  const topCol = '#' + theme.skyTop.toString(16).padStart(6, '0');
  const horCol = '#' + theme.skyHorizon.toString(16).padStart(6, '0');
  grad.addColorStop(0, topCol);
  grad.addColorStop(0.55, horCol);
  grad.addColorStop(1, horCol);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 4, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildSkyDome(theme: StageTheme, sunDir: THREE.Vector3): THREE.Mesh {
  const geo = new THREE.SphereGeometry(420, 32, 24);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      topColor: { value: new THREE.Color(theme.skyTop) },
      horizonColor: { value: new THREE.Color(theme.skyHorizon) },
      sunColor: { value: new THREE.Color(theme.keyLightColor) },
      sunDir: { value: sunDir.clone().normalize() },
    },
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 horizonColor;
      uniform vec3 sunColor;
      uniform vec3 sunDir;
      varying vec3 vWorldDir;
      void main() {
        float h = clamp(vWorldDir.y, 0.0, 1.0);
        vec3 col = mix(horizonColor, topColor, pow(h, 0.58));

        // Soft horizon atmospheric warmth
        float band = pow(1.0 - h, 5.0);
        col = mix(col, sunColor, band * 0.22);

        // Alien sun disc + soft Mie scattering halo
        float sunAmt = max(dot(normalize(vWorldDir), normalize(sunDir)), 0.0);
        col += sunColor * pow(sunAmt, 12.0) * 0.34;
        col += sunColor * pow(sunAmt, 240.0) * 1.45;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  return new THREE.Mesh(geo, mat);
}

function buildRingedPlanet(theme: StageTheme): THREE.Group {
  const g = new THREE.Group();
  const ringColor =
    theme.index === 0 ? 0xa3c2ba : theme.index === 1 ? 0xd99b6a : 0x7fb4d9;

  // Swirling Jupiter-style banded gas giant with storm eye
  const pTex = createGasGiantTexture(theme);

  const planet = new THREE.Mesh(
    new THREE.SphereGeometry(46, 40, 32),
    new THREE.MeshBasicMaterial({ map: pTex, fog: false, transparent: true, opacity: 0.94 })
  );
  g.add(planet);

  // Subtle multi-band translucent ring texture
  const rCanvas = document.createElement('canvas');
  rCanvas.width = 256;
  rCanvas.height = 16;
  const rCtx = rCanvas.getContext('2d')!;
  const rg = rCtx.createLinearGradient(0, 0, 256, 0);
  rg.addColorStop(0.0, 'rgba(255,255,255,0)');
  rg.addColorStop(0.15, 'rgba(255,255,255,0.45)');
  rg.addColorStop(0.32, 'rgba(255,255,255,0.18)');
  rg.addColorStop(0.55, 'rgba(255,255,255,0.62)');
  rg.addColorStop(0.72, 'rgba(255,255,255,0.12)');
  rg.addColorStop(0.9, 'rgba(255,255,255,0.4)');
  rg.addColorStop(1.0, 'rgba(255,255,255,0)');
  rCtx.fillStyle = rg;
  rCtx.fillRect(0, 0, 256, 16);
  const ringTex = new THREE.CanvasTexture(rCanvas);
  ringTex.colorSpace = THREE.SRGBColorSpace;

  const ringGeo = new THREE.RingGeometry(58, 92, 64);
  const rPos = ringGeo.attributes.position as THREE.BufferAttribute;
  const rUv = ringGeo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < rPos.count; i++) {
    const dist = Math.hypot(rPos.getX(i), rPos.getY(i));
    rUv.setXY(i, (dist - 58) / 34, 0.5);
  }
  const ring = new THREE.Mesh(
    ringGeo,
    new THREE.MeshBasicMaterial({
      color: ringColor,
      map: ringTex,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72,
      fog: false,
      depthWrite: false,
    })
  );
  ring.rotation.x = Math.PI * 0.42;
  ring.rotation.y = 0.35;
  g.add(ring);

  g.position.set(-175, 138, -230);
  return g;
}

export interface WorldPropsResult {
  group: THREE.Group;
  teleporterPos: THREE.Vector3;
  teleporterGroup: THREE.Group;
  teleporterRing: THREE.Mesh;
  teleporterCore: THREE.Mesh;
  teleporterBeacon: THREE.Mesh;
  obstacles: Array<{ x: number; z: number; radius: number }>;
  updateAtmosphere: (elapsed: number, dt: number) => void;
  dispose: () => void;
}

export function buildWorldEnvironment(
  theme: StageTheme,
  stageNumber: number,
  maxAnisotropy: number,
  allowShadows: boolean
): WorldPropsResult {
  const group = new THREE.Group();
  const obstacles: Array<{ x: number; z: number; radius: number }> = [];
  const disposables: Array<{ dispose: () => void }> = [];

  // Atmospheric Sky Dome aligned with warm key light
  const sunDir = new THREE.Vector3(0.55, 0.42, 0.48).normalize();
  const skyDome = buildSkyDome(theme, sunDir);
  group.add(skyDome);
  disposables.push(skyDome.geometry, skyDome.material as THREE.Material);

  // Iconic floating ringed planet on horizon
  const planetGroup = buildRingedPlanet(theme);
  group.add(planetGroup);
  planetGroup.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const m = obj as THREE.Mesh;
      disposables.push(m.geometry);
      const mat = m.material as THREE.MeshBasicMaterial;
      if (mat.map) disposables.push(mat.map);
      disposables.push(mat);
    }
  });

  // Smooth organic rolling terrain with full PBR bump/roughness depth
  const segs = 96;
  const terrainGeo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, segs, segs);
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    posAttr.setY(i, groundHeightAt(x, z, theme.index));
  }
  terrainGeo.computeVertexNormals();

  const normals = terrainGeo.attributes.normal as THREE.BufferAttribute;
  const colors = new Float32Array(posAttr.count * 3);
  const cFlat = new THREE.Color(0xffffff);
  const cSlope = new THREE.Color(theme.rockColor).lerp(new THREE.Color(0x475569), 0.25);
  const cClearing = new THREE.Color(0xfef9c3).lerp(new THREE.Color(theme.groundAccent), 0.72);
  const tmpColor = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const ny = normals.getY(i);
    const r = Math.hypot(x, z);
    const slopeBlend = THREE.MathUtils.clamp((0.9 - ny) * 5.0, 0, 1);
    const clearBlend = (1 - THREE.MathUtils.smoothstep(r, 5, 16)) * 0.35;
    tmpColor.copy(cFlat).lerp(cSlope, slopeBlend).lerp(cClearing, clearBlend);
    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const terrainPbr = createTerrainPBRTextures(theme, maxAnisotropy);
  const tileRepeat = theme.index === 0 ? 40 : 32;
  terrainPbr.map.repeat.set(tileRepeat, tileRepeat);
  terrainPbr.bumpMap.repeat.set(tileRepeat, tileRepeat);
  terrainPbr.roughnessMap?.repeat.set(tileRepeat, tileRepeat);

  let activeTerrainMap: THREE.Texture = terrainPbr.map;
  if (theme.index === 0) {
    const loader = new THREE.TextureLoader();
    const grassTex = loader.load(
      '/assets/aistudio/1601.m10.i311.n029.S.c10.164511620_Seamless_green_grass_vector_pattern_697aae34.jpg'
    );
    grassTex.wrapS = THREE.RepeatWrapping;
    grassTex.wrapT = THREE.RepeatWrapping;
    grassTex.repeat.set(tileRepeat, tileRepeat);
    grassTex.colorSpace = THREE.SRGBColorSpace;
    grassTex.anisotropy = Math.min(8, maxAnisotropy);
    activeTerrainMap = grassTex;
    disposables.push(grassTex);
  }

  const terrainMat = new THREE.MeshStandardMaterial({
    map: activeTerrainMap,
    bumpMap: terrainPbr.bumpMap,
    bumpScale: theme.index === 0 ? 0.14 : 0.35,
    roughnessMap: terrainPbr.roughnessMap,
    roughness: 1.0,
    metalness: 0.0,
    flatShading: false,
    vertexColors: true,
  });
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = allowShadows;
  group.add(terrainMesh);
  disposables.push(terrainGeo, terrainPbr, terrainMat);

  // Sculpted stone pedestal dais at spawn (stunning character-select stage!)
  const spawnY = groundHeightAt(0, 0, theme.index);
  const daisGroup = new THREE.Group();
  daisGroup.position.set(0, spawnY, 0);

  const daisStonePbr = createCarvedStonePBR(0x526071, maxAnisotropy, 3);
  const daisTrimPbr = createArmorMetalPBR(0xe2e8f0, theme.accentGlow, maxAnisotropy);

  const daisStoneMat = new THREE.MeshStandardMaterial({
    map: daisStonePbr.map,
    bumpMap: daisStonePbr.bumpMap,
    bumpScale: 0.25,
    roughnessMap: daisStonePbr.roughnessMap,
    flatShading: false,
    roughness: 0.92,
    metalness: 0.08,
  });
  const daisTrimMat = new THREE.MeshStandardMaterial({
    map: daisTrimPbr.map,
    bumpMap: daisTrimPbr.bumpMap,
    bumpScale: 0.08,
    roughnessMap: daisTrimPbr.roughnessMap,
    flatShading: false,
    roughness: 0.4,
    metalness: 0.78,
  });
  const daisGlowMat = new THREE.MeshStandardMaterial({
    color: theme.accentGlow,
    emissive: theme.accentGlow,
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });

  const outerRingGeo = new THREE.CylinderGeometry(5.6, 6.2, 0.28, 40);
  const outerRing = new THREE.Mesh(outerRingGeo, daisStoneMat);
  outerRing.position.y = -0.1;
  outerRing.receiveShadow = allowShadows;
  daisGroup.add(outerRing);

  const innerTrimGeo = new THREE.TorusGeometry(4.5, 0.09, 14, 56);
  innerTrimGeo.rotateX(Math.PI / 2);
  const innerTrim = new THREE.Mesh(innerTrimGeo, daisTrimMat);
  innerTrim.position.y = 0.05;
  daisGroup.add(innerTrim);

  const runeRingGeo = new THREE.TorusGeometry(3.4, 0.045, 12, 56);
  runeRingGeo.rotateX(Math.PI / 2);
  const runeRing = new THREE.Mesh(runeRingGeo, daisGlowMat);
  runeRing.position.y = 0.04;
  daisGroup.add(runeRing);

  // Carved stone perimeter obelisk markers around the spawn dais
  const obeliskGeo = new THREE.CapsuleGeometry(0.26, 1.85, 8, 16);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
    const ob = new THREE.Mesh(obeliskGeo, daisStoneMat);
    ob.position.set(Math.cos(a) * 5.2, 0.9, Math.sin(a) * 5.2);
    ob.rotation.y = -a;
    ob.rotation.z = 0.08 * (i % 2 === 0 ? 1 : -1);
    ob.castShadow = allowShadows;
    ob.receiveShadow = allowShadows;
    daisGroup.add(ob);
  }
  group.add(daisGroup);
  disposables.push(
    daisStonePbr,
    daisTrimPbr,
    daisStoneMat,
    daisTrimMat,
    daisGlowMat,
    outerRingGeo,
    innerTrimGeo,
    runeRingGeo,
    obeliskGeo
  );

  // Deterministic PRNG per stage
  let rngState = (stageNumber * 9301 + 49297) % 233280;
  const rand = () => {
    rngState = (rngState * 9301 + 49297) % 233280;
    return rngState / 233280;
  };

  // Fluffy sculpted clouds drifting smoothly around the horizon
  const cloudsGroup = new THREE.Group();
  const cloudMat = new THREE.MeshStandardMaterial({
    color: theme.index === 1 ? 0xfff5e6 : 0xffffff,
    roughness: 0.94,
    metalness: 0.0,
    flatShading: false,
    fog: false,
  });
  const cloudGeo = new THREE.SphereGeometry(1, 16, 12);
  for (let i = 0; i < 26; i++) {
    const cluster = new THREE.Group();
    const ang = (i / 26) * Math.PI * 2 + rand() * 0.18;
    const dist = 225 + rand() * 85;
    cluster.position.set(Math.cos(ang) * dist, 62 + rand() * 36, Math.sin(ang) * dist);
    const puffs = 4 + Math.floor(rand() * 2);
    for (let p = 0; p < puffs; p++) {
      const puff = new THREE.Mesh(cloudGeo, cloudMat);
      puff.position.set((p - 1.5) * 9.2, (p === 1 || p === 2 ? 2.8 : 0) + (rand() - 0.5) * 1.8, (rand() - 0.5) * 5.0);
      const r = 7.4 + rand() * 4.4;
      puff.scale.set(r * 1.4, r * 0.68, r * 1.05);
      cluster.add(puff);
    }
    cloudsGroup.add(cluster);
  }
  group.add(cloudsGroup);
  disposables.push(cloudMat, cloudGeo);

  // Teleporter placement away from spawn on the expanded map
  const tpAngle = rand() * Math.PI * 2;
  const tpDist = 82 + rand() * 44;
  const tpX = Math.cos(tpAngle) * tpDist;
  const tpZ = Math.sin(tpAngle) * tpDist;
  const tpY = groundHeightAt(tpX, tpZ, theme.index);
  const teleporterPos = new THREE.Vector3(tpX, tpY, tpZ);

  const teleporterGroup = new THREE.Group();
  teleporterGroup.position.copy(teleporterPos);

  const tpMetalPbr = createArmorMetalPBR(0xcbd5e1, theme.accentGlow, maxAnisotropy);
  const tpEnergyPbr = createEnergyMarblePBR(theme.accentGlow, 0xffffff, maxAnisotropy);
  disposables.push(tpMetalPbr, tpEnergyPbr);

  const metalMat = new THREE.MeshStandardMaterial({
    map: tpMetalPbr.map,
    bumpMap: tpMetalPbr.bumpMap,
    bumpScale: 0.12,
    roughnessMap: tpMetalPbr.roughnessMap,
    flatShading: false,
    roughness: 0.45,
    metalness: 0.85,
  });
  const coreMat = new THREE.MeshStandardMaterial({
    map: tpEnergyPbr.map,
    bumpMap: tpEnergyPbr.bumpMap,
    bumpScale: 0.12,
    color: theme.accentGlow,
    emissive: theme.accentGlow,
    emissiveMap: tpEnergyPbr.map,
    emissiveIntensity: 1.85,
    roughness: 0.18,
    metalness: 0.15,
  });

  const baseGeo = new THREE.CylinderGeometry(5.8, 6.8, 0.55, 36);
  const baseMesh = new THREE.Mesh(baseGeo, daisStoneMat);
  baseMesh.position.y = 0.22;
  baseMesh.receiveShadow = allowShadows;
  teleporterGroup.add(baseMesh);

  // Iconic twin curved teleporter prongs with inner halo
  const prongGeo = new THREE.TorusGeometry(4.4, 0.44, 16, 40, Math.PI * 0.72);
  const leftProng = new THREE.Mesh(prongGeo, metalMat);
  leftProng.position.set(-1.15, 3.7, 0);
  leftProng.rotation.z = Math.PI * 0.64;
  leftProng.castShadow = allowShadows;
  teleporterGroup.add(leftProng);

  const rightProng = new THREE.Mesh(prongGeo, metalMat);
  rightProng.position.set(1.15, 3.7, 0);
  rightProng.rotation.y = Math.PI;
  rightProng.rotation.z = Math.PI * 0.64;
  rightProng.castShadow = allowShadows;
  teleporterGroup.add(rightProng);

  const coreGeo = new THREE.SphereGeometry(1.15, 28, 22);
  const teleporterCore = new THREE.Mesh(coreGeo, coreMat);
  teleporterCore.position.y = 3.35;
  teleporterGroup.add(teleporterCore);

  const coreOrbitGeo = new THREE.TorusGeometry(1.85, 0.06, 8, 32);
  const coreOrbit = new THREE.Mesh(coreOrbitGeo, coreMat);
  coreOrbit.position.y = 3.35;
  coreOrbit.rotation.x = Math.PI * 0.35;
  teleporterGroup.add(coreOrbit);

  const ringGeo = new THREE.RingGeometry(17.4, 18.2, 72);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({
    color: theme.accentGlow,
    transparent: true,
    opacity: 0.55,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const teleporterRing = new THREE.Mesh(ringGeo, ringMat);
  teleporterRing.position.y = 0.38;
  teleporterGroup.add(teleporterRing);

  const beaconGeo = new THREE.CylinderGeometry(0.24, 0.95, 135, 12, 1, true);
  const beaconMat = new THREE.MeshBasicMaterial({
    color: theme.accentGlow,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const teleporterBeacon = new THREE.Mesh(beaconGeo, beaconMat);
  teleporterBeacon.position.y = 67.5;
  teleporterGroup.add(teleporterBeacon);

  group.add(teleporterGroup);
  disposables.push(
    metalMat,
    coreMat,
    baseGeo,
    prongGeo,
    coreGeo,
    coreOrbitGeo,
    ringGeo,
    ringMat,
    beaconGeo,
    beaconMat
  );

  // Instanced smooth mossy geological rocks with layered strata PBR textures
  const rockPbr = createRockPBR(
    theme.rockColor,
    theme.index === 0 ? 0x4d7c0f : theme.index === 2 ? 0xe0f2fe : null,
    maxAnisotropy,
    2
  );
  disposables.push(rockPbr);

  const rockCount = 195;
  const rockGeo = new THREE.IcosahedronGeometry(1.5, 2);
  const rockMat = new THREE.MeshStandardMaterial({
    map: rockPbr.map,
    bumpMap: rockPbr.bumpMap,
    bumpScale: 0.28,
    roughnessMap: rockPbr.roughnessMap,
    flatShading: false,
    roughness: 0.92,
    metalness: 0.04,
  });
  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  rockInst.castShadow = allowShadows;
  rockInst.receiveShadow = allowShadows;

  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  let placedRocks = 0;

  for (let i = 0; i < rockCount * 2 && placedRocks < rockCount; i++) {
    const a = rand() * Math.PI * 2;
    const dist = 14 + Math.pow(rand(), 0.72) * (PLAY_RADIUS + 4);
    const rx = Math.cos(a) * dist;
    const rz = Math.sin(a) * dist;
    if (Math.hypot(rx - tpX, rz - tpZ) < 12) continue;

    const sx = 0.85 + rand() * 2.2;
    const sy = 0.65 + rand() * 2.0;
    const sz = 0.85 + rand() * 2.2;
    const ry = groundHeightAt(rx, rz, theme.index) + sy * 0.45;
    dummy.position.set(rx, ry, rz);
    dummy.rotation.set(rand() * 0.5, rand() * Math.PI * 2, rand() * 0.5);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    rockInst.setMatrixAt(placedRocks, dummy.matrix);

    tint.setHex(theme.rockColor).offsetHSL((rand() - 0.5) * 0.02, 0, (rand() - 0.5) * 0.16);
    rockInst.setColorAt(placedRocks, tint);

    if (dist < PLAY_RADIUS - 4) {
      obstacles.push({ x: rx, z: rz, radius: Math.max(sx, sz) * 1.25 });
    }
    placedRocks++;
  }
  rockInst.count = placedRocks;
  rockInst.instanceMatrix.needsUpdate = true;
  if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
  rockInst.computeBoundingSphere();
  group.add(rockInst);
  disposables.push(rockGeo, rockMat);

  // Instanced organic trees with furrowed bark & lush painted leaf canopies
  const barkPbr = createBarkPBR(theme.treeTrunk, maxAnisotropy);
  const foliagePbr = createFoliagePBR(theme.treeFoliage, theme.index, maxAnisotropy);
  disposables.push(barkPbr, foliagePbr);

  const treeCount = 128;
  const trunkGeo = new THREE.CylinderGeometry(0.36, 0.56, 6.4, 14);
  trunkGeo.translate(0, 3.2, 0);
  const trunkMat = new THREE.MeshStandardMaterial({
    map: barkPbr.map,
    bumpMap: barkPbr.bumpMap,
    bumpScale: 0.26,
    flatShading: false,
    roughness: 0.95,
    metalness: 0.0,
  });
  const canopyGeo =
    theme.index === 0
      ? new THREE.SphereGeometry(3.2, 20, 16)
      : theme.index === 1
      ? new THREE.SphereGeometry(2.6, 18, 14)
      : new THREE.ConeGeometry(2.9, 6.8, 18);
  if (theme.index === 0 || theme.index === 1) {
    canopyGeo.scale(1.08, 0.84, 1.08);
  }
  canopyGeo.translate(0, 6.2, 0);
  const canopyMat = new THREE.MeshStandardMaterial({
    map: foliagePbr.map,
    bumpMap: foliagePbr.bumpMap,
    bumpScale: 0.18,
    flatShading: false,
    roughness: 0.86,
    metalness: 0.02,
  });

  const capCrownGeo =
    theme.index === 0
      ? new THREE.SphereGeometry(2.2, 18, 14)
      : new THREE.ConeGeometry(1.9, 4.2, 16);
  if (theme.index === 0) {
    capCrownGeo.scale(1.05, 0.88, 1.05);
  }
  capCrownGeo.translate(0, 8.6, 0);

  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
  const canopyInst = new THREE.InstancedMesh(canopyGeo, canopyMat, treeCount);
  const crownInst = new THREE.InstancedMesh(capCrownGeo, canopyMat, treeCount);
  trunkInst.castShadow = allowShadows;
  canopyInst.castShadow = allowShadows;
  canopyInst.receiveShadow = allowShadows;
  crownInst.castShadow = allowShadows;

  let placedTrees = 0;
  for (let i = 0; i < treeCount * 2 && placedTrees < treeCount; i++) {
    const a = rand() * Math.PI * 2;
    const dist = 17 + rand() * (PLAY_RADIUS - 15);
    const tx = Math.cos(a) * dist;
    const tz = Math.sin(a) * dist;
    if (Math.hypot(tx - tpX, tz - tpZ) < 15) continue;
    if (obstacles.some((o) => Math.hypot(o.x - tx, o.z - tz) < o.radius + 2.8)) continue;

    const scale = 0.85 + rand() * 0.85;
    const ty = groundHeightAt(tx, rzOrZ(tz), theme.index) - 0.18;
    dummy.position.set(tx, ty, tz);
    dummy.rotation.set((rand() - 0.5) * 0.08, rand() * Math.PI * 2, (rand() - 0.5) * 0.08);
    dummy.scale.set(scale, scale * (0.9 + rand() * 0.35), scale);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(placedTrees, dummy.matrix);
    canopyInst.setMatrixAt(placedTrees, dummy.matrix);
    crownInst.setMatrixAt(placedTrees, dummy.matrix);

    tint.setHex(theme.treeFoliage).offsetHSL((rand() - 0.5) * 0.05, 0.04, (rand() - 0.5) * 0.14);
    canopyInst.setColorAt(placedTrees, tint);
    tint.offsetHSL(0, 0, 0.08);
    crownInst.setColorAt(placedTrees, tint);

    obstacles.push({ x: tx, z: tz, radius: 0.78 * scale });
    placedTrees++;
  }
  trunkInst.count = placedTrees;
  canopyInst.count = placedTrees;
  crownInst.count = placedTrees;
  trunkInst.instanceMatrix.needsUpdate = true;
  canopyInst.instanceMatrix.needsUpdate = true;
  crownInst.instanceMatrix.needsUpdate = true;
  if (canopyInst.instanceColor) canopyInst.instanceColor.needsUpdate = true;
  if (crownInst.instanceColor) crownInst.instanceColor.needsUpdate = true;
  trunkInst.computeBoundingSphere();
  canopyInst.computeBoundingSphere();
  crownInst.computeBoundingSphere();
  group.add(trunkInst, canopyInst, crownInst);
  disposables.push(trunkGeo, trunkMat, canopyGeo, capCrownGeo, canopyMat);

  // Dense ground grass tufts / alien crystal blades (320 instances!)
  const tuftCount = 760;
  const tuftGeo =
    theme.index === 2
      ? new THREE.OctahedronGeometry(0.28, 0)
      : new THREE.ConeGeometry(0.24, 1.05, 5);
  tuftGeo.translate(0, 0.45, 0);
  const tuftMat = new THREE.MeshStandardMaterial({
    color: theme.index === 2 ? 0xbae6fd : theme.groundAccent,
    emissive: theme.index === 2 ? 0x0ea5e9 : 0x000000,
    emissiveIntensity: theme.index === 2 ? 0.5 : 0,
    flatShading: false,
    roughness: theme.index === 2 ? 0.22 : 0.82,
    metalness: theme.index === 2 ? 0.28 : 0.0,
  });
  const tuftInst = new THREE.InstancedMesh(tuftGeo, tuftMat, tuftCount);
  for (let i = 0; i < tuftCount; i++) {
    const a = rand() * Math.PI * 2;
    const dist = 6.5 + Math.pow(rand(), 0.7) * (PLAY_RADIUS - 6);
    const gx = Math.cos(a) * dist;
    const gz = Math.sin(a) * dist;
    const gy = groundHeightAt(gx, gz, theme.index) - 0.05;
    const sc = 0.65 + rand() * 0.9;
    dummy.position.set(gx, gy, gz);
    dummy.rotation.set((rand() - 0.5) * 0.25, rand() * Math.PI * 2, (rand() - 0.5) * 0.25);
    dummy.scale.set(sc * 1.1, sc * (0.8 + rand() * 0.8), sc * 1.1);
    dummy.updateMatrix();
    tuftInst.setMatrixAt(i, dummy.matrix);

    tint.set(theme.index === 2 ? 0xbae6fd : theme.groundAccent).offsetHSL(
      (rand() - 0.5) * 0.05,
      0.04,
      (rand() - 0.5) * 0.16
    );
    tuftInst.setColorAt(i, tint);
  }
  tuftInst.instanceMatrix.needsUpdate = true;
  if (tuftInst.instanceColor) tuftInst.instanceColor.needsUpdate = true;
  tuftInst.computeBoundingSphere();
  group.add(tuftInst);
  disposables.push(tuftGeo, tuftMat);

  // Monumental ancient mossy stone arches (iconic RoR2 framing silhouettes)
  const archGeo = new THREE.TorusGeometry(13.5, 1.5, 18, 40, Math.PI);
  const archMat = new THREE.MeshStandardMaterial({
    map: rockPbr.map,
    bumpMap: rockPbr.bumpMap,
    bumpScale: 0.3,
    roughnessMap: rockPbr.roughnessMap,
    flatShading: false,
    roughness: 0.92,
    metalness: 0.04,
  });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.5;
    const dist = 84 + (i % 2) * 44;
    const ax = Math.cos(a) * dist;
    const az = Math.sin(a) * dist;
    const arch = new THREE.Mesh(archGeo, archMat);
    arch.position.set(ax, groundHeightAt(ax, az, theme.index) - 1.2, az);
    arch.rotation.y = a + Math.PI / 2;
    arch.rotation.z = (rand() - 0.5) * 0.2;
    const archScale = 1.15 + (i % 2) * 0.35;
    arch.scale.setScalar(archScale);
    arch.castShadow = allowShadows;
    arch.receiveShadow = allowShadows;
    group.add(arch);
  }
  disposables.push(archGeo, archMat);

  // Glowing ambient alien spores / pollen / snow motes floating in air
  const moteCount = 360;
  const motePositions = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    const a = rand() * Math.PI * 2;
    const dist = rand() * PLAY_RADIUS * 0.9;
    const mx = Math.cos(a) * dist;
    const mz = Math.sin(a) * dist;
    motePositions[i * 3] = mx;
    motePositions[i * 3 + 1] = groundHeightAt(mx, mz, theme.index) + 1.2 + rand() * 14;
    motePositions[i * 3 + 2] = mz;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
  const glowTex = createSoftGlowTexture();
  const moteMat = new THREE.PointsMaterial({
    color: theme.index === 0 ? 0xd9f99d : theme.index === 1 ? 0xfed7aa : 0xe0f2fe,
    map: glowTex,
    size: theme.index === 2 ? 0.55 : 0.48,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const motes = new THREE.Points(moteGeo, moteMat);
  group.add(motes);
  disposables.push(moteGeo, moteMat, glowTex);

  const updateAtmosphere = (elapsed: number, dt: number) => {
    cloudsGroup.rotation.y += dt * 0.012;
    coreOrbit.rotation.z += dt * 1.4;
    coreOrbit.rotation.y += dt * 0.8;
    const mp = moteGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < moteCount; i++) {
      const y = mp.getY(i) + Math.sin(elapsed * 0.9 + i * 0.4) * dt * 0.35;
      mp.setY(i, y);
    }
    mp.needsUpdate = true;
    motes.rotation.y += dt * 0.01;
  };

  return {
    group,
    teleporterPos,
    teleporterGroup,
    teleporterRing,
    teleporterCore,
    teleporterBeacon,
    obstacles,
    updateAtmosphere,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}

function rzOrZ(z: number): number {
  return z;
}
