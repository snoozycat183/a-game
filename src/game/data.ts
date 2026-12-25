import { BestRecords, ItemDef, ItemId, StageTheme, SurvivorDef, SurvivorId } from './types';

export const SURVIVORS: SurvivorDef[] = [
  {
    id: 'monkey',
    name: 'Bananarch',
    role: 'Heavy Brawler',
    tagline: 'Giant gorilla packing a curved banana cannon and explosive potassium barrages.',
    accentColor: '#eab308',
    badgeText: '3D',
    maxHp: 185,
    speed: 11.2,
    damage: 24,
    fireRate: 2.2,
    armor: 14,
    abilities: {
      primary: { key: 'LMB', name: 'Banana Blaster', cooldown: 0.42, summary: 'Curving banana bolt', color: '#eab308' },
      secondary: { key: 'RMB', name: 'Potassium Mortar', cooldown: 3.4, summary: 'Explosive bunch AoE', color: '#f59e0b' },
      utility: { key: 'Shift', name: 'Gorilla Leap', cooldown: 4.5, summary: 'Smash leap forward', color: '#ca8a04' },
      special: { key: 'R', name: 'Peel Barrage', cooldown: 7.5, summary: '8 homing bananas', color: '#facc15' },
    },
  },
  {
    id: 'commander',
    name: 'Commander',
    role: 'Tactical Rifleman',
    tagline: 'Balanced trooper with twin pulse blasters, piercing rounds, and an invincible roll.',
    accentColor: '#f97316',
    badgeText: '3D',
    maxHp: 130,
    speed: 12.2,
    damage: 14,
    fireRate: 5.5,
    armor: 6,
    abilities: {
      primary: { key: 'LMB', name: 'Twin Pulse', cooldown: 0.18, summary: 'Rapid dual blasters', color: '#f97316' },
      secondary: { key: 'RMB', name: 'Phase Piercer', cooldown: 2.8, summary: 'Armor-piercing beam', color: '#38bdf8' },
      utility: { key: 'Shift', name: 'Tactical Roll', cooldown: 3.2, summary: 'Quick dodge roll', color: '#94a3b8' },
      special: { key: 'R', name: 'Suppressive Fan', cooldown: 6.5, summary: '10-round crit volley', color: '#fb923c' },
    },
  },
  {
    id: 'flatjack',
    name: 'Flatjack',
    role: '2D Cutout Mage',
    tagline: 'A completely flat 2D sprite trapped in 3D—you always only see his smiling front!',
    accentColor: '#06b6d4',
    badgeText: '2D in 3D',
    maxHp: 118,
    speed: 13.0,
    damage: 17,
    fireRate: 3.8,
    armor: 4,
    isBillboard2D: true,
    abilities: {
      primary: { key: 'LMB', name: 'Ink Dart', cooldown: 0.26, summary: 'Crisp 2D star bolt', color: '#06b6d4' },
      secondary: { key: 'RMB', name: 'Paper Shuriken', cooldown: 3.0, summary: 'Returning star blade', color: '#22d3ee' },
      utility: { key: 'Shift', name: 'Fold Slip', cooldown: 3.0, summary: 'Paper-thin dash', color: '#e2e8f0' },
      special: { key: 'R', name: 'Sticker Storm', cooldown: 7.0, summary: 'Radial ring of 12 stars', color: '#f472b6' },
    },
  },
  {
    id: 'pyroclast',
    name: 'Pyroclast',
    role: 'Artificer',
    tagline: 'Hovering solar mage conjuring plasma orbs, cryo blasts, and sky-shattering meteors.',
    accentColor: '#ef4444',
    badgeText: '3D',
    maxHp: 115,
    speed: 11.8,
    damage: 28,
    fireRate: 1.7,
    armor: 4,
    abilities: {
      primary: { key: 'LMB', name: 'Solar Bolt', cooldown: 0.56, summary: 'Explosive ember orb', color: '#ef4444' },
      secondary: { key: 'RMB', name: 'Magma Nova', cooldown: 4.0, summary: 'Wide fire detonation', color: '#f97316' },
      utility: { key: 'Shift', name: 'Rift Blink', cooldown: 4.2, summary: 'Phase teleport surge', color: '#a855f7' },
      special: { key: 'R', name: 'Starfall', cooldown: 8.5, summary: '6 scorching blasts', color: '#fbbf24' },
    },
  },
  {
    id: 'volt9',
    name: 'Volt-9',
    role: 'Arc Automaton',
    tagline: 'Heavy electric unit that chains lightning through crowds and unleashes EMP pulses.',
    accentColor: '#3b82f6',
    badgeText: '3D',
    maxHp: 165,
    speed: 10.8,
    damage: 18,
    fireRate: 3.0,
    armor: 16,
    abilities: {
      primary: { key: 'LMB', name: 'Arc Welder', cooldown: 0.33, summary: 'Chaining shock bolt', color: '#3b82f6' },
      secondary: { key: 'RMB', name: 'Rail Lance', cooldown: 3.8, summary: 'Instant high-volt piercer', color: '#60a5fa' },
      utility: { key: 'Shift', name: 'Surge Thruster', cooldown: 3.8, summary: 'Boosted power slide', color: '#38bdf8' },
      special: { key: 'R', name: 'EMP Ring', cooldown: 7.5, summary: 'Massive electric nova', color: '#93c5fd' },
    },
  },
  {
    id: 'vesper',
    name: 'Vesper',
    role: 'Huntress',
    tagline: 'Nimble energy-bow ranger firing homing arrows, blinking through danger effortlessly.',
    accentColor: '#8b5cf6',
    badgeText: '3D',
    maxHp: 105,
    speed: 13.6,
    damage: 19,
    fireRate: 3.1,
    armor: 2,
    abilities: {
      primary: { key: 'LMB', name: 'Seek Arrow', cooldown: 0.32, summary: 'Homing plasma arrow', color: '#8b5cf6' },
      secondary: { key: 'RMB', name: 'Tri-Volley', cooldown: 2.6, summary: '3-arrow fan spread', color: '#a78bfa' },
      utility: { key: 'Shift', name: 'Phase Step', cooldown: 2.8, summary: 'Instant crisp blink', color: '#c4b5fd' },
      special: { key: 'R', name: 'Prism Flurry', cooldown: 6.8, summary: '10 homing darts', color: '#e879f9' },
    },
  },
  {
    id: 'brutex',
    name: 'Brute-X',
    role: 'Exo-Mech',
    tagline: 'Walking crimson fortress spraying heavy flak shells and soaking punishing boss hits.',
    accentColor: '#dc2626',
    badgeText: '3D',
    maxHp: 220,
    speed: 9.8,
    damage: 11,
    fireRate: 1.55,
    armor: 24,
    abilities: {
      primary: { key: 'LMB', name: 'Flak Cannon', cooldown: 0.62, summary: '5-pellet shotgun blast', color: '#dc2626' },
      secondary: { key: 'RMB', name: 'Heavy Shell', cooldown: 3.5, summary: 'Siege rocket blast', color: '#f97316' },
      utility: { key: 'Shift', name: 'Jet Ram', cooldown: 4.4, summary: 'Armored charge forward', color: '#ef4444' },
      special: { key: 'R', name: 'Salvo Pods', cooldown: 8.0, summary: '6 shoulder rockets', color: '#facc15' },
    },
  },
  {
    id: 'myco',
    name: 'Myco',
    role: 'Spore Alchemist',
    tagline: 'Alien mushroom knight launching toxic spore volleys and explosive fungal blooms.',
    accentColor: '#10b981',
    badgeText: '3D',
    maxHp: 145,
    speed: 11.6,
    damage: 20,
    fireRate: 2.7,
    armor: 8,
    abilities: {
      primary: { key: 'LMB', name: 'Spore Dart', cooldown: 0.36, summary: 'Bio-glowing bolt', color: '#10b981' },
      secondary: { key: 'RMB', name: 'Toxic Bomb', cooldown: 3.4, summary: 'Expanding spore blast', color: '#34d399' },
      utility: { key: 'Shift', name: 'Cap Bounce', cooldown: 3.5, summary: 'High springy hop-dash', color: '#6ee7b7' },
      special: { key: 'R', name: 'Bloom Nova', cooldown: 7.2, summary: 'Healing & damage burst', color: '#4ade80' },
    },
  },
];

export function getSurvivorDef(id: SurvivorId): SurvivorDef {
  return SURVIVORS.find((s) => s.id === id) || SURVIVORS[0];
}

export const ITEMS: ItemDef[] = [
  { id: 'hoof', name: 'Goat Hoof', rarity: 'common', shortEffect: '+16% Move Speed', color: '#d97706', icon: 'H' },
  { id: 'syringe', name: 'Pulse Syringe', rarity: 'common', shortEffect: '+18% Fire Rate', color: '#38bdf8', icon: 'S' },
  { id: 'glasses', name: 'Crit Optics', rarity: 'common', shortEffect: '+14% Crit Chance', color: '#ef4444', icon: 'C' },
  { id: 'medkit', name: 'Field Medkit', rarity: 'common', shortEffect: '+4 HP / sec', color: '#22c55e', icon: 'M' },
  { id: 'plate', name: 'Alloy Plate', rarity: 'common', shortEffect: '+4 Armor', color: '#94a3b8', icon: 'A' },
  { id: 'drink', name: 'Vita Tonic', rarity: 'common', shortEffect: '+35 Max HP', color: '#10b981', icon: 'V' },
  { id: 'missile', name: 'Micro Missile', rarity: 'uncommon', shortEffect: '20% Homing Rocket', color: '#f97316', icon: 'R' },
  { id: 'ukulele', name: 'Arc Coil', rarity: 'uncommon', shortEffect: '22% Chain Lightning', color: '#60a5fa', icon: 'L' },
  { id: 'gasoline', name: 'Pyro Canister', rarity: 'common', shortEffect: 'Blast on Kill', color: '#fb923c', icon: 'F' },
  { id: 'feather', name: 'Sky Feather', rarity: 'uncommon', shortEffect: '+1 Extra Jump', color: '#c084fc', icon: 'J' },
];

export function getItemDef(id: ItemId): ItemDef {
  return ITEMS.find((i) => i.id === id) || ITEMS[0];
}

export const STAGE_THEMES: StageTheme[] = [
  {
    index: 0,
    name: 'Bonk Meadow',
    subtitle: 'Green Hills',
    skyTop: 0x2563eb,
    skyHorizon: 0x93e5ff,
    fogColor: 0x7dd3fc,
    fogDensity: 0.0034,
    groundBase: '#4da83b',
    groundAccent: '#65c447',
    rockColor: 0x7c8594,
    treeTrunk: 0x784421,
    treeFoliage: 0x16a34a,
    accentGlow: 0xfacc15,
    keyLightColor: 0xfff8dc,
    keyLightIntensity: 2.35,
    hemiSky: 0x93e5ff,
    hemiGround: 0x3b7a2f,
    bossName: 'BIG ROCK GUY',
  },
  {
    index: 1,
    name: 'Taco Desert',
    subtitle: 'Canyon Mesa',
    skyTop: 0x3b82f6,
    skyHorizon: 0xfde047,
    fogColor: 0xfcd34d,
    fogDensity: 0.0036,
    groundBase: '#e08b36',
    groundAccent: '#f2ab4e',
    rockColor: 0xb45309,
    treeTrunk: 0x6b3e26,
    treeFoliage: 0x65a30d,
    accentGlow: 0x38bdf8,
    keyLightColor: 0xfff3c4,
    keyLightIntensity: 2.5,
    hemiSky: 0xffe49e,
    hemiGround: 0x9a4b1a,
    bossName: 'MAGMA CHONK',
  },
  {
    index: 2,
    name: 'Slushy Peaks',
    subtitle: 'Frost Ridge',
    skyTop: 0x312e81,
    skyHorizon: 0xa5f3fc,
    fogColor: 0x67e8f9,
    fogDensity: 0.0038,
    groundBase: '#93c5fd',
    groundAccent: '#dbeafe',
    rockColor: 0x475569,
    treeTrunk: 0x334155,
    treeFoliage: 0x06b6d4,
    accentGlow: 0xf472b6,
    keyLightColor: 0xf0f9ff,
    keyLightIntensity: 2.45,
    hemiSky: 0xe0f2fe,
    hemiGround: 0x475569,
    bossName: 'FROST TITAN',
  },
];

export function getStageTheme(stageNumber: number): StageTheme {
  return STAGE_THEMES[(stageNumber - 1) % STAGE_THEMES.length];
}

export function getDifficultyInfo(elapsedSeconds: number, stage: number): {
  label: string;
  level: number;
  scale: number;
} {
  const effective = elapsedSeconds + (stage - 1) * 90;
  const level = Math.max(1, Math.floor(effective / 32) + 1);
  let label = 'Easy';
  if (effective >= 420) label = 'Impossible';
  else if (effective >= 300) label = 'Insane';
  else if (effective >= 210) label = 'Very Hard';
  else if (effective >= 120) label = 'Hard';
  else if (effective >= 55) label = 'Medium';
  return {
    label,
    level,
    scale: 1 + (level - 1) * 0.24 + (stage - 1) * 0.35,
  };
}

const RECORDS_KEY = 'driftfall_records_v1';

export function loadBestRecords(): BestRecords {
  try {
    const raw = localStorage.getItem(RECORDS_KEY);
    if (!raw) return { bestStage: 1, bestKills: 0, bestTime: 0, totalRuns: 0 };
    const p = JSON.parse(raw) as Partial<BestRecords>;
    return {
      bestStage: Number(p.bestStage) || 1,
      bestKills: Number(p.bestKills) || 0,
      bestTime: Number(p.bestTime) || 0,
      totalRuns: Number(p.totalRuns) || 0,
    };
  } catch {
    return { bestStage: 1, bestKills: 0, bestTime: 0, totalRuns: 0 };
  }
}

export function saveBestRecords(stage: number, kills: number, elapsed: number): BestRecords {
  const current = loadBestRecords();
  const next: BestRecords = {
    bestStage: Math.max(current.bestStage, stage),
    bestKills: Math.max(current.bestKills, kills),
    bestTime: Math.max(current.bestTime, Math.floor(elapsed)),
    totalRuns: current.totalRuns + 1,
  };
  try {
    localStorage.setItem(RECORDS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  return next;
}
