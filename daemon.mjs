import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PANEL_PATH = path.join(__dirname, 'quota-hud.js');
const PID_FILE = path.join(__dirname, 'daemon.pid');
const APP_DATA = process.env.APPDATA || '';
const PORT_FILES = [
  path.join(APP_DATA, 'Antigravity', 'DevToolsActivePort'),
  path.join(APP_DATA, 'Antigravity - Insiders', 'DevToolsActivePort')
];

fs.writeFileSync(PID_FILE, String(process.pid), 'utf8');
const cleanupPid = () => { try { fs.unlinkSync(PID_FILE); } catch {} };
process.on('exit', cleanupPid);
process.on('SIGINT', () => process.exit(0));
process.on('SIGTERM', () => process.exit(0));

const attached = new Set();

function readPort(file) {
  try {
    const first = fs.readFileSync(file, 'utf8').split(/\r?\n/)[0]?.trim();
    const n = Number(first);
    return Number.isInteger(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}

async function attachTarget(wsUrl) {
  if (attached.has(wsUrl)) return;
  attached.add(wsUrl);
  const ws = new WebSocket(wsUrl);
  let id = 1;
  const send = (method, params = {}) =>
    ws.readyState === WebSocket.OPEN && ws.send(JSON.stringify({ id: id++, method, params }));

  const inject = () => {
    const code = fs.readFileSync(PANEL_PATH, 'utf8');
    send('Page.addScriptToEvaluateOnNewDocument', { source: code });
    send('Runtime.evaluate', { expression: code, returnByValue: true });
  };

  ws.onopen = () => {
    send('Page.enable');
    inject();
  };
  ws.onmessage = (ev) => {
    try {
      const msg = JSON.parse(String(ev.data));
      if (msg.method === 'Page.frameNavigated' && !msg.params?.frame?.parentId) inject();
    } catch {}
  };
  ws.onclose = () => attached.delete(wsUrl);
  ws.onerror = () => attached.delete(wsUrl);
}

async function scan() {
  for (const pf of PORT_FILES) {
    const port = readPort(pf);
    if (!port) continue;
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(1200) });
      const pages = await res.json();
      for (const p of pages) {
        if (p?.type === 'page' && p?.webSocketDebuggerUrl && !String(p.url || '').startsWith('devtools://')) {
          attachTarget(p.webSocketDebuggerUrl);
        }
      }
    } catch {}
  }
}

setInterval(scan, 2500);
scan();
