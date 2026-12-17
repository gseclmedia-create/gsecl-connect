// Generation › Hydro (dam levels and hydro generation) and Generation › Solar (GSECL solar sites, daily entry), and the
// solar-only screen of an outside solar-entry sign-in (role "solar": the service allows it nothing but solar entry).
// Dam levels: the phones read the daily report of the Water Resources Department (wrd-dam.gujarat.gov.in, one PDF
// a day) with the bundled pdf.js and send the levels to the service once for everybody (dam_put).
// Uses $, esc, fmt, csvBtn, niceTicks, show() (app-main-2.js), conCall / conSaved / hasConnect (connect.js),
// appCan (coalstock.js), httpGetBytes / loadPdfJs (logic.js).

const HS = {
  hy: null, hyBusy: false, hyErr: '', hyAt: 0, hyDate: '', hyDam: 'UKAI', hyEdit: null, wrdMsg: '', wrdBusy: false,
  so: null, soBusy: false, soErr: '', soAt: 0, soDate: '', soEdit: null, siteEdit: null, msg: '', msgErr: false, saving: false,
};
const hsIso = (offset = 0) => { const d = new Date(); d.setDate(d.getDate() + offset); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const HS_MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const hsDay = iso => iso ? `${iso.slice(8, 10)} ${HS_MON[+iso.slice(5, 7) - 1]}` : '—';
const hsBtn = (label, act, arg = '', primary = false) => `<button class="btn" data-hact="${act}" data-harg="${esc(arg)}" style="${primary ? 'background:var(--accent);color:#fff;border-color:var(--accent)' : 'color:var(--accent)'}">${esc(label)}</button>`;
const hsMsg = () => HS.msg ? `<div class="alert ${HS.msgErr ? 'err' : ''}" style="margin:0 0 10px"><span>${HS.msgErr ? '⚠' : '✓'}</span><span>${esc(HS.msg)}</span></div>` : '';
const hsLabel = (label, input, hint = '') => `<label style="display:block;font-size:12px;color:var(--muted);margin-top:10px">${label}${input}${hint ? `<span style="display:block;margin-top:2px">${hint}</span>` : ''}</label>`;
const hsNum = (id, value, step = '0.001', extra = '') => `<input class="search" id="${id}" type="number" inputmode="decimal" step="${step}" min="0" value="${value === null || value === undefined ? '' : esc(value)}" style="margin:4px 0 0" ${extra}>`;
const hsVal = id => { const el = $(id); if (!el) return undefined; const s = String(el.value).trim(); return s === '' ? '' : Number(s); };

/** Bars of one value a day (last N days), touch for the value. */
function hsBars(days, key, colour, unit, label) {
  const list = days.filter(d => d[key] !== null && d[key] !== undefined);
  if (list.length < 2) return '<div class="empty">The chart appears once a few days are entered.</div>';
  const W = 340, H = 150, L = 36, R = 6, T = 10, B = 22, n = days.length, bw = (W - L - R) / n, hi = Math.max(...list.map(d => d[key])) * 1.12 || 1;
  const y = v => T + (1 - v / hi) * (H - T - B), every = Math.max(1, Math.ceil(n / 7));
  return `<div class="chart"><svg viewBox="0 0 ${W} ${H}" height="${H}" role="img" aria-label="${esc(label)}">
    ${niceTicks(0, hi, 3).map(v => `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text class="ax" x="${L - 4}" y="${y(v) + 3.5}" text-anchor="end">${fmt(v, hi < 1 ? 2 : hi < 10 ? 1 : 0)}</text>`).join('')}
    ${days.map((d, i) => d[key] === null || d[key] === undefined ? '' : `<rect x="${(L + i * bw + bw * 0.15).toFixed(1)}" y="${y(d[key]).toFixed(1)}" width="${(bw * 0.7).toFixed(1)}" height="${(H - B - y(d[key])).toFixed(1)}" rx="2" style="fill:${colour}" data-tip="${esc(hsDay(d.date) + '\n' + fmt(d[key], 3) + ' ' + unit)}"/>`).join('')}
    ${days.map((d, i) => i % every && i !== n - 1 ? '' : `<text class="ax" x="${(L + i * bw + bw / 2).toFixed(1)}" y="${H - 6}" text-anchor="middle">${hsDay(d.date)}</text>`).join('')}
  </svg></div>`;
}

// ================================================================ Hydro

async function hyLoad(force = false) {
  if (HS.hyBusy || typeof conCall !== 'function') return;
  const saved = conSaved && conSaved('hydro_data');
  if (saved && !HS.hy) HS.hy = saved.data;
  if (!force && HS.hyAt && Date.now() - HS.hyAt < 120e3) return hyRender();
  HS.hyBusy = true; hyRender();
  const r = await conCall('hydro_data', {days: 31});
  HS.hyBusy = false;
  if (r.ok) { HS.hy = r.data; HS.hyAt = Date.now(); HS.hyErr = ''; try { Connect.cacheSet('hydro_data', JSON.stringify(r.data)); } catch (e) { /* web */ } }
  else HS.hyErr = /unknown action/i.test(r.error) ? 'The GSECL Connect script has not been updated yet: paste the new Code.gs and deploy a new version.' : r.error;
  hyRender();
  hyWrdAuto();
}

// ---- the WRD daily report (Android: the phone reads it)

/** Text lines of the first pages of a PDF (pdf.js), items on the same baseline joined left to right. */
async function hsPdfLines(bytes, pages) {
  const pdfjs = await loadPdfJs(), doc = await pdfjs.getDocument({data: bytes, isEvalSupported: false, disableFontFace: true}).promise, lines = [];
  for (let p = 1; p <= Math.min(pages, doc.numPages); p++) {
    const tc = await (await doc.getPage(p)).getTextContent(), rows = [];
    for (const it of tc.items) {
      if (!it.str || !it.str.trim()) continue;
      const x = it.transform[4], y = it.transform[5];
      let r = rows.find(q => Math.abs(q.y - y) < 3);
      if (!r) rows.push(r = {y, parts: []});
      r.parts.push({x, s: it.str.trim()});
    }
    rows.sort((a, b) => b.y - a.y).forEach(r => lines.push(r.parts.sort((a, b) => a.x - b.x).map(q => q.s).join(' ').replace(/\s+/g, ' ').trim()));
  }
  return lines;
}
/** Levels of Ukai, Kadana, Panam (ft, "Gross Storage of major schemes") and Sardar Sarovar (m) from the report's lines. */
function hyParseWrd(lines) {
  const out = {date: null, dams: {}}, num = s => (s === undefined || /^UG$/i.test(s) ? null : Number(s));
  for (const l of lines) {
    const d = /Date\s*:-?\s*(\d{2})-(\d{2})-(\d{4})/.exec(l);
    if (d && !out.date) out.date = `${d[3]}-${d[2]}-${d[1]}`;
    // e.g. "36 Tapi Ukai 345 345.00 315.96 333.82 7414.29 5542.76 74.76% WARNING 0 5468 1000"
    const m = /^\d+\s+.+?\s+(Ukai|Kadana|Panam)\s+([\d.]+)\s+(UG|[\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)%\s+(.+?)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)$/i.exec(l);
    if (m) {
      const k = m[1].toUpperCase();
      if (!out.dams[k]) out.dams[k] = {frl: num(m[2]), rule: num(m[3]), level: num(m[5]), mcm: num(m[7]), pct: num(m[8]), warning: m[9].trim(), inflow: num(m[10]), out_river: num(m[11]), out_canal: num(m[12])};
    }
  }
  // Sardar Sarovar: "FRL :138.68 ... Percentage Storage : 99.56%", then "138.55 15076.00 9418.13 ..." (level m, inflow, storage, releases)
  const i = lines.findIndex(l => /Sardar Sarovar\s*\(Narmada/i.test(l));
  if (i >= 0) {
    const frl = lines.slice(i, i + 4).map(l => /FRL\s*:\s*([\d.]+).*?Percentage Storage\s*:\s*([\d.]+)%/i.exec(l)).find(Boolean);
    const v = lines.slice(i, i + 12).map(l => /^(\d{2,3}\.\d+)((?:\s+[\d.]+){6,})$/.exec(l)).find(Boolean);
    if (v) { const n = v[0].split(/\s+/).map(Number); out.dams.SSP = {level: n[0], inflow: n[1], mcm: n[2], frl: frl ? Number(frl[1]) : null, pct: frl ? Number(frl[2]) : null}; }
  }
  return out;
}
/** Reads the WRD report of a day on this phone and sends the levels to the service. */
async function hyWrdRead(iso) {
  const r = await httpGetBytes('https://wrd-dam.gujarat.gov.in/downloads/home_pdf.php?dt=' + btoa(iso), 60);
  if (!r.ok) throw new Error(r.error || 'The WRD site could not be reached');
  const bin = atob(r.body), bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  if (bytes.length < 1000 || bytes[0] !== 0x25 || bytes[1] !== 0x50) throw new Error('No report for ' + hsDay(iso) + ' yet');
  const p = hyParseWrd(await hsPdfLines(bytes, 3));
  if (!Object.keys(p.dams).length) throw new Error('The report of ' + hsDay(iso) + ' could not be read');
  const s = await conCall('dam_put', {date: p.date || iso, dams: p.dams});
  if (!s.ok) throw new Error(s.error);
  return p;
}
/** Once in 3 hours on an Android phone: today's report (or yesterday's) if the service does not have it yet. */
async function hyWrdAuto(force = false) {
  if (HS.wrdBusy || window.GSECL_WEB || typeof Native === 'undefined' || !Native.fetchBytes || typeof hasConnect !== 'function' || !hasConnect()) return;   // Android only: a browser cannot read the WRD site
  let last = 0; try { last = Number(Connect.cacheGet('wrd_try') ? JSON.parse(JSON.parse(Connect.cacheGet('wrd_try')).body) : 0) || 0; } catch (e) { last = 0; }
  if (!force && Date.now() - last < 3 * 3600e3) return;
  const have = d => HS.hy && HS.hy.levels.some(l => l.date === d && l.dam === 'UKAI' && l.source !== 'manual' && l.frl);
  const want = [hsIso(0), hsIso(-1)].filter(d => !have(d));
  if (!want.length && !force) return;
  HS.wrdBusy = true; HS.wrdMsg = 'Reading the WRD dam report…'; hyRender();
  try { Connect.cacheSet('wrd_try', JSON.stringify(Date.now())); } catch (e) { /* none */ }
  let got = null, err = '';
  for (const d of (force && !want.length ? [hsIso(0)] : want)) { try { got = await hyWrdRead(d); break; } catch (e) { err = e.message || String(e); } }
  HS.wrdBusy = false;
  HS.wrdMsg = got ? 'Dam levels of ' + hsDay(got.date) + ' read from the WRD report' : 'WRD report: ' + err;
  if (got) { HS.hyAt = 0; return hyLoad(true); }
  hyRender();
}

function hyRender() {
  const box = $('hyBody');
  if (!box || !$('v-hydro').classList.contains('on')) return;
  if (!HS.hy) { box.innerHTML = HS.hyErr ? `<div class="card"><div class="empty">${esc(HS.hyErr)}</div></div>` : '<div class="sk" style="height:220px"></div>'; return; }
  const d = HS.hy, today = d.today, yday = hsIso(-1);
  const lv = (date, dam) => d.levels.find(l => l.date === date && l.dam === dam);
  const latest = dam => d.levels.filter(l => l.dam === dam).sort((a, b) => (a.date < b.date ? 1 : -1))[0];
  const mu = (date, plant) => { const x = d.daily.find(r => r.date === date && r.plant === plant); return x ? x.mu : null; };
  let h = hsMsg() + (HS.hyErr ? `<div class="alert err" style="margin:0 0 10px"><span>⚠</span><span>${esc(HS.hyErr)}</span></div>` : '');

  // dam levels
  h += `<div class="card"><h2>Dam levels <span class="more muted" style="font-weight:500;font-size:11.5px">WRD Gujarat daily report</span></h2>
    <div style="overflow-x:auto"><table class="dt num"><tr><th>Dam</th><th>Level</th><th>FRL</th><th>Below FRL</th><th>Storage</th><th>Inflow / outflow cusecs</th><th>As on</th></tr>
    ${d.dams.map(m => { const x = latest(m.key), prev = x ? lv(new Date(new Date(x.date).getTime() - 864e5).toISOString().slice(0, 10), m.key) : null, ch = x && prev ? x.level - prev.level : null;
      return `<tr data-hact="dam" data-harg="${m.key}" style="cursor:pointer${HS.hyDam === m.key ? ';background:var(--soft)' : ''}"><td style="text-align:left"><b>${esc(m.name)}</b>${x && x.warning && !/^nil$/i.test(x.warning) ? ` <span class="badge ${/high/i.test(x.warning) ? 'b-Forced' : 'b-Planned'}">${esc(x.warning)}</span>` : ''}</td>
        <td><b>${x ? fmt(x.level, 2) : '—'}</b> ${esc(m.unit)}${ch !== null && Math.abs(ch) >= 0.005 ? `<small class="${ch >= 0 ? 'pos' : 'neg'}" style="display:block">${ch >= 0 ? '▲' : '▼'} ${fmt(Math.abs(ch), 2)}</small>` : ''}</td>
        <td>${x && x.frl ? fmt(x.frl, 2) : '—'}</td><td>${x && x.frl ? fmt(x.frl - x.level, 2) : '—'}</td><td>${x && x.pct !== undefined ? fmt(x.pct, 1) + '%' : '—'}${x && x.mcm ? `<small style="display:block">${fmt(x.mcm, 0)} MCM</small>` : ''}</td>
        <td>${x && (x.inflow !== undefined || x.out_river !== undefined) ? `${fmt(x.inflow ?? null)} / ${fmt((x.out_river || 0) + (x.out_canal || 0))}` : '—'}</td><td>${x ? hsDay(x.date) + (x.source === 'manual' ? ' ✎' : '') : '—'}</td></tr>`; }).join('')}
    </table></div>
    ${hyLevelChart(d, HS.hyDam)}
    <div class="note-src">${HS.wrdMsg ? esc(HS.wrdMsg) + ' · ' : ''}Levels in feet (Sardar Sarovar in metres) from the daily report of the Narmada, Water Resources, Water Supply and Kalpsar Department; ✎ entered by hand. Tap a dam for its trend.
      ${typeof Native !== 'undefined' && Native.fetchBytes && !window.GSECL_WEB ? ` <a data-hact="wrd" style="color:var(--accent)">${HS.wrdBusy ? 'Reading…' : 'Read the report now'}</a>` : ''}</div></div>`;

  // hydro generation
  const date = HS.hyDate || yday, groups = [['GSECL', d.plants.filter(p => p.owner === 'GSECL')], ['SSHEP', d.plants.filter(p => p.owner === 'SSHEP')]];
  const tot = l => { const v = l.map(p => mu(date, p.key)).filter(x => x !== null); return v.length ? v.reduce((t, x) => t + x, 0) : null; };
  h += `<div class="card"><h2>Hydro generation <span class="more"><input type="date" id="hy_date" value="${esc(date)}" max="${esc(today)}" style="font:inherit;font-size:12px;border:1px solid var(--line);border-radius:8px;padding:3px 6px;background:var(--card);color:var(--ink)"></span></h2>
    <div style="overflow-x:auto"><table class="dt num"><tr><th style="text-align:left">Plant</th><th>MW</th><th>Dam level</th><th>Gen ${hsDay(date)} MU</th><th>Today so far MU</th></tr>
    ${groups.map(([own, l]) => l.map(p => { const a = d.auto[p.key], x = lv(date, p.dam);
      return `<tr><td style="text-align:left">${esc(p.name)}</td><td>${fmt(p.mw)}</td><td>${x ? fmt(x.level, 2) : '—'}</td><td><b>${fmt(mu(date, p.key), 2)}</b></td><td>${a ? `${fmt(a.mu, 2)}<small style="display:block">${fmt(a.mw)} MW at ${esc(a.at)}</small>` : '—'}</td></tr>`; }).join('') +
      `<tr style="background:var(--soft)"><td style="text-align:left"><b>${own} total</b></td><td>${fmt(l.reduce((t, p) => t + p.mw, 0))}</td><td></td><td><b>${fmt(tot(l), 2)}</b></td><td>${(() => { const v = l.map(p => d.auto[p.key]).filter(Boolean); return v.length ? fmt(v.reduce((t, a) => t + a.mu, 0), 2) : '—'; })()}</td></tr>`).join('')}
    </table></div>
    <div class="note-src">Daily MU as entered (official figures); today so far from the SLDC readings kept by GSECL Connect (Ukai and Kadana HPS).</div></div>`;

  // last 31 days of GSECL hydro
  const days = Array.from({length: 31}, (_, i) => hsIso(i - 31)).map(dt => { const v = d.plants.filter(p => p.owner === 'GSECL').map(p => mu(dt, p.key)).filter(x => x !== null); return {date: dt, mu: v.length ? v.reduce((t, x) => t + x, 0) : null}; });
  const mtd = days.filter(x => x.date.slice(0, 7) === yday.slice(0, 7) && x.mu !== null).reduce((t, x) => t + x.mu, 0);
  h += `<div class="card"><h2>GSECL hydro · last 31 days <span class="more muted" style="font-weight:500;font-size:11.5px">MTD ${fmt(mtd, 2)} MU</span></h2>
    ${hsBars(days, 'mu', 'var(--hydro, #0ea5e9)', 'MU', 'GSECL hydro generation, last 31 days')}
    ${csvBtn('hyDays', 'GSECL_hydro_generation', ['Date'].concat(d.plants.map(p => p.name + ' MU'), d.dams.map(m => m.name + ' level ' + m.unit)),
      days.map(x => [x.date].concat(d.plants.map(p => mu(x.date, p.key)), d.dams.map(m => (lv(x.date, m.key) || {}).level ?? null))))}</div>`;

  // entry
  if (d.can_edit) {
    const e = HS.hyEdit || (HS.hyEdit = {date: yday});
    h += `<div class="card"><h2>Enter hydro generation</h2>
      ${hsLabel('Date', `<input class="search" id="hy_edate" type="date" value="${esc(e.date)}" max="${esc(today)}" style="margin:4px 0 0">`)}
      ${d.plants.map(p => hsLabel(`${esc(p.name)} (${p.owner}, ${fmt(p.mw)} MW) · MU`, hsNum('hy_mu_' + p.key.replace(/\W/g, '_'), mu(e.date, p.key)))).join('')}
      <details style="margin-top:10px"><summary style="font-size:13px">Dam levels by hand (when the WRD report could not be read)</summary>
        ${d.dams.map(m => hsLabel(`${esc(m.name)} level (${m.unit})`, hsNum('hy_lv_' + m.key, (lv(e.date, m.key) || {}).source === 'manual' ? lv(e.date, m.key).level : '', '0.01'))).join('')}</details>
      <div style="margin-top:12px">${hsBtn(HS.saving ? 'Saving…' : 'Save', 'hysave', '', true)}</div>
      <div class="note-src">An empty box leaves that plant unchanged; to clear a figure, save it as empty after deleting the number.</div></div>`;
  }
  box.innerHTML = h;
}

/** Level of one dam over the days kept, with its FRL. */
function hyLevelChart(d, dam) {
  const pts = d.levels.filter(l => l.dam === dam).sort((a, b) => (a.date < b.date ? -1 : 1));
  if (pts.length < 2) return '';
  const m = d.dams.find(x => x.key === dam), frl = pts.map(p => p.frl).filter(Boolean).pop();
  const W = 340, H = 140, L = 40, R = 8, T = 10, B = 22, vals = pts.map(p => p.level).concat(frl ? [frl] : []), hi = Math.max(...vals) + 0.5, lo = Math.min(...vals) - 0.5;
  const t0 = new Date(pts[0].date).getTime(), t1 = new Date(pts[pts.length - 1].date).getTime() || t0 + 1;
  const x = iso => L + (new Date(iso).getTime() - t0) / ((t1 - t0) || 1) * (W - L - R), y = v => T + (hi - v) / (hi - lo) * (H - T - B);
  return `<div class="chart" style="margin-top:8px"><svg viewBox="0 0 ${W} ${H}" height="${H}" role="img" aria-label="${esc(m.name)} level">
    ${niceTicks(lo, hi, 3).map(v => `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text class="ax" x="${L - 4}" y="${y(v) + 3.5}" text-anchor="end">${fmt(v, 1)}</text>`).join('')}
    ${frl ? `<line x1="${L}" x2="${W - R}" y1="${y(frl)}" y2="${y(frl)}" style="stroke:var(--neg)" stroke-width="1" stroke-dasharray="4 3"/><text class="ax" x="${W - R}" y="${y(frl) - 3}" text-anchor="end" style="fill:var(--neg)">FRL ${fmt(frl, 2)}</text>` : ''}
    <path d="${pts.map((p, i) => (i ? 'L' : 'M') + x(p.date).toFixed(1) + ',' + y(p.level).toFixed(1)).join('')}" fill="none" style="stroke:var(--accent)" stroke-width="2.2"/>
    ${[pts[0], pts[Math.floor(pts.length / 2)], pts[pts.length - 1]].map((p, i) => `<text class="ax" x="${x(p.date).toFixed(1)}" y="${H - 6}" text-anchor="${['start', 'middle', 'end'][i]}">${hsDay(p.date)}</text>`).join('')}
  </svg></div><div class="keyline"><span><i style="width:16px;height:3px;background:var(--accent)"></i>${esc(m.name)} level ${esc(m.unit)}</span></div>`;
}

async function hySave() {
  if (HS.saving) return;
  const d = HS.hy, date = $('hy_edate').value, rows = [], levels = {};
  d.plants.forEach(p => { const v = hsVal('hy_mu_' + p.key.replace(/\W/g, '_')); const had = d.daily.some(r => r.date === date && r.plant === p.key); if (v !== '' || had) rows.push({plant: p.key, mu: v}); });
  d.dams.forEach(m => { const v = hsVal('hy_lv_' + m.key); if (v !== '' && v !== undefined) levels[m.key] = v; });
  HS.saving = true; hyRender();
  const r = await conCall('hydro_put', {date, rows, levels});
  HS.saving = false; HS.msg = r.ok ? r.data.message : r.error; HS.msgErr = !r.ok;
  if (r.ok) { HS.hyDate = date; return hyLoad(true); }
  hyRender();
}

// ================================================================ Solar

async function soLoad(force = false) {
  if (HS.soBusy || typeof conCall !== 'function') return;
  const saved = conSaved && conSaved('solar_data');
  if (saved && !HS.so) HS.so = saved.data;
  if (!force && HS.soAt && Date.now() - HS.soAt < 120e3) return soRender();
  HS.soBusy = true; soRender();
  const r = await conCall('solar_data', {days: 62});
  HS.soBusy = false;
  if (r.ok) { HS.so = r.data; HS.soAt = Date.now(); HS.soErr = ''; try { Connect.cacheSet('solar_data', JSON.stringify(r.data)); } catch (e) { /* web */ } }
  else HS.soErr = /unknown action/i.test(r.error) ? 'The GSECL Connect script has not been updated yet: paste the new Code.gs and deploy a new version.' : r.error;
  soRender();
}

function soRender() {
  const box = $('soBody');
  if (!box || !$('v-solar').classList.contains('on')) return;
  if (!HS.so) { box.innerHTML = HS.soErr ? `<div class="card"><div class="empty">${esc(HS.soErr)}</div></div>` : '<div class="sk" style="height:220px"></div>'; return; }
  const d = HS.so, yday = hsIso(-1), sites = d.sites, edit = new Set(d.edit_sites || []);
  const muOf = (date, site) => { const x = d.entries.find(e => e.date === date && e.site === site); return x ? x.mu : null; };
  const dayTot = date => { const v = d.entries.filter(e => e.date === date); return v.length ? v.reduce((t, e) => t + e.mu, 0) : null; };
  const cap = sites.filter(s => s.active).reduce((t, s) => t + s.capacity_mw, 0);
  if (!d.outside && HS.slPlant) { box.innerHTML = slPlantView(); return; }
  let h = (window.SOLAR_ONLY ? soOnlyHead() : '') + hsMsg() + (!d.outside ? slCard() : '') + (HS.soErr ? `<div class="alert err" style="margin:0 0 10px"><span>⚠</span><span>${esc(HS.soErr)}</span></div>` : '');

  if (!d.outside) {
    const yT = dayTot(yday), mStart = yday.slice(0, 8) + '01', mtd = d.entries.filter(e => e.date >= mStart && e.date <= yday).reduce((t, e) => t + e.mu, 0);
    const g = d.gsecl_mu || {}, gY = g[yday] ?? null, cuf = yT !== null && cap ? yT * 1000 / (cap * 24) * 100 : null;
    h += `<div class="card"><h2>GSECL solar <span class="more muted" style="font-weight:500;font-size:11.5px">${sites.filter(s => s.active).length} sites · ${fmt(cap, 2)} MW</span></h2>
      <div class="tstats" style="grid-template-columns:repeat(2,1fr)">
        <div><span>Solar ${hsDay(yday)}</span><b class="num">${fmt(yT, 3)}</b><small>MU${cuf !== null ? ' · CUF ' + fmt(cuf, 1) + '%' : ''}</small></div>
        <div><span>Solar this month</span><b class="num">${fmt(mtd, 3)}</b><small>MU till ${hsDay(yday)}</small></div>
        <div><span>GSECL ${hsDay(yday)} (SLDC)</span><b class="num">${fmt(gY, 2)}</b><small>MU thermal, gas, hydro</small></div>
        <div><span>GSECL incl. solar</span><b class="num">${gY !== null ? fmt(gY + (yT || 0), 2) : '—'}</b><small>MU ${hsDay(yday)}</small></div>
      </div></div>`;
    const days = Array.from({length: 31}, (_, i) => hsIso(i - 31)).map(dt => ({date: dt, mu: dayTot(dt), gsecl: g[dt] ?? null}));
    h += `<div class="card"><h2>Solar generation · last 31 days</h2>${hsBars(days, 'mu', '#f59e0b', 'MU', 'GSECL solar generation, last 31 days')}
      <div style="overflow-x:auto;margin-top:8px"><table class="dt num"><tr><th>Date</th><th>Solar MU</th><th>GSECL (SLDC) MU</th><th>GSECL incl. solar MU</th></tr>
      ${[...days].reverse().slice(0, 10).map(x => `<tr><td>${hsDay(x.date)}</td><td>${fmt(x.mu, 3)}</td><td>${fmt(x.gsecl, 2)}</td><td><b>${x.gsecl !== null ? fmt(x.gsecl + (x.mu || 0), 2) : '—'}</b></td></tr>`).join('')}</table></div>
      ${csvBtn('soDays', 'GSECL_solar_generation', ['Date', 'Solar MU', 'GSECL (SLDC) MU', 'GSECL incl. solar MU'].concat(sites.map(s => s.name + ' MU')), days.map(x => [x.date, x.mu, x.gsecl, x.gsecl !== null ? +(x.gsecl + (x.mu || 0)).toFixed(3) : null].concat(sites.map(s => muOf(x.date, s.site)))))}</div>`;
  }

  // the daily generation dashboard (PDF): solar, hydro and coal figures of the day (dashimp.js)
  if (!d.outside && (edit.size || d.admin) && typeof diCard === 'function') h += diCard();
  // sites
  h += `<div class="card"><h2>${d.outside ? 'Your solar sites' : 'Solar sites'}</h2>${sites.length ? `<div style="overflow-x:auto"><table class="dt num"><tr><th style="text-align:left">Site</th><th>MW</th><th>${hsDay(yday)} MU</th><th>CUF</th><th>Month MU</th>${d.admin ? '<th></th>' : ''}</tr>
    ${sites.map(s => { const y = muOf(yday, s.site), mt = d.entries.filter(e => e.site === s.site && e.date.slice(0, 7) === yday.slice(0, 7)).reduce((t, e) => t + e.mu, 0), pk = (d.entries.find(e => e.site === s.site && e.date === yday) || {}).peak_mw;
      return `<tr style="${s.active ? '' : 'opacity:.55'}"><td style="text-align:left"><b>${esc(s.name)}</b><small style="display:block">${esc(s.site)}${s.location ? ' · ' + esc(s.location) : ''}${s.active ? '' : ' · inactive'}</small></td><td>${fmt(s.capacity_mw, 2)}</td>
        <td>${fmt(y, 3)}${pk ? `<small style="display:block">peak ${fmt(pk, 2)} MW</small>` : ''}</td><td>${y !== null && s.capacity_mw ? fmt(y * 1000 / (s.capacity_mw * 24) * 100, 1) + '%' : '—'}</td><td>${fmt(mt, 3)}</td>
        ${d.admin ? `<td>${hsBtn('Edit', 'siteedit', s.site)}</td>` : ''}</tr>`; }).join('')}</table></div>`
    : `<div class="empty">${d.outside ? 'No site has been given to this sign-in yet. Ask GSECL to add you as the entry person of your site.' : 'No solar sites yet.' + (d.admin ? ' Add the GSECL solar sites below.' : ' An administrator adds them.')}</div>`}
    <div class="note-src">CUF = MU ÷ (MW × 24 h).${d.admin ? ' Entry persons: employee numbers (GSECL staff or an outside sign-in with role “Solar entry”) who may enter that site.' : ''}</div>
    ${d.admin ? `<div style="margin-top:8px">${hsBtn('Add a site', 'siteedit', '')}</div>` : ''}</div>`;
  if (d.admin && HS.siteEdit) h += soSiteForm();

  // entry
  if (edit.size) {
    const e = HS.soEdit || (HS.soEdit = {date: d.outside ? hsIso(-1) : yday}), mine = sites.filter(s => edit.has(s.site));
    const ent = site => d.entries.find(x => x.date === e.date && x.site === site) || {};
    h += `<div class="card"><h2>Enter solar generation</h2>
      ${hsLabel('Date', `<input class="search" id="so_date" type="date" value="${esc(e.date)}" min="${esc(d.edit_from)}" max="${esc(d.today)}" style="margin:4px 0 0">`, d.outside ? `The last ${Math.round((new Date(d.today) - new Date(d.edit_from)) / 864e5)} day(s) can be entered or corrected; ask GSECL for older days.` : '')}
      ${mine.map(s => { const x = ent(s.site), k = s.site.replace(/\W/g, '_');
        return `<div style="border-top:1px solid var(--line);margin-top:12px;padding-top:4px"><b style="font-size:13px">${esc(s.name)}</b> <span class="muted" style="font-size:12px">${fmt(s.capacity_mw, 2)} MW</span>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">${hsLabel('Generation MU', hsNum('so_mu_' + k, x.mu ?? ''), `max ${fmt(s.capacity_mw * 24 / 1000, 3)}`)}${hsLabel('Peak MW (optional)', hsNum('so_pk_' + k, x.peak_mw ?? '', '0.01'))}</div>
          ${hsLabel('Remarks (optional)', `<input class="search" id="so_rm_${k}" maxlength="200" value="${esc(x.remarks || '')}" style="margin:4px 0 0">`)}</div>`; }).join('')}
      <div style="margin-top:12px">${hsBtn(HS.saving ? 'Saving…' : 'Save', 'sosave', '', true)}</div>
      <div class="note-src">1 MU = 1,000 MWh = 10 lakh units (kWh). Every entry and change is recorded with your name and time.</div></div>`;
    const past = d.entries.filter(x => edit.has(x.site)).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.site.localeCompare(b.site))).slice(0, 30);
    h += `<div class="card"><h2>Entries <span class="more muted" style="font-weight:500;font-size:11.5px">tap a day to correct</span></h2>${past.length ? `<div style="overflow-x:auto"><table class="dt num"><tr><th>Date</th><th style="text-align:left">Site</th><th>MU</th><th>Peak MW</th>${d.outside ? '' : '<th>By</th>'}</tr>
      ${past.map(x => `<tr data-hact="soday" data-harg="${x.date}" style="cursor:pointer"><td>${hsDay(x.date)}</td><td style="text-align:left">${esc((sites.find(s => s.site === x.site) || {}).name || x.site)}</td><td>${fmt(x.mu, 3)}</td><td>${fmt(x.peak_mw, 2)}</td>${d.outside ? '' : `<td>${esc(x.by || '')}</td>`}</tr>`).join('')}</table></div>` : '<div class="empty">Nothing entered yet.</div>'}</div>`;
  }
  box.innerHTML = h;
}

function soSiteForm() {
  const s = HS.siteEdit, isNew = !s.site;
  return `<div class="card" id="soSiteForm"><h2>${isNew ? 'Add a solar site' : 'Change ' + esc(s.name)}</h2>
    ${hsLabel('Site code (short, e.g. CHARANKA)', `<input class="search" id="ss_site" maxlength="20" value="${esc(s.site || '')}" ${isNew ? '' : 'readonly'} style="margin:4px 0 0;text-transform:uppercase">`)}
    ${hsLabel('Name', `<input class="search" id="ss_name" maxlength="80" value="${esc(s.name || '')}" style="margin:4px 0 0">`)}
    ${hsLabel('Location', `<input class="search" id="ss_location" maxlength="80" value="${esc(s.location || '')}" style="margin:4px 0 0">`)}
    ${hsLabel('Capacity MW (AC)', hsNum('ss_cap', s.capacity_mw ?? '', '0.01'))}
    ${hsLabel('Commissioned', `<input class="search" id="ss_comm" type="date" value="${esc(s.commissioned || '')}" style="margin:4px 0 0">`)}
    ${hsLabel('Entry persons', `<input class="search" id="ss_users" maxlength="200" value="${esc(s.entry_users || '')}" placeholder="e.g. 12345, SOL01" style="margin:4px 0 0">`, 'Employee numbers, separated by commas. For an outside agency: add them in More › Employees with role “Solar entry (outside)”, then put their number here.')}
    ${hsLabel('Order in lists', hsNum('ss_sort', s.sort ?? '', '1'))}
    <label style="display:flex;gap:8px;align-items:center;margin-top:10px;font-size:13px"><input type="checkbox" id="ss_active" ${s.active === false ? '' : 'checked'}> Active</label>
    <div style="margin-top:12px">${hsBtn(HS.saving ? 'Saving…' : 'Save site', 'sitesave', '', true)} ${hsBtn('Cancel', 'sitecancel')}</div></div>`;
}

async function soSave() {
  if (HS.saving) return;
  const d = HS.so, date = $('so_date').value, rows = [];
  d.sites.filter(s => (d.edit_sites || []).includes(s.site)).forEach(s => {
    const k = s.site.replace(/\W/g, '_'), mu = hsVal('so_mu_' + k), had = d.entries.some(x => x.date === date && x.site === s.site);
    if (mu === '' && !had) return;
    rows.push({site: s.site, mu, peak_mw: hsVal('so_pk_' + k), remarks: ($('so_rm_' + k) || {}).value || ''});
  });
  if (!rows.length) { HS.msg = 'Type the MU of at least one site.'; HS.msgErr = true; return soRender(); }
  HS.saving = true; soRender();
  const r = await conCall('solar_put', {date, rows});
  HS.saving = false; HS.msg = r.ok ? r.data.message : r.error; HS.msgErr = !r.ok;
  if (r.ok) return soLoad(true);
  soRender();
}
async function soSiteSave() {
  if (HS.saving) return;
  const fields = {site: $('ss_site').value.trim().toUpperCase(), name: $('ss_name').value.trim(), location: $('ss_location').value.trim(), capacity_mw: hsVal('ss_cap'),
    commissioned: $('ss_comm').value, entry_users: $('ss_users').value, sort: hsVal('ss_sort'), active: $('ss_active').checked};
  HS.saving = true; soRender();
  const r = await conCall('solar_site_put', {fields});
  HS.saving = false; HS.msg = r.ok ? r.data.message : r.error; HS.msgErr = !r.ok;
  if (r.ok) { HS.siteEdit = null; return soLoad(true); }
  soRender();
}

// ================================================================ outside solar-entry sign-in

/** Signed in with role "solar": only the solar entry page, no generation pages, no background reading. */
function soOnly() {
  try { return typeof Native !== 'undefined' && Native.account && JSON.parse(Native.account() || '{}').role === 'solar'; } catch (e) { return false; }
}
function soOnlyHead() {
  let name = ''; try { name = JSON.parse(Native.account() || '{}').full_name || ''; } catch (e) { name = ''; }
  return `<div class="card" style="display:flex;justify-content:space-between;align-items:center;gap:8px"><div><b>GSECL solar generation entry</b><div class="muted" style="font-size:12px">${esc(name)} · entry of your solar sites only</div></div>
    <button class="btn" data-hact="logout" style="color:var(--neg)">Sign out</button></div>`;
}
function soOnlyStart() {
  window.SOLAR_ONLY = true;
  document.body.classList.add('solaronly');
  const st = document.createElement('style');
  st.textContent = 'body.solaronly #nav,body.solaronly #genTabs,body.solaronly #alerts,body.solaronly #meBtn,body.solaronly #refreshBtn,body.solaronly .credit,body.solaronly header .grid3,body.solaronly header .stamp,body.solaronly header .hb-strip,body.solaronly header .tick,body.solaronly #liveDot,body.solaronly #liveTxt{display:none!important}body.solaronly main{padding-bottom:24px}';
  document.head.appendChild(st);
  show('solar');
}

// ================================================================ wiring

document.addEventListener('click', e => {
  const el = e.target.closest('[data-hact]');
  if (!el) return;
  const a = el.dataset.hact, arg = el.dataset.harg || '';
  HS.msg = '';
  if (a === 'dam') { HS.hyDam = arg; return hyRender(); }
  if (a === 'wrd') return hyWrdAuto(true);
  if (a === 'hysave') return hySave();
  if (a === 'sosave') return soSave();
  if (a === 'slplant') { HS.slPlant = arg; soRender(); slLoad(true); window.scrollTo(0, 0); return; }
  if (a === 'slback') { HS.slPlant = ''; return soRender(); }
  if (a === 'soday') { HS.soEdit = {date: arg}; soRender(); setTimeout(() => $('so_date') && $('so_date').scrollIntoView({behavior: 'smooth', block: 'center'}), 60); return; }
  if (a === 'siteedit') { HS.siteEdit = arg ? Object.assign({}, HS.so.sites.find(s => s.site === arg)) : {}; soRender(); setTimeout(() => $('soSiteForm') && $('soSiteForm').scrollIntoView({behavior: 'smooth', block: 'start'}), 60); return; }
  if (a === 'sitecancel') { HS.siteEdit = null; return soRender(); }
  if (a === 'sitesave') return soSiteSave();
  if (a === 'logout') { if (typeof Native !== 'undefined' && Native.logout && confirm('Sign out on this phone?')) Native.logout(); }
});
document.addEventListener('change', e => {
  if (e.target.id === 'hy_date') { HS.hyDate = e.target.value; return hyRender(); }
  if (e.target.id === 'hy_edate') { HS.hyEdit = {date: e.target.value}; return hyRender(); }
  if (e.target.id === 'so_date') { HS.soEdit = {date: e.target.value}; return soRender(); }
});
function hyShow() { hyRender(); hyLoad(); }
function soShow() { soRender(); soLoad(); slLoad(); }

// ================================================================ Solar plants, live (SCADA web export, read by the service: solar_live)

HS.sl = null; HS.slAt = 0; HS.slBusy = false; HS.slErr = ''; HS.slPlant = '';
async function slLoad(force = false) {
  if (HS.slBusy || typeof conCall !== 'function' || (!force && Date.now() - HS.slAt < 25e3)) return;
  HS.slBusy = true;
  const r = await conCall('solar_live', {});
  HS.slBusy = false; HS.slAt = Date.now();
  if (r.ok) { HS.sd = r.data; HS.sl = r.data.plants || []; HS.slErr = ''; } else HS.slErr = /unknown action/i.test(r.error) ? 'Live plant data needs the new Code.gs (paste and deploy a new version).' : r.error;
  soRender();
}
setInterval(() => { const v = $('v-solar'); if (v && v.classList.contains('on') && !document.hidden) slLoad(); }, 30e3);

document.head.insertAdjacentHTML('beforeend', `<style>
.sl-svg{display:block;width:100%;height:auto;border-radius:12px}
.sl-tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-top:10px}
.sl-tile{border:1px solid var(--line);border-radius:12px;padding:8px;cursor:pointer;background:var(--card)}
.sl-tile b{display:block;font-size:13px}.sl-tile small{color:var(--muted);font-size:11.5px}
.sl-cols{display:grid;grid-template-columns:repeat(auto-fill,minmax(38px,1fr));gap:8px 5px}
.sl-col{text-align:center;font-size:10px;color:var(--muted);line-height:1.25}
.sl-col div{height:74px;background:var(--soft);border-radius:6px;display:flex;align-items:flex-end;overflow:hidden;margin-bottom:3px}
.sl-col div i{display:block;width:100%;border-radius:6px 6px 0 0;transition:height .6s ease}
.sl-col b{display:block;color:var(--ink);font-size:10.5px}
.sl-flow{stroke-dasharray:6 6;animation:slflow 1s linear infinite}@keyframes slflow{to{stroke-dashoffset:-12}}
</style>`);

const SL_COL = {Running: '#15803d', Low: '#d97706', Offline: '#be123c', Idle: '#94a3b8', 'No data': '#cbd5e1'};
/** GSECL solar stations that publish no live web export the service can read: shown with capacity only. */
const SL_NOLINK = [['Dhuvaran', 75], ['Jambudiyavidi', 41.03], ['KLTPS', 35], ['Songadh', 45], ['Mora', 16], ['Vitthalpar', 15], ['Vasundhara', 14.18], ['Bhojapara', 13]];

/** Value of the first row whose name matches, from one plant's groups. */
const slVal = (p, re) => { for (const g of p.groups || []) for (const r of g.rows) if (re.test(r[0])) return r[1]; return null; };
const slN = v => v !== null && v !== undefined;
const slToday = p => slVal(p, /^(Total Daily Generation|TGEN1$)/i);
/** Capacity MW of a plant: from the service, else from the solar site of the same phase; 0 when not known. */
function slCap(p) {
  if (p.mw) return p.mw;
  const ph = (/Ph-?(\d)/i.exec(p.short || p.name) || [])[1], s = ph && ((HS.so || {}).sites || []).find(x => /raghan/i.test(x.name) && new RegExp('(ph(ase)?|-)[\\s.-]*' + ph + '\\b', 'i').test(x.name));
  return s ? +s.capacity_mw || 0 : 0;
}
function slPcus(p) {
  const m = {};
  (p.groups || []).forEach(g => g.rows.forEach(([l, v]) => { const x = /^(IR\d+)_PCU([A-Z])\s+(AC POWER|AC REACT POWER|DC POWER)$/i.exec(l); if (!x) return;
    const k = x[1] + '-' + x[2].toUpperCase(), o = m[k] || (m[k] = {k, ir: x[1], pcu: x[2].toUpperCase()}); o[{'AC POWER': 'ac', 'AC REACT POWER': 'kvar', 'DC POWER': 'dc'}[x[3].toUpperCase()]] = v; }));
  const list = Object.values(m).sort((a, b) => a.k.localeCompare(b.k)), acs = list.map(x => x.ac).filter(slN).sort((a, b) => a - b);
  const med = acs.length ? acs[Math.floor(acs.length / 2)] : 0;
  list.forEach(x => { x.status = !slN(x.ac) ? 'No data' : med < 50 ? 'Idle' : x.ac < med * 0.05 ? 'Offline' : x.ac < med * 0.75 ? 'Low' : 'Running'; });
  return {list, med};
}
/** Sky, sun (brighter with irradiance) and rows of panels; the panels light up with the share of capacity (0..1). */
function slScene(share, irr, h = 110) {
  const s = Math.max(0, Math.min(1, share || 0)), sun = Math.max(0, Math.min(1, (irr || 0) / 1000)), day = sun > 0.02 || s > 0.01;
  let panels = '';
  for (let row = 0; row < 2; row++) for (let i = 0; i < 8; i++) {
    const x = 8 + i * 38 + row * 8, y = h - 52 + row * 24, on = i < Math.round(s * 8);
    panels += `<path d="M${x + 6} ${y}h28l-6 17h-28z" fill="${on ? '#2563eb' : '#334155'}" stroke="#e2e8f0" stroke-width="1"/><path d="M${x + 3} ${y + 8.5}h28M${x + 20} ${y}l-6 17" stroke="#e2e8f0" stroke-width=".6" fill="none"/>`;
  }
  return `<svg class="sl-svg" viewBox="0 0 320 ${h}" aria-hidden="true"><rect width="320" height="${h}" fill="${day ? '#bae6fd' : '#1e293b'}"/>
    <rect y="${h - 58}" width="320" height="58" fill="${day ? '#a3b18a' : '#0f172a'}"/>
    <circle cx="276" cy="26" r="${13 + sun * 6}" fill="${day ? '#fbbf24' : '#e2e8f0'}" opacity="${day ? 0.55 + sun * 0.45 : 0.8}"/>
    ${day ? `<circle cx="276" cy="26" r="${20 + sun * 8}" fill="none" stroke="#fbbf24" stroke-width="2" stroke-dasharray="3 5" opacity="${0.3 + sun * 0.7}"/>` : ''}${panels}</svg>`;
}
/** Vertical bars: [{k, v, label, c}]. */
function slCols(items, max) {
  const top = max || Math.max(1, ...items.map(x => +x.v || 0));
  return `<div class="sl-cols">${items.map(x => `<div class="sl-col" title="${esc(x.k)}: ${esc(x.label)}"><div><i style="height:${Math.max(0, Math.min(100, (+x.v || 0) / top * 100))}%;background:${x.c}"></i></div><b>${esc(x.label)}</b>${esc(x.k)}</div>`).join('')}</div>`;
}
const slHead = (t, sub) => `<h2>${t} <span class="more muted" style="font-weight:500;font-size:11.5px">${sub || ''}</span></h2>`;

function slCard() {
  const P = HS.sl;
  if (!P) return HS.slErr ? `<div class="card"><h2>Solar plants · live</h2><div class="empty">${esc(HS.slErr)}</div></div>` : '<div class="sk" style="height:220px"></div>';
  const live = P.filter(p => !p.error), tot = live.reduce((t, p) => t + (slVal(p, /^OGVCB ACTIVE POWER/i) || 0), 0), today = live.reduce((t, p) => t + (slToday(p) || 0), 0);
  const capLive = live.reduce((t, p) => t + slCap(p), 0), capAll = live.every(p => slCap(p));
  const tiles = P.map(p => { const mw = slVal(p, /^OGVCB ACTIVE POWER/i), cap = slCap(p), st = slPcus(p).list, run = st.filter(x => x.status === 'Running').length;
    return `<div class="sl-tile" data-hact="slplant" data-harg="${esc(p.id)}">${slScene(cap ? mw / cap : mw > 1 ? 1 : 0, slVal(p, /Irradiance Tilted/i), 100)}
      <div style="display:flex;gap:8px;align-items:center;margin-top:6px">${cap && !p.error ? vzRing((mw || 0) / cap * 100, {size: 62, stroke: 7, color: '#f59e0b'}) : ''}
      <div><b>${esc(p.short || p.name)}</b>${p.error ? `<small>${esc(p.error)}</small>` : `<b class="num" style="font-size:20px;color:var(--accent)">${fmt(mw, 1)} MW</b><small>today ${fmt(slToday(p), 1)} MWh${st.length ? ' · PCU ' + run + '/' + st.length : ''}</small>`}</div></div></div>`; }).join('');
  const caps = P.map(p => ({k: p.short || p.name, v: slCap(p), label: slCap(p) ? fmt(slCap(p)) + ' MW · live' : 'live', c: '#f59e0b'}))
    .concat(SL_NOLINK.map(([k, mw]) => ({k, v: mw, label: fmt(mw) + ' MW · no live link', c: '#94a3b8'}))).sort((a, b) => b.v - a.v);
  return `<div class="card">${slHead('Solar plants · live', 'tap a plant · every 30 s')}
      ${vzKpis([{k: 'Live output now', v: fmt(tot, 1) + ' MW', sub: capAll && capLive ? fmt(tot / capLive * 100, 0) + '% of ' + fmt(capLive) + ' MW' : live.length + ' plant(s) with live link', tone: 'ok'},
        {k: 'Generation today', v: fmt(today, 1) + ' MWh', sub: 'live plants'}], 2)}
      <div class="sl-tiles">${tiles}</div>${HS.slErr ? `<div class="note-src">${esc(HS.slErr)}</div>` : ''}</div>
    <div class="card">${slHead('All solar stations', 'capacity')}${vzBars(caps)}</div>`;
}

function slPlantView() {
  const p = (HS.sl || []).find(x => x.id === HS.slPlant);
  let h = `<div style="margin-bottom:8px">${hsBtn('‹ Solar', 'slback', '')}</div>`;
  if (!p) return h + '<div class="sk" style="height:220px"></div>';
  if (p.error) return h + `<div class="card"><h2>${esc(p.name)}</h2><div class="empty">${esc(p.error)}</div></div>`;
  const v = re => slVal(p, re), cap = slCap(p), mw = v(/^OGVCB ACTIVE POWER/i), irr = v(/Irradiance Tilted/i), {list, med} = slPcus(p), cnt = s => list.filter(x => x.status === s).length;
  const ac = list.reduce((t, x) => t + (x.ac || 0), 0) / 1000, dc = list.reduce((t, x) => t + (x.dc || 0), 0) / 1000;

  // power flow: sun → panels → inverters → grid
  const nodes = [['☀️', 'Irradiance', fmt(irr, 0) + ' W/m²'], ['▦', dc ? 'DC' : 'Panels', dc ? fmt(dc, 1) + ' MW' : cap ? fmt(cap) + ' MW' : ''], ['⚡', 'Inverters', fmt(ac, 1) + ' MW'], ['🗼', 'To grid', fmt(mw, 1) + ' MW']];
  const flow = `<svg class="sl-svg" viewBox="0 0 320 84" role="img" aria-label="Power flow">${nodes.map((n, i) => { const x = 40 + i * 80;
    return `${i < 3 ? `<line ${mw > 0.5 ? 'class="sl-flow"' : ''} x1="${x + 22}" y1="26" x2="${x + 58}" y2="26" stroke="#f59e0b" stroke-width="3"/>` : ''}<circle cx="${x}" cy="26" r="21" fill="var(--soft)" stroke="#f59e0b" stroke-width="2"/>
      <text x="${x}" y="33" font-size="19" text-anchor="middle" fill="var(--ink)">${n[0]}</text><text x="${x}" y="62" font-size="10" text-anchor="middle" fill="var(--muted)">${n[1]}</text><text x="${x}" y="76" font-size="11.5" font-weight="700" text-anchor="middle" fill="var(--ink)">${n[2]}</text>`; }).join('')}</svg>`;

  const rings = [];
  if (cap) rings.push(vzRing((mw || 0) / cap * 100, {label: 'Output', sub: 'of ' + fmt(cap) + ' MW', color: '#f59e0b'}));
  [[/^CUF_TODAY/i, 'CUF today'], [/^PR_INST/i, 'PR instant'], [/^PR_ENERGY/i, 'PR energy']].forEach(([re, label]) => { if (slN(v(re))) rings.push(vzRing(v(re), {text: fmt(v(re), 1) + '%', label})); });
  if (list.length) rings.push(vzRing(cnt('Running') / list.length * 100, {text: cnt('Running') + '/' + list.length, label: 'PCUs running', tone: cnt('Offline') ? 'bad' : cnt('Low') ? 'warn' : 'ok'}));

  h += `<div class="card">${slHead(esc(p.name), 'as on ' + esc(String(p.at).slice(11, 16)))}${slScene(cap ? mw / cap : mw > 1 ? 1 : 0, irr, 120)}
    <div style="display:flex;justify-content:space-around;text-align:center;margin:8px 0">
      <div><b class="num" style="font-size:24px;color:var(--accent)">${fmt(mw, 2)}</b><div class="muted" style="font-size:11.5px">MW now</div></div>
      <div><b class="num" style="font-size:24px">${fmt(slToday(p), 1)}</b><div class="muted" style="font-size:11.5px">MWh today</div></div></div>
    ${flow}<div class="vz-rings" style="margin-top:12px">${rings.join('')}</div></div>`;

  if (list.length) {
    const top = Math.max(1, ...list.map(x => x.ac || 0));
    h += `<div class="card">${slHead('Inverters (PCU)', 'AC kW · median ' + fmt(med, 0))}
      ${vzDonut(['Running', 'Low', 'Offline', 'Idle', 'No data'].map(k => ({k, n: cnt(k), c: SL_COL[k]})), {label: 'PCUs'})}
      <div style="margin-top:12px">${slCols(list.map(x => ({k: x.ir.replace('IR', '') + x.pcu, v: x.ac || 0, label: slN(x.ac) ? fmt(x.ac, 0) : '—', c: SL_COL[x.status]})), top)}</div>
      <div class="note-src">Inverter room and PCU (01A = IR01, PCU A). Offline: under 5% of the median; low: under 75%.</div></div>`;
  }

  const fd = [], seen = {};
  (p.groups || []).forEach(g => g.rows.forEach(([l, x]) => { const m = /^(OGB\d|INC\d+B\d) ACTIVE POWER/i.exec(l); if (!m) return; const k = seen[m[1]] ? m[1] + ' (2)' : m[1]; seen[m[1]] = 1;
    fd.push({k: k.replace('INC', ''), v: Math.abs(x || 0), label: fmt(x, 1), c: /^OGB/.test(k) ? '#1d4ed8' : '#f59e0b'}); }));
  if (fd.length) h += `<div class="card">${slHead('Feeders and incomers', 'MW · blue: outgoing, amber: incomer')}${slCols(fd.filter(x => /^OGB/.test(x.k)))}<div style="height:12px"></div>${slCols(fd.filter(x => !/^OGB/.test(x.k)))}</div>`;

  // weather
  const w = [], gauge = (re, label, max, unit, color) => { const x = v(re); if (slN(x)) w.push(vzRing(x / max * 100, {text: fmt(x, x < 100 ? 1 : 0), label, sub: unit, color})); };
  gauge(/Irradiance Tilted/i, 'Tilted', 1200, 'W/m²', '#f59e0b');
  gauge(/Irradiance Horizontal/i, 'Horizontal', 1200, 'W/m²', '#fbbf24');
  gauge(/ambient/i, 'Ambient', 50, '°C', '#ea580c');
  gauge(/module.*temp|temp.*module/i, 'Module', 80, '°C', '#be123c');
  gauge(/humidity/i, 'Humidity', 100, '%', '#0ea5e9');
  gauge(/wind.*(velocity|speed)/i, 'Wind', 20, 'm/s', '#0d9488');
  if (w.length) h += `<div class="card">${slHead('Weather at site', 'WMS')}<div class="vz-rings">${w.join('')}</div></div>`;

  h += `<details class="card pj-det"><summary><h2 style="margin:0">All readings <span class="more muted" style="font-weight:500;font-size:11.5px">figures</span></h2></summary>
    ${(p.groups || []).map(g => `<div style="margin-top:10px;font-weight:600;font-size:12.5px">${esc(g.name)}${g.error ? ' · ' + esc(g.error) : ''}</div>${g.rows.length ? `<table class="dt num">${g.rows.map(r => `<tr><td style="text-align:left">${esc(r[0])}</td><td>${slN(r[1]) ? fmt(r[1], Math.abs(r[1]) < 100 ? 2 : 1) : '—'}</td><td style="text-align:left">${esc(r[2])}</td></tr>`).join('')}</table>` : ''}${g.note ? `<div class="note-src">${esc(g.note)}</div>` : ''}`).join('')}</details>`;
  return h + `<div class="note-src">Read from the plant SCADA web export (${esc(p.short || p.name)}), refreshed every 30 seconds while this page is open.</div>`;
}

// ---- all monitored plants (solar_live fleet, blocks, days, alarms) ----
HS.slOff = {};
const SL_SER = [['actual', 'Actual', '#d97706'], ['forecast', 'Forecast', '#2563eb']];
const slAt96 = i => String(Math.floor(i / 4)).padStart(2, '0') + ':' + String(i % 4 * 15).padStart(2, '0');
const slV = (x, d = 1) => x == null || x === '' || !isFinite(x) ? '—' : fmt(+x, d);
function slChart(b) {
  if (!b) return '';
  const on = SL_SER.filter(([k]) => b[k] && !HS.slOff[k]);
  const top = Math.max(1, ...on.flatMap(([k]) => b[k].map(Number).filter(isFinite)));
  const X = i => 30 + i * 286 / 95, Y = v => 120 - v / top * 108;
  const path = a => { let d = '', pen = false; a.forEach((v, i) => { if (v == null || v === '') { pen = false; return; } d += (pen ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(+v).toFixed(1); pen = true; }); return d; };
  return `<div class="slc"><div style="display:flex;gap:6px;margin-bottom:6px">${SL_SER.filter(([k]) => b[k]).map(([k, n, c]) => `<button data-slser="${k}" style="border:1px solid var(--line);border-radius:14px;padding:4px 10px;background:var(--card);color:var(--ink);opacity:${HS.slOff[k] ? .4 : 1}"><i style="display:inline-block;width:10px;height:3px;background:${c};vertical-align:middle;margin-right:5px"></i>${n}</button>`).join('')}</div>
    <svg class="sl-svg" viewBox="0 0 320 136" style="touch-action:pan-y">${[0, .5, 1].map(f => `<line x1="30" x2="316" y1="${Y(top * f)}" y2="${Y(top * f)}" stroke="var(--line)"/><text x="26" y="${Y(top * f) + 3}" font-size="9" text-anchor="end" fill="var(--muted)">${fmt(top * f, 0)}</text>`).join('')}
    ${[0, 6, 12, 18].map(h => `<text x="${X(h * 4)}" y="132" font-size="9" text-anchor="middle" fill="var(--muted)">${h}:00</text>`).join('')}
    ${on.map(([k, , c]) => `<path d="${path(b[k])}" fill="none" stroke="${c}" stroke-width="2"/>`).join('')}<line class="slx" y1="8" y2="120" stroke="var(--ink)" stroke-dasharray="3 3" opacity="0"/></svg>
    <div class="note-src slr">Touch the chart to read a block (MW).</div></div>`;
}
let slBlocks = null;
document.addEventListener('click', e => {
  const s = e.target.closest('[data-slser]'), d = e.target.closest('[data-slday]');
  if (s) { HS.slOff[s.dataset.slser] = !HS.slOff[s.dataset.slser]; soRender(); }
  if (d) { const r = d.closest('.card').querySelector('.slr2'); if (r) r.textContent = d.dataset.slday; }
});
['pointerdown', 'pointermove'].forEach(t => document.addEventListener(t, e => {
  const svg = e.target.closest && e.target.closest('.slc svg'); if (!svg || !slBlocks) return;
  const box = svg.getBoundingClientRect(), i = Math.max(0, Math.min(95, Math.round(((e.clientX - box.left) / box.width * 320 - 30) / 286 * 95)));
  const x = svg.querySelector('.slx'); x.setAttribute('x1', 30 + i * 286 / 95); x.setAttribute('x2', 30 + i * 286 / 95); x.setAttribute('opacity', '.6');
  svg.parentNode.querySelector('.slr').textContent = slAt96(i) + SL_SER.filter(([k]) => slBlocks[k] && !HS.slOff[k]).map(([k, n]) => ' · ' + n + ' ' + slV(slBlocks[k][i], 2)).join('');
}));
const slAlarms = list => list.length ? `<div class="card">${slHead('Alarms', list.length)}${list.map(a => `<div style="padding:4px 0;font-size:12.5px;color:${a.level === 'critical' ? '#be123c' : '#b45309'}">${a.level === 'critical' ? '⛔' : '⚠️'} ${esc(a.text)}</div>`).join('')}</div>` : '';
slCard = function () {
  const D = HS.sd;
  if (!D) return HS.slErr ? `<div class="card"><h2>Solar plants · live</h2><div class="empty">${esc(HS.slErr)}</div></div>` : '<div class="sk" style="height:220px"></div>';
  const F = D.fleet || [], sum = k => F.reduce((t, p) => t + (p.status === 'stale' && k === 'mwNow' ? 0 : +p[k] || 0), 0);
  return `<div class="card">${slHead('Solar plants · live', 'tap a plant')}
    ${vzKpis([{k: 'Live output now', v: fmt(sum('mwNow'), 1) + ' MW', sub: F.filter(p => p.status !== 'nodata').length + ' of ' + F.length + ' plants reporting', tone: 'ok'}, {k: 'Generation today', v: fmt(sum('energy'), 1) + ' MWh', sub: fmt(sum('mw'), 0) + ' MW installed'}], 2)}
    <div class="sl-tiles">${F.map(p => `<div class="sl-tile" data-hact="slplant" data-harg="${esc(p.id)}"><b>${esc(p.name)}</b><b class="num" style="font-size:19px;color:var(--accent)">${slV(p.mwNow)} MW</b><small>${slV(p.mw, 0)} MW · ${slV(p.energy)} MWh</small>
      <div style="height:5px;background:var(--soft);border-radius:3px;margin-top:5px"><div style="height:5px;border-radius:3px;background:#d97706;width:${Math.max(0, Math.min(100, (+p.mwNow || 0) / (p.mw || 1) * 100))}%"></div></div>
      <small>${({nodata: 'no data', stale: 'old reading', generating: 'generating', idle: 'idle'})[p.status] || ''}</small></div>`).join('')}</div>
    ${HS.slErr ? `<div class="note-src">${esc(HS.slErr)}</div>` : ''}</div>${slAlarms(D.alarms || [])}`;
};
const slScadaView = slPlantView;
slPlantView = function () {
  const D = HS.sd || {}, id = HS.slPlant, f = (D.fleet || []).find(x => x.id === id), p = (D.plants || []).find(x => x.id === id);
  slBlocks = (D.blocks || {})[id] || null;
  const full = p && !p.error && (p.groups || []).some(g => g.rows.length);
  let h = full ? slScadaView() : `<div style="margin-bottom:8px">${hsBtn('‹ Solar', 'slback', '')}</div>`;
  if (!f) return h;
  h += `<div class="card">${slHead(esc(f.name), f.at ? 'as on ' + esc(String(f.at).slice(11, 16)) : 'no reading yet')}
    ${vzKpis([{k: 'Output now', v: slV(f.mwNow) + ' MW', sub: 'of ' + slV(f.mw, 0) + ' MW'}, {k: 'Energy today', v: slV(f.energy) + ' MWh', sub: 'CUF ' + slV(f.cuf) + '%'}, {k: 'Forecast accuracy', v: slV(f.acc) + '%', sub: 'PR ' + slV(f.pr) + '%'}, {k: 'DSM today', v: '₹ ' + slV(f.dsm, 0), sub: 'GHI ' + slV(f.ghiW, 0) + ' W/m²'}], 2)}
    ${slChart(slBlocks)}</div>`;
  const days = (D.days || []).filter(d => d.plant === id && d.energy != null).sort((a, b) => a.date < b.date ? -1 : 1);
  if (days.length) { const top = Math.max(1, ...days.map(d => +d.energy));
    h += `<div class="card">${slHead('Daily generation', 'MWh · tap a bar')}<div style="display:flex;align-items:flex-end;gap:2px;height:110px">${days.map(d => `<div data-slday="${esc(d.date)} · ${slV(d.energy)} MWh · peak ${slV(d.peak)} MW · CUF ${slV(d.cuf)}%" style="flex:1;height:100%;display:flex;align-items:flex-end"><div style="width:100%;border-radius:3px 3px 0 0;background:#d97706;height:${Math.max(1, +d.energy / top * 100)}%"></div></div>`).join('')}</div><div class="note-src slr2">${esc(days[0].date)} to ${esc(days[days.length - 1].date)}</div></div>`; }
  return h + slAlarms((D.alarms || []).filter(a => a.plant === id));
};

if (soOnly()) soOnlyStart();
else setTimeout(() => { if (typeof appCan === 'function' && appCan('generation')) conCall && hasConnect && hasConnect() && conCall('hydro_data', {days: 31}).then(r => { if (r.ok) { HS.hy = r.data; HS.hyAt = Date.now(); hyWrdAuto(); } }); }, 25000);
