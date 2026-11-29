// Gera as imagens da loja (resources/*.png) a partir dos SVGs de dev/shots/.
// Rode antes `node dev/mock.mjs` para atualizar os SVGs.
// Precisa do Chrome ou Edge instalado (ou defina CHROME com o caminho do executável).
import { execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const DEV = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(DEV, '..');
const SHOTS = path.join(DEV, 'shots');
const OUT = path.join(ROOT, 'resources');

const CHROME = process.env.CHROME || [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
].find((p) => fs.existsSync(p));
if (!CHROME) throw new Error('Chrome/Edge não encontrado. Defina CHROME=<caminho>.');

const W = 1280, H = 720;
const ORDER = ['clip', 'record', 'bookmark', 'screenshot', 'status', 'open'];

const svg = (name) => {
  const file = path.join(SHOTS, `${name}.svg`);
  if (!fs.existsSync(file)) throw new Error(`Falta ${file}. Rode node dev/mock.mjs antes.`);
  return `data:image/svg+xml;base64,${fs.readFileSync(file).toString('base64')}`;
};
const key = (name, label = '') =>
  `<figure><img src="${svg(name)}"><figcaption>${label}</figcaption></figure>`;
const deck = (state) => ORDER.map((k) => key(`${state}-${k}`)).join('');

const page = (body) => `<!doctype html><html><head><meta charset="utf-8"><style>
  * { box-sizing: border-box; margin: 0; }
  html, body { width: ${W}px; height: ${H}px; overflow: hidden; }
  body { background: radial-gradient(circle at 75% 30%, #2a1f3d 0%, #121218 55%, #0b0b0f 100%);
         color: #f2f2f5; font-family: 'Segoe UI', Arial, sans-serif; display: flex; align-items: center; padding: 0 80px; gap: 64px; }
  h1 { font-size: 76px; font-weight: 800; letter-spacing: -2px; line-height: 1; }
  h2 { font-size: 30px; font-weight: 400; color: #b9b4c9; margin-top: 12px; }
  p  { font-size: 22px; color: #9d98ad; margin-top: 28px; line-height: 1.45; max-width: 460px; }
  .text { flex: 1; }
  .grid { display: grid; grid-template-columns: repeat(3, 170px); gap: 22px; padding: 26px; border-radius: 28px;
          background: #050507; box-shadow: 0 30px 80px rgba(0,0,0,.6), inset 0 0 0 2px #24232b; }
  .row  { display: flex; gap: 26px; }
  figure { display: flex; flex-direction: column; align-items: center; gap: 14px; }
  img { width: 170px; height: 170px; border-radius: 22px; display: block; }
  .row img { width: 190px; height: 190px; }
  figcaption { font-size: 19px; color: #b9b4c9; }
  figcaption:empty { display: none; }
  .center { flex-direction: column; justify-content: center; align-items: center; gap: 40px; }
  .center h1 { font-size: 52px; letter-spacing: -1px; text-align: center; }
</style></head><body>${body}</body></html>`;

const images = {
  'cover.png': page(`
    <div class="text"><h1>Medal</h1><h2>para Ulanzi Studio</h2>
      <p>Clip, print, gravação longa e marcador no seu Ulanzi Deck, com o estado do Medal ao vivo em cada botão.</p></div>
    <div class="grid">${deck('01-pronto')}</div>`),
  'screenshot-gravando.png': page(`
    <div class="text"><h1 style="font-size:60px">Gravando</h1>
      <p>REC piscando com o tempo da gravação longa. Marque os melhores momentos sem sair do jogo.</p></div>
    <div class="grid">${deck('07-marcador-ok')}</div>`),
  'screenshot-clip.png': `${page(`<div class="center" style="display:flex;width:100%">
    <h1>O botão mostra o resultado de cada clip</h1>
    <div class="row">
      ${key('01-pronto-clip', 'pronto')}
      ${key('02-clip-salvando-clip', 'salvando')}
      ${key('03-clip-salvo-clip', 'salvo')}
      ${key('08-clip-duracao-invalida-clip', 'erro')}
      ${key('10-offline-clip', 'Medal fechado')}
    </div></div>`)}`,
  'screenshot-status.png': `${page(`<div class="center" style="display:flex;width:100%">
    <h1>Status do Medal sempre à vista</h1>
    <div class="row">
      ${key('01-pronto-status', 'pronto')}
      ${key('05-gravando-a-status', 'gravando')}
      ${key('10-offline-status', 'offline')}
    </div></div>`)}`,
};

fs.mkdirSync(OUT, { recursive: true });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'store-images-'));
for (const [name, html] of Object.entries(images)) {
  const htmlFile = path.join(tmp, name.replace('.png', '.html'));
  fs.writeFileSync(htmlFile, html);
  const png = path.join(OUT, name);
  execFileSync(CHROME, [
    '--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
    `--user-data-dir=${path.join(tmp, 'profile')}`,
    `--window-size=${W},${H}`, `--screenshot=${png}`, pathToFileURL(htmlFile).href,
  ], { stdio: 'ignore' });
  console.log('ok', path.relative(ROOT, png));
}
fs.rmSync(tmp, { recursive: true, force: true });
