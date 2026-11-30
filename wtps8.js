// Connect › More › WTPS Unit 8: the live plant parameters of Wanakbori Unit 8 (800 MW, the unit's MIS page by BHEL),
// with headline KPIs, their trends and every parameter grouped by plant area. The GSECL Connect service reads the
// unit's page with the ID / password kept in its Script Properties (never in the app) and answers only employees
// with the 'wtps_u8' permission; others can ask for it here (access_request) and the super administrator approves it
// with the other approvals. While the page is open it is read again every 15 seconds (Live), the trends every 5 minutes.
// Uses $, esc, fmt, niceTicks, show() (app-main-2.js), conCall / conSaved (connect.js).

const U8 = {data: null, busy: false, err: '', at: 0, cat: 'gen', q: '', live: true, timer: 0, tr: {}, trBusy: {}, hours: 24, kpi: 'load',
  acc: null, accBusy: false, granted: false, reason: '', view: 'live', ref: null, refBusy: false, refOpen: false, refMsg: '', refErr: false};
try { U8.view = ['trend', 'sys', 'perf'].includes(localStorage.getItem('u8view')) ? localStorage.getItem('u8view') : 'over'; } catch (e) { /* live */ }
try { U8.live = localStorage.getItem('u8live') !== '0'; U8.hours = +localStorage.getItem('u8hours') || 24; U8.kpi = localStorage.getItem('u8kpi') || 'load'; } catch (e) { /* defaults */ }
const U8_RANGES = [[6, '6 h'], [24, '24 h'], [72, '3 days'], [168, '7 days'], [720, '30 days']];
// The tiles (in the order shown) and the decimals of each figure.
const U8_TILES = ['load', 'ms_t', 'ms_p', 'hrh_t', 'ms_f', 'coal', 'spc', 'fw_f', 'air', 'o2', 'aph', 'vac', 'eff', 'hr', 'freq', 'pf', 'mvar', 'sox', 'nox', 'dust'];
const U8_DEC = {ms_p: 1, ms_f: 0, fw_f: 0, coal: 1, air: 0, aph: 1, vac: 3, hr: 0, freq: 2, pf: 3, mvar: 1, sox: 0, nox: 0, dust: 1, spc: 3, load: 1, ms_t: 1, hrh_t: 1, o2: 2, eff: 2};
const U8_ICON = {swas: '💧', gen: '⚡', flue: '🌫️', metal: '🔥', mills: '⚙️', fuel: '⛏️', brg: '🌀', oil: '🛢️', cond: '❄️', turb: '🔄', boiler: '♨️'};
const U8_SHORT = {swas: 'SWAS', gen: 'Generator', flue: 'Flue gas', metal: 'Metal temp.', mills: 'Mills', fuel: 'Coal & oil', brg: 'Bearings', oil: 'Lube oil', cond: 'Condenser & FW', turb: 'Turbine', boiler: 'Boiler'};

/** Only with the permission given (or just approved); the service checks it again. Not in apps without a GSECL Connect sign-in. */
function u8Can() {
  if (U8.granted) return true;
  try { const p = JSON.parse(Native.account() || '{}').permissions; return !!(p && p.v === 2 && (p.view || []).includes('wtps_u8')); } catch (e) { return false; }
}
const u8Open = () => $('v-u8') && $('v-u8').classList.contains('on') && document.visibilityState === 'visible';
const u8Rows = () => U8.data ? U8.data.cats.flatMap(c => c.rows.map(r => Object.assign({cat: c.key, ct: c.title}, r))) : [];
const u8Kpi = k => U8.data && U8.data.kpis.find(x => x.k === k);
const u8F = (v, k) => v === null || v === undefined || v === '' || !isFinite(v) ? '—' : fmt(v, U8_DEC[k] !== undefined ? U8_DEC[k] : Math.abs(v) >= 1000 ? 0 : Math.abs(v) >= 100 ? 1 : 2);
const u8Val = r => r.bad ? `<span class="muted">${esc(r.v === '' ? '—' : String(r.v))}</span>` : esc(fmt(r.v, Math.abs(r.v) >= 1000 ? 0 : Math.abs(r.v) >= 100 ? 1 : 2));
const u8Hm = t => { const d = new Date(t); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
const u8Day = t => { const d = new Date(t); return d.getDate() + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()]; };

(() => {   // the page's own look
  const st = document.createElement('style');
  st.textContent = `.u8hero{border-radius:16px;padding:14px 14px 12px;margin-bottom:12px;color:#fff;background:linear-gradient(135deg,#2B1055 0%,#4c1d95 55%,#7c3aed 100%);box-shadow:0 8px 24px rgba(43,16,85,.25)}
  .u8hero .row{display:flex;align-items:center;gap:8px}.u8hero h2{color:#fff;margin:0;flex:1;font-size:15px;letter-spacing:.2px}.u8hero .sub{font-size:11.5px;opacity:.8;font-weight:500}
  .u8hero button{background:rgba(255,255,255,.14);color:#fff;border:1px solid rgba(255,255,255,.28);border-radius:999px;padding:4px 10px;font-size:12px}
  .u8hero .hs{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}.u8hero .hs div{background:rgba(255,255,255,.1);border-radius:10px;padding:6px 8px;font-size:11px}
  .u8hero .hs span{display:block;font-size:10.5px;opacity:.75}.u8hero .hs b{font-size:15px;font-variant-numeric:tabular-nums}
  .u8tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(104px,1fr));gap:8px;margin-bottom:12px}
  .u8t{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:7px 9px 4px;cursor:pointer;text-align:left;font:inherit;color:inherit}
  .u8t.on{border-color:var(--accent);box-shadow:0 0 0 2px color-mix(in srgb,var(--accent) 25%,transparent)}
  .u8t .l{font-size:10.5px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.u8t .v{font-size:16px;font-weight:700;font-variant-numeric:tabular-nums}
  .u8t .u{font-size:10px;color:var(--muted);font-weight:500}.u8t .d{display:block;font-size:10px;font-variant-numeric:tabular-nums}.u8t svg{display:block;width:100%;height:22px;margin-top:2px}
  .u8cats{display:flex;gap:6px;overflow-x:auto;padding-bottom:4px;margin:0 0 8px;scrollbar-width:none}.u8cats::-webkit-scrollbar{display:none}
  .u8cats .chip{white-space:nowrap;flex:none}.u8m{width:100%;border-collapse:collapse;font-size:12px}.u8m th,.u8m td{padding:5px 4px;border-bottom:1px solid var(--line);text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
  .u8m th:first-child,.u8m td:first-child{text-align:left;position:sticky;left:0;background:var(--card);white-space:normal;min-width:96px}.u8m th{font-size:11px;color:var(--muted);font-weight:600}
  .u8m .off{color:var(--muted)}.u8r{display:flex;align-items:center;gap:8px;padding:7px 0;border-bottom:1px solid var(--line);font-size:12.5px}.u8r:last-child{border-bottom:0}
  .u8r .n{flex:1;min-width:0}.u8r .b{flex:0 0 64px;height:5px;border-radius:3px;background:var(--line);overflow:hidden}.u8r .b i{display:block;height:100%;background:var(--accent);border-radius:3px}
  .u8r .x{font-weight:700;font-variant-numeric:tabular-nums;min-width:56px;text-align:right}.u8r .un{color:var(--muted);font-size:11px;min-width:50px}`;
  st.textContent += '.u8g{font-size:12px;font-weight:700;color:var(--muted);margin:2px 2px 6px}.u8b{width:100%;border:0;border-bottom:1px solid var(--line);background:none;font:inherit;font-size:12.5px;color:inherit;text-align:left;cursor:pointer}.u8wrap{display:flex;flex-wrap:wrap;gap:6px}.u8read{font-size:12px;color:var(--muted);min-height:18px;margin-bottom:4px}.u8multi{display:block;touch-action:pan-y}';
  document.head.appendChild(st);
})();

// ---------------------------------------------------------------- reading

async function u8Load() {
  if (U8.busy || typeof conCall !== 'function') return;
  if (!U8.data) { const s = conSaved && conSaved('wtps_u8'); if (s && s.data && s.data.cats) U8.data = s.data; }
  U8.busy = true; u8Stamp();
  const r = await conCall('wtps_u8', {});
  U8.busy = false;
  if (r.ok) { U8.data = r.data; U8.err = ''; U8.at = Date.now(); try { Connect.cacheSet('wtps_u8', JSON.stringify(r.data)); } catch (e) { /* not kept */ } }
  else U8.err = /unknown action/i.test(r.error) ? 'The GSECL Connect script has not been updated yet: paste the new Code.gs and deploy a new version.' : r.error;
  if (u8Open()) u8Render();
}
async function u8Trend(hours, force = false) {
  const have = U8.tr[hours];
  if (U8.trBusy[hours] || (!force && have && Date.now() - have.at < 300e3)) return;
  U8.trBusy[hours] = true;
  const r = await conCall('wtps_u8_trend', {hours});
  U8.trBusy[hours] = false;
  if (r.ok) U8.tr[hours] = Object.assign(r.data, {at: Date.now()});
  if (u8Open()) u8Render();
}
/** The access state of someone without the permission: none / pending / rejected (or granted just now). */
async function u8Access(ask = false) {
  if (U8.accBusy) return;
  U8.accBusy = true; u8Render();
  const r = await conCall('access_request', {module: 'wtps_u8', ask, reason: U8.reason});
  U8.accBusy = false;
  if (r.ok) { U8.acc = r.data; if (r.data.status === 'granted') { U8.granted = true; U8.acc = null; u8Show(); return; } }
  else U8.acc = {status: 'error', error: /unknown action/i.test(r.error) ? 'The GSECL Connect script has not been updated yet.' : r.error};
  u8Render();
}

// ---------------------------------------------------------------- charts

/** The values of one KPI over the chosen hours: [[t, v]]. */
function u8Series(k, hours) {
  const d = U8.tr[hours]; if (!d) return [];
  const i = d.keys.indexOf(k); if (i < 0) return [];
  return d.rows.map(r => [r[0], r[i + 1]]).filter(p => p[1] !== null && p[1] !== undefined);
}
function u8Spark(pts) {
  if (pts.length < 3) return '<svg viewBox="0 0 100 22"></svg>';
  const vs = pts.map(p => p[1]), lo = Math.min(...vs), hi = Math.max(...vs), sp = hi - lo || 1, t0 = pts[0][0], tw = pts[pts.length - 1][0] - t0 || 1;
  const xy = pts.map(p => `${((p[0] - t0) / tw * 100).toFixed(1)},${(20 - (p[1] - lo) / sp * 18).toFixed(1)}`).join(' ');
  return `<svg viewBox="0 0 100 22" preserveAspectRatio="none"><polyline points="${xy}" fill="none" stroke="var(--accent)" stroke-width="1.6" vector-effect="non-scaling-stroke" stroke-linejoin="round"/></svg>`;
}
/** The big trend: area and line of one KPI (a gap in the log breaks it); drag across it for the values. */
function u8Chart(pts, k, unit, hours) {
  if (pts.length < 2) return `<div class="empty" style="padding:28px 8px">${U8.trBusy[hours] ? 'Reading the trend…' : 'The trend fills in as the readings are logged (every 5 minutes, kept 32 days).'}</div>`;
  const W = 340, H = 190, L = 42, R = 8, T = 10, B = 22, t1 = Date.now(), t0 = t1 - hours * 3600e3;
  const vs = pts.map(p => p[1]); let lo = Math.min(...vs), hi = Math.max(...vs);
  if (lo === hi) { const e = Math.abs(lo) * 0.02 || 1; lo -= e; hi += e; }
  const pad = (hi - lo) * 0.12; lo -= pad; hi += pad;
  const x = t => L + (t - t0) / (t1 - t0) * (W - L - R), y = v => T + (hi - v) / (hi - lo) * (H - T - B);
  const runs = []; let run = [];
  pts.forEach((p, i) => { if (i && p[0] - pts[i - 1][0] > Math.max(20 * 60e3, hours * 3600e3 / 120)) { runs.push(run); run = []; } run.push(p); }); runs.push(run);
  const line = rn => rn.map((p, i) => (i ? 'L' : 'M') + x(p[0]).toFixed(1) + ',' + y(p[1]).toFixed(1)).join('');
  const area = rn => rn.length < 2 ? '' : line(rn) + `L${x(rn[rn.length - 1][0]).toFixed(1)},${H - B}L${x(rn[0][0]).toFixed(1)},${H - B}Z`;
  const ticks = niceTicks(lo, hi, 4), dec = hi - lo < 0.1 ? 3 : hi - lo < 2 ? 2 : hi - lo < 20 ? 1 : 0;
  const stepH = hours <= 6 ? 1 : hours <= 24 ? 4 : hours <= 72 ? 12 : hours <= 168 ? 24 : 120, xt = [];
  for (let t = Math.ceil(t0 / (stepH * 3600e3)) * stepH * 3600e3; t <= t1; t += stepH * 3600e3) xt.push(t);
  const lab = t => hours <= 24 ? u8Hm(t) : hours <= 72 ? (new Date(t).getHours() ? u8Hm(t) : u8Day(t)) : u8Day(t);
  const hits = pts.map((p, i) => { const a = i ? (x(pts[i - 1][0]) + x(p[0])) / 2 : x(p[0]) - 2, b = i < pts.length - 1 ? (x(p[0]) + x(pts[i + 1][0])) / 2 : x(p[0]) + 2;
    return `<rect x="${a.toFixed(1)}" y="${T}" width="${Math.max(0.4, b - a).toFixed(1)}" height="${H - T - B}" fill="transparent" data-cx="${x(p[0]).toFixed(1)}" data-tip="${esc(u8Hm(p[0]))}" data-tiph="${esc(`<b>${u8Day(p[0])} ${u8Hm(p[0])}</b><br>${u8F(p[1], k)} ${unit}`)}"/>`; }).join('');
  return `<div class="chart"><svg viewBox="0 0 ${W} ${H}" height="${H}" role="img" aria-label="WTPS Unit 8 ${esc(k)} trend">
    <defs><linearGradient id="u8g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--accent)" stop-opacity=".28"/><stop offset="1" stop-color="var(--accent)" stop-opacity="0"/></linearGradient></defs>
    ${ticks.map(v => `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}"/><text class="ax" x="${L - 4}" y="${(y(v) + 3.5).toFixed(1)}" text-anchor="end">${fmt(v, dec)}</text>`).join('')}
    ${xt.map(t => `<text class="ax" x="${x(t).toFixed(1)}" y="${H - 6}" text-anchor="middle">${lab(t)}</text>`).join('')}
    ${runs.map(rn => `<path d="${area(rn)}" fill="url(#u8g)"/><path d="${line(rn)}" fill="none" stroke="var(--accent)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`).join('')}
    <circle cx="${x(pts[pts.length - 1][0]).toFixed(1)}" cy="${y(pts[pts.length - 1][1]).toFixed(1)}" r="3.5" fill="var(--accent)" stroke="var(--card)" stroke-width="2"/>
    ${hits}</svg></div>`;
}
/** Load gauge: half circle, 0–800 MW. */
function u8Gauge(v) {
  const p = v === null || v === undefined ? 0 : Math.max(0, Math.min(1, v / 800)), len = Math.PI * 70;
  return `<svg viewBox="0 0 170 98" width="170" height="98" aria-label="Load ${u8F(v, 'load')} MW of 800">
    <path d="M15 88 A70 70 0 0 1 155 88" fill="none" stroke="rgba(255,255,255,.18)" stroke-width="13" stroke-linecap="round"/>
    <path d="M15 88 A70 70 0 0 1 155 88" fill="none" stroke="#fbbf24" stroke-width="13" stroke-linecap="round" stroke-dasharray="${(p * len).toFixed(1)} ${len.toFixed(1)}"/>
    <text x="85" y="70" text-anchor="middle" fill="#fff" style="font-size:26px;font-weight:800;font-variant-numeric:tabular-nums">${u8F(v, 'load')}</text>
    <text x="85" y="88" text-anchor="middle" fill="#fff" opacity=".75" style="font-size:11px">MW · ${fmt(p * 100, 1)} % of 800</text></svg>`;
}

// ---------------------------------------------------------------- page

function u8Stamp() {
  const el = $('u8Stamp'); if (!el) return;
  const t = U8.data && U8.data.at ? U8.data.at.slice(11, 19) : '';
  el.textContent = U8.busy ? 'Reading…' : t ? 'Read at ' + t + (U8.live ? ' · live every 15 s' : ' · live off') : '';
}

/** A block of the page: redrawn only when what it shows has changed (the page is read again every 15 seconds). */
const U8_HTML = {};
function u8Set(id, html) { const el = $(id); if (!el || (U8_HTML[id] === html && el.childElementCount)) return; U8_HTML[id] = html; el.innerHTML = html; }
const U8_GROUPS = [['Steam & boiler', ['ms_t', 'ms_p', 'hrh_t', 'ms_f', 'fw_f']], ['Combustion', ['coal', 'spc', 'air', 'o2', 'aph']], ['Cycle', ['vac', 'eff', 'hr']], ['Generator', ['freq', 'pf', 'mvar']], ['Emissions', ['sox', 'nox', 'dust']]];
const U8_COL = ['#7c3aed', '#f59e0b', '#0ea5e9'];
U8.cmp = (() => { try { const a = JSON.parse(localStorage.getItem('u8cmp') || '[]'); return Array.isArray(a) && a.length ? a.slice(0, 3) : ['load', 'coal']; } catch (e) { return ['load', 'coal']; } })();
/** How a figure stands against its own last 24 hours: mean, spread, change in the last hour, how unusual it is now. */
function u8Stat(k, hours) {
  const d = U8.tr[hours || 24], key = k + '|' + (hours || 24) + '|' + (d ? d.at : 0), m = U8.memo || (U8.memo = {});
  if (!m[key]) { const pts = u8Series(k, hours || 24), v = pts.map(p => p[1]), n = v.length, avg = n ? v.reduce((a, b) => a + b, 0) / n : null, sd = n ? Math.sqrt(v.reduce((a, b) => a + (b - avg) ** 2, 0) / n) : null;
    if (Object.keys(m).length > 200) U8.memo = {};
    (U8.memo)[key] = m[key] = {pts, n, avg, sd, min: n ? v.reduce((a, b) => Math.min(a, b)) : null, max: n ? v.reduce((a, b) => Math.max(a, b)) : null, ago: pts.filter(p => p[0] <= Date.now() - 3600e3).pop() || null, spark: u8Spark(u8Thin(pts, 60))}; }
  return m[key];
}
/** At most n points, keeping the peaks and dips. */
function u8Thin(pts, n) {
  if (pts.length <= n) return pts;
  const out = [], w = pts.length / (n / 2);
  for (let i = 0; i < n / 2; i++) { const l = pts.slice(Math.floor(i * w), Math.floor((i + 1) * w)); if (!l.length) continue; let a = l[0], b = l[0]; l.forEach(p => { if (p[1] < a[1]) a = p; if (p[1] > b[1]) b = p; }); out.push(...(a[0] < b[0] ? [a, b] : a === b ? [a] : [b, a])); }
  return out;
}
const u8Z = k => { const q = u8Kpi(k), t = u8Stat(k); return q && q.v !== null && q.v !== undefined && t.n > 24 && t.sd > Math.abs(t.avg) * 0.0005 ? (q.v - t.avg) / t.sd : null; };

function u8Render() {
  const box = $('u8Body'); if (!box) return;
  const ae = document.activeElement;
  if (ae && ae.dataset && ae.dataset.u8ref !== undefined && box.contains(ae)) return u8Stamp();   // typing a reference value: no redraw
  const back = '<div class="chips" style="margin-bottom:8px"><button class="chip" data-u8="back">‹ Connect</button></div>', d = U8.data;
  if (!u8Can() || !d) { box.dataset.k = ''; box.innerHTML = back + (!u8Can() ? u8AccessHtml() : U8.err ? `<div class="alert err"><span>⚠</span><span>${esc(U8.err)}</span></div>` : '<div class="sk" style="height:230px;border-radius:16px;margin-bottom:12px"></div><div class="sk" style="height:200px"></div>'); return; }
  if (box.dataset.k !== U8.view) {                                  // the frame of the view: only when it is opened
    box.dataset.k = U8.view; Object.keys(U8_HTML).forEach(k => delete U8_HTML[k]);
    const body = {over: '<div id="u8Now"></div><div id="u8Groups"></div><div id="u8Mini"></div>', trend: '<div id="u8Pick"></div><div id="u8Tr"></div><div id="u8Ana"></div>', perf: '<div id="u8Perf"></div>',
      sys: `<div class="u8cats" id="u8Cats">${d.cats.map(c => `<button class="chip ${c.key === U8.cat && !U8.q ? 'on' : ''}" data-u8cat="${c.key}">${U8_ICON[c.key] || ''} ${esc(U8_SHORT[c.key] || c.title)} <span class="muted" style="font-size:10.5px">${c.rows.length}</span></button>`).join('')}</div>
        <input class="search" id="u8Q" type="search" placeholder="Search all ${d.count || ''} parameters (e.g. bearing, mill C, silica)" value="${esc(U8.q)}" style="margin:0 0 10px"><div id="u8List"></div>`}[U8.view];
    box.innerHTML = back + `<div id="u8Hero"></div><div class="seg" style="grid-template-columns:repeat(4,1fr);margin-bottom:12px">${[['over', 'Overview'], ['trend', 'Analysis'], ['sys', 'Systems'], ['perf', 'Losses']].map(([k, l]) => `<button class="${U8.view === k ? 'on' : ''}" data-u8view="${k}">${l}</button>`).join('')}</div>` + body;
  }
  const kv = k => (u8Kpi(k) || {}).v;
  u8Set('u8Hero', `<div class="u8hero"><div class="row"><h2>WTPS Unit 8 <span class="sub">· 800 MW</span></h2><button data-u8="live">${U8.live ? '● Live' : 'Live off'}</button><button data-u8="ref" aria-label="Read now">↻</button></div>
    <div class="sub" id="u8Stamp" style="margin-top:2px"></div>${U8.err ? `<div style="background:rgba(220,38,38,.3);border-radius:8px;padding:6px 8px;margin-top:6px;font-size:12px">⚠ ${esc(U8.err)}</div>` : ''}
    <div style="display:flex;gap:10px;align-items:center;margin-top:6px;flex-wrap:wrap;justify-content:center"><div style="flex:none">${u8Gauge(kv('load'))}</div><div class="hs" style="flex:1;min-width:190px">${[['Heat rate', d.perf && d.perf.unit ? fmt(d.perf.unit.hr, 0) : u8F(kv('hr'), 'hr'), 'kcal/kWh'], ['Boiler eff.', d.perf && d.perf.boiler ? fmt(d.perf.boiler.eff, 2) : '—', '%'], ['Loss now', d.perf && d.perf.ok ? '₹' + fmt(d.perf.total_lakh, 2) : '—', 'lakh/day'], ['MS temp.', u8F(kv('ms_t'), 'ms_t'), '°C'], ['Coal', u8F(kv('coal'), 'coal'), 't/h'], ['Sp. coal', u8F(kv('spc'), 'spc'), 'kg/kWh']].map(x => `<div><span>${x[0]}</span><b>${x[1]}</b> ${x[2]}</div>`).join('')}</div></div></div>`);
  u8Stamp();
  if (U8.view === 'over') u8Over(d); else if (U8.view === 'trend') u8Analysis(); else if (U8.view === 'sys') u8List(); else u8Set('u8Perf', u8PerfHtml(d.perf));
}
/** Overview: what needs a look, what is moving, every headline figure by plant area. */
function u8Over(d) {
  const ck = d.perf && d.perf.checks ? d.perf.checks.filter(x => x.st !== 'ok').sort((a, b) => (a.st === 'alert' ? 0 : 1) - (b.st === 'alert' ? 0 : 1)) : [], odd = U8_TILES.map(k => ({k, z: u8Z(k)})).filter(x => x.z !== null && Math.abs(x.z) >= 2.5).sort((a, b) => Math.abs(b.z) - Math.abs(a.z)).slice(0, 6);
  const top = d.perf && d.perf.ok ? d.perf.losses.filter(x => x.kcal > 0.5).slice().sort((a, b) => b.kcal - a.kcal).slice(0, 3) : [];
  u8Set('u8Now', `<div class="card"><h2>Needs a look <span class="more muted" style="font-weight:500;font-size:11.5px">${ck.length + odd.length ? ck.length + odd.length + ' points' : ''}</span></h2>
    ${ck.slice(0, 8).map(x => { const [c, l] = u8St(x.st); return `<div class="u8r" style="align-items:flex-start"><span style="flex:none;margin-top:4px;width:9px;height:9px;border-radius:50%;background:${c}" title="${l}"></span><div class="n"><b>${esc(x.what)}</b><div class="muted" style="font-size:11px">${esc([x.area, x.tip].filter(Boolean).join(' · '))}</div></div><div class="x" style="color:${c}">${esc(typeof x.v === 'number' ? fmt(x.v, Math.abs(x.v) >= 100 ? 0 : 2) : x.v)}</div><div class="un">${esc(x.u)}</div></div>`; }).join('')}
    ${odd.map(x => { const q = u8Kpi(x.k), t = u8Stat(x.k); return `<button class="u8r u8b" data-u8kpi="${x.k}"><span style="flex:none;width:9px;height:9px;border-radius:50%;background:#7c3aed"></span><div class="n"><b>${esc(q.label)}</b> unusually ${x.z > 0 ? 'high' : 'low'}<div class="muted" style="font-size:11px">24 h average ${u8F(t.avg, x.k)}, usual band ${u8F(t.avg - 2 * t.sd, x.k)} – ${u8F(t.avg + 2 * t.sd, x.k)}</div></div><div class="x">${u8F(q.v, x.k)}</div><div class="un">${esc(q.u)}</div></button>`; }).join('')}
    ${ck.length + odd.length ? '' : '<div class="empty">Every check is in order and no figure is away from its last 24 hours.</div>'}</div>
    ${top.length ? `<div class="card"><h2>Largest losses now</h2>${vzBars(top.map(x => ({k: x.label, v: x.kcal, label: fmt(x.kcal, 1) + ' kcal/kWh', note: '₹' + fmt(x.lakh, 2) + ' lakh/day · ' + esc(x.fix), c: '#7c3aed'})))}<div style="margin-top:6px"><button class="chip" data-u8view="perf">All losses ›</button></div></div>` : ''}`);
  const tile = k => { const q = u8Kpi(k); if (!q) return ''; const t = u8Stat(k), dv = t.ago && q.v !== null ? q.v - t.ago[1] : null, flat = dv === null || Math.abs(dv) < Math.max(Math.abs(q.v) * 0.002, 1e-3);
    return `<button class="u8t" data-u8kpi="${k}"><div class="l">${esc(q.label)}</div><div class="v">${u8F(q.v, k)} <span class="u">${esc(q.u)}</span></div><span class="d muted">${dv === null ? '' : flat ? '→ steady' : (dv > 0 ? '▲ ' : '▼ ') + u8F(Math.abs(dv), k) + ' in 1 h'}</span>${t.spark}</button>`; };
  u8Set('u8Groups', U8_GROUPS.map(([t, ks]) => `<div class="u8g">${esc(t)}</div><div class="u8tiles">${ks.map(tile).join('')}</div>`).join(''));
  const t = u8Stat('load');
  u8Set('u8Mini', `<div class="card"><h2>Load, last 24 h <span class="more muted" style="font-weight:500;font-size:11.5px">MW</span></h2>${u8Multi(['load'], 24)}${t.n ? `<div class="vals num" style="font-size:12px">Average <b>${fmt(t.avg, 0)}</b> · low <b>${fmt(t.min, 0)}</b> · high <b>${fmt(t.max, 0)}</b> MW · about <b>${fmt(t.avg * 24 / 1000, 2)}</b> MU a day at this average · load factor <b>${fmt(t.avg / 8, 1)}%</b></div>` : ''}</div>`);
}
/** Up to three figures on one time axis, each on its own scale; one read-out line instead of a target per point. */
function u8Multi(keys, hours) {
  const W = 340, H = 200, L = 8, R = 8, T = 12, B = 22, t1 = Date.now(), t0 = t1 - hours * 3600e3, S = keys.map((k, i) => ({k, c: U8_COL[i], pts: u8Thin(u8Stat(k, hours).pts, 240)})).filter(x => x.pts.length > 1);
  if (!S.length) return `<div class="empty" style="padding:28px 8px">${U8.trBusy[hours] ? 'Reading the trend…' : 'The trend fills in as the readings are logged (every 5 minutes, kept 32 days).'}</div>`;
  const x = t => L + (t - t0) / (t1 - t0) * (W - L - R), gap = Math.max(20 * 6e4, hours * 3600e3 / 100);
  const draw = s => { let lo = Infinity, hi = -Infinity; s.pts.forEach(p => { lo = Math.min(lo, p[1]); hi = Math.max(hi, p[1]); }); const pad = (hi - lo || Math.abs(hi) * .02 || 1) * .1; lo -= pad; hi += pad; s.lo = lo; s.hi = hi; const y = v => T + (hi - v) / (hi - lo) * (H - T - B);
    return `<path d="${s.pts.map((p, i) => (i && p[0] - s.pts[i - 1][0] <= gap ? 'L' : 'M') + x(p[0]).toFixed(1) + ',' + y(p[1]).toFixed(1)).join('')}" fill="none" stroke="${s.c}" stroke-width="1.8" stroke-linejoin="round"/>`; };
  const p = S.map(draw).join(''), n = 5, lab = t => (hours <= 24 ? u8Hm(t) : u8Day(t));
  return `<div class="u8read num" data-hint="Touch the chart to read it">Touch the chart to read it</div><svg class="u8multi" data-h="${hours}" data-k="${keys.join(',')}" viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Trend of ${esc(keys.join(', '))}">
    ${[0, 1, 2, 3].map(i => `<line class="grid" x1="${L}" x2="${W - R}" y1="${T + i * (H - T - B) / 3}" y2="${T + i * (H - T - B) / 3}"/>`).join('')}${Array.from({length: n}, (_, i) => { const t = t0 + (t1 - t0) * i / (n - 1); return `<text class="ax" x="${x(t)}" y="${H - 6}" text-anchor="${i ? i === n - 1 ? 'end' : 'middle' : 'start'}">${lab(t)}</text>`; }).join('')}${p}<line class="u8x" x1="0" x2="0" y1="${T}" y2="${H - B}" stroke="var(--muted)" opacity="0"/></svg>
    <div class="vals" style="font-size:11.5px;display:flex;gap:10px;flex-wrap:wrap">${S.map(s => { const q = u8Kpi(s.k) || {}; return `<span><i style="display:inline-block;width:10px;height:3px;background:${s.c};margin-right:4px;vertical-align:3px"></i>${esc(q.label || s.k)} <b class="num">${u8F(s.lo, s.k)} – ${u8F(s.hi, s.k)}</b> ${esc(q.u || '')}</span>`; }).join('')}</div>`;
}
/** Analysis: compare figures, their statistics, how they move together, and how each behaves across the load range. */
function u8Analysis() {
  const all = U8.data.kpis.filter(q => q.v !== null && q.v !== undefined), h = U8.hours, sel = U8.cmp = U8.cmp.filter(k => u8Kpi(k)).slice(0, 3), T = k => u8Stat(k, h);
  u8Set('u8Pick', `<div class="card"><h2>Compare <span class="more muted" style="font-weight:500;font-size:11.5px">up to three</span></h2><div class="u8cats">${U8_RANGES.map(([x, l]) => `<button class="chip ${h === x ? 'on' : ''}" data-u8h="${x}">${l}</button>`).join('')}</div>
    <div class="u8wrap">${all.map(q => { const i = sel.indexOf(q.k); return `<button class="chip" data-u8cmp="${q.k}" style="${i >= 0 ? `background:${U8_COL[i]};border-color:${U8_COL[i]};color:#fff` : ''}">${esc(q.label)}</button>`; }).join('')}</div></div>`);
  u8Set('u8Tr', `<div class="card">${u8Multi(sel.length ? sel : ['load'], h)}</div>`);
  const at = k => { const m = new Map(); T(k).pts.forEach(p => m.set(p[0], p[1])); return m; }, A = sel.map(at);
  const corr = (a, b) => { const xs = [], ys = []; a.forEach((v, t) => { if (b.has(t)) { xs.push(v); ys.push(b.get(t)); } }); const n = xs.length; if (n < 20) return null; const mx = xs.reduce((s, v) => s + v, 0) / n, my = ys.reduce((s, v) => s + v, 0) / n; let c = 0, p = 0, q = 0; xs.forEach((v, i) => { c += (v - mx) * (ys[i] - my); p += (v - mx) ** 2; q += (ys[i] - my) ** 2; }); return p && q ? c / Math.sqrt(p * q) : null; };
  const pairs = []; sel.forEach((k, i) => sel.slice(i + 1).forEach((m, j) => { const r = corr(A[i], A[i + 1 + j]); if (r !== null) pairs.push([k, m, r]); }));
  const load = at('load'), bands = [[0, 320, 'below 320'], [320, 440, '320–440'], [440, 560, '440–560'], [560, 680, '560–680'], [680, 780, '680–780'], [780, 9999, 'above 780']], ys = sel.filter(k => k !== 'load').slice(0, 2).concat(sel.includes('uhr') || !u8Kpi('uhr') ? [] : ['uhr']).slice(0, 2);
  const tab = bands.map(([a, b, l]) => { const r = ys.map(k => { const v = T(k).pts.filter(p => { const m = load.get(p[0]); return m >= a && m < b && m > 50; }).map(p => p[1]); return v.length > 5 ? [v.reduce((s, x) => s + x, 0) / v.length, v.length] : null; }); return r.some(Boolean) ? `<tr><td>${l} MW</td>${r.map((x, i) => `<td>${x ? u8F(x[0], ys[i]) : '—'}</td>`).join('')}<td class="off">${fmt(Math.max(...r.map(x => (x ? x[1] : 0))) * 5 / 60, 1)} h</td></tr>` : ''; }).join('');
  u8Set('u8Ana', `<div class="card"><h2>Statistics</h2><div style="overflow-x:auto"><table class="u8m"><tr><th></th><th>Now</th><th>Average</th><th>Low</th><th>High</th><th>Spread ±</th></tr>${sel.map(k => { const q = u8Kpi(k), t = T(k); return `<tr><td>${esc(q.label)} <span class="muted">${esc(q.u)}</span></td><td><b>${u8F(q.v, k)}</b></td><td>${u8F(t.avg, k)}</td><td>${u8F(t.min, k)}</td><td>${u8F(t.max, k)}</td><td>${u8F(t.sd, k)}</td></tr>`; }).join('')}</table></div>
    ${pairs.map(([a, b, r]) => `<div class="vals" style="font-size:12px;margin-top:6px">${esc(u8Kpi(a).label)} and ${esc(u8Kpi(b).label)}: ${Math.abs(r) > .8 ? 'move closely together' : Math.abs(r) > .5 ? 'move together' : Math.abs(r) > .25 ? 'are weakly related' : 'are not related'}${Math.abs(r) > .25 && r < 0 ? ' (opposite ways)' : ''}, correlation <b>${fmt(r, 2)}</b>.</div>`).join('')}</div>
    ${tab && ys.length ? `<div class="card"><h2>By load band</h2><div style="overflow-x:auto"><table class="u8m"><tr><th>Load</th>${ys.map(k => `<th>${esc((u8Kpi(k) || {}).label || k)}</th>`).join('')}<th>Time</th></tr>${tab}</table></div><div class="note-src">Average of each figure while the unit ran in that band, over the chosen period.</div></div>` : ''}`);
}
{ const mv = e => { const s = e.target.closest && e.target.closest('.u8multi'); if (!s) return; const r = s.getBoundingClientRect(), h = +s.dataset.h, cx = (e.touches ? e.touches[0].clientX : e.clientX) - r.left, X = Math.max(8, Math.min(332, cx / r.width * 340)), t1 = Date.now(), t = t1 - h * 3600e3 + (X - 8) / 324 * h * 3600e3; let tm = null;
    const txt = s.dataset.k.split(',').map((k, i) => { let b = null; u8Stat(k, h).pts.forEach(p => { if (!b || Math.abs(p[0] - t) < Math.abs(b[0] - t)) b = p; }); if (!b || Math.abs(b[0] - t) > h * 3600e3 / 20) return ''; tm = tm || b[0]; return `<span style="color:${U8_COL[i]}">${esc((u8Kpi(k) || {}).label || k)}</span> <b>${u8F(b[1], k)}</b>`; }).filter(Boolean).join(' · ');
    const l = s.querySelector('.u8x'); l.setAttribute('x1', X); l.setAttribute('x2', X); l.setAttribute('opacity', '.6'); const o = s.previousElementSibling; if (o) o.innerHTML = txt ? `${u8Day(tm)} ${u8Hm(tm)} · ${txt}` : o.dataset.hint; };
  ['mousemove', 'touchstart', 'touchmove'].forEach(n => document.addEventListener(n, mv, {passive: true})); }

// ---------------------------------------------------------------- performance & losses

const U8_PERF_TILES = ['uhr', 'beff', 'hr', 'eff', 'loss', 'spc', 'vac', 'aph', 'o2'];
const U8_BLOSS = {dry_gas: ['Dry flue gas', '#7c3aed'], h2_moist: ['Moisture from H₂', '#0ea5e9'], fuel_moist: ['Coal moisture', '#14b8a6'], air_moist: ['Air moisture', '#94a3b8'],
  co: ['CO (incomplete)', '#f43f5e'], unburnt: ['Unburnt carbon', '#f59e0b'], radiation: ['Radiation', '#a3a3a3'], other: ['Other', '#d4d4d8']};
const u8St = st => ({ok: ['#16a34a', 'OK'], watch: ['#d97706', 'Watch'], alert: ['#dc2626', 'Alert']}[st] || ['#64748b', st]);
/** Big figure with the design value under it and the difference coloured (worse = red). */
const u8Big = (label, v, ref, unit, dec, worseIfHigher) => {
  const dv = v !== null && ref !== null && v !== undefined && ref !== undefined ? v - ref : null, bad = dv !== null && (worseIfHigher ? dv > 0 : dv < 0);
  return `<div style="border:1px solid var(--line);border-radius:12px;padding:8px 10px"><div class="muted" style="font-size:11px">${esc(label)}</div>
    <div style="font-size:20px;font-weight:800;font-variant-numeric:tabular-nums">${v === null || v === undefined ? '—' : fmt(v, dec)} <span class="muted" style="font-size:11px;font-weight:500">${unit}</span></div>
    ${ref !== null && ref !== undefined ? `<div style="font-size:11px" class="num">design ${fmt(ref, dec)}${dv !== null ? ` · <b style="color:${bad ? '#dc2626' : '#16a34a'}">${dv > 0 ? '+' : ''}${fmt(dv, dec)}</b>` : ''}</div>` : ''}</div>`;
};

function u8PerfHtml(p) {
  if (!p) return '<div class="card"><div class="empty">The performance is worked out once the GSECL Connect script has been updated.</div></div>';
  if (!p.ok) return `<div class="card"><div class="empty">${esc(p.note || 'Not available.')}</div></div>` + u8RefHtml();
  const b = p.boiler, t = p.turbine, u = p.unit, c = p.condenser, h = p.heaters;
  const pos = p.losses.filter(x => x.kcal > 0.05), neg = p.losses.filter(x => x.kcal < -0.05), hi = Math.max(1, ...pos.map(x => x.kcal));
  let s = `<div class="card"><h2>Heat rate & efficiency <span class="muted" style="font-weight:500;font-size:11.5px">at ${fmt(p.load, 0)} MW</span></h2>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
      ${u ? u8Big('Unit heat rate (gross)', u.hr, u.hr_ref, 'kcal/kWh', 0, true) : ''}${u ? u8Big('Unit efficiency (gross)', u.eff, u.eff_ref, '%', 2, false) : ''}
      ${b ? u8Big('Boiler efficiency', b.eff, b.eff_ref, '%', 2, false) : ''}${u8Big('Turbine heat rate', t.hr, t.hr_ref, 'kcal/kWh', 0, true)}</div>
    ${u ? `<div class="vals" style="font-size:12px;margin-top:8px">From the coal flow (${fmt(u8Kpi('coal')?.v, 1)} t/h at the set GCV) the unit heat rate would be <b>${fmt(u.direct, 0)}</b> kcal/kWh; the two agree when the as-fired GCV is about <b>${fmt(u.implied_gcv, 0)}</b> kcal/kg.</div>` : ''}</div>`;
  // where the heat rate goes: the controllable losses, ranked
  s += `<div class="card"><h2>Where the losses are <span class="muted" style="font-weight:500;font-size:11.5px">against design</span></h2>
    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-bottom:10px;text-align:center">
      <div style="background:#fee2e2;color:#991b1b;border-radius:10px;padding:6px"><div style="font-size:10.5px">Heat rate lost</div><b style="font-size:17px">${fmt(p.total_loss, 0)}</b><div style="font-size:10px">kcal/kWh</div></div>
      <div style="background:#fef3c7;color:#92400e;border-radius:10px;padding:6px"><div style="font-size:10.5px">Extra coal</div><b style="font-size:17px">${fmt(p.total_coal_t, 0)}</b><div style="font-size:10px">t/day at this load</div></div>
      <div style="background:#ede9fe;color:#5b21b6;border-radius:10px;padding:6px"><div style="font-size:10.5px">Cost</div><b style="font-size:17px">₹${fmt(p.total_lakh, 2)}</b><div style="font-size:10px">lakh/day</div></div></div>
    ${pos.map(x => `<details class="u8loss" style="border-bottom:1px solid var(--line);padding:6px 0"><summary style="list-style:none;cursor:pointer">
        <div style="display:flex;justify-content:space-between;gap:8px;font-size:12.5px"><b>${esc(x.label)}</b><span class="num"><b>${fmt(x.kcal, 1)}</b> kcal/kWh</span></div>
        <div style="height:7px;border-radius:4px;background:var(--line);margin:4px 0 2px;overflow:hidden"><i style="display:block;height:100%;width:${(x.kcal / hi * 100).toFixed(0)}%;background:${x.kcal / hi > 0.5 ? '#dc2626' : x.kcal / hi > 0.2 ? '#f59e0b' : '#7c3aed'}"></i></div>
        <div class="muted num" style="font-size:11px">${fmt(x.coal_t, 1)} t coal/day · ₹${fmt(x.lakh, 2)} lakh/day · tap for why</div></summary>
      <div style="font-size:12px;margin:6px 0 2px"><b>Why:</b> ${esc(x.why)}<br><b>What to check:</b> ${esc(x.fix)}</div></details>`).join('') || '<div class="empty">No loss against the design values.</div>'}
    ${neg.length ? `<div class="note-src" style="margin-top:8px">Better than design: ${neg.map(x => `${esc(x.label)} ${fmt(-x.kcal, 1)} kcal/kWh`).join(' · ')}</div>` : ''}</div>`;
  // boiler: the loss breakdown
  if (b) {
    const tot = b.losses.reduce((t2, x) => t2 + x.v, 0);
    s += `<div class="card"><h2>Boiler · ${fmt(b.eff, 2)} % <span class="muted" style="font-weight:500;font-size:11.5px">loss method</span></h2>
      <div style="display:flex;height:16px;border-radius:8px;overflow:hidden;margin:2px 0 8px">${b.losses.map(x => `<i title="${esc(U8_BLOSS[x.k][0])}" style="width:${(x.v / tot * 100).toFixed(1)}%;background:${U8_BLOSS[x.k][1]}"></i>`).join('')}</div>
      ${b.losses.map(x => `<div class="u8r"><div class="n"><i style="display:inline-block;width:9px;height:9px;border-radius:2px;margin-right:6px;background:${U8_BLOSS[x.k][1]}"></i>${esc(U8_BLOSS[x.k][0])}</div><div class="x">${fmt(x.v, 2)}</div><div class="un">%</div></div>`).join('')}
      <div class="vals" style="font-size:12px;margin-top:6px">Flue gas at APH outlet <b>${fmt(b.gas_t, 1)} °C</b> · O₂ at ECO outlet <b>${fmt(b.o2, 2)} %</b> (excess air ${fmt(b.excess_air, 1)} %)${b.co !== null ? ` · CO <b>${fmt(b.co, 0)} ppm</b>` : ''}. Moisture losses depend on the coal and are not controllable; dry flue gas, CO and unburnt carbon are.</div></div>`;
  }
  // condenser and feed heaters
  if (c) s += `<div class="card"><h2>Condenser · ${fmt(c.p_mbar, 0)} mbar <span class="muted" style="font-weight:500;font-size:11.5px">expected ${fmt(c.p_exp_mbar, 0)}</span></h2>
    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px">${[['CW inlet', c.cw_in, '°C'], ['CW outlet', c.cw_out, '°C'], ['Saturation', c.t_sat, '°C'], ['CW rise', c.rise, '°C · exp. ' + fmt(c.rise_ref, 1)], ['TTD', c.ttd, '°C · design ' + fmt(c.ttd_ref, 1)], ['Back pressure', c.p_mbar, 'mbar']]
      .map(([l, v, un]) => `<div style="border:1px solid var(--line);border-radius:10px;padding:6px 8px"><div class="muted" style="font-size:10.5px">${l}</div><b class="num">${fmt(v, 1)}</b> <span class="muted" style="font-size:10px">${un}</span></div>`).join('')}</div>
    ${c.dev_mbar > 0 ? `<div class="vals" style="font-size:12px;margin-top:8px">${fmt(c.dev_mbar, 0)} mbar above expected: <b>${fmt(c.dev_flow_mbar, 0)}</b> from CW flow (temperature rise) and <b>${fmt(c.dev_ttd_mbar, 0)}</b> from TTD (tube fouling, air ingress).</div>` : ''}</div>`;
  if (h) s += `<div class="card"><h2>HP heaters · final FW ${fmt(h.final, 1)} °C <span class="muted" style="font-weight:500;font-size:11.5px">design ${fmt(h.final_ref, 1)}</span></h2>
    <table class="u8m"><tr><th>Temperature rise °C</th><th>HPH-6</th><th>HPH-7</th><th>HPH-8</th><th>6 DESH</th></tr>
    ${h.sides.map(x => `<tr><td>${x.side} side</td>${['hph6', 'hph7', 'hph8', 'desh'].map(k => `<td style="${x[k] !== null && x[k] < 3 ? 'color:#dc2626;font-weight:700' : ''}">${fmt(x[k], 1)}</td>`).join('')}</tr>`).join('')}</table>
    <div class="note-src">A rise near zero means the heater is bypassed or its extraction is closed.</div></div>`;
  // health checks
  const areas = [...new Set(p.checks.map(x => x.area))], order = {alert: 0, watch: 1, ok: 2};
  s += `<div class="card"><h2>Health checks</h2>${areas.map(a => `<div style="font-weight:700;font-size:12px;margin:8px 0 2px;color:var(--muted)">${esc(a)}</div>` +
    p.checks.filter(x => x.area === a).sort((x, y) => order[x.st] - order[y.st]).map(x => { const [col, lab] = u8St(x.st);
      return `<div class="u8r" style="align-items:flex-start"><span style="flex:none;margin-top:3px;width:9px;height:9px;border-radius:50%;background:${col}" title="${lab}"></span><div class="n">${esc(x.what)}${x.tip && x.st !== 'ok' ? `<div class="muted" style="font-size:11px">${esc(x.tip)}</div>` : ''}</div>
        <div class="x" style="color:${col}">${esc(typeof x.v === 'number' ? fmt(x.v, Math.abs(x.v) >= 100 ? 0 : 2) : x.v)}</div><div class="un">${esc(x.u)}${x.lim ? `<div style="font-size:10px">${esc(x.lim)}</div>` : ''}</div></div>`; }).join('')).join('')}</div>`;
  return s + u8RefHtml() + `<div class="note-src" style="margin:0 4px 14px">Worked out every 15 s from the unit's online readings, the coal analysis and the design values below (set by an administrator). Indicative: for a guarantee test use calibrated instruments and the lab's coal and ash analysis. Auxiliary power is not on the unit's page, so the heat rate is gross.</div>`;
}

/** The reference values (design data, coal analysis, cost); administrators can change them. */
function u8RefHtml() {
  const r = U8.ref;
  if (!r) { if (!U8.refBusy) { U8.refBusy = true; conCall('wtps_u8_ref', {}).then(x => { U8.refBusy = false; if (x.ok) { U8.ref = x.data; if (u8Open() && U8.view === 'perf') u8Render(); } }); } return ''; }
  const keys = Object.keys(r.labels);
  return `<details class="card" id="u8Ref" ${U8.refOpen ? 'open' : ''}><summary style="cursor:pointer;font-weight:700">Design values, coal analysis &amp; cost <span class="muted" style="font-weight:500;font-size:11.5px">${r.can_edit ? '· administrators can change' : ''}</span></summary>
    ${U8.refMsg ? `<div class="alert ${U8.refErr ? 'err' : ''}" style="margin:8px 0 0"><span>${U8.refErr ? '⚠' : '✓'}</span><span>${esc(U8.refMsg)}</span></div>` : ''}
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:4px 10px;margin-top:8px">${keys.map(k => `<label style="font-size:11px;color:var(--muted)">${esc(r.labels[k])}
      ${r.can_edit ? `<input class="search" data-u8ref="${k}" type="number" step="any" inputmode="decimal" value="${esc(r.ref[k])}" style="margin:2px 0 0;padding:6px 8px">` : `<div style="color:var(--text);font-weight:600;font-size:13px">${esc(r.ref[k])}</div>`}
      ${r.ref[k] !== r.def[k] ? `<span style="font-size:10px">default ${esc(r.def[k])}</span>` : ''}</label>`).join('')}</div>
    ${r.can_edit ? `<div style="display:flex;gap:8px;margin-top:10px"><button class="btn" data-u8="refsave" style="margin:0;background:var(--accent);color:#fff;border-color:var(--accent)">${U8.refBusy ? 'Saving…' : 'Save'}</button><button class="btn" data-u8="refdef" style="margin:0">Back to defaults</button></div>` : ''}
    <div class="note-src">The defaults are typical of a BHEL 800 MW supercritical unit and Indian coal: set them from the unit's design heat balance and the day's coal analysis.</div></details>`;
}
async function u8RefSave(defaults) {
  const set = {};
  document.querySelectorAll('[data-u8ref]').forEach(i => { set[i.dataset.u8ref] = defaults ? '' : i.value; });
  U8.refBusy = true; U8.refOpen = true; u8Render();
  const x = await conCall('wtps_u8_ref', {set});
  U8.refBusy = false;
  if (x.ok) { U8.ref = x.data; U8.refMsg = defaults ? 'Back to the default values.' : 'Saved. The performance is worked out again with these values.'; U8.refErr = false; u8Load(); }
  else { U8.refMsg = x.error; U8.refErr = true; }
  u8Render();
}

/** The parameters of the chosen plant area (mills and turbine bearings as tables), or every match of the search. */
function u8List() {
  const el = $('u8List'); if (!el || !U8.data) return;
  const q = U8.q.trim().toLowerCase();
  if (q) {
    const hit = u8Rows().filter(r => (r.d + ' ' + r.ct + ' ' + r.u).toLowerCase().includes(q)).slice(0, 150);
    el.innerHTML = `<div class="card"><h2>${hit.length} match${hit.length === 1 ? '' : 'es'}</h2>${hit.length ? u8Plain(hit, true) : '<div class="empty">No parameter has that name.</div>'}</div>`;
    return;
  }
  const c = U8.data.cats.find(x => x.key === U8.cat) || U8.data.cats[0];
  el.innerHTML = `<div class="card"><h2>${U8_ICON[c.key] || ''} ${esc(c.title)}</h2>${c.key === 'mills' ? u8Mills(c.rows) : c.key === 'brg' ? u8Bearings(c.rows) : u8Plain(c.rows, false, c.key === 'metal')}</div>`;
}
/** Name, value, unit; metal temperatures with a bar against the hottest. */
function u8Plain(rows, where, bars) {
  const hi = bars ? Math.max(...rows.filter(r => !r.bad).map(r => r.v), 1) : 0;
  return rows.map(r => `<div class="u8r"><div class="n">${esc(r.d)}${where ? `<div class="muted" style="font-size:10.5px">${esc(r.ct)}</div>` : ''}</div>
    ${bars && !r.bad ? `<div class="b"><i style="width:${Math.max(2, r.v / hi * 100).toFixed(0)}%;${r.v / hi > 0.97 ? 'background:#f59e0b' : ''}"></i></div>` : ''}
    <div class="x"${r.c ? ` style="color:${esc(r.c)}"` : ''}>${u8Val(r)}</div><div class="un">${esc(r.u)}</div></div>`).join('');
}
/** Coal mills A–H side by side: feed, current, outlet temperature, PA flow, classifier, bearings, winding. */
const U8_MILL_ROWS = [[/FEED RATE/, 'Feed rate', 't/h'], [/MOTOR BKR/, 'Motor current', 'A'], [/O\/L TEMP/, 'Outlet temp.', '°C'], [/PA I\/L FLOW/, 'PA flow', 't/h'],
  [/CLSFR/, 'Classifier speed', 'rpm'], [/THRUST PAD/, 'Thrust pad brg', '°C'], [/I\/P SHAFT/, 'I/P shaft brg', '°C'], [/GEAR BOX/, 'Gearbox', '°C'], [/MTR BRG/, 'Motor brg NDE', '°C'], [/WNDG/, 'Winding', '°C']];
function u8Mills(rows) {
  const L = 'ABCDEFGH'.split(''), cell = {}, used = new Set();
  rows.forEach((r, i) => { const m = /(?:MILL[- ]?|PULV |C\/M ")([A-H])\b/i.exec(r.d), t = U8_MILL_ROWS.findIndex(x => x[0].test(r.d.toUpperCase())); if (m && t >= 0) { cell[t + m[1].toUpperCase()] = r; used.add(i); } });
  const run = L.map(l => { const f = cell['0' + l]; return !!(f && !f.bad && f.v > 5); }), rest = rows.filter((r, i) => !used.has(i));
  return `<div class="note-src" style="margin:0 0 6px">${run.filter(Boolean).length} of 8 mills running (feed above 5 t/h) · total feed ${fmt(rows.filter(r => /FEED RATE/i.test(r.d) && !r.bad).reduce((t, r) => t + Math.max(0, r.v), 0), 1)} t/h</div>
    <div style="overflow-x:auto"><table class="u8m"><tr><th>Mill</th>${L.map((l, i) => `<th style="${run[i] ? 'color:#16a34a' : ''}">${l}${run[i] ? ' ●' : ''}</th>`).join('')}</tr>
    ${U8_MILL_ROWS.map((x, t) => `<tr><td>${esc(x[1])} <span class="muted" style="font-size:10px">${x[2]}</span></td>${L.map((l, i) => { const r = cell[t + l]; return `<td class="${run[i] ? '' : 'off'}">${r ? u8Val(r) : ''}</td>`; }).join('')}</tr>`).join('')}</table></div>
    ${rest.length ? `<div style="margin-top:8px">${u8Plain(rest)}</div>` : ''}`;
}
/** Turbine-generator bearings 1–8: metal temperatures, drain oil, casing and shaft vibration. */
const U8_BRG_ROWS = [[/MTL TMP TOP/, 'Metal temp. top', '°C'], [/MTL TMP BTM/, 'Metal temp. bottom', '°C'], [/DRAIN OIL/, 'Drain oil temp.', '°C'], [/CSG ABS VIB/, 'Casing vibration', 'mm/s'], [/REL SFT VIB/, 'Shaft vibration', 'µm']];
function u8Bearings(rows) {
  const cell = {}, used = new Set();
  rows.forEach((r, i) => { const m = /BRG-(\d)/i.exec(r.d), t = U8_BRG_ROWS.findIndex(x => x[0].test(r.d.toUpperCase())); if (m && t >= 0 && !/THR PAD/i.test(r.d)) { cell[t + '_' + m[1]] = r; used.add(i); } });
  const N = [1, 2, 3, 4, 5, 6, 7, 8], rest = rows.filter((r, i) => !used.has(i));
  return `<div class="note-src" style="margin:0 0 6px">Bearings 1–5 steam turbine, 6–7 generator, 8 exciter.</div><div style="overflow-x:auto"><table class="u8m"><tr><th>Bearing</th>${N.map(n => `<th>${n}</th>`).join('')}</tr>
    ${U8_BRG_ROWS.map((x, t) => `<tr><td>${esc(x[1])} <span class="muted" style="font-size:10px">${x[2]}</span></td>${N.map(n => { const r = cell[t + '_' + n]; return `<td>${r ? u8Val(r) : ''}</td>`; }).join('')}</tr>`).join('')}</table></div>
    ${rest.length ? `<div style="margin-top:8px">${u8Plain(rest)}</div>` : ''}`;
}

/** Without the permission: what the page is, and the request to the super administrator. */
function u8AccessHtml() {
  const a = U8.acc;
  if (!a) { if (!U8.accBusy) setTimeout(() => u8Access(false), 0); return '<div class="card"><div class="sk" style="height:120px"></div></div>'; }
  const intro = `<div class="card"><h2>⚡ WTPS Unit 8 · live plant parameters</h2><div class="vals" style="font-size:13px">Load, steam, coal mills, turbine bearings, generator, water chemistry and emissions of Wanakbori Unit 8 (800 MW), with trends. This page is given on approval by the super administrator.</div>`;
  if (a.status === 'pending') return intro + `<div class="alert" style="margin:10px 0 0"><span>🕓</span><span>Your request is waiting for the super administrator${a.at ? ' (asked ' + esc(String(a.at).slice(0, 16)) + ')' : ''}. You are told when it is decided.</span></div>
    <button class="btn" data-u8="chk" style="margin-top:10px">${U8.accBusy ? 'Checking…' : 'Check again'}</button></div>`;
  return intro + (a.status === 'rejected' ? `<div class="alert err" style="margin:10px 0 0"><span>✕</span><span>Your earlier request was not approved${a.note ? ': ' + esc(a.note) : ''}. You may ask again.</span></div>` : '')
    + (a.status === 'error' ? `<div class="alert err" style="margin:10px 0 0"><span>⚠</span><span>${esc(a.error)}</span></div>` : '')
    + `<label style="display:block;font-size:12px;color:var(--muted);margin-top:10px">Why you need it (optional)<input class="search" id="u8Reason" maxlength="150" value="${esc(U8.reason)}" placeholder="e.g. Unit 8 shift charge engineer" style="margin:4px 0 0"></label>
    <button class="btn" data-u8="ask" style="margin-top:10px;background:var(--accent);color:#fff;border-color:var(--accent)">${U8.accBusy ? 'Sending…' : 'Request access'}</button></div>`;
}

function u8Tick() {
  clearTimeout(U8.timer);
  if (!u8Open() || !u8Can()) return;
  U8.timer = setTimeout(() => { if (!u8Open()) return; if (U8.live) u8Load(); u8Trend(24); if (U8.hours !== 24) u8Trend(U8.hours); u8Tick(); }, U8.live ? 15000 : 300e3);
}
function u8Show() {
  u8Render(); if (!u8Can()) return;
  if (!U8.at || Date.now() - U8.at > 5000) u8Load();
  u8Trend(24); if (U8.hours !== 24) u8Trend(U8.hours);
  u8Tick();
}
const u8Keep = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* not kept */ } };

document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-u8],[data-u8cat],[data-u8kpi],[data-u8h],[data-u8view],[data-u8cmp]'); if (!b || !$('v-u8') || !$('v-u8').contains(b)) return;
  if (b.dataset.u8cmp) { const k = b.dataset.u8cmp; U8.cmp = U8.cmp.includes(k) ? U8.cmp.filter(x => x !== k) : U8.cmp.concat(k).slice(-3); u8Keep('u8cmp', JSON.stringify(U8.cmp)); return u8Render(); }
  if (b.dataset.u8view) { U8.view = b.dataset.u8view; u8Keep('u8view', U8.view); u8Render(); return window.scrollTo({top: 0}); }
  if (b.dataset.u8cat) { U8.cat = b.dataset.u8cat; U8.q = ''; const q = $('u8Q'); if (q) q.value = ''; document.querySelectorAll('#u8Cats .chip').forEach(c => c.classList.toggle('on', c.dataset.u8cat === U8.cat)); return u8List(); }
  if (b.dataset.u8kpi) { const k = b.dataset.u8kpi; U8.cmp = k === 'load' ? ['load'] : [k, 'load']; u8Keep('u8cmp', JSON.stringify(U8.cmp)); U8.view = 'trend'; u8Keep('u8view', 'trend'); u8Render(); return window.scrollTo({top: 0}); }
  if (b.dataset.u8h) { U8.hours = +b.dataset.u8h; u8Keep('u8hours', U8.hours); u8Render(); return u8Trend(U8.hours); }
  const a = b.dataset.u8;
  if (a === 'back') return show('connect');
  if (a === 'ref') { u8Load(); return u8Trend(U8.hours, true); }
  if (a === 'live') { U8.live = !U8.live; u8Keep('u8live', U8.live ? '1' : '0'); u8Render(); return u8Tick(); }
  if (a === 'ask') { U8.reason = ($('u8Reason') || {}).value || ''; return u8Access(true); }
  if (a === 'chk') return u8Access(false);
  if (a === 'refsave') return u8RefSave(false);
  if (a === 'refdef') return u8RefSave(true);
});
document.addEventListener('input', e => {
  if (e.target.id === 'u8Reason') { U8.reason = e.target.value; return; }
  if (e.target.id !== 'u8Q') return;
  U8.q = e.target.value;
  document.querySelectorAll('#u8Cats .chip').forEach(c => c.classList.toggle('on', !U8.q && c.dataset.u8cat === U8.cat));
  u8List();
});
document.addEventListener('toggle', e => { if (e.target && e.target.id === 'u8Ref') U8.refOpen = e.target.open; }, true);
document.addEventListener('visibilitychange', () => { if (u8Open()) u8Show(); else clearTimeout(U8.timer); });
