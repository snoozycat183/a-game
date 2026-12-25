export type SurvivorId =
  | 'monkey'
  | 'commander'
  | 'flatjack'
  | 'pyroclast'
  | 'volt9'
  | 'vesper'
  | 'brutex'
  | 'myco';

export type GameMode = 'select' | 'playing' | 'levelup' | 'paused' | 'gameover' | 'victory_stage';

export interface LevelUpChoice {
  id: string;
  itemId: ItemId;
  title: string;
  effect: string;
  rarity: 'COMMON' | 'RARE' | 'BONK';
  color: string;
  currentStacks: number;
}

export type ItemId =
  | 'hoof'
  | 'syringe'
  | 'glasses'
  | 'medkit'
  | 'plate'
  | 'drink'
  | 'missile'
  | 'ukulele'
  | 'gasoline'
  | 'feather';

export interface AbilityDef {
  key: string;
  name: string;
  cooldown: number;
  summary: string;
  color: string;
}

export interface SurvivorDef {
  id: SurvivorId;
  name: string;
  role: string;
  tagline: string;
  accentColor: string;
  badgeText?: string;
  maxHp: number;
  speed: number;
  damage: number;
  fireRate: number;
  armor: number;
  isBillboard2D?: boolean;
  abilities: {
    primary: AbilityDef;
    secondary: AbilityDef;
    utility: AbilityDef;
    special: AbilityDef;
  };
}

export interface ItemDef {
  id: ItemId;
  name: string;
  rarity: 'common' | 'uncommon';
  shortEffect: string;
  color: string;
  icon: string;
}

export interface StageTheme {
  index: number;
  name: string;
  subtitle: string;
  skyTop: number;
  skyHorizon: number;
  fogColor: number;
  fogDensity: number;
  groundBase: string;
  groundAccent: string;
  rockColor: number;
  treeTrunk: number;
  treeFoliage: number;
  accentGlow: number;
  keyLightColor: number;
  keyLightIntensity: number;
  hemiSky: number;
  hemiGround: number;
  bossName: string;
}

export interface DamageNumberSnapshot {
  id: number;
  x: number;
  y: number;
  amount: number;
  isCrit: boolean;
  isHeal?: boolean;
  isPlayerHit?: boolean;
  opacity: number;
}

export interface PickupBanner {
  id: number;
  name: string;
  effect: string;
  color: string;
  count: number;
}

export interface InteractPrompt {
  label: string;
  sublabel?: string;
  cost?: number;
  canAfford: boolean;
}

export interface TeleporterSnapshot {
  state: 'idle' | 'charging' | 'ready';
  progress: number;
  bossAlive: boolean;
  bossName: string;
  bossHp: number;
  bossMaxHp: number;
  playerInside: boolean;
}

export interface GameSnapshot {
  mode: GameMode;
  survivorId: SurvivorId;
  hp: number;
  maxHp: number;
  level: number;
  xp: number;
  xpToNext: number;
  gold: number;
  kills: number;
  stage: number;
  stageName: string;
  elapsedTime: number;
  difficultyLabel: string;
  difficultyLevel: number;
  cooldowns: {
    primary: number;
    secondary: number;
    utility: number;
    special: number;
  };
  items: Partial<Record<ItemId, number>>;
  interactPrompt: InteractPrompt | null;
  teleporter: TeleporterSnapshot;
  damageNumbers: DamageNumberSnapshot[];
  pickupBanner: PickupBanner | null;
  levelUpChoices: LevelUpChoice[];
  pointerLocked: boolean;
  muted: boolean;
  enemiesAlive: number;
  jumpsRemaining: number;
  maxJumps: number;
  hitFlash: number;
}

export interface BestRecords {
  bestStage: number;
  bestKills: number;
  bestTime: number;
  totalRuns: number;
}
