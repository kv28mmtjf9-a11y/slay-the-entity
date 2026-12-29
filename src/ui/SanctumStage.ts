import { AssetManager } from '../core/AssetManager';
import type {
  ActData,
  ActId,
  AssetCounts,
  CardData,
  EnemySlotId,
  GameData,
  OfferingSlot,
  PileKind,
  RuntimeCard,
  RuntimeEnemy,
  RuntimeKiller,
  SlotId
} from '../types';
import { getCardFrameSvg, getFallbackCorridorSvg } from './CardFrameSvg';
import { createCutInFallbackSvg, createStatusCardPlaceholderUrl } from './ComicPlaceholders';

const STAGE_W = 1280;
const STAGE_H = 720;
const GROUND_Y = 492;
const KILLER_IDLE_X = 220;

const SLOT_X: Record<Exclude<SlotId, 'SELF' | 'ALL'>, number> = {
  BARRIER: 505,
  MELEE: 745,
  MID: 935,
  BACK: 1125
};

const ENEMY_SLOT_ORDER: EnemySlotId[] = ['MELEE', 'MID', 'BACK'];
const ENEMY_SLOT_LABEL: Record<EnemySlotId, string> = {
  MELEE: 'MELEE 前排',
  MID: 'MID 中排',
  BACK: 'BACK 後排'
};

const ACT_SHORT_LABEL: Record<ActId, string> = {
  act1: '第I章:記憶裂隙',
  act2: '第II章:斷鉤黑霧廊',
  act3: '最終章:血肉母巢'
};

const BREATHE_Y = [1.0, 1.009, 1.019, 1.028, 1.033, 1.027, 1.017, 1.007, 0.997, 0.992, 0.994, 0.998];
const BREATHE_X = [1.0, 0.997, 0.993, 0.989, 0.987, 0.99, 0.994, 0.998, 1.002, 1.004, 1.002, 1.001];

const STATUS_BLIND_TEMPLATE: CardData = {
  id: 'status_blind',
  archetype: '干擾狀態',
  name: '惡靈強光致盲',
  cost: 1,
  type: 'STATUS',
  rarity: 'STATUS',
  artKey: '__status_blind__',
  rangeLabel: '干擾狀態 • 消耗',
  targetSlots: ['SELF'],
  exhaust: true,
  onomatopoeia: 'CLEAR!',
  hitstopFrames: 0,
  keepComboPosition: false,
  desc: '鬼神強光干擾！花費 1 能量移除（消耗）此牌，否則留存棄牌堆干擾抽牌。'
};

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function shuffle<T>(arr: T[]): T[] {
  const out = arr.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

interface BreathingTarget {
  el: HTMLElement;
  phase: number;
  amp: number;
}

export class SanctumStage {
  private root: HTMLElement;
  private data: GameData;
  private assets: AssetManager;

  private activeActId: ActId = 'act2';
  private killerState!: RuntimeKiller;
  private offerings: OfferingSlot[] = [];

  private masterDeck: RuntimeCard[] = [];
  private drawPile: RuntimeCard[] = [];
  private hand: RuntimeCard[] = [];
  private discardPile: RuntimeCard[] = [];
  private exhaustPile: RuntimeCard[] = [];

  private barrierHp = 40;
  private barrierMaxHp = 40;
  private enemies: RuntimeEnemy[] = [];

  private bloodpoints = 120;
  private turn = 1;
  private wave = 1;
  private uidSeq = 1;
  private isBusy = false;

  private hoveredCardUid: string | null = null;
  private selectedCardUid: string | null = null;
  private showAnchors = false;
  private openPileModal: PileKind | null = null;
  private toastTimer: number | null = null;
  private stageScale = 1;
  private statusBlindUrl = createStatusCardPlaceholderUrl();

  // DOM refs
  private viewportEl!: HTMLElement;
  private stageEl!: HTMLElement;
  private bgImgEl!: HTMLImageElement;
  private redStainEl!: SVGSVGElement;
  private topHpEl!: HTMLElement;
  private topDeckEl!: HTMLElement;
  private offeringsEl!: HTMLElement;
  private chapterBannerEl!: HTMLElement;
  private turnPillEl!: HTMLElement;
  private fpsTextEl!: HTMLElement;
  private fpsDotEl!: HTMLElement;
  private comboCounterEl!: HTMLElement;
  private comboNumEl!: HTMLElement;
  private energyOrbEl!: HTMLElement;
  private energyValEl!: HTMLElement;
  private secondaryOrbEl!: HTMLElement;
  private drawNumEl!: HTMLElement;
  private discardNumEl!: HTMLElement;
  private exhaustNumEl!: HTMLElement;
  private endTurnBtn!: HTMLButtonElement;
  private unitsLayerEl!: HTMLElement;
  private debugOverlayEl!: HTMLElement;
  private arcOverlayEl!: SVGSVGElement;
  private vfxLayerEl!: HTMLElement;
  private cutInEl!: HTMLElement;
  private pileModalBackdrop!: HTMLElement;
  private pileModalTitle!: HTMLElement;
  private pileModalGrid!: HTMLElement;
  private victoryOverlay!: HTMLElement;
  private handFanEl!: HTMLElement;
  private toastEl!: HTMLElement;
  private cancelBannerEl!: HTMLElement;
  private assetCountEl!: HTMLElement;
  private actButtons = new Map<ActId, HTMLButtonElement>();
  private btnAnchors!: HTMLButtonElement;
  private btnSilhouette!: HTMLButtonElement;
  private btnRescan!: HTMLButtonElement;

  private breathingTargets: BreathingTarget[] = [];
  private enemySlotNodes = new Map<string, HTMLElement>();
  private killerSlotNode: HTMLElement | null = null;
  private barrierSlotNode: HTMLElement | null = null;

  constructor(root: HTMLElement, data: GameData, assets: AssetManager) {
    this.root = root;
    this.data = data;
    this.assets = assets;

    this.resetCombatState(false);
    this.buildShell();
    this.bindEvents();
    this.renderAll();
    this.updateScale();

    this.assets.onChange((counts) => {
      this.updateAssetCounter(counts);
      this.refreshImages();
      this.renderHand();
    });

    this.assets.subscribeFrame((frame) => {
      this.onDiscreteFrame(frame);
    });
  }

  private getActiveAct(): ActData {
    return this.data.acts.find((a) => a.id === this.activeActId) ?? this.data.acts[0];
  }

  private makeCardInstance(tpl: CardData, evolved: boolean): RuntimeCard {
    const uid = `${tpl.id}#${this.uidSeq}`;
    this.uidSeq += 1;
    if (evolved && tpl.evolved) {
      return {
        ...tpl,
        uid,
        name: tpl.evolved.name ?? tpl.name,
        damage: tpl.evolved.damage ?? tpl.damage,
        hits: tpl.evolved.hits ?? tpl.hits,
        bleed: tpl.evolved.bleed ?? tpl.bleed,
        block: tpl.evolved.block ?? tpl.block,
        healOnHit: tpl.evolved.healOnHit ?? tpl.healOnHit,
        rangeLabel: tpl.evolved.rangeLabel ?? tpl.rangeLabel,
        targetSlots: tpl.evolved.targetSlots ? [...tpl.evolved.targetSlots] : [...tpl.targetSlots],
        desc: tpl.evolved.desc ?? tpl.desc,
        isEvolved: true
      };
    }
    return {
      ...tpl,
      uid,
      targetSlots: [...tpl.targetSlots],
      isEvolved: false
    };
  }

  private buildRunDeck(): RuntimeCard[] {
    const deckDef = this.data.characters.kaneki.deck;
    const cards: RuntimeCard[] = [];
    for (const tpl of deckDef) {
      const copies = tpl.id === 'kaneki_01' || tpl.id === 'kaneki_02' ? 2 : 1;
      for (let i = 0; i < copies; i += 1) {
        cards.push(this.makeCardInstance(tpl, this.killerState.kakujaAwakened));
      }
    }
    return cards;
  }

  private setupOpeningDraw(curatedFirstWave: boolean): void {
    this.hand = [];
    this.discardPile = [];
    this.exhaustPile = [];
    if (curatedFirstWave) {
      const wantIds = ['kaneki_03', 'kaneki_04', 'kaneki_07', 'kaneki_08', 'kaneki_09'];
      const picked: RuntimeCard[] = [];
      const rest: RuntimeCard[] = [];
      for (const c of this.masterDeck) {
        const idx = wantIds.indexOf(c.id);
        if (idx >= 0) {
          wantIds.splice(idx, 1);
          picked.push(c);
        } else {
          rest.push(c);
        }
      }
      this.hand = picked;
      this.drawPile = shuffle(rest);
    } else {
      this.drawPile = shuffle(this.masterDeck.slice());
      this.drawCards(5, false);
    }
  }

  private spawnWaveEncounter(waveNum: number): void {
    const scale = 1 + (waveNum - 1) * 0.25;
    this.barrierMaxHp = Math.round(this.data.stageEncounter.barrier.maxHp * scale);
    this.barrierHp = this.barrierMaxHp;
    this.enemies = this.data.stageEncounter.slots.map((s) => ({
      ...s.enemy,
      hp: Math.round(s.enemy.hp * scale),
      maxHp: Math.round(s.enemy.maxHp * scale),
      block: Math.round(s.enemy.block * scale),
      intentDmg: Math.round(s.enemy.intentDmg * scale),
      slot: s.slot,
      slotLabel: s.slotLabel,
      bleed: 0,
      vulnerable: 0,
      strength: 0,
      marked: false,
      stunned: false,
      hitFlash: 0
    }));
  }

  private resetCombatState(announce = true): void {
    const kData = this.data.characters.kaneki;
    this.wave = 1;
    this.turn = 1;
    this.bloodpoints = 120;
    this.isBusy = false;
    this.killerState = {
      id: 'kaneki',
      hp: kData.hp,
      maxHp: kData.maxHp,
      energy: kData.energy,
      maxEnergy: kData.energy,
      block: 0,
      thorns: 0,
      enragedTurns: 0,
      backstabBonus: 0,
      hunger: 2,
      maxHunger: 5,
      rcCells: 0,
      rcThreshold: 2,
      kakujaAwakened: false,
      comboState: 'IDLE_LEFT',
      comboHits: 0,
      currentX: KILLER_IDLE_X
    };
    this.offerings = [
      {
        id: 'off_rc',
        icon: '🩸',
        name: '赫包濃縮液',
        desc: '立即獲得 +2 能量並抽 2 張牌',
        used: false
      },
      {
        id: 'off_blood',
        icon: '☠️',
        name: '黑霧血祭瓶',
        desc: '立即回復 12 HP 並獲得 +1 神力赫包',
        used: false
      },
      {
        id: 'off_empty',
        icon: '🧪',
        name: '空供品槽',
        desc: '尚未裝備供品',
        used: true
      }
    ];
    this.masterDeck = this.buildRunDeck();
    this.setupOpeningDraw(true);
    this.spawnWaveEncounter(1);
    this.hoveredCardUid = null;
    this.selectedCardUid = null;
    this.openPileModal = null;

    if (announce && this.stageEl) {
      this.stageEl.classList.remove('kakuja-mode', 'enraged-mode');
      this.victoryOverlay.classList.remove('open');
      this.pileModalBackdrop.classList.remove('open');
      this.renderAll();
      this.showToast('♻️ 已重置戰局 — 12 張 3 大流派牌組就緒！');
    }
  }

  private startNextWave(): void {
    this.wave += 1;
    this.turn = 1;
    this.killerState.energy = this.killerState.maxEnergy;
    this.killerState.block = 0;
    this.killerState.thorns = 0;
    this.killerState.comboState = 'IDLE_LEFT';
    this.killerState.comboHits = 0;
    this.killerState.currentX = KILLER_IDLE_X;
    this.spawnWaveEncounter(this.wave);
    this.setupOpeningDraw(false);
    this.victoryOverlay.classList.remove('open');
    this.selectedCardUid = null;
    this.hoveredCardUid = null;
    this.renderAll();
    this.showToast(`⚔️ 第 ${this.wave} 波鬼神爪牙降臨！（敵人強化 +${(this.wave - 1) * 25}%）`);
  }

  private buildShell(): void {
    this.root.innerHTML = '';

    this.viewportEl = document.createElement('div');
    this.viewportEl.className = 'entity-viewport';

    this.stageEl = document.createElement('div');
    this.stageEl.className = 'entity-stage';

    // Top Bar (StS2 Canonical)
    const topBar = document.createElement('header');
    topBar.className = 'top-bar';

    const leftGroup = document.createElement('div');
    leftGroup.className = 'top-group';
    const nameEl = document.createElement('span');
    nameEl.className = 'top-killer-name';
    nameEl.textContent = '金木研';

    this.topHpEl = document.createElement('span');
    this.topHpEl.className = 'stat-pill hp-pill';

    const goldEl = document.createElement('span');
    goldEl.className = 'stat-pill gold-pill';
    goldEl.textContent = `🩸 ${this.bloodpoints}`;

    this.offeringsEl = document.createElement('div');
    this.offeringsEl.className = 'offering-slots';
    leftGroup.append(nameEl, this.topHpEl, goldEl, this.offeringsEl);

    const midGroup = document.createElement('div');
    midGroup.className = 'top-group';
    this.actButtons.clear();
    for (const act of this.data.acts) {
      const btn = this.makeBarBtn(
        ACT_SHORT_LABEL[act.id] ?? act.name,
        `act-btn ${act.id === this.activeActId ? 'active' : ''}`,
        () => this.switchAct(act.id)
      );
      this.actButtons.set(act.id, btn);
      midGroup.appendChild(btn);
    }

    const rightGroup = document.createElement('div');
    rightGroup.className = 'top-group';

    const deckBtn = document.createElement('button');
    deckBtn.type = 'button';
    this.topDeckEl = deckBtn;
    this.topDeckEl.className = 'stat-pill deck-btn';
    this.topDeckEl.title = '查看總牌庫';
    this.topDeckEl.addEventListener('click', (ev) => {
      ev.stopPropagation();
      this.openPile('deck');
    });

    const mapBtn = this.makeBarBtn('🗺️', 'icon-only', () => {
      const act = this.getActiveAct();
      this.showToast(`🗺️ 惡靈巨塔：${act.name}（第 ${this.wave} 波）`);
    });
    mapBtn.title = '巨塔地圖';

    const divider = document.createElement('span');
    divider.className = 'top-divider';

    this.btnAnchors = this.makeBarBtn('🎯 錨點', '', () => {
      this.showAnchors = !this.showAnchors;
      this.btnAnchors.classList.toggle('active', this.showAnchors);
      this.stageEl.classList.toggle('show-anchors', this.showAnchors);
    });

    this.btnSilhouette = this.makeBarBtn('🎭 剪影', '', () => {
      const next = !this.assets.isForcePlaceholder();
      this.assets.setForcePlaceholder(next);
      this.btnSilhouette.classList.toggle('active', next);
      this.showToast(next ? '🎭 剪影佔位 QA 預覽模式 ON' : '🖼️ 正式立繪顯示模式 ON');
    });

    this.btnRescan = this.makeBarBtn('<span class="btn-icon">🔄</span> 熱替換', '', () => {
      void this.handleRescan();
    });

    const btnReset = this.makeBarBtn('♻️ 重置', '', () => this.resetCombatState(true));

    this.assetCountEl = document.createElement('div');
    this.assetCountEl.className = 'asset-counter';

    rightGroup.append(
      this.topDeckEl,
      mapBtn,
      divider,
      this.btnAnchors,
      this.btnSilhouette,
      this.btnRescan,
      btnReset,
      this.assetCountEl
    );

    topBar.append(leftGroup, midGroup, rightGroup);

    // Backdrop Layer
    const backdropLayer = document.createElement('div');
    backdropLayer.className = 'backdrop-layer';
    backdropLayer.innerHTML = getFallbackCorridorSvg();
    this.bgImgEl = document.createElement('img');
    this.bgImgEl.className = 'bg-act-img';
    this.bgImgEl.alt = '章節背景';
    const bgScrim = document.createElement('div');
    bgScrim.className = 'bg-scrim';
    backdropLayer.append(this.bgImgEl, bgScrim);

    // DBD Dynamic Ground Red Stain Cone Layer
    this.redStainEl = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    this.redStainEl.setAttribute('class', 'red-stain-layer');
    this.redStainEl.setAttribute('viewBox', `0 0 ${STAGE_W} ${STAGE_H}`);

    // Embers
    const emberLayer = document.createElement('div');
    emberLayer.className = 'ember-layer';
    for (let i = 0; i < 18; i += 1) {
      const ember = document.createElement('span');
      ember.className = `ember ${i % 3 === 0 ? 'crimson' : ''}`;
      ember.style.left = `${4 + ((i * 6.9) % 92)}%`;
      ember.style.bottom = `${(i * 19) % 95}px`;
      ember.style.animationDuration = `${4.8 + (i % 5) * 1.3}s`;
      ember.style.animationDelay = `-${(i * 0.7) % 6}s`;
      emberLayer.appendChild(ember);
    }

    // Relic Strip (3 Kaneki DBD Add-ons from JSON)
    const relicStrip = document.createElement('div');
    relicStrip.className = 'relic-strip';
    relicStrip.innerHTML = this.data.characters.kaneki.relics
      .map(
        (r) => `
        <div class="relic-item">
          <span class="relic-icon">${r.icon}</span>
          <span class="relic-name">${r.name}</span>
          <div class="relic-tooltip"><strong>【${r.name}】</strong><br/>${r.desc}</div>
        </div>
      `
      )
      .join('');

    // Turn / Wave / 12F Cadence Pill
    const cadenceEl = document.createElement('div');
    cadenceEl.className = 'turn-cadence-pill';
    this.turnPillEl = document.createElement('span');
    this.fpsDotEl = document.createElement('span');
    this.fpsDotEl.className = 'fps-dot';
    this.fpsTextEl = document.createElement('span');
    this.fpsTextEl.textContent = '12F 01';
    cadenceEl.append(this.turnPillEl, document.createTextNode(' • '), this.fpsDotEl, this.fpsTextEl);

    // Marvel Arcade Combo Counter
    this.comboCounterEl = document.createElement('div');
    this.comboCounterEl.className = 'combo-counter';
    this.comboNumEl = document.createElement('div');
    this.comboNumEl.className = 'combo-num';
    this.comboNumEl.textContent = '0 HITS!';
    const comboSub = document.createElement('div');
    comboSub.className = 'combo-sub';
    comboSub.textContent = 'COMBO ENGAGED';
    this.comboCounterEl.append(this.comboNumEl, comboSub);

    this.chapterBannerEl = document.createElement('div');
    this.chapterBannerEl.className = 'chapter-banner';

    this.toastEl = document.createElement('div');
    this.toastEl.className = 'stage-toast';

    this.arcOverlayEl = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    this.arcOverlayEl.setAttribute('class', 'arc-overlay');
    this.arcOverlayEl.setAttribute('viewBox', `0 0 ${STAGE_W} ${STAGE_H}`);

    this.unitsLayerEl = document.createElement('div');
    this.unitsLayerEl.className = 'units-layer';

    this.debugOverlayEl = this.buildDebugOverlay();
    this.vfxLayerEl = document.createElement('div');
    this.vfxLayerEl.className = 'vfx-layer';

    this.cutInEl = document.createElement('div');
    this.cutInEl.className = 'cutin-overlay';

    this.cancelBannerEl = document.createElement('div');
    this.cancelBannerEl.className = 'cancel-banner';

    // Bottom-Center Fanned Hand Dock
    const handDock = document.createElement('section');
    handDock.className = 'hand-dock';
    const dockBg = document.createElement('div');
    dockBg.className = 'hand-dock-backdrop';
    this.handFanEl = document.createElement('div');
    this.handFanEl.className = 'hand-fan';
    handDock.append(dockBg, this.handFanEl);

    // Bottom-Left StS2 Cluster
    const bottomLeft = document.createElement('div');
    bottomLeft.className = 'sts-bottom-left';
    const orbsCluster = document.createElement('div');
    orbsCluster.className = 'orbs-cluster';

    this.energyOrbEl = document.createElement('div');
    this.energyOrbEl.className = 'energy-orb';
    this.energyValEl = document.createElement('div');
    this.energyValEl.className = 'energy-val';
    const energyLbl = document.createElement('div');
    energyLbl.className = 'energy-lbl';
    energyLbl.textContent = 'ENERGY';
    this.energyOrbEl.append(this.energyValEl, energyLbl);

    this.secondaryOrbEl = document.createElement('div');
    this.secondaryOrbEl.className = 'secondary-orb';
    orbsCluster.append(this.energyOrbEl, this.secondaryOrbEl);

    const drawBtn = document.createElement('button');
    drawBtn.type = 'button';
    drawBtn.className = 'pile-btn';
    this.drawNumEl = document.createElement('span');
    this.drawNumEl.className = 'pile-num';
    drawBtn.append(document.createTextNode('📚 抽牌堆 '), this.drawNumEl);
    drawBtn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      this.openPile('draw');
    });

    bottomLeft.append(orbsCluster, drawBtn);

    // Bottom-Right StS2 Cluster
    const bottomRight = document.createElement('div');
    bottomRight.className = 'sts-bottom-right';

    this.endTurnBtn = document.createElement('button');
    this.endTurnBtn.type = 'button';
    this.endTurnBtn.className = 'end-turn-btn';
    this.endTurnBtn.textContent = '結束回合';
    this.endTurnBtn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      void this.handleEndTurn();
    });

    const rightPilesRow = document.createElement('div');
    rightPilesRow.className = 'right-piles-row';

    const exhaustBtn = document.createElement('button');
    exhaustBtn.type = 'button';
    exhaustBtn.className = 'pile-btn exhaust-btn';
    this.exhaustNumEl = document.createElement('span');
    exhaustBtn.append(document.createTextNode('💨 消耗 '), this.exhaustNumEl);
    exhaustBtn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      this.openPile('exhaust');
    });

    const discardBtn = document.createElement('button');
    discardBtn.type = 'button';
    discardBtn.className = 'pile-btn';
    this.discardNumEl = document.createElement('span');
    this.discardNumEl.className = 'pile-num';
    discardBtn.append(document.createTextNode('🗑️ 棄牌堆 '), this.discardNumEl);
    discardBtn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      this.openPile('discard');
    });

    rightPilesRow.append(exhaustBtn, discardBtn);
    bottomRight.append(this.endTurnBtn, rightPilesRow);

    // Pile Viewer Modal
    this.pileModalBackdrop = document.createElement('div');
    this.pileModalBackdrop.className = 'pile-modal-backdrop';
    this.pileModalBackdrop.innerHTML = `
      <div class="pile-modal">
        <div class="pile-modal-header">
          <div class="pile-modal-title">牌堆檢視</div>
          <button type="button" class="pile-modal-close">✕ 關閉</button>
        </div>
        <div class="pile-modal-grid"></div>
      </div>
    `;
    this.pileModalTitle = this.pileModalBackdrop.querySelector('.pile-modal-title') as HTMLElement;
    this.pileModalGrid = this.pileModalBackdrop.querySelector('.pile-modal-grid') as HTMLElement;
    const closeBtn = this.pileModalBackdrop.querySelector('.pile-modal-close') as HTMLButtonElement;
    closeBtn.addEventListener('click', () => this.closePile());
    this.pileModalBackdrop.addEventListener('click', (ev) => {
      if (ev.target === this.pileModalBackdrop) this.closePile();
    });

    // Victory Wave Overlay
    this.victoryOverlay = document.createElement('div');
    this.victoryOverlay.className = 'victory-overlay';
    this.victoryOverlay.innerHTML = `
      <div class="victory-box">
        <div class="victory-title">☠️ 本波鬼神爪牙已全數吞噬！</div>
        <div class="victory-sub">已保留所有【半赫者進化】與永久最大生命強化</div>
        <div class="victory-actions">
          <button type="button" class="end-turn-btn" id="btn-next-wave">⚔️ 下一波鬼神爪牙</button>
          <button type="button" class="bar-btn" id="btn-reset-run" style="padding:10px 18px;font-size:13px;">♻️ 重置本局</button>
        </div>
      </div>
    `;
    (this.victoryOverlay.querySelector('#btn-next-wave') as HTMLButtonElement).addEventListener(
      'click',
      () => this.startNextWave()
    );
    (this.victoryOverlay.querySelector('#btn-reset-run') as HTMLButtonElement).addEventListener(
      'click',
      () => this.resetCombatState(true)
    );

    this.stageEl.append(
      backdropLayer,
      this.redStainEl,
      emberLayer,
      relicStrip,
      cadenceEl,
      this.comboCounterEl,
      this.chapterBannerEl,
      this.toastEl,
      this.arcOverlayEl,
      this.unitsLayerEl,
      this.debugOverlayEl,
      this.vfxLayerEl,
      this.cancelBannerEl,
      handDock,
      bottomLeft,
      bottomRight,
      topBar,
      this.cutInEl,
      this.pileModalBackdrop,
      this.victoryOverlay
    );

    this.viewportEl.appendChild(this.stageEl);
    this.root.appendChild(this.viewportEl);
  }

  private buildDebugOverlay(): HTMLElement {
    const overlay = document.createElement('div');
    overlay.className = 'debug-overlay';
    const gLine = document.createElement('div');
    gLine.className = 'debug-ground-line';
    gLine.innerHTML = `<span class="debug-ground-label">GROUND_Y = ${GROUND_Y}px | ANCHOR = (0.5, 0.92)</span>`;
    overlay.appendChild(gLine);

    const points = [
      { label: 'PLAYER', x: KILLER_IDLE_X },
      { label: 'BARRIER', x: SLOT_X.BARRIER },
      { label: 'MELEE', x: SLOT_X.MELEE },
      { label: 'MID', x: SLOT_X.MID },
      { label: 'BACK', x: SLOT_X.BACK }
    ];

    for (const pt of points) {
      const marker = document.createElement('div');
      marker.className = 'debug-marker';
      marker.style.left = `${pt.x}px`;
      marker.innerHTML = `
        <div class="debug-v-guide"></div>
        <svg class="debug-crosshair" viewBox="0 0 28 28">
          <circle cx="14" cy="14" r="9" fill="none" stroke="#ff5a1f" stroke-width="2"/>
          <line x1="0" y1="14" x2="28" y2="14" stroke="#fde047" stroke-width="2"/>
          <line x1="14" y1="0" x2="14" y2="28" stroke="#fde047" stroke-width="2"/>
          <circle cx="14" cy="14" r="2.5" fill="#fff"/>
        </svg>
        <div class="debug-coord-tag">${pt.label} (${pt.x}, ${GROUND_Y})</div>
      `;
      overlay.appendChild(marker);
    }
    return overlay;
  }

  private makeBarBtn(html: string, extraClass: string, onClick: () => void): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `bar-btn ${extraClass}`.trim();
    btn.innerHTML = html;
    btn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      onClick();
    });
    return btn;
  }

  private bindEvents(): void {
    window.addEventListener('resize', () => this.updateScale());
    window.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape') {
        if (this.openPileModal) this.closePile();
        else if (this.selectedCardUid) {
          this.selectedCardUid = null;
          this.updateTargetingVisuals();
        }
      } else if (ev.key.toLowerCase() === 'r' && !ev.ctrlKey && !ev.metaKey) {
        this.resetCombatState(true);
      }
    });

    this.stageEl.addEventListener('click', (ev) => {
      const target = ev.target as HTMLElement;
      if (
        this.selectedCardUid &&
        !target.closest('.comic-card') &&
        !target.closest('.unit-slot.targetable') &&
        !target.closest('.top-bar')
      ) {
        this.selectedCardUid = null;
        this.updateTargetingVisuals();
      }
    });
  }

  private updateScale(): void {
    this.stageScale = Math.min(window.innerWidth / STAGE_W, window.innerHeight / STAGE_H);
    this.stageEl.style.setProperty('--stage-scale', this.stageScale.toFixed(4));
    this.stageEl.style.transform = `scale(${this.stageScale.toFixed(4)})`;
  }

  private switchAct(actId: ActId): void {
    if (this.activeActId === actId) return;
    this.activeActId = actId;
    for (const [id, btn] of this.actButtons.entries()) {
      btn.classList.toggle('active', id === actId);
    }
    this.renderBackdrop();
    this.showToast(`🌌 已切換章節背景：${this.getActiveAct().name}`);
  }

  private async handleRescan(): Promise<void> {
    this.btnRescan.classList.remove('spinning');
    void this.btnRescan.offsetWidth;
    this.btnRescan.classList.add('spinning');
    const counts = await this.assets.rescanAssets();
    this.updateAssetCounter(counts);
    this.refreshImages();
    this.renderHand();
    this.showToast(`🔄 PNG 熱替換重掃：已載入 ${counts.loaded} ｜ 剪影 ${counts.placeholder}`);
  }

  private renderOfferings(): void {
    this.offeringsEl.innerHTML = '';
    for (const off of this.offerings) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `offering-slot ${off.id === 'off_empty' ? 'empty' : off.used ? 'used' : 'filled'}`;
      btn.textContent = off.icon;
      btn.title = `${off.name}：${off.desc}`;
      if (!off.used && off.id !== 'off_empty') {
        btn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          void this.useOffering(off);
        });
      }
      this.offeringsEl.appendChild(btn);
    }
  }

  private async useOffering(off: OfferingSlot): Promise<void> {
    if (this.isBusy || off.used) return;
    off.used = true;
    const ks = this.killerState;

    if (off.id === 'off_rc') {
      ks.energy += 2;
      this.drawCards(2, true);
      this.spawnFloater(ks.currentX, 240, '+2 能量 / 抽 2 張', 'buff');
      this.spawnComicSfx(ks.currentX, 290, 'BOOST!');
      this.triggerFlash('orange');
      this.showToast('🩸 使用供品【赫包濃縮液】：+2 能量並抽 2 張牌！');
    } else if (off.id === 'off_blood') {
      const healed = this.healKiller(12);
      ks.rcCells += 1;
      this.spawnFloater(ks.currentX + 20, 196, '+1 神力赫包', 'rc');
      this.triggerFlash('crimson');
      this.showToast(`☠️ 使用供品【黑霧血祭瓶】：回復 ${healed} HP 並 +1 神力赫包！`);
      if (ks.rcCells >= ks.rcThreshold && !ks.kakujaAwakened) {
        await this.triggerKakujaEvolution();
      }
    }

    this.renderOfferings();
    this.syncHudBars();
    this.syncUnitHudInPlace();
    this.renderHand();
  }

  private getKillerActiveSpriteKey(): string {
    const isAwakenedForm = this.killerState.enragedTurns > 0 || this.killerState.kakujaAwakened;
    if (isAwakenedForm) {
      if (this.assets.isForcePlaceholder() || this.assets.isRealPngLoaded('kaneki_awakened')) {
        return 'kaneki_awakened';
      }
    }
    return 'kaneki_idle';
  }

  private syncKillerSpriteForm(): void {
    const isAwakenedForm = this.killerState.enragedTurns > 0 || this.killerState.kakujaAwakened;
    this.stageEl.classList.toggle('enraged-mode', this.killerState.enragedTurns > 0);
    this.stageEl.classList.toggle('kakuja-mode', this.killerState.kakujaAwakened);
    if (!this.killerSlotNode) return;
    this.killerSlotNode.classList.toggle('aura-on', isAwakenedForm);
    this.killerSlotNode.classList.toggle('combo-engaged', this.killerState.comboState === 'COMBO_ENGAGED');
    this.killerSlotNode.style.left = `${this.killerState.currentX}px`;

    const key = this.getKillerActiveSpriteKey();
    const asset = this.assets.getAsset(key);
    const wrap = this.killerSlotNode.querySelector('.unit-sprite-wrap') as HTMLElement | null;
    const img = this.killerSlotNode.querySelector('.unit-sprite-img') as HTMLImageElement | null;
    if (wrap && asset) {
      wrap.style.width = `${asset.entry.width}px`;
      wrap.style.height = `${asset.entry.height}px`;
    }
    if (img) {
      img.dataset.assetKey = key;
      const url = this.assets.getAssetUrl(key);
      if (url && img.src !== url) img.src = url;
    }
  }

  private drawCards(count: number, announceShuffle = true): void {
    for (let i = 0; i < count; i += 1) {
      if (this.hand.length >= 9) break;
      if (this.drawPile.length === 0) {
        if (this.discardPile.length === 0) break;
        this.drawPile = shuffle(this.discardPile);
        this.discardPile = [];
        if (announceShuffle) {
          this.showToast('🔄 棄牌堆已重洗入抽牌堆！');
        }
      }
      const next = this.drawPile.pop();
      if (next) this.hand.push(next);
    }
  }

  private async handleEndTurn(): Promise<void> {
    if (this.isBusy || this.areAllEnemiesDead()) return;
    this.isBusy = true;
    this.endTurnBtn.disabled = true;
    this.selectedCardUid = null;
    this.hoveredCardUid = null;
    this.updateTargetingVisuals();

    // Discard remaining hand
    while (this.hand.length > 0) {
      const c = this.hand.pop();
      if (c) this.discardPile.push(c);
    }
    this.renderHand();
    this.syncHudBars();

    // 1000-7 SNAP! ending pose + return to IDLE_LEFT
    const ks = this.killerState;
    if (this.killerSlotNode) {
      this.killerSlotNode.classList.add('snap-pose');
    }
    this.spawnComicSfx(ks.currentX, 260, 'SNAP!');
    this.spawnCrossSpark(ks.currentX + 35, 290, '#fde047', 110);
    await sleep(360);
    if (this.killerSlotNode) {
      this.killerSlotNode.classList.remove('snap-pose');
    }

    ks.comboState = 'IDLE_LEFT';
    ks.comboHits = 0;
    ks.currentX = KILLER_IDLE_X;
    this.syncKillerSpriteForm();
    this.syncComboCounter(false);
    await sleep(240);

    // Enemy Turn Intents
    for (const enemy of this.enemies) {
      if (enemy.hp <= 0) continue;
      if (enemy.stunned) {
        enemy.stunned = false;
        this.spawnFloater(SLOT_X[enemy.slot], 270, '昏迷跳過', 'buff');
        await sleep(220);
        continue;
      }

      if (enemy.intentType === 'ATTACK_REPAIR') {
        const dmg = enemy.intentDmg + enemy.strength;
        this.dealDamageToKiller(dmg, enemy);
        this.barrierHp = Math.min(this.barrierMaxHp, this.barrierHp + 6);
        this.spawnFloater(SLOT_X.BARRIER, 305, '+6 修檻', 'buff');
        await sleep(340);
      } else if (enemy.intentType === 'FLASHLIGHT_BLIND') {
        const dmg = enemy.intentDmg + enemy.strength;
        this.dealDamageToKiller(dmg, enemy);
        this.discardPile.push(this.makeCardInstance(STATUS_BLIND_TEMPLATE, false));
        this.spawnFloater(SLOT_X[enemy.slot], 240, '塞入《強光致盲》', 'break');
        await sleep(340);
      } else if (enemy.intentType === 'GENERATOR_BUFF') {
        for (const ally of this.enemies) {
          if (ally.hp > 0) {
            ally.strength += 2;
            ally.block += 5;
          }
        }
        this.spawnFloater(SLOT_X[enemy.slot], 255, '全隊 +2 力量 / +5 盾', 'buff');
        await sleep(340);
      }
      this.syncUnitHudInPlace();
    }

    // Tick Bleed (深度傷口) — Relic 赤頭蜈蚣 keeps bleed from decaying!
    for (const enemy of this.enemies) {
      if (enemy.hp > 0 && enemy.bleed > 0) {
        this.damageEnemy(enemy, enemy.bleed, true, false);
        this.spawnFloater(SLOT_X[enemy.slot], 240, `流血 -${enemy.bleed} (不衰減)`, 'dmg');
        await sleep(200);
      }
    }

    if (this.areAllEnemiesDead()) {
      this.syncUnitHudInPlace();
      this.isBusy = false;
      this.endTurnBtn.disabled = false;
      this.victoryOverlay.classList.add('open');
      return;
    }

    // Start next Player Turn
    this.turn += 1;
    ks.energy = ks.maxEnergy;
    ks.block = 0;
    ks.thorns = 0;
    ks.backstabBonus = 0;
    if (ks.enragedTurns > 0) ks.enragedTurns -= 1;

    this.drawCards(5, true);
    this.syncKillerSpriteForm();
    this.syncUnitHudInPlace();
    this.renderHand();
    this.isBusy = false;
    this.endTurnBtn.disabled = false;
    this.showToast(`🔄 第 ${this.turn} 回合開始 — 能量 3/3，抽滿 ${this.hand.length} 張牌！`);
  }

  private dealDamageToKiller(raw: number, attacker: RuntimeEnemy): void {
    const ks = this.killerState;
    let remaining = raw;
    if (ks.block > 0) {
      const absorbed = Math.min(ks.block, remaining);
      ks.block -= absorbed;
      remaining -= absorbed;
    }
    if (remaining > 0) {
      ks.hp = Math.max(1, ks.hp - remaining);
      this.spawnFloater(KILLER_IDLE_X, 275, `-${remaining}`, 'dmg');
      this.triggerShake('soft');
    } else {
      this.spawnFloater(KILLER_IDLE_X, 275, 'BLOCKED!', 'buff');
    }
    if (ks.thorns > 0 && attacker.hp > 0) {
      this.damageEnemy(attacker, ks.thorns, true, false);
      attacker.bleed += 2;
      this.spawnFloater(SLOT_X[attacker.slot], 275, `反刺 -${ks.thorns}`, 'dmg');
    }
  }

  private updateAssetCounter(counts: AssetCounts): void {
    this.assetCountEl.innerHTML = `<span class="count-png">PNG ${counts.loaded}</span><span>|</span><span class="count-ph">剪影 ${counts.placeholder}</span>`;
  }

  private renderAll(): void {
    this.renderBackdrop();
    this.renderOfferings();
    this.syncHudBars();
    this.rebuildUnits();
    this.syncKillerSpriteForm();
    this.syncComboCounter(false);
    this.renderHand();
    this.updateAssetCounter(this.assets.getCounts());
    this.updateTargetingVisuals();
  }

  private renderBackdrop(): void {
    const act = this.getActiveAct();
    const url = this.assets.getAssetUrl(act.bgKey);
    if (url) {
      this.bgImgEl.src = url;
      this.bgImgEl.className = 'bg-act-img visible';
    } else {
      this.bgImgEl.removeAttribute('src');
      this.bgImgEl.className = 'bg-act-img';
    }
    this.chapterBannerEl.innerHTML = `
      <div class="chapter-title">${act.name}</div>
      <div class="chapter-lore">${act.lore}</div>
    `;
  }

  private syncHudBars(): void {
    const ks = this.killerState;
    this.topHpEl.textContent = `❤️ ${ks.hp}/${ks.maxHp}`;
    const totalDeck = this.drawPile.length + this.hand.length + this.discardPile.length + this.exhaustPile.length;
    this.topDeckEl.textContent = `🃏 ${totalDeck}`;
    this.turnPillEl.textContent = `WAVE ${this.wave} • TURN ${this.turn}`;
    this.energyValEl.textContent = `${ks.energy}/${ks.maxEnergy}`;
    this.drawNumEl.textContent = String(this.drawPile.length);
    this.discardNumEl.textContent = String(this.discardPile.length);
    this.exhaustNumEl.textContent = String(this.exhaustPile.length);

    const enPips = Array.from({ length: 2 }, (_, i) => {
      return `<span class="pip ${i < Math.min(2, ks.enragedTurns) ? 'enraged-on' : ''}"></span>`;
    }).join('');
    const rcPips = Array.from({ length: ks.rcThreshold }, (_, i) => {
      return `<span class="pip ${i < ks.rcCells ? 'rc-on' : ''}"></span>`;
    }).join('');

    this.secondaryOrbEl.classList.toggle('awakened', ks.kakujaAwakened || ks.enragedTurns > 0);
    this.secondaryOrbEl.innerHTML = `
      <div class="sec-line">
        <span>盛怒 ${ks.enragedTurns}T</span>
        <span class="gauge-pips">${enPips}</span>
      </div>
      ${
        ks.kakujaAwakened
          ? `<div class="sec-awakened-text">✦ 半赫者覺醒！</div>`
          : `<div class="sec-line">
              <span>赫包 ${ks.rcCells}/${ks.rcThreshold}</span>
              <span class="gauge-pips">${rcPips}</span>
            </div>`
      }
    `;
  }

  private syncComboCounter(pop: boolean): void {
    const hits = this.killerState.comboHits;
    this.comboCounterEl.classList.toggle('active', hits >= 2);
    if (hits >= 2) {
      this.comboNumEl.textContent = `${hits} HITS!`;
      if (pop) {
        this.comboCounterEl.classList.remove('pop');
        void this.comboCounterEl.offsetWidth;
        this.comboCounterEl.classList.add('pop');
      }
    }
  }

  private rebuildUnits(): void {
    this.unitsLayerEl.innerHTML = '';
    this.breathingTargets = [];
    this.enemySlotNodes.clear();

    const spriteKey = this.getKillerActiveSpriteKey();
    const kEntry = this.assets.getAsset(spriteKey)?.entry;
    const kw = kEntry?.width ?? 310;
    const kh = kEntry?.height ?? 300;

    const kNode = document.createElement('div');
    kNode.className = 'unit-slot role-killer';
    kNode.style.left = `${this.killerState.currentX}px`;
    kNode.innerHTML = `
      <div class="ghoul-aura"></div>
      <div class="slot-plate"></div>
      <div class="unit-sprite-wrap" style="width:${kw}px;height:${kh}px;">
        <div class="unit-sprite-anim">
          <img class="unit-sprite-img" data-asset-key="${spriteKey}" src="${this.assets.getAssetUrl(spriteKey)}" alt="金木研" />
        </div>
      </div>
      <div class="unit-hud-bar" style="width:170px;">
        <div class="unit-label-row">
          <span>金木研</span>
          <span class="slot-tag">PLAYER</span>
        </div>
        <div class="hp-track">
          <div class="hp-fill killer-hp" style="width:${this.hpPct(this.killerState.hp, this.killerState.maxHp)}%"></div>
          <div class="hp-text">HP ${this.killerState.hp} / ${this.killerState.maxHp}</div>
        </div>
        <div class="unit-mini-statuses">${this.buildKillerStatusPills()}</div>
      </div>
    `;
    this.unitsLayerEl.appendChild(kNode);
    this.killerSlotNode = kNode;
    this.breathingTargets.push({
      el: kNode.querySelector('.unit-sprite-anim') as HTMLElement,
      phase: 0,
      amp: 1.05
    });

    const bData = this.data.stageEncounter.barrier;
    const bEntry = this.assets.getAsset(bData.spriteKey)?.entry;
    const bw = bEntry?.width ?? 150;
    const bh = bEntry?.height ?? 250;
    const bNode = document.createElement('div');
    bNode.className = `unit-slot role-barrier ${this.barrierHp <= 0 ? 'barrier-broken' : ''}`;
    bNode.dataset.slot = 'BARRIER';
    bNode.style.left = `${SLOT_X.BARRIER}px`;
    bNode.innerHTML = `
      <div class="slot-plate"></div>
      <div class="target-reticle-badge">點擊攻擊</div>
      <div class="broken-stamp">封鎖檻已碎裂</div>
      <div class="unit-sprite-wrap" style="width:${bw}px;height:${bh}px;">
        <div class="unit-sprite-anim">
          <img class="unit-sprite-img" data-asset-key="${bData.spriteKey}" src="${this.assets.getAssetUrl(bData.spriteKey)}" alt="${bData.name}" />
          <svg class="barrier-rune-overlay" viewBox="0 0 160 160" aria-hidden="true">
            <path d="M12 44 L148 116 M148 44 L12 116" stroke="#ff5a1f" stroke-width="2.5" stroke-dasharray="6 5" opacity="0.7"/>
            <circle cx="80" cy="80" r="34" fill="none" stroke="#fb923c" stroke-width="2" stroke-dasharray="10 6" opacity="0.82"/>
          </svg>
        </div>
      </div>
      <div class="unit-hud-bar" style="width:148px;">
        <div class="unit-label-row">
          <span>${bData.name}</span>
          <span class="slot-tag">BARRIER</span>
        </div>
        <div class="hp-track">
          <div class="hp-fill barrier-hp" style="width:${this.hpPct(this.barrierHp, this.barrierMaxHp)}%"></div>
          <div class="hp-text">${this.barrierHp > 0 ? `${this.barrierHp} / ${this.barrierMaxHp}` : '已碎裂'}</div>
        </div>
      </div>
    `;
    bNode.addEventListener('click', (ev) => {
      ev.stopPropagation();
      this.handleSlotClick('BARRIER');
    });
    this.unitsLayerEl.appendChild(bNode);
    this.barrierSlotNode = bNode;
    this.breathingTargets.push({
      el: bNode.querySelector('.unit-sprite-anim') as HTMLElement,
      phase: 5,
      amp: 0.25
    });

    this.enemies.forEach((enemy, idx) => {
      const eEntry = this.assets.getAsset(enemy.spriteKey)?.entry;
      const ew = eEntry?.width ?? 190;
      const eh = eEntry?.height ?? 265;
      const eNode = document.createElement('div');
      eNode.className = `unit-slot role-enemy ${enemy.hp <= 0 ? 'defeated' : ''}`;
      eNode.dataset.enemyId = enemy.id;
      eNode.dataset.slot = enemy.slot;
      eNode.style.left = `${SLOT_X[enemy.slot]}px`;
      eNode.innerHTML = this.buildEnemyInnerHtml(enemy, ew, eh);
      eNode.addEventListener('click', (ev) => {
        ev.stopPropagation();
        this.handleSlotClick(enemy.slot);
      });
      this.unitsLayerEl.appendChild(eNode);
      this.enemySlotNodes.set(enemy.id, eNode);
      this.breathingTargets.push({
        el: eNode.querySelector('.unit-sprite-anim') as HTMLElement,
        phase: (idx + 1) * 3,
        amp: 0.9
      });
    });
  }

  private buildKillerStatusPills(): string {
    const ks = this.killerState;
    const pills: string[] = [];
    if (ks.block > 0) pills.push(`<span class="mini-pill block">🛡️${ks.block}</span>`);
    if (ks.enragedTurns > 0) pills.push(`<span class="mini-pill enraged">🔥盛怒${ks.enragedTurns}T</span>`);
    if (ks.backstabBonus > 0) pills.push(`<span class="mini-pill backstab">⚡繞背+${ks.backstabBonus}</span>`);
    if (ks.thorns > 0) pills.push(`<span class="mini-pill thorns">🩸反刺${ks.thorns}</span>`);
    return pills.join('');
  }

  private buildEnemyInnerHtml(enemy: RuntimeEnemy, ew: number, eh: number): string {
    const intentTop = -Math.round(eh * 0.92) - 26;
    return `
      <div class="slot-plate"></div>
      <div class="target-reticle-badge">點擊施放</div>
      <div class="broken-stamp">${enemy.hp <= 0 ? '已吞噬' : ''}</div>
      <div class="unit-intent ${enemy.stunned ? 'stunned' : ''}" style="top:${intentTop}px;">${enemy.stunned ? '💫 昏迷（跳過回合）' : enemy.intent}</div>
      <div class="unit-sprite-wrap" style="width:${ew}px;height:${eh}px;">
        <div class="unit-sprite-anim">
          <img class="unit-sprite-img" data-asset-key="${enemy.spriteKey}" src="${this.assets.getAssetUrl(enemy.spriteKey)}" alt="${enemy.name}" />
        </div>
      </div>
      <div class="unit-hud-bar">
        <div class="unit-label-row">
          <span>${enemy.name}</span>
          <span class="slot-tag">${enemy.slot}</span>
        </div>
        <div class="hp-track">
          <div class="hp-fill" style="width:${this.hpPct(enemy.hp, enemy.maxHp)}%"></div>
          <div class="hp-text">${enemy.hp > 0 ? `${enemy.hp} / ${enemy.maxHp}` : 'DEAD'}</div>
        </div>
        <div class="unit-mini-statuses">${this.buildEnemyStatusPills(enemy)}</div>
      </div>
    `;
  }

  private buildEnemyStatusPills(enemy: RuntimeEnemy): string {
    const pills: string[] = [];
    if (enemy.block > 0) pills.push(`<span class="mini-pill block">🛡️${enemy.block}</span>`);
    if (enemy.bleed > 0) pills.push(`<span class="mini-pill bleed">🩸${enemy.bleed}</span>`);
    if (enemy.marked) pills.push(`<span class="mini-pill mark">🎯赫子標記</span>`);
    if (enemy.strength > 0) pills.push(`<span class="mini-pill str">💪+${enemy.strength}</span>`);
    if (enemy.vulnerable > 0) pills.push(`<span class="mini-pill vuln">🟣重傷${enemy.vulnerable}</span>`);
    return pills.join('');
  }

  private syncUnitHudInPlace(): void {
    this.syncKillerSpriteForm();
    if (this.killerSlotNode) {
      const fill = this.killerSlotNode.querySelector('.hp-fill') as HTMLElement | null;
      const txt = this.killerSlotNode.querySelector('.hp-text') as HTMLElement | null;
      const mini = this.killerSlotNode.querySelector('.unit-mini-statuses');
      if (fill) fill.style.width = `${this.hpPct(this.killerState.hp, this.killerState.maxHp)}%`;
      if (txt) txt.textContent = `HP ${this.killerState.hp} / ${this.killerState.maxHp}`;
      if (mini) mini.innerHTML = this.buildKillerStatusPills();
    }

    if (this.barrierSlotNode) {
      this.barrierSlotNode.classList.toggle('barrier-broken', this.barrierHp <= 0);
      const fill = this.barrierSlotNode.querySelector('.hp-fill') as HTMLElement | null;
      const txt = this.barrierSlotNode.querySelector('.hp-text') as HTMLElement | null;
      if (fill) fill.style.width = `${this.hpPct(this.barrierHp, this.barrierMaxHp)}%`;
      if (txt) txt.textContent = this.barrierHp > 0 ? `${this.barrierHp} / ${this.barrierMaxHp}` : '已碎裂';
    }

    for (const enemy of this.enemies) {
      const node = this.enemySlotNodes.get(enemy.id);
      if (!node) continue;
      node.style.left = `${SLOT_X[enemy.slot]}px`;
      node.dataset.slot = enemy.slot;
      node.classList.toggle('defeated', enemy.hp <= 0);

      const tag = node.querySelector('.slot-tag');
      if (tag) tag.textContent = enemy.slot;

      const fill = node.querySelector('.hp-fill') as HTMLElement | null;
      const txt = node.querySelector('.hp-text') as HTMLElement | null;
      if (fill) fill.style.width = `${this.hpPct(enemy.hp, enemy.maxHp)}%`;
      if (txt) txt.textContent = enemy.hp > 0 ? `${enemy.hp} / ${enemy.maxHp}` : 'DEAD';

      const stamp = node.querySelector('.broken-stamp');
      if (stamp) stamp.textContent = enemy.hp <= 0 ? '已吞噬' : '';

      const intentEl = node.querySelector('.unit-intent');
      if (intentEl) {
        intentEl.classList.toggle('stunned', enemy.stunned);
        intentEl.textContent = enemy.stunned ? '💫 昏迷（跳過回合）' : enemy.intent;
      }

      const mini = node.querySelector('.unit-mini-statuses');
      if (mini) mini.innerHTML = this.buildEnemyStatusPills(enemy);
    }

    this.syncHudBars();
  }

  private refreshImages(): void {
    this.renderBackdrop();
    this.syncKillerSpriteForm();
    const imgs = this.unitsLayerEl.querySelectorAll<HTMLImageElement>('img[data-asset-key]');
    for (const img of imgs) {
      const key = img.dataset.assetKey;
      if (!key) continue;
      const url = this.assets.getAssetUrl(key);
      if (url && img.src !== url) img.src = url;
    }
  }

  private buildCardElement(card: RuntimeCard, interactive: boolean, idx = 0, total = 1): HTMLElement {
    const el = document.createElement('div');
    el.className = 'comic-card';
    if (card.type === 'STATUS') el.classList.add('status-card');
    if (interactive && card.cost > this.killerState.energy) el.classList.add('unaffordable');
    if (interactive && card.uid === this.selectedCardUid) el.classList.add('selected');
    if (card.isEvolved) el.classList.add('evolved');
    el.dataset.cardUid = card.uid;

    if (interactive) {
      const mid = (total - 1) / 2;
      const offset = idx - mid;
      const rot = offset * (total > 5 ? 2.6 : 3.6);
      const archY = Math.abs(offset) * Math.abs(offset) * (total > 5 ? 2.2 : 3.0);
      el.style.zIndex = `${20 + idx}`;
      el.style.transform = `translateY(${archY}px) rotate(${rot}deg)`;
    }

    const isBypass =
      card.targetSlots.includes('MID') ||
      card.targetSlots.includes('BACK') ||
      card.targetSlots.includes('ALL');

    const borderStyle =
      card.type === 'STATUS'
        ? 'status_curse'
        : card.isEvolved
          ? 'kagune_evolved_gold'
          : 'kagune_crimson';

    const artUrl =
      card.artKey === '__status_blind__'
        ? this.statusBlindUrl
        : this.assets.getAssetUrl(card.artKey);

    let topRightBadge = `<div class="card-type-gem ${card.type}">${card.type}</div>`;
    if (card.isEvolved) topRightBadge = `<div class="card-evolved-tag">🔥 赫者蛻變</div>`;
    else if (card.enchantment) topRightBadge = `<div class="card-enchant-badge">✦ ${card.enchantment}</div>`;
    else if (card.cutIn) topRightBadge = `<div class="card-evolved-tag">★ 特寫絕招</div>`;

    el.innerHTML = `
      <div class="card-layer-art">
        <img class="card-art-img" src="${artUrl}" alt="${card.name}" />
      </div>
      <div class="card-layer-frame">
        ${getCardFrameSvg(borderStyle)}
      </div>
      <div class="card-layer-content">
        <div class="card-cost-gem">${card.cost}</div>
        ${topRightBadge}
        <div class="card-name-plate">${card.name}</div>
        <div class="card-range-row">
          <span class="card-range-badge ${isBypass ? 'bypass' : ''}">${isBypass ? '⟫ ' : ''}${card.rangeLabel}</span>
        </div>
        <div class="card-desc-box">${this.highlightKeywords(card.desc)}</div>
      </div>
    `;

    if (interactive) {
      el.addEventListener('mouseenter', () => {
        this.hoveredCardUid = card.uid;
        this.updateTargetingVisuals();
      });
      el.addEventListener('mouseleave', () => {
        if (this.hoveredCardUid === card.uid) {
          this.hoveredCardUid = null;
          this.updateTargetingVisuals();
        }
      });
      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        this.handleCardClick(card);
      });
    }

    return el;
  }

  private renderHand(): void {
    this.handFanEl.innerHTML = '';
    this.hand.forEach((card, idx) => {
      this.handFanEl.appendChild(this.buildCardElement(card, true, idx, this.hand.length));
    });
  }

  private openPile(kind: PileKind): void {
    this.openPileModal = kind;
    let list: RuntimeCard[] = [];
    let title = '';
    if (kind === 'draw') {
      list = this.drawPile;
      title = `📚 抽牌堆 (${list.length})`;
    } else if (kind === 'discard') {
      list = this.discardPile;
      title = `🗑️ 棄牌堆 (${list.length})`;
    } else if (kind === 'exhaust') {
      list = this.exhaustPile;
      title = `💨 消耗堆 (${list.length})`;
    } else {
      list = [...this.drawPile, ...this.hand, ...this.discardPile, ...this.exhaustPile];
      title = `🃏 總牌庫 (${list.length})`;
    }
    this.pileModalTitle.textContent = title;
    this.pileModalGrid.innerHTML = '';
    if (list.length === 0) {
      this.pileModalGrid.innerHTML = `<div class="pile-empty">目前此牌堆為空</div>`;
    } else {
      for (const c of list) {
        this.pileModalGrid.appendChild(this.buildCardElement(c, false));
      }
    }
    this.pileModalBackdrop.classList.add('open');
  }

  private closePile(): void {
    this.openPileModal = null;
    this.pileModalBackdrop.classList.remove('open');
  }

  private highlightKeywords(text: string): string {
    return text
      .replace(/【流血】/g, '<span class="kw-dmg">【流血】</span>')
      .replace(/【捕食】/g, '<span class="kw-devour">【捕食】</span>')
      .replace(/【神力赫包】/g, '<span class="kw-evo">【神力赫包】</span>')
      .replace(/【赫包蛻變】/g, '<span class="kw-evo">【赫包蛻變】</span>')
      .replace(/【赫子標記】/g, '<span class="kw-dmg">【赫子標記】</span>')
      .replace(/【盛怒】/g, '<span class="kw-dmg">【盛怒】</span>')
      .replace(/【盛怒模式 2 回合】/g, '<span class="kw-dmg">【盛怒模式 2 回合】</span>')
      .replace(/【斜切特寫】/g, '<span class="kw-evo">【斜切特寫】</span>')
      .replace(/【雙倍引爆】/g, '<span class="kw-evo">【雙倍引爆】</span>')
      .replace(/【撞檻\/撞牆反彈】/g, '<span class="kw-buff">【撞檻/撞牆反彈】</span>')
      .replace(/【格擋】/g, '<span class="kw-block">【格擋】</span>');
  }

  private getActiveCard(): RuntimeCard | null {
    const uid = this.selectedCardUid ?? this.hoveredCardUid;
    if (!uid) return null;
    return this.hand.find((c) => c.uid === uid) ?? null;
  }

  private getValidTargetsForCard(card: RuntimeCard): SlotId[] {
    const valid: SlotId[] = [];
    for (const slot of card.targetSlots) {
      if (slot === 'SELF') valid.push('SELF');
      else if (slot === 'ALL') {
        if (!this.areAllEnemiesDead()) valid.push('ALL');
      } else if (slot === 'BARRIER') {
        if (this.barrierHp > 0) valid.push('BARRIER');
      } else {
        if (this.enemies.find((e) => e.slot === slot && e.hp > 0)) valid.push(slot);
      }
    }
    return valid;
  }

  private updateTargetingVisuals(): void {
    const card = this.getActiveCard();
    const validTargets = card ? this.getValidTargetsForCard(card) : [];

    for (const el of this.handFanEl.querySelectorAll<HTMLElement>('.comic-card')) {
      el.classList.toggle('selected', el.dataset.cardUid === this.selectedCardUid);
    }

    if (this.selectedCardUid && card) {
      this.cancelBannerEl.textContent = `已選取「${card.name}」— 請點擊高亮目標格位施放（Esc 取消）`;
      this.cancelBannerEl.classList.add('visible');
    } else {
      this.cancelBannerEl.classList.remove('visible');
    }

    const isAll = validTargets.includes('ALL');

    if (this.barrierSlotNode) {
      const ok = validTargets.includes('BARRIER');
      this.barrierSlotNode.classList.toggle('target-valid', ok);
      this.barrierSlotNode.classList.toggle('targetable', ok && this.selectedCardUid !== null);
      const bBadge = this.barrierSlotNode.querySelector('.target-reticle-badge');
      if (bBadge && card) {
        bBadge.textContent = card.isDevour ? '啃食蛛爪檻 +1赫包' : '點擊攻擊';
      }
    }

    if (this.killerSlotNode) {
      this.killerSlotNode.classList.toggle('target-valid', validTargets.includes('SELF'));
    }

    for (const enemy of this.enemies) {
      const node = this.enemySlotNodes.get(enemy.id);
      if (!node) continue;
      const ok = enemy.hp > 0 && (isAll || validTargets.includes(enemy.slot));
      node.classList.toggle('target-valid', ok);
      node.classList.toggle('targetable', ok && this.selectedCardUid !== null);
      const badge = node.querySelector('.target-reticle-badge');
      if (badge && card) {
        if (card.isLeap) badge.textContent = '飛躍繞背！';
        else if (card.isPull) badge.textContent = '強拽至前排！';
        else if (card.wallBounceBonus) badge.textContent = '壁咚反彈 +8真傷';
        else if (
          card.moriThresholdPct &&
          enemy.marked &&
          enemy.hp / enemy.maxHp <= card.moriThresholdPct
        ) {
          badge.textContent = '☠️ MORI 處決！';
        } else {
          badge.textContent = isAll ? '點擊全場施放' : '點擊施放';
        }
      }
    }

    this.renderRedStain(card, validTargets);
    this.renderTrajectoryArcs(card, validTargets);
  }

  private renderRedStain(card: RuntimeCard | null, validTargets: SlotId[]): void {
    if (!card || (!card.isLeap && card.type !== 'ATTACK') || validTargets.length === 0) {
      this.redStainEl.innerHTML = '';
      return;
    }

    let maxX = SLOT_X.MELEE;
    for (const t of validTargets) {
      if (t === 'ALL' || t === 'BACK') maxX = Math.max(maxX, SLOT_X.BACK + 60);
      else if (t === 'MID') maxX = Math.max(maxX, SLOT_X.MID + 55);
      else if (t === 'MELEE') maxX = Math.max(maxX, SLOT_X.MELEE + 55);
      else if (t === 'BARRIER') maxX = Math.max(maxX, SLOT_X.BARRIER + 40);
    }

    const sx = this.killerState.currentX;
    this.redStainEl.innerHTML = `
      <defs>
        <linearGradient id="stainGrad" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#e11d48" stop-opacity="0.62"/>
          <stop offset="55%" stop-color="#ff5a1f" stop-opacity="0.32"/>
          <stop offset="100%" stop-color="#e11d48" stop-opacity="0.06"/>
        </linearGradient>
      </defs>
      <polygon class="red-stain-cone"
               points="${sx},${GROUND_Y - 6} ${maxX},${GROUND_Y - 46} ${maxX},${GROUND_Y + 42}"
               fill="url(#stainGrad)" />
      <line x1="${sx}" y1="${GROUND_Y}" x2="${maxX}" y2="${GROUND_Y}" stroke="#ff5a1f" stroke-width="2" stroke-dasharray="10 6" opacity="0.72"/>
    `;
  }

  private renderTrajectoryArcs(card: RuntimeCard | null, validTargets: SlotId[]): void {
    if (!card || validTargets.length === 0) {
      this.arcOverlayEl.innerHTML = '';
      return;
    }

    const accent = card.isEvolved ? '#fde047' : card.isDevour || card.isLeap ? '#ff5a1f' : '#e11d48';
    const markerId = 'arrow-entity';
    const paths: string[] = [];
    const startX = this.killerState.currentX + 42;
    const startY = 345;

    const expandedSlots: Exclude<SlotId, 'SELF' | 'ALL'>[] = [];
    for (const s of validTargets) {
      if (s === 'SELF') continue;
      if (s === 'ALL') {
        for (const e of this.enemies) if (e.hp > 0) expandedSlots.push(e.slot);
      } else {
        expandedSlots.push(s);
      }
    }

    for (const slot of expandedSlots) {
      const tx = SLOT_X[slot];
      const ty = slot === 'BARRIER' ? 355 : 338;
      const isOverhead = slot === 'MID' || slot === 'BACK';
      const ctrlY = isOverhead ? 118 : 258;
      const midX = (startX + tx) / 2;

      paths.push(`
        <path class="trajectory-path"
              d="M ${startX} ${startY} Q ${midX} ${ctrlY} ${tx - 10} ${ty}"
              stroke="${accent}"
              marker-end="url(#${markerId})" />
      `);
    }

    this.arcOverlayEl.innerHTML = `
      <defs>
        <marker id="${markerId}" markerWidth="10" markerHeight="10" refX="6" refY="3.5" orient="auto">
          <polygon points="0 0, 8 3.5, 0 7" fill="${accent}" />
        </marker>
      </defs>
      ${paths.join('')}
    `;
  }

  private handleCardClick(card: RuntimeCard): void {
    if (this.isBusy) return;
    if (card.cost > this.killerState.energy) {
      this.energyOrbEl.classList.remove('no-energy');
      void this.energyOrbEl.offsetWidth;
      this.energyOrbEl.classList.add('no-energy');
      this.showToast(`⚠️ 能量不足（需要 ${card.cost}）— 可點擊右下角「結束回合」`);
      return;
    }

    if (
      (card.targetSlots.length === 1 && card.targetSlots[0] === 'SELF') ||
      (card.targetSlots.length === 1 && card.targetSlots[0] === 'ALL')
    ) {
      void this.executeCard(card, card.targetSlots[0]);
      return;
    }

    if (this.selectedCardUid === card.uid) {
      this.selectedCardUid = null;
    } else {
      this.selectedCardUid = card.uid;
      if (this.getValidTargetsForCard(card).length === 0) {
        this.selectedCardUid = null;
        this.showToast('目前無有效目標');
      }
    }
    this.updateTargetingVisuals();
  }

  private handleSlotClick(slot: Exclude<SlotId, 'SELF' | 'ALL'>): void {
    if (this.isBusy || !this.selectedCardUid) return;
    const card = this.hand.find((c) => c.uid === this.selectedCardUid);
    if (!card) return;
    const valid = this.getValidTargetsForCard(card);
    if (valid.includes(slot)) {
      void this.executeCard(card, slot);
    } else if (valid.includes('ALL')) {
      void this.executeCard(card, 'ALL');
    }
  }

  private async playCutIn(title: string, sub: string): Promise<void> {
    const optUrl = this.assets.getOptionalUrl('./assets/kaneki/cutin.png');
    const visualHtml = optUrl
      ? `<img src="${optUrl}" alt="Cut-In" />`
      : createCutInFallbackSvg();

    this.cutInEl.innerHTML = `
      <div class="cutin-slash-band">
        <div class="cutin-visual">${visualHtml}</div>
        <div class="cutin-text">
          <div class="cutin-title">${title}</div>
          <div class="cutin-sub">${sub}</div>
        </div>
      </div>
    `;
    this.cutInEl.classList.remove('show');
    void this.cutInEl.offsetWidth;
    this.cutInEl.classList.add('show');
    await sleep(650);
    this.cutInEl.classList.remove('show');
  }

  private async executeCard(card: RuntimeCard, slot: SlotId): Promise<void> {
    this.isBusy = true;
    const ks = this.killerState;
    ks.energy = Math.max(0, ks.energy - card.cost);
    this.selectedCardUid = null;
    this.hoveredCardUid = null;

    // Remove from hand -> discard or exhaust
    this.hand = this.hand.filter((c) => c.uid !== card.uid);
    if (card.exhaust) this.exhaustPile.push(card);
    else this.discardPile.push(card);

    this.updateTargetingVisuals();
    this.renderHand();
    this.syncHudBars();

    // Cut-In Splash for ultimates / Mori!
    if (card.cutIn) {
      await this.playCutIn(card.cutInTitle ?? card.name, card.cutInSub ?? 'SLAY THE ENTITY!');
    }

    // Dash Combo Cancel forward if keepComboPosition
    if (card.keepComboPosition && slot !== 'SELF') {
      const targetSlot: Exclude<SlotId, 'SELF' | 'ALL'> =
        slot === 'ALL' ? 'MELEE' : slot;
      const targetX = SLOT_X[targetSlot];
      ks.currentX = Math.max(KILLER_IDLE_X, Math.min(990, targetX - (targetSlot === 'BARRIER' ? 100 : 120)));
      ks.comboState = 'COMBO_ENGAGED';
      this.syncKillerSpriteForm();
      await sleep(140);
    }

    const logs: string[] = [];
    const hitstopMs = (card.hitstopFrames ?? 0) * 16;

    // 1. STATUS clear card
    if (card.type === 'STATUS') {
      this.spawnComicSfx(ks.currentX, 280, 'CLEAR!');
      logs.push('已消耗《惡靈強光致盲》');
    }

    // 2. Self HP cost (1000-7)
    if (card.selfHpCost && card.selfHpCost > 0) {
      ks.hp = Math.max(1, ks.hp - card.selfHpCost);
      this.spawnFloater(ks.currentX, 275, `-${card.selfHpCost} HP`, 'dmg');
    }

    // 3. Enraged Mode
    if (card.enterEnraged && card.enterEnraged > 0) {
      ks.enragedTurns += card.enterEnraged;
      this.spawnFloater(ks.currentX, 232, `盛怒 +${card.enterEnraged}T`, 'dmg');
      this.triggerFlash('crimson');
      this.syncKillerSpriteForm();
    }

    // 4. Energy Gain & Block & Thorns & Draw
    if (card.energyGain && card.energyGain > 0) {
      ks.energy += card.energyGain;
      this.spawnFloater(ks.currentX, 200, `+${card.energyGain} 能量`, 'buff');
    }
    if (card.block && card.block > 0) {
      ks.block += card.block;
      this.spawnFloater(ks.currentX, 260, `+${card.block} 格擋`, 'buff');
    }
    if (card.thorns && card.thorns > 0) {
      ks.thorns += card.thorns;
    }
    if (card.drawCards && card.drawCards > 0) {
      this.drawCards(card.drawCards, true);
    }

    // 5. Leap (kaneki_03)
    if (card.isLeap) {
      ks.backstabBonus += card.backstabBonus ?? 5;
      this.spawnComicSfx(ks.currentX + 60, 260, 'LEAP!');
      if (ks.enragedTurns > 0) {
        if (card.drawIfEnraged) this.drawCards(card.drawIfEnraged, true);
        // Relic 虹彩眼罩: shatter barrier + 8 shockwave damage to all enemies
        if (this.barrierHp > 0) this.damageBarrier(this.barrierHp);
        for (const e of this.enemies) {
          if (e.hp > 0) {
            this.damageEnemy(e, 8, true, true);
            this.spawnCrossSpark(SLOT_X[e.slot], 335, '#fde047', 96);
          }
        }
        this.spawnComicSfx(SLOT_X.BARRIER, 235, 'SHATTER!');
        logs.push('👁️ 虹彩眼罩發動！撞碎蛛爪檻並震擊全敵 8 真傷！');
      } else {
        logs.push(`飛躍繞背！下張攻擊無視護盾 +${card.backstabBonus ?? 5}`);
      }
    }

    // 6. Hitstop freeze on impact
    if (hitstopMs > 0 && slot !== 'SELF') {
      this.stageEl.classList.add('hitstop-freeze');
      await sleep(hitstopMs);
      this.stageEl.classList.remove('hitstop-freeze');
    }

    // 7. Damage Resolution (ALL / BARRIER / single enemy)
    const isEnraged = ks.enragedTurns > 0;
    const perHitDmg =
      isEnraged && card.enragedDamage !== undefined ? card.enragedDamage : card.damage ?? 0;
    const hits =
      isEnraged && card.enragedHits !== undefined ? card.enragedHits : card.hits ?? 1;

    if (perHitDmg > 0 && slot !== 'SELF') {
      const pierceShield = ks.backstabBonus > 0;
      const bonus = ks.backstabBonus;
      ks.backstabBonus = 0;

      if (slot === 'ALL') {
        if (card.id === 'kaneki_06') {
          // Quad Barrage: random living enemies
          for (let h = 0; h < hits; h += 1) {
            const alive = this.enemies.filter((e) => e.hp > 0);
            if (alive.length === 0) break;
            const pick = alive[Math.floor(Math.random() * alive.length)];
            this.damageEnemy(pick, perHitDmg + (h === 0 ? bonus : 0), pierceShield, true);
            if (card.bleed) pick.bleed += card.bleed;
            this.spawnCrossSpark(SLOT_X[pick.slot] + (Math.random() - 0.5) * 40, 320 + (Math.random() - 0.5) * 40, '#e11d48', 84);
            this.incrementCombo(1);
            await sleep(65);
          }
          this.spawnComicSfx(SLOT_X.MID, 230, card.onomatopoeia ?? 'SLASH!');
          this.triggerShake('hard');
          logs.push(`${card.name} 穿刺 ${hits} 段`);
        } else {
          // AoE 6-hit + Bleed Detonation (啪手指・百足暴走)
          const alive = this.enemies.filter((e) => e.hp > 0);
          for (const e of alive) {
            for (let h = 0; h < hits; h += 1) {
              this.damageEnemy(e, perHitDmg + (h === 0 ? bonus : 0), true, true);
              this.incrementCombo(1);
            }
            if (card.detonateBleedMult && e.bleed > 0) {
              const burst = e.bleed * card.detonateBleedMult;
              this.damageEnemy(e, burst, true, true);
              this.spawnFloater(SLOT_X[e.slot], 228, `爆流血 -${burst}!`, 'true-dmg');
            }
            this.spawnCrossSpark(SLOT_X[e.slot], 335, '#fde047', 120);
          }
          this.spawnComicSfx(SLOT_X.MID, 225, card.onomatopoeia ?? 'CRACK! 6 HITS!');
          this.triggerShake('hard');
          this.triggerFlash('crimson');
          this.triggerYamoriMaskScream();
          logs.push(`${card.name} 全場 ${hits} 連斬並雙倍引爆流血！`);
        }
      } else if (slot === 'BARRIER') {
        for (let h = 0; h < hits; h += 1) {
          this.damageBarrier(perHitDmg + (h === 0 ? bonus : 0));
          this.incrementCombo(1);
        }
        this.spawnCrossSpark(SLOT_X.BARRIER, 345, '#ff5a1f', 110);
        this.spawnComicSfx(SLOT_X.BARRIER, 245, card.onomatopoeia ?? 'PIERCE!');
        logs.push(`${card.name} 撕咬蛛爪檻`);
      } else {
        const enemy = this.findEnemyAt(slot);
        if (enemy) {
          const fromSlot = enemy.slot;
          const isMoriExec =
            Boolean(card.moriThresholdPct) &&
            enemy.marked &&
            enemy.hp / enemy.maxHp <= (card.moriThresholdPct ?? 0.35);

          if (isMoriExec) {
            enemy.block = 0;
            enemy.hp = 0;
            this.incrementCombo(3);
            this.flashEnemy(enemy);
            this.spawnCrossSpark(SLOT_X[fromSlot], 325, '#fde047', 148);
            this.spawnComicSfx(SLOT_X[fromSlot], 225, 'DEVOUR! MORI!');
            ks.maxHp += card.moriMaxHpGain ?? 4;
            ks.hp = Math.min(ks.maxHp, ks.hp + (card.moriMaxHpGain ?? 4));
            this.triggerYamoriMaskScream();
            this.triggerShake('hard');
            this.triggerFlash('gold');
            logs.push(`☠️ MORI 生吞處決 ${enemy.name}！永久 +${card.moriMaxHpGain ?? 4} 最大生命！`);
          } else {
            for (let h = 0; h < hits; h += 1) {
              this.damageEnemy(enemy, perHitDmg + (h === 0 ? bonus : 0), pierceShield, false);
              this.incrementCombo(1);
            }
            if (card.bleed) enemy.bleed += card.bleed;
            if (card.kaguneMark) enemy.marked = true;
            this.spawnCrossSpark(SLOT_X[fromSlot], 335, '#fde047', 105);
            this.spawnComicSfx(SLOT_X[fromSlot], 240, card.onomatopoeia ?? 'SLASH!');

            // Pull swap
            if (card.isPull && fromSlot !== 'MELEE') {
              this.swapEnemyToMelee(enemy);
              this.damageEnemy(enemy, 3, true, true);
              this.spawnFloater(SLOT_X.MELEE, 222, '換位碰撞 -3', 'break');
              logs.push(`${enemy.name} 被拽至 MELEE 前排`);
            }

            // Wall Bounce CRASH!
            if (card.wallBounceBonus && card.wallBounceBonus > 0) {
              const eNode = this.enemySlotNodes.get(enemy.id);
              if (eNode) {
                eNode.classList.remove('wall-bounce');
                void eNode.offsetWidth;
                eNode.classList.add('wall-bounce');
              }
              this.damageEnemy(enemy, card.wallBounceBonus, true, true);
              this.spawnComicSfx(SLOT_X[enemy.slot] + 20, 210, 'WALL BOUNCE! CRASH!');
              if (card.refundEnergyOnBounce) {
                ks.energy += card.refundEnergyOnBounce;
                this.spawnFloater(ks.currentX, 200, `+${card.refundEnergyOnBounce} 能量返還`, 'buff');
              }
              this.triggerShake('hard');
              logs.push(`壁咚破甲真傷 -${card.wallBounceBonus} +1E`);
            } else {
              this.triggerShake(card.cutIn || hits > 1 ? 'hard' : 'soft');
            }

            if (card.cutIn) this.triggerYamoriMaskScream();
          }
        }
      }
    } else if (card.onomatopoeia && card.type !== 'STATUS' && !card.isLeap) {
      this.spawnComicSfx(ks.currentX, 260, card.onomatopoeia);
    }

    // 8. Heal on hit (Devour)
    if (card.healOnHit && card.healOnHit > 0) {
      const healed = this.healKiller(card.healOnHit);
      logs.push(`捕食 +${healed} HP`);
    }

    // 9. RC Cells & Mid-Battle Kakuja Evolution!
    if (card.rcGain && card.rcGain > 0) {
      ks.rcCells += card.rcGain;
      this.spawnFloater(ks.currentX + 18, 196, `神力赫包 +${card.rcGain}`, 'rc');
      if (ks.rcCells >= ks.rcThreshold && !ks.kakujaAwakened) {
        await this.triggerKakujaEvolution();
      }
    }

    if (logs.length > 0) this.showToast(`🩸 ${logs.join(' • ')}`);

    this.syncUnitHudInPlace();
    this.renderHand();
    this.updateTargetingVisuals();
    this.isBusy = false;

    if (this.areAllEnemiesDead()) {
      this.victoryOverlay.classList.add('open');
    }
  }

  private triggerYamoriMaskScream(): void {
    // Relic 壁虎的面具: clear all enemy block & interrupt flashlight
    for (const e of this.enemies) {
      if (e.hp > 0) {
        e.block = 0;
        if (e.intentType === 'FLASHLIGHT_BLIND') e.stunned = true;
      }
    }
    this.spawnComicSfx(SLOT_X.MID, 175, 'SCREAM!');
    this.showToast('🎭 壁虎的面具發動！全敵護甲清零並打斷強光致盲！');
  }

  private incrementCombo(hits: number): void {
    this.killerState.comboHits += hits;
    this.syncComboCounter(true);
  }

  private healKiller(amount: number): number {
    const ks = this.killerState;
    const prev = ks.hp;
    ks.hp = Math.min(ks.maxHp, ks.hp + amount);
    this.spawnFloater(ks.currentX, 250, `捕食 +${amount} HP`, 'heal');
    return ks.hp - prev > 0 ? ks.hp - prev : amount;
  }

  private async triggerKakujaEvolution(): Promise<void> {
    this.killerState.kakujaAwakened = true;
    const evolveCard = (c: RuntimeCard): RuntimeCard => {
      if (!c.evolved) return c;
      return {
        ...c,
        name: c.evolved.name ?? c.name,
        damage: c.evolved.damage ?? c.damage,
        hits: c.evolved.hits ?? c.hits,
        bleed: c.evolved.bleed ?? c.bleed,
        block: c.evolved.block ?? c.block,
        healOnHit: c.evolved.healOnHit ?? c.healOnHit,
        rangeLabel: c.evolved.rangeLabel ?? c.rangeLabel,
        targetSlots: c.evolved.targetSlots ? [...c.evolved.targetSlots] : c.targetSlots,
        desc: c.evolved.desc ?? c.desc,
        isEvolved: true
      };
    };

    this.masterDeck = this.masterDeck.map(evolveCard);
    this.drawPile = this.drawPile.map(evolveCard);
    this.hand = this.hand.map(evolveCard);
    this.discardPile = this.discardPile.map(evolveCard);

    this.syncKillerSpriteForm();
    this.triggerFlash('gold');
    await this.playCutIn(
      '半赫者・吞噬神力覺醒！！',
      'KAKUJA AWAKENING • 全牌組蛻變為金色赫者巨刃！'
    );
  }

  private damageBarrier(amount: number): void {
    const wasAlive = this.barrierHp > 0;
    this.barrierHp = Math.max(0, this.barrierHp - amount);
    this.spawnFloater(SLOT_X.BARRIER, 308, `-${amount}`, 'break');
    if (this.barrierSlotNode) {
      this.barrierSlotNode.classList.add('hit-flash');
      window.setTimeout(() => this.barrierSlotNode?.classList.remove('hit-flash'), 160);
    }
    if (wasAlive && this.barrierHp <= 0) {
      for (const e of this.enemies) if (e.hp > 0) e.vulnerable += 2;
      this.triggerFlash('orange');
      this.spawnFloater(SLOT_X.BARRIER, 258, '封鎖檻碎裂！全敵重傷', 'break');
    }
  }

  private damageEnemy(
    enemy: RuntimeEnemy,
    raw: number,
    ignoreBlock: boolean,
    isTrueDmg: boolean
  ): void {
    const vulnMult = enemy.vulnerable > 0 && !isTrueDmg ? 1.5 : 1;
    const total = Math.round(raw * vulnMult);
    let remaining = total;
    if (!ignoreBlock && enemy.block > 0) {
      const absorbed = Math.min(enemy.block, remaining);
      enemy.block -= absorbed;
      remaining -= absorbed;
    }
    enemy.hp = Math.max(0, enemy.hp - remaining);
    this.flashEnemy(enemy);
    this.spawnFloater(
      SLOT_X[enemy.slot] + (Math.random() - 0.5) * 28,
      298 + (Math.random() - 0.5) * 22,
      `-${total}${vulnMult > 1 ? '!' : ''}`,
      isTrueDmg ? 'true-dmg' : 'dmg'
    );
  }

  private flashEnemy(enemy: RuntimeEnemy): void {
    const node = this.enemySlotNodes.get(enemy.id);
    if (!node) return;
    node.classList.add('hit-flash');
    window.setTimeout(() => node.classList.remove('hit-flash'), 160);
  }

  private swapEnemyToMelee(target: RuntimeEnemy): void {
    const oldSlot = target.slot;
    const occupant = this.enemies.find((e) => e.slot === 'MELEE' && e.id !== target.id);
    if (occupant) {
      occupant.slot = oldSlot;
      occupant.slotLabel = ENEMY_SLOT_LABEL[oldSlot];
    }
    target.slot = 'MELEE';
    target.slotLabel = ENEMY_SLOT_LABEL.MELEE;
    this.enemies.sort(
      (a, b) => ENEMY_SLOT_ORDER.indexOf(a.slot) - ENEMY_SLOT_ORDER.indexOf(b.slot)
    );
  }

  private findEnemyAt(slot: SlotId): RuntimeEnemy | undefined {
    if (slot === 'SELF' || slot === 'BARRIER' || slot === 'ALL') return undefined;
    return this.enemies.find((e) => e.slot === slot && e.hp > 0);
  }

  private areAllEnemiesDead(): boolean {
    return this.enemies.every((e) => e.hp <= 0);
  }

  private spawnFloater(x: number, y: number, text: string, kind: string): void {
    const el = document.createElement('div');
    el.className = `floater ${kind}`;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    el.textContent = text;
    this.vfxLayerEl.appendChild(el);
    window.setTimeout(() => el.remove(), 1150);
  }

  private spawnComicSfx(x: number, y: number, text: string): void {
    const el = document.createElement('div');
    el.className = 'comic-sfx';
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    el.textContent = text;
    this.vfxLayerEl.appendChild(el);
    window.setTimeout(() => el.remove(), 780);
  }

  private spawnCrossSpark(x: number, y: number, color: string, size: number): void {
    const el = document.createElement('div');
    el.className = 'cross-spark';
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    el.innerHTML = `
      <svg width="${size}" height="${size}" viewBox="0 0 100 100">
        <polygon points="50,0 59,41 100,50 59,59 50,100 41,59 0,50 41,41"
                 fill="${color}" stroke="#07060a" stroke-width="5"/>
        <polygon points="50,18 55,45 82,50 55,55 50,82 45,55 18,50 45,45" fill="#fff"/>
      </svg>
    `;
    this.vfxLayerEl.appendChild(el);
    window.setTimeout(() => el.remove(), 340);
  }

  private triggerFlash(kind: 'crimson' | 'orange' | 'gold'): void {
    const el = document.createElement('div');
    el.className = `stage-flash flash-${kind}`;
    this.stageEl.appendChild(el);
    window.setTimeout(() => el.remove(), 750);
  }

  private triggerShake(intensity: 'soft' | 'hard'): void {
    const cls = intensity === 'hard' ? 'shake-hard' : 'shake-soft';
    this.stageEl.classList.remove('shake-soft', 'shake-hard');
    void this.stageEl.offsetWidth;
    this.stageEl.classList.add(cls);
    window.setTimeout(() => this.stageEl.classList.remove(cls), 420);
  }

  private showToast(msg: string): void {
    this.toastEl.textContent = msg;
    this.toastEl.classList.add('show');
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toastEl.classList.remove('show'), 3400);
  }

  private onDiscreteFrame(frame: number): void {
    for (const target of this.breathingTargets) {
      const f = (frame + target.phase) % 12;
      const sy = 1 + (BREATHE_Y[f] - 1) * target.amp;
      const sx = 1 + (BREATHE_X[f] - 1) * target.amp;
      target.el.style.transform = `scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;
    }
    this.fpsTextEl.textContent = `12F ${String(frame + 1).padStart(2, '0')}`;
    this.fpsDotEl.classList.toggle('pulse', frame % 2 === 0);
  }

  private hpPct(hp: number, maxHp: number): number {
    if (maxHp <= 0) return 0;
    return Math.max(0, Math.min(100, (hp / maxHp) * 100));
  }
}
