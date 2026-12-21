// Generation › Solar: import the GSECL daily generation dashboard (the PDF prepared every morning). The phone reads it
// (pdf.js, hsPdfLines of hysol.js) and sends the day's figures to the service (dashboard_import), which fills in what
// is missing: solar MU and peak MW of each site (sites not yet listed are added for administrators), hydro MU of each
// plant, and coal / lignite receipt, consumption and stock of each station. A preview is shown before anything is saved.
// Dates: solar and hydro are the previous day's generation (the report's "DAILY GENERATION (MUS) ON …" day); coal and
// lignite stock is the present stock, kept under the report's own date. The one-page Morning Dashboard gives coal
// stock only (its solar is a total, not by site).
// Uses $, esc, fmt (app-main-2.js), conCall (connect.js), hsPdfLines, HS, soLoad, soRender, hyLoad (hysol.js).

const DI = {busy: false, data: null, err: '', over: false, file: ''};
// Solar projects in the order of the dashboard's "C5) SOLAR PROJECTS PERFORMANCE" tables (capacity and peak rows).
const DI_C5 = [['DGPS 1', 'DGPS 2', 'CHANDARVA', "R'NESDA I", "R'NESDA II", 'KHANDIA', 'HARIPAR', 'PALITANA', 'PACHHAM', 'SANES', 'CHHATTAR', 'ANIDA', 'VITTHALPUR', 'KLTPS BSS', 'PARAVADI', 'VASUNDHARA'],
  ['VASUNDHARA', 'MORA', 'BADELI', 'JAMBUDIYA VIDI', 'BABARZAR', 'LAKADIYA', 'MANJAL', 'MINI SOLAR (G+S+K)', 'CHHADVADA', 'LUNSAR', 'HASANPAR', 'KHANPAR', 'SUKHPAR', 'JUNACHAY', 'TOTAL']];
const DI_MON = {JAN: 1, FEB: 2, MAR: 3, APR: 4, MAY: 5, JUN: 6, JUL: 7, AUG: 8, SEP: 9, OCT: 10, NOV: 11, DEC: 12};
const diKey = x => String(x || '').toUpperCase().replace(/\(WL\)|\bSOLAR\b/g, '').replace(/[^A-Z0-9]/g, '');

const diIso = (d, m, y) => { const mm = DI_MON[m.toUpperCase()]; return mm ? `${y.length === 2 ? '20' + y : y}-${String(mm).padStart(2, '0')}-${d.padStart(2, '0')}` : null; };
const diAdd = (iso, n) => new Date(Date.parse(iso + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
/** The dashboard's text lines → {date (generation day), coal_date (the report's day: present stock), morning, solar: [{name, mu, peak_mw, ic}], hydro: {UKAI: MU, …}, coal: [{plant, receipt, consumption, stock, days}]}. */
function diParse(lines) {
  const out = {date: null, coal_date: null, morning: false, solar: [], hydro: {}, coal: []}, nums = l => (l.match(/-?\d+(?:\.\d+)?%?/g) || []);
  let sec = '', c5 = 0;
  const c5v = {};
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    const d = /DAILY GENERATION \(MUS\) ON (\d{1,2})-([A-Za-z]{3})-(\d{2,4})/i.exec(l);
    if (d && !out.date) out.date = diIso(d[1], d[2], d[3]);
    // the report's own date: "GSECL DAILY GENERATION DASHBOARD 22-Oct-26" or "Morning Dashboard 22-Oct-26"
    const rd = /(DAILY GENERATION DASHBOARD|MORNING DASHBOARD)\s+(\d{1,2})-([A-Za-z]{3})-(\d{2,4})/i.exec(l);
    if (rd && !out.coal_date) { out.coal_date = diIso(rd[2], rd[3], rd[4]); out.morning = /MORNING/i.test(rd[1]); }
    // Morning Dashboard, "Coal Stock Data": station, stock MT, days, receipt MT
    if (out.morning) { const m = /\b(UTPS|GTPS|WTPS|STPS|KLTPS|BLTPS)\b(?:\s*\(IMPORT\))?\s+(\d{3,7})\s+(\d+(?:\.\d+)?)\s+(\d{1,6})\b/i.exec(l);
      if (m && !out.coal.some(x => x.plant === m[1].toUpperCase())) out.coal.push({plant: m[1].toUpperCase(), receipt: +m[4], consumption: null, stock: +m[2], days: +m[3]}); continue; }
    // C1) the day's MU of each solar site: between "TOTAL CONV." and "TOTAL SOLAR"
    if (/^TOTAL CONV/i.test(l)) { sec = 'solar'; continue; }
    if (/^TOTAL SOLAR/i.test(l)) { sec = ''; continue; }
    if (sec === 'solar') {
      if (/^MINI SOLAR$/i.test(l) && /^\d+\.\d+$/.test(lines[i + 1] || '')) { out.solar.push({name: 'MINI SOLAR (G+S+K)', mu: +lines[i + 1]}); i++; continue; }
      const m = /^([A-Za-z][\w' ().+&-]*?)\s+(\d+\.\d+)(?:\s|$)/.exec(l);
      if (m && !/^(TOTAL|CAT|MAX|DAILY|MONTHLY|YEARLY|TYPE|COAL|LIGNITE|GAS|HY|AVG)\b/i.test(m[1])) out.solar.push({name: m[1].trim(), mu: +m[2]});
      continue;
    }
    // C5) capacity and peak of each project (two tables, in the dashboard's order)
    if (/^IC \(MW\)/i.test(l)) { c5v['ic' + c5] = nums(l).map(Number); continue; }
    if (/^PEAK LOAD \(MW\)/i.test(l)) { c5v['pk' + c5] = nums(l).map(Number); c5++; continue; }
    // D) hydro: UKAI, UKAI LBC, KADANA, PANAM, (total), RBPH, CHPH, (total)
    if (/^GEN \(MUS\)/i.test(l)) { const v = nums(l).map(Number); if (v.length >= 7) out.hydro = {UKAI: v[0], 'UKAI LBC': v[1], KADANA: v[2], PANAM: v[3], RBPH: v[5], CHPH: v[6]}; continue; }
    // F) coal: receipt (ord, washed, imp, total), consumption (… total), [% blending], stock (…, total), days
    if (/^F\) COAL RECEIPT/i.test(l)) { sec = 'coal'; continue; }
    if (/^G\) LIGNITE/i.test(l)) { sec = 'lig'; continue; }
    if (/^H\)/.test(l)) sec = '';
    if (sec === 'coal') {
      const m = /^(UTPS|GTPS|WTPS|STPS)\b(?:\s*\(IMPORT\))?\s+(.*)$/i.exec(l); if (!m) continue;
      const t = nums(m[2]); if (t.length < 9) continue;
      const rest = t.slice(8).filter(x => !/%$/.test(x)), stock = [...rest].reverse().find(x => !/\./.test(x));
      out.coal.push({plant: m[1].toUpperCase(), receipt: +t[3], consumption: +t[7], stock: stock === undefined ? null : +stock});
    }
    if (sec === 'lig') {
      const m = /^(KLTPS|BLTPS)\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)/i.exec(l);
      if (m) out.coal.push({plant: m[1].toUpperCase(), receipt: +m[3], consumption: +m[4], stock: +m[5]});
    }
  }
  // the capacity and peak of each site, by the dashboard's order of projects
  [0, 1].forEach(t => { const ic = c5v['ic' + t] || [], pk = c5v['pk' + t] || [];
    DI_C5[t].forEach((nm, j) => { const s = out.solar.find(x => diKey(x.name) === diKey(nm)); if (!s) return; if (isFinite(ic[j]) && !s.ic) s.ic = ic[j]; if (isFinite(pk[j]) && s.peak_mw === undefined) s.peak_mw = pk[j]; }); });
  out.coal = out.coal.filter(x => x.stock !== null);
  // generation is of the day before the report; stock is as on the report's day
  if (!out.date && out.coal_date) out.date = diAdd(out.coal_date, -1);
  if (!out.coal_date && out.date) out.coal_date = diAdd(out.date, 1);
  if(out.morning){
    const mu={};
    // The reference PDF interleaves the grid column with the stock table.
    const read=(pattern,offset=0,pattern2=null)=>{
      const i=lines.findIndex(l=>pattern.test(l));
      const m=i<0?null:(pattern2||pattern).exec(lines[i+offset]||'');
      return m?Number(m[1].replace(/,/g,'')):null;
    };
    const grid={peak:read(/Gujarat Catered Max Generatio\w*\s+([\d,.]+)/i),
      catered:read(/Gujarat Catered Total MUs?\s+([\d,.]+)/i),
      gsecl:read(/in Gujarat\s+([\d,.]+)/i),
      solar:read(/Solar Energy/i,1,/(?:^|\s)([\d,]+\.\d+)$/),
      wind:read(/Wind Energy/i,1,/(?:^|\s)([\d,]+\.\d+)$/)};
    if(Object.values(grid).every(x=>Number.isFinite(x)&&x>=0) && grid.catered>0 && grid.peak>0 &&
       ['solar','wind','gsecl'].every(k=>grid[k]<=grid.catered)) out.grid=grid;
    for(const line of lines){
      const m=/^\s*(Coal|Lignite|Gas|Hydro|RE)\s+([\d,.]+)\s+([\d,.]+)\s+([\d,.]+)(?:\s|$)/i.exec(line);
      if(!m) continue;
      const k=['Coal','Lignite','Gas','Hydro','RE'].find(f=>f.toLowerCase()===m[1].toLowerCase());
      if(mu[k]) throw new Error('Repeated generation row for '+k);
      mu[k]=m.slice(2).map(v=>Number(v.replace(/,/g,'')));
    }
    if(Object.keys(mu).length===5 && Object.values(mu).every(v=>v.every(Number.isFinite))) out.morning_mu=mu;
  }
  return out;
}

const diDay = iso => (iso ? iso.split('-').reverse().join('.') : '');
async function diRead(file) {
  DI.busy = true; DI.err = ''; DI.data = null; DI.file = file.name; soRender();
  try {
    const lines = await hsPdfLines(new Uint8Array(await file.arrayBuffer()), 12), d = diParse(lines);
    if (!d.date) throw new Error('This does not look like the GSECL daily generation dashboard or the Morning Dashboard (no date found).');
    if (!d.morning_mu && !d.solar.length && !d.coal.length && !Object.keys(d.hydro).length) throw new Error('No solar, hydro or coal figures were found in the PDF.');
    DI.data = d;
  } catch (e) { DI.err = e.message || String(e); }
  DI.busy = false; soRender();
}
async function diSave() {
  if (!DI.data || DI.busy) return;
  if(!confirm('Confirm the file figures for '+diDay(DI.data.date)+'? Once both solar and next-morning coal are verified, the two reports can be emailed to REPORT_TO.')) return;
  DI.busy = true; soRender();
  const r = await conCall('dashboard_import', Object.assign({}, DI.data, {overwrite: DI.over, confirm_file:true}));
  DI.busy = false;
  if (!r.ok) { DI.err = /unknown action/i.test(r.error) ? 'The GSECL Connect script has not been updated yet: paste the new Code.gs and deploy a new version.' : r.error; return soRender(); }
  const sent = DI.data; DI.data = null; DI.err = '';
  HS.msg = r.data.message; HS.msgErr = false;
  // the script before 3.30.2 does not know the stock date: it keeps coal under the generation day
  if (sent.coal.length && !r.data.coal_date) { HS.msg += ' The GSECL Connect script in the Google Sheet is the old one, so the coal stock was saved under ' + diDay(sent.date) + ' instead of ' + diDay(sent.coal_date) + ': paste the new Code.gs, deploy a new version and import again with “Replace” ticked.'; HS.msgErr = true; }
  soLoad(true); if (typeof hyLoad === 'function') hyLoad(true);
  // the Coal pages: read the sheet again now, show the stock date imported and open the entry form afresh with it
  if (sent.coal.length && typeof SP !== 'undefined') {
    SP.last = 0; SP.date = r.data.coal_date || sent.date; if (SP.edit) SP.edit.stock = null; if (SP.cal) SP.cal.month = '';
    if (typeof spLoad === 'function') spLoad(true, true);
  }
}

/** The card on the Solar page (administrators and solar editors). */
function diCard() {
  const d = DI.data, tot = d ? d.solar.reduce((t, x) => t + x.mu, 0) : 0;
  let h = `<div class="card"><h2>Import the daily generation dashboard <span class="more muted" style="font-weight:500;font-size:11.5px">PDF</span></h2>
    <div class="vals" style="font-size:12.5px;margin-bottom:8px">Choose the GSECL daily generation dashboard or the Morning Dashboard (PDF). Solar MU and peak of every site and hydro generation are saved for the previous day (the generation day of the report); coal and lignite stock is saved as the present stock, under the report’s date. Everything is shown here before saving. Figures already entered are kept unless you choose to replace them.</div>
    <label class="btn" style="display:inline-block;margin:0;cursor:pointer;color:var(--accent)">📄 Choose dashboard PDF<input type="file" id="diFile" accept="application/pdf,.pdf" style="display:none"></label>
    ${DI.busy ? '<div class="note-src">Reading…</div>' : ''}${DI.err ? `<div class="alert err" style="margin:8px 0 0"><span>⚠</span><span>${esc(DI.err)}</span></div>` : ''}`;
  if (d) {
    h += `<div style="margin-top:10px;font-weight:700">${esc(DI.file)}</div>
      <div class="vals" style="font-size:12.5px">${d.morning ? 'Morning Dashboard · RE includes renewables. Confirm site solar separately. ' : ''}${d.solar.length || Object.keys(d.hydro).length ? `Solar and hydro: generation of <b>${esc(diDay(d.date))}</b> (previous day). ` : ''}${d.coal.length ? `Coal / lignite: stock as on <b>${esc(diDay(d.coal_date))}</b>.` : ''}</div>
      ${d.grid?`<p>Gujarat peak ${fmt(d.grid.peak,0)} MW · Catered ${fmt(d.grid.catered,3)} MU · GSECL ${fmt(d.grid.gsecl,2)} MU · Solar ${fmt(d.grid.solar,3)} MU · Wind ${fmt(d.grid.wind,3)} MU</p>`:d.morning?'Grid comparison unavailable from this file.':''}
      ${d.morning_mu?`<table class="dt num"><tr><th>MU</th><th>Daily</th><th>MTD</th><th>YTD</th></tr>${Object.entries(d.morning_mu).map(([k,v])=>'<tr><td>'+k+'</td>'+v.map(x=>'<td>'+fmt(x,2)+'</td>').join('')+'</tr>').join('')}</table>`:d.morning?'Cumulative MU unavailable. Check the five fuel rows.':''}
      ${d.solar.length ? `<div style="overflow-x:auto;margin-top:6px"><table class="dt num"><tr><th style="text-align:left">Solar site</th><th>MU</th><th>Peak MW</th><th>MW</th></tr>
        ${d.solar.map(x => `<tr><td style="text-align:left">${esc(x.name)}</td><td>${fmt(x.mu, 3)}</td><td>${fmt(x.peak_mw, 2)}</td><td>${fmt(x.ic, 2)}</td></tr>`).join('')}
        <tr style="font-weight:700"><td style="text-align:left">${d.solar.length} sites</td><td>${fmt(tot, 3)}</td><td></td><td></td></tr></table></div>` : ''}
      ${Object.keys(d.hydro).length ? `<div class="vals" style="margin-top:8px"><b>Hydro MU:</b> ${Object.entries(d.hydro).map(([k, v]) => esc(k) + ' ' + fmt(v, 2)).join(' · ')}</div>` : ''}
      ${d.coal.length ? `<div style="overflow-x:auto;margin-top:6px"><table class="dt num"><tr><th style="text-align:left">Station</th><th>Receipt MT</th><th>Consumption MT</th><th>Stock MT</th>${d.coal.some(x => x.days !== undefined) ? '<th>Days</th>' : ''}</tr>
        ${d.coal.map(x => `<tr><td style="text-align:left">${esc(x.plant)}</td><td>${fmt(x.receipt)}</td><td>${x.consumption === null ? '—' : fmt(x.consumption)}</td><td>${fmt(x.stock)}</td>${x.days !== undefined ? `<td>${fmt(x.days, 1)}</td>` : ''}</tr>`).join('')}</table></div>` : ''}
      <label style="display:flex;gap:8px;align-items:center;margin:10px 0 0;font-size:13px"><input type="checkbox" id="diOver" ${DI.over ? 'checked' : ''}> Replace figures already entered for this day</label>
      <div style="display:flex;gap:8px;margin-top:10px"><button class="btn" data-diact="save" style="margin:0;background:var(--accent);color:#fff;border-color:var(--accent)">${DI.busy ? 'Saving…' : 'Save these figures'}</button><button class="btn" data-diact="cancel" style="margin:0">Cancel</button></div>`;
  }
  return h + '</div>';
}
document.addEventListener('change', e => {
  if (e.target.id === 'diFile' && e.target.files && e.target.files[0]) diRead(e.target.files[0]);
  if (e.target.id === 'diOver') DI.over = e.target.checked;
});
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-diact]'); if (!b) return;
  if (b.dataset.diact === 'save') diSave();
  else { DI.data = null; DI.err = ''; soRender(); }
});
