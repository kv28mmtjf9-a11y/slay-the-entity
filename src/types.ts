export type KillerId = 'kaneki';
export type ActId = 'act1' | 'act2' | 'act3';
export type SlotId = 'SELF' | 'BARRIER' | 'MELEE' | 'MID' | 'BACK' | 'ALL';
export type EnemySlotId = 'MELEE' | 'MID' | 'BACK';
export type CardType = 'ATTACK' | 'SKILL' | 'STATUS';
export type CardRarity = 'BASIC' | 'COMMON' | 'UNCOMMON' | 'RARE' | 'STATUS';
export type BorderStyle = 'kagune_crimson' | 'kagune_evolved_gold' | 'status_curse';
export type ComboState = 'IDLE_LEFT' | 'COMBO_ENGAGED';
export type PileKind = 'draw' | 'discard' | 'exhaust' | 'deck';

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

export interface RelicData {
  id: string;
  icon: string;
  name: string;
  desc: string;
}

export interface CardEvolvedData {
  name?: string;
  damage?: number;
  hits?: number;
  bleed?: number;
  block?: number;
  healOnHit?: number;
  rangeLabel?: string;
  targetSlots?: SlotId[];
  desc?: string;
}

export interface CardData {
  id: string;
  archetype?: string;
  name: string;
  cost: number;
  type: CardType;
  rarity: CardRarity;
  artKey: string;
  rangeLabel: string;
  targetSlots: SlotId[];
  damage?: number;
  hits?: number;
  enragedDamage?: number;
  enragedHits?: number;
  bleed?: number;
  block?: number;
  thorns?: number;
  isDevour?: boolean;
  isLeap?: boolean;
  isPull?: boolean;
  backstabBonus?: number;
  drawIfEnraged?: number;
  healOnHit?: number;
  hungerGain?: number;
  rcGain?: number;
  kaguneMark?: boolean;
  enterEnraged?: number;
  selfHpCost?: number;
  energyGain?: number;
  drawCards?: number;
  exhaust?: boolean;
  wallBounceBonus?: number;
  refundEnergyOnBounce?: number;
  detonateBleedMult?: number;
  moriThresholdPct?: number;
  moriMaxHpGain?: number;
  cutIn?: boolean;
  cutInTitle?: string;
  cutInSub?: string;
  enchantment?: string;
  onomatopoeia?: string;
  hitstopFrames?: number;
  keepComboPosition?: boolean;
  desc: string;
  evolved?: CardEvolvedData;
}

export interface RuntimeCard extends CardData {
  uid: string;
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
  awakenedSpriteKey: string;
  accentColor: string;
  secondaryColor: string;
  borderStyle: BorderStyle;
  mechanicBadge: string;
  passiveDesc: string;
  relics: RelicData[];
  deck: CardData[];
}

export interface BarrierData {
  id: string;
  name: string;
  hp: number;
  maxHp: number;
  spriteKey: string;
  statusText: string;
}

export type EnemyIntentType = 'ATTACK_REPAIR' | 'FLASHLIGHT_BLIND' | 'GENERATOR_BUFF';

export interface EnemyData {
  id: string;
  name: string;
  hp: number;
  maxHp: number;
  block: number;
  spriteKey: string;
  intentType: EnemyIntentType;
  intentDmg: number;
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
  strength: number;
  marked: boolean;
  stunned: boolean;
  hitFlash: number;
}

export interface OfferingSlot {
  id: string;
  icon: string;
  name: string;
  desc: string;
  used: boolean;
}

export interface RuntimeKiller {
  id: KillerId;
  hp: number;
  maxHp: number;
  energy: number;
  maxEnergy: number;
  block: number;
  thorns: number;
  enragedTurns: number;
  backstabBonus: number;
  hunger: number;
  maxHunger: number;
  rcCells: number;
  rcThreshold: number;
  kakujaAwakened: boolean;
  comboState: ComboState;
  comboHits: number;
  currentX: number;
}

export interface AssetCounts {
  loaded: number;
  placeholder: number;
  total: number;
}
