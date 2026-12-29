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

function buildKanekiSilhouette(w: number, h: number, entry: ManifestAssetEntry, awakened: boolean): string {
  const rim = awakened ? '#fde047' : '#e11d48';
  const expected = displayPath(entry.path);
  const footY = +(h * 0.92).toFixed(1);
  return `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
      <defs>
        <filter id="kGlow" x="-25%" y="-25%" width="150%" height="150%">
          <feDropShadow dx="0" dy="0" stdDeviation="${awakened ? 7 : 4}" flood-color="${awakened ? '#ff5a1f' : '#e11d48'}" flood-opacity="0.88"/>
        </filter>
      </defs>
      ${awakened ? `<ellipse cx="${w / 2}" cy="${h * 0.52}" rx="126" ry="120" fill="#e11d48" fill-opacity="0.24"/>` : ''}
      <g filter="url(#kGlow)">
        <path d="M110 150 C62 108, 28 96, 16 48 C46 74, 76 86, 122 132 Z" fill="${awakened ? '#ff5a1f' : '#9f1239'}" stroke="#07060a" stroke-width="5"/>
        <path d="M118 162 C52 158, 18 140, 10 108 C42 126, 78 136, 128 150 Z" fill="#e11d48" stroke="#07060a" stroke-width="5"/>
        <path d="M180 144 C228 96, 266 78, 294 28 C272 78, 236 116, 192 158 Z" fill="${awakened ? '#ff5a1f' : '#be123c'}" stroke="#07060a" stroke-width="5"/>
        <path d="M178 168 C236 152, 274 140, 298 110 C266 154, 232 178, 174 184 Z" fill="#e11d48" stroke="#07060a" stroke-width="5"/>
      </g>
      <path d="M126 196 L112 246 L98 ${footY - 2} L128 ${footY} L140 246 L154 214 L168 246 L180 ${footY} L208 ${footY - 2} L194 242 L176 196 Z"
            fill="#140d14" stroke="#07060a" stroke-width="5.5" stroke-linejoin="round"/>
      <path d="M112 110 L190 108 L210 166 L198 214 L166 204 L154 216 L134 206 L102 214 L96 164 Z"
            fill="#1a111a" stroke="#07060a" stroke-width="5.5" stroke-linejoin="round"/>
      <ellipse cx="152" cy="80" rx="28" ry="30" fill="#18121b" stroke="#07060a" stroke-width="5"/>
      <path d="M120 84 L118 56 L134 62 L140 40 L156 56 L172 40 L174 62 L190 56 L182 86 L168 68 L154 80 L140 68 Z"
            fill="#e2e8f0" stroke="#07060a" stroke-width="4" stroke-linejoin="round"/>
      <path d="M130 84 L174 84 L170 104 L152 112 L134 104 Z" fill="#07060a"/>
      <circle cx="164" cy="78" r="6" fill="#07060a"/>
      <circle cx="164" cy="78" r="3.4" fill="${awakened ? '#fde047' : '#ff5a1f'}"/>
      <line x1="78" y1="${footY}" x2="228" y2="${footY}" stroke="${rim}" stroke-width="2" stroke-dasharray="5 4"/>
      ${buildPathBadge(w / 2, h - 62, 238, rim, expected, entry.label)}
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
      <ellipse cx="${w / 2}" cy="${footY}" rx="64" ry="12" fill="#0b090e" stroke="#ff5a1f" stroke-width="2.5"/>
      <g filter="url(#entGlow)">
        <path d="M22 ${footY} L8 158 L24 94 L18 38 L46 86 L40 156 L50 ${footY} Z"
              fill="url(#clawGrad)" stroke="#07060a" stroke-width="5" stroke-linejoin="round"/>
        <path d="M56 ${footY} L52 132 L66 64 L75 10 L86 64 L98 132 L94 ${footY} Z"
              fill="url(#clawGrad)" stroke="#07060a" stroke-width="5" stroke-linejoin="round"/>
        <path d="M100 ${footY} L110 156 L104 86 L132 38 L126 94 L142 158 L128 ${footY} Z"
              fill="url(#clawGrad)" stroke="#07060a" stroke-width="5" stroke-linejoin="round"/>
        <path d="M26 196 L32 110 L22 52 M75 212 L75 88 L75 24 M124 196 L118 110 L128 52"
              fill="none" stroke="#ff5a1f" stroke-width="2.8" stroke-linecap="round"/>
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
    const rim = '#ff5a1f';
    return `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
        <path d="M72 192 L62 250 L92 253 L102 204 L118 204 L126 253 L156 250 L146 192 Z" fill="#1d1419" stroke="#07060a" stroke-width="5.5"/>
        <path d="M58 94 L108 78 L156 96 L162 196 L56 196 Z" fill="#24171c" stroke="#07060a" stroke-width="5.5"/>
        <path d="M84 86 L92 34 L124 34 L132 86 Z" fill="#1f171b" stroke="#07060a" stroke-width="5"/>
        <line x1="94" y1="58" x2="122" y2="58" stroke="#ff5a1f" stroke-width="3.5"/>
        <path d="M18 90 L76 78 L80 202 L48 228 L16 198 Z" fill="#3b2316" stroke="#07060a" stroke-width="5.5"/>
        <line x1="154" y1="138" x2="178" y2="58" stroke="#07060a" stroke-width="10" stroke-linecap="round"/>
        <path d="M178 58 C186 24, 152 12, 138 36 C152 34, 160 44, 152 54" fill="none" stroke="#07060a" stroke-width="11" stroke-linecap="round"/>
        <path d="M178 58 C186 24, 152 12, 138 36 C152 34, 160 44, 152 54" fill="none" stroke="#fb923c" stroke-width="4.2" stroke-linecap="round"/>
        <line x1="40" y1="${footY}" x2="165" y2="${footY}" stroke="${rim}" stroke-width="2" stroke-dasharray="5 4"/>
        ${buildPathBadge(w / 2, h - 62, 180, rim, expected, entry.label, true)}
      </svg>
    `;
  }

  if (category === 'enemy_mid') {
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
        <g stroke="#fb923c" stroke-width="2" stroke-opacity="0.8" stroke-dasharray="5 4">
          <line x1="72" y1="0" x2="72" y2="112"/><line x1="106" y1="0" x2="106" y2="48"/><line x1="138" y1="0" x2="138" y2="116"/>
        </g>
        <polygon points="50,122 0,68 0,178" fill="url(#corruptBeam)"/>
        <path d="M68 104 L106 88 L142 106 L152 242 L58 242 Z" fill="#1b141e" stroke="#07060a" stroke-width="5.5"/>
        <ellipse cx="106" cy="68" rx="22" ry="26" fill="#2c1d2e" stroke="#07060a" stroke-width="5"/>
        <circle cx="96" cy="66" r="4.5" fill="#ff5a1f"/><circle cx="116" cy="66" r="4.5" fill="#ff5a1f"/>
        <rect x="26" y="112" width="32" height="16" rx="3" fill="#475569" stroke="#07060a" stroke-width="4"/>
        <ellipse cx="26" cy="120" rx="4.5" ry="8.5" fill="#fef08a" stroke="#ff5a1f" stroke-width="2.5"/>
        <line x1="36" y1="${footY}" x2="156" y2="${footY}" stroke="${rim}" stroke-width="2" stroke-dasharray="5 4"/>
        ${buildPathBadge(w / 2, h - 62, 174, rim, expected, entry.label, true)}
      </svg>
    `;
  }

  const rim = '#f59e0b';
  return `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
      <rect x="14" y="128" width="66" height="86" rx="4" fill="#1f191a" stroke="#07060a" stroke-width="5"/>
      <line x1="26" y1="128" x2="26" y2="86" stroke="#07060a" stroke-width="8"/><line x1="26" y1="128" x2="26" y2="86" stroke="#92400e" stroke-width="3"/>
      <line x1="48" y1="128" x2="48" y2="74" stroke="#07060a" stroke-width="8"/><line x1="48" y1="128" x2="48" y2="74" stroke="#f59e0b" stroke-width="3"/>
      <circle cx="47" cy="166" r="14" fill="#ff5a1f" fill-opacity="0.32" stroke="#fb923c" stroke-width="2.5"/>
      <path d="M46 66 L36 44 M54 68 L68 50 M30 78 L14 66" stroke="#fde047" stroke-width="3" stroke-linecap="round"/>
      <path d="M74 102 L116 86 L152 114 L156 232 L72 232 Z" fill="#1a121c" stroke="#07060a" stroke-width="5.5"/>
      <circle cx="96" cy="84" r="22" fill="#2a1b24" stroke="#07060a" stroke-width="5"/>
      <circle cx="88" cy="84" r="4.5" fill="#fb923c"/><circle cx="102" cy="84" r="4.5" fill="#ff5a1f"/>
      <line x1="16" y1="${footY}" x2="162" y2="${footY}" stroke="${rim}" stroke-width="2" stroke-dasharray="5 4"/>
      ${buildPathBadge(w / 2, h - 62, 168, rim, expected, entry.label, true)}
    </svg>
  `;
}

function buildCardArtSilhouette(w: number, h: number, key: string, entry: ManifestAssetEntry): string {
  const isHot =
    key.includes('ult') || key.includes('mori') || key.includes('devour') || key.includes('slam');
  const accent = isHot ? '#ff5a1f' : '#e11d48';
  const expected = displayPath(entry.path);

  let motif = '';
  if (key === 'card_kagune_lash') {
    motif = `<path d="M10 90 C64 56, 118 20, 212 12 C154 42, 108 66, 56 96 Z" fill="#e11d48" stroke="#07060a" stroke-width="5"/><line x1="18" y1="78" x2="200" y2="16" stroke="#fed7aa" stroke-width="2.5"/>`;
  } else if (key === 'card_kagune_leap') {
    motif = `<path d="M22 76 Q106 2, 198 66" fill="none" stroke="#ff5a1f" stroke-width="8" stroke-dasharray="10 6"/><polygon points="186,48 204,70 176,72" fill="#fde047" stroke="#07060a" stroke-width="3"/><rect x="102" y="42" width="16" height="44" fill="#334155" stroke="#07060a" stroke-width="3"/>`;
  } else if (key === 'card_devour_bite') {
    motif = `<path d="M36 22 L66 48 L82 20 L102 50 L118 16 L138 48 L158 22 L186 48 L110 72 Z" fill="#e11d48" stroke="#07060a" stroke-width="4.5"/><path d="M40 72 L68 50 L88 74 L110 44 L132 74 L152 50 L180 72 L110 90 Z" fill="#fb923c" stroke="#07060a" stroke-width="4.5"/>`;
  } else if (key === 'card_kagune_pull') {
    motif = `<path d="M22 58 Q90 10, 178 38 Q142 64, 62 66 Z" fill="#e11d48" stroke="#07060a" stroke-width="5"/><line x1="110" y1="8" x2="110" y2="78" stroke="#ff5a1f" stroke-width="5" stroke-dasharray="6 4"/>`;
  } else if (key === 'card_quad_barrage') {
    motif = `<path d="M12 20 L208 42 M18 54 L204 26 M20 74 L206 60 M14 38 L208 82" stroke="#e11d48" stroke-width="7" stroke-linecap="round"/><path d="M12 20 L208 42 M18 54 L204 26" stroke="#fde047" stroke-width="2" stroke-linecap="round"/>`;
  } else if (key === 'card_wall_slam') {
    motif = `<rect x="166" y="10" width="28" height="74" fill="#475569" stroke="#07060a" stroke-width="4"/><polygon points="154,22 164,44 186,44 166,58 176,82 152,66 132,80 140,56 122,42 146,42" fill="#fde047" stroke="#07060a" stroke-width="3"/><line x1="16" y1="48" x2="138" y2="48" stroke="#ff5a1f" stroke-width="8" stroke-linecap="round"/>`;
  } else if (key === 'card_finger_crack') {
    motif = `<text x="110" y="54" text-anchor="middle" font-family="'Cinzel', serif" font-size="30" font-weight="900" fill="#fde047" stroke="#07060a" stroke-width="2">1000-7</text><path d="M36 22 L22 12 M184 22 L198 12" stroke="#ff5a1f" stroke-width="4"/>`;
  } else if (key === 'card_centipede_ult') {
    motif = `<circle cx="110" cy="46" r="40" fill="#e11d48" fill-opacity="0.32"/><path d="M10 72 L210 18 M10 46 L210 54 M20 20 L200 84" stroke="#fde047" stroke-width="6"/><path d="M10 72 L210 18 M20 20 L200 84" stroke="#ff5a1f" stroke-width="3"/>`;
  } else if (key === 'card_mori_devour') {
    motif = `<ellipse cx="110" cy="44" rx="58" ry="26" fill="#07060a" stroke="#ff5a1f" stroke-width="4"/><circle cx="110" cy="44" r="15" fill="#e11d48"/><circle cx="110" cy="44" r="6" fill="#fde047"/>`;
  } else {
    motif = `<path d="M110 14 L162 32 L152 72 L110 88 L68 72 L58 32 Z" fill="#1e0b14" stroke="#07060a" stroke-width="5"/><path d="M66 20 L154 78 M154 20 L66 78" stroke="#e11d48" stroke-width="9" stroke-linecap="round"/>`;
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
      ${motif}
      ${buildPathBadge(w / 2, 82, w - 12, accent, expected, entry.label, true)}
    </svg>
  `;
}

export function createStatusCardPlaceholderUrl(): string {
  return toSvgDataUrl(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 140" width="220" height="140">
      <rect width="220" height="140" fill="#181207"/>
      <polygon points="110,12 132,56 178,44 138,76 168,108 110,82 52,108 82,76 42,44 88,56" fill="#fde047" stroke="#07060a" stroke-width="4"/>
      <circle cx="110" cy="60" r="14" fill="#fff"/>
    </svg>
  `);
}

export function createCutInFallbackSvg(): string {
  return `
    <svg viewBox="0 0 560 220" width="560" height="220" xmlns="http://www.w3.org/2000/svg" class="cutin-fallback-svg">
      <defs>
        <radialGradient id="eyeCore" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0%" stop-color="#fde047"/>
          <stop offset="35%" stop-color="#ff5a1f"/>
          <stop offset="72%" stop-color="#e11d48"/>
          <stop offset="100%" stop-color="#07060a"/>
        </radialGradient>
      </defs>
      <rect width="560" height="220" fill="#0b090e"/>
      <g stroke="#e11d48" stroke-opacity="0.4" stroke-width="3">
        <line x1="0" y1="20" x2="560" y2="70"/>
        <line x1="0" y1="190" x2="560" y2="140"/>
        <line x1="80" y1="0" x2="260" y2="220"/>
        <line x1="480" y1="0" x2="310" y2="220"/>
      </g>
      <path d="M120 112 Q280 28 442 108 Q280 184 120 112 Z" fill="#07060a" stroke="#e11d48" stroke-width="6"/>
      <circle cx="282" cy="108" r="56" fill="url(#eyeCore)" stroke="#07060a" stroke-width="5"/>
      <ellipse cx="282" cy="108" rx="16" ry="30" fill="#07060a"/>
      <circle cx="272" cy="94" r="7" fill="#fff"/>
      <path d="M0 176 L560 176" stroke="#94a3b8" stroke-width="6" stroke-dasharray="14 8"/>
      <text x="280" y="206" text-anchor="middle" font-family="ui-monospace, Consolas, monospace" font-size="11" font-weight="700" fill="#fb923c">public/assets/kaneki/cutin.png (熱替換佔位特寫)</text>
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
    return toSvgDataUrl(buildKanekiSilhouette(w, h, entry, key.includes('awakened')));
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
