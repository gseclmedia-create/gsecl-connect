// Super administrator console (Connect › Super admin): everything of the Google Sheet menu that can be done away
// from the Sheet, each task on its own page with its own form, plus the service health, the AppSettings values and
// the recent runs. The forms are described by the service (sa_tasks), so a new task needs only the service script.
// Long tasks run in the background on the service; this page asks for the result every few seconds.
// Uses conCall / conBatch / conRender / conIc / conPageHead / conEmpty / conErr / conSpin from connect.js and
// W_PAGES / wCan / wToolRow from work.js; $, esc, fmt from index.html.

const SA = {view: 'home', cur: '', tasks: null, groups: [], status: null, settings: null, log: [], job: null,
  args: {}, busy: false, loading: false, error: '', result: null, resultOk: true, poll: null, at: 0};
const SA_GROUP_IC = {people: ['idcard', '#2563eb'], checks: ['shield', '#16a34a'], release: ['send', '#d97706'], ai: ['spark', '#7c3aed'], data: ['report', '#0891b2']};
const SA_ADMIN_PAGES = ['admin', 'devreq', 'activity', 'pubcirc', 'pubnews', 'pubnote', 'mgmtrep'];

const saIsSuper = () => { try { return JSON.parse(Native.account() || '{}').role === 'superadmin'; } catch (e) { return false; } };
/** A console page other than its home (Connect then leaves the heading to it). */
const saInner = () => SA.view !== 'home';
const saTask = id => (SA.tasks || []).find(t => t.id === id);
const saWhen = ms => { if (!ms) return ''; const d = new Date(ms); return d.toLocaleDateString('en-IN', {day: '2-digit', month: 'short'}) + ' ' + d.toLocaleTimeString('en-IN', {hour: '2-digit', minute: '2-digit'}); };
const saBtn = (label, act, arg = '', primary = false, disabled = false) => `<button class="btn" data-sact="${act}" data-sarg="${esc(arg)}" ${disabled ? 'disabled' : ''} style="${primary ? 'background:var(--accent);color:#fff;border-color:var(--accent)' : 'color:var(--accent)'}">${esc(label)}</button>`;
const saHead = (title, sub) => `<div class="pg-h"><button class="pg-back" data-sact="home" aria-label="Back">‹</button><div class="pg-t">${esc(title)}${sub ? `<small>${esc(sub)}</small>` : ''}</div></div>`;

// ---------------------------------------------------------------- loading

/** Opening the console: the task list, the health and the background job, in one request (kept 2 minutes). */
async function saOpen(force = false) {
  SA.view = 'home'; SA.error = '';
  if (!saIsSuper() || SA.loading || (!force && SA.tasks && Date.now() - SA.at < 120000)) return;
  SA.loading = true; conRender();
  const [t, st] = await conBatch([['sa_tasks', {}], ['sa_status', {}]]);
  SA.loading = false;
  if (t.ok) { SA.tasks = t.data.tasks || []; SA.groups = t.data.groups || []; SA.log = t.data.log || []; SA.job = t.data.job; SA.at = Date.now(); }
  else SA.error = /unknown action/i.test(t.error || '') ? 'The console needs the updated service script (deploy the new Code.gs).' : t.error;
  if (st.ok) { SA.status = st.data.items || []; SA.job = st.data.job || SA.job; }
  saSrvLoad();
  saSysLoad();
  saPollIfRunning();
  conRender();
}
async function saLoadSettings() {
  SA.busy = true; SA.error = ''; conRender();
  const r = await conCall('sa_settings', {});
  SA.busy = false;
  if (r.ok) SA.settings = r.data.settings || []; else SA.error = r.error;
  conRender();
}
const saRunning = () => SA.job && (SA.job.state === 'queued' || SA.job.state === 'running');
/** While a background task runs, its state is asked for every 4 seconds (only while Connect is on screen). */
function saPollIfRunning() {
  if (!saRunning() || SA.poll) return;
  SA.poll = setInterval(async () => {
    if (!$('v-connect') || !$('v-connect').classList.contains('on')) return;
    const r = await conCall('sa_job', {});
    if (!r.ok) return;
    SA.job = r.data.job;
    if (!saRunning()) { clearInterval(SA.poll); SA.poll = null; SA.at = 0; if (C.tab === 'sa') saOpen(true); }
    if (C.tab === 'sa') conRender();
  }, 4000);
}

// ---------------------------------------------------------------- pages

function saRender() {
  if (!saIsSuper()) return `<div class="card">${conEmpty('The console is for super administrators.')}</div>`;
  if (SA.view === 'task') return saTaskPage();
  if (SA.view === 'settings') return saSettingsPage();
  if (SA.view === 'setting') return saSettingPage();
  if (SA.view === 'log') return saLogPage();
  return saHome();
}

// ---- GSECL server (Oracle Cloud): health, the server-reads switch, the full dashboard (a 15-minute link signed by Google)
async function saSrvLoad() {
  if (SA.srvBusy) return;
  SA.srvBusy = true; SA.srvErr = ''; conRender();
  const r = await conCall('server_status', {});
  SA.srvBusy = false;
  if (r.ok) { SA.srv = r.data; SA.srvAt = Date.now(); } else SA.srvErr = /unknown action/i.test(r.error || '') ? 'Needs the updated service script (deploy the new Code.gs).' : r.error;
  conRender();
}
async function saSrvSwitch(on) {
  const msg = on ? 'Switch server reads ON?\n\nPhones with app 3.32.0 or newer will open ' + ((SA.srv && SA.srv.actions) || []).length + ' reading screens from the GSECL server (Google answers whenever the server does not). Sign-in, saving and the directory stay on Google.'
    : 'Switch server reads OFF?\n\nEvery phone goes back to Google for all screens at its next call.';
  if (!confirm(msg)) return;
  SA.srvBusy = true; conRender();
  const r = await conCall('server_switch', {on: on ? 1 : 0});
  SA.srvBusy = false;
  if (r.ok) { SA.srv = r.data; SA.srvAt = Date.now(); } else SA.srvErr = r.error;
  conRender();
}
async function saSrvDash() {
  if (!SA.srv || !SA.srv.dashboard || Date.now() - (SA.srvAt || 0) > 10 * 60000) await saSrvLoad();   // the link lasts 15 minutes
  const u = SA.srv && SA.srv.dashboard;
  if (!u || !/^https:\/\//.test(u)) return;
  const a = document.createElement('a'); a.href = u; a.target = '_blank'; a.rel = 'noopener noreferrer'; document.body.appendChild(a); a.click(); a.remove();
}
function saSrvRows(s) {
  const h = s.health || {}, mb = b => Math.round((b || 0) / 1048576) + ' MB', gb = b => ((b || 0) / 1073741824).toFixed(1) + ' GB', rows = [];
  const lv = (bad, warn) => bad ? 'bad' : warn ? 'warn' : 'ok';
  if (s.error) rows.push(['bad', 'Server', s.error]);
  if (h.db) rows.push([h.db.ok ? 'ok' : 'bad', 'Database', h.db.ok ? 'Running' : 'Not reachable']);
  if (h.app) { const a = h.app.stats || {}; rows.push([h.app.ok ? 'ok' : 'bad', 'App service', h.app.ok ? `Running · ${a.ok || 0} answered${a.ok ? ' (avg ' + Math.round(a.ms / a.ok) + ' ms)' : ''} · ${a.refused || 0} refused · ${a.failed || 0} sent to Google` : 'Not running — phones use Google']); }
  if (h.mem) { const p = Math.round((h.mem.total - h.mem.avail) * 100 / h.mem.total); rows.push([lv(p > 95, p > 85), 'Memory', `${mb(h.mem.total - h.mem.avail)} of ${mb(h.mem.total)} (${p}%)`]); }
  if (h.disk) { const p = Math.round((h.disk.total - h.disk.free) * 100 / h.disk.total); rows.push([lv(p > 90, p > 75), 'Disk', `${gb(h.disk.total - h.disk.free)} of ${gb(h.disk.total)} (${p}%)`]); }
  if (h.load) { const p = Math.round(h.load[0] / (h.cpus || 1) * 100); rows.push([lv(p > 150, p > 80), 'Processor', `${p}% load · up ${Math.floor((h.uptime_s || 0) / 86400)} days`]); }
  if (h.cert) rows.push([lv(h.cert.days < 7, h.cert.days < 25), 'Certificate', `Valid until ${h.cert.expires} (${h.cert.days} days, renews by itself)`]);
  if (h.mirror) rows.push([lv(h.mirror.last_age_min > 60, h.mirror.last_age_min > 25), 'Mirror of the Sheet', `${h.mirror.tabs} tabs · ${Number(h.mirror.rows).toLocaleString('en-IN')} rows · last update ${h.mirror.last_age_min} min ago${s.mirror_running === false ? ' · NOT scheduled' : ''}`]);
  return rows;
}
function saSrvCard() {
  const s = SA.srv;
  let x = `<div class="card"><h2>GSECL server <span class="more" data-sact="srvload">${SA.srvBusy ? 'Checking…' : 'Check again'}</span></h2>`;
  if (!s) return x + (SA.srvErr ? conErr(SA.srvErr) : conSpin()) + '</div>';
  if (!s.configured) return x + conEmpty('The server mirror is not set up yet (Sheet menu → Server mirror: settings).') + '</div>';
  const rows = saSrvRows(s), bad = rows.filter(r => r[0] === 'bad').length, warn = rows.filter(r => r[0] === 'warn').length;
  x += `<div style="margin:-4px 0 6px"><span class="sa-pill ${bad ? 'bad' : warn ? 'run' : 'ok'}">${bad ? bad + ' need attention' : warn ? warn + ' to look at' : 'Healthy'}</span></div>`;
  x += rows.map(r => `<div class="sa-st"><i class="${r[0]}"></i><div><b>${esc(r[1])}</b><span>${esc(r[2])}</span></div></div>`).join('');
  const sw = s.switched;
  x += `<div class="sa-st"><i class="${s.on ? 'ok' : 'warn'}"></i><div><b>Server reads for the app: ${s.on ? 'ON' : 'OFF'}</b><span>${s.on ? 'Phones with 3.32.0+ open ' + (s.actions || []).length + ' reading screens from the server; Google answers whenever it does not' : 'All phones use Google for every screen'}${sw ? ' · set by ' + esc(conName(sw.name || sw.by)) + ' ' + esc(saWhen(sw.at)) : ''}</span></div></div>`;
  if (s.compare) { const first = String(s.compare).split('\n')[0]; x += `<div class="note-src" style="margin:6px 0">Last comparison with Google: ${esc(first)}</div>`; }
  if (SA.srvErr) x += conErr(SA.srvErr);
  x += `<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">${saBtn(s.on ? 'Switch OFF' : 'Switch ON', 'srvswitch', s.on ? '0' : '1', !s.on, SA.srvBusy)}${saBtn('Open full dashboard', 'srvdash', '', false, SA.srvBusy)}</div></div>`;
  return x;
}

async function saJobStop() {
  const r = await conCall('sa_cancel', {});
  if (r.ok) { SA.job = r.data.job; if (SA.poll) { clearInterval(SA.poll); SA.poll = null; } } else SA.error = r.error;
  conRender();
}

function saJobCard() {
  const j = SA.job;
  if (!j) return '';
  const pill = j.state === 'done' ? '<span class="sa-pill ok">Done</span>' : j.state === 'failed' ? '<span class="sa-pill bad">Failed</span>' : `<span class="sa-pill run">${j.state === 'queued' ? 'Starting…' : 'Running…'}</span>`;
  return `<div class="card"><h2>Background task ${pill}</h2><div style="font-weight:650">${esc(j.label)}</div>
    <div class="muted" style="font-size:12px">Started ${esc(saWhen(j.at))}${j.done_at ? ' · finished ' + esc(saWhen(j.done_at)) : ''}</div>
    ${saRunning() ? '<div class="sync-bar" style="margin:10px 0 0"></div><div style="margin-top:8px">' + saBtn('Stop this task', 'jobstop') + '</div>' : ''}
    ${j.text ? `<div class="sa-res">${esc(j.text)}</div><div style="margin-top:8px">${saBtn('Copy', 'copy', 'job')}</div>` : saRunning() ? '<div class="note-src" style="margin-top:6px">You can leave this page; the task goes on and the result waits here.</div>' : ''}</div>`;
}

// ---------------------------------------------------------------- system power (the whole system OFF / ON)

/** Whether the whole system is OFF, and since when and by whom. */
async function saSysLoad() {
  if (SA.sysBusy) return;
  SA.sysBusy = true; SA.sysErr = ''; conRender();
  const r = await conCall('system_status', {});
  SA.sysBusy = false;
  if (r.ok) SA.sys = r.data; else SA.sysErr = /unknown action/i.test(r.error || '') ? 'Needs the updated service script (deploy the new Code.gs).' : r.error;
  conRender();
}
/** One click turns everything OFF (or back ON): super administrators only, with the password and the Authenticator code. */
async function saSysPower(on) {
  const pw = String(SA.args.sp_pw || ''), code = String(SA.args.sp_totp || '').trim();
  if (!pw || !/^\d{6}$/.test(code)) { SA.sysErr = 'Enter your password and the 6-digit Google Authenticator code.'; return conRender(); }
  const msg = on ? 'Turn the whole system back ON?\n\nApps, web, logbook, the server, the scanner, SLDC / FOIS fetching, reports, e-mails, SMS and the mirror start again.'
    : 'Turn the WHOLE SYSTEM OFF?\n\nEvery app, the web app, the logbook, the Connect server, the Unit 8 scanner, SLDC / FOIS fetching and relay phones, scheduled reports, e-mails, SMS and the mirror stop. Everyone except super administrators sees "Service suspended". No data is deleted.';
  if (!confirm(msg)) return;
  SA.sysBusy = true; SA.sysErr = ''; SA.sysMsg = ''; conRender();
  const r = await conCall('system_power', {on: !!on, password: pw, totp: code});
  SA.sysBusy = false;
  SA.args.sp_pw = ''; SA.args.sp_totp = '';
  if (r.ok) { SA.sysMsg = r.data.message + (r.data.server && r.data.server !== 'told' ? ' (server ' + r.data.server + ')' : ''); SA.sys = null; saSysLoad(); }
  else SA.sysErr = r.error;
  conRender();
}
function saSysCard() {
  const s = SA.sys, off = !!(s && s.system_off);
  let x = `<div class="card" style="border:2px solid ${off ? '#dc2626' : '#fecaca'}"><h2>System power <span class="more" data-sact="sysload">${SA.sysBusy ? 'Checking…' : 'Check again'}</span></h2>`;
  if (!s) return x + (SA.sysErr ? conErr(SA.sysErr) : conSpin()) + '</div>';
  x += `<div class="sa-st"><i class="${off ? 'bad' : 'ok'}"></i><div><b>${off ? 'Whole system is OFF' : 'System is running'}</b><span>${off ? 'Everyone except super administrators sees "Service suspended"' + (s.by ? ' · turned off by ' + esc(s.by) : '') + (s.at ? ' ' + esc(saWhen(s.at)) : '') : 'Apps, web, logbook, server, scanner, SLDC / FOIS, reports, e-mails, SMS and mirror all run'}</span></div></div>`;
  if (SA.sysMsg) x += `<div class="note-src" style="margin:6px 0">${esc(SA.sysMsg)}</div>`;
  if (SA.sysErr) x += conErr(SA.sysErr);
  x += `<label for="saF_sp_pw">Your password</label><input class="search" id="saF_sp_pw" data-sin="sp_pw" type="password" autocomplete="current-password" autocapitalize="off" spellcheck="false" value="${esc(SA.args.sp_pw || '')}">
    <label for="saF_sp_totp">Google Authenticator code</label><input class="search" id="saF_sp_totp" data-sin="sp_totp" inputmode="numeric" maxlength="6" autocomplete="one-time-code" value="${esc(SA.args.sp_totp || '')}">
    <div style="margin-top:10px"><button class="btn" data-sact="syspower" data-sarg="${off ? '1' : '0'}" ${SA.sysBusy ? 'disabled' : ''} style="background:${off ? '#16a34a' : '#dc2626'};color:#fff;border-color:${off ? '#16a34a' : '#dc2626'};font-weight:700">${off ? 'Turn system ON' : 'Turn whole system OFF'}</button></div></div>`;
  return x;
}

function saHome() {
  if (!SA.tasks && !SA.loading && !SA.error) { setTimeout(() => saOpen(true), 0); return conSpin(); }
  if (!SA.tasks) return conErr(SA.error) + (SA.loading ? conSpin() : `<div class="card">${conEmpty('Could not load the console.')}${saBtn('Try again', 'reload', '', true)}</div>`);
  const st = SA.status || [], bad = st.filter(x => x.level === 'bad').length, warn = st.filter(x => x.level === 'warn').length;
  let s = conErr(SA.error);
  s += `<div class="card"><h2>Service health <span class="more" data-sact="reload">${SA.loading ? 'Checking…' : 'Check again'}</span></h2>
    <div style="margin:-4px 0 6px"><span class="sa-pill ${bad ? 'bad' : warn ? 'run' : 'ok'}">${bad ? bad + ' need attention' : warn ? warn + ' to look at' : 'All good'}</span></div>
    ${st.map(x => `<div class="sa-st"><i class="${esc(x.level)}"></i><div><b>${esc(x.label)}</b><span>${esc(x.value)}</span></div></div>`).join('') || conEmpty('No status yet.')}</div>`;
  s += saSysCard();
  s += saJobCard();
  s += saSrvCard();
  const admin = typeof W_PAGES !== 'undefined' ? W_PAGES.filter(p => SA_ADMIN_PAGES.includes(p[0]) && wCan(p[3], p[4])) : [];
  if (admin.length) s += `<div class="card"><h2>Day-to-day administration</h2>${admin.map(p => wToolRow(p, 'tool')).join('')}</div>`;
  SA.groups.forEach(g => {
    const list = SA.tasks.filter(t => t.group === g.id);
    if (!list.length) return;
    const [ic, col] = SA_GROUP_IC[g.id] || ['list', 'var(--accent)'];
    s += `<div class="card"><h2>${esc(g.label)}</h2>${list.map(t => `<div class="tl-row" data-sact="task" data-sarg="${esc(t.id)}" style="--qc:${col}">
      <span class="qi">${conIc(ic, 18)}</span><span class="tx"><b>${esc(t.label)}</b>${t.hint ? `<small>${esc(t.hint)}</small>` : ''}</span>${t.bg ? '<span class="tag">Background</span>' : '<span class="go">›</span>'}</div>`).join('')}</div>`;
  });
  s += `<div class="card"><h2>Settings and history</h2>
    <div class="tl-row" data-sact="settings" style="--qc:#475569"><span class="qi">${conIc('gear', 18)}</span><span class="tx"><b>App settings</b><small>FOIS, SLDC, relay phones, report e-mails, holidays, DSM factors and more (AppSettings tab)</small></span><span class="go">›</span></div>
    <div class="tl-row" data-sact="log" style="--qc:#475569"><span class="qi">${conIc('list', 18)}</span><span class="tx"><b>Recent runs</b><small>Who ran which task, when, and the result</small></span><span class="go">›</span></div></div>
    <div class="note-src">Made in the Google Sheet menu only: a new SIMS / PNP shared key (shown once there), editing tabs by hand, and imports that need a tab pasted first. Every run here is recorded in Login activity.</div>`;
  return s;
}

function saField(f) {
  const id = 'saF_' + f.k, v = SA.args[f.k] ?? '', lab = `<label for="${id}">${esc(f.label)}${f.req ? ' *' : ''}</label>`;
  if (f.type === 'select') return lab + `<select class="search" id="${id}" data-sin="${esc(f.k)}"><option value="">Choose…</option>${(f.options || []).map(([val, l]) => `<option value="${esc(val)}" ${val === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
  if (f.type === 'secret') return lab + `<input class="search" id="${id}" data-sin="${esc(f.k)}" type="password" autocomplete="new-password" autocapitalize="off" spellcheck="false" value="${esc(v)}" placeholder="Paste here (never shown again)">`;
  if (f.type === 'emp') {
    const e = (C.dir?.employees || []).find(x => x.emp_no === String(v).trim());
    return lab + `<input class="search" id="${id}" data-sin="${esc(f.k)}" inputmode="numeric" autocomplete="off" value="${esc(v)}" placeholder="e.g. 12345" style="margin-bottom:4px">
      <div class="muted" id="${id}_who" style="font-size:12px;margin:0 0 12px">${e ? esc(conName(e.full_name) + ' · ' + [e.designation, e.station_short || e.station].filter(Boolean).join(' · ')) : v ? 'Not in the directory on this phone' : ''}</div>`;
  }
  return lab + `<input class="search" id="${id}" data-sin="${esc(f.k)}" type="${f.type === 'tel' ? 'tel' : 'text'}" autocomplete="off" value="${esc(v)}">`;
}

function saTaskPage() {
  const t = saTask(SA.cur);
  if (!t) { SA.view = 'home'; return saHome(); }
  const g = (SA.groups.find(x => x.id === t.group) || {}).label || '';
  const blocked = t.bg && saRunning();
  return saHead(t.label, g) + conErr(SA.error) + `<div class="card sa-f">
      ${t.hint ? `<div class="muted" style="font-size:13px;margin-bottom:12px">${esc(t.hint)}</div>` : ''}
      ${(t.fields || []).map(saField).join('')}
      <div class="sa-run">${saBtn(SA.busy ? 'Working…' : t.bg ? 'Start in the background' : 'Run now', 'run', t.id, true, SA.busy || blocked)}
        ${t.bg ? '<span class="sa-pill">Runs on the service, up to a few minutes</span>' : ''}</div>
      ${blocked ? `<div class="note-src" style="margin-top:8px">"${esc(SA.job.label)}" is still running; this can start when it is done.</div>` : ''}
      ${SA.result !== null ? `<div class="sa-res" style="${SA.resultOk ? '' : 'border-color:var(--forced)'}">${esc(SA.result)}</div><div style="margin-top:8px">${saBtn('Copy', 'copy', 'result')}</div>` : ''}
    </div>` + (t.bg && SA.job && SA.job.id === t.id ? saJobCard() : '');
}

function saSettingsPage() {
  const head = saHead('App settings', 'AppSettings tab of the Google Sheet');
  if (!SA.settings) return head + conErr(SA.error) + (SA.busy ? conSpin() : '');
  return head + conErr(SA.error) + `<div class="card">${SA.settings.map(x => `<div class="tl-row" data-sact="setting" data-sarg="${esc(x.key)}" style="--qc:${x.secret ? '#b45309' : '#475569'}">
      <span class="qi">${conIc(x.secret ? 'key' : 'gear', 18)}</span><span class="tx"><b>${esc(x.key)}</b><small>${esc(x.secret ? (x.set ? 'Set (hidden)' : 'Not set') : x.value || 'Not set')}</small></span><span class="go">›</span></div>`).join('')}</div>
    <div class="note-src">Passwords are written here but never shown again. Values take effect at once.</div>`;
}

function saSettingPage() {
  const x = (SA.settings || []).find(y => y.key === SA.cur);
  if (!x) { SA.view = 'settings'; return saSettingsPage(); }
  const v = SA.args.value ?? (x.secret ? '' : x.value);
  return `<div class="pg-h"><button class="pg-back" data-sact="settings" aria-label="Back">‹</button><div class="pg-t">${esc(x.key)}<small>App setting</small></div></div>` + conErr(SA.error) + `<div class="card sa-f">
    <div class="muted" style="font-size:13px;margin-bottom:12px">${esc(x.note || '')}</div>
    <label for="saF_value">${x.secret ? 'New value' + (x.set ? ' (one is set now)' : '') : 'Value'}</label>
    ${x.secret ? `<input class="search" id="saF_value" data-sin="value" type="password" autocomplete="new-password" autocapitalize="off" spellcheck="false" value="${esc(v)}">`
      : `<textarea class="search" id="saF_value" data-sin="value" rows="3" autocapitalize="off" spellcheck="false" style="resize:vertical">${esc(v)}</textarea>`}
    <div class="sa-run">${saBtn(SA.busy ? 'Saving…' : 'Save', 'setsave', x.key, true, SA.busy)}${x.set ? saBtn('Clear', 'setclear', x.key) : ''}</div>
    ${SA.result !== null ? `<div class="sa-res">${esc(SA.result)}</div>` : ''}</div>`;
}

function saLogPage() {
  return saHead('Recent runs', 'The last 15 console tasks') + `<div class="card">${SA.log.length ? SA.log.map(l => `<div class="sa-st"><i class="${l.ok ? '' : 'bad'}"></i><div><b>${esc(l.label)}</b>
    <span>${esc(saWhen(l.at))} · ${esc(l.name || l.by)}${l.text ? ' · ' + esc(l.text.slice(0, 160)) : ''}</span></div></div>`).join('') : conEmpty('Nothing run from the app yet.')}</div>`;
}

// ---------------------------------------------------------------- actions

async function saRun(id) {
  const t = saTask(id);
  if (!t || SA.busy) return;
  const miss = (t.fields || []).find(f => f.req && !String(SA.args[f.k] || '').trim());
  if (miss) { SA.error = 'Fill in: ' + miss.label; return conRender(); }
  if (t.confirm && !confirm(t.confirm)) return;
  SA.busy = true; SA.error = ''; SA.result = null; conRender();
  const r = await conCall('sa_run', {id, args: SA.args});
  SA.busy = false;
  (t.fields || []).filter(f => f.type === 'secret').forEach(f => { SA.args[f.k] = ''; });      // a key is not kept on the page
  if (r.ok) { SA.result = r.data.text || 'Done.'; SA.resultOk = true; if (r.data.job) { SA.job = r.data.job; saPollIfRunning(); } SA.at = 0; }
  else { SA.result = r.error; SA.resultOk = false; }
  conRender();
}
async function saSettingSave(key, value) {
  SA.busy = true; SA.error = ''; SA.result = null; conRender();
  const r = await conCall('sa_setting_put', {key, value});
  SA.busy = false;
  if (r.ok) { SA.result = r.data.message; SA.args = {}; await saLoadSettings(); SA.view = 'setting'; } else SA.error = r.error;
  conRender();
}
function saCopy(text) {
  try { if (typeof Connect !== 'undefined' && Connect.copyText) return Connect.copyText(text); } catch (e) { /* the browser below */ }
  try { navigator.clipboard.writeText(text); } catch (e) { /* not available */ }
}

document.addEventListener('click', e => {
  const el = e.target.closest('[data-sact]');
  if (!el) return;
  const arg = el.dataset.sarg || '', go = (view, cur = '') => { SA.view = view; SA.cur = cur; SA.args = {}; SA.result = null; SA.error = ''; conRender(); window.scrollTo({top: 0}); };
  switch (el.dataset.sact) {
    case 'home': return go('home');
    case 'reload': SA.at = 0; return saOpen(true);
    case 'task': return go('task', arg);
    case 'run': return saRun(arg);
    case 'settings': go('settings'); return SA.settings ? null : saLoadSettings();
    case 'setting': return go('setting', arg);
    case 'setsave': return saSettingSave(arg, SA.args.value ?? ((SA.settings || []).find(x => x.key === arg) || {}).value ?? '');
    case 'setclear': if (confirm('Clear ' + arg + '?')) return saSettingSave(arg, '');
      return;
    case 'log': return go('log');
    case 'srvload': return saSrvLoad();
    case 'jobstop': return saJobStop();
    case 'srvswitch': return saSrvSwitch(arg === '1');
    case 'srvdash': return saSrvDash();
    case 'sysload': return saSysLoad();
    case 'syspower': return saSysPower(arg === '1');
    case 'copy': return saCopy(arg === 'job' ? (SA.job && SA.job.text) || '' : SA.result || '');
  }
});
// Typing keeps the value without redrawing (the keyboard stays up); the employee's name shows under the number.
document.addEventListener('input', e => {
  const k = e.target.dataset?.sin;
  if (!k) return;
  SA.args[k] = e.target.value;
  const who = $(e.target.id + '_who');
  if (who) { const p = (C.dir?.employees || []).find(x => x.emp_no === e.target.value.trim()); who.textContent = p ? conName(p.full_name) + ' · ' + [p.designation, p.station_short || p.station].filter(Boolean).join(' · ') : e.target.value ? 'Not in the directory on this phone' : ''; }
});
document.addEventListener('change', e => { const k = e.target.dataset?.sin; if (k) SA.args[k] = e.target.value; });

if (typeof module !== 'undefined') module.exports = {SA, saRender, saHome, saTaskPage};
