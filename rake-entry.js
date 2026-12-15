// Coal -> Entry -> "Rake entry": one form per rake received, and the register of rakes entered.
// Kept in the RakeReceipts tab of the Google Sheet (actions rake_receipts, save_rake_receipt, delete_rake_receipt).
'use strict';

const RK_SOURCES = ['SECL', 'WCL', 'NCL', 'ACB', 'HIND', 'PHIL', 'PARAS', 'MAHAVIR', 'CPCBL', 'KJSL'];
const RK_PLANTS = ['WTPS', 'GTPS', 'UTPS'];
const RK_NUMBERS = [['rr_weight_mt', 'RR Weight (MT)'], ['tps_weight_mt', 'TPS Weight (MT)']];

const RK = { data: null, busy: false, saving: false, error: '', note: '', draft: null, from: spIso().slice(0, 8) + '01', to: spIso(), plant: '', source: '' };

const rkLock = () => SP.data?.lock || '';
const rkBlank = v => v === null || v === undefined || v === '';
const rkDmy = d => d ? `${d.slice(8, 10)}-${d.slice(5, 7)}-${d.slice(2, 4)}` : '—';
const rkHm = minutes => minutes === null ? '—' : `${Math.floor(minutes / 60)}:${String(Math.round(minutes % 60)).padStart(2, '0')}`;
/** Minutes a rake was held: release minus receipt; null while it has not been released. */
const rkHeld = r => r.release_date && r.release_time ? (new Date(`${r.release_date}T${r.release_time}`) - new Date(`${r.receipt_date}T${r.receipt_time}`)) / 60000 : null;
const rkBtn = (label, act, primary = false) => `<button class="btn" data-ract="${act}" style="${primary ? 'background:var(--accent);color:#fff;border-color:var(--accent)' : 'color:var(--accent)'}">${esc(label)}</button>`;
const rkOutdated = e => /unknown action/i.test(e) ? 'The GSECL Connect script in the Google Sheet has not been updated yet, so rake entries cannot be read or saved. Paste the new Code.gs and deploy a new version.' : e;

async function rkLoad() {
  if (RK.busy || typeof Connect === 'undefined') return;
  RK.busy = true; kRender();
  const r = await conCall('rake_receipts', {from: RK.from, to: RK.to});
  RK.busy = false;
  if (r.ok) { RK.data = r.data; RK.error = ''; } else RK.error = rkOutdated(r.error);
  kRender();
}

/** RR numbers are compared without spaces and case, as the script does. */
const rkRr = v => String(v ?? '').replace(/\s+/g, '').toUpperCase();
/** The entry already holding this RR number, among the rakes read; the script checks the whole register. */
const rkSameRr = d => rkRr(d.rr_no) ? (RK.data?.rows || []).find(r => r.id !== d.id && rkRr(r.rr_no) === rkRr(d.rr_no)) : null;

function rkNew() {
  const lock = rkLock();
  return {id: 0, plant: RK_PLANTS.includes(lock) ? lock : '', source: '', receipt_date: spIso(), receipt_time: '', wagons: '', release_date: '', release_time: '',
    rr_no: '', rr_weight_mt: '', tps_weight_mt: '', remarks: ''};
}

function rkHints(d) {
  const held = d.receipt_date && d.receipt_time && d.release_date && d.release_time ? rkHeld(d) : null;
  const diff = rkBlank(d.rr_weight_mt) || rkBlank(d.tps_weight_mt) ? null : d.tps_weight_mt - d.rr_weight_mt;
  const same = rkSameRr(d);
  return {
    held: held === null ? '' : held < 0 ? '<span class="neg">Release is before receipt.</span>' : `Detention: <b>${rkHm(held)}</b> (h:mm)`,
    diff: diff === null ? '' : `TPS − RR: <b>${fmt(diff, 2)} MT</b>${+d.rr_weight_mt ? ` (${fmt(diff / d.rr_weight_mt * 100, 2)}%)` : ''}`,
    rr: same ? `<span class="neg">This RR number is already entered: ${esc(same.plant)}, ${esc(same.source)}, received ${rkDmy(same.receipt_date)}.</span>` : '',
  };
}

/** FOIS receipts of the chosen TPS not yet entered, seen within 4 days of the receipt date (and of the chosen source). */
function rkFoisList(d) {
  if (!d.plant || d.id) return [];
  const day = x => Date.parse(String(x).slice(0, 10)), at = d.receipt_date ? day(d.receipt_date) : Date.now();
  return (RK.data?.fois || []).filter(f => f.plant === d.plant && !f.entered && Math.abs(day(f.first_seen) - at) <= 4 * 864e5
    && (!d.source || !f.source || f.source === d.source || f.source.startsWith(d.source)));
}

/** One FOIS rake may carry several receipts; picking a receipt fills RR number, RR weight and wagons. */
function rkFoisPick(rr) {
  const d = RK.draft, at = d.receipt_date ? Date.parse(d.receipt_date) : Date.now();
  // an RR number can come back in a later month: take the receipt nearest the entry date
  const f = (RK.data?.fois || []).filter(x => x.rr_no === rr)
    .sort((p, q) => Math.abs(Date.parse(String(p.first_seen).slice(0, 10)) - at) - Math.abs(Date.parse(String(q.first_seen).slice(0, 10)) - at))[0];
  if (!f) return;
  d.rr_no = f.rr_no;
  const w = Number(f.actual_wt) || Number(f.chargeable_wt) || 0;
  d.rr_weight_mt = w ? w : d.rr_weight_mt || '';
  const wg = Number(f.wagons) || 0; if (wg) d.wagons = wg;
  if (!d.source && RK_SOURCES.includes(f.source)) d.source = f.source;
  RK.error = ''; rkShow();
}

function rkForm() {
  const d = RK.draft, lock = rkLock(), hint = rkHints(d), sources = RK.data?.sources || RK_SOURCES;
  const label = (text, control, top = true) => `<label style="display:block;font-size:12px;color:var(--muted)${top ? ';margin-top:10px' : ''}">${text}${control}</label>`;
  const input = (k, type, extra = '') => `<input class="search" id="rk_${k}" data-rk="${k}" type="${type}" value="${esc(rkBlank(d[k]) ? '' : d[k])}" ${extra} style="margin:4px 0 0">`;
  const select = (k, options, extra = '') => `<select class="search" id="rk_${k}" data-rk="${k}" ${extra} style="margin:4px 0 0">${options}</select>`;
  const pick = (k, list, first, name = x => x) => `<option value="">${first}</option>${list.map(x => `<option value="${x}" ${d[k] === x ? 'selected' : ''}>${esc(name(x))}</option>`).join('')}`;
  const num = ([k, text]) => label(text, input(k, 'number', 'inputmode="decimal" step="0.001" min="0" placeholder="0.000"'));
  const two = (a, b) => `<div style="display:grid;grid-template-columns:3fr 2fr;gap:8px">${a}${b}</div>`;
  const note = (id, html) => `<div class="note-src" id="rk_${id}" style="margin-top:4px">${html}</div>`;
  return `<div class="card"><h2>${d.id ? 'Correct rake entry' : 'New rake entry'}</h2>
    ${label('TPS', select('plant', pick('plant', RK_PLANTS, '-- Select TPS --', p => `${p} (${SP_NAME[p]})`), lock ? 'disabled' : ''), false)}
    ${label('Rake (source)', select('source', pick('source', sources, '-- Select source --')))}
    ${two(label('Rake receipt date', input('receipt_date', 'date', `max="${spIso()}"`)), label('Time (hh:mm)', input('receipt_time', 'time')))}
    ${rkFoisList(d).length ? `<div class="note-src" style="margin-top:10px">From FOIS (tap to fill RR number, RR weight and wagons):</div>${rkFoisList(d).map(f => `<button class="btn" data-ract="fois" data-rr="${esc(f.rr_no)}" style="display:block;width:100%;margin:6px 0;padding:8px 10px;text-align:left;line-height:1.45"><div style="color:var(--accent);font-weight:700">RR ${esc(f.rr_no)}${f.rr_date ? ` <span class="muted" style="font-weight:400">· ${esc(f.rr_date)}</span>` : ''}</div><div class="num" style="font-size:12.5px">${f.wagons ? f.wagons + ' wagons' : 'wagons pending'} · ${f.actual_wt ? fmt(f.actual_wt, 1) + ' MT' : 'weight pending'}${f.chargeable_wt ? ' (chargeable ' + fmt(f.chargeable_wt, 1) + ')' : ''}</div>${f.src_short || f.src_name ? `<div style="font-size:12.5px"><b>From:</b> ${esc([f.src_short, f.src_name].filter(Boolean).join(' · '))}${f.src_state ? ` <span class="muted">(${esc(f.src_state)})</span>` : ''}</div>` : ''}${f.consignor_code || f.consignor_name ? `<div style="font-size:12.5px"><b>Consignor:</b> ${esc([f.consignor_code, f.consignor_name].filter(Boolean).join(' · '))}</div>` : ''}<div class="muted" style="font-size:12px">${esc([f.source, f.fnr && 'FNR ' + f.fnr, f.released && 'released'].filter(Boolean).join(' · '))}</div></button>`).join('')}` : (d.id ? '' : `<div class="note-src" style="margin-top:10px">No FOIS receipt found for this station, source and date${(RK.data?.fois || []).length ? '.' : ' yet: FOIS receipts load only after a phone with FOIS access reads the rake list. Type the RR number by hand meanwhile.'}</div>`)}
    ${label('RR Number', input('rr_no', 'text', 'maxlength="30" autocomplete="off" autocapitalize="characters"'))}
    ${note('rrNote', hint.rr)}
    ${label('Wagons (total nos)', input('wagons', 'number', 'inputmode="numeric" step="1" min="1" max="200" placeholder="0"'))}
    ${two(label('Rake release date', input('release_date', 'date', `max="${spIso(1)}"`)), label('Time (hh:mm)', input('release_time', 'time')))}
    <div class="note-src" style="margin-top:4px">Leave both release fields empty while the rake is still being unloaded.</div>
    ${note('held', hint.held)}
    ${RK_NUMBERS.map(num).join('')}
    ${note('diff', hint.diff)}
    ${label('Remarks (optional)', input('remarks', 'text', 'maxlength="300"'))}
    ${d.entered_by ? `<div class="note-src" style="margin-top:6px">Entered by ${esc(d.entered_by)}</div>` : ''}
    <div>${rkBtn(RK.saving ? 'Saving…' : d.id ? 'Save changes' : 'Save', 'save', true)} ${rkBtn(d.id ? 'Cancel' : 'Clear', 'clear')} ${d.id ? rkBtn('Delete', 'delete') : ''}</div></div>`;
}

function rkRegister() {
  const lock = rkLock();
  const rows = rkRows();
  const sum = (list, k) => list.reduce((a, r) => a + (+r[k] || 0), 0);
  const released = rows.filter(r => rkHeld(r) !== null);
  const weighed = rows.filter(r => !rkBlank(r.rr_weight_mt) && !rkBlank(r.tps_weight_mt));
  const rr = sum(weighed, 'rr_weight_mt'), diff = sum(weighed, 'tps_weight_mt') - rr;
  const pct = (d, base) => base ? fmt(d / base * 100, 2) : '—';
  const row = r => {
    const d = rkBlank(r.rr_weight_mt) || rkBlank(r.tps_weight_mt) ? null : r.tps_weight_mt - r.rr_weight_mt;
    return `<tr data-ract="edit" data-rid="${r.id}"><td>${r.plant}</td><td>${esc(r.source)}</td><td>${esc(r.rr_no || '—')}</td><td>${rkDmy(r.receipt_date)} ${r.receipt_time}</td><td>${r.release_date ? `${rkDmy(r.release_date)} ${r.release_time}` : 'Pending'}</td>
      <td>${rkHm(rkHeld(r))}</td><td>${fmt(r.wagons)}</td><td>${spMt(r.rr_weight_mt)}</td><td>${spMt(r.tps_weight_mt)}</td><td>${spMt(d)}</td><td>${d === null ? '—' : pct(d, r.rr_weight_mt)}</td></tr>`;
  };
  const filter = (k, list, all) => `<select class="search" id="rk_f_${k}" style="margin:4px 0 0"><option value="">${all}</option>${list.map(x => `<option value="${x}" ${RK[k] === x ? 'selected' : ''}>${x}</option>`).join('')}</select>`;
  const date = (k, text) => `<label style="display:block;font-size:12px;color:var(--muted)">${text}<input class="search" id="rk_f_${k}" type="date" value="${RK[k]}" style="margin:4px 0 0"></label>`;
  const table = () => `<div style="overflow-x:auto"><table class="gt num">
    <tr><th>TPS</th><th>Rake</th><th>RR No</th><th>Receipt</th><th>Release</th><th>Detention</th><th>Wagons</th><th>RR Wt</th><th>TPS Wt</th><th>Diff</th><th>Diff %</th></tr>
    ${rows.map(row).join('')}
    <tr style="font-weight:700"><td>Total</td><td>${rows.length} rake${rows.length === 1 ? '' : 's'}</td><td></td><td></td><td></td><td>${released.length ? 'avg ' + rkHm(released.reduce((a, r) => a + rkHeld(r), 0) / released.length) : '—'}</td>
      <td>${fmt(sum(rows, 'wagons'))}</td><td>${spMt(sum(rows, 'rr_weight_mt'))}</td><td>${spMt(sum(rows, 'tps_weight_mt'))}</td><td>${weighed.length ? spMt(diff) : '—'}</td><td>${weighed.length ? pct(diff, rr) : '—'}</td></tr></table></div>`;
  return `<div class="card"><h2>Rake register <span class="more muted" style="font-weight:500;font-size:11.5px">tap to correct</span></h2>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">${date('from', 'Received from')}${date('to', 'to')}
      ${lock ? '' : filter('plant', RK_PLANTS, 'All TPS')}${filter('source', RK.data?.sources || RK_SOURCES, 'All sources')}</div>
    <div>${rkBtn(RK.busy ? 'Reading…' : 'Refresh', 'refresh')} ${rkBtn('Export to Excel', 'export')}</div>
    ${rows.length ? table() : spEmpty(RK.busy ? 'Reading the register…' : RK.data ? 'No rakes entered for this period.' : 'The register has not been read.')}
    ${weighed.length ? '<div class="note-src">The difference totals count only rakes with both RR and TPS weights.</div>' : ''}</div>`;
}

/** The register's rows as chosen on screen (station lock, TPS and source filters). */
function rkRows() {
  const lock = rkLock();
  return (RK.data?.rows || []).filter(r => (!lock || r.plant === lock) && (!RK.plant || r.plant === RK.plant) && (!RK.source || r.source === RK.source));
}

function rkExport() {
  if (RK.busy) return alert('The register is still being read. Try again in a moment.');
  if (RK.error || !RK.data) return alert('The register could not be read. Tap Refresh, then export.');
  const rows = rkRows();
  if (!rows.length) return alert('No rakes to export for this selection.');
  const num = v => (v === '' || v === null || v === undefined || !isFinite(Number(v)) ? '' : Number(v));
  const day = iso => (iso ? iso.split('-').reverse().join('-') : '');
  const head = ['TPS', 'Source', 'RR number', 'Receipt date', 'Receipt time', 'Wagons', 'Release date', 'Release time', 'Detention (h:mm)',
    'RR weight MT', 'TPS weight MT', 'Difference MT (TPS - RR)', 'Difference %', 'Remarks', 'Entered by'];
  const body = rows.slice().sort((a, b) => (a.receipt_date + a.receipt_time).localeCompare(b.receipt_date + b.receipt_time)).map(r => {
    const rr = num(r.rr_weight_mt), tps = num(r.tps_weight_mt), both = rr > 0 && tps > 0, held = rkHeld(r);
    return [r.plant, r.source, String(r.rr_no || ''), day(r.receipt_date), r.receipt_time || '', num(r.wagons), day(r.release_date), r.release_time || '',
      held === null ? '' : rkHm(held), rr, tps, both ? Math.round((tps - rr) * 100) / 100 : '', both ? Math.round((tps - rr) / rr * 1e4) / 100 : '',
      r.remarks || '', r.entered_by || ''];
  });
  if ((RK.data.rows || []).length >= 1500) alert('Only the latest 1500 rakes of this period are included. Choose a shorter period for the rest.');
  xlsxSave(`Coal_rakes_${RK.data.from}_to_${RK.data.to}`, [{name: 'Rakes', rows: [head, ...body]}]);
}

/** The body of the Entry tab when "Rake entry" is chosen. */
function sRakeEntry() {
  const lock = rkLock();
  if (lock && !RK_PLANTS.includes(lock)) return `<div class="card">${spEmpty(`Rakes are entered for ${RK_PLANTS.join(', ')} only; your station is ${lock}.`)}</div>`;
  if (!RK.draft) RK.draft = rkNew();
  if (!RK.data && !RK.busy && !RK.error) setTimeout(rkLoad, 0);
  return (RK.error ? `<div class="alert err"><span>⚠</span><span>${esc(RK.error)}</span></div>` : '')
    + (RK.note ? `<div class="alert" style="background:#dcfce7;color:#166534;border-color:#bbf7d0"><span>✓</span><span>${esc(RK.note)}</span></div>` : '')
    + rkForm() + rkRegister();
}

const rkShow = () => { kRender(); window.scrollTo({top: 0}); };

async function rkSave() {
  if (RK.saving) return;
  const d = RK.draft, wagons = Number(d.wagons);
  RK.note = '';
  RK.error = !d.plant ? 'Choose the TPS.'
    : !d.source ? 'Choose the rake source.'
    : !rkRr(d.rr_no) ? 'Enter the RR number.'
    : rkSameRr(d) ? 'This RR number is already entered. Duplicate RR numbers are not allowed.'
    : !d.receipt_date || !d.receipt_time ? 'Enter the receipt date and time.'
    : !Number.isInteger(wagons) || wagons < 1 || wagons > 200 ? 'Wagons must be a whole number from 1 to 200.'
    : !d.release_date !== !d.release_time ? 'Enter both the release date and time, or leave both empty.'
    : d.release_date && rkHeld(d) < 0 ? 'Release cannot be before receipt.' : '';
  if (RK.error) return rkShow();
  RK.saving = true; kRender();
  const {id, entered_by, ...fields} = d;
  const r = await conCall('save_rake_receipt', {id, fields});
  RK.saving = false;
  if (!r.ok) { RK.error = rkOutdated(r.error); return rkShow(); }
  if (d.receipt_date < RK.from) RK.from = d.receipt_date;
  if (d.receipt_date > RK.to) RK.to = d.receipt_date;
  RK.draft = null;
  await rkLoad();
  await spLoad(true);
  RK.note = r.data.message || 'Saved'; rkShow();
}

async function rkDelete() {
  const d = RK.draft;
  if (RK.saving || !d.id || !confirm(`Delete the ${d.source} rake received at ${d.plant} on ${rkDmy(d.receipt_date)} ${d.receipt_time}?`)) return;
  RK.saving = true; RK.note = ''; kRender();
  const r = await conCall('delete_rake_receipt', {id: d.id});
  RK.saving = false;
  if (!r.ok) { RK.error = rkOutdated(r.error); return rkShow(); }
  RK.draft = null;
  await rkLoad();
  await spLoad(true);
  RK.note = r.data.message || 'Deleted'; rkShow();
}

document.addEventListener('click', e => {
  const el = e.target.closest('[data-ract]');
  if (!el) return;
  switch (el.dataset.ract) {
    case 'fois': return rkFoisPick(el.dataset.rr);
    case 'save': return rkSave();
    case 'delete': return rkDelete();
    case 'clear': RK.draft = null; RK.error = ''; RK.note = ''; return kRender();
    case 'refresh': RK.note = ''; return rkLoad();
    case 'export': return rkExport();
    case 'edit': {
      const r = (RK.data?.rows || []).find(x => x.id === +el.dataset.rid);
      if (!r) return;
      RK.draft = Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v === null ? '' : v]));
      RK.error = ''; RK.note = '';
      return rkShow();
    }
  }
});

// What is typed goes straight into the draft, so a redraw of the page never loses it.
document.addEventListener('input', e => {
  const k = e.target.dataset?.rk;
  if (!k || !RK.draft) return;
  RK.draft[k] = e.target.value;
  const hint = rkHints(RK.draft);
  if ($('rk_held')) $('rk_held').innerHTML = hint.held;
  if ($('rk_diff')) $('rk_diff').innerHTML = hint.diff;
  if ($('rk_rrNote')) $('rk_rrNote').innerHTML = hint.rr;
});

document.addEventListener('change', e => {
  const m = /^rk_f_(from|to|plant|source)$/.exec(e.target.id || '');
  if (!m) return;
  const k = m[1];
  if (k === 'plant' || k === 'source') { RK[k] = e.target.value; return kRender(); }
  if (!e.target.value) return;
  RK[k] = e.target.value;
  if (RK.from > RK.to) RK[k === 'from' ? 'to' : 'from'] = RK[k];
  rkLoad();
});
