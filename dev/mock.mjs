// Teste do plugin sem Medal nem Ulanzi reais.
// Sobe um Medal falso (22680) e um Ulanzi Studio falso (23906), aperta os botões e salva os SVGs em dev/shots/.
import { WebSocketServer } from '../br.com.meyrx.ulanzi.medal.ulanziPlugin/node_modules/ws/wrapper.mjs';
import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const DEV = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(DEV, '..', 'br.com.meyrx.ulanzi.medal.ulanziPlugin');
const MEDAL_PORT = 22680, HOST_PORT = 23906;

const out = [];
const icons = {};
let status = { recorderStatus: 'capturing', recordingEnabled: true, canCapture: true, sessionRecording: false, sessionStartTime: null, clipLengths: [30, 60], game: { categoryId: '1', name: 'Valorant' } };

// ---- Medal falso
const medal = new WebSocketServer({ port: MEDAL_PORT, host: '127.0.0.1' });
let mws;
medal.on('connection', (ws, req) => {
  out.push(`medal: conexão, origin=${req.headers.origin}`);
  mws = ws;
  ws.on('message', (raw) => {
    const m = JSON.parse(raw);
    out.push(`medal <- ${m.method} ${JSON.stringify(m.params || {})}`);
    const reply = (data) => ws.send(JSON.stringify({ jsonrpc: '2.0', id: m.id, result: { result: 'success', errorMessage: null, data } }));
    const notify = (method, params, ms) => setTimeout(() => ws.send(JSON.stringify({ jsonrpc: '2.0', method, params })), ms);
    if (m.method === 'handshake') reply({ version: 1, capabilities: [] });
    else if (m.method === 'getStatus') reply(status);
    else if (m.method === 'captureClip') {
      if (m.params.length && !status.clipLengths.includes(m.params.length)) return reply({ accepted: false, captureId: m.params.captureId, errorCode: 'INVALID_LENGTH' });
      reply({ accepted: true, captureId: m.params.captureId });
      notify('clipResult', { captureId: m.params.captureId, success: true }, 300);
    } else if (m.method === 'captureScreenshot') {
      reply({ accepted: true, captureId: m.params.captureId });
      notify('screenshotResult', { captureId: m.params.captureId, success: true }, 200);
    } else if (m.method === 'toggleSessionRecording') {
      reply({ success: true });
      status = { ...status, sessionRecording: !status.sessionRecording, sessionStartTime: !status.sessionRecording ? Date.now() - 65000 : null };
      notify('status', status, 100);
    } else if (m.method === 'addBookmark') reply(status.sessionRecording ? { success: true } : { success: false, errorCode: 'NO_SESSION_RECORDING' });
  });
});

// ---- Ulanzi Studio falso
const host = new WebSocketServer({ port: HOST_PORT, host: '127.0.0.1' });
let hws;
const B = 'br.com.meyrx.medal';
const keys = { clip: '0_0', screenshot: '1_0', record: '2_0', bookmark: '3_0', status: '4_0', open: '0_1' };
const sendHost = (cmd, kind, extra = {}) => hws.send(JSON.stringify({ cmd, uuid: `${B}.${kind}`, key: keys[kind], actionid: 'a' + kind, ...extra }));
host.on('connection', (ws) => {
  hws = ws;
  ws.on('message', (raw) => {
    const m = JSON.parse(raw);
    if (m.cmd === 'state') {
      for (const s of m.param.statelist) {
        const kind = s.uuid.split('.').pop();
        (icons[kind] ||= []).push(Buffer.from(s.data.split(',')[1], 'base64').toString());
      }
    } else out.push(`host <- ${m.cmd} ${JSON.stringify(m.msg || m.payload || '')}`);
  });
});

const p = spawn(process.execPath, ['plugin/app.js', '127.0.0.1', String(HOST_PORT), 'pt_BR'], {
  cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'],
  env: { ...process.env, MEDAL_WS_URL: `ws://127.0.0.1:${MEDAL_PORT}` },
});
let perr = ''; p.stderr.on('data', (d) => (perr += d));

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const shots = path.join(DEV, 'shots');
fs.mkdirSync(shots, { recursive: true });
const snap = (label) => { for (const k in icons) fs.writeFileSync(path.join(shots, `${label}-${k}.svg`), icons[k][icons[k].length - 1]); };

await wait(1500);
for (const k of Object.keys(keys)) sendHost('add', k, { param: {} });
await wait(1500); snap('01-pronto');
sendHost('run', 'clip'); await wait(100); snap('02-clip-salvando'); await wait(500); snap('03-clip-salvo');
sendHost('run', 'bookmark'); await wait(300); snap('04-marcador-sem-gravacao');
sendHost('run', 'record'); await wait(1500); snap('05-gravando-a'); await wait(500); snap('06-gravando-b');
sendHost('run', 'bookmark'); await wait(300); snap('07-marcador-ok');
sendHost('paramfromplugin', 'clip', { param: { length: '45' } }); await wait(200);
sendHost('run', 'clip'); await wait(400); snap('08-clip-duracao-invalida');
sendHost('run', 'record'); await wait(1200); snap('09-parado');
for (const c of medal.clients) c.terminate(); medal.close();
await wait(1500); snap('10-offline');
sendHost('run', 'clip'); await wait(300); snap('11-clip-offline');

p.kill();
console.log(out.join('\n'));
if (perr) console.log('--- stderr:\n' + perr.slice(0, 2000));
console.log(`\nSVGs salvos em ${shots}`);
process.exit(0);
