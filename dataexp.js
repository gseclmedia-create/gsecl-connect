// Connect › More › Export data: any recorded series (MW, MU, DC, SG, PAF / PLF, DSM, Gujarat grid) for a chosen period
// and interval, from the service (data_export), as an Excel workbook (xlsx.js) or CSV. Akrimota is never included
// (not a GSECL station). Uses W, wBack, wMsg, wBtn, conCall, conRender, esc, fmt (connect.js / work.js / app-main-2.js).

const DX_SETS = [
  ['st_mwh', 'Station-wise hourly generation, MWh (Coal / Lignite / Gas / Hydro)', 'oneday', 1, 'One day, hour by hour: each station\u2019s MWh grouped by fuel, with Coal, Lignite, Gas, Hydro and GSECL totals and the day total'],
  ['unit_mwh', 'Unit-wise hourly generation, MWh (Coal / Lignite / Gas / Hydro)', 'oneday', 1, 'One day, hour by hour: each unit\u2019s MWh grouped by fuel and station, with station, fuel and GSECL totals and the day total'],
  ['station_mw', 'Station-wise MW and schedule (SLDC)', '15m', 31, 'Generation and SLDC schedule of every GSECL station, every 15 minutes; daily also MU'],
  ['unit_mw', 'Unit-wise MW (GSECL feed)', '15m', 14, 'Each unit’s MW from the GSECL feed (about every 3 minutes); daily also MU'],
  ['dcsg', 'DC and SG by PPA block (SLDC)', '15m', 45, 'Declared capability and schedule of each PPA block, 15-minute blocks; daily in MU'],
  ['grid', 'Gujarat grid', '15m', 31, 'Frequency, catered demand, GSECL, solar and wind generation'],
  ['unit_mu', 'Unit energy (MU) per day', 'day', 400, 'MU, peak MW, run hours and starts of each unit'],
  ['paf', 'PAF and PLF per day', 'day', 400, 'Each PPA group: DC and SG ex-bus, PAF and PLF (CERC formulas)'],
  ['dsm', 'DSM per day', 'day', 400, 'Each PPA group: over / under injection, receivable, payable'],
  ['peaks', 'Peak MW — units, stations and GSECL', 'day', 31, 'Highest MW and its time, for each unit, station and GSECL: every day of the period, then the peak of the whole range'],
  ['coal_stock', 'Coal — daily stock', 'day', 400, 'Previous stock, receipt, consumption, end stock and days of stock, per plant per day'],
  ['coal_rakes', 'Coal — daily rake entry', 'day', 400, 'Every rake as entered in the manual form: RR, wagons, receipt / release, detention, weights, remarks'],
  ['coal_wanak', 'Coal — rake-wise detail (Wanakbori format)', 'day', 400, 'Rake-wise detail up to 08:00 Hrs of the To date, in the Wanakbori layout'],
];
const DX = {set: 'station_mw', from: '', to: '', step: 'hour', fmt: 'xlsx', busy: false, msg: '', err: '', last: null};
const dxIso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function dxPeriod(p) {
  const t = new Date(); t.setHours(0, 0, 0, 0);
  const d = n => { const x = new Date(t); x.setDate(x.getDate() + n); return x; };
  if (p === 'yday') return [d(-1), d(-1)];
  if (p === 'today') return [d(0), d(0)];
  if (p === '7') return [d(-7), d(-1)];
  if (p === 'lastweek') { const mon = d(-((t.getDay() + 6) % 7) - 7); return [mon, new Date(mon.getTime() + 6 * 864e5)]; }
  if (p === 'month') return [new Date(t.getFullYear(), t.getMonth(), 1), t];
  if (p === 'lastmonth') return [new Date(t.getFullYear(), t.getMonth() - 1, 1), new Date(t.getFullYear(), t.getMonth(), 0)];
  return null;
}
if (!DX.from) { const [a, b] = dxPeriod('lastweek'); DX.from = dxIso(a); DX.to = dxIso(b); }

/** Names the app uses for the feed's unit keys and the PPA blocks (STATIONS of logic.js); Akrimota left out. */
function dxNames() {
  const u = {}, b = {};
  if (typeof STATIONS !== 'undefined') STATIONS.forEach(st => st.blocks.forEach(bl => { b[bl.key] = bl.label; Object.entries(bl.units || {}).forEach(([k, v]) => { u[k] = v[1] || (bl.label + ' ' + v[0]); }); }));
  return {u, b};
}
function dxPretty(set, header, rows) {
  const {u, b} = dxNames(), map = set === 'dcsg' ? b : u;
  const head = header.map(h => { const m = /^(\S+)( .*)$/.exec(h); return m && map[m[1]] ? map[m[1]] + m[2] : h; });
  const body = set === 'unit_mu' ? rows.map(r => r.map((v, i) => (i === 1 && u[v] ? u[v] : v))) : rows;
  return [head, body];
}

// ---- hourly MWh by fuel: one day, built here from the hourly averages of station_mw / unit_mw (MWh of an hour = its average MW × 1 h)
const DX_FUELS = ['Coal', 'Lignite', 'Gas', 'Hydro'];
/** Columns of the MWh sheets: [group label, column label, kind, keys] with kind 'v' (a value), 'st' (station total), 'fuel' or 'all'. */
function dxMwhCols(byUnit) {
  const cols = [], st = typeof STATIONS !== 'undefined' ? STATIONS : [];
  DX_FUELS.forEach(fu => {
    const sts = st.filter(x => x.fuel === fu), fk = [];
    sts.forEach(x => {
      if (byUnit) {
        const uk = []; x.blocks.forEach(b => Object.entries(b.units || {}).forEach(([k, v]) => { if (!/^akr/i.test(k)) { uk.push(k); cols.push([fu + ' · ' + x.station, v[1] || (b.label + ' ' + v[0]), 'v', [k]]); } }));
        cols.push([fu + ' · ' + x.station, x.station + ' total', 'st', uk]); fk.push(...uk);
      } else { cols.push([fu, x.station, 'v', [x.station]]); fk.push(x.station); }
    });
    if (sts.length) cols.push([fu, fu + ' total', 'fuel', fk]);
  });
  cols.push(['GSECL', 'GSECL total', 'all', cols.filter(c => c[2] === 'v').flatMap(c => c[3])]);
  return cols;
}
function dxMwh(byUnit, d) {
  const ix = {}; d.header.forEach((h, i) => { const m = /^(.*) MW$/.exec(h); if (m && !/schedule/i.test(h)) ix[m[1]] = i; });
  const cols = dxMwhCols(byUnit), r1 = v => Math.round(v * 10) / 10, hi = d.header.indexOf('Hour');
  const sum = (row, keys) => { let t = 0, any = false; keys.forEach(k => { const v = row[ix[k]]; if (v !== '' && v !== null && v !== undefined && isFinite(v)) { t += +v; any = true; } }); return any ? r1(t) : ''; };
  const rows = d.rows.map(r => { const h = String(r[hi] || '').slice(0, 2), n = String(+h + 1).padStart(2, '0');
    return [h + ':00–' + n + ':00'].concat(cols.map(c => sum(r, c[3]))); });
  const tot = cols.map((c, j) => { const v = rows.map(r => r[j + 1]).filter(x => x !== ''); return v.length ? r1(v.reduce((a, x) => a + x, 0)) : ''; });
  rows.push(['Day total (MWh)'].concat(tot));
  rows.push(['Day total (MU)'].concat(tot.map(v => (v === '' ? '' : Math.round(v) / 1000))));
  const groups = [''].concat(cols.map((c, j) => (j && cols[j - 1][0] === c[0] ? '' : c[0])));
  return {groups, header: ['Hour'].concat(cols.map(c => c[1] + ' MWh')), rows, flat: ['Hour'].concat(cols.map(c => c[0] + ' | ' + c[1] + ' MWh'))};
}

function wDataExp() {
  const s = DX_SETS.find(x => x[0] === DX.set) || DX_SETS[0], daily = s[2] === 'day', one = s[2] === 'oneday';
  if (one) DX.to = DX.from;
  const per = [['yday', 'Yesterday'], ['7', 'Last 7 days'], ['lastweek', 'Last week'], ['month', 'This month'], ['lastmonth', 'Last month']];
  const steps = one ? [['hour', 'Hourly (MWh)']] : daily ? [['day', 'Daily']] : [['15m', '15 minutes'], ['hour', 'Hourly'], ['day', 'Daily']];
  if (!steps.some(x => x[0] === DX.step)) DX.step = steps[steps.length - 1][0];
  const days = Math.round((Date.parse(DX.to) - Date.parse(DX.from)) / 864e5) + 1, over = days > s[3];
  let h = `<div class="card"><h2>Export data <span class="more muted" style="font-weight:500;font-size:11.5px">Excel or CSV, any period</span></h2>
    <label style="display:block;font-size:12px;color:var(--muted)">Data<select class="search" id="dx_set" style="margin:4px 0 0">${DX_SETS.map(x => `<option value="${x[0]}" ${x[0] === DX.set ? 'selected' : ''}>${esc(x[1])}</option>`).join('')}</select></label>
    <div class="note-src" style="margin:4px 0 10px">${esc(s[4])}. Up to ${s[3]} days at a time.</div>
    <div class="chips" style="margin-bottom:8px">${(one ? [['yday', 'Yesterday'], ['today', 'Today so far']] : per).map(([k, l]) => `<button class="chip" data-wact="dxper" data-warg="${k}">${l}</button>`).join('')}</div>
    ${one ? `<label style="font-size:12px;color:var(--muted);display:block">Date<input class="search" id="dx_from" type="date" value="${esc(DX.from)}" style="margin:4px 0 0"></label>` : ''}
    <div style="display:${one ? 'none' : 'grid'};grid-template-columns:1fr 1fr;gap:8px"><label style="font-size:12px;color:var(--muted)">From<input class="search" id="${one ? 'dx_from2' : 'dx_from'}" type="date" value="${esc(DX.from)}" style="margin:4px 0 0"></label>
      <label style="font-size:12px;color:var(--muted)">To<input class="search" id="dx_to" type="date" value="${esc(DX.to)}" style="margin:4px 0 0"></label></div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px"><label style="font-size:12px;color:var(--muted)">Interval<select class="search" id="dx_step" style="margin:4px 0 0">${steps.map(([k, l]) => `<option value="${k}" ${k === DX.step ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <label style="font-size:12px;color:var(--muted)">File<select class="search" id="dx_fmt" style="margin:4px 0 0"><option value="xlsx" ${DX.fmt === 'xlsx' ? 'selected' : ''}>Excel (.xlsx)</option><option value="csv" ${DX.fmt === 'csv' ? 'selected' : ''}>CSV</option></select></label></div>
    ${over ? `<div class="alert err" style="margin:10px 0 0"><span>⚠</span><span>${days} days chosen: at most ${s[3]} for this data. Export it in parts.</span></div>` : ''}
    ${DX.err ? `<div class="alert err" style="margin:10px 0 0"><span>⚠</span><span>${esc(DX.err)}</span></div>` : ''}
    <div style="margin-top:12px">${wBtn(DX.busy ? 'Reading…' : '⤓ Export', 'dxgo', '', true)}</div>
    ${DX.msg ? `<div class="note-src" style="margin-top:8px">${DX.msg}</div>` : ''}</div>`;
  const L = DX.last;
  if (L && L.rows.length) h += `<div class="card"><h2>${esc(L.title)} <span class="more muted" style="font-weight:500;font-size:11.5px">first rows</span></h2><div style="overflow-x:auto"><table class="dt num">
    <tr>${L.header.slice(0, 8).map(x => `<th>${esc(x)}</th>`).join('')}</tr>${L.rows.slice(0, 6).map(r => `<tr>${r.slice(0, 8).map(v => `<td>${typeof v === 'number' ? fmt(v, Math.abs(v) < 100 ? 2 : 1) : esc(v)}</td>`).join('')}</tr>`).join('')}</table></div>
    <div class="note-src">${esc(L.note || '')}</div></div>`;
  return h;
}

async function dxGo() {
  if (DX.busy) return;
  const s = DX_SETS.find(x => x[0] === DX.set) || DX_SETS[0], days = Math.round((Date.parse(DX.to) - Date.parse(DX.from)) / 864e5) + 1;
  if (!DX.from || !DX.to || days < 1) { DX.err = 'Choose the from and to dates.'; return conRender(); }
  if (days > s[3]) { DX.err = `At most ${s[3]} days for this data at a time.`; return conRender(); }
  if (/^coal_/.test(DX.set)) {
    if (typeof RW === 'undefined' || typeof SP === 'undefined') { DX.err = 'The coal pages are not loaded.'; return conRender(); }
    DX.busy = true; DX.err = ''; DX.msg = ''; conRender();
    try {
      RW.xf = DX.from; RW.xt = DX.to;
      if (DX.set === 'coal_stock') await rwXStock();
      else if (DX.set === 'coal_rakes') await rwXRakes();
      else {
        const r = await conCall('rake_receipts', {from: DX.to.slice(0, 4) + '-01-01', to: DX.to});
        if (!r.ok) throw new Error(r.error || 'The rake entries could not be read.');
        RW.date = DX.to; RW.rows = r.data.rows || []; RW.fois = r.data.fois || [];
        rwExportReport();
      }
      DX.msg = 'Coal report prepared for ' + DX.from + ' to ' + DX.to + '.';
    } catch (e) { DX.err = String(e.message || e); }
    DX.busy = false; return conRender();
  }
  DX.busy = true; DX.err = ''; DX.msg = ''; conRender();
  const one = s[2] === 'oneday', byUnit = DX.set === 'unit_mwh';
  if (one) DX.to = DX.from;
  const r = await conCall('data_export', one ? {set: byUnit ? 'unit_mw' : 'station_mw', from: DX.from, to: DX.from, step: 'hour'} : {set: DX.set, from: DX.from, to: DX.to, step: s[2] === 'day' ? 'day' : DX.step});
  DX.busy = false;
  if (!r.ok) { DX.err = /unknown action/i.test(r.error) ? 'The GSECL Connect script has not been updated yet: paste the new Code.gs and deploy a new version.' : r.error; return conRender(); }
  if (one) {
    const d = r.data, m = dxMwh(byUnit, d), title = (byUnit ? 'Unit-wise' : 'Station-wise') + ' hourly generation MWh ' + DX.from;
    const hasAny = m.rows.slice(0, -2).some(row => row.slice(1).some(v => v !== ''));
    DX.last = {title, header: m.header, rows: m.rows, note: (byUnit ? 'GSECL feed unit readings (about every 3 minutes)' : 'SLDC station-wise generation (every 15 minutes)') + '; MWh of an hour = average MW in that hour. Blank = no reading. Akrimota not included.'};
    if (!hasAny) { DX.msg = 'No figures were recorded for this day.'; return conRender(); }
    const name = `GSECL_${DX.set}_${DX.from}`;
    if (DX.fmt === 'csv') csvSave(name, m.flat, m.rows);
    else xlsxSave(name, [{name: (byUnit ? 'Unit-wise MWh ' : 'Station-wise MWh ') + DX.from, rows: [[title], m.groups, m.header].concat(m.rows)},
      {name: 'About', rows: [['GSECL Connect export'], ['Data: ' + title], ['Source: ' + DX.last.note], ['Groups: Coal, Lignite (KLTPS, BLTPS), Gas, Hydro; totals per ' + (byUnit ? 'station, ' : '') + 'fuel and GSECL'], ['Exported: ' + new Date().toLocaleString('en-IN')]]}]);
    DX.msg = `24 hours · ${esc(title)}${d.cut ? ' · <b>' + esc(d.cut) + '</b>' : ''}`;
    return conRender();
  }
  const d = r.data, [head, rows] = dxPretty(DX.set, d.header, d.rows);
  DX.last = {title: d.title, header: head, rows, note: d.note};
  const name = `GSECL_${DX.set}_${d.from}_to_${d.to}_${d.step}`;
  if (!rows.length) { DX.msg = 'No figures were recorded for this period.'; return conRender(); }
  if (DX.fmt === 'csv') csvSave(name, head, rows);
  else xlsxSave(name, [{name: d.title.slice(0, 31), rows: [head].concat(rows)}, {name: 'About', rows: [['GSECL Connect export'], ['Data: ' + d.title], ['Period: ' + d.from + ' to ' + d.to + (d.step ? ' · ' + d.step : '')], ['Source: ' + (d.note || '')], ['Exported: ' + new Date().toLocaleString('en-IN')], ['Akrimota (AKR-1, AKR-2) is not included: not a GSECL station.']]}]);
  DX.msg = `${fmt(rows.length)} rows · ${esc(d.title)} · ${esc(d.from)} to ${esc(d.to)}${d.cut ? ' · <b>' + esc(d.cut) + '</b>' : ''}`;
  conRender();
}
document.addEventListener('change', e => {
  const id = e.target.id; if (!/^dx_/.test(id)) return;
  if (id === 'dx_set') { DX.set = e.target.value; DX.last = null; }
  else if (id === 'dx_from') DX.from = e.target.value; else if (id === 'dx_to') DX.to = e.target.value;
  else if (id === 'dx_step') DX.step = e.target.value; else if (id === 'dx_fmt') DX.fmt = e.target.value;
  DX.err = ''; conRender();
});
document.addEventListener('click', e => {
  const el = e.target.closest && e.target.closest('[data-wact="dxper"],[data-wact="dxgo"]'); if (!el) return;
  e.stopPropagation();
  if (el.dataset.wact === 'dxgo') return dxGo();
  const p = dxPeriod(el.dataset.warg); if (p) { DX.from = dxIso(p[0]); DX.to = dxIso(p[1]); DX.err = ''; conRender(); }
}, true);
