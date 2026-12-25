import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { gameAudio } from './audio';
import {
  getDifficultyInfo,
  getItemDef,
  getStageTheme,
  getSurvivorDef,
  ITEMS,
  saveBestRecords,
} from './data';
import {
  CharacterRig,
  createChestMesh,
  createEnemyMesh,
  createItemOrb,
  createProjectileMesh,
  createSurvivorRig,
} from './models';
import {
  buildWorldEnvironment,
  createSkyTexture,
  groundHeightAt,
  PLAY_RADIUS,
  WorldPropsResult,
} from './terrain';
import {
  DamageNumberSnapshot,
  GameMode,
  GameSnapshot,
  ItemDef,
  ItemId,
  LevelUpChoice,
  PickupBanner,
  StageTheme,
  SurvivorId,
} from './types';

interface ActiveProjectile {
  mesh: THREE.Object3D;
  kind: 'banana' | 'pulse' | 'paper' | 'bolt' | 'flak' | 'arrow' | 'spore' | 'rocket' | 'enemy';
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  damage: number;
  isCrit: boolean;
  fromPlayer: boolean;
  radius: number;
  life: number;
  trailTimer: number;
  aoeRadius?: number;
  homing?: boolean;
  piercing?: boolean;
  returning?: boolean;
  hitIds: Set<number>;
  gravity?: number;
  spin?: boolean;
  chainOnHit?: boolean;
  color: number | string;
}

interface ActiveEnemy {
  id: number;
  kind: 'lemur' | 'wisp' | 'golem' | 'boss';
  group: THREE.Group;
  pos: THREE.Vector3;
  velY: number;
  hp: number;
  maxHp: number;
  damage: number;
  speed: number;
  radius: number;
  height: number;
  goldValue: number;
  xpValue: number;
  attackTimer: number;
  hitFlash: number;
  animPhase: number;
  spawnAnim: number;
}

interface ActiveChest {
  id: number;
  group: THREE.Group;
  lid: THREE.Object3D;
  glow: THREE.Mesh;
  pos: THREE.Vector3;
  cost: number;
  opened: boolean;
  openAnim: number;
}

interface ActivePickup {
  id: number;
  item: ItemDef;
  group: THREE.Group;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  age: number;
}

interface ActiveParticle {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  scale: number;
}

interface FloatingDmg {
  id: number;
  worldPos: THREE.Vector3;
  amount: number;
  isCrit: boolean;
  isHeal?: boolean;
  isPlayerHit?: boolean;
  age: number;
  maxAge: number;
}

// Module-level reusable math objects (zero GC in loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _proj = new THREE.Vector3();
const _sharedParticleGeo = new THREE.OctahedronGeometry(0.22, 0);
const _sharedRingGeo = new THREE.TorusGeometry(1.0, 0.08, 8, 28);
_sharedRingGeo.rotateX(Math.PI / 2);
const _trailMatCache = new Map<string, THREE.MeshBasicMaterial>();
function getTrailMat(color: number | string): THREE.MeshBasicMaterial {
  const key = String(color);
  let m = _trailMatCache.get(key);
  if (!m) {
    m = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.85,
    });
    _trailMatCache.set(key, m);
  }
  return m;
}

export class GameEngine {
  private container: HTMLElement;
  private onSnapshot: (snap: GameSnapshot) => void;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private maxAnisotropy: number;

  private keyLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private rimLight!: THREE.DirectionalLight;
  private world: WorldPropsResult | null = null;
  private skyTexture: THREE.CanvasTexture | null = null;

  private mode: GameMode = 'select';
  private survivorId: SurvivorId = 'monkey';
  private playerRig: CharacterRig | null = null;

  // Player state
  private playerPos = new THREE.Vector3(0, 0, 0);
  private playerVel = new THREE.Vector3(0, 0, 0);
  private playerYaw = 0;
  private camYaw = Math.PI;
  private camPitch = 0.24;
  private grounded = true;
  private jumpsUsed = 0;
  private invulnTimer = 0;
  private attackAnimTimer = 0;
  private muzzleFlashTimer = 0;
  private recoilAmount = 0;
  private playerSquashY = 1;
  private playerSquashVel = 0;
  private playerLeanX = 0;
  private playerLeanZ = 0;
  private walkCycle = 0;
  private isSliding = false;
  private slideDir = new THREE.Vector3(0, 0, -1);
  private slideTimer = 0;
  private slideCooldown = 0;
  private slideDustTimer = 0;
  private slideBlend = 0;
  private camFov = 60;
  private hitFlash = 0;
  private shakeIntensity = 0;

  private hp = 185;
  private maxHp = 185;
  private level = 1;
  private xp = 0;
  private xpToNext = 65;
  private gold = 30;
  private kills = 0;
  private stage = 1;
  private theme: StageTheme = getStageTheme(1);
  private elapsedTime = 0;
  private items: Partial<Record<ItemId, number>> = {};

  private cooldowns = { primary: 0, secondary: 0, utility: 0, special: 0 };
  private burstQueue: Array<{ timer: number; fn: () => void }> = [];

  // Entities
  private nextId = 1;
  private enemies: ActiveEnemy[] = [];
  private projectiles: ActiveProjectile[] = [];
  private chests: ActiveChest[] = [];
  private pickups: ActivePickup[] = [];
  private particles: ActiveParticle[] = [];
  private shockwaves: Array<{ mesh: THREE.Mesh; life: number; maxLife: number; targetRadius: number }> = [];
  private lightningLines: Array<{ line: THREE.Line; life: number }> = [];
  private damageNumbers: FloatingDmg[] = [];
  private spawnTimer = 1.8;

  // Teleporter state
  private tpState: 'idle' | 'charging' | 'ready' = 'idle';
  private tpProgress = 0;
  private bossRef: ActiveEnemy | null = null;

  // UI feedback
  private pickupBanner: PickupBanner | null = null;
  private pickupBannerTimer = 0;
  private levelUpChoices: LevelUpChoice[] = [];
  private pendingLevelUps = 0;
  private pointerLocked = false;
  private draggingLook = false;
  private lastPointerX = 0;
  private lastPointerY = 0;

  // Input state
  private keys = new Set<string>();
  private mouseDownLeft = false;
  private mouseDownRight = false;

  // Loop
  private frameId = 0;
  private disposed = false;
  private lastTime = 0;
  private snapshotTimer = 0;
  private previewAngle = 0.45;
  private width = 1280;
  private height = 720;

  constructor(container: HTMLElement, onSnapshot: (snap: GameSnapshot) => void) {
    this.container = container;
    this.onSnapshot = onSnapshot;

    this.isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.maxAnisotropy = this.renderer.capabilities.getMaxAnisotropy();

    this.width = container.clientWidth || window.innerWidth;
    this.height = container.clientHeight || window.innerHeight;
    this.renderer.setSize(this.width, this.height);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();

    // Studio environment map on every device
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(60, this.width / this.height, 0.25, 720);

    this.setupLights();
    this.loadStage(1, true);
    this.setSurvivor(this.survivorId);
    this.bindEvents();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.lastTime = performance.now();
    this.emitSnapshot();
    this.tick();
  }

  private setupLights() {
    this.hemiLight = new THREE.HemisphereLight(0x99d1ff, 0x3d5c3a, 0.95);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfff1d6, 2.35);
    this.keyLight.position.set(42, 68, 36);
    this.keyLight.castShadow = !this.isSoftwareGl;
    if (!this.isSoftwareGl) {
      this.keyLight.shadow.mapSize.set(2048, 2048);
      this.keyLight.shadow.camera.near = 10;
      this.keyLight.shadow.camera.far = 175;
      const d = 62;
      this.keyLight.shadow.camera.left = -d;
      this.keyLight.shadow.camera.right = d;
      this.keyLight.shadow.camera.top = d;
      this.keyLight.shadow.camera.bottom = -d;
      this.keyLight.shadow.bias = -0.0005;
      this.keyLight.shadow.normalBias = 0.03;
      this.keyLight.shadow.radius = 3;
    }
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    this.rimLight = new THREE.DirectionalLight(0xbae6fd, 0.85);
    this.rimLight.position.set(-40, 32, -45);
    this.scene.add(this.rimLight);
  }

  private clearDynamicEntities() {
    for (const e of this.enemies) this.scene.remove(e.group);
    this.enemies = [];
    for (const p of this.projectiles) this.scene.remove(p.mesh);
    this.projectiles = [];
    for (const c of this.chests) this.scene.remove(c.group);
    this.chests = [];
    for (const pk of this.pickups) this.scene.remove(pk.group);
    this.pickups = [];
    for (const pt of this.particles) this.scene.remove(pt.mesh);
    this.particles = [];
    for (const sw of this.shockwaves) {
      this.scene.remove(sw.mesh);
      (sw.mesh.material as THREE.Material).dispose();
    }
    this.shockwaves = [];
    for (const l of this.lightningLines) {
      this.scene.remove(l.line);
      l.line.geometry.dispose();
    }
    this.lightningLines = [];
    this.damageNumbers = [];
    this.burstQueue = [];
    this.bossRef = null;
  }

  private loadStage(stageNumber: number, isPreview = false) {
    this.clearDynamicEntities();
    if (this.world) {
      this.scene.remove(this.world.group);
      this.world.dispose();
    }
    if (this.skyTexture) {
      this.skyTexture.dispose();
    }

    this.stage = stageNumber;
    this.theme = getStageTheme(stageNumber);
    this.skyTexture = createSkyTexture(this.theme);
    this.scene.background = this.skyTexture;
    this.scene.fog = new THREE.FogExp2(this.theme.fogColor, this.theme.fogDensity);

    this.keyLight.color.setHex(this.theme.keyLightColor);
    this.keyLight.intensity = this.theme.keyLightIntensity;
    this.hemiLight.color.setHex(this.theme.hemiSky);
    this.hemiLight.groundColor.setHex(this.theme.hemiGround);

    this.world = buildWorldEnvironment(
      this.theme,
      stageNumber,
      this.maxAnisotropy,
      !this.isSoftwareGl
    );
    this.scene.add(this.world.group);

    this.tpState = 'idle';
    this.tpProgress = 0;

    // Ground player cleanly at spawn clearing
    this.playerPos.set(0, groundHeightAt(0, 0, this.theme.index), 0);
    this.playerVel.set(0, 0, 0);
    this.grounded = true;
    this.jumpsUsed = 0;
    if (this.playerRig) {
      this.playerRig.group.position.copy(this.playerPos);
    }

    if (!isPreview) {
      this.spawnChests(24);
      // Immediate light starter pack so action starts fast
      this.spawnEnemy('lemur', 26);
      this.spawnEnemy('lemur', 32);
      this.spawnEnemy('wisp', 30);
      this.spawnTimer = 2.4;
    }
  }

  private spawnChests(count: number) {
    const baseCost = Math.round(25 * Math.pow(1.45, this.stage - 1));
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
      const dist = 18 + Math.random() * (PLAY_RADIUS - 32);
      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist;
      const y = groundHeightAt(x, z, this.theme.index);
      const built = createChestMesh();
      built.group.position.set(x, y, z);
      built.group.rotation.y = Math.random() * Math.PI * 2;
      this.scene.add(built.group);
      this.chests.push({
        id: this.nextId++,
        group: built.group,
        lid: built.lid,
        glow: built.glow,
        pos: new THREE.Vector3(x, y, z),
        cost: baseCost,
        opened: false,
        openAnim: 0,
      });
    }
  }

  public setSurvivor(id: SurvivorId) {
    this.survivorId = id;
    if (this.playerRig) {
      this.scene.remove(this.playerRig.group);
      this.playerRig.dispose();
    }
    this.playerRig = createSurvivorRig(id);
    this.playerRig.group.position.copy(this.playerPos);
    this.scene.add(this.playerRig.group);
    const def = getSurvivorDef(id);
    if (this.mode === 'select') {
      this.hp = def.maxHp;
      this.maxHp = def.maxHp;
    }
    this.emitSnapshot();
  }

  public startNewRun(id?: SurvivorId) {
    gameAudio.unlock();
    if (id) {
      this.setSurvivor(id);
    }
    const def = getSurvivorDef(this.survivorId);
    this.mode = 'playing';
    this.items = {};
    this.level = 1;
    this.xp = 0;
    this.xpToNext = 65;
    this.gold = 35;
    this.kills = 0;
    this.elapsedTime = 0;
    this.maxHp = def.maxHp;
    this.hp = def.maxHp;
    this.invulnTimer = 0;
    this.isSliding = false;
    this.slideTimer = 0;
    this.slideCooldown = 0;
    this.slideBlend = 0;
    this.camFov = 60;
    this.camera.fov = 60;
    this.camera.updateProjectionMatrix();
    this.hitFlash = 0;
    this.cooldowns = { primary: 0, secondary: 0, utility: 0, special: 0 };
    this.camYaw = Math.PI;
    this.camPitch = 0.25;
    this.pickupBanner = null;
    this.pickupBannerTimer = 0;
    this.levelUpChoices = [];
    this.pendingLevelUps = 0;
    this.loadStage(1, false);
    this.emitSnapshot();
  }

  public togglePause() {
    if (this.mode === 'playing') {
      this.mode = 'paused';
      this.mouseDownLeft = false;
      this.mouseDownRight = false;
      this.exitPointerLock();
    } else if (this.mode === 'paused') {
      this.mode = 'playing';
    }
    this.emitSnapshot();
  }

  public chooseLevelUp(choiceId: string) {
    if (this.mode !== 'levelup') return;
    const choice = this.levelUpChoices.find((c) => c.id === choiceId);
    if (!choice) return;

    const addCount = choice.rarity === 'BONK' ? 2 : 1;
    this.items[choice.itemId] = (this.items[choice.itemId] || 0) + addCount;
    if (choice.itemId === 'drink') {
      this.maxHp = this.getMaxHp();
      this.hp = Math.min(this.maxHp, this.hp + 35 * addCount);
    }
    const def = getItemDef(choice.itemId);
    this.pickupBanner = {
      id: this.nextId++,
      name: choice.rarity === 'BONK' ? `BONK! ${def.name}` : def.name,
      effect: addCount > 1 ? `${def.shortEffect} (x${addCount})` : def.shortEffect,
      color: def.color,
      count: this.items[choice.itemId] || 1,
    };
    this.pickupBannerTimer = 3.0;
    gameAudio.playPickup();
    this.spawnBurst(this.playerPos, def.color, 18, 11);

    this.levelUpChoices = [];
    if (this.pendingLevelUps > 0) {
      this.openNextLevelUp();
    } else {
      this.mode = 'playing';
    }
    this.emitSnapshot();
  }

  private openNextLevelUp() {
    if (this.pendingLevelUps <= 0) return;
    this.pendingLevelUps--;
    this.mode = 'levelup';
    this.mouseDownLeft = false;
    this.mouseDownRight = false;
    this.exitPointerLock();

    const pool = [...ITEMS];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const picks = pool.slice(0, 3);
    this.levelUpChoices = picks.map((item, idx) => {
      const roll = Math.random();
      const rarity: LevelUpChoice['rarity'] =
        roll > 0.84 ? 'BONK' : item.rarity === 'uncommon' || roll > 0.56 ? 'RARE' : 'COMMON';
      return {
        id: `lu_${this.level}_${idx}_${item.id}`,
        itemId: item.id,
        title: rarity === 'BONK' ? `${item.name} x2` : item.name,
        effect: rarity === 'BONK' ? `Double stack: ${item.shortEffect}` : item.shortEffect,
        rarity,
        color: rarity === 'BONK' ? '#facc15' : item.color,
        currentStacks: this.items[item.id] || 0,
      };
    });
  }

  public returnToSelect() {
    this.exitPointerLock();
    this.mode = 'select';
    this.mouseDownLeft = false;
    this.mouseDownRight = false;
    this.levelUpChoices = [];
    this.pendingLevelUps = 0;
    this.loadStage(1, true);
    this.setSurvivor(this.survivorId);
    this.emitSnapshot();
  }

  public toggleMute() {
    gameAudio.muted = !gameAudio.muted;
    this.emitSnapshot();
  }

  public requestPointerLock() {
    if (this.mode !== 'playing') return;
    try {
      this.renderer.domElement.requestPointerLock?.();
    } catch {
      // fallback drag-look stays active seamlessly
    }
  }

  private exitPointerLock() {
    try {
      if (document.pointerLockElement === this.renderer.domElement) {
        document.exitPointerLock?.();
      }
    } catch {
      // ignore
    }
  }

  private bindEvents() {
    const dom = this.renderer.domElement;

    const onResize = () => {
      if (this.disposed) return;
      this.width = this.container.clientWidth || window.innerWidth;
      this.height = this.container.clientHeight || window.innerHeight;
      this.camera.aspect = this.width / this.height;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(this.width, this.height);
    };
    window.addEventListener('resize', onResize);

    const onKeyDown = (e: KeyboardEvent) => {
      const code = e.code;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ControlLeft', 'ControlRight'].includes(code) && this.mode === 'playing') {
        e.preventDefault();
      }
      if (code === 'KeyM') {
        this.toggleMute();
        return;
      }
      if (this.mode === 'levelup') {
        if (code === 'Digit1' && this.levelUpChoices[0]) this.chooseLevelUp(this.levelUpChoices[0].id);
        if (code === 'Digit2' && this.levelUpChoices[1]) this.chooseLevelUp(this.levelUpChoices[1].id);
        if (code === 'Digit3' && this.levelUpChoices[2]) this.chooseLevelUp(this.levelUpChoices[2].id);
        return;
      }
      if (code === 'Escape' || code === 'KeyP') {
        if (this.mode === 'playing' || this.mode === 'paused') {
          this.togglePause();
        }
        return;
      }
      this.keys.add(code);
      if (this.mode !== 'playing') return;

      if (code === 'Space') this.tryJump();
      if (code === 'ControlLeft' || code === 'ControlRight') {
        if (!e.repeat) this.trySlide();
      }
      if (code === 'ShiftLeft' || code === 'ShiftRight') this.tryUtility();
      if (code === 'KeyR') this.trySpecial();
      if (code === 'KeyF') this.trySecondary();
      if (code === 'KeyE') this.tryInteract();
    };
    window.addEventListener('keydown', onKeyDown);

    const onKeyUp = (e: KeyboardEvent) => {
      this.keys.delete(e.code);
      if ((e.code === 'ControlLeft' || e.code === 'ControlRight') && this.isSliding) {
        this.isSliding = false;
      }
    };
    window.addEventListener('keyup', onKeyUp);

    const onPointerLockChange = () => {
      this.pointerLocked = document.pointerLockElement === dom;
      this.emitSnapshot();
    };
    document.addEventListener('pointerlockchange', onPointerLockChange);

    const onMouseDown = (e: MouseEvent) => {
      if (this.mode === 'select') {
        this.draggingLook = true;
        this.lastPointerX = e.clientX;
        return;
      }
      if (this.mode !== 'playing') return;
      gameAudio.unlock();
      if (!this.pointerLocked && e.button === 0) {
        this.requestPointerLock();
      }
      if (e.button === 0) this.mouseDownLeft = true;
      if (e.button === 2) {
        this.mouseDownRight = true;
        this.draggingLook = true;
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;
        this.trySecondary();
      }
    };
    dom.addEventListener('mousedown', onMouseDown);

    const onMouseUp = (e: MouseEvent) => {
      if (e.button === 0) this.mouseDownLeft = false;
      if (e.button === 2) this.mouseDownRight = false;
      this.draggingLook = false;
    };
    window.addEventListener('mouseup', onMouseUp);

    const onMouseMove = (e: MouseEvent) => {
      if (this.mode === 'select' && this.draggingLook) {
        const dx = e.clientX - this.lastPointerX;
        this.lastPointerX = e.clientX;
        this.previewAngle -= dx * 0.01;
        return;
      }
      if (this.mode !== 'playing') return;
      if (this.pointerLocked) {
        this.camYaw -= e.movementX * 0.0028;
        this.camPitch = THREE.MathUtils.clamp(this.camPitch + e.movementY * 0.0024, -0.22, 0.92);
      } else if (this.draggingLook) {
        const dx = e.clientX - this.lastPointerX;
        const dy = e.clientY - this.lastPointerY;
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;
        this.camYaw -= dx * 0.005;
        this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * 0.004, -0.22, 0.92);
      }
    };
    window.addEventListener('mousemove', onMouseMove);

    const onContextMenu = (e: MouseEvent) => e.preventDefault();
    dom.addEventListener('contextmenu', onContextMenu);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      cancelAnimationFrame(this.frameId);
      clearTimeout(this.frameId);
    };
    dom.addEventListener('webglcontextlost', onContextLost);

    this.unbindEvents = () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      dom.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('mousemove', onMouseMove);
      dom.removeEventListener('contextmenu', onContextMenu);
      dom.removeEventListener('webglcontextlost', onContextLost);
    };
  }

  private unbindEvents: () => void = () => {};

  // Derived stats incorporating items & level
  private getMaxHp(): number {
    const def = getSurvivorDef(this.survivorId);
    return Math.round(def.maxHp + (this.level - 1) * 18 + (this.items.drink || 0) * 35);
  }

  private getMoveSpeed(): number {
    const def = getSurvivorDef(this.survivorId);
    return def.speed * (1 + (this.items.hoof || 0) * 0.16);
  }

  private getDamageMult(): number {
    return 1 + (this.level - 1) * 0.14;
  }

  private getFireRateMult(): number {
    return 1 + (this.items.syringe || 0) * 0.18;
  }

  private getCritChance(): number {
    return Math.min(1, 0.06 + (this.items.glasses || 0) * 0.14);
  }

  private getArmor(): number {
    const def = getSurvivorDef(this.survivorId);
    return def.armor + (this.items.plate || 0) * 4;
  }

  private getMaxJumps(): number {
    return 1 + (this.items.feather || 0);
  }

  private getAimDirection(out: THREE.Vector3): THREE.Vector3 {
    out.set(0, 0, -1).applyEuler(new THREE.Euler(-this.camPitch * 0.55, this.camYaw, 0, 'YXZ')).normalize();
    // Gentle aim assist toward enemy near crosshair ray
    let bestScore = 0.945;
    let bestEnemy: ActiveEnemy | null = null;
    for (const e of this.enemies) {
      _v2.copy(e.pos).y += e.height * 0.55;
      _v2.sub(this.camera.position);
      const dist = _v2.length();
      if (dist > 78 || dist < 1) continue;
      _v2.divideScalar(dist);
      const dot = _v2.dot(out);
      if (dot > bestScore) {
        bestScore = dot;
        bestEnemy = e;
      }
    }
    if (bestEnemy) {
      _v2.copy(bestEnemy.pos).y += bestEnemy.height * 0.55;
      _v3.copy(this.playerPos).y += 1.5;
      out.subVectors(_v2, _v3).normalize();
    }
    return out;
  }

  private spawnProjectile(opts: {
    kind: 'banana' | 'pulse' | 'paper' | 'bolt' | 'flak' | 'arrow' | 'spore' | 'rocket' | 'enemy';
    color: number | string;
    origin: THREE.Vector3;
    dir: THREE.Vector3;
    speed: number;
    damage: number;
    fromPlayer: boolean;
    radius?: number;
    life?: number;
    aoeRadius?: number;
    homing?: boolean;
    piercing?: boolean;
    returning?: boolean;
    gravity?: number;
    spin?: boolean;
    chainOnHit?: boolean;
  }) {
    const isCrit = opts.fromPlayer && Math.random() < this.getCritChance();
    const dmg = Math.round(opts.damage * (isCrit ? 2 : 1));
    const mesh = createProjectileMesh(opts.kind, isCrit && opts.fromPlayer ? 0xfacc15 : opts.color);
    mesh.position.copy(opts.origin);
    mesh.lookAt(opts.origin.x + opts.dir.x, opts.origin.y + opts.dir.y, opts.origin.z + opts.dir.z);
    this.scene.add(mesh);

    this.projectiles.push({
      mesh,
      kind: opts.kind,
      pos: opts.origin.clone(),
      vel: opts.dir.clone().normalize().multiplyScalar(opts.speed),
      damage: dmg,
      isCrit,
      fromPlayer: opts.fromPlayer,
      radius: opts.radius ?? (opts.fromPlayer ? 0.8 : 0.7),
      life: opts.life ?? 2.6,
      trailTimer: 0,
      aoeRadius: opts.aoeRadius,
      homing: opts.homing,
      piercing: opts.piercing,
      returning: opts.returning,
      hitIds: new Set(),
      gravity: opts.gravity,
      spin: opts.spin,
      chainOnHit: opts.chainOnHit,
      color: isCrit && opts.fromPlayer ? 0xfacc15 : opts.color,
    });
  }

  private muzzleOrigin(): THREE.Vector3 {
    const def = getSurvivorDef(this.survivorId);
    const out = new THREE.Vector3(this.playerPos.x, this.playerPos.y + 1.55, this.playerPos.z);
    _forward.set(0, 0, -1).applyAxisAngle(THREE.Object3D.DEFAULT_UP, this.camYaw);
    out.addScaledVector(_forward, def.id === 'monkey' ? 1.55 : 0.95);
    return out;
  }

  private trySlide() {
    if (!this.grounded || this.isSliding || this.slideCooldown > 0) return;

    _forward.set(0, 0, -1).applyAxisAngle(THREE.Object3D.DEFAULT_UP, this.camYaw);
    _right.set(1, 0, 0).applyAxisAngle(THREE.Object3D.DEFAULT_UP, this.camYaw);
    this.slideDir.set(0, 0, 0);
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) this.slideDir.add(_forward);
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) this.slideDir.sub(_forward);
    if (this.keys.has('KeyD')) this.slideDir.add(_right);
    if (this.keys.has('KeyA')) this.slideDir.sub(_right);
    if (this.slideDir.lengthSq() < 0.01) {
      if (Math.hypot(this.playerVel.x, this.playerVel.z) > 2) {
        this.slideDir.set(this.playerVel.x, 0, this.playerVel.z);
      } else {
        this.slideDir.copy(_forward);
      }
    }
    this.slideDir.normalize();

    const boostSpeed = Math.max(
      this.getMoveSpeed() * 1.95,
      Math.hypot(this.playerVel.x, this.playerVel.z) * 1.25
    );
    this.playerVel.x = this.slideDir.x * boostSpeed;
    this.playerVel.z = this.slideDir.z * boostSpeed;

    this.isSliding = true;
    this.slideTimer = 1.05;
    this.slideCooldown = 0.42;
    this.slideDustTimer = 0;
    this.playerSquashY = 0.72;
    this.playerSquashVel = 0.4;
    this.shakeIntensity = Math.max(this.shakeIntensity, 0.14);
    gameAudio.playJump();
    const dustColor = this.theme.index === 1 ? 0xfcd34d : this.theme.index === 2 ? 0xe0f2fe : 0xbef264;
    this.spawnBurst(this.playerPos, dustColor, 9, 7.5);
  }

  private tryJump() {
    if (this.jumpsUsed >= this.getMaxJumps()) return;
    if (this.isSliding) {
      // Juicy slide-jump momentum boost!
      this.isSliding = false;
      this.playerVel.x *= 1.18;
      this.playerVel.z *= 1.18;
      this.playerVel.y = 16.0;
    } else {
      this.playerVel.y = this.jumpsUsed === 0 ? 15.2 : 13.8;
    }
    this.grounded = false;
    this.jumpsUsed++;
    // Snappy jump stretch impulse!
    this.playerSquashY = 1.28;
    this.playerSquashVel = 0.8;
    gameAudio.playJump();
    this.spawnBurst(this.playerPos, 0xe2e8f0, 6, 4.5);
  }

  private tryPrimary() {
    if (this.cooldowns.primary > 0) return;
    const def = getSurvivorDef(this.survivorId);
    this.cooldowns.primary = def.abilities.primary.cooldown / this.getFireRateMult();
    this.attackAnimTimer = 0.22;
    this.muzzleFlashTimer = 0.065;
    this.recoilAmount = Math.min(1.0, this.recoilAmount + 0.55);
    const baseDmg = def.damage * this.getDamageMult();
    const dir = this.getAimDirection(new THREE.Vector3());
    const origin = this.muzzleOrigin();

    switch (this.survivorId) {
      case 'monkey':
        gameAudio.playShoot('banana');
        this.spawnProjectile({
          kind: 'banana',
          color: 0xfacc15,
          origin,
          dir,
          speed: 44,
          damage: baseDmg,
          fromPlayer: true,
          radius: 1.0,
          spin: true,
          aoeRadius: 2.1,
        });
        break;
      case 'commander':
        gameAudio.playShoot('pulse');
        this.spawnProjectile({
          kind: 'pulse',
          color: 0xfb923c,
          origin,
          dir,
          speed: 62,
          damage: baseDmg,
          fromPlayer: true,
          radius: 0.72,
        });
        break;
      case 'flatjack':
        gameAudio.playShoot('paper');
        this.spawnProjectile({
          kind: 'paper',
          color: 0x22d3ee,
          origin,
          dir,
          speed: 52,
          damage: baseDmg,
          fromPlayer: true,
          radius: 0.9,
          spin: true,
        });
        break;
      case 'pyroclast':
        gameAudio.playShoot('bolt');
        this.spawnProjectile({
          kind: 'bolt',
          color: 0xf97316,
          origin,
          dir,
          speed: 42,
          damage: baseDmg,
          fromPlayer: true,
          radius: 0.95,
          aoeRadius: 4.0,
        });
        break;
      case 'volt9':
        gameAudio.playShoot('arc');
        this.spawnProjectile({
          kind: 'bolt',
          color: 0x38bdf8,
          origin,
          dir,
          speed: 58,
          damage: baseDmg,
          fromPlayer: true,
          radius: 0.85,
          chainOnHit: true,
        });
        break;
      case 'vesper':
        gameAudio.playShoot('arrow');
        this.spawnProjectile({
          kind: 'arrow',
          color: 0xc084fc,
          origin,
          dir,
          speed: 54,
          damage: baseDmg,
          fromPlayer: true,
          homing: true,
          radius: 0.85,
        });
        break;
      case 'brutex':
        gameAudio.playShoot('flak');
        for (let i = 0; i < 5; i++) {
          const spread = dir.clone();
          spread.x += (Math.random() - 0.5) * 0.19;
          spread.y += (Math.random() - 0.5) * 0.09;
          spread.z += (Math.random() - 0.5) * 0.19;
          spread.normalize();
          this.spawnProjectile({
            kind: 'flak',
            color: 0xfbbf24,
            origin,
            dir: spread,
            speed: 50,
            damage: baseDmg,
            fromPlayer: true,
            life: 0.85,
          });
        }
        break;
      case 'myco':
        gameAudio.playShoot('spore');
        this.spawnProjectile({
          kind: 'spore',
          color: 0x34d399,
          origin,
          dir,
          speed: 46,
          damage: baseDmg,
          fromPlayer: true,
          aoeRadius: 2.2,
        });
        break;
    }
  }

  private trySecondary() {
    if (this.cooldowns.secondary > 0) return;
    const def = getSurvivorDef(this.survivorId);
    this.cooldowns.secondary = def.abilities.secondary.cooldown;
    this.attackAnimTimer = 0.28;
    this.muzzleFlashTimer = 0.095;
    this.recoilAmount = 1.0;
    this.playerSquashY = 0.88;
    const baseDmg = def.damage * this.getDamageMult();
    const dir = this.getAimDirection(new THREE.Vector3());
    const origin = this.muzzleOrigin();

    if (this.survivorId === 'monkey') {
      gameAudio.playExplosion();
      const lob = dir.clone();
      lob.y = Math.max(0.24, lob.y + 0.25);
      lob.normalize();
      this.spawnProjectile({
        kind: 'banana',
        color: 0xfacc15,
        origin,
        dir: lob,
        speed: 32,
        damage: baseDmg * 3.2,
        fromPlayer: true,
        gravity: 22,
        aoeRadius: 7.5,
        radius: 1.2,
        spin: true,
        life: 3.5,
      });
    } else if (this.survivorId === 'flatjack') {
      gameAudio.playShoot('paper');
      this.spawnProjectile({
        kind: 'paper',
        color: 0xf472b6,
        origin,
        dir,
        speed: 42,
        damage: baseDmg * 2.1,
        fromPlayer: true,
        piercing: true,
        returning: true,
        spin: true,
        radius: 1.35,
        life: 2.2,
      });
    } else if (this.survivorId === 'commander' || this.survivorId === 'volt9') {
      gameAudio.playShoot('arc');
      this.spawnProjectile({
        kind: 'bolt',
        color: 0x38bdf8,
        origin,
        dir,
        speed: 78,
        damage: baseDmg * 2.8,
        fromPlayer: true,
        piercing: true,
        radius: 1.2,
        chainOnHit: this.survivorId === 'volt9',
      });
    } else if (this.survivorId === 'vesper') {
      gameAudio.playShoot('arrow');
      for (let i = -1; i <= 1; i++) {
        const d = dir.clone().applyAxisAngle(THREE.Object3D.DEFAULT_UP, i * 0.14);
        this.spawnProjectile({
          kind: 'arrow',
          color: 0xe879f9,
          origin,
          dir: d,
          speed: 56,
          damage: baseDmg * 1.6,
          fromPlayer: true,
          homing: true,
        });
      }
    } else {
      gameAudio.playExplosion();
      this.spawnProjectile({
        kind: 'rocket',
        color: def.abilities.secondary.color,
        origin,
        dir,
        speed: 38,
        damage: baseDmg * 3.0,
        fromPlayer: true,
        aoeRadius: 6.5,
        radius: 1.0,
      });
    }
  }

  private tryUtility() {
    if (this.cooldowns.utility > 0) return;
    const def = getSurvivorDef(this.survivorId);
    this.cooldowns.utility = def.abilities.utility.cooldown;
    this.invulnTimer = Math.max(this.invulnTimer, 0.45);
    this.playerSquashY = 0.78;
    this.playerSquashVel = 2.6;
    gameAudio.playJump();

    const moveDir = new THREE.Vector3();
    _forward.set(0, 0, -1).applyAxisAngle(THREE.Object3D.DEFAULT_UP, this.camYaw);
    _right.set(1, 0, 0).applyAxisAngle(THREE.Object3D.DEFAULT_UP, this.camYaw);
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveDir.add(_forward);
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveDir.sub(_forward);
    if (this.keys.has('KeyD')) moveDir.add(_right);
    if (this.keys.has('KeyA')) moveDir.sub(_right);
    if (moveDir.lengthSq() < 0.01) moveDir.copy(_forward);
    moveDir.normalize();

    const boost = this.survivorId === 'monkey' ? 32 : this.survivorId === 'flatjack' ? 38 : 34;
    this.playerVel.x = moveDir.x * boost;
    this.playerVel.z = moveDir.z * boost;
    if (this.survivorId === 'monkey' || this.survivorId === 'myco') {
      this.playerVel.y = 14.5;
      this.grounded = false;
    }
    this.spawnBurst(this.playerPos, def.accentColor, 12, 8);
  }

  private trySpecial() {
    if (this.cooldowns.special > 0) return;
    const def = getSurvivorDef(this.survivorId);
    this.cooldowns.special = def.abilities.special.cooldown;
    this.attackAnimTimer = 0.5;
    const baseDmg = def.damage * this.getDamageMult();

    if (this.survivorId === 'monkey') {
      // Peel Barrage: 8 homing bananas
      for (let i = 0; i < 8; i++) {
        this.burstQueue.push({
          timer: i * 0.075,
          fn: () => {
            gameAudio.playShoot('banana');
            const dir = this.getAimDirection(new THREE.Vector3());
            dir.x += (Math.random() - 0.5) * 0.5;
            dir.y += 0.28 + Math.random() * 0.2;
            dir.z += (Math.random() - 0.5) * 0.5;
            dir.normalize();
            this.spawnProjectile({
              kind: 'banana',
              color: 0xfacc15,
              origin: this.muzzleOrigin(),
              dir,
              speed: 36,
              damage: baseDmg * 1.45,
              fromPlayer: true,
              homing: true,
              aoeRadius: 3.2,
              spin: true,
            });
          },
        });
      }
    } else if (this.survivorId === 'commander') {
      // 10-round rapid volley
      for (let i = 0; i < 10; i++) {
        this.burstQueue.push({
          timer: i * 0.06,
          fn: () => {
            gameAudio.playShoot('pulse');
            const dir = this.getAimDirection(new THREE.Vector3());
            dir.x += (Math.random() - 0.5) * 0.06;
            dir.y += (Math.random() - 0.5) * 0.04;
            dir.normalize();
            this.spawnProjectile({
              kind: 'pulse',
              color: 0xf97316,
              origin: this.muzzleOrigin(),
              dir,
              speed: 68,
              damage: baseDmg * 1.25,
              fromPlayer: true,
            });
          },
        });
      }
    } else if (this.survivorId === 'flatjack') {
      // Radial Sticker Storm: 12 crisp 2D stars!
      gameAudio.playShoot('paper');
      const origin = this.muzzleOrigin();
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const dir = new THREE.Vector3(Math.cos(a), 0.04, Math.sin(a));
        this.spawnProjectile({
          kind: 'paper',
          color: i % 2 === 0 ? 0x22d3ee : 0xf472b6,
          origin,
          dir,
          speed: 38,
          damage: baseDmg * 2.1,
          fromPlayer: true,
          piercing: true,
          spin: true,
          radius: 1.35,
          life: 1.8,
        });
      }
      this.spawnBurst(origin, '#22d3ee', 16, 10);
    } else if (this.survivorId === 'volt9') {
      gameAudio.playExplosion();
      this.applyAoE(this.playerPos, 16, baseDmg * 4.2, true, 0x38bdf8);
    } else if (this.survivorId === 'myco') {
      gameAudio.playLevelUp();
      const healAmt = Math.round(this.maxHp * 0.25);
      this.hp = Math.min(this.maxHp, this.hp + healAmt);
      this.pushDamageNumber(this.playerPos, healAmt, false, true, false);
      this.applyAoE(this.playerPos, 15, baseDmg * 3.6, true, 0x34d399);
    } else {
      for (let i = 0; i < 6; i++) {
        this.burstQueue.push({
          timer: i * 0.09,
          fn: () => {
            gameAudio.playExplosion();
            const dir = this.getAimDirection(new THREE.Vector3());
            dir.x += (Math.random() - 0.5) * 0.24;
            dir.y += (Math.random() - 0.5) * 0.14;
            dir.normalize();
            this.spawnProjectile({
              kind: 'rocket',
              color: def.accentColor,
              origin: this.muzzleOrigin(),
              dir,
              speed: 44,
              damage: baseDmg * 2.0,
              fromPlayer: true,
              homing: true,
              aoeRadius: 4.5,
            });
          },
        });
      }
    }
  }

  private tryInteract() {
    // 1. Check nearby chests
    for (const chest of this.chests) {
      if (chest.opened) continue;
      if (this.playerPos.distanceTo(chest.pos) < 5.2) {
        if (this.gold >= chest.cost) {
          this.gold -= chest.cost;
          chest.opened = true;
          (chest.glow.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.15;
          gameAudio.playPickup();
          const chosen = ITEMS[Math.floor(Math.random() * ITEMS.length)];
          const orbGroup = createItemOrb(chosen);
          const startPos = chest.pos.clone();
          startPos.y += 1.4;
          orbGroup.position.copy(startPos);
          this.scene.add(orbGroup);
          const randAngle = Math.random() * Math.PI * 2;
          this.pickups.push({
            id: this.nextId++,
            item: chosen,
            group: orbGroup,
            pos: startPos,
            vel: new THREE.Vector3(Math.cos(randAngle) * 4.5, 9.5, Math.sin(randAngle) * 4.5),
            age: 0,
          });
          this.spawnBurst(chest.pos, 0x38bdf8, 14, 9);
        }
        return;
      }
    }

    // 2. Check Teleporter
    if (this.world && this.playerPos.distanceTo(this.world.teleporterPos) < 9.5) {
      if (this.tpState === 'idle') {
        this.tpState = 'charging';
        this.tpProgress = 0;
        gameAudio.playTeleporterHorn();
        this.shakeIntensity = 0.45;
        this.spawnEnemy('boss', 22);
        this.spawnEnemy('lemur', 18);
        this.spawnEnemy('wisp', 24);
        this.emitSnapshot();
      } else if (this.tpState === 'ready' && !this.bossRef) {
        // Advance to next stage!
        gameAudio.playLevelUp();
        this.hp = this.getMaxHp();
        this.loadStage(this.stage + 1, false);
        this.emitSnapshot();
      }
    }
  }

  private spawnEnemy(kind: ActiveEnemy['kind'], minDist = 28) {
    const diff = getDifficultyInfo(this.elapsedTime, this.stage);
    const angle = Math.random() * Math.PI * 2;
    const dist = minDist + Math.random() * 18;
    const x = THREE.MathUtils.clamp(this.playerPos.x + Math.cos(angle) * dist, -PLAY_RADIUS + 4, PLAY_RADIUS - 4);
    const z = THREE.MathUtils.clamp(this.playerPos.z + Math.sin(angle) * dist, -PLAY_RADIUS + 4, PLAY_RADIUS - 4);
    const y = groundHeightAt(x, z, this.theme.index);

    const group = createEnemyMesh(kind, this.theme.accentGlow);
    group.position.set(x, y, z);
    this.scene.add(group);

    const baseStats = {
      lemur: { hp: 52, dmg: 9, speed: 6.4, radius: 1.0, height: 1.8, gold: 10, xp: 18 },
      wisp: { hp: 38, dmg: 11, speed: 5.5, radius: 1.0, height: 3.0, gold: 12, xp: 20 },
      golem: { hp: 165, dmg: 18, speed: 4.1, radius: 1.9, height: 3.6, gold: 24, xp: 40 },
      boss: { hp: 780, dmg: 22, speed: 4.4, radius: 3.1, height: 6.5, gold: 85, xp: 140 },
    }[kind];

    const enemy: ActiveEnemy = {
      id: this.nextId++,
      kind,
      group,
      pos: new THREE.Vector3(x, y, z),
      velY: 0,
      hp: Math.round(baseStats.hp * diff.scale),
      maxHp: Math.round(baseStats.hp * diff.scale),
      damage: Math.round(baseStats.dmg * (1 + (diff.scale - 1) * 0.55)),
      speed: baseStats.speed,
      radius: baseStats.radius,
      height: baseStats.height,
      goldValue: Math.round(baseStats.gold * (1 + (this.stage - 1) * 0.35)),
      xpValue: baseStats.xp,
      attackTimer: 1.2 + Math.random() * 1.4,
      hitFlash: 0,
      animPhase: Math.random() * Math.PI * 2,
      spawnAnim: 0,
    };
    group.scale.setScalar(0.05);
    this.enemies.push(enemy);
    if (kind === 'boss') {
      this.bossRef = enemy;
    }
  }

  private damageEnemy(enemy: ActiveEnemy, amount: number, isCrit: boolean, triggerProcs = true) {
    if (enemy.hp <= 0) return;
    enemy.hp -= amount;
    enemy.hitFlash = 0.14;
    gameAudio.playHit(isCrit);
    this.pushDamageNumber(
      _v1.set(enemy.pos.x, enemy.pos.y + enemy.height + 0.4, enemy.pos.z),
      amount,
      isCrit,
      false,
      false
    );

    if (triggerProcs) {
      // Micro Missile proc
      const missiles = this.items.missile || 0;
      if (missiles > 0 && Math.random() < 0.2) {
        const origin = this.playerPos.clone();
        origin.y += 2.3;
        this.spawnProjectile({
          kind: 'rocket',
          color: 0xf97316,
          origin,
          dir: new THREE.Vector3(0, 1, 0),
          speed: 36,
          damage: amount * (1.2 + missiles * 0.6),
          fromPlayer: true,
          homing: true,
          aoeRadius: 3.0,
        });
      }
      // Arc Coil chain lightning proc
      const coils = this.items.ukulele || 0;
      if (coils > 0 && Math.random() < 0.22) {
        this.triggerChainLightning(enemy, amount * (0.65 + coils * 0.2));
      }
    }

    if (enemy.hp <= 0) {
      this.killEnemy(enemy);
    }
  }

  private triggerChainLightning(source: ActiveEnemy, dmg: number) {
    const start = source.pos.clone();
    start.y += source.height * 0.6;
    let count = 0;
    for (const other of this.enemies) {
      if (other.id === source.id || other.hp <= 0) continue;
      if (other.pos.distanceTo(source.pos) < 16 && count < 3) {
        const end = other.pos.clone();
        end.y += other.height * 0.6;
        const geo = new THREE.BufferGeometry().setFromPoints([start, end]);
        const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0x60a5fa }));
        this.scene.add(line);
        this.lightningLines.push({ line, life: 0.16 });
        this.damageEnemy(other, Math.round(dmg), false, false);
        count++;
      }
    }
  }

  private killEnemy(enemy: ActiveEnemy) {
    this.kills++;
    this.gold += enemy.goldValue;
    this.xp += enemy.xpValue;
    this.spawnBurst(enemy.pos, enemy.kind === 'boss' ? this.theme.accentGlow : 0xf97316, enemy.kind === 'boss' ? 32 : 12, enemy.kind === 'boss' ? 16 : 9);
    if (enemy.kind === 'boss') {
      gameAudio.playExplosion();
      this.shakeIntensity = 0.6;
      this.bossRef = null;
    }

    // Pyro Canister on-kill explosion
    const gas = this.items.gasoline || 0;
    if (gas > 0) {
      this.applyAoE(enemy.pos, 7 + gas * 2, Math.round(28 * gas * this.getDamageMult()), false, 0xfb923c);
    }

    // Level up check — queues Megabonk 3-card upgrade picker!
    let leveled = false;
    while (this.xp >= this.xpToNext) {
      this.xp -= this.xpToNext;
      this.level++;
      this.xpToNext = Math.round(this.xpToNext * 1.32);
      const newMax = this.getMaxHp();
      this.hp = Math.min(newMax, this.hp + Math.round(newMax * 0.35));
      this.maxHp = newMax;
      this.pendingLevelUps++;
      leveled = true;
      gameAudio.playLevelUp();
      this.spawnBurst(this.playerPos, 0xfacc15, 22, 12);
    }

    this.scene.remove(enemy.group);
    const idx = this.enemies.indexOf(enemy);
    if (idx >= 0) this.enemies.splice(idx, 1);

    if (leveled && this.mode === 'playing') {
      this.openNextLevelUp();
      this.emitSnapshot();
    }
  }

  private damagePlayer(rawAmount: number) {
    if (this.invulnTimer > 0 || this.mode !== 'playing') return;
    const reduced = Math.max(2, Math.round(rawAmount - this.getArmor() * 0.65));
    this.hp = Math.max(0, this.hp - reduced);
    this.hitFlash = 0.35;
    this.shakeIntensity = Math.max(this.shakeIntensity, 0.28);
    this.pushDamageNumber(
      _v1.set(this.playerPos.x, this.playerPos.y + 2.4, this.playerPos.z),
      reduced,
      false,
      false,
      true
    );
    if (this.hp <= 0) {
      this.mode = 'gameover';
      this.mouseDownLeft = false;
      this.mouseDownRight = false;
      this.exitPointerLock();
      saveBestRecords(this.stage, this.kills, this.elapsedTime);
      this.emitSnapshot();
    }
  }

  private spawnShockwave(center: THREE.Vector3, radius: number, color: number | string) {
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(_sharedRingGeo, mat);
    mesh.position.set(center.x, Math.max(center.y, groundHeightAt(center.x, center.z, this.theme.index) + 0.2), center.z);
    mesh.scale.setScalar(0.25);
    this.scene.add(mesh);
    this.shockwaves.push({ mesh, life: 0, maxLife: 0.36, targetRadius: radius });
  }

  private applyAoE(center: THREE.Vector3, radius: number, damage: number, isCrit: boolean, color: number | string) {
    this.spawnBurst(center, color, 16, Math.min(14, radius * 1.5));
    this.spawnShockwave(center, radius, color);
    const snapshot = [...this.enemies];
    for (const e of snapshot) {
      if (e.pos.distanceTo(center) <= radius + e.radius) {
        this.damageEnemy(e, damage, isCrit, true);
      }
    }
  }

  private spawnBurst(origin: THREE.Vector3, color: number | string, count: number, speed: number) {
    const mat = new THREE.MeshBasicMaterial({ color });
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(_sharedParticleGeo, mat);
      const pos = origin.clone();
      pos.y += 0.8;
      m.position.copy(pos);
      this.scene.add(m);
      this.particles.push({
        mesh: m,
        pos,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * speed * 1.6,
          Math.random() * speed * 0.9 + 2,
          (Math.random() - 0.5) * speed * 1.6
        ),
        life: 0,
        maxLife: 0.35 + Math.random() * 0.35,
        scale: 0.65 + Math.random() * 0.9,
      });
    }
  }

  private pushDamageNumber(
    worldPos: THREE.Vector3,
    amount: number,
    isCrit: boolean,
    isHeal: boolean,
    isPlayerHit: boolean
  ) {
    this.damageNumbers.push({
      id: this.nextId++,
      worldPos: worldPos.clone(),
      amount,
      isCrit,
      isHeal,
      isPlayerHit,
      age: 0,
      maxAge: 0.85,
    });
    if (this.damageNumbers.length > 26) {
      this.damageNumbers.shift();
    }
  }

  private updatePreview(dt: number, nowSec: number) {
    if (!this.draggingLook) {
      this.previewAngle += dt * 0.28;
    }
    const baseH = groundHeightAt(0, 0, this.theme.index);
    if (this.playerRig) {
      this.playerRig.group.position.set(0, baseH, 0);
      this.playerRig.group.rotation.set(0, this.survivorId === 'flatjack' ? 0 : 0.25, 0);
      this.playerRig.group.scale.set(1, 1, 1);
      if (this.playerRig.hoverBody) {
        const bY = this.playerRig.bodyBaseY ?? 1.25;
        this.playerRig.hoverBody.position.y = bY + Math.sin(nowSec * 2.8) * 0.065;
        this.playerRig.hoverBody.rotation.x = Math.sin(nowSec * 1.4) * 0.03;
        this.playerRig.hoverBody.rotation.y = Math.sin(nowSec * 1.1) * 0.06;
        this.playerRig.hoverBody.rotation.z = Math.sin(nowSec * 1.9) * 0.025;
      }
      if (this.playerRig.head) {
        this.playerRig.head.rotation.y = Math.sin(nowSec * 1.35) * 0.16;
        this.playerRig.head.rotation.x = Math.sin(nowSec * 2.1) * 0.05;
      }
      if (this.playerRig.leftArm && this.playerRig.rightArm) {
        this.playerRig.leftArm.rotation.x = Math.sin(nowSec * 2.2) * 0.09;
        this.playerRig.leftArm.rotation.z = Math.sin(nowSec * 1.8) * 0.06 - 0.05;
        this.playerRig.rightArm.rotation.x = -Math.sin(nowSec * 2.2 + 0.6) * 0.07;
      }
      if (this.playerRig.leftLeg && this.playerRig.rightLeg) {
        this.playerRig.leftLeg.rotation.x = 0;
        this.playerRig.rightLeg.rotation.x = 0;
      }
      if (this.playerRig.weaponPivot) {
        this.playerRig.weaponPivot.rotation.x = Math.sin(nowSec * 2.4) * 0.04;
      }
      if (this.playerRig.muzzleFlash) {
        this.playerRig.muzzleFlash.visible = false;
      }
      if (this.playerRig.sprite && this.playerRig.spriteTextures) {
        this.playerRig.sprite.material.map = this.playerRig.spriteTextures.idle;
        const breathe = Math.sin(nowSec * 3.4);
        this.playerRig.sprite.position.y = 1.28 + breathe * 0.08;
        this.playerRig.sprite.scale.set(2.55 - breathe * 0.06, 2.55 + breathe * 0.08, 1);
      }
    }

    // Orbit gently around the hero pedestal!
    const dist = this.survivorId === 'monkey' ? 6.4 : 5.4;
    this.camera.position.set(
      Math.sin(this.previewAngle) * dist,
      baseH + 2.4,
      Math.cos(this.previewAngle) * dist
    );
    this.camera.lookAt(0, baseH + 1.55, 0);
  }

  private updateGameplay(dt: number, nowSec: number) {
    this.elapsedTime += dt;

    // Keyboard camera turn fallback (Q / E or ArrowLeft/ArrowRight)
    if (this.keys.has('KeyQ') || this.keys.has('ArrowLeft')) this.camYaw += dt * 2.3;
    if (this.keys.has('ArrowRight')) this.camYaw -= dt * 2.3;

    // Cooldowns & timers
    this.cooldowns.primary = Math.max(0, this.cooldowns.primary - dt);
    this.cooldowns.secondary = Math.max(0, this.cooldowns.secondary - dt);
    this.cooldowns.utility = Math.max(0, this.cooldowns.utility - dt);
    this.cooldowns.special = Math.max(0, this.cooldowns.special - dt);
    this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    this.attackAnimTimer = Math.max(0, this.attackAnimTimer - dt);
    this.muzzleFlashTimer = Math.max(0, this.muzzleFlashTimer - dt);
    this.recoilAmount = THREE.MathUtils.damp(this.recoilAmount, 0, 14, dt);
    this.hitFlash = Math.max(0, this.hitFlash - dt * 2.4);
    this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 2.2);

    if (this.pickupBannerTimer > 0) {
      this.pickupBannerTimer -= dt;
      if (this.pickupBannerTimer <= 0) this.pickupBanner = null;
    }

    // Medkit passive regen
    const regen = (this.items.medkit || 0) * 4;
    if (regen > 0 && this.hp < this.maxHp) {
      this.hp = Math.min(this.maxHp, this.hp + regen * dt);
    }

    // Process burst queues
    for (let i = this.burstQueue.length - 1; i >= 0; i--) {
      this.burstQueue[i].timer -= dt;
      if (this.burstQueue[i].timer <= 0) {
        const fn = this.burstQueue[i].fn;
        this.burstQueue.splice(i, 1);
        fn();
      }
    }

    // Auto-fire while holding LMB
    if (this.mouseDownLeft) this.tryPrimary();

    // Movement input relative to camera yaw
    _forward.set(0, 0, -1).applyAxisAngle(THREE.Object3D.DEFAULT_UP, this.camYaw);
    _right.set(1, 0, 0).applyAxisAngle(THREE.Object3D.DEFAULT_UP, this.camYaw);
    _v1.set(0, 0, 0);
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) _v1.add(_forward);
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) _v1.sub(_forward);
    if (this.keys.has('KeyD')) _v1.add(_right);
    if (this.keys.has('KeyA')) _v1.sub(_right);
    const moving = _v1.lengthSq() > 0.01;
    if (moving) _v1.normalize();

    this.slideCooldown = Math.max(0, this.slideCooldown - dt);
    const holdingCtrl = this.keys.has('ControlLeft') || this.keys.has('ControlRight');

    // Auto-start slide if holding Ctrl right when landing while moving
    if (holdingCtrl && this.grounded && !this.isSliding && this.slideCooldown <= 0 && moving) {
      this.trySlide();
    }

    if (this.isSliding) {
      this.slideTimer -= dt;
      // Subtle steering control while sliding
      if (moving) {
        this.slideDir.lerp(_v1, Math.min(1, dt * 1.4)).normalize();
      }
      // Compute terrain slope gradient so sliding downhill accelerates you!
      const eps = 1.0;
      const hAhead = groundHeightAt(
        this.playerPos.x + this.slideDir.x * eps,
        this.playerPos.z + this.slideDir.z * eps,
        this.theme.index
      );
      const hHere = groundHeightAt(this.playerPos.x, this.playerPos.z, this.theme.index);
      const slopeDrop = hHere - hAhead; // positive = downhill

      const currentSpeed = Math.hypot(this.playerVel.x, this.playerVel.z);
      const slopeBoost = slopeDrop > 0.02 ? slopeDrop * 34 : slopeDrop * 12;
      const friction = slopeDrop > 0.06 ? 0.45 : 1.75;
      const nextSpeed = THREE.MathUtils.clamp(
        currentSpeed + slopeBoost * dt - currentSpeed * friction * dt,
        0,
        this.getMoveSpeed() * 2.55
      );
      this.playerVel.x = this.slideDir.x * nextSpeed;
      this.playerVel.z = this.slideDir.z * nextSpeed;

      // Downhill slides stay alive longer!
      if (slopeDrop > 0.06 && this.slideTimer < 0.35) {
        this.slideTimer = 0.35;
      }

      // Continuous themed dust/grass/sand/snow spray while sliding
      this.slideDustTimer -= dt;
      if (this.slideDustTimer <= 0 && this.particles.length < 180) {
        this.slideDustTimer = 0.04;
        const dustColor = this.theme.index === 1 ? 0xfcd34d : this.theme.index === 2 ? 0xe0f2fe : 0xd9f99d;
        const m = new THREE.Mesh(_sharedParticleGeo, getTrailMat(dustColor));
        const dp = new THREE.Vector3(
          this.playerPos.x - this.slideDir.x * 0.5 + (Math.random() - 0.5) * 0.6,
          this.playerPos.y + 0.18,
          this.playerPos.z - this.slideDir.z * 0.5 + (Math.random() - 0.5) * 0.6
        );
        m.position.copy(dp);
        const sc = 0.65 + Math.random() * 0.55;
        m.scale.setScalar(sc);
        this.scene.add(m);
        this.particles.push({
          mesh: m,
          pos: dp,
          vel: new THREE.Vector3(
            -this.slideDir.x * (3 + Math.random() * 3) + (Math.random() - 0.5) * 2.2,
            2.4 + Math.random() * 2.8,
            -this.slideDir.z * (3 + Math.random() * 3) + (Math.random() - 0.5) * 2.2
          ),
          life: 0,
          maxLife: 0.32 + Math.random() * 0.16,
          scale: sc,
        });
      }

      if (!this.grounded || !holdingCtrl || this.slideTimer <= 0 || nextSpeed < this.getMoveSpeed() * 0.58) {
        this.isSliding = false;
      }
    } else {
      const targetVx = _v1.x * this.getMoveSpeed();
      const targetVz = _v1.z * this.getMoveSpeed();
      const damp = this.grounded ? 11 : 4.5;
      this.playerVel.x = THREE.MathUtils.damp(this.playerVel.x, targetVx, damp, dt);
      this.playerVel.z = THREE.MathUtils.damp(this.playerVel.z, targetVz, damp, dt);
    }

    this.playerVel.y -= 34 * dt;

    this.playerPos.x += this.playerVel.x * dt;
    this.playerPos.z += this.playerVel.z * dt;
    this.playerPos.y += this.playerVel.y * dt;

    // Obstacle pushout & outer canyon rim boundary
    if (this.world) {
      for (const o of this.world.obstacles) {
        const dx = this.playerPos.x - o.x;
        const dz = this.playerPos.z - o.z;
        const minR = o.radius + 0.85;
        const dSq = dx * dx + dz * dz;
        if (dSq < minR * minR && dSq > 0.0001) {
          const d = Math.sqrt(dSq);
          this.playerPos.x = o.x + (dx / d) * minR;
          this.playerPos.z = o.z + (dz / d) * minR;
        }
      }
    }
    const radial = Math.hypot(this.playerPos.x, this.playerPos.z);
    if (radial > PLAY_RADIUS) {
      const s = PLAY_RADIUS / radial;
      this.playerPos.x *= s;
      this.playerPos.z *= s;
    }

    const groundY = groundHeightAt(this.playerPos.x, this.playerPos.z, this.theme.index);
    const wasAirborne = !this.grounded;
    if (this.playerPos.y <= groundY) {
      if (wasAirborne && this.playerVel.y < -6) {
        // Juicy landing squash + dust puff!
        const impact = Math.min(1, Math.abs(this.playerVel.y) / 26);
        this.playerSquashY = 1 - 0.3 * impact;
        this.playerSquashVel = 0;
        this.spawnBurst(this.playerPos, 0xd9f99d, 6, 4.5);
      }
      this.playerPos.y = groundY;
      this.playerVel.y = 0;
      this.grounded = true;
      this.jumpsUsed = 0;
    }

    // Second-order squash & stretch spring back to 1.0
    const springForce = (1 - this.playerSquashY) * 195;
    this.playerSquashVel = (this.playerSquashVel + springForce * dt) * Math.exp(-12 * dt);
    this.playerSquashY += this.playerSquashVel * dt;
    const sqY = THREE.MathUtils.clamp(this.playerSquashY, 0.65, 1.38);
    const sqXZ = 1 / Math.sqrt(sqY);

    // Animate player rig with lean, hop-bob, weapon recoil, muzzle flash, and airborne pose!
    if (this.playerRig) {
      this.playerRig.group.position.copy(this.playerPos);
      // Turn model to face aim direction (except Flatjack sprite which naturally always faces camera!)
      const desiredYaw = this.camYaw + Math.PI;
      this.playerYaw = THREE.MathUtils.damp(
        this.playerYaw,
        this.playerYaw + Math.atan2(Math.sin(desiredYaw - this.playerYaw), Math.cos(desiredYaw - this.playerYaw)),
        12,
        dt
      );

      // Compute velocity in local forward/right space for natural lean & bank!
      const horizSpeed = Math.hypot(this.playerVel.x, this.playerVel.z);
      const speedNorm = Math.min(1.2, horizSpeed / Math.max(1, this.getMoveSpeed()));
      const sinY = Math.sin(this.playerYaw);
      const cosY = Math.cos(this.playerYaw);
      const localFwd = this.playerVel.x * sinY + this.playerVel.z * cosY;
      const localSide = this.playerVel.x * cosY - this.playerVel.z * sinY;
      const targetLeanX = THREE.MathUtils.clamp(localFwd * 0.022, -0.22, 0.32) + (this.invulnTimer > 0.1 ? 0.25 : 0);
      const targetLeanZ = THREE.MathUtils.clamp(-localSide * 0.018, -0.22, 0.22);
      this.playerLeanX = THREE.MathUtils.damp(this.playerLeanX, targetLeanX, 11, dt);
      this.playerLeanZ = THREE.MathUtils.damp(this.playerLeanZ, targetLeanZ, 11, dt);

      if (!this.playerRig.isBillboard2D) {
        this.playerRig.group.rotation.y = this.playerYaw;
        this.playerRig.group.scale.set(sqXZ, sqY, sqXZ);
      }

      if (moving && this.grounded) {
        this.walkCycle += dt * (9 + speedNorm * 4.5);
      } else if (this.grounded) {
        this.walkCycle += dt * 1.5;
      }

      const stride = moving && this.grounded ? Math.sin(this.walkCycle) : 0;
      const bob = moving && this.grounded ? Math.abs(Math.sin(this.walkCycle)) * 0.18 * speedNorm : Math.sin(nowSec * 2.8) * 0.045;

      const targetSlideBlend = this.isSliding ? 1 : 0;
      this.slideBlend = THREE.MathUtils.damp(this.slideBlend, targetSlideBlend, 14, dt);

      if (this.playerRig.hoverBody) {
        const bY = this.playerRig.bodyBaseY ?? 1.25;
        this.playerRig.hoverBody.position.y = bY + bob * (1 - this.slideBlend) - this.slideBlend * 0.42;
        this.playerRig.hoverBody.rotation.x =
          THREE.MathUtils.lerp(this.playerLeanX, -0.44, this.slideBlend) - this.recoilAmount * 0.14;
        this.playerRig.hoverBody.rotation.z = this.playerLeanZ + stride * 0.04 * (1 - this.slideBlend);
        this.playerRig.hoverBody.rotation.y =
          moving && this.grounded ? stride * 0.11 * (1 - this.slideBlend) : Math.sin(nowSec * 1.4) * 0.03;
      }

      if (this.playerRig.head) {
        this.playerRig.head.rotation.x =
          THREE.MathUtils.lerp(-this.playerLeanX * 0.45, 0.36, this.slideBlend) + Math.sin(this.walkCycle * 2) * 0.03 * (1 - this.slideBlend);
        this.playerRig.head.rotation.y = moving ? -stride * 0.08 * (1 - this.slideBlend) : Math.sin(nowSec * 1.6) * 0.1;
      }

      if (this.playerRig.leftLeg && this.playerRig.rightLeg) {
        if (this.slideBlend > 0.15) {
          // Slick dynamic knee-tuck slide pose: one leg out front, one tucked back
          this.playerRig.leftLeg.rotation.x = THREE.MathUtils.lerp(this.playerRig.leftLeg.rotation.x, -1.25, this.slideBlend);
          this.playerRig.rightLeg.rotation.x = THREE.MathUtils.lerp(this.playerRig.rightLeg.rotation.x, 0.55, this.slideBlend);
        } else if (!this.grounded) {
          // Expressive dynamic jump/fall leg tuck
          const airSplit = THREE.MathUtils.clamp(this.playerVel.y * 0.05, -0.55, 0.55);
          this.playerRig.leftLeg.rotation.x = -0.35 - airSplit * 0.6;
          this.playerRig.rightLeg.rotation.x = 0.4 + airSplit * 0.5;
        } else {
          const legSwing = moving ? stride * 0.78 * Math.min(1.1, speedNorm) : 0;
          this.playerRig.leftLeg.rotation.x = legSwing;
          this.playerRig.rightLeg.rotation.x = -legSwing;
        }
      }

      if (this.playerRig.leftArm && this.playerRig.rightArm) {
        if (this.survivorId === 'monkey') {
          this.playerRig.leftArm.rotation.x = this.isSliding ? 0.55 : !this.grounded ? -0.55 : -stride * 0.55;
          this.playerRig.leftArm.rotation.z = Math.sin(nowSec * 2.2) * 0.05 - (this.grounded ? 0.05 : 0.3);
          this.playerRig.rightArm.rotation.x = -this.recoilAmount * 0.34 + (moving && !this.isSliding ? stride * 0.1 : 0);
        } else {
          this.playerRig.leftArm.rotation.x = this.isSliding ? 0.45 : !this.grounded ? -0.45 : -stride * 0.52;
          this.playerRig.rightArm.rotation.x = -this.recoilAmount * 0.38 + (moving && !this.isSliding ? stride * 0.25 : 0);
        }
      }

      if (this.playerRig.weaponPivot) {
        this.playerRig.weaponPivot.rotation.x = -this.recoilAmount * 0.42 + this.slideBlend * 0.22;
        this.playerRig.weaponPivot.position.z = 0.35 - this.recoilAmount * 0.28;
      }

      if (this.playerRig.muzzleFlash) {
        const showFlash = this.muzzleFlashTimer > 0;
        this.playerRig.muzzleFlash.visible = showFlash;
        if (showFlash) {
          const fScale = 0.7 + Math.random() * 0.8;
          this.playerRig.muzzleFlash.scale.setScalar(fScale);
          this.playerRig.muzzleFlash.rotation.z = Math.random() * Math.PI;
        }
      }

      if (this.playerRig.sprite && this.playerRig.spriteTextures) {
        if (this.attackAnimTimer > 0) {
          this.playerRig.sprite.material.map = this.playerRig.spriteTextures.attack;
        } else if (this.isSliding || (moving && this.grounded)) {
          this.playerRig.sprite.material.map = this.playerRig.spriteTextures.run;
        } else {
          this.playerRig.sprite.material.map = this.playerRig.spriteTextures.idle;
        }
        const hopY = moving && this.grounded && !this.isSliding ? Math.abs(Math.sin(this.walkCycle)) * 0.22 : Math.sin(nowSec * 3.4) * 0.06;
        this.playerRig.sprite.position.y = 1.28 + hopY - this.slideBlend * 0.38;
        this.playerRig.sprite.material.rotation = this.slideBlend * 0.22;
        const atkPop = this.attackAnimTimer > 0 ? 1.12 : 1.0;
        this.playerRig.sprite.scale.set(
          2.55 * sqXZ * atkPop * (1 + this.slideBlend * 0.16),
          2.55 * sqY * atkPop * (1 - this.slideBlend * 0.24),
          1
        );
      }
    }

    // Smooth third-person over-shoulder camera with low slide drop & speed FOV kick
    const camDist = this.survivorId === 'monkey' ? 11.2 : 9.4;
    const targetCamX = this.playerPos.x + Math.sin(this.camYaw) * Math.cos(this.camPitch) * camDist;
    const targetCamZ = this.playerPos.z + Math.cos(this.camYaw) * Math.cos(this.camPitch) * camDist;
    const slideDrop = this.slideBlend * 0.9;
    const desiredCamY = Math.max(
      groundHeightAt(targetCamX, targetCamZ, this.theme.index) + 1.4,
      this.playerPos.y + 3.4 - slideDrop + Math.sin(this.camPitch) * camDist * 0.85
    );
    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, targetCamX, 14, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, desiredCamY, 14, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, targetCamZ, 14, dt);

    const targetFov = this.isSliding ? 67 : 60;
    if (Math.abs(this.camFov - targetFov) > 0.05) {
      this.camFov = THREE.MathUtils.damp(this.camFov, targetFov, 10, dt);
      this.camera.fov = this.camFov;
      this.camera.updateProjectionMatrix();
    }

    const shakeX = (Math.random() - 0.5) * this.shakeIntensity;
    const shakeY = (Math.random() - 0.5) * this.shakeIntensity;
    this.camera.lookAt(
      this.playerPos.x + shakeX,
      this.playerPos.y + 1.9 - slideDrop * 0.55 + shakeY,
      this.playerPos.z
    );

    // Keep shadow frustum centered near player
    this.keyLight.position.set(this.playerPos.x + 36, this.playerPos.y + 62, this.playerPos.z + 32);
    this.keyLight.target.position.copy(this.playerPos);

    // Animate Teleporter
    if (this.world) {
      this.world.teleporterCore.rotation.y += dt * (this.tpState === 'charging' ? 3.2 : 1.0);
      this.world.teleporterCore.position.y = 3.2 + Math.sin(nowSec * 2.4) * 0.25;
      if (this.tpState === 'charging') {
        const inside = this.playerPos.distanceTo(this.world.teleporterPos) <= 18.2;
        if (inside) {
          this.tpProgress = Math.min(100, this.tpProgress + dt * 5.2);
          if (this.tpProgress >= 100) {
            this.tpState = 'ready';
            gameAudio.playLevelUp();
          }
        }
        (this.world.teleporterRing.material as THREE.MeshBasicMaterial).color.setHex(
          inside ? 0x22c55e : this.theme.accentGlow
        );
      } else if (this.tpState === 'ready') {
        (this.world.teleporterRing.material as THREE.MeshBasicMaterial).color.setHex(0x38bdf8);
      }
    }

    // Chest lid animation + subtle eager wiggle when player gets close!
    for (const chest of this.chests) {
      if (chest.opened && chest.openAnim < 1) {
        chest.openAnim = Math.min(1, chest.openAnim + dt * 4);
        chest.lid.rotation.x = -chest.openAnim * 1.9;
      } else if (!chest.opened) {
        const distToChest = chest.pos.distanceTo(this.playerPos);
        if (distToChest < 10) {
          chest.group.rotation.z = Math.sin(nowSec * 9 + chest.id) * 0.055;
        } else {
          chest.group.rotation.z = THREE.MathUtils.damp(chest.group.rotation.z, 0, 10, dt);
        }
      }
    }

    // Pickups physics + auto collect on walk-over
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pk = this.pickups[i];
      pk.age += dt;
      pk.vel.y -= 24 * dt;
      pk.pos.addScaledVector(pk.vel, dt);
      const gy = groundHeightAt(pk.pos.x, pk.pos.z, this.theme.index);
      if (pk.pos.y < gy) {
        pk.pos.y = gy;
        pk.vel.set(0, 0, 0);
      }
      pk.group.position.set(pk.pos.x, pk.pos.y + Math.sin(nowSec * 3.5 + pk.id) * 0.16, pk.pos.z);
      pk.group.rotation.y += dt * 2.2;
      pk.group.rotation.z = Math.sin(nowSec * 3 + pk.id) * 0.14;

      if (pk.age > 0.35 && pk.pos.distanceTo(this.playerPos) < 3.6) {
        this.items[pk.item.id] = (this.items[pk.item.id] || 0) + 1;
        if (pk.item.id === 'drink') {
          this.maxHp = this.getMaxHp();
          this.hp = Math.min(this.maxHp, this.hp + 35);
        }
        this.pickupBanner = {
          id: pk.id,
          name: pk.item.name,
          effect: pk.item.shortEffect,
          color: pk.item.color,
          count: this.items[pk.item.id] || 1,
        };
        this.pickupBannerTimer = 3.2;
        gameAudio.playPickup();
        this.scene.remove(pk.group);
        this.pickups.splice(i, 1);
      }
    }

    // Enemy spawning
    this.spawnTimer -= dt;
    const maxEnemies = this.tpState === 'charging' ? 18 : 12;
    if (this.spawnTimer <= 0 && this.enemies.length < maxEnemies) {
      const diff = getDifficultyInfo(this.elapsedTime, this.stage);
      const r = Math.random();
      const kind = r > 0.78 && diff.level >= 2 ? 'golem' : r > 0.48 ? 'wisp' : 'lemur';
      this.spawnEnemy(kind);
      this.spawnTimer = Math.max(1.4, (this.tpState === 'charging' ? 2.4 : 4.2) - diff.level * 0.25);
    }

    // Update enemies with rich per-archetype animations, spawn pop, wind-up, and hit squash!
    for (const e of this.enemies) {
      const dx = this.playerPos.x - e.pos.x;
      const dz = this.playerPos.z - e.pos.z;
      const dist = Math.hypot(dx, dz) || 1;
      const nx = dx / dist;
      const nz = dz / dist;

      const minHold = e.kind === 'wisp' ? 14 : e.kind === 'golem' || e.kind === 'boss' ? 10 : 2.2;
      const isMoving = dist > minHold;
      if (isMoving) {
        e.pos.x += nx * e.speed * dt;
        e.pos.z += nz * e.speed * dt;
      }
      e.pos.y = groundHeightAt(e.pos.x, e.pos.z, this.theme.index);

      // Smooth spawn-in bounce scale (0.05 -> 1.0)
      e.spawnAnim = Math.min(1, e.spawnAnim + dt * 3.8);
      const pop = e.spawnAnim < 1 ? 1 + Math.sin(e.spawnAnim * Math.PI) * 0.22 * (1 - e.spawnAnim) : 1;
      const baseScale = e.spawnAnim < 1 ? THREE.MathUtils.clamp(e.spawnAnim * 1.15, 0.05, 1.0) * pop : 1;

      const t = nowSec + e.animPhase;
      const parts = e.group.userData.anim;

      e.group.position.copy(e.pos);
      e.group.rotation.y = Math.atan2(dx, dz);

      if (parts) {
        if (parts.kind === 'lemur') {
          const hop = isMoving ? Math.abs(Math.sin(t * 10.5)) * 0.42 : Math.abs(Math.sin(t * 3.5)) * 0.08;
          const stride = isMoving ? Math.sin(t * 10.5) * 0.72 : 0;
          e.group.position.y += hop;
          parts.legL.rotation.x = stride;
          parts.legR.rotation.x = -stride;
          parts.tail.rotation.y = Math.sin(t * 13) * 0.45;
          parts.head.rotation.x = Math.sin(t * 8) * 0.14;
          parts.head.position.y = 1.62 + Math.sin(t * 10.5) * 0.04;
        } else if (parts.kind === 'wisp') {
          const bob = Math.sin(t * 3.6) * 0.35;
          parts.core.position.y = 2.6 + bob;
          parts.core.rotation.y += dt * 2.4;
          parts.core.scale.setScalar(1 + Math.sin(t * 7) * 0.12);
          parts.mask.position.y = 2.6 + bob;
          parts.mask.rotation.z += dt * 2.8;
          parts.halo.position.y = 2.6 + bob;
          parts.halo.rotation.x += dt * 2.1;
          parts.halo.rotation.y -= dt * 1.8;
        } else if (parts.kind === 'golem') {
          const stomp = isMoving ? Math.sin(t * 4.8) : 0;
          e.group.position.y += Math.abs(stomp) * 0.14;
          parts.legL.rotation.x = stomp * 0.42;
          parts.legR.rotation.x = -stomp * 0.42;
          parts.armL.rotation.x = -stomp * 0.55;
          parts.armR.rotation.x = stomp * 0.55;
          parts.chest.rotation.z = stomp * 0.07;
          parts.eye.scale.setScalar(1 + Math.sin(t * 5) * 0.15);
        } else if (parts.kind === 'boss') {
          const march = isMoving ? Math.sin(t * 3.6) : Math.sin(t * 2.0) * 0.25;
          const windup = e.attackTimer < 0.45 && dist < 44 ? 1 + (0.45 - e.attackTimer) * 0.22 : 1;
          e.group.position.y += Math.abs(march) * 0.18;
          parts.legL.rotation.x = isMoving ? march * 0.32 : 0;
          parts.legR.rotation.x = isMoving ? -march * 0.32 : 0;
          parts.torso.rotation.z = march * 0.06;
          parts.shoulderL.position.y = 5.2 + Math.sin(t * 3.2) * 0.22;
          parts.shoulderR.position.y = 5.2 + Math.sin(t * 3.2 + Math.PI) * 0.22;
          parts.crown.rotation.z += dt * (windup > 1 ? 5.5 : 2.1);
          parts.crown.position.y = 6.9 + Math.sin(t * 2.8) * 0.28;
          parts.core.scale.setScalar((1 + Math.sin(t * 6) * 0.14) * windup);
        }
      }

      if (e.hitFlash > 0) {
        e.hitFlash -= dt;
        e.group.scale.set(baseScale * 1.18, baseScale * 0.84, baseScale * 1.18);
        e.group.rotation.x = -0.18;
      } else {
        e.group.scale.setScalar(baseScale);
        e.group.rotation.x = THREE.MathUtils.damp(e.group.rotation.x, 0, 12, dt);
      }

      e.attackTimer -= dt;
      if (e.kind === 'lemur') {
        if (dist < 3.2 && e.attackTimer <= 0) {
          e.attackTimer = 1.15;
          this.damagePlayer(e.damage);
        }
      } else if (e.attackTimer <= 0 && dist < 44) {
        e.attackTimer = e.kind === 'boss' ? 1.85 : e.kind === 'golem' ? 2.8 : 2.4;
        const shotOrigin = e.pos.clone();
        shotOrigin.y += e.height * 0.6;
        const target = this.playerPos.clone();
        target.y += 1.4;
        const dir = target.sub(shotOrigin).normalize();
        const shots = e.kind === 'boss' ? 3 : 1;
        for (let s = 0; s < shots; s++) {
          const sd = shots > 1 ? dir.clone().applyAxisAngle(THREE.Object3D.DEFAULT_UP, (s - 1) * 0.22) : dir;
          this.spawnProjectile({
            kind: 'enemy',
            color: e.kind === 'boss' ? this.theme.accentGlow : 0xf97316,
            origin: shotOrigin,
            dir: sd,
            speed: e.kind === 'boss' ? 24 : 20,
            damage: e.damage,
            fromPlayer: false,
            radius: e.kind === 'boss' ? 0.95 : 0.6,
            life: 3.4,
          });
        }
      }
    }

    // Update projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
        continue;
      }

      if (p.gravity) {
        p.vel.y -= p.gravity * dt;
      }

      if (p.returning && p.life < 1.35) {
        _v2.copy(this.playerPos).y += 1.5;
        _v2.sub(p.pos).normalize().multiplyScalar(46);
        p.vel.lerp(_v2, Math.min(1, dt * 8));
      } else if (p.homing && p.fromPlayer && this.enemies.length > 0) {
        let nearest: ActiveEnemy | null = null;
        let bestD = 34;
        for (const e of this.enemies) {
          const d = e.pos.distanceTo(p.pos);
          if (d < bestD) {
            bestD = d;
            nearest = e;
          }
        }
        if (nearest) {
          _v2.copy(nearest.pos).y += nearest.height * 0.55;
          _v2.sub(p.pos).normalize().multiplyScalar(p.vel.length());
          p.vel.lerp(_v2, Math.min(1, dt * 7.5));
        }
      }

      p.pos.addScaledVector(p.vel, dt);
      p.mesh.position.copy(p.pos);
      if (p.spin) {
        p.mesh.rotation.y += dt * 16;
        p.mesh.rotation.x += dt * 7;
      } else if (p.vel.lengthSq() > 0.01) {
        p.mesh.lookAt(p.pos.x + p.vel.x, p.pos.y + p.vel.y, p.pos.z + p.vel.z);
      }

      // Spin orbiting halo rings & flicker rocket exhaust cones
      const spinRing = p.mesh.userData.spinRing as THREE.Object3D | undefined;
      if (spinRing) {
        spinRing.rotation.z += dt * 11;
        spinRing.rotation.y += dt * 7;
      }
      const flame = p.mesh.userData.flame as THREE.Object3D | undefined;
      if (flame) {
        flame.scale.set(0.9 + Math.random() * 0.25, 0.9 + Math.random() * 0.25, 0.75 + Math.random() * 0.65);
      }

      // Lightweight stylized exhaust & sparkle trails along bullet path
      p.trailTimer -= dt;
      if (p.trailTimer <= 0 && this.particles.length < 180) {
        p.trailTimer =
          p.kind === 'rocket' ? 0.025
          : p.kind === 'bolt' || p.kind === 'arrow' ? 0.032
          : p.kind === 'pulse' || p.kind === 'banana' ? 0.045
          : 0.055;
        const trailCol = p.kind === 'rocket' ? 0xfb923c : p.color;
        const m = new THREE.Mesh(_sharedParticleGeo, getTrailMat(trailCol));
        const tp = p.pos.clone();
        tp.x += (Math.random() - 0.5) * 0.16;
        tp.y += (Math.random() - 0.5) * 0.16;
        tp.z += (Math.random() - 0.5) * 0.16;
        m.position.copy(tp);
        const tScale = p.kind === 'rocket' ? 0.95 : p.kind === 'bolt' ? 0.65 : 0.44;
        m.scale.setScalar(tScale);
        this.scene.add(m);
        this.particles.push({
          mesh: m,
          pos: tp,
          vel: new THREE.Vector3(
            (Math.random() - 0.5) * 1.4,
            (Math.random() - 0.2) * 1.8,
            (Math.random() - 0.5) * 1.4
          ),
          life: 0,
          maxLife: p.kind === 'rocket' ? 0.28 : 0.18,
          scale: tScale,
        });
      }

      // Ground impact check
      const gy = groundHeightAt(p.pos.x, p.pos.z, this.theme.index);
      if (p.pos.y <= gy + 0.15) {
        if (p.aoeRadius) {
          gameAudio.playExplosion();
          this.applyAoE(p.pos, p.aoeRadius, p.damage, p.isCrit, p.color);
        } else {
          this.spawnBurst(p.pos, p.color, 4, 5.5);
        }
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
        continue;
      }

      if (p.fromPlayer) {
        let consumed = false;
        for (let ei = this.enemies.length - 1; ei >= 0; ei--) {
          const e = this.enemies[ei];
          if (p.hitIds.has(e.id)) continue;
          _v2.copy(e.pos).y += e.height * 0.5;
          if (p.pos.distanceTo(_v2) <= e.radius + p.radius) {
            p.hitIds.add(e.id);
            if (p.aoeRadius) {
              gameAudio.playExplosion();
              this.applyAoE(p.pos, p.aoeRadius, p.damage, p.isCrit, p.color);
            } else {
              this.damageEnemy(e, p.damage, p.isCrit, true);
              this.spawnBurst(p.pos, p.isCrit ? 0xfacc15 : p.color, p.isCrit ? 9 : 5, p.isCrit ? 11 : 7);
              if (p.isCrit) {
                this.spawnShockwave(p.pos, 1.8, 0xfacc15);
              }
              if (p.chainOnHit) {
                this.triggerChainLightning(e, p.damage * 0.65);
              }
            }
            if (!p.piercing) {
              consumed = true;
              break;
            }
          }
        }
        if (consumed) {
          this.scene.remove(p.mesh);
          this.projectiles.splice(i, 1);
        }
      } else {
        _v2.copy(this.playerPos).y += 1.3;
        if (p.pos.distanceTo(_v2) <= 1.2 + p.radius) {
          this.damagePlayer(p.damage);
          this.spawnBurst(p.pos, p.color, 6, 8);
          this.scene.remove(p.mesh);
          this.projectiles.splice(i, 1);
        }
      }
    }

    // Particles, shockwaves & lightning lines
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life += dt;
      if (sw.life >= sw.maxLife) {
        this.scene.remove(sw.mesh);
        (sw.mesh.material as THREE.Material).dispose();
        this.shockwaves.splice(i, 1);
        continue;
      }
      const t = sw.life / sw.maxLife;
      const easeOut = 1 - (1 - t) * (1 - t);
      sw.mesh.scale.setScalar(0.25 + easeOut * sw.targetRadius);
      (sw.mesh.material as THREE.MeshBasicMaterial).opacity = 0.78 * (1 - t);
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life += dt;
      if (pt.life >= pt.maxLife) {
        this.scene.remove(pt.mesh);
        this.particles.splice(i, 1);
        continue;
      }
      pt.vel.y -= 18 * dt;
      pt.pos.addScaledVector(pt.vel, dt);
      pt.mesh.position.copy(pt.pos);
      pt.mesh.rotation.x += dt * 7;
      pt.mesh.rotation.y += dt * 9;
      pt.mesh.scale.setScalar(pt.scale * (1 - pt.life / pt.maxLife));
    }

    for (let i = this.lightningLines.length - 1; i >= 0; i--) {
      this.lightningLines[i].life -= dt;
      if (this.lightningLines[i].life <= 0) {
        this.scene.remove(this.lightningLines[i].line);
        this.lightningLines[i].line.geometry.dispose();
        this.lightningLines.splice(i, 1);
      }
    }

    // Floating damage numbers
    for (let i = this.damageNumbers.length - 1; i >= 0; i--) {
      const d = this.damageNumbers[i];
      d.age += dt;
      d.worldPos.y += dt * 2.2;
      if (d.age >= d.maxAge) {
        this.damageNumbers.splice(i, 1);
      }
    }
  }

  private emitSnapshot() {
    const diff = getDifficultyInfo(this.elapsedTime, this.stage);
    let interactPrompt: GameSnapshot['interactPrompt'] = null;

    if (this.mode === 'playing') {
      for (const c of this.chests) {
        if (!c.opened && this.playerPos.distanceTo(c.pos) < 5.2) {
          interactPrompt = {
            label: 'Open Chest',
            cost: c.cost,
            canAfford: this.gold >= c.cost,
          };
          break;
        }
      }
      if (!interactPrompt && this.world && this.playerPos.distanceTo(this.world.teleporterPos) < 9.5) {
        if (this.tpState === 'idle') {
          interactPrompt = { label: 'Activate Teleporter', sublabel: 'Spawns Stage Boss', canAfford: true };
        } else if (this.tpState === 'ready' && !this.bossRef) {
          interactPrompt = { label: `Enter Stage ${this.stage + 1}`, canAfford: true };
        }
      }
    }

    const projectedDmg: DamageNumberSnapshot[] = [];
    if (this.mode === 'playing') {
      for (const d of this.damageNumbers) {
        _proj.copy(d.worldPos).project(this.camera);
        if (_proj.z < 1) {
          projectedDmg.push({
            id: d.id,
            x: (_proj.x * 0.5 + 0.5) * this.width,
            y: (-_proj.y * 0.5 + 0.5) * this.height,
            amount: d.amount,
            isCrit: d.isCrit,
            isHeal: d.isHeal,
            isPlayerHit: d.isPlayerHit,
            opacity: Math.max(0, 1 - d.age / d.maxAge),
          });
        }
      }
    }

    const tpInside = Boolean(
      this.world && this.playerPos.distanceTo(this.world.teleporterPos) <= 18.2
    );

    this.onSnapshot({
      mode: this.mode,
      survivorId: this.survivorId,
      hp: Math.round(this.hp),
      maxHp: this.maxHp,
      level: this.level,
      xp: this.xp,
      xpToNext: this.xpToNext,
      gold: this.gold,
      kills: this.kills,
      stage: this.stage,
      stageName: this.theme.name,
      elapsedTime: this.elapsedTime,
      difficultyLabel: diff.label,
      difficultyLevel: diff.level,
      cooldowns: { ...this.cooldowns },
      items: { ...this.items },
      interactPrompt,
      teleporter: {
        state: this.tpState,
        progress: Math.round(this.tpProgress),
        bossAlive: Boolean(this.bossRef),
        bossName: this.theme.bossName,
        bossHp: this.bossRef ? Math.max(0, Math.round(this.bossRef.hp)) : 0,
        bossMaxHp: this.bossRef ? this.bossRef.maxHp : 0,
        playerInside: tpInside,
      },
      damageNumbers: projectedDmg,
      pickupBanner: this.pickupBanner,
      levelUpChoices: this.levelUpChoices,
      pointerLocked: this.pointerLocked,
      muted: gameAudio.muted,
      enemiesAlive: this.enemies.length,
      jumpsRemaining: Math.max(0, this.getMaxJumps() - this.jumpsUsed),
      maxJumps: this.getMaxJumps(),
      hitFlash: this.hitFlash,
    });
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (!sync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        gl.deleteSync(sync);
        return;
      }
      const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = () => {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    const nowSec = now / 1000;

    if (this.world) {
      this.world.updateAtmosphere(nowSec, dt);
    }

    if (this.mode === 'select') {
      this.updatePreview(dt, nowSec);
    } else if (this.mode === 'playing') {
      this.updateGameplay(dt, nowSec);
    }

    this.renderer.render(this.scene, this.camera);

    this.snapshotTimer += dt;
    if (this.snapshotTimer >= 0.05) {
      this.snapshotTimer = 0;
      this.emitSnapshot();
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.unbindEvents();
    this.exitPointerLock();
    this.clearDynamicEntities();
    if (this.playerRig) this.playerRig.dispose();
    if (this.world) this.world.dispose();
    if (this.skyTexture) this.skyTexture.dispose();
    this.renderer.dispose();
  }
}
