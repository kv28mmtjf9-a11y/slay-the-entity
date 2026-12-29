import type { BorderStyle } from '../types';

export function getCardFrameSvg(borderStyle: BorderStyle): string {
  if (borderStyle === 'status_curse') {
    return `
      <svg class="card-frame-svg" viewBox="0 0 180 232" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <rect x="2" y="2" width="176" height="228" rx="10" fill="none" stroke="#07060a" stroke-width="5"/>
        <path d="M5 106 L175 106 L175 220 Q175 228 167 228 L13 228 Q5 228 5 220 Z" fill="#18150b" stroke="#07060a" stroke-width="3.5"/>
        <path d="M4 12 Q4 4 12 4 L168 4 Q176 4 176 12 L176 112 L169 106 L169 11 L11 11 L11 106 L4 112 Z" fill="#2c240c" stroke="#07060a" stroke-width="2.5"/>
        <rect x="9" y="9" width="162" height="214" rx="6" fill="none" stroke="#fde047" stroke-width="1.8" stroke-dasharray="8 4"/>
        <path d="M4 106 L22 98 L158 98 L176 106 L168 128 L12 128 Z" fill="#422006" stroke="#07060a" stroke-width="3"/>
        <rect x="14" y="152" width="152" height="64" rx="5" fill="#0d0a04" fill-opacity="0.94" stroke="#eab308" stroke-width="1.6"/>
      </svg>
    `;
  }

  if (borderStyle === 'kagune_evolved_gold') {
    return `
      <svg class="card-frame-svg" viewBox="0 0 180 232" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <defs>
          <linearGradient id="evFrameGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#431407"/>
            <stop offset="45%" stop-color="#22070d"/>
            <stop offset="100%" stop-color="#0b090e"/>
          </linearGradient>
          <linearGradient id="evEdge" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#fef08a"/>
            <stop offset="45%" stop-color="#ff5a1f"/>
            <stop offset="100%" stop-color="#e11d48"/>
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="176" height="228" rx="10" fill="none" stroke="#07060a" stroke-width="5.5"/>
        <path d="M5 106 L175 106 L175 220 Q175 228 167 228 L13 228 Q5 228 5 220 Z" fill="url(#evFrameGrad)" stroke="#07060a" stroke-width="3.5"/>
        <path d="M4 12 Q4 4 12 4 L168 4 Q176 4 176 12 L176 112 L169 106 L169 11 L11 11 L11 106 L4 112 Z" fill="#351008" stroke="#07060a" stroke-width="2.5"/>
        <path d="M1 94 C-3 50, 10 20, 38 2 C22 24, 15 50, 13 90 Z" fill="#ff5a1f" stroke="#07060a" stroke-width="2.6"/>
        <path d="M179 94 C183 50, 170 20, 142 2 C158 24, 165 50, 167 90 Z" fill="#ff5a1f" stroke="#07060a" stroke-width="2.6"/>
        <path d="M1 42 L15 26 L11 54 Z M179 42 L165 26 L169 54 Z" fill="#fde047" stroke="#07060a" stroke-width="1.6"/>
        <path d="M16 229 L26 208 L36 229 M144 229 L154 208 L164 229" fill="#fb923c" stroke="#07060a" stroke-width="2.2"/>
        <rect x="8.5" y="8.5" width="163" height="215" rx="6" fill="none" stroke="url(#evEdge)" stroke-width="2.6"/>
        <path d="M4 106 L28 97 L152 97 L176 106 L168 128 L12 128 Z" fill="#7c2d12" stroke="#07060a" stroke-width="3" stroke-linejoin="round"/>
        <path d="M16 101 L164 101" stroke="#fef08a" stroke-width="1.5"/>
        <rect x="14" y="152" width="152" height="64" rx="5" fill="#0b0608" fill-opacity="0.94" stroke="#ff5a1f" stroke-width="2"/>
        <polygon points="90,0 101,10 90,18 79,10" fill="#fde047" stroke="#07060a" stroke-width="2.2"/>
        <polygon points="90,211 107,221 90,231 73,221" fill="#ff5a1f" stroke="#07060a" stroke-width="2.4"/>
        <circle cx="90" cy="221" r="3.2" fill="#fef08a"/>
      </svg>
    `;
  }

  return `
    <svg class="card-frame-svg" viewBox="0 0 180 232" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <defs>
        <linearGradient id="kFrameGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#350814"/>
          <stop offset="48%" stop-color="#14080e"/>
          <stop offset="100%" stop-color="#0b090e"/>
        </linearGradient>
        <linearGradient id="kEdge" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#fb923c"/>
          <stop offset="45%" stop-color="#e11d48"/>
          <stop offset="100%" stop-color="#881337"/>
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="176" height="228" rx="10" fill="none" stroke="#07060a" stroke-width="5"/>
      <path d="M5 106 L175 106 L175 220 Q175 228 167 228 L13 228 Q5 228 5 220 Z" fill="url(#kFrameGrad)" stroke="#07060a" stroke-width="3.5"/>
      <path d="M4 12 Q4 4 12 4 L168 4 Q176 4 176 12 L176 112 L169 106 L169 11 L11 11 L11 106 L4 112 Z" fill="#22050d" stroke="#07060a" stroke-width="2.5"/>
      <path d="M2 88 C-2 52, 8 24, 34 4 C18 24, 14 48, 12 86 Z" fill="#e11d48" stroke="#07060a" stroke-width="2.5"/>
      <path d="M178 88 C182 52, 172 24, 146 4 C162 24, 166 48, 168 86 Z" fill="#be123c" stroke="#07060a" stroke-width="2.5"/>
      <path d="M18 228 L26 212 L34 228 M146 228 L154 212 L162 228" fill="#e11d48" stroke="#07060a" stroke-width="2"/>
      <rect x="9" y="9" width="162" height="214" rx="6" fill="none" stroke="url(#kEdge)" stroke-width="1.6"/>
      <path d="M4 106 L32 98 L148 98 L176 106 L168 128 L12 128 Z" fill="#4c0519" stroke="#07060a" stroke-width="3" stroke-linejoin="round"/>
      <path d="M18 102 L162 102" stroke="#fda4af" stroke-width="1.2" stroke-opacity="0.7"/>
      <rect x="14" y="152" width="152" height="64" rx="5" fill="#0d060a" fill-opacity="0.92" stroke="#881337" stroke-width="1.6"/>
      <polygon points="90,1 98,10 90,16 82,10" fill="#e11d48" stroke="#07060a" stroke-width="2"/>
      <polygon points="90,213 103,221 90,229 77,221" fill="#e11d48" stroke="#07060a" stroke-width="2.2"/>
      <circle cx="90" cy="221" r="2.2" fill="#ffe4e6"/>
    </svg>
  `;
}

export function getFallbackCorridorSvg(): string {
  return `
    <svg class="stage-fallback-svg" viewBox="0 0 1280 720" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <defs>
        <linearGradient id="entSky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#0b090e"/>
          <stop offset="58%" stop-color="#1a0d11"/>
          <stop offset="100%" stop-color="#07060a"/>
        </linearGradient>
        <radialGradient id="entCore" cx="0.5" cy="0.45" r="0.55">
          <stop offset="0%" stop-color="#ff5a1f" stop-opacity="0.28"/>
          <stop offset="60%" stop-color="#4c0519" stop-opacity="0.16"/>
          <stop offset="100%" stop-color="#07060a" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <rect width="1280" height="720" fill="url(#entSky)"/>
      <rect width="1280" height="720" fill="url(#entCore)"/>
      <rect x="0" y="476" width="1280" height="244" fill="#0b090e" fill-opacity="0.82"/>
      <line x1="0" y1="492" x2="1280" y2="492" stroke="#ff5a1f" stroke-opacity="0.35" stroke-width="2"/>
    </svg>
  `;
}
