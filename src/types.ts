export type KillerId = 'kaneki';
export type ActId = 'act1' | 'act2' | 'act3';
export type SlotId = 'SELF' | 'BARRIER' | 'MELEE' | 'MID' | 'BACK';
export type EnemySlotId = 'MELEE' | 'MID' | 'BACK';
export type CardType = 'ATTACK' | 'SKILL';
export type CardRarity = 'BASIC' | 'COMMON' | 'UNCOMMON' | 'RARE';
export type BorderStyle = 'kagune_crimson' | 'kagune_evolved_gold';

export type AssetCategory =
  | 'background'
  | 'killer'
  | 'barrier'
  | 'enemy_melee'
  | 'enemy_mid'
  | 'enemy_back'
  | 'card_art';

export interface AnchorPoint {
  x: number;
  y: number;
}

export interface ManifestAssetEntry {
  path: string;
  category: AssetCategory;
  width: number;
  height: number;
  anchor?: AnchorPoint;
  label: string;
}

export interface AssetManifest {
  version: string;
  stage: {
    width: number;
    height: number;
    groundY: number;
    defaultAnchor: AnchorPoint;
    breathingFps: number;
  };
  assets: Record<string, ManifestAssetEntry>;
}

export interface ActData {
  id: ActId;
  name: string;
  bgKey: string;
  lore: string;
}

export interface CardEvolvedData {
  name?: string;
  damage?: number;
  block?: number;
  healOnHit?: number;
  rangeLabel?: string;
  targetSlots?: SlotId[];
  desc?: string;
}

export interface CardData {
  id: string;
  name: string;
  cost: number;
  type: CardType;
  rarity: CardRarity;
  artKey: string;
  rangeLabel: string;
  targetSlots: SlotId[];
  damage?: number;
  block?: number;
  isDevour?: boolean;
  healOnHit?: number;
  hungerGain?: number;
  rcGain?: number;
  isPull?: boolean;
  enchantment?: string;
  desc: string;
  evolved?: CardEvolvedData;
}

export interface RuntimeCard extends CardData {
  isEvolved: boolean;
}

export interface KillerData {
  id: KillerId;
  name: string;
  title: string;
  hp: number;
  maxHp: number;
  energy: number;
  spriteKey: string;
  accentColor: string;
  secondaryColor: string;
  borderStyle: BorderStyle;
  mechanicBadge: string;
  passiveDesc: string;
  hand: CardData[];
}

export interface BarrierData {
  id: string;
  name: string;
  hp: number;
  maxHp: number;
  spriteKey: string;
  statusText: string;
}

export interface EnemyData {
  id: string;
  name: string;
  hp: number;
  maxHp: number;
  block: number;
  spriteKey: string;
  intent: string;
}

export interface EncounterSlotData {
  slot: EnemySlotId;
  slotLabel: string;
  x: number;
  enemy: EnemyData;
}

export interface GameData {
  acts: ActData[];
  characters: Record<KillerId, KillerData>;
  stageEncounter: {
    barrier: BarrierData;
    slots: EncounterSlotData[];
  };
}

export type AssetStatus = 'loading' | 'loaded' | 'placeholder';

export interface ResolvedAsset {
  key: string;
  entry: ManifestAssetEntry;
  status: AssetStatus;
  realUrl: string | null;
  placeholderUrl: string;
  errorMessage?: string;
}

export interface RuntimeEnemy extends EnemyData {
  slot: EnemySlotId;
  slotLabel: string;
  bleed: number;
  vulnerable: number;
  stunned: boolean;
  hitFlash: number;
}

export interface RuntimeKiller {
  id: KillerId;
  hp: number;
  maxHp: number;
  energy: number;
  maxEnergy: number;
  block: number;
  vigor: number;
  thornsBleed: number;
  hunger: number;
  maxHunger: number;
  rcCells: number;
  rcThreshold: number;
  kakujaAwakened: boolean;
}

export interface AssetCounts {
  loaded: number;
  placeholder: number;
  total: number;
}
