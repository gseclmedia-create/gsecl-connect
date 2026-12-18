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

// Only the last station and reminder threshold persist. Receipt data stays in memory.
const RQ = {cache:new Map(), pending:new Map(), errors:new Map(), mode:'pending', generation:0, legacy:false, user:null};
function rqUser() {
  try { return String(JSON.parse(Native.account()).emp_no || ''); } catch (_) { return ''; }
}
function rqPref(name, value) {
  try {
    const key = 'rake.' + RQ.user + '.' + name;
    if (value !== undefined) localStorage.setItem(key, value);
    return localStorage.getItem(key) || '';
  } catch (_) { return ''; }
}
function rqStation() {
  const plant = rkLock() || rqPref('station');
  return RK_PLANTS.includes(plant) ? plant : '';
}
const rqKey = d => d.plant + '/' + d.receipt_date;
const rqData = d => RQ.cache.get(rqKey(d));
const rqVisible = () => K.tab === 'entry' && SP.form === 'rake' && !!$('rk_queue');
const rqTime = at => new Date(at).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Kolkata'});
function rqRemember(d) {
  if (!rkLock()) rqPref('station', d.plant);
}
function rqReset() {
  RQ.generation++;
  RQ.cache.clear(); RQ.pending.clear(); RQ.errors.clear();
}
function rkPrefetch() {
  const user = rqUser();
  if (user !== RQ.user) {
    rqReset(); RQ.user = user; RQ.mode = 'pending'; RQ.legacy = false;
    Object.assign(RK,{data:null,draft:null,busy:false,registerError:'',error:'',note:'',plant:'',source:''});
  }
  const d = RK.draft || {plant:rqStation(),receipt_date:spIso()};
  if (RQ.mode !== 'form' && !d.id && !RQ.errors.has(rqKey(d))) rqFetch(d);
}

async function rqFetch(d, force=false) {
  if (!d?.plant || !d.receipt_date || d.id || typeof Connect === 'undefined') return;
  const key = rqKey(d), gen = RQ.generation, plant = d.plant, date = d.receipt_date;
  if (RQ.pending.has(key) || (!force && Date.now() - rqData(d)?.loaded < 60000)) return;
  RQ.pending.set(key,true); RQ.errors.delete(key); rqPaint();
  try {
    let r = RQ.legacy ? null : await conCall('rake_available_rr',{plant,date,refresh:force});
    if (gen !== RQ.generation) return;
    if (!r || (!r.ok && /unknown action/i.test(r.error))) {
      RQ.legacy = true;
      const from = new Date(Date.parse(date)-31*86400000).toISOString().slice(0,10);
      r = await conCall('rake_receipts',{from,to:spIso()});
      if (r.ok) r.data.open = r.data.rows.filter(x => x.plant === plant && !x.release_date);
    }
    if (gen !== RQ.generation) return;
    if (!r.ok) {
      if (r.code === 403 || r.code === 401) RQ.cache.delete(key);
      throw Error(r.error || 'RR refresh failed');
    }
    if (RQ.cache.size >= 8 && !RQ.cache.has(key)) RQ.cache.delete(RQ.cache.keys().next().value);
    RQ.cache.set(key,{...r.data,loaded:Date.now()});
  } catch (e) {
    if (gen === RQ.generation) RQ.errors.set(key,e.message);
  } finally {
    if (gen === RQ.generation) {
      RQ.pending.delete(key);
      if (RK.draft && rqKey(RK.draft) === key) rqPaint();
    }
  }
}

async function rkLoad() {
  if (RK.busy || typeof Connect === 'undefined') return;
  const gen = RQ.generation, from = RK.from, to = RK.to;
  RK.busy = true;
  if ($('rk_register')) $('rk_register').innerHTML = rkRegister();
  const r = await conCall('rake_receipts', {from,to,register_only:true});
  if (gen !== RQ.generation) return;
  RK.busy = false;
  if (from !== RK.from || to !== RK.to) return rkLoad();
  if (r.ok) RK.data = r.data;
  RK.registerError = r.ok ? '' : rkOutdated(r.error);
  if ($('rk_register')) $('rk_register').innerHTML = rkRegister();
  if (RK.draft) rkUpdateHints();
}
function rqPaint() {
  if (!rqVisible() || !RK.draft) return;
  const el = $('rk_queue'), old = $('rk_choices')?.scrollTop || 0;
  el.innerHTML = rqPanel(RK.draft);
  if ($('rk_choices')) $('rk_choices').scrollTop = old;
}
const rqMinutes = r => Math.max(0,Math.floor((Date.now()-Date.parse(r.receipt_date+'T'+r.receipt_time+':00+05:30'))/60000));
const rqLimit = () => Number(rqPref('hours')) || 0;
function rqPanel(d) {
  if (RQ.mode === 'form' || d.id || !d.plant) return '';
  if (!d.receipt_date) return '<div class="note-src">Choose a receipt date.</div>';
  const key = rqKey(d), data = rqData(d), error = RQ.errors.get(key), busy = RQ.pending.has(key);
  const open = data?.open || [], list = rkFoisList(d), limit = rqLimit();
  const late = open.filter(r => limit && rqMinutes(r) >= limit*60).length;
  const missing = open.filter(r => !Number(r.tps_weight_mt)).length;
  const status = busy ? 'Fetching RR numbers…' : error ? 'Refresh failed' : !data ? 'Waiting for receipts' : 'Updated ' + rqTime(data.at || data.loaded) + ' IST';
  const tab = (name,label,n) => `<button type="button" data-ract="${name}" class="${RQ.mode===name?'on':''}">${label} (${data?n:'…'})</button>`;
  return `<div style="display:flex;align-items:center;justify-content:space-between;margin:8px 0"><small class="muted">${status}</small>${busy?'':rkBtn('Refresh','queue')}</div>
    ${error ? '<div class="neg">'+esc(error)+(data?' · Showing saved list':'')+'</div>':''}
    ${RQ.legacy?'<small>Older server · Unloading covers recent entries only.</small>':''}
    <div class="seg" style="grid-template-columns:1fr 1fr;font-size:13px">${tab('pending','Pending entry',list.length)}${tab('open','Unloading',open.length)}</div>
    ${RQ.mode === 'open' ? `<div class="note-src" style="margin:8px 0">${missing} awaiting TPS weight${late?' · '+late+' over limit':''}</div>
    <div id="rk_choices" style="max-height:240px;overflow:auto">${open.map(r => {
      const mins = rqMinutes(r);
      return `<button class="btn" style="display:flex;width:100%;justify-content:space-between;gap:8px;align-items:center;text-align:left;white-space:normal;overflow-wrap:anywhere;margin:5px 0;color:var(--ink);font-size:14px" data-ract="unload" data-rid="${Number(r.id)}">
        <span><b>RR ${esc(r.rr_no)}</b><br><small>${esc(r.source)} · ${rkDmy(r.receipt_date)} ${esc(r.receipt_time)}</small></span>
        <span style="text-align:right" class="${limit && mins>=limit*60?'neg':''}">${rkHm(mins)} held<br><small>${r.fo?.release?'Check release':Number(r.tps_weight_mt)?'Review':'Weight due'} ›</small></span></button>`;
    }).join('') || (data?'No rakes unloading.':'')}</div>` : rkOptions(d)}
    ${RQ.mode!=='form'?rkBtn('+ Manual entry','manual'):''}`;
}
function rqNow(type) {
  const now = Date.now(), d = RK.draft;
  d[type+'_date'] = new Date(now+19800000).toISOString().slice(0,10);
  d[type+'_time'] = rqTime(now);
  if (type==='receipt') rkFilterChanged(d,'receipt_date');
  kRender();
}
function rkCompare(d) {
  const ref = d.fo;
  if (!ref || ref.plant !== d.plant || ref.rr !== rkRr(d.rr_no)) return [];
  return ['receipt','release'].map(k => {
    const actual = d[k+'_date'] && d[k+'_time'] ? d[k+'_date']+' '+d[k+'_time'] : '';
    const refTime = ref[k] || '';
    const ms = t => Date.parse(t.replace(' ','T')+':00+05:30');
    const delta = actual && refTime ? (ms(actual)-ms(refTime))/60000 : NaN;
    return [k==='receipt' ? 'Receipt' : 'Release',refTime,actual,Number.isFinite(delta)?delta:''];
  });
}
function rkTimeColumns(d) {
  const [a,b]=rkCompare(d);
  return a ? [a[1],b[1],a[3],b[3]] : ['','','',''];
}
function rkComparison(d) {
  const rows = rkCompare(d);
  if (!rows.length) return '';
  return '<b>FOIS reference · IST</b>'+rows.map(([k,t,,m]) =>
    '<div>'+k+' · '+esc(t || 'Pending')+' · '+(m===''?'Awaiting time':m===0?'Matches':'<b class="neg">'+(m>0?'+':'')+m+' min</b>')+'</div>').join('')+
    '<small>Receipt uses '+(d.fo.placed?'placement':'first inside sighting')+'. Release is when the rake left the list. Check both against station records.</small>';
}
function rkPrefill(d, ref) {
  d.fo = ref || null;
  if (!ref) return;
  for (const k of ['receipt','release']) {
    if (ref[k] && !d[k+'_time'] && (!d.id || !d[k+'_date'])) {
      [d[k+'_date'], d[k+'_time']] = ref[k].split(' ');
    }
  }
}
function rkTimeReport(d) {
  const rows = rkCompare(d);
  if (rows.length!==2 || rows.some(r=>r[3]==='')) return;
  xlsxSave('Rake_'+rkRr(d.rr_no)+'_'+d.receipt_date,[{name:'Time check', rows:[
    ['TPS','Source','RR','Wagons','RR MT','TPS MT'],[d.plant,d.source,rkRr(d.rr_no),+d.wagons,d.rr_weight_mt||'',d.tps_weight_mt||''],
    ['Event','FOIS (IST)','Station (IST)','Actual minus FOIS (min)'],...rows,
    ['Detention (h:mm)',rkHm(rkHeld(d))],['Receipt basis',d.fo.placed?'Placement':'First inside sighting'],
    ['Release basis','Disappearance from FOIS list'],['Status',rows.some(r=>r[3])?'Station corrected':'Times match'],['Remarks',d.remarks||'']
  ]}]);
}
function rqEdit(r) {
  if (!r || RK.saving) return;
  RK.draft = Object.fromEntries(Object.entries(r).map(([k,v]) => [k,v == null ? '' : v]));
  rkPrefill(RK.draft,r.fo);
  RK.error = RK.note = ''; RQ.mode='form'; rkShow();
}
function rqAfterSave(message) {
  if(typeof rwInvalidateInside==='function') rwInvalidateInside();
  rqReset(); RK.draft = null; RK.busy = false; RK.data = null;
  RK.registerError=''; RQ.mode='pending'; RK.note=message; RK.error=''; rkShow();
  spLoad(true,true);
}
setInterval(() => {
  if (!rqVisible() || document.hidden || RK.saving || !RK.draft) return;
  const d = RK.draft;
  if (!d.id && d.plant && RQ.mode !== 'form' && (typeof appAuto !== 'function' || appAuto())) { rqFetch(d); rqPaint(); }
  if (d.receipt_time && !d.release_date) rkUpdateHints();
},60000);

/** RR numbers are compared without spaces and case, as the script does. */
const rkRr = v => String(v ?? '').replace(/\s+/g, '').toUpperCase();
/** The entry already holding this RR number, among the rakes read; the script checks the whole register. */
const rkSameRr = d => rkRr(d.rr_no) ? (RK.data?.rows || []).find(r => r.id !== d.id && r.receipt_date.slice(0,7) === d.receipt_date.slice(0,7) && rkRr(r.rr_no) === rkRr(d.rr_no)) : null;

function rkNew() {
  return {id: 0, plant: rqStation(), source: '', receipt_date: spIso(), receipt_time: '', wagons: '', release_date: '', release_time: '',
    rr_no: '', rr_weight_mt: '', tps_weight_mt: '', remarks: ''};
}

function rkHints(d) {
  const held = d.receipt_date && d.receipt_time && d.release_date && d.release_time ? rkHeld(d) : null;
  const diff = rkBlank(d.rr_weight_mt) || rkBlank(d.tps_weight_mt) ? null : d.tps_weight_mt - d.rr_weight_mt;
  const same = rkSameRr(d);
  return {
    held: held === null ? (d.receipt_time && d.receipt_date && !d.release_date ? 'Detention so far: <b>'+rkHm(rqMinutes(d))+'</b>' : '') : held < 0 ? '<span class="neg">Release is before receipt.</span>' : `Detention: <b>${rkHm(held)}</b> (h:mm)`,
    diff: diff === null ? '' : `TPS − RR: <b>${fmt(diff, 2)} MT</b>${+d.rr_weight_mt ? ` (${fmt(diff / d.rr_weight_mt * 100, 2)}%)` : ''}`,
    rr: same ? `<span class="neg">This RR number is already entered: ${esc(same.plant)}, ${esc(same.source)}, received ${rkDmy(same.receipt_date)}.</span>` : '',
  };
}

/** FOIS receipts of the chosen TPS not yet entered, seen within 4 days of the receipt date (and of the chosen source). */
function rkFoisList(d) {
  if (!d.plant || d.id) return [];
  const day = x => Date.parse(String(x).slice(0, 10)), at = d.receipt_date ? day(d.receipt_date) : Date.now();
  return (rqData(d)?.fois || []).filter(f => f.plant === d.plant && !f.entered && rkRr(f.rr_no) && Math.abs(day(f.first_seen) - at) <= 4 * 864e5
    && (!d.source || !f.source || f.source === d.source || f.source.startsWith(d.source)));
}

const rkWeight = f => Number(f.actual_wt) || Number(f.chargeable_wt) || 0;

function rkOptions(d) {
  if (d.id || !d.plant) return '';
  const note = msg => `<div class="note-src" style="margin-top:8px">${msg}</div>`;
  if (!rqData(d)) return '';
  const list = rkFoisList(d);
  if (!list.length) return note('No matching RR. Choose manual entry if needed.');
  return `<div id="rk_choices" style="max-height:240px;overflow:auto">${list.map((f,i) => {
      const wt = rkWeight(f);
      const date = f.rr_date || String(f.first_seen).slice(0,10);
      const chosen = rkRr(f.rr_no) === rkRr(d.rr_no);
      return `<button type="button" class="btn" data-ract="fois" data-index="${i}" aria-pressed="${chosen}"
        style="color:var(--ink);font-size:14px;display:flex;align-items:center;justify-content:space-between;gap:6px;width:100%;min-height:50px;margin:3px 0;padding:6px 10px;text-align:left;line-height:1.4;white-space:normal;${chosen ? 'border-color:var(--accent)' : ''}">
        <span style="min-width:0;overflow-wrap:anywhere"><b style="color:var(--accent)">${chosen ? '✓ ' : ''}RR ${esc(f.rr_no)}</b>
        <small class="muted" style="display:block">${esc([f.source || f.src_short, date, f.fo?.release ? 'Released · review' : ''].filter(Boolean).join(' · '))}</small></span>
        <span class="num" style="text-align:right;white-space:nowrap">${wt ? fmt(wt,1) + ' MT' : '— MT'}
        <small class="muted" style="display:block">${Number(f.wagons) || '—'} wagons</small></span></button>`;
    }).join('')}</div>`;
}

// Only update the picker. Rebuilding the register here loses focus and scroll position.
function rkUpdateOptions() { rqPaint(); }

const rkPicked = new WeakMap();

function rkFilterChanged(d, key) {
  if (key === 'plant' && !d.id) rqRemember(d);
  if (key !== 'source' && RQ.mode !== 'form') rqFetch(d);
  const picked = rkPicked.get(d);
  if (picked && (d.plant !== picked.row.plant ||
      (d.source && picked.row.source && !picked.row.source.startsWith(d.source)) ||
      Math.abs(Date.parse(d.receipt_date) - Date.parse(String(picked.row.first_seen).slice(0,10))) > 4*864e5)) {
    // Clear only unchanged FOIS values. Keep manual corrections.
    for (const [field, value] of Object.entries(picked.values)) {
      if (field !== key && d[field] === value) {
        d[field] = '';
        const input = $('rk_' + field);
        if (input) input.value = '';
      }
    }
    rkPicked.delete(d);
  }
  rkUpdateOptions();
}

function rkFoisPick(index) {
  const d = RK.draft;
  const f = d && rkFoisList(d)[index];
  if (!f) return;
  d.receipt_time = d.release_date = d.release_time = '';
  rkPrefill(d,f.fo);
  d.rr_no = f.rr_no;
  d.rr_weight_mt = rkWeight(f) || '';
  d.wagons = Number(f.wagons) || '';
  const values = {rr_no: d.rr_no, wagons: d.wagons, rr_weight_mt: d.rr_weight_mt};
  if ((!d.source || rkPicked.get(d)?.values.source === d.source) && (RK.data?.sources || RK_SOURCES).includes(f.source)) {
    values.source = d.source = f.source;
  }
  rkPicked.set(d, {row: f, values});
  RQ.mode = "form"; RK.error = RK.note = "";
  kRender();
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
  const show = RQ.mode === 'form' || d.id;
  return `<div class="card"><h2>${d.id ? 'Correct rake entry' : 'New rake entry'}</h2>
    ${label('TPS', select('plant', pick('plant', RK_PLANTS, '-- Select TPS --', p => `${p} (${SP_NAME[p]})`), lock ? 'disabled' : ''), false)}
    ${!show && !d.plant ? '<div class="note-src">Select TPS to see available receipts.</div>' : ''}
    ${!show ? label('Receipt date',input('receipt_date','date',`max="${spIso()}"`)) : ''}
    <div id="rk_queue" aria-live="polite">${show?'':rqPanel(d)}</div>
    ${!show ? `<details style="margin-top:12px"><summary>Detention reminder</summary><label>Highlight after hours (0 = off)<input id="rk_hours" class="search" type="number" min="0" max="720" value="${rqLimit()}"></label></details></div>` : `
    ${!d.id ? rkBtn('Back to receipts','back') : ''}
    ${label('Rake (source)', select('source', pick('source', sources, '-- Select source --')))}
    ${two(label('Rake receipt date', input('receipt_date', 'date', `max="${spIso()}"`)), label('Time (hh:mm)', input('receipt_time', 'time')))}
    ${rkBtn('Receive now','receive')}
    ${label('RR Number', input('rr_no', 'text', 'maxlength="30" autocomplete="off" autocapitalize="characters"'))}
    ${note('rrNote', hint.rr)}
    ${label('Wagons (total nos)', input('wagons', 'number', 'inputmode="numeric" step="1" min="1" max="200" placeholder="0"'))}
    ${two(label('Rake release date', input('release_date', 'date', `max="${spIso(1)}"`)), label('Time (hh:mm)', input('release_time', 'time')))}
    ${rkBtn('Release now','release')}<small class="muted"> Leave blank while unloading.</small>
    ${note('held', hint.held)}
    ${note('comparison',rkComparison(d))}
    ${RK_NUMBERS.map(num).join('')}
    ${note('diff', hint.diff)}
    ${label('Remarks (optional)', input('remarks', 'text', 'maxlength="300"'))}
    ${d.entered_by ? `<div class="note-src" style="margin-top:6px">Entered by ${esc(d.entered_by)}</div>` : ''}
    <div id="rk_report">${rkReportButton(d)}</div>
    <div>${rkBtn(RK.saving ? 'Saving…' : d.id ? 'Save changes' : 'Save', 'save', true)} ${rkBtn(d.id ? 'Cancel' : 'Clear', 'clear')} ${d.id ? rkBtn('Delete', 'delete') : ''}</div></div>`}`;
}

function rkRegister() {
  const lock = rkLock();
  const rows = rkRows();
  const missing = rows.filter(r => !Number(r.tps_weight_mt));
  const differences = rows.filter(r => Number(r.rr_weight_mt) && Number(r.tps_weight_mt) && +r.rr_weight_mt !== +r.tps_weight_mt);
  const review = (label,items) => items.length ? `<details style="margin:8px 0"><summary>${label} (${items.length})</summary>
    <div style="max-height:180px;overflow:auto">${items.map(r => `<button class="btn" data-ract="edit" data-rid="${Number(r.id)}" style="color:var(--ink);font-size:13px;display:block;width:100%;text-align:left">
      ${esc(r.plant)} · RR ${esc(r.rr_no)} · ${rkDmy(r.receipt_date)} · ${!Number(r.tps_weight_mt)?'Add weight':fmt(r.tps_weight_mt-r.rr_weight_mt,2)+' MT'}</button>`).join('')}</div></details>` : '';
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
  return `<div class="card">${RK.registerError ? '<div class="neg">'+esc(RK.registerError)+'</div>' : ''}<h2>Rake register <span class="more muted" style="font-weight:500;font-size:11.5px">tap to correct</span></h2>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">${date('from', 'Received from')}${date('to', 'to')}
      ${lock ? '' : filter('plant', RK_PLANTS, 'All TPS')}${filter('source', RK.data?.sources || RK_SOURCES, 'All sources')}</div>
    <div>${rkBtn(RK.busy ? 'Reading…' : 'Refresh', 'refresh')} ${rkBtn('Export to Excel', 'export')}</div>
    ${review('Missing TPS weight',missing)}${review('TPS − RR differences',differences)}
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
    'RR weight MT', 'TPS weight MT', 'Difference MT (TPS - RR)', 'Difference %', 'Remarks', 'Entered by','FOIS receipt IST','FOIS release detected IST','Receipt Δ min','Release Δ min'];
  const body = rows.slice().sort((a, b) => (a.receipt_date + a.receipt_time).localeCompare(b.receipt_date + b.receipt_time)).map(r => {
    const rr = num(r.rr_weight_mt), tps = num(r.tps_weight_mt), both = rr > 0 && tps > 0, held = rkHeld(r);
    return [r.plant, r.source, String(r.rr_no || ''), day(r.receipt_date), r.receipt_time || '', num(r.wagons), day(r.release_date), r.release_time || '',
      held === null ? '' : rkHm(held), rr, tps, both ? Math.round((tps - rr) * 100) / 100 : '', both ? Math.round((tps - rr) / rr * 1e4) / 100 : '',
      r.remarks || '', r.entered_by || '',...rkTimeColumns(r)];
  });
  if ((RK.data.rows || []).length >= 1500) alert('Only the latest 1500 rakes of this period are included. Choose a shorter period for the rest.');
  xlsxSave(`Coal_rakes_${RK.data.from}_to_${RK.data.to}`, [{name: 'Rakes', rows: [head, ...body]}]);
}

/** The body of the Entry tab when "Rake entry" is chosen. */
function sRakeEntry() {
  const lock = rkLock();
  if (lock && !RK_PLANTS.includes(lock)) return `<div class="card">${spEmpty(`Rakes are entered for ${RK_PLANTS.join(', ')} only; your station is ${lock}.`)}</div>`;
  if (RQ.user !== rqUser()) rkPrefetch();
  if (!RK.draft) RK.draft = rkNew();
  if (RQ.mode !== 'form' && !RK.draft.id && !RQ.errors.has(rqKey(RK.draft))) setTimeout(rkPrefetch,0);
  if (!RK.data && !RK.busy && !RK.registerError) setTimeout(() => { if (!RK.data && rqVisible()) rkLoad(); },350);
  return (RK.error ? `<div class="alert err"><span>⚠</span><span>${esc(RK.error)}</span></div>` : '')
    + (RK.note ? `<div class="alert" style="background:#dcfce7;color:#166534;border-color:#bbf7d0"><span>✓</span><span>${esc(RK.note)}</span></div>` : '')
    + rkForm() + `<div id="rk_register">${rkRegister()}</div>`;
}

const rkShow = () => { kRender(); window.scrollTo({top: 0}); };

function rkReportButton(d) {
  const rows = rkCompare(d);
  return rows.length && rows.every(r=>r[3]!=='') ? rkBtn(rows.some(r=>r[3])?'Confirm corrections & export Excel':'Confirm times & export Excel','confirmTimes',true) : '';
}
async function rkSave(report=false) {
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
  if (!RK.error && report && !rkReportButton(d)) RK.error='Complete both times and verify the RR.';
  if (RK.error) return rkShow();
  const snapshot = {...d};
  RK.saving = true; kRender();
  const {id, entered_by, ...fields} = snapshot;
  const r = await conCall('save_rake_receipt', {id, fields, confirm_times:report});
  RK.saving = false;
  if (!r.ok) { RK.error = rkOutdated(r.error); return rkShow(); }
  if (d.receipt_date < RK.from) RK.from = d.receipt_date;
  if (d.receipt_date > RK.to) RK.to = d.receipt_date;
  if (typeof RW !== 'undefined') RW.rows = null;
  rqRemember(snapshot); rqAfterSave(r.data.message || 'Saved');
  if (report && r.data.times_checked) {
    try { rkTimeReport(snapshot); } catch (_) { alert('Saved. Reopen the entry to retry the Excel report.'); }
  } else if (report) alert('Saved. Update DSM Code.gs and refresh the entry to check FOIS times.');

}

async function rkDelete() {
  const d = RK.draft;
  if (RK.saving || !d.id || !confirm(`Delete the ${d.source} rake received at ${d.plant} on ${rkDmy(d.receipt_date)} ${d.receipt_time}?`)) return;
  RK.saving = true; RK.note = ''; kRender();
  const r = await conCall('delete_rake_receipt', {id: d.id});
  RK.saving = false;
  if (!r.ok) { RK.error = rkOutdated(r.error); return rkShow(); }
  rqAfterSave(r.data.message || 'Deleted');
}

document.addEventListener('click', e => {
  const el = e.target.closest('[data-ract]');
  if (!el) return;
  if (RK.saving) return;
  switch (el.dataset.ract) {
    case 'queue': return rqFetch(RK.draft,true);
    case 'pending': case 'open': RQ.mode=el.dataset.ract; return rqPaint();
    case 'unload': return rqEdit(rqData(RK.draft)?.open.find(r => r.id === +el.dataset.rid));
    case 'manual': RQ.mode='form'; return kRender();
    case 'back': RQ.mode='pending'; RK.error=''; RK.draft={...rkNew(),plant:RK.draft.plant,receipt_date:RK.draft.receipt_date}; return kRender();
    case 'receive': return rqNow('receipt');
    case 'release': return rqNow('release');
    case 'fois': return rkFoisPick(el.dataset.index);
    case 'confirmTimes': return rkSave(true);
    case 'save': return rkSave();
    case 'delete': return rkDelete();
    case 'clear': RQ.mode='pending'; RK.draft = null; RK.error = ''; RK.note = ''; return kRender();
    case 'refresh': RK.note = ''; return rkLoad();
    case 'export': return rkExport();
    case 'edit': {
      const r = (RK.data?.rows || []).find(x => x.id === +el.dataset.rid);
      return rqEdit(r);
    }
  }
});

// What is typed goes straight into the draft, so a redraw of the page never loses it.
document.addEventListener('input', e => {
  const k = e.target.dataset?.rk;
  if (!k || !RK.draft) return;
  RK.draft[k] = e.target.value;
  if (['plant', 'source', 'receipt_date'].includes(k)) rkFilterChanged(RK.draft, k);
  if (k === 'rr_no') rkUpdateOptions();
  rkUpdateHints();
});

function rkUpdateHints() {
  const hint = rkHints(RK.draft);
  if ($('rk_comparison')) $('rk_comparison').innerHTML=rkComparison(RK.draft);
  if ($('rk_report')) $('rk_report').innerHTML=rkReportButton(RK.draft);
  if ($('rk_held')) $('rk_held').innerHTML = hint.held;
  if ($('rk_diff')) $('rk_diff').innerHTML = hint.diff;
  if ($('rk_rrNote')) $('rk_rrNote').innerHTML = hint.rr;
}

document.addEventListener('change', e => {
  if (e.target.id === 'rk_hours') {
    rqPref('hours', Math.min(720, Math.max(0,Number(e.target.value)||0)));
    e.target.value = rqLimit(); return rqPaint();
  }
  const field = e.target.dataset?.rk;
  if (RK.draft && ['plant', 'source', 'receipt_date'].includes(field) && RK.draft[field] !== e.target.value) {
    RK.draft[field] = e.target.value;
    rkFilterChanged(RK.draft, field);
    rkUpdateHints();
  }
  const m = /^rk_f_(from|to|plant|source)$/.exec(e.target.id || '');
  if (!m) return;
  const k = m[1];
  if (k === 'plant' || k === 'source') { RK[k] = e.target.value; return kRender(); }
  if (!e.target.value) return;
  RK[k] = e.target.value;
  if (RK.from > RK.to) RK[k === 'from' ? 'to' : 'from'] = RK[k];
  rkLoad();
});
