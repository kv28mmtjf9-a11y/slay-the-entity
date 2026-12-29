import { AssetManager } from '../core/AssetManager';
import type {
  ActData,
  ActId,
  AssetCounts,
  EnemySlotId,
  GameData,
  RuntimeCard,
  RuntimeEnemy,
  RuntimeKiller,
  SlotId
} from '../types';
import { getCardFrameSvg, getFallbackCorridorSvg } from './CardFrameSvg';

const STAGE_W = 1280;
const STAGE_H = 720;
const GROUND_Y = 492;

const SLOT_X: Record<Exclude<SlotId, 'SELF'>, number> = {
  BARRIER: 505,
  MELEE: 745,
  MID: 935,
  BACK: 1125
};
const KILLER_X = 220;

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
  private hand: RuntimeCard[] = [];
  private barrierHp = 45;
  private barrierMaxHp = 45;
  private enemies: RuntimeEnemy[] = [];

  private bloodpoints = 120;
  private turn = 1;
  private drawCount = 5;
  private discardCount = 0;
  private exhaustCount = 0;
  private deckTotal = 10;

  private hoveredCardId: string | null = null;
  private selectedCardId: string | null = null;
  private showAnchors = false;
  private justEvolved = false;
  private toastTimer: number | null = null;
  private stageScale = 1;

  // DOM refs
  private viewportEl!: HTMLElement;
  private stageEl!: HTMLElement;
  private bgImgEl!: HTMLImageElement;
  private topHpEl!: HTMLElement;
  private topDeckEl!: HTMLElement;
  private chapterBannerEl!: HTMLElement;
  private turnPillEl!: HTMLElement;
  private fpsTextEl!: HTMLElement;
  private fpsDotEl!: HTMLElement;
  private energyOrbEl!: HTMLElement;
  private energyValEl!: HTMLElement;
  private secondaryOrbEl!: HTMLElement;
  private drawNumEl!: HTMLElement;
  private discardNumEl!: HTMLElement;
  private exhaustNumEl!: HTMLElement;
  private unitsLayerEl!: HTMLElement;
  private debugOverlayEl!: HTMLElement;
  private arcOverlayEl!: SVGSVGElement;
  private vfxLayerEl!: HTMLElement;
  private evoBannerEl!: HTMLElement;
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

  private buildInitialHand(evolved: boolean): RuntimeCard[] {
    return this.data.characters.kaneki.hand.map((card) => {
      if (evolved && card.evolved) {
        return {
          ...card,
          name: card.evolved.name ?? card.name,
          damage: card.evolved.damage ?? card.damage,
          block: card.evolved.block ?? card.block,
          healOnHit: card.evolved.healOnHit ?? card.healOnHit,
          rangeLabel: card.evolved.rangeLabel ?? card.rangeLabel,
          targetSlots: card.evolved.targetSlots ? [...card.evolved.targetSlots] : [...card.targetSlots],
          desc: card.evolved.desc ?? card.desc,
          isEvolved: true
        };
      }
      return {
        ...card,
        targetSlots: [...card.targetSlots],
        isEvolved: false
      };
    });
  }

  private resetCombatState(announce = true): void {
    const kData = this.data.characters.kaneki;
    this.killerState = {
      id: 'kaneki',
      hp: kData.hp,
      maxHp: kData.maxHp,
      energy: kData.energy,
      maxEnergy: kData.energy,
      block: 0,
      vigor: 0,
      thornsBleed: 0,
      hunger: 2,
      maxHunger: 5,
      rcCells: 0,
      rcThreshold: 2,
      kakujaAwakened: false
    };
    this.bloodpoints = 120;
    this.turn = 1;
    this.drawCount = 5;
    this.discardCount = 0;
    this.exhaustCount = 0;
    this.deckTotal = 10;
    this.hand = this.buildInitialHand(false);
    this.barrierHp = this.data.stageEncounter.barrier.hp;
    this.barrierMaxHp = this.data.stageEncounter.barrier.maxHp;
    this.enemies = this.data.stageEncounter.slots.map((s) => ({
      ...s.enemy,
      slot: s.slot,
      slotLabel: s.slotLabel,
      bleed: 0,
      vulnerable: 0,
      stunned: false,
      hitFlash: 0
    }));
    this.hoveredCardId = null;
    this.selectedCardId = null;
    this.justEvolved = false;

    if (announce && this.stageEl) {
      this.stageEl.classList.remove('kakuja-mode');
      this.renderAll();
      this.showToast('♻️ 舞台已重置 — 第 1 回合（神力赫包 0/2）');
    }
  }

  private buildShell(): void {
    this.root.innerHTML = '';

    this.viewportEl = document.createElement('div');
    this.viewportEl.className = 'entity-viewport';

    this.stageEl = document.createElement('div');
    this.stageEl.className = 'entity-stage';

    // 1. Canonical StS2 Top Bar
    const topBar = document.createElement('header');
    topBar.className = 'top-bar';

    const leftGroup = document.createElement('div');
    leftGroup.className = 'top-group';
    const nameEl = document.createElement('span');
    nameEl.className = 'top-killer-name';
    nameEl.textContent = '金木研';

    this.topHpEl = document.createElement('span');
    this.topHpEl.className = 'stat-pill hp-pill';
    this.topHpEl.textContent = '❤️ 74/74';

    const goldEl = document.createElement('span');
    goldEl.className = 'stat-pill gold-pill';
    goldEl.textContent = `🩸 ${this.bloodpoints}`;

    const offeringsEl = document.createElement('div');
    offeringsEl.className = 'offering-slots';
    offeringsEl.innerHTML = `
      <span class="offering-slot filled" title="【血液供品】回復 15 HP（原型預覽）">🧪</span>
      <span class="offering-slot empty" title="供品欄位（空）">🧪</span>
      <span class="offering-slot empty" title="供品欄位（空）">🧪</span>
    `;

    leftGroup.append(nameEl, this.topHpEl, goldEl, offeringsEl);

    // Center: 3-Act Chapter Switcher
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

    // Right: Deck Count + Map Icon + Compact Debug Controls + Asset Counter
    const rightGroup = document.createElement('div');
    rightGroup.className = 'top-group';

    this.topDeckEl = document.createElement('span');
    this.topDeckEl.className = 'stat-pill deck-pill';
    this.topDeckEl.title = '牌組總數';
    this.topDeckEl.textContent = `🃏 ${this.deckTotal}`;

    const mapBtn = this.makeBarBtn('🗺️', 'icon-only', () => {
      const act = this.getActiveAct();
      this.showToast(`🗺️ 惡靈巨塔進度：${act.name}（塔頂為鬼神本體 The Entity）`);
    });
    mapBtn.title = '巨塔地圖';

    const divider = document.createElement('span');
    divider.className = 'top-divider';

    this.btnAnchors = this.makeBarBtn('🎯 錨點', '', () => {
      this.showAnchors = !this.showAnchors;
      this.btnAnchors.classList.toggle('active', this.showAnchors);
      this.stageEl.classList.toggle('show-anchors', this.showAnchors);
      this.showToast(
        this.showAnchors
          ? '🎯 已顯示 (0.5, 0.92) 腳底錨點十字準星與 GROUND_Y = 492 基準線'
          : '🎯 已隱藏除錯錨點覆蓋層'
      );
    });
    this.btnAnchors.title = '切換錨點 (0.5, 0.92) 與站位線';

    this.btnSilhouette = this.makeBarBtn('🎭 剪影', '', () => {
      const next = !this.assets.isForcePlaceholder();
      this.assets.setForcePlaceholder(next);
      this.btnSilhouette.classList.toggle('active', next);
      this.showToast(
        next
          ? '🎭 已強制切換為美漫粗黑框剪影佔位圖（對比 QA）'
          : '🖼️ 已恢復顯示已載入的正式立繪與章節背景'
      );
    });

    this.btnRescan = this.makeBarBtn('<span class="btn-icon">🔄</span> 熱替換', '', () => {
      void this.handleRescan();
    });

    const btnReset = this.makeBarBtn('♻️ 重置', '', () => {
      this.resetCombatState(true);
    });

    this.assetCountEl = document.createElement('div');
    this.assetCountEl.className = 'asset-counter';
    this.assetCountEl.innerHTML = `<span class="count-png">PNG 0</span><span>|</span><span class="count-ph">剪影 0</span>`;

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

    // 2. Backdrop Layer
    const backdropLayer = document.createElement('div');
    backdropLayer.className = 'backdrop-layer';
    backdropLayer.innerHTML = getFallbackCorridorSvg();

    this.bgImgEl = document.createElement('img');
    this.bgImgEl.className = 'bg-act-img';
    this.bgImgEl.alt = '章節背景';

    const bgScrim = document.createElement('div');
    bgScrim.className = 'bg-scrim';
    backdropLayer.append(this.bgImgEl, bgScrim);

    // Floating Molten Ash Embers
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

    // 3. StS2 Relic Strip (Upper-Left beneath Top Bar)
    const relicStrip = document.createElement('div');
    relicStrip.className = 'relic-strip';
    relicStrip.innerHTML = `
      <div class="relic-item">
        <span class="relic-icon">🩸</span>
        <span class="relic-name">獨眼赫包</span>
        <div class="relic-tooltip"><strong>【獨眼赫包】</strong><br/>每場戰鬥首次集滿 2 點【神力赫包】時，手牌與牌組即時蛻變為【半赫者巨刃】形態！</div>
      </div>
      <div class="relic-item">
        <span class="relic-icon">⛓️</span>
        <span class="relic-name">斷裂紅線</span>
        <div class="relic-tooltip"><strong>【斷裂紅線】</strong><br/>使用拉扯牌將後排鬼神爪牙拽至 MELEE 前排時，額外造成 3 點換位碰撞傷害。</div>
      </div>
    `;

    // Compact Turn & 12 FPS Cadence Indicator beneath Relics
    const cadenceEl = document.createElement('div');
    cadenceEl.className = 'turn-cadence-pill';
    this.turnPillEl = document.createElement('span');
    this.turnPillEl.textContent = 'TURN 1';
    this.fpsDotEl = document.createElement('span');
    this.fpsDotEl.className = 'fps-dot';
    this.fpsTextEl = document.createElement('span');
    this.fpsTextEl.textContent = '12F 01';
    cadenceEl.append(this.turnPillEl, document.createTextNode(' • '), this.fpsDotEl, this.fpsTextEl);

    // Chapter Lore Subtitle Banner (Upper-Right)
    this.chapterBannerEl = document.createElement('div');
    this.chapterBannerEl.className = 'chapter-banner';

    // Toast & Evolution Banner
    this.toastEl = document.createElement('div');
    this.toastEl.className = 'stage-toast';

    this.evoBannerEl = document.createElement('div');
    this.evoBannerEl.className = 'evolution-banner';

    // Trajectory Arcs
    this.arcOverlayEl = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    this.arcOverlayEl.setAttribute('class', 'arc-overlay');
    this.arcOverlayEl.setAttribute('viewBox', `0 0 ${STAGE_W} ${STAGE_H}`);

    // Units Layer
    this.unitsLayerEl = document.createElement('div');
    this.unitsLayerEl.className = 'units-layer';

    // Anchor Debug Overlay
    this.debugOverlayEl = this.buildDebugOverlay();

    // VFX Layer
    this.vfxLayerEl = document.createElement('div');
    this.vfxLayerEl.className = 'vfx-layer';

    // Selected Card Cancel Banner
    this.cancelBannerEl = document.createElement('div');
    this.cancelBannerEl.className = 'cancel-banner';

    // 4. StS2 Bottom-Center Fanned Hand Dock
    const handDock = document.createElement('section');
    handDock.className = 'hand-dock';
    const dockBg = document.createElement('div');
    dockBg.className = 'hand-dock-backdrop';
    this.handFanEl = document.createElement('div');
    this.handFanEl.className = 'hand-fan';
    handDock.append(dockBg, this.handFanEl);

    // 5. StS2 Bottom-Left Corner: Energy Orb + Secondary Class Resource Orb + Draw Pile
    const bottomLeft = document.createElement('div');
    bottomLeft.className = 'sts-bottom-left';

    const orbsCluster = document.createElement('div');
    orbsCluster.className = 'orbs-cluster';

    this.energyOrbEl = document.createElement('div');
    this.energyOrbEl.className = 'energy-orb';
    this.energyValEl = document.createElement('div');
    this.energyValEl.className = 'energy-val';
    this.energyValEl.textContent = '3/3';
    const energyLbl = document.createElement('div');
    energyLbl.className = 'energy-lbl';
    energyLbl.textContent = 'ENERGY';
    this.energyOrbEl.append(this.energyValEl, energyLbl);

    this.secondaryOrbEl = document.createElement('div');
    this.secondaryOrbEl.className = 'secondary-orb';

    orbsCluster.append(this.energyOrbEl, this.secondaryOrbEl);

    const drawBadge = document.createElement('div');
    drawBadge.className = 'pile-badge';
    this.drawNumEl = document.createElement('span');
    this.drawNumEl.className = 'pile-num';
    this.drawNumEl.textContent = String(this.drawCount);
    drawBadge.append(document.createTextNode('📚 抽牌堆 '), this.drawNumEl);

    bottomLeft.append(orbsCluster, drawBadge);

    // 6. StS2 Bottom-Right Corner: End Turn + Exhaust + Discard Pile
    const bottomRight = document.createElement('div');
    bottomRight.className = 'sts-bottom-right';

    const endTurnBtn = document.createElement('button');
    endTurnBtn.type = 'button';
    endTurnBtn.className = 'end-turn-btn';
    endTurnBtn.textContent = '結束回合';
    endTurnBtn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      this.handleEndTurn();
    });

    const rightPilesRow = document.createElement('div');
    rightPilesRow.className = 'right-piles-row';

    const exhaustBadge = document.createElement('div');
    exhaustBadge.className = 'exhaust-badge';
    this.exhaustNumEl = document.createElement('span');
    this.exhaustNumEl.textContent = String(this.exhaustCount);
    exhaustBadge.append(document.createTextNode('💨 消耗 '), this.exhaustNumEl);

    const discardBadge = document.createElement('div');
    discardBadge.className = 'pile-badge';
    this.discardNumEl = document.createElement('span');
    this.discardNumEl.className = 'pile-num';
    this.discardNumEl.textContent = String(this.discardCount);
    discardBadge.append(document.createTextNode('🗑️ 棄牌堆 '), this.discardNumEl);

    rightPilesRow.append(exhaustBadge, discardBadge);
    bottomRight.append(endTurnBtn, rightPilesRow);

    this.stageEl.append(
      backdropLayer,
      emberLayer,
      relicStrip,
      cadenceEl,
      this.chapterBannerEl,
      this.toastEl,
      this.arcOverlayEl,
      this.unitsLayerEl,
      this.debugOverlayEl,
      this.vfxLayerEl,
      this.evoBannerEl,
      this.cancelBannerEl,
      handDock,
      bottomLeft,
      bottomRight,
      topBar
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
      { label: 'PLAYER', x: KILLER_X },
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

  private makeBarBtn(
    html: string,
    extraClass: string,
    onClick: () => void
  ): HTMLButtonElement {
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
      if (ev.key === 'Escape' && this.selectedCardId) {
        this.selectedCardId = null;
        this.updateTargetingVisuals();
      } else if (ev.key.toLowerCase() === 'r' && !ev.ctrlKey && !ev.metaKey) {
        this.resetCombatState(true);
      }
    });

    this.stageEl.addEventListener('click', (ev) => {
      const target = ev.target as HTMLElement;
      if (
        this.selectedCardId &&
        !target.closest('.comic-card') &&
        !target.closest('.unit-slot.targetable') &&
        !target.closest('.top-bar')
      ) {
        this.selectedCardId = null;
        this.updateTargetingVisuals();
      }
    });
  }

  private updateScale(): void {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    this.stageScale = Math.min(vw / STAGE_W, vh / STAGE_H);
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
    const act = this.getActiveAct();
    this.showToast(`🌌 已切換章節背景：${act.name}`);
  }

  private async handleRescan(): Promise<void> {
    this.btnRescan.classList.remove('spinning');
    void this.btnRescan.offsetWidth;
    this.btnRescan.classList.add('spinning');

    const counts = await this.assets.rescanAssets();
    this.updateAssetCounter(counts);
    this.refreshImages();
    this.renderHand();
    this.showToast(
      `🔄 PNG 熱替換重掃完成：已載入 ${counts.loaded} 張 ｜ 剪影佔位 ${counts.placeholder} 張`
    );
  }

  private handleEndTurn(): void {
    this.turn += 1;
    const ks = this.killerState;
    ks.energy = ks.maxEnergy;
    ks.block = 0;
    this.selectedCardId = null;
    this.hoveredCardId = null;

    // Clear enemy stun after skipped turn
    for (const e of this.enemies) {
      if (e.hp > 0 && e.stunned) {
        e.stunned = false;
      }
    }

    // Cycle draw / discard piles cleanly, preserving Kakuja evolution state
    this.discardCount = 0;
    this.drawCount = Math.max(0, this.deckTotal - this.data.characters.kaneki.hand.length);
    this.hand = this.buildInitialHand(ks.kakujaAwakened);

    this.triggerFlash('orange');
    this.syncHudBars();
    this.syncUnitHudInPlace();
    this.renderHand();
    this.updateTargetingVisuals();
    this.showToast(`🔄 第 ${this.turn} 回合開始 — 能量恢復 3/3，已抽滿 5 張手牌${ks.kakujaAwakened ? '（半赫者進化保留）' : ''}`);
  }

  private updateAssetCounter(counts: AssetCounts): void {
    this.assetCountEl.innerHTML = `<span class="count-png">PNG ${counts.loaded}</span><span>|</span><span class="count-ph">剪影 ${counts.placeholder}</span>`;
    this.assetCountEl.title = `PNG 已載入: ${counts.loaded} | 剪影佔位: ${counts.placeholder}`;
  }

  private renderAll(): void {
    this.renderBackdrop();
    this.syncHudBars();
    this.rebuildUnits();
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
    this.topDeckEl.textContent = `🃏 ${this.deckTotal}`;
    this.turnPillEl.textContent = `TURN ${this.turn}`;
    this.energyValEl.textContent = `${ks.energy}/${ks.maxEnergy}`;
    this.drawNumEl.textContent = String(this.drawCount);
    this.discardNumEl.textContent = String(this.discardCount);
    this.exhaustNumEl.textContent = String(this.exhaustCount);

    const hungerPips = Array.from({ length: ks.maxHunger }, (_, i) => {
      return `<span class="pip ${i < ks.hunger ? 'hunger-on' : ''}"></span>`;
    }).join('');
    const rcPips = Array.from({ length: ks.rcThreshold }, (_, i) => {
      return `<span class="pip ${i < ks.rcCells ? 'rc-on' : ''}"></span>`;
    }).join('');

    this.secondaryOrbEl.classList.toggle('awakened', ks.kakujaAwakened);
    this.secondaryOrbEl.innerHTML = `
      <div class="sec-line">
        <span>飢餓 ${ks.hunger}/${ks.maxHunger}</span>
        <span class="gauge-pips">${hungerPips}</span>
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

  private rebuildUnits(): void {
    this.unitsLayerEl.innerHTML = '';
    this.breathingTargets = [];
    this.enemySlotNodes.clear();

    const kData = this.data.characters.kaneki;
    const kEntry = this.assets.getAsset(kData.spriteKey)?.entry;
    const kw = kEntry?.width ?? 250;
    const kh = kEntry?.height ?? 330;

    // 1. Player Killer (Kaneki)
    const kNode = document.createElement('div');
    kNode.className = 'unit-slot role-killer';
    kNode.style.left = `${KILLER_X}px`;
    kNode.innerHTML = `
      <div class="slot-plate"></div>
      <div class="unit-sprite-wrap" style="width:${kw}px;height:${kh}px;">
        <div class="unit-sprite-anim">
          <img class="unit-sprite-img" data-asset-key="${kData.spriteKey}" src="${this.assets.getAssetUrl(kData.spriteKey)}" alt="${kData.name}" />
        </div>
      </div>
      <div class="unit-hud-bar" style="width:170px;">
        <div class="unit-label-row">
          <span>${kData.name}</span>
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
      amp: 1.08
    });

    // 2. Entity Spider-Claw Barricade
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
      <div class="target-reticle-badge">點擊撕咬</div>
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

    // 3. Entity Minion Slots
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
    if (ks.vigor > 0) pills.push(`<span class="mini-pill vigor">🔥氣勢+${ks.vigor}</span>`);
    if (ks.thornsBleed > 0) pills.push(`<span class="mini-pill thorns">🩸反傷${ks.thornsBleed}</span>`);
    return pills.join('');
  }

  private buildEnemyInnerHtml(enemy: RuntimeEnemy, ew: number, eh: number): string {
    const intentTop = -Math.round(eh * 0.92) - 26;
    const pills: string[] = [];
    if (enemy.block > 0) pills.push(`<span class="mini-pill block">🛡️${enemy.block}</span>`);
    if (enemy.bleed > 0) pills.push(`<span class="mini-pill bleed">🩸${enemy.bleed}</span>`);
    if (enemy.vulnerable > 0) pills.push(`<span class="mini-pill vuln">🟣重傷${enemy.vulnerable}</span>`);

    const intentText = enemy.stunned ? '💫 昏迷（本回合無法行動）' : enemy.intent;

    return `
      <div class="slot-plate"></div>
      <div class="target-reticle-badge">點擊施放</div>
      <div class="broken-stamp">${enemy.hp <= 0 ? '已吞噬' : ''}</div>
      <div class="unit-intent ${enemy.stunned ? 'stunned' : ''}" style="top:${intentTop}px;">${intentText}</div>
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
        <div class="unit-mini-statuses">${pills.join('')}</div>
      </div>
    `;
  }

  private syncUnitHudInPlace(): void {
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
        intentEl.textContent = enemy.stunned ? '💫 昏迷（本回合無法行動）' : enemy.intent;
      }

      const mini = node.querySelector('.unit-mini-statuses');
      if (mini) {
        const pills: string[] = [];
        if (enemy.block > 0) pills.push(`<span class="mini-pill block">🛡️${enemy.block}</span>`);
        if (enemy.bleed > 0) pills.push(`<span class="mini-pill bleed">🩸${enemy.bleed}</span>`);
        if (enemy.vulnerable > 0) pills.push(`<span class="mini-pill vuln">🟣重傷${enemy.vulnerable}</span>`);
        mini.innerHTML = pills.join('');
      }
    }

    this.syncHudBars();
  }

  private refreshImages(): void {
    this.renderBackdrop();
    const imgs = this.unitsLayerEl.querySelectorAll<HTMLImageElement>('img[data-asset-key]');
    for (const img of imgs) {
      const key = img.dataset.assetKey;
      if (!key) continue;
      const url = this.assets.getAssetUrl(key);
      if (url && img.src !== url) {
        img.src = url;
      }
    }
  }

  private renderHand(): void {
    const mid = (this.hand.length - 1) / 2;
    this.handFanEl.innerHTML = '';

    this.hand.forEach((card, idx) => {
      const offset = idx - mid;
      const rot = offset * 3.8;
      const archY = Math.abs(offset) * Math.abs(offset) * 3.2;

      const el = document.createElement('div');
      el.className = 'comic-card';
      if (card.cost > this.killerState.energy) el.classList.add('unaffordable');
      if (card.id === this.selectedCardId) el.classList.add('selected');
      if (card.isEvolved) {
        el.classList.add('evolved');
        if (this.justEvolved) el.classList.add('evolved-pop');
      }
      el.dataset.cardId = card.id;
      el.style.zIndex = `${20 + idx}`;
      el.style.transform = `translateY(${archY}px) rotate(${rot}deg)`;

      const isBypass =
        card.targetSlots.includes('MID') || card.targetSlots.includes('BACK');
      const borderStyle = card.isEvolved ? 'kagune_evolved_gold' : 'kagune_crimson';

      let topRightBadge = `<div class="card-type-gem ${card.type}">${card.type}</div>`;
      if (card.isEvolved) {
        topRightBadge = `<div class="card-evolved-tag">🔥 赫者蛻變</div>`;
      } else if (card.enchantment) {
        topRightBadge = `<div class="card-enchant-badge">✦ ${card.enchantment}</div>`;
      }

      el.innerHTML = `
        <div class="card-layer-art">
          <img class="card-art-img" src="${this.assets.getAssetUrl(card.artKey)}" alt="${card.name}" />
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

      el.addEventListener('mouseenter', () => {
        this.hoveredCardId = card.id;
        this.updateTargetingVisuals();
      });
      el.addEventListener('mouseleave', () => {
        if (this.hoveredCardId === card.id) {
          this.hoveredCardId = null;
          this.updateTargetingVisuals();
        }
      });
      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        this.handleCardClick(card);
      });

      this.handFanEl.appendChild(el);
    });

    if (this.justEvolved) {
      this.justEvolved = false;
    }
  }

  private highlightKeywords(text: string): string {
    return text
      .replace(/【流血】/g, '<span class="kw-dmg">【流血】</span>')
      .replace(/【捕食】/g, '<span class="kw-devour">【捕食】</span>')
      .replace(/【神力赫包】/g, '<span class="kw-evo">【神力赫包】</span>')
      .replace(/【已吞噬神力蛻變】/g, '<span class="kw-evo">【已吞噬神力蛻變】</span>')
      .replace(/【格擋】/g, '<span class="kw-block">【格擋】</span>')
      .replace(/【氣勢 Vigor】/g, '<span class="kw-buff">【氣勢 Vigor】</span>')
      .replace(/【昏迷】/g, '<span class="kw-block">【昏迷】</span>');
  }

  private getActiveCard(): RuntimeCard | null {
    const id = this.selectedCardId ?? this.hoveredCardId;
    if (!id) return null;
    return this.hand.find((c) => c.id === id) ?? null;
  }

  private getValidTargetsForCard(card: RuntimeCard): SlotId[] {
    const valid: SlotId[] = [];
    for (const slot of card.targetSlots) {
      if (slot === 'SELF') {
        valid.push('SELF');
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

    const cardEls = this.handFanEl.querySelectorAll<HTMLElement>('.comic-card');
    for (const el of cardEls) {
      el.classList.toggle('selected', el.dataset.cardId === this.selectedCardId);
    }

    if (this.selectedCardId && card) {
      this.cancelBannerEl.textContent = `已選取「${card.name}」— 請點擊高亮目標格位施放（Esc 取消）`;
      this.cancelBannerEl.classList.add('visible');
    } else {
      this.cancelBannerEl.classList.remove('visible');
    }

    if (this.barrierSlotNode) {
      const ok = validTargets.includes('BARRIER');
      this.barrierSlotNode.classList.toggle('target-valid', ok);
      this.barrierSlotNode.classList.toggle('targetable', ok && this.selectedCardId !== null);
      const bBadge = this.barrierSlotNode.querySelector('.target-reticle-badge');
      if (bBadge && card) {
        bBadge.textContent = card.isDevour ? '啃食蛛爪檻 +1赫包' : '點擊斬碎';
      }
    }

    if (this.killerSlotNode) {
      this.killerSlotNode.classList.toggle('target-valid', validTargets.includes('SELF'));
    }

    for (const enemy of this.enemies) {
      const node = this.enemySlotNodes.get(enemy.id);
      if (!node) continue;
      const ok = validTargets.includes(enemy.slot);
      node.classList.toggle('target-valid', ok);
      node.classList.toggle('targetable', ok && this.selectedCardId !== null);
      const badge = node.querySelector('.target-reticle-badge');
      if (badge && card) {
        if (card.isPull) badge.textContent = '捕食強拽至前排！';
        else if (card.isDevour) badge.textContent = '啃食回血 +1赫包';
        else badge.textContent = '點擊施放';
      }
    }

    this.renderTrajectoryArcs(card, validTargets);
  }

  private renderTrajectoryArcs(card: RuntimeCard | null, validTargets: SlotId[]): void {
    if (!card || validTargets.length === 0) {
      this.arcOverlayEl.innerHTML = '';
      return;
    }

    const accent = card.isEvolved ? '#fde047' : card.isDevour ? '#ff5a1f' : '#e11d48';
    const markerId = 'arrow-entity';
    const paths: string[] = [];

    for (const slot of validTargets) {
      if (slot === 'SELF') continue;
      const tx = SLOT_X[slot];
      const ty = slot === 'BARRIER' ? 355 : 338;
      const startX = KILLER_X + 46;
      const startY = 345;
      const isOverhead = slot === 'MID' || slot === 'BACK';
      const ctrlY = isOverhead ? 118 : 258;
      const midX = (startX + tx) / 2;

      paths.push(`
        <path class="trajectory-path"
              d="M ${startX} ${startY} Q ${midX} ${ctrlY} ${tx - 10} ${ty}"
              stroke="${accent}"
              marker-end="url(#${markerId})" />
      `);

      if (isOverhead) {
        const label = card.isPull ? '越檻捕食強拽' : '穿透蛛爪檻';
        paths.push(`
          <g transform="translate(${midX}, ${ctrlY + 52})">
            <rect x="-44" y="-12" width="88" height="22" rx="5" fill="#0b090e" stroke="${accent}" stroke-width="2"/>
            <text x="0" y="3" text-anchor="middle" font-family="'Noto Sans TC', sans-serif" font-size="10.2" font-weight="900" fill="#fff">${label}</text>
          </g>
        `);
      }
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
    if (card.cost > this.killerState.energy) {
      this.energyOrbEl.classList.remove('no-energy');
      void this.energyOrbEl.offsetWidth;
      this.energyOrbEl.classList.add('no-energy');
      this.showToast(`⚠️ 能量不足（需要 ${card.cost}）— 可點擊右下角「結束回合」恢復能量`);
      return;
    }

    if (card.targetSlots.length === 1 && card.targetSlots[0] === 'SELF') {
      this.executeCard(card, 'SELF');
      return;
    }

    if (this.selectedCardId === card.id) {
      this.selectedCardId = null;
    } else {
      this.selectedCardId = card.id;
      if (this.getValidTargetsForCard(card).length === 0) {
        this.selectedCardId = null;
        this.showToast('目前無有效目標，請點擊「♻️ 重置」');
      }
    }
    this.updateTargetingVisuals();
  }

  private handleSlotClick(slot: Exclude<SlotId, 'SELF'>): void {
    if (!this.selectedCardId) return;
    const card = this.hand.find((c) => c.id === this.selectedCardId);
    if (!card) return;
    if (!this.getValidTargetsForCard(card).includes(slot)) return;
    this.executeCard(card, slot);
  }

  private executeCard(card: RuntimeCard, slot: SlotId): void {
    const ks = this.killerState;
    ks.energy = Math.max(0, ks.energy - card.cost);
    this.selectedCardId = null;
    this.discardCount += 1;

    const logs: string[] = [];

    if (card.id === 'kaneki_crack') {
      ks.hp = Math.max(1, ks.hp - 3);
      ks.energy += 1;
      ks.vigor += 6;
      this.spawnFloater(KILLER_X, 275, '-3 HP', 'dmg');
      this.spawnFloater(KILLER_X, 234, '+1 能量 / +6 氣勢', 'buff');
      this.triggerFlash('crimson');
      logs.push('扳指覺醒 (-3 HP / +1 能量 / +6 氣勢)');
    } else if (card.id === 'kaneki_guard') {
      const blk = card.block ?? 9;
      ks.block += blk;
      ks.thornsBleed += card.isEvolved ? 8 : 4;
      this.spawnFloater(KILLER_X, 265, `+${blk} 格擋`, 'buff');
      if (card.isEvolved) {
        const healed = this.healKiller(4);
        logs.push(`不滅獨眼骨甲 (+${blk} 格擋 / 回復 ${healed} HP / 反傷 8)`);
      } else {
        logs.push(`四赫交錯護體 (+${blk} 格擋 / 反傷 4)`);
      }
    }

    if (card.damage && slot !== 'SELF') {
      const dmg = card.damage + ks.vigor;
      ks.vigor = 0;

      if (slot === 'BARRIER') {
        this.damageBarrier(dmg);
        this.spawnSlashBurst(SLOT_X.BARRIER, 350, card.isEvolved ? '#fde047' : '#ff5a1f');
        logs.push(`${card.name} 撕咬蛛爪檻 (-${dmg})`);
      } else {
        const enemy = this.findEnemyAt(slot);
        if (enemy) {
          const fromSlot = enemy.slot;
          this.damageEnemy(enemy, dmg, false);
          this.spawnSlashBurst(SLOT_X[fromSlot], 342, card.isEvolved ? '#fde047' : '#e11d48');

          if (card.id === 'kaneki_lash') {
            enemy.bleed += card.isEvolved ? 5 : 2;
          }
          if (card.isEvolved && card.isPull) {
            enemy.stunned = true;
          }

          if (card.isPull && fromSlot !== 'MELEE') {
            this.swapEnemyToMelee(enemy);
            this.damageEnemy(enemy, 3, true);
            this.triggerShake('hard');
            this.triggerFlash('crimson');
            this.spawnFloater(SLOT_X.MELEE, 222, '越檻強拽換位！', 'break');
            logs.push(`${card.name} 將 ${enemy.name} 由 ${fromSlot} 強拽至 MELEE (-${dmg} / 碰撞 -3)`);
          } else {
            this.triggerShake(card.isEvolved ? 'hard' : 'soft');
            logs.push(`${card.name} 擊中 ${enemy.name} (-${dmg})`);
          }
        }
      }
    }

    if (card.healOnHit && card.healOnHit > 0) {
      const healed = this.healKiller(card.healOnHit);
      logs.push(`捕食 +${healed} HP`);
    }

    if (card.hungerGain && card.hungerGain > 0) {
      ks.hunger = Math.min(ks.maxHunger, ks.hunger + card.hungerGain);
      logs.push(`飢餓度 +${card.hungerGain}`);
    }

    if (card.rcGain && card.rcGain > 0) {
      ks.rcCells += card.rcGain;
      this.spawnFloater(KILLER_X + 18, 198, `神力赫包 +${card.rcGain}`, 'rc');
      logs.push(`神力赫包 +${card.rcGain}`);

      if (ks.rcCells >= ks.rcThreshold && !ks.kakujaAwakened) {
        this.triggerKakujaEvolution();
      }
    }

    if (logs.length > 0) {
      this.showToast(`🩸 ${logs.join(' • ')}`);
    }

    this.syncUnitHudInPlace();
    this.renderHand();
    this.updateTargetingVisuals();
  }

  private healKiller(amount: number): number {
    const ks = this.killerState;
    const prev = ks.hp;
    ks.hp = Math.min(ks.maxHp, ks.hp + amount);
    const actual = ks.hp - prev;
    this.spawnFloater(KILLER_X, 250, `捕食 +${amount} HP`, 'heal');
    return actual > 0 ? actual : amount;
  }

  private triggerKakujaEvolution(): void {
    this.killerState.kakujaAwakened = true;
    this.justEvolved = true;
    this.stageEl.classList.add('kakuja-mode');

    this.hand = this.hand.map((card) => {
      if (!card.evolved) return card;
      return {
        ...card,
        name: card.evolved.name ?? card.name,
        damage: card.evolved.damage ?? card.damage,
        block: card.evolved.block ?? card.block,
        healOnHit: card.evolved.healOnHit ?? card.healOnHit,
        rangeLabel: card.evolved.rangeLabel ?? card.rangeLabel,
        targetSlots: card.evolved.targetSlots ? [...card.evolved.targetSlots] : card.targetSlots,
        desc: card.evolved.desc ?? card.desc,
        isEvolved: true
      };
    });

    this.triggerFlash('gold');
    this.triggerShake('hard');

    this.evoBannerEl.textContent = '🔥 吞噬神力覺醒！手牌蛻變為【半赫者巨刃】！';
    this.evoBannerEl.classList.remove('show');
    void this.evoBannerEl.offsetWidth;
    this.evoBannerEl.classList.add('show');
  }

  private damageBarrier(amount: number): void {
    const wasAlive = this.barrierHp > 0;
    this.barrierHp = Math.max(0, this.barrierHp - amount);
    this.spawnFloater(SLOT_X.BARRIER, 308, `-${amount}`, 'break');
    if (this.barrierSlotNode) {
      this.barrierSlotNode.classList.add('hit-flash');
      window.setTimeout(() => this.barrierSlotNode?.classList.remove('hit-flash'), 170);
    }
    if (wasAlive && this.barrierHp <= 0) {
      for (const e of this.enemies) {
        if (e.hp > 0) e.vulnerable += 2;
      }
      this.triggerFlash('orange');
      this.spawnFloater(SLOT_X.BARRIER, 258, '封鎖檻碎裂！全敵重傷', 'break');
    }
  }

  private damageEnemy(enemy: RuntimeEnemy, raw: number, pierceHalfBlock: boolean): void {
    const vulnMult = enemy.vulnerable > 0 ? 1.5 : 1;
    const total = Math.round(raw * vulnMult);
    let remaining = total;

    if (enemy.block > 0) {
      const eff = pierceHalfBlock ? Math.floor(enemy.block * 0.5) : enemy.block;
      const absorbed = Math.min(eff, remaining);
      enemy.block = Math.max(0, enemy.block - absorbed);
      remaining -= absorbed;
    }

    enemy.hp = Math.max(0, enemy.hp - remaining);
    this.flashEnemy(enemy);
    this.spawnFloater(SLOT_X[enemy.slot], 298, `-${total}${vulnMult > 1 ? '!' : ''}`, 'dmg');
  }

  private flashEnemy(enemy: RuntimeEnemy): void {
    const node = this.enemySlotNodes.get(enemy.id);
    if (!node) return;
    node.classList.add('hit-flash');
    window.setTimeout(() => node.classList.remove('hit-flash'), 170);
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
    if (slot === 'SELF' || slot === 'BARRIER') return undefined;
    return this.enemies.find((e) => e.slot === slot && e.hp > 0);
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

  private spawnSlashBurst(x: number, y: number, color: string): void {
    const el = document.createElement('div');
    el.className = 'slash-burst';
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    el.innerHTML = `
      <svg width="160" height="160" viewBox="0 0 160 160">
        <path d="M18 134 L142 22 L120 46 L36 146 Z" fill="${color}" stroke="#07060a" stroke-width="4"/>
        <path d="M24 38 L138 130" stroke="#fff" stroke-width="5" stroke-linecap="round"/>
      </svg>
    `;
    this.vfxLayerEl.appendChild(el);
    window.setTimeout(() => el.remove(), 400);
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
    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
    }
    this.toastTimer = window.setTimeout(() => {
      this.toastEl.classList.remove('show');
    }, 3400);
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
