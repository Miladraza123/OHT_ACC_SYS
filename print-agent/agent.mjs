/* OHT Print Agent — print station laptop par chalta hai.
   Queue (Supabase print_jobs, db/45) se kaagaz utha kar Chrome se PDF banata hai aur seedha printer par chhaapta hai.
   Koi page khula rakhne ki zaroorat nahi. Chalane ke liye: node agent.mjs  (ya start-agent.bat / start-agent.sh) */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const CFG_FILE = process.env.PRINT_AGENT_CONFIG || path.join(DIR, 'config.json');
const LOG_FILE = path.join(DIR, 'agent.log');
const ARGS = process.argv.slice(2);

function log(...a) {
  const line = new Date().toISOString().replace('T', ' ').slice(0, 19) + '  ' + a.join(' ');
  console.log(line);
  try {
    if (fs.existsSync(LOG_FILE) && fs.statSync(LOG_FILE).size > 1_000_000) fs.renameSync(LOG_FILE, LOG_FILE + '.old');
    fs.appendFileSync(LOG_FILE, line + '\n');
  } catch { /* log na likh sakein to bhi chalte rahein */ }
}

function loadConfig() {
  let c;
  try { c = JSON.parse(fs.readFileSync(CFG_FILE, 'utf8')); }
  catch (e) { console.error('config.json nahi mili ya ghalat hai (' + CFG_FILE + '): ' + e.message + '\nconfig.example.json ki nakal bana kar bharein, ya app se station ki kunji copy karein.'); process.exit(1); }
  for (const k of ['supabaseUrl', 'anonKey', 'stationId', 'stationSecret'])
    if (!c[k]) { console.error('config.json mein "' + k + '" nahi hai'); process.exit(1); }
  c.pollSeconds = Math.max(1, Number(c.pollSeconds) || 3);
  c.supabaseUrl = String(c.supabaseUrl).replace(/\/+$/, '');
  return c;
}

/* ---------- printers ---------- */
function sh(cmd, args) {
  return new Promise((res, rej) => execFile(cmd, args, { timeout: 60000 }, (e, so, se) => e ? rej(new Error((se || e.message).toString().trim())) : res(so.toString())));
}
async function listPrinters() {
  if (process.platform === 'win32') {
    const m = await import('pdf-to-printer'); const lib = m.default || m;
    return (await lib.getPrinters()).map(p => p.name);
  }
  const out = await sh('lpstat', ['-e']).catch(() => '');
  return out.split('\n').map(s => s.trim()).filter(Boolean);
}
async function sendToPrinter(file, printer, copies, scale) {
  if (process.platform === 'win32') {
    const m = await import('pdf-to-printer'); const lib = m.default || m;
    for (let i = 0; i < copies; i++) await lib.print(file, { printer, scale: scale || 'noscale' });
    return;
  }
  await sh('lp', ['-d', printer, '-n', String(copies), '-o', 'print-scaling=none', file]);
}

/* ---------- Supabase RPC (anon key + station kunji) ---------- */
function makeRpc(cfg) {
  return async function rpc(name, body) {
    const r = await fetch(cfg.supabaseUrl + '/rest/v1/rpc/' + name, {
      method: 'POST',
      headers: { apikey: cfg.anonKey, Authorization: 'Bearer ' + cfg.anonKey, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(30000)
    });
    const t = await r.text();
    let j = null; try { j = t ? JSON.parse(t) : null; } catch { /* text */ }
    if (!r.ok) throw new Error((j && (j.message || j.hint)) || t.slice(0, 200) || ('HTTP ' + r.status));
    return j;
  };
}

/* ---------- Chrome ---------- */
function findChrome(cfg) {
  const c = [cfg.chromePath, process.env.CHROME_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/opt/pw-browsers/chromium'].filter(Boolean);
  return c.find(p => { try { return fs.statSync(p).isFile(); } catch { return false; } }) || null;
}
let browser = null;
async function getBrowser(cfg) {
  if (browser && browser.isConnected()) return browser;
  const { chromium } = await import('playwright-core');
  const exe = findChrome(cfg);
  if (!exe) throw new Error('Chrome ya Edge nahi mila — config.json mein "chromePath" likhein');
  browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox', '--disable-gpu'] });
  browser.on('disconnected', () => { browser = null; });
  return browser;
}

/* html -> pdf (A4: sheet ke apne @page se; 80mm: asal bulandi naap kar) */
async function renderPdf(cfg, job, outFile) {
  const b = await getBrowser(cfg);
  const page = await b.newPage();
  try {
    await page.setContent(job.html, { waitUntil: 'load', timeout: 45000 });
    await Promise.race([page.evaluate(() => document.fonts && document.fonts.ready), new Promise(r => setTimeout(r, 6000))]).catch(() => {});
    await page.emulateMedia({ media: 'print' });
    if (job.format === '80mm') {
      const h = await page.evaluate(() => { const r = document.querySelector('.receipt'); return r ? r.getBoundingClientRect().height : 0; });
      const mm = Math.max(40, Math.ceil(h / 96 * 25.4) + 3);
      await page.pdf({ path: outFile, width: '80mm', height: mm + 'mm', printBackground: true,
                       margin: { top: '0', bottom: '0', left: (cfg.thermalLeftMm ?? 4) + 'mm', right: (cfg.thermalRightMm ?? 4) + 'mm' } });
    } else {
      await page.pdf({ path: outFile, preferCSSPageSize: true, printBackground: true });
    }
  } finally { await page.close().catch(() => {}); }
}

const safe = s => String(s || 'print').replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 60);

async function handleJob(cfg, rpc, job) {
  const tmp = path.join(os.tmpdir(), 'oht-print-' + job.id + '.pdf');
  try {
    const printer = job.format === '80mm' ? cfg.thermalPrinter : cfg.a4Printer;
    if (!cfg.outputDir && !printer) throw new Error((job.format === '80mm' ? '80mm (thermal)' : 'A4') + ' printer is station par set nahi (config.json: ' + (job.format === '80mm' ? 'thermalPrinter' : 'a4Printer') + ')');
    await renderPdf(cfg, job, tmp);
    const copies = Math.max(1, Math.min(5, Number(job.copies) || 1));
    if (cfg.outputDir) {            // test / dry-run: printer ke bajaye PDF folder mein
      fs.mkdirSync(cfg.outputDir, { recursive: true });
      fs.copyFileSync(tmp, path.join(cfg.outputDir, safe(job.title) + '-' + job.format + '-' + job.id.slice(0, 8) + '.pdf'));
    } else {
      await sendToPrinter(tmp, printer, copies, job.format === '80mm' ? (cfg.thermalScale || 'fit') : 'noscale');
    }
    await rpc('print_agent_finish', { p_station: cfg.stationId, p_secret: cfg.stationSecret, p_job: job.id, p_ok: true, p_error: null });
    log('OK   ', job.format, '"' + (job.title || '') + '"');
  } catch (e) {
    log('FAIL ', job.format, '"' + (job.title || '') + '"', e.message);
    await rpc('print_agent_finish', { p_station: cfg.stationId, p_secret: cfg.stationSecret, p_job: job.id, p_ok: false, p_error: e.message }).catch(err => log('finish nahi ho saka:', err.message));
  } finally { try { fs.unlinkSync(tmp); } catch { /* theek */ } }
}

/* ---------- main ---------- */
async function main() {
  if (ARGS.includes('--list-printers')) {
    const p = await listPrinters();
    console.log(p.length ? 'Is computer ke printer:\n  ' + p.join('\n  ') : 'Koi printer nahi mila');
    return;
  }
  const cfg = loadConfig();
  const rpc = makeRpc(cfg);
  const printers = {};
  if (cfg.a4Printer || cfg.outputDir) printers.a4 = cfg.a4Printer || 'PDF folder';
  if (cfg.thermalPrinter || cfg.outputDir) printers.thermal = cfg.thermalPrinter || 'PDF folder';

  if (ARGS.includes('--test-page')) {
    const now = new Date().toString();
    const a4 = '<!doctype html><meta charset="utf-8"><body style="font-family:Arial;padding:20mm"><h1>OHT Print Agent</h1><p>Test page \u2014 agar ye chhap gaya to A4 printer theek juda hai.</p><p>' + now + '</p></body>';
    const th = '<!doctype html><meta charset="utf-8"><body class="rcpt rcpt80" style="margin:0"><div class="receipt" style="font-family:Arial;width:72mm"><h3 style="margin:2mm 0">OHT Print Agent</h3><p style="font-size:9pt">Test page \u2014 80mm printer theek juda hai.</p><p style="font-size:8pt">' + now + '</p></div></body>';
    for (const format of ['a4', '80mm']) {
      if (!cfg.outputDir && !(format === 'a4' ? cfg.a4Printer : cfg.thermalPrinter)) { console.log(format + ': printer set nahi, chhor diya'); continue; }
      await handleJob(cfg, async () => null, { id: 'test' + format, title: 'test-page', format, copies: 1, html: format === '80mm' ? th : a4 });
    }
    await browser?.close();
    return;
  }

  log('Print Agent shuru. Station:', cfg.stationId, '| printers:', JSON.stringify(printers), cfg.outputDir ? '| (PDF folder mode)' : '');
  let lastBeat = 0, errStreak = 0, stop = false;
  const quit = async () => { stop = true; log('band ho raha hai'); await browser?.close().catch(() => {}); process.exit(0); };
  process.on('SIGINT', quit); process.on('SIGTERM', quit);

  while (!stop) {
    try {
      if (Date.now() - lastBeat > 10000) {
        await rpc('print_agent_heartbeat', { p_station: cfg.stationId, p_secret: cfg.stationSecret, p_printers: printers });
        lastBeat = Date.now();
      }
      const jobs = await rpc('print_agent_claim', { p_station: cfg.stationId, p_secret: cfg.stationSecret, p_limit: 2 });
      if (errStreak) { log('connection wapas aa gaya'); errStreak = 0; }
      for (const j of (jobs || [])) await handleJob(cfg, rpc, j);
      if (jobs && jobs.length) continue;      // aur kaam ho to foran agla
    } catch (e) {
      errStreak++;
      if (errStreak === 1 || errStreak % 20 === 0) log('queue se rabta nahi (' + e.message + ') \u2014 dobara koshish karta rahunga');
    }
    await new Promise(r => setTimeout(r, Math.min(cfg.pollSeconds * 1000 * (1 + Math.min(errStreak, 10)), 30000)));
  }
}
main().catch(e => { log('FATAL', e.stack || e.message); process.exit(1); });
