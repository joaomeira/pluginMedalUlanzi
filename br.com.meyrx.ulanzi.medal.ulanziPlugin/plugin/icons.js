// Gera os ícones dos botões em SVG (196x196) e devolve como data URL base64.
// Tudo com formas simples porque o renderizador do Ulanzi é um SVG "básico".

const S = 196;
const FONT = 'Arial';

const C = {
  bg: '#1a1a22',
  bgDim: '#141418',
  gold: '#ffc23d',
  white: '#ffffff',
  grey: '#8b8b97',
  greyDark: '#4a4a55',
  red: '#e5283a',
  redDark: '#7d0f1a',
  green: '#1f9d55',
  failBg: '#a61e2b',
  busyBg: '#2b2b3a',
};

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));

function text(str, y, size, color, weight = 700) {
  if (!str) return '';
  // encolhe a fonte se o texto for comprido
  const max = Math.floor((S - 16) / (size * 0.6));
  let s = String(str);
  let fs = size;
  if (s.length > max) fs = Math.max(16, Math.floor(size * max / s.length));
  if (s.length > 16) s = s.slice(0, 15) + '…';
  return `<text x="${S / 2}" y="${y}" text-anchor="middle" font-family="${FONT}" font-size="${fs}" font-weight="${weight}" fill="${color}">${esc(s)}</text>`;
}

// ---- glifos (centrados mais ou menos em 98,78, ~80px) ----------------------
const glyph = {
  clip: (c) => `
    <rect x="50" y="62" width="96" height="62" rx="8" fill="none" stroke="${c}" stroke-width="9"/>
    <path d="M50 52 L140 34 L144 50 L54 68 Z" fill="${c}"/>
    <path d="M88 80 L114 93 L88 106 Z" fill="${c}"/>`,
  screenshot: (c) => `
    <path d="M58 58 h18 l9 -14 h26 l9 14 h18 a8 8 0 0 1 8 8 v52 a8 8 0 0 1 -8 8 h-80 a8 8 0 0 1 -8 -8 v-52 a8 8 0 0 1 8 -8 z" fill="none" stroke="${c}" stroke-width="9" stroke-linejoin="round"/>
    <circle cx="98" cy="92" r="17" fill="none" stroke="${c}" stroke-width="9"/>`,
  record: (c, ring) => `
    <circle cx="98" cy="82" r="44" fill="none" stroke="${ring || c}" stroke-width="8"/>
    <circle cx="98" cy="82" r="28" fill="${c}"/>`,
  stop: (c) => `
    <rect x="72" y="56" width="52" height="52" rx="8" fill="${c}"/>`,
  bookmark: (c) => `
    <path d="M70 38 h56 a6 6 0 0 1 6 6 v84 l-34 -22 l-34 22 v-84 a6 6 0 0 1 6 -6 z" fill="${c}"/>`,
  open: (c) => `
    <rect x="54" y="48" width="78" height="78" rx="12" fill="none" stroke="${c}" stroke-width="9"/>
    <path d="M104 34 h38 v38" fill="none" stroke="${c}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M140 36 L100 76" stroke="${c}" stroke-width="9" stroke-linecap="round"/>`,
  check: (c) => `<path d="M58 84 L86 112 L140 54" fill="none" stroke="${c}" stroke-width="14" stroke-linecap="round" stroke-linejoin="round"/>`,
  cross: (c) => `<path d="M66 50 L130 114 M130 50 L66 114" fill="none" stroke="${c}" stroke-width="14" stroke-linecap="round"/>`,
  dots: (c) => `<circle cx="66" cy="82" r="11" fill="${c}"/><circle cx="98" cy="82" r="11" fill="${c}"/><circle cx="130" cy="82" r="11" fill="${c}"/>`,
  dot: (c) => `<circle cx="98" cy="70" r="26" fill="${c}"/>`,
};

function svg(bg, body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}" viewBox="0 0 ${S} ${S}"><rect width="${S}" height="${S}" fill="${bg}"/>${body}</svg>`;
}

export function toDataUrl(svgStr) {
  return 'data:image/svg+xml;base64,' + Buffer.from(svgStr, 'utf8').toString('base64');
}

// ---- telas prontas ----------------------------------------------------------

// Botão comum (clip/screenshot/bookmark/open) em estado normal ou apagado
export function basic(kind, label, { dim = false, sub = '' } = {}) {
  const accent = dim ? C.greyDark : C.gold;
  return svg(dim ? C.bgDim : C.bg,
    glyph[kind](accent) +
    text(label, sub ? 160 : 168, 28, dim ? C.grey : C.white) +
    (sub ? text(sub, 186, 18, dim ? C.greyDark : C.grey, 400) : ''));
}

export function busy(label = 'SALVANDO') {
  return svg(C.busyBg, glyph.dots(C.gold) + text(label, 168, 26, C.white));
}

export function ok(label = 'SALVO') {
  return svg(C.green, glyph.check(C.white) + text(label, 168, 28, C.white));
}

export function fail(label = 'FALHOU') {
  return svg(C.failBg, glyph.cross(C.white) + text(label, 168, 24, C.white));
}

// Gravação longa
export function recordIdle({ dim = false, sub = '' } = {}) {
  return svg(dim ? C.bgDim : C.bg,
    glyph.record(dim ? C.greyDark : C.red, dim ? C.greyDark : C.grey) +
    text('GRAVAR', sub ? 160 : 168, 28, dim ? C.grey : C.white) +
    (sub ? text(sub, 186, 18, C.greyDark, 400) : ''));
}

export function recordOn(elapsed, pulse) {
  const bg = pulse ? C.red : C.redDark;
  return svg(bg,
    `<circle cx="52" cy="46" r="15" fill="${pulse ? C.white : '#ff9aa4'}"/>` +
    `<text x="78" y="58" font-family="${FONT}" font-size="36" font-weight="700" fill="${C.white}">REC</text>` +
    text(elapsed, 128, 44, C.white) +
    text('toque p/ parar', 178, 18, '#ffd0d5', 400));
}

// Botão de status
export function statusTile(st) {
  if (!st.connected) {
    return svg(C.bgDim, glyph.dot(C.greyDark) + text('MEDAL', 136, 30, C.grey) + text('OFFLINE', 170, 22, C.greyDark));
  }
  if (st.sessionRecording) {
    return svg(C.redDark, glyph.dot(C.red) + text('GRAVANDO', 136, 28, C.white) + text(st.game?.name || '', 170, 20, '#ffd0d5', 400));
  }
  if (st.canCapture) {
    return svg(C.bg, glyph.dot(C.green) + text('PRONTO', 136, 30, C.white) + text(st.game?.name || 'replay ativo', 170, 20, C.grey, 400));
  }
  if (!st.recordingEnabled) {
    return svg(C.bgDim, glyph.dot(C.greyDark) + text('DESATIVADO', 136, 26, C.grey) + text('gravação off', 170, 20, C.greyDark, 400));
  }
  return svg(C.bgDim, glyph.dot(C.gold) + text('SEM JOGO', 136, 28, C.grey) + text('aguardando', 170, 20, C.greyDark, 400));
}

export function plainIcon(kind) {
  return svg(C.bg, glyph[kind](kind === 'record' ? C.red : C.gold));
}
