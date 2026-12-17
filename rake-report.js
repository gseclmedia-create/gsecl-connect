// Coal -> Summary: rake-wise detail report (Wanakbori format) as a table and bars, with Excel exports for a chosen period.
// Reads the rake entries (RakeReceipts, action rake_receipts). Railway release time and W/T 6/7 are not entered in the rake form, so they show "—".
'use strict';

const RW = {rows: null, fois: [], busy: false, err: '', plant: '', date: spIso(), free: 7, xf: spIso().slice(0, 8) + '01', xt: spIso(), xbusy: false};
const rwNum = v => (v === '' || v === null || v === undefined || !isFinite(Number(v)) ? '' : Number(v));
const rwDmy = d => (d ? `${d.slice(8, 10)}-${d.slice(5, 7)}-${d.slice(2, 4)}` : '');
const rwHm = m => (m === null ? '' : `${Math.floor(m / 60)}:${String(Math.round(m % 60)).padStart(2, '0')}`);
const rwAt = (d, t) => (d && t ? new Date(`${d}T${t}`).getTime() : NaN);

async function rwLoad() {
  if (RW.busy || typeof conCall !== 'function') return;
  RW.busy = true; RW.err = ''; kRender();
  const y = RW.date.slice(0, 4) + '-01-01';
  const r = await conCall('rake_receipts', {from: y, to: spIso()});
  RW.busy = false;
  if (r.ok) { RW.rows = r.data.rows || []; RW.fois = r.data.fois || []; } else RW.err = /unknown action/i.test(r.error || '') ? 'Rake entries cannot be read until the new Code.gs is deployed.' : r.error;
  kRender();
}

/** Rakes of one plant up to the chosen date (to 08:00 of that day), numbered in the month and in the year by receipt time. */
function rwBuild() {
  const lock = typeof rkLock === 'function' ? rkLock() : '';
  const plant = RW.plant || lock || 'WTPS', end = new Date(`${RW.date}T08:00`).getTime(), ym = RW.date.slice(0, 7);
  const all = (RW.rows || []).filter(r => r.plant === plant && r.receipt_date)
    .sort((a, b) => (a.receipt_date + a.receipt_time).localeCompare(b.receipt_date + b.receipt_time));
  const yearly = new Map(all.map((r, i) => [r.id, i + 1])), mon = {};
  let fo = false;
  const list = all.filter(r => r.receipt_date.slice(0, 7) === ym && rwAt(r.receipt_date, r.receipt_time || '00:00') <= end).map(r => {
    mon[ym] = (mon[ym] || 0) + 1;
    const a = rwAt(r.receipt_date, r.receipt_time || '00:00'), b = rwAt(r.release_date, r.release_time);
    const done = !isNaN(b) && b <= end, held = (done ? b : end) - a, m = Math.max(0, held / 60000);
    return {r, y: yearly.get(r.id), m: mon[ym], done, held: m, dem: Math.max(0, m - RW.free * 60)};
  });
  if (!list.length) {   // no entries: fall back to the FOIS receipts (placement time only; release time and detention are not known)
    (RW.fois || []).filter(f => f.plant === plant && String(f.first_seen).slice(0, 7) === ym && rwAt(String(f.first_seen).slice(0, 10), String(f.first_seen).slice(11, 16) || '00:00') <= end)
      .sort((a, b) => String(a.first_seen).localeCompare(String(b.first_seen))).forEach((f, i) => {
        const r = {id: 'f' + i, plant, source: f.src_short || f.source, rr_no: f.rr_no, wagons: f.wagons, receipt_date: String(f.first_seen).slice(0, 10), receipt_time: String(f.first_seen).slice(11, 16), remarks: 'From FOIS'};
        list.push({r, y: '', m: i + 1, done: !!f.released, held: null, dem: null});
      });
    fo = list.length > 0;
  }
  return {plant, list, fo};
}

function rwTable(d) {
  const {list} = d;
  if (!list.length) {
    const rs = RW.rows || [], mine = rs.filter(r => r.plant === d.plant), last = mine.length ? mine.reduce((a, b) => (b.receipt_date > a.receipt_date ? b : a)) : null;
    return kEmpty(`No rake entries for ${SP_NAME[d.plant] || d.plant} this month up to the chosen date. This report is built from the rakes entered in Coal → Rakes (not from FOIS). `
      + (rs.length ? `${mine.length} entr${mine.length === 1 ? 'y' : 'ies'} for this station this year${last ? `, latest ${rwDmy(last.receipt_date)}` : ''}; ${rs.length} in all stations. Try an earlier date.` : 'No rake has been entered this year yet.'));
  }
  const wag = list.reduce((s, x) => s + (+x.r.wagons || 0), 0), out = list.filter(x => x.done).reduce((s, x) => s + (+x.r.wagons || 0), 0), open = list.filter(x => !x.done);
  const rows = list.map((x, i) => `<tr><td>${i + 1}</td><td>${x.y}, ${x.m}</td><td style="text-align:left">${esc(x.r.source || '')}${x.r.rr_no ? `<br><span class="muted">RR ${esc(x.r.rr_no)}</span>` : ''}</td>
    <td>${rwNum(x.r.wagons)}</td><td>${x.done ? rwNum(x.r.wagons) : ''}</td><td>${rwDmy(x.r.receipt_date)}<br>${esc(x.r.receipt_time || '')}</td>
    <td>${x.done ? esc(x.r.release_time || '') : ''}</td><td>—</td><td>${x.done ? rwDmy(x.r.release_date) : ''}</td>
    <td>${rwHm(x.held)}</td><td>${x.held === null ? (x.done ? 'Released' : 'Pending') : x.done ? rwHm(x.held) : 'Pending'}</td><td class="${x.dem ? 'neg' : ''}">${rwHm(x.dem)}</td><td>—</td><td style="text-align:left">${esc(x.r.remarks || '')}</td></tr>`).join('');
  return `<div style="overflow-x:auto"><table class="dt num" style="font-size:11.5px;text-align:center"><tr><th>SR</th><th>Rake No.<br>Yearly, Monthly</th><th>Colliery</th><th>Box<br>Loaded</th><th>Box<br>Empty</th><th>Placement<br>Date, Time</th>
    <th>Release by GSECL</th><th>Release by Railway</th><th>Release date</th><th>Detention hrs</th><th>Actual U/L hrs</th><th>Demm hrs</th><th>U/L on W/T 6/7</th><th>Reasons</th></tr>${rows}
    <tr class="hl"><td colspan="3">Total</td><td>${wag}</td><td>${out}</td><td colspan="6"></td><td>${rwHm(list.reduce((s, x) => s + (x.dem || 0), 0))}</td><td colspan="2"></td></tr></table></div>
    <div class="note-src">${open.length ? `Rake balance: ${open.length} rake${open.length > 1 ? 's' : ''} (${open.reduce((s, x) => s + (+x.r.wagons || 0), 0)} wagons) not yet released.` : `Rake balance Nil from ${esc(RW.date.split('-').reverse().join('.'))} 08:00 hrs.`}
    ${out} of ${wag} wagons unloaded${wag - out ? `, ${wag - out} wagon${wag - out > 1 ? 's' : ''} balance` : ''}. Demurrage = detention beyond ${RW.free} h free time.${d.fo ? ' <b>No rake entries for this month, so these rakes are read from FOIS: only the placement time is known. Enter the rakes in Coal → Rakes for release time, detention and demurrage.</b>' : ''}</div>`;
}

/** Bars per rake: detention against the free time, demurrage in red. */
function rwBars(d) {
  const list = d.list.filter(x => x.held !== null);
  if (!list.length) return '';
  const max = Math.max(RW.free * 60 * 1.2, ...list.map(x => x.held));
  const mark = RW.free * 60 / max * 100;
  return `<div style="position:relative">${list.map(x => `<div style="display:flex;align-items:center;gap:6px;margin:5px 0;font-size:11.5px"><span style="width:62px;flex:none" class="num">${x.m}${x.r.source ? ' · ' + esc(x.r.source.slice(0, 5)) : ''}</span>
    <div style="flex:1;height:14px;background:var(--line,#e5e7eb);border-radius:7px;position:relative;overflow:hidden"><i style="position:absolute;left:0;top:0;bottom:0;width:${Math.min(x.held, RW.free * 60) / max * 100}%;background:${x.done ? 'var(--run,#15803d)' : '#4f46e5'}"></i><i style="position:absolute;left:${mark}%;top:0;bottom:0;width:${Math.max(0, x.held - RW.free * 60) / max * 100}%;background:#dc2626"></i></div>
    <span class="num" style="width:44px;text-align:right;flex:none">${rwHm(x.held)}</span></div>`).join('')}</div>
    <div class="keyline"><span><i style="width:14px;height:8px;border-radius:4px;background:var(--run,#15803d)"></i>Released</span><span><i style="width:14px;height:8px;border-radius:4px;background:#4f46e5"></i>Still unloading</span><span><i style="width:14px;height:8px;border-radius:4px;background:#dc2626"></i>Demurrage (over ${RW.free} h)</span></div>`;
}

function rwCard() {
  if (!RW.rows && !RW.busy && !RW.err) setTimeout(rwLoad, 0);
  const lock = typeof rkLock === 'function' ? rkLock() : '', plants = lock ? [lock] : ['WTPS', 'GTPS', 'UTPS'], d = RW.rows ? rwBuild() : null;
  const inp = (id, label, v, type = 'date', extra = '') => `<label style="display:block;font-size:12px;color:var(--muted)">${label}<input type="${type}" class="search" id="${id}" value="${v}" ${extra} style="margin:4px 0 0"></label>`;
  return `<div class="card"><h2>Rake-wise detail ${kMore('as per station report')}</h2>
    <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px"><label style="font-size:12px;color:var(--muted)">Station<select class="search" id="rw_plant" style="margin:4px 0 0">${plants.map(p => `<option ${p === (d ? d.plant : plants[0]) ? 'selected' : ''}>${p}</option>`).join('')}</select></label>
      ${inp('rw_date', 'Up to 08:00 on', RW.date, 'date', `max="${spIso()}"`)}${inp('rw_free', 'Free time (h)', RW.free, 'number', 'min="0" step="0.5"')}</div>
    ${RW.err ? `<div class="alert err"><span>⚠</span><span>${esc(RW.err)}</span></div>` : ''}
    ${RW.busy ? kEmpty('Reading rake entries…') : d ? `<h2 style="margin-top:12px;font-size:13px">${esc(SP_NAME[d.plant] || d.plant)} · ${esc(RW.date.split('-').reverse().join('-'))}</h2>${rwTable(d)}</div><div class="card"><h2>Rakes — detention hours</h2>${rwBars(d)}` : ''}
    <div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap">${d && d.list.length ? `<button class="btn" data-rwact="report" style="background:var(--accent);color:#fff;border-color:var(--accent)">Export this report</button>` : ''}<button class="btn" data-rwact="reload" style="color:var(--accent)">Refresh</button></div></div>`;
}

function rwExportCard() {
  const date = (id, label, v) => `<label style="display:block;font-size:12px;color:var(--muted)">${label}<input type="date" class="search" id="${id}" value="${v}" max="${spIso()}" style="margin:4px 0 0"></label>`;
  return `<div class="card"><h2>Reports to Excel ${kMore('choose the period')}</h2>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">${date('rw_xf', 'From', RW.xf)}${date('rw_xt', 'To', RW.xt)}</div>
    <div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap"><button class="btn" data-rwact="xstock" style="color:var(--accent)">${RW.xbusy ? 'Preparing…' : 'Daily stock'}</button><button class="btn" data-rwact="xrakes" style="color:var(--accent)">${RW.xbusy ? 'Preparing…' : 'Daily rake entry'}</button></div>
    <div class="note-src">Daily stock: previous stock, receipt, consumption, end stock and days. Daily rake entry: every rake as entered in the form.</div></div>`;
}

function rwPeriod() {
  if (RW.xf > RW.xt) { alert('Choose a start date before the end date.'); return null; }
  return [RW.xf, RW.xt];
}

async function rwXStock() {
  const p = rwPeriod(); if (!p || RW.xbusy) return;
  RW.xf = p[0]; RW.xt = p[1]; SP.xlFrom = p[0]; SP.xlTo = p[1];
  return spExportStock();
}

async function rwXRakes() {
  const p = rwPeriod(); if (!p || RW.xbusy) return;
  RW.xbusy = true; kRender();
  const r = await conCall('rake_receipts', {from: p[0], to: p[1]});
  RW.xbusy = false; kRender();
  if (!r.ok) return alert(r.error || 'The rake entries could not be read.');
  const lock = typeof rkLock === 'function' ? rkLock() : '';
  const rows = (r.data.rows || []).filter(x => !lock || x.plant === lock).sort((a, b) => a.plant.localeCompare(b.plant) || (a.receipt_date + a.receipt_time).localeCompare(b.receipt_date + b.receipt_time));
  if (!rows.length) return alert('No rakes entered in this period.');
  const cnt = {}, head = ['SR', 'TPS', 'Rake no. (monthly)', 'Source / colliery', 'RR number', 'Wagons', 'Receipt date', 'Receipt time', 'Release date', 'Release time', 'Detention (h:mm)', 'Demurrage (h:mm)',
    'RR weight MT', 'TPS weight MT', 'Difference MT', 'Remarks', 'Entered by'];
  const body = rows.map((x, i) => {
    const k = x.plant + x.receipt_date.slice(0, 7); cnt[k] = (cnt[k] || 0) + 1;
    const a = rwAt(x.receipt_date, x.receipt_time || '00:00'), b = rwAt(x.release_date, x.release_time), m = isNaN(b) ? null : Math.max(0, (b - a) / 60000);
    const rr = rwNum(x.rr_weight_mt), t = rwNum(x.tps_weight_mt);
    return [i + 1, x.plant, cnt[k], x.source, String(x.rr_no || ''), rwNum(x.wagons), rwDmy(x.receipt_date), x.receipt_time || '', rwDmy(x.release_date), x.release_time || '',
      m === null ? '' : rwHm(m), m === null ? '' : rwHm(Math.max(0, m - RW.free * 60)), rr, t, rr !== '' && t !== '' ? Math.round((t - rr) * 100) / 100 : '', x.remarks || '', x.entered_by || ''];
  });
  xlsxSave(`Coal_rake_entry_${p[0]}_to_${p[1]}`, [{name: 'Rake entry', rows: [head, ...body]}]);
}

function rwExportReport() {
  if (!RW.rows) return;
  const d = rwBuild(), head = ['SR', 'Rake no. (yearly)', 'Rake no. (monthly)', 'Colliery', 'RR number', 'Box loaded', 'Box empty', 'Placement date', 'Placement time', 'Release time by GSECL',
    'Release time by Railway', 'Release date', 'Detention hrs', 'Actual U/L hrs', 'Demm hrs', 'U/L on W/T 6/7', 'Reasons'];
  const body = d.list.map((x, i) => [i + 1, x.y, x.m, x.r.source || '', String(x.r.rr_no || ''), rwNum(x.r.wagons), x.done ? rwNum(x.r.wagons) : '', rwDmy(x.r.receipt_date), x.r.receipt_time || '',
    x.done ? x.r.release_time || '' : '', '', x.done ? rwDmy(x.r.release_date) : '', rwHm(x.held), x.held === null ? (x.done ? 'Released' : 'Pending') : x.done ? rwHm(x.held) : 'Pending', rwHm(x.dem), '', x.r.remarks || '']);
  const pend = d.list.filter(x => !x.done);
  xlsxSave(`Rake_wise_detail_${d.plant}_${RW.date}`, [{name: 'Rake wise detail', rows: [[`${SP_NAME[d.plant] || d.plant} — Rake wise detail up to 08:00 hrs ${RW.date.split('-').reverse().join('.')}`], head, ...body, [],
    [pend.length ? `Rake balance: ${pend.length} rake(s) not yet released` : `Rake balance Nil from 08:00 hrs ${RW.date.split('-').reverse().join('.')}`]]}]);
}

document.addEventListener('click', e => {
  const el = e.target.closest('[data-rwact]');
  if (!el) return;
  switch (el.dataset.rwact) {
    case 'reload': RW.rows = null; return rwLoad();
    case 'report': return rwExportReport();
    case 'xstock': return rwXStock();
    case 'xrakes': return rwXRakes();
  }
});
document.addEventListener('change', e => {
  const id = e.target.id || '', v = e.target.value;
  if (id === 'rw_plant') { RW.plant = v; return kRender(); }
  if (id === 'rw_date' && v) { const y = RW.date.slice(0, 4); RW.date = v; if (v.slice(0, 4) !== y) RW.rows = null; return kRender(); }
  if (id === 'rw_free') { RW.free = Math.max(0, +v || 0); return kRender(); }
  if (id === 'rw_xf' && v) RW.xf = v;
  if (id === 'rw_xt' && v) RW.xt = v;
});

// Summary tab: tables first (total, inside / in transit, washed / unwashed), then station-wise graphs.
// The rake-wise detail now sits at the end of Rake entry.
const rwCat = r => { const c = String(r.consignor_category || '').toLowerCase(); return c === 'washed' ? 0 : c === 'unwashed' ? 1 : 2; };
const rwSplit = l => { const a = [0, 0, 0]; l.forEach(r => a[rwCat(r)]++); return a; };
if (typeof kTabSum === 'function') {
  const kTabSum1 = kTabSum;
  // eslint-disable-next-line no-global-assign
  kTabSum = function () {
    try {
      const rakes = kRakes(), ins = rakes.filter(kInside), trn = rakes.filter(r => !kInside(r)), st = kStations();
      let h = `<div class="card"><h2>Rakes now ${kMore(K.data && K.data.last_sync ? 'synced ' + K.data.last_sync : 'not synced yet')}</h2>
        <div style="overflow-x:auto"><table class="dt num"><tr><th></th><th>Total</th><th>Washed</th><th>Unwashed</th><th>Other</th></tr>
        ${[['Inside station', ins, 'Inside'], ['In transit', trn, 'In Pipeline']].map(([l, a, f]) => { const x = rwSplit(a); return `<tr data-kact="status" data-karg="${f}"><td>${l}</td><td><b>${a.length}</b></td><td>${x[0]}</td><td>${x[1]}</td><td>${x[2]}</td></tr>`; }).join('')}
        <tr class="hl"><td>Total</td><td>${rakes.length}</td>${rwSplit(rakes).map(n => `<td>${n}</td>`).join('')}</tr></table></div>
        ${kBtn(K.busy ? 'Reading railway reports…' : 'Refresh now', 'refresh', '', true)}
        <div class="tg" style="border-top:0;padding-bottom:0"><div><b>Auto-refresh every 2 minutes</b><span>In the background, with a notification when rakes are added or leave.</span></div><button class="sw-t ${Rake.autoRefresh() ? 'on' : ''}" data-kact="auto" aria-label="Auto-refresh"></button></div></div>`;
      if (!rakes.length) return h + `<div class="card">${kEmpty(K.busy ? 'Reading the railway reports for the first time…' : 'No rakes saved yet. Tap “Refresh now”.')}</div>`;
      const rows = st.map(s => { const all = rakes.filter(r => r.station_to === s), i = all.filter(kInside).length, x = rwSplit(all); return {s, n: all.length, i, t: all.length - i, x}; });
      h += `<div class="card"><h2>Station-wise ${kMore('tap to list')}</h2><div style="overflow-x:auto"><table class="dt num"><tr><th>Station</th><th>Total</th><th>Inside</th><th>Transit</th><th>Washed</th><th>Unwashed</th></tr>
        ${rows.map(a => `<tr data-kact="station" data-karg="${esc(a.s)}"><td>${esc(a.s)}</td><td><b>${a.n}</b></td><td>${a.i}</td><td>${a.t}</td><td>${a.x[0]}</td><td>${a.x[1]}${a.x[2] ? ' <span class="muted">+' + a.x[2] + '</span>' : ''}</td></tr>`).join('')}
        <tr class="hl"><td>Total</td><td>${rakes.length}</td><td>${ins.length}</td><td>${trn.length}</td><td>${rwSplit(rakes)[0]}</td><td>${rwSplit(rakes)[1]}</td></tr></table></div></div>`;
      const wash = [...new Set(rakes.map(r => r.mapped_consignor))].sort();
      h += `<div class="card"><h2>By washery / consignor</h2><div style="overflow-x:auto"><table class="dt num"><tr><th>Washery</th><th>Total</th><th>Inside</th><th>Transit</th></tr>${wash.map(w => { const all = rakes.filter(r => r.mapped_consignor === w), i = all.filter(kInside).length;
        return `<tr data-kact="washery" data-karg="${esc(w)}"><td>${esc(w)} <span class="src-tag">${esc(all[0].consignor_category || '')}</span></td><td>${all.length}</td><td>${i}</td><td>${all.length - i}</td></tr>`; }).join('')}</table></div></div>`;
      const today = kEvents(kToday(), kToday());
      const acc = st.map(s => { const now = rakes.filter(r => r.station_to === s && kInside(r)).length, rec = today.filter(e => e.station === s && e.type === 'RECEIVED').length, rel = today.filter(e => e.station === s && e.type === 'RELEASED').length; return {s, prev: Math.max(0, now - rec + rel), rec, rel, now}; });
      const sm = k => acc.reduce((t, a) => t + a[k], 0);
      h += `<div class="card"><h2>Today's activity <span class="more" data-kact="tab" data-karg="act">History ›</span></h2><div style="overflow-x:auto"><table class="dt num"><tr><th>Station</th><th>Pre. day balance</th><th>Received</th><th>Released</th><th>Inside now</th></tr>${acc.map(a => `<tr><td>${esc(a.s)}</td><td>${a.prev}</td><td>${a.rec}</td><td>${a.rel}</td><td><b>${a.now}</b></td></tr>`).join('')}
        <tr class="hl"><td>Total</td><td>${sm('prev')}</td><td>${sm('rec')}</td><td>${sm('rel')}</td><td>${sm('now')}</td></tr></table></div></div>`;
      if (typeof vzDonut === 'function') {
        const C = {w: '#15803d', u: '#92400e', o: '#4f46e5'}, x = rwSplit(rakes);
        h += `<div class="card"><h2>Graphical view</h2><div style="display:flex;gap:12px;flex-wrap:wrap;align-items:center">
          <div style="flex:1;min-width:160px">${vzDonut([{k: 'Inside station', n: ins.length, c: '#15803d'}, {k: 'In transit', n: trn.length, c: '#4f46e5'}], {label: 'rakes', size: 100, stroke: 15})}</div>
          <div style="flex:1;min-width:160px">${vzDonut([{k: 'Washed', n: x[0], c: C.w}, {k: 'Unwashed', n: x[1], c: C.u}, {k: 'Other', n: x[2], c: C.o}], {label: 'by coal', size: 100, stroke: 15})}</div></div></div>
          <div class="card"><h2>Inside / in transit by station</h2>${vzStack(rows.map(a => ({k: a.s, parts: [a.i, a.t], act: `data-kact="station" data-karg="${esc(a.s)}"`})), [{k: 'Inside', c: '#15803d'}, {k: 'In transit', c: '#4f46e5'}])}</div>
          <div class="card"><h2>Washed / unwashed by station</h2>${vzStack(rows.map(a => ({k: a.s, parts: a.x, act: `data-kact="station" data-karg="${esc(a.s)}"`})), [{k: 'Washed', c: C.w}, {k: 'Unwashed', c: C.u}, {k: 'Other', c: C.o}])}</div>`;
        const mv = st.map(s => ({k: s, parts: [today.filter(e => e.station === s && e.type === 'RECEIVED').length, today.filter(e => e.station === s && e.type === 'RELEASED').length]})).filter(r => r.parts[0] + r.parts[1]);
        if (mv.length) h += `<div class="card"><h2>Today's movements</h2>${vzStack(mv, [{k: 'Received', c: '#0f766e'}, {k: 'Released', c: '#d97706'}])}</div>`;
      }
      return h + `<div class="card"><h2>Saved data</h2><p class="muted" style="font-size:12.5px;margin:0">Rakes and indents from the last sync are kept on this phone and shown when there is no network. Rake-wise detail is at the end of Entry › Rake entry; Excel reports are on the Export page.</p>${kBtn('Clear saved rakes and sync again', 'wipe')}</div>`;
    } catch (e) { return kTabSum1(); }
  };
}

// Rake entry: the rake-wise detail comes last.
if (typeof sTabEntry === 'function') {
  const sTabEntry1 = sTabEntry;
  // eslint-disable-next-line no-global-assign
  sTabEntry = function () {
    const h = sTabEntry1();
    try { return SP.form === 'rake' ? h + rwCard() : h; } catch (e) { return h; }
  };
}
