// Cliente do servidor local que o app do Medal abre para controladores (Stream Deck).
// Protocolo: JSON-RPC 2.0 sobre WebSocket em ws://127.0.0.1:12680
//   requests:      handshake, getStatus, captureClip, captureScreenshot,
//                  toggleSessionRecording, addBookmark
//   notificações:  status, clipResult, screenshotResult
// Cada resposta vem embrulhada em { result: "success"|"fail", errorMessage, data }.

import WebSocket from 'ws';
import { EventEmitter } from 'events';
import { randomUUID } from 'crypto';

const URL = process.env.MEDAL_WS_URL || 'ws://127.0.0.1:12680';
const PLUGIN_VERSION = '1.0.0';
const REQUEST_TIMEOUT_MS = 8000;
const RECONNECT_MS = 3000;

export const OFFLINE_STATUS = Object.freeze({
  connected: false,
  recorderStatus: 'offline',
  recordingEnabled: false,
  canCapture: false,
  sessionRecording: false,
  sessionStartTime: null,
  clipLengths: [],
  game: null,
});

export default class MedalClient extends EventEmitter {
  constructor(log = () => {}) {
    super();
    this.log = log;
    this.ws = null;
    this.ready = false;
    this.nextId = 1;
    this.pending = new Map();
    this.status = { ...OFFLINE_STATUS };
    this.reconnectTimer = null;
    this.stopped = false;
    this.lastError = '';
  }

  start() {
    this.stopped = false;
    this.#connect();
  }

  stop() {
    this.stopped = true;
    clearTimeout(this.reconnectTimer);
    this.ws?.close();
  }

  #connect() {
    if (this.stopped) return;
    clearTimeout(this.reconnectTimer);
    let ws;
    try {
      // O Medal recusa conexões que mandam header Origin; o "ws" do Node não manda.
      ws = new WebSocket(URL, { handshakeTimeout: 4000 });
    } catch (e) {
      this.#scheduleReconnect(e.message);
      return;
    }
    this.ws = ws;

    ws.on('open', async () => {
      this.log('Conectado ao Medal, fazendo handshake');
      try {
        const hs = await this.request('handshake', {
          pluginVersion: PLUGIN_VERSION,
          supportedVersions: [1],
        });
        this.ready = true;
        this.lastError = '';
        this.log(`Handshake OK: ${JSON.stringify(hs)}`);
        const st = await this.request('getStatus');
        this.#setStatus(st);
      } catch (e) {
        this.log(`Falha no handshake: ${e.message}`);
        ws.close();
      }
    });

    ws.on('message', (raw) => {
      let msg;
      try { msg = JSON.parse(raw.toString()); } catch { return; }
      this.#handle(msg);
    });

    ws.on('close', () => this.#onDisconnect('conexão fechada'));
    ws.on('error', (e) => this.#onDisconnect(e.code || e.message));
  }

  #onDisconnect(reason) {
    if (this.ws) {
      this.ws.removeAllListeners();
      try { this.ws.terminate(); } catch {}
    }
    this.ws = null;
    this.ready = false;
    for (const [, p] of this.pending) {
      clearTimeout(p.timer);
      p.reject(new Error('desconectado'));
    }
    this.pending.clear();
    if (this.status.connected !== false || this.status.recorderStatus !== 'offline') {
      this.#setStatus(null);
    }
    this.#scheduleReconnect(reason);
  }

  #scheduleReconnect(reason) {
    if (this.stopped) return;
    if (reason !== this.lastError) {
      this.log(`Medal indisponível (${reason}); tentando de novo a cada ${RECONNECT_MS / 1000}s`);
      this.lastError = reason;
    }
    clearTimeout(this.reconnectTimer);
    this.reconnectTimer = setTimeout(() => this.#connect(), RECONNECT_MS);
  }

  #handle(msg) {
    // Resposta a um request nosso
    if (msg.id !== undefined && msg.id !== null && (('result' in msg) || ('error' in msg)) && !msg.method) {
      const p = this.pending.get(msg.id);
      if (!p) return;
      this.pending.delete(msg.id);
      clearTimeout(p.timer);
      if (msg.error) return p.reject(new Error(msg.error.message || 'erro JSON-RPC'));
      const wrap = msg.result || {};
      if (wrap.result === 'fail') return p.reject(new Error(wrap.errorMessage || 'falhou'));
      return p.resolve(wrap.data ?? {});
    }
    // Notificação ou request vindo do Medal
    if (msg.method) {
      if (msg.method === 'status') this.#setStatus(msg.params);
      else if (msg.method === 'clipResult') this.emit('clipResult', msg.params || {});
      else if (msg.method === 'screenshotResult') this.emit('screenshotResult', msg.params || {});
      // Se o Medal fizer um request (tem id), respondemos para não ficar pendurado.
      if (msg.id !== undefined && msg.id !== null && this.ws?.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ jsonrpc: '2.0', id: msg.id, result: { result: 'success', errorMessage: null, data: {} } }));
      }
    }
  }

  #setStatus(st) {
    const next = st
      ? { ...OFFLINE_STATUS, ...st, connected: true }
      : { ...OFFLINE_STATUS };
    next.sessionStartMs = parseStart(next.sessionStartTime);
    const changed = JSON.stringify(next) !== JSON.stringify(this.status);
    this.status = next;
    if (changed) this.emit('status', next);
  }

  request(method, params) {
    return new Promise((resolve, reject) => {
      if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
        return reject(new Error('RECORDER_OFFLINE'));
      }
      const id = this.nextId++;
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error('TIMEOUT'));
      }, REQUEST_TIMEOUT_MS);
      this.pending.set(id, { resolve, reject, timer });
      const body = { jsonrpc: '2.0', id, method };
      if (params !== undefined) body.params = params;
      this.ws.send(JSON.stringify(body));
    });
  }

  // ---- ações de alto nível -------------------------------------------------

  // Resolve quando o clip termina de salvar: { success, errorCode }
  captureClip(length) {
    return this.#capture('captureClip', 'clipResult', length);
  }

  captureScreenshot() {
    return this.#capture('captureScreenshot', 'screenshotResult');
  }

  async #capture(method, resultEvent, length) {
    const captureId = randomUUID();
    const params = { captureId };
    if (Number.isFinite(length) && length > 0) params.length = length;

    return new Promise(async (resolve) => {
      let done = false;
      const finish = (r) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        this.off(resultEvent, onResult);
        resolve(r);
      };
      const onResult = (r) => {
        if (r?.captureId === captureId) finish({ success: !!r.success, errorCode: r.errorCode || null });
      };
      // Salvar um clip pode levar alguns segundos; se a notificação não vier, assume OK.
      const timer = setTimeout(() => finish({ success: true, errorCode: null, assumed: true }), 20000);
      this.on(resultEvent, onResult);
      try {
        const ack = await this.request(method, params);
        if (ack && ack.accepted === false) finish({ success: false, errorCode: ack.errorCode || 'CAPTURE_FAILED' });
      } catch (e) {
        finish({ success: false, errorCode: e.message });
      }
    });
  }

  async simple(method) {
    try {
      const r = await this.request(method);
      if (r && r.success === false) return { success: false, errorCode: r.errorCode || 'CAPTURE_FAILED' };
      return { success: true, errorCode: null };
    } catch (e) {
      return { success: false, errorCode: e.message };
    }
  }
}

function parseStart(v) {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'number') return v < 1e12 ? v * 1000 : v; // segundos ou ms
  const n = Number(v);
  if (Number.isFinite(n)) return n < 1e12 ? n * 1000 : n;
  const t = Date.parse(v);
  return Number.isFinite(t) ? t : null;
}
