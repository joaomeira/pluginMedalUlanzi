import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';

import UlanziApi from './ulanzi-api/index.js';
import MedalClient from './medal.js';
import * as icons from './icons.js';

const PLUGIN_UUID = 'com.ulanzi.ulanzideck.medal';
const __dirname = path.dirname(fileURLToPath(import.meta.url));

// ---- log em arquivo (pasta do plugin) para facilitar diagnóstico -------------
const LOG_FILE = path.join(__dirname, '..', 'medal-plugin.log');
try { if (fs.statSync(LOG_FILE).size > 256 * 1024) fs.writeFileSync(LOG_FILE, ''); } catch {}
function log(msg) {
  const line = `[${new Date().toISOString()}] ${msg}\n`;
  try { fs.appendFileSync(LOG_FILE, line); } catch {}
}
process.on('uncaughtException', (e) => log(`uncaughtException: ${e.stack || e}`));
process.on('unhandledRejection', (e) => log(`unhandledRejection: ${e?.stack || e}`));

// O SDK da Ulanzi imprime cada mensagem enviada; corta esse barulho (o timer manda várias por segundo)
const _warn = console.warn;
console.warn = (...a) => { if (typeof a[0] === 'string' && (a[0].startsWith('[ULANZIDECK] send') || a[0].startsWith('===---setSettings'))) return; _warn(...a); };

const ERR = {
  RECORDER_OFFLINE: 'MEDAL OFF',
  RECORDING_DISABLED: 'DESATIVADO',
  INACTIVE_GAME: 'SEM JOGO',
  CLIPS_DISABLED: 'CLIPS OFF',
  SCREENSHOTS_DISABLED: 'PRINT OFF',
  NO_SESSION_RECORDING: 'SEM REC',
  RECORDER_UNSUPPORTED: 'ATUALIZE',
  INVALID_LENGTH: 'DURAÇÃO?',
  CAPTURE_FAILED: 'FALHOU',
  TIMEOUT: 'TIMEOUT',
  HANDSHAKE_REQUIRED: 'RECONECTANDO',
};
const errLabel = (code) => ERR[code] || 'FALHOU';

// ---- estado -----------------------------------------------------------------
const $UD = new UlanziApi();
const medal = new MedalClient(log);
const actions = new Map(); // context -> { kind, settings, active, flash, flashTimer, lastSent }
let pulse = false;
let localRecStart = null;

const kindOf = (uuid) => String(uuid || '').split('.').pop();

function ensure(jsn) {
  const ctx = jsn.context;
  let a = actions.get(ctx);
  if (!a) {
    a = { kind: kindOf(jsn.uuid), settings: {}, active: true, flash: null, flashTimer: null, lastSent: '' };
    actions.set(ctx, a);
  }
  if (jsn.param && typeof jsn.param === 'object') a.settings = { ...a.settings, ...jsn.param };
  return a;
}

function send(ctx, a, svg) {
  if (!a.active) return;
  if (svg === a.lastSent) return;
  a.lastSent = svg;
  $UD.setBaseDataIcon(ctx, icons.toDataUrl(svg));
}

function fmtElapsed(ms) {
  const t = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

function viewFor(a) {
  const st = medal.status;
  if (a.flash) return a.flash;

  const offline = !st.connected;
  const sub = offline ? 'medal off' : (!st.recordingEnabled ? 'desativado' : (!st.canCapture ? 'sem jogo' : ''));
  const dim = offline || !st.canCapture;

  switch (a.kind) {
    case 'clip': {
      const len = Number(a.settings.length) > 0 ? `${Number(a.settings.length)}s` : '';
      return icons.basic('clip', len ? `CLIP ${len}` : 'CLIP', { dim, sub });
    }
    case 'screenshot':
      return icons.basic('screenshot', 'PRINT', { dim, sub });
    case 'bookmark':
      return icons.basic('bookmark', 'MARCAR', { dim: dim || !st.sessionRecording, sub: sub || (!st.sessionRecording ? 'sem gravação' : '') });
    case 'record': {
      if (st.sessionRecording) {
        const start = st.sessionStartMs || localRecStart || Date.now();
        return icons.recordOn(fmtElapsed(Date.now() - start), pulse);
      }
      return icons.recordIdle({ dim, sub });
    }
    case 'status':
      return icons.statusTile(st);
    case 'open':
      return icons.basic('open', 'MEDAL', { sub: offline ? 'abrir' : 'conectado' });
    default:
      return icons.basic('clip', '?');
  }
}

function render(ctx) {
  const a = actions.get(ctx);
  if (a) send(ctx, a, viewFor(a));
}
const renderAll = () => { for (const ctx of actions.keys()) render(ctx); };

function flash(ctx, svg, ms) {
  const a = actions.get(ctx);
  if (!a) return;
  clearTimeout(a.flashTimer);
  a.flash = svg;
  render(ctx);
  if (ms) a.flashTimer = setTimeout(() => { a.flash = null; render(ctx); }, ms);
}

// Pisca o botão de gravação e atualiza o timer
setInterval(() => {
  if (!medal.status.sessionRecording) return;
  pulse = !pulse;
  for (const [ctx, a] of actions) if (a.kind === 'record') render(ctx);
}, 500);

// ---- eventos do Medal -------------------------------------------------------
medal.on('status', (st) => {
  if (st.sessionRecording && !localRecStart) localRecStart = Date.now();
  if (!st.sessionRecording) localRecStart = null;
  log(`status: ${JSON.stringify(st)}`);
  renderAll();
});

// ---- ações ------------------------------------------------------------------
function openMedal() {
  const exe = path.join(process.env.LOCALAPPDATA || '', 'Medal', 'Medal.exe');
  try {
    const p = spawn(exe, [], { detached: true, stdio: 'ignore', windowsHide: false });
    p.on('error', (e) => log(`Falha ao abrir Medal: ${e.message}`));
    p.unref();
    return true;
  } catch (e) {
    log(`Falha ao abrir Medal: ${e.message}`);
    return false;
  }
}

async function press(ctx) {
  const a = actions.get(ctx);
  if (!a) return;
  const st = medal.status;

  if (a.kind === 'open') {
    if (openMedal()) flash(ctx, icons.ok('ABRINDO'), 1200);
    else flash(ctx, icons.fail('NÃO ACHEI'), 2000);
    return;
  }
  if (a.kind === 'status') {
    if (!st.connected) { openMedal(); flash(ctx, icons.busy('ABRINDO'), 1500); return; }
    a.lastSent = '';
    render(ctx);
    return;
  }

  if (!st.connected) {
    $UD.showAlert(ctx);
    flash(ctx, icons.fail('MEDAL OFF'), 1800);
    return;
  }

  if (a.kind === 'clip') {
    flash(ctx, icons.busy('SALVANDO'));
    const len = Number(a.settings.length) > 0 ? Number(a.settings.length) : undefined;
    const r = await medal.captureClip(len);
    log(`clip -> ${JSON.stringify(r)}`);
    if (r.success) flash(ctx, icons.ok('SALVO'), 1500);
    else {
      if (r.errorCode === 'INVALID_LENGTH') $UD.toast(`Duração inválida. Opções no Medal: ${(st.clipLengths || []).join(', ')}s`);
      flash(ctx, icons.fail(errLabel(r.errorCode)), 2500);
    }
    return;
  }

  if (a.kind === 'screenshot') {
    flash(ctx, icons.busy('...'));
    const r = await medal.captureScreenshot();
    log(`screenshot -> ${JSON.stringify(r)}`);
    if (r.success) flash(ctx, icons.ok('PRINT OK'), 1200);
    else flash(ctx, icons.fail(errLabel(r.errorCode)), 2500);
    return;
  }

  if (a.kind === 'record') {
    const wasRec = st.sessionRecording;
    flash(ctx, icons.busy(wasRec ? 'PARANDO' : 'INICIANDO'));
    const r = await medal.simple('toggleSessionRecording');
    log(`toggleSessionRecording -> ${JSON.stringify(r)}`);
    if (r.success) {
      // o status chega por notificação; libera o botão logo em seguida
      setTimeout(() => { a.flash = null; render(ctx); }, 600);
    } else flash(ctx, icons.fail(errLabel(r.errorCode)), 2500);
    return;
  }

  if (a.kind === 'bookmark') {
    const r = await medal.simple('addBookmark');
    log(`addBookmark -> ${JSON.stringify(r)}`);
    if (r.success) flash(ctx, icons.ok('MARCADO'), 1200);
    else flash(ctx, icons.fail(errLabel(r.errorCode)), 2500);
  }
}

// ---- eventos do Ulanzi Studio -------------------------------------------------
const safe = (fn) => (jsn) => { try { Promise.resolve(fn(jsn)).catch((e) => log(`erro: ${e.stack || e}`)); } catch (e) { log(`erro: ${e.stack || e}`); } };

$UD.connect(PLUGIN_UUID);

$UD.onConnected(safe(() => { log('Conectado ao Ulanzi Studio'); medal.start(); }));
$UD.onClose(safe(() => { log('Ulanzi Studio fechou a conexão; encerrando'); medal.stop(); setTimeout(() => process.exit(0), 200); }));

$UD.onAdd(safe((jsn) => { const a = ensure(jsn); a.lastSent = ''; render(jsn.context); }));
$UD.onParamFromApp(safe((jsn) => { const a = ensure(jsn); a.lastSent = ''; render(jsn.context); }));
$UD.onParamFromPlugin(safe((jsn) => { const a = ensure(jsn); a.lastSent = ''; render(jsn.context); }));
$UD.onSetActive(safe((jsn) => {
  const a = ensure(jsn);
  a.active = jsn.active === true || String(jsn.active) === 'true';
  if (a.active) { a.lastSent = ''; render(jsn.context); }
}));
$UD.onRun(safe((jsn) => { ensure(jsn); return press(jsn.context); }));
$UD.onClear(safe((jsn) => {
  for (const item of jsn.param || []) {
    const a = actions.get(item.context);
    if (a) clearTimeout(a.flashTimer);
    actions.delete(item.context);
  }
}));
$UD.onSendToPlugin(safe((jsn) => {
  if (jsn.payload?.type === 'getClipLengths') {
    $UD.sendToPropertyInspector({ type: 'clipLengths', clipLengths: medal.status.clipLengths || [], connected: medal.status.connected }, jsn.context);
  }
}));

log(`Plugin iniciado (node ${process.version})`);
