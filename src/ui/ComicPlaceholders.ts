import type { AssetCategory, ManifestAssetEntry } from '../types';

function escapeXml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function toSvgDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.trim())}`;
}

function displayPath(manifestPath: string): string {
  return manifestPath.startsWith('public/') ? manifestPath : `public/${manifestPath}`;
}

function truncatePath(fullPath: string, maxLen: number): string {
  if (fullPath.length <= maxLen) return fullPath;
  const parts = fullPath.split('/');
  if (parts.length >= 2) {
    const tail = parts.slice(-2).join('/');
    if (tail.length + 4 <= maxLen) return `.../${tail}`;
  }
  return `...${fullPath.slice(-(maxLen - 3))}`;
}

function buildPathBadge(
  cx: number,
  y: number,
  width: number,
  accent: string,
  fullPath: string,
  label: string,
  compact = false
): string {
  const safeLabel = escapeXml(label);
  const safePath = escapeXml(compact ? truncatePath(fullPath, 31) : truncatePath(fullPath, 42));
  const h = compact ? 31 : 40;
  const x = cx - width / 2;
  const fontSizeLabel = compact ? 10 : 12;
  const fontSizePath = compact ? 8.1 : 9.2;

  return `
    <g>
      <rect x="${x}" y="${y}" width="${width}" height="${h}" rx="5"
            fill="#0b090e" fill-opacity="0.94" stroke="#07060a" stroke-width="4" />
      <rect x="${x + 1.5}" y="${y + 1.5}" width="${width - 3}" height="${h - 3}" rx="4"
            fill="none" stroke="${accent}" stroke-width="1.35" stroke-opacity="0.9" />
      <text x="${cx}" y="${y + (compact ? 12.5 : 15.5)}" text-anchor="middle"
            font-family="'Noto Sans TC', sans-serif" font-size="${fontSizeLabel}" font-weight="900"
            fill="#f8fafc" letter-spacing="0.4">${safeLabel}</text>
      <text x="${cx}" y="${y + (compact ? 25 : 30.5)}" text-anchor="middle"
            font-family="ui-monospace, Consolas, monospace" font-size="${fontSizePath}" font-weight="700"
            fill="${accent}">${safePath}</text>
    </g>
  `;
}

function buildKanekiSilhouette(w: number, h: number, entry: ManifestAssetEntry): string {
  const rim = '#e11d48';
  const expected = displayPath(entry.path);
  return `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
      <defs>
        <linearGradient id="kBody" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#26141f"/>
          <stop offset="60%" stop-color="#110b12"/>
          <stop offset="100%" stop-color="#07060a"/>
        </linearGradient>
        <filter id="kGlow" x="-25%" y="-25%" width="150%" height="150%">
          <feDropShadow dx="0" dy="0" stdDeviation="4" flood-color="#ff5a1f" flood-opacity="0.72"/>
        </filter>
      </defs>
      <g filter="url(#kGlow)">
        <path d="M98 158 C56 116, 22 108, 12 62 C36 86, 62 94, 108 140 Z"
              fill="#9f1239" stroke="#07060a" stroke-width="5" stroke-linejoin="round"/>
        <path d="M106 168 C48 164, 14 148, 8 118 C34 134, 68 142, 114 156 Z"
              fill="#e11d48" stroke="#07060a" stroke-width="5" stroke-linejoin="round"/>
        <path d="M148 152 C192 108, 220 92, 238 42 C224 88, 194 122, 158 164 Z"
              fill="#be123c" stroke="#07060a" stroke-width="5" stroke-linejoin="round"/>
        <path d="M146 172 C196 156, 226 150, 244 122 C218 162, 188 182, 142 186 Z"
              fill="#ff5a1f" stroke="#07060a" stroke-width="5" stroke-linejoin="round"/>
      </g>
      <path d="M102 212 L88 262 L76 300 L102 303 L114 260 L124 226 L136 262 L148 303 L174 300 L162 256 L146 212 Z"
            fill="url(#kBody)" stroke="#07060a" stroke-width="5.5" stroke-linejoin="round"/>
      <path d="M90 120 L158 118 L178 178 L168 232 L138 220 L126 234 L108 222 L80 230 L74 176 Z"
            fill="url(#kBody)" stroke="#07060a" stroke-width="5.5" stroke-linejoin="round"/>
      <path d="M156 126 L196 164 L216 184 L204 194 L182 178 L152 152"
            fill="url(#kBody)" stroke="#07060a" stroke-width="5" stroke-linejoin="round"/>
      <ellipse cx="126" cy="90" rx="28" ry="30" fill="#18121b" stroke="#07060a" stroke-width="5"/>
      <path d="M94 94 L92 66 L108 72 L114 50 L128 66 L146 50 L146 72 L162 66 L156 96 L142 78 L128 90 L114 78 Z"
            fill="#e2e8f0" stroke="#07060a" stroke-width="4" stroke-linejoin="round"/>
      <path d="M104 94 L148 94 L144 114 L126 122 L108 114 Z"
            fill="#07060a" stroke="#07060a" stroke-width="3"/>
      <circle cx="137" cy="88" r="5.5" fill="#07060a"/>
      <circle cx="137" cy="88" r="3" fill="#ff5a1f"/>
      <line x1="68" y1="303.6" x2="184" y2="303.6" stroke="#ff5a1f" stroke-width="2" stroke-dasharray="5 4"/>
      ${buildPathBadge(w / 2, 244, 224, rim, expected, entry.label)}
    </svg>
  `;
}

function buildGenericKillerSilhouette(w: number, h: number, entry: ManifestAssetEntry): string {
  const rim = '#ff5a1f';
  const expected = displayPath(entry.path);
  return `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
      <path d="M88 214 L84 270 L76 310 L108 313 L114 268 L126 236 L138 268 L142 313 L176 310 L166 266 L160 214 Z"
            fill="#141118" stroke="#07060a" stroke-width="6"/>
      <path d="M74 102 L126 94 L178 102 L188 182 L170 222 L80 222 L66 180 Z"
            fill="#1b1620" stroke="#07060a" stroke-width="6"/>
      <ellipse cx="126" cy="66" rx="25" ry="31" fill="#dbe3ea" stroke="#07060a" stroke-width="5.5"/>
      <line x1="68" y1="${+(h * 0.92).toFixed(1)}" x2="184" y2="${+(h * 0.92).toFixed(1)}" stroke="${rim}" stroke-width="2" stroke-dasharray="5 4"/>
      ${buildPathBadge(w / 2, h - 86, 224, rim, expected, entry.label)}
    </svg>
  `;
}

function buildEntityBarrierSilhouette(w: number, h: number, entry: ManifestAssetEntry): string {
  const rim = '#ff5a1f';
  const expected = displayPath(entry.path);
  const footY = +(h * 0.92).toFixed(1);
  return `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
      <defs>
        <linearGradient id="clawGrad" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0%" stop-color="#0b090e"/>
          <stop offset="65%" stop-color="#221520"/>
          <stop offset="100%" stop-color="#431407"/>
        </linearGradient>
        <filter id="entGlow" x="-30%" y="-30%" width="160%" height="160%">
          <feDropShadow dx="0" dy="0" stdDeviation="4" flood-color="#ff5a1f" flood-opacity="0.9"/>
        </filter>
      </defs>
      <!-- Cracked Molten Ground Rift anchored at footY -->
      <ellipse cx="${w / 2}" cy="${footY}" rx="64" ry="12" fill="#0b090e" stroke="#ff5a1f" stroke-width="2.5"/>
      <path d="M22 ${footY} L48 ${footY - 6} L75 ${footY + 2} L106 ${footY - 7} L130 ${footY}"
            fill="none" stroke="#fb923c" stroke-width="2.5"/>
      <!-- Jagged Obsidian Spider Claws erupting upward -->
      <g filter="url(#entGlow)">
        <!-- Left Outer Claw -->
        <path d="M22 ${footY} L8 158 L24 94 L18 38 L46 86 L40 156 L50 ${footY} Z"
              fill="url(#clawGrad)" stroke="#07060a" stroke-width="5" stroke-linejoin="round"/>
        <!-- Center Spear Claw -->
        <path d="M56 ${footY} L52 132 L66 64 L75 10 L86 64 L98 132 L94 ${footY} Z"
              fill="url(#clawGrad)" stroke="#07060a" stroke-width="5" stroke-linejoin="round"/>
        <!-- Right Outer Claw -->
        <path d="M100 ${footY} L110 156 L104 86 L132 38 L126 94 L142 158 L128 ${footY} Z"
              fill="url(#clawGrad)" stroke="#07060a" stroke-width="5" stroke-linejoin="round"/>
        <!-- Molten Orange Entity Energy Veins -->
        <path d="M26 196 L32 110 L22 52 M75 212 L75 88 L75 24 M124 196 L118 110 L128 52"
              fill="none" stroke="#ff5a1f" stroke-width="2.8" stroke-linecap="round"/>
        <!-- Glowing Binding Web & Runes -->
        <path d="M22 142 Q75 118 128 142 M28 96 Q75 130 122 96" fill="none" stroke="#fb923c" stroke-width="2.4" stroke-dasharray="5 3"/>
        <polygon points="75,112 96,144 75,176 54,144" fill="#180b07" stroke="#ff5a1f" stroke-width="3"/>
        <circle cx="75" cy="144" r="9" fill="#fb923c" stroke="#07060a" stroke-width="2.2"/>
        <ellipse cx="75" cy="144" rx="2.8" ry="6.5" fill="#07060a"/>
      </g>
      <line x1="8" y1="${footY}" x2="${w - 8}" y2="${footY}" stroke="${rim}" stroke-width="2" stroke-dasharray="5 4"/>
      ${buildPathBadge(w / 2, h - 62, 140, rim, expected, entry.label, true)}
    </svg>
  `;
}

function buildEnemySilhouette(
  w: number,
  h: number,
  category: AssetCategory,
  entry: ManifestAssetEntry
): string {
  const expected = displayPath(entry.path);
  const footY = +(h * 0.92).toFixed(1);

  if (category === 'enemy_melee') {
    // 斷鉤狂信盾衛 — Rusted sacrificial meat hook + nailed plank shield
    const rim = '#ff5a1f';
    return `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
        <defs>
          <linearGradient id="zealotBody" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#2c1d21"/>
            <stop offset="100%" stop-color="#0b090e"/>
          </linearGradient>
        </defs>
        <!-- Heavy Boots -->
        <path d="M72 192 L62 250 L92 253 L102 204 L118 204 L126 253 L156 250 L146 192 Z"
              fill="url(#zealotBody)" stroke="#07060a" stroke-width="5.5" stroke-linejoin="round"/>
        <!-- Cultist Armored Torso -->
        <path d="M58 94 L108 78 L156 96 L162 196 L56 196 Z"
              fill="url(#zealotBody)" stroke="#07060a" stroke-width="5.5" stroke-linejoin="round"/>
        <!-- Iron-Caged Zealot Hood -->
        <path d="M84 86 L92 34 L124 34 L132 86 Z" fill="#1f171b" stroke="#07060a" stroke-width="5"/>
        <line x1="94" y1="58" x2="122" y2="58" stroke="#ff5a1f" stroke-width="3.5"/>
        <!-- Giant Nailed Plank Shield -->
        <path d="M18 90 L76 78 L80 202 L48 228 L16 198 Z"
              fill="#3b2316" stroke="#07060a" stroke-width="5.5" stroke-linejoin="round"/>
        <path d="M22 126 L76 116 M20 164 L78 154" stroke="#07060a" stroke-width="4"/>
        <path d="M24 94 L72 86" stroke="#fb923c" stroke-width="2.5"/>
        <!-- Massive Rusted Sacrificial Meat Hook -->
        <line x1="154" y1="138" x2="178" y2="58" stroke="#07060a" stroke-width="10" stroke-linecap="round"/>
        <line x1="154" y1="138" x2="178" y2="58" stroke="#78350f" stroke-width="4" stroke-linecap="round"/>
        <path d="M178 58 C186 24, 152 12, 138 36 C152 34, 160 44, 152 54"
              fill="none" stroke="#07060a" stroke-width="11" stroke-linecap="round"/>
        <path d="M178 58 C186 24, 152 12, 138 36 C152 34, 160 44, 152 54"
              fill="none" stroke="#fb923c" stroke-width="4.2" stroke-linecap="round"/>
        <line x1="40" y1="${footY}" x2="165" y2="${footY}" stroke="${rim}" stroke-width="2" stroke-dasharray="5 4"/>
        ${buildPathBadge(w / 2, h - 62, 180, rim, expected, entry.label, true)}
      </svg>
    `;
  }

  if (category === 'enemy_mid') {
    // 黑霧強光傀儡 — Puppeteer strings + corrupted orange flashlight beam
    const rim = '#fb923c';
    return `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
        <defs>
          <radialGradient id="corruptBeam" cx="0.2" cy="0.45" r="0.82">
            <stop offset="0%" stop-color="#fde047" stop-opacity="0.72"/>
            <stop offset="55%" stop-color="#ff5a1f" stop-opacity="0.32"/>
            <stop offset="100%" stop-color="#ff5a1f" stop-opacity="0"/>
          </radialGradient>
        </defs>
        <!-- Puppeteer Entity Strings descending from sky -->
        <g stroke="#fb923c" stroke-width="2" stroke-opacity="0.8" stroke-dasharray="5 4">
          <line x1="72" y1="0" x2="72" y2="112"/>
          <line x1="106" y1="0" x2="106" y2="48"/>
          <line x1="138" y1="0" x2="138" y2="116"/>
          <line x1="54" y1="0" x2="46" y2="122"/>
        </g>
        <!-- Corrupted Flashlight Cone -->
        <polygon points="50,122 0,68 0,178" fill="url(#corruptBeam)"/>
        <!-- Hanging Puppet Body -->
        <path d="M68 104 L106 88 L142 106 L152 242 L58 242 Z"
              fill="#1b141e" stroke="#07060a" stroke-width="5.5" stroke-linejoin="round"/>
        <!-- Cracked Marionette Head -->
        <ellipse cx="106" cy="68" rx="22" ry="26" fill="#2c1d2e" stroke="#07060a" stroke-width="5"/>
        <circle cx="96" cy="66" r="4.5" fill="#ff5a1f"/>
        <circle cx="116" cy="66" r="4.5" fill="#ff5a1f"/>
        <path d="M94 80 L118 78" stroke="#fb923c" stroke-width="2.5"/>
        <!-- Wooden Control Crossbar at Top -->
        <line x1="52" y1="12" x2="150" y2="12" stroke="#07060a" stroke-width="8" stroke-linecap="round"/>
        <line x1="52" y1="12" x2="150" y2="12" stroke="#78350f" stroke-width="3.5" stroke-linecap="round"/>
        <!-- Flashlight Arm -->
        <path d="M84 114 L48 122 L52 140 L84 134" fill="#1b141e" stroke="#07060a" stroke-width="4.5"/>
        <rect x="26" y="112" width="32" height="16" rx="3" fill="#475569" stroke="#07060a" stroke-width="4"/>
        <ellipse cx="26" cy="120" rx="4.5" ry="8.5" fill="#fef08a" stroke="#ff5a1f" stroke-width="2.5"/>
        <line x1="36" y1="${footY}" x2="156" y2="${footY}" stroke="${rim}" stroke-width="2" stroke-dasharray="5 4"/>
        ${buildPathBadge(w / 2, h - 62, 174, rim, expected, entry.label, true)}
      </svg>
    `;
  }

  // 惡靈發電獻祭師 — Hunched over a sparking DBD sacrificial generator
  const rim = '#f59e0b';
  return `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
      <!-- Sparking DBD Generator Block (front-left) -->
      <rect x="14" y="128" width="66" height="86" rx="4" fill="#1f191a" stroke="#07060a" stroke-width="5"/>
      <line x1="26" y1="128" x2="26" y2="86" stroke="#07060a" stroke-width="8"/>
      <line x1="26" y1="128" x2="26" y2="86" stroke="#92400e" stroke-width="3"/>
      <line x1="48" y1="128" x2="48" y2="74" stroke="#07060a" stroke-width="8"/>
      <line x1="48" y1="128" x2="48" y2="74" stroke="#f59e0b" stroke-width="3"/>
      <circle cx="47" cy="166" r="14" fill="#ff5a1f" fill-opacity="0.32" stroke="#fb923c" stroke-width="2.5"/>
      <!-- Sparks -->
      <path d="M46 66 L36 44 M54 68 L68 50 M30 78 L14 66" stroke="#fde047" stroke-width="3" stroke-linecap="round"/>
      <!-- Hunched Zealot Machinist -->
      <path d="M74 102 L116 86 L152 114 L156 232 L72 232 Z"
            fill="#1a121c" stroke="#07060a" stroke-width="5.5" stroke-linejoin="round"/>
      <circle cx="96" cy="84" r="22" fill="#2a1b24" stroke="#07060a" stroke-width="5"/>
      <circle cx="88" cy="84" r="4.5" fill="#fb923c"/>
      <circle cx="102" cy="84" r="4.5" fill="#ff5a1f"/>
      <!-- Arm reaching to spark generator -->
      <path d="M90 124 L56 144 L52 162 L92 148" fill="#1a121c" stroke="#07060a" stroke-width="4.5"/>
      <line x1="16" y1="${footY}" x2="162" y2="${footY}" stroke="${rim}" stroke-width="2" stroke-dasharray="5 4"/>
      ${buildPathBadge(w / 2, h - 62, 168, rim, expected, entry.label, true)}
    </svg>
  `;
}

function buildCardArtSilhouette(w: number, h: number, key: string, entry: ManifestAssetEntry): string {
  const isDevour = key.includes('devour') || key.includes('pull');
  const accent = isDevour ? '#ff5a1f' : '#e11d48';
  const expected = displayPath(entry.path);

  let motif = '';
  if (key === 'card_kagune_lash') {
    motif = `
      <path d="M10 92 C62 58, 118 20, 212 10 C154 42, 108 66, 56 98 Z" fill="#e11d48" stroke="#07060a" stroke-width="5"/>
      <path d="M36 96 C86 64, 148 44, 214 40 C158 62, 118 76, 86 102 Z" fill="#ff5a1f" stroke="#07060a" stroke-width="4"/>
      <line x1="18" y1="80" x2="200" y2="16" stroke="#fed7aa" stroke-width="2.5"/>
    `;
  } else if (key === 'card_devour_bite') {
    motif = `
      <circle cx="110" cy="48" r="38" fill="#ff5a1f" fill-opacity="0.28"/>
      <path d="M40 24 L68 50 L82 22 L102 52 L118 18 L138 50 L158 24 L182 48 L110 74 Z"
            fill="#e11d48" stroke="#07060a" stroke-width="4.5" stroke-linejoin="round"/>
      <path d="M42 74 L68 52 L88 76 L110 46 L132 76 L152 52 L178 74 L110 92 Z"
            fill="#fb923c" stroke="#07060a" stroke-width="4.5" stroke-linejoin="round"/>
    `;
  } else if (key === 'card_kagune_pull') {
    motif = `
      <path d="M22 58 Q90 10, 178 38 Q142 64, 62 66 Z" fill="#e11d48" stroke="#07060a" stroke-width="5"/>
      <path d="M180 36 L198 26 M184 44 L202 52 M172 28 L178 12" stroke="#fb923c" stroke-width="4" stroke-linecap="round"/>
      <line x1="110" y1="8" x2="110" y2="78" stroke="#ff5a1f" stroke-width="5" stroke-dasharray="6 4"/>
    `;
  } else if (key === 'card_finger_crack') {
    motif = `
      <circle cx="110" cy="48" r="36" fill="#ff5a1f" fill-opacity="0.28"/>
      <path d="M88 80 L82 40 L96 34 L104 58 L116 24 L130 30 L122 60 L138 46 L146 58 L126 84 Z"
            fill="#e2e8f0" stroke="#07060a" stroke-width="4.5"/>
      <path d="M76 28 L62 18 M142 22 L158 12 M110 14 L110 4" stroke="#ff5a1f" stroke-width="4" stroke-linecap="round"/>
    `;
  } else {
    motif = `
      <path d="M110 14 L162 32 L152 72 L110 88 L68 72 L58 32 Z" fill="#1e0b14" stroke="#07060a" stroke-width="5"/>
      <path d="M66 20 L154 78 M154 20 L66 78" stroke="#e11d48" stroke-width="9" stroke-linecap="round"/>
      <path d="M66 20 L154 78 M154 20 L66 78" stroke="#fb923c" stroke-width="2.5" stroke-linecap="round"/>
    `;
  }

  return `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
      <defs>
        <linearGradient id="cbg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#2a0b12"/>
          <stop offset="100%" stop-color="#0b090e"/>
        </linearGradient>
      </defs>
      <rect width="${w}" height="${h}" fill="url(#cbg)"/>
      <path d="M0 0 L${w} 0 L${w} ${h} L0 ${h} Z" fill="none" stroke="${accent}" stroke-width="2" stroke-opacity="0.32"/>
      ${motif}
      ${buildPathBadge(w / 2, 82, w - 12, accent, expected, entry.label, true)}
    </svg>
  `;
}

function buildBackgroundSilhouette(w: number, h: number, entry: ManifestAssetEntry): string {
  const expected = displayPath(entry.path);
  return `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
      <rect width="${w}" height="${h}" fill="#0b090e"/>
      <g stroke="#ff5a1f" stroke-opacity="0.38" stroke-width="1.5" stroke-dasharray="10 8">
        <line x1="0" y1="492" x2="${w}" y2="492"/>
        <line x1="220" y1="54" x2="220" y2="520"/>
        <line x1="505" y1="54" x2="505" y2="520"/>
        <line x1="745" y1="54" x2="745" y2="520"/>
        <line x1="935" y1="54" x2="935" y2="520"/>
        <line x1="1125" y1="54" x2="1125" y2="520"/>
      </g>
      ${buildPathBadge(w / 2, 130, 410, '#ff5a1f', expected, `${entry.label} (章節背景佔位)`)}
    </svg>
  `;
}

export function createComicPlaceholderUrl(key: string, entry: ManifestAssetEntry): string {
  const w = entry.width || 220;
  const h = entry.height || 260;

  if (entry.category === 'background') {
    return toSvgDataUrl(buildBackgroundSilhouette(w, h, entry));
  }
  if (entry.category === 'killer') {
    if (key.includes('kaneki')) {
      return toSvgDataUrl(buildKanekiSilhouette(w, h, entry));
    }
    return toSvgDataUrl(buildGenericKillerSilhouette(w, h, entry));
  }
  if (entry.category === 'barrier') {
    return toSvgDataUrl(buildEntityBarrierSilhouette(w, h, entry));
  }
  if (
    entry.category === 'enemy_melee' ||
    entry.category === 'enemy_mid' ||
    entry.category === 'enemy_back'
  ) {
    return toSvgDataUrl(buildEnemySilhouette(w, h, entry.category, entry));
  }
  return toSvgDataUrl(buildCardArtSilhouette(w, h, key, entry));
}
