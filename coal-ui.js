(function coalWorkspace(){
 if(!window.COAL_APP)return;
 const style=document.createElement('style');
 style.textContent=`
 html.coal-app,html.coal-app body{background:#f1f4ef;color:#163833;--accent:#057363;--accent2:#164d46;--coal:#b86516;--line:#dae3dd;--card:#fff;--muted:#617570;--text:#14322f;--bg:#f1f4ef;--ink:#103b36;color-scheme:light;font-family:system-ui,sans-serif}
 .coal-app body{padding:0 0 calc(85px + env(safe-area-inset-bottom))!important;margin:0}
 .coal-app .hero,.coal-app #nav,.coal-app #qfoot,.coal-app #genTabs,.coal-app #alerts,.coal-app .view:not(#v-coal),.coal-app .dp-bg,.coal-app #coalBody>.chips{display:none!important}
 .coal-app main{padding:0 13px!important;margin:0 auto!important;max-width:1100px;width:100%;box-sizing:border-box}
 #cc-head,#cc-nav,#cc-menu,.cc-home{font:14px system-ui;color:#153d37}
 #cc-head,#cc-nav,.cc-flex{display:flex;align-items:center;justify-content:space-between;gap:10px}
 #cc-head{position:sticky;top:0;z-index:105;background:#103b36;color:white;padding:14px max(15px,calc((100% - 1074px)/2));margin:0 0 14px}
 #cc-head button[hidden]{display:none} #cc-head strong{font-size:18px;letter-spacing:-.4px}
 #cc-head small,.cc-hero small{display:block;color:#b9ddd1;font-size:11px}
 .coal-app button{cursor:pointer;font-family:inherit}
 .cc-btn,#cc-head button,#cc-nav button,#cc-menu button{border:0;background:transparent;color:inherit;border-radius:12px;min-height:44px;font-weight:650}
 #cc-head button{background:#24544d;width:44px;display:grid;place-items:center}
 #cc-nav{position:fixed;bottom:0;left:0;right:0;z-index:110;background:white;border-top:1px solid #d5e1db;padding:7px max(5px,calc((100% - 750px)/2)) calc(7px + env(safe-area-inset-bottom));gap:3px}
 #cc-nav button{flex:1;padding:6px 1px;font-size:11px;display:grid;justify-items:center;gap:3px}
 #cc-nav .active,#cc-menu .active{background:#daf2e6;color:#006452}
 #cc-menu{margin:0 auto 0 0;border:none;width:min(330px,86vw);height:100dvh;max-height:none;padding:20px 14px;background:#fff}
 #cc-menu::backdrop{background:#0e282697}
 #cc-menu button{display:flex;align-items:center;gap:14px;width:100%;font-size:15px;padding:12px;text-align:left}
 #cc-menu h3,.cc-home h3{font-size:16px;letter-spacing:-.3px;margin:0}
 .cc-home{display:grid;gap:12px;width:100%;min-width:0}
 .cc-hero{position:relative;overflow:hidden;background:linear-gradient(115deg,#0a493f,#126959);color:white;padding:19px;border-radius:20px}
 .cc-hero strong{font-size:clamp(27px,7vw,40px);letter-spacing:-1px;font-variant-numeric:tabular-nums}
 .cc-hero .cc-line{position:absolute;width:36%;right:12px;top:32px}
 .cc-tag{font-size:10px;letter-spacing:1.3px;font-weight:750;text-transform:uppercase}
 .cc-hero .cc-flex{margin-top:17px;border-top:1px solid #ffffff35;padding-top:12px}
 .cc-hero b{font-size:16px}
 .cc-pair{display:grid;grid-template-columns:1fr 1fr;gap:10px}
 .cc-home .cc-btn{background:#fff;border:1px solid #dae4de;text-align:left;padding:14px;display:flex;gap:10px;align-items:center;justify-content:space-between;font-size:13px}
 .cc-btn b{display:block;font-size:24px}
 .cc-home .cc-entry{background:#ffbb55;color:#352815;border:0}
 .cc-panel,.coal-app #coalBody .card{background:white;color:#163833;border:1px solid #dfe7e0;border-radius:17px;padding:15px;box-shadow:0 3px 7px #16383304;min-width:0}
 .cc-row{display:grid;grid-template-columns:65px 1fr 76px;gap:9px;align-items:center;padding:13px 0;border-bottom:1px solid #edf2ee;font-size:12px}
 .cc-row:last-child{border:0}.cc-row span:last-child{text-align:right;font-weight:700}
 .cc-track{height:7px;background:#edf2ee;border-radius:6px;margin-top:6px;overflow:hidden}
 .cc-track i{display:block;height:100%;border-radius:6px}
 .cc-home .cc-note{font-size:11px;color:#5c706a;line-height:1.6}
 .coal-app #coalBody h2{color:#143d36;font-size:15px;text-transform:none;letter-spacing:0}
 .coal-app #coalBody .gt th{background:#e6f0eb;color:#27554b;font-size:11px}
 .coal-app #coalBody .gt td{padding:11px 7px}
 .coal-app #coalBody .seg,.coal-app #coalBody .chip{background:#edf3ef;color:#194c44}
 .coal-app #coalBody .seg button.on,.coal-app #coalBody .chip.on{background:#096b5e;color:white}
 .coal-app #coalBody .btn,.coal-app #coalBody input,.coal-app #coalBody select{border-radius:10px;min-height:40px}
 .coal-app #coalBody .tstats>div{background:#f2f7f4;border-radius:12px}
 @media(min-width:800px){.cc-home{grid-template-columns:1fr 1fr;align-items:start}.cc-stations{grid-column:2;grid-row:1/3}.cc-stations.cc-lig{grid-row:3/5}.cc-home>*:not(.cc-stations){grid-column:1}}
 `;
 document.head.append(style);
 document.title='GSECL Coal';
 const icons={gcv:'M9 3h6 M10 3v7L4 20h16L14 10V3 M8 14h8',home:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',stock:'M3 21V8l9-5 9 5v13H3z M7 21V11h10v10 M7 15h10',rakes:'M2 7h20l-3 10H5z M7 20h1 M16 20h1 M6 7l5-4 6 4',entry:'M12 5v14 M5 12h14',more:'M3 6h18 M3 12h18 M3 18h18',refresh:'M20 10a8 8 0 1 0-1 7 M20 4v6h-6',next:'M9 5l7 7-7 7',close:'M6 6l12 12 M6 18L18 6'};
 const icon=k=>`<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[k]||icons.next}"/></svg>`;
 document.body.insertAdjacentHTML('afterbegin',`<div id="cc-head"><button data-cc="more" aria-label="Menu">${icon('more')}</button><img src="gsecl_logo.png" alt="GSECL" width="42" height="42" style="object-fit:contain;border-radius:12px;background:white;padding:4px;box-sizing:border-box"><div style="flex:1"><strong>GSECL Coal</strong><small id="cc-label">Operations</small></div><button data-cc="refresh" aria-label="Refresh">${icon('refresh')}</button></div><dialog id="cc-menu"></dialog><div id="cc-nav"></div>`);
 const box=$('coalBody'), menu=$('cc-menu'), labels={home:'Overview',stock:'Stock',gcv:'GCV',sum:'Rail summary',rakes:'Rakes',entry:'Entry',more:'More',act:'Activity',fc:'Forecast',ind:'Indents',route:'Routes',map:'Map'};
 let access=null;
 const railCode={UTPS:'UKAI',STPS:'SIKKA',GTPS:'GTPS',WTPS:'WTPS'};
 const isCorporate=()=>access?.station==='CO';
 const activeRail=()=>!!access?.rail && (isCorporate()||!!railCode[access.station]);
 const defaultCan=appCan;
 appCan=function(module,how='view'){
   if(module==='rakes')return activeRail();
   if(module==='coal')return !!access?.stock && (how!=='edit'||access.edit===true);
   return defaultCan(module,how);
 };
 const originalCache=conSaved;
 conSaved=function(key){return key==='coal_data'?null:originalCache(key);};
 const allRail=kRefresh, loadRail=kLoadCached, liveRail=window.kLiveFois;
 const emptyRail=()=>({rakes:[],indents:[],last_sync:''});
 kLoadCached=function(){
   if(activeRail()&&isCorporate())return loadRail();
   K.data=emptyRail();
 };
 window.kLiveFois=function(copy){if(activeRail()&&isCorporate())liveRail(copy);};
 kRefresh=async function(){
   if(!activeRail()||K.busy)return;
   if(isCorporate())return allRail();
   K.busy=true; K.error=''; kRender();
   const res=await conCall('coal_rail');
   K.busy=false;
   if(res.ok && res.data?.station===access?.station){
     const q=res.data.position, only=a=>(a||[]).filter(r=>r.station_to===railCode[access.station]||r.station_to===access.station);
     K.data={last_sync:q.last_sync,rakes:only(q.rakes),indents:only(q.indents)};
     K.relayAt=res.data.at; K.events=null;
   }else{K.error=res.error||'Railway position unavailable';K.data=emptyRail();K.relayAt=0;}
   kRender();
 };
 const allowed=()=>APP_SOLAR_ONLY?[]:kTabs().map(t=>t[0]).concat(access?.stock?['gcv']:[]);
 const can=k=>allowed().includes(k);
 const renderOriginal=kRender;
 // Keep the station overview current without refreshing open forms.
 setInterval(()=>{
   if(document.hidden || K.tab!=='home' || !can('stock') || SP.busy || SP.saving || !appAuto())return;
   const seconds=spInterval();
   if(seconds && Date.now()-(SP.last||0)>=seconds*1000)spLoad(true,true);
 },15000);
 const num=v=>v==null||!Number.isFinite(+v)?'—':Math.round(v).toLocaleString('en-IN');
 function overview(){
   const list=allowed();
   if(!list.length)return '<div class="card">This account has no coal or railway access. Contact your station administrator.</div>';
   let h='';
   if(can('stock')){
     if(!SP.data)h+='<div class="cc-panel">Waiting for stock records…</div>';
     for(const lig of [false,true]){
     const plants=(SP.data?.plants||[]).filter(p=>spLignite(p)===lig);
     if(!plants.length)continue;
     const all=spStock().filter(r=>plants.includes(r.plant)), date=all.map(x=>x.date).sort().pop(),rows=all.filter(r=>r.date===date);
     const sum=(a,k)=>a.length&&a.every(r=>r[k]!=null&&r[k]!==''&&Number.isFinite(+r[k]))?a.reduce((s,r)=>s+Number(r[k]),0):null;
     const trend=[...new Set(all.map(r=>r.date))].sort().slice(-14).map(d=>all.filter(r=>r.date===d)).filter(a=>a.length===plants.length).map(a=>sum(a,'end_stock')).filter(x=>x!=null);
     const lo=Math.min(...trend),hi=Math.max(...trend);
     const trace=trend.map((v,i)=>`${i*140/(trend.length-1)},${45-39*(v-lo)/(hi-lo||1)}`).join(' ');
     h+=`<div class="cc-hero" style="${lig?'background:linear-gradient(110deg,#503728,#855037)':''}"><div class="cc-tag">${lig?'Lignite':'Coal'} · MT</div><strong>${num(sum(rows,'end_stock'))}</strong>
     <small>${date?spDate(date)+' · '+rows.length+'/'+plants.length+' sites':SP.busy?'Loading stock…':'No stock figures'}</small>
     ${trend.length>1?`<svg class="cc-line" viewBox="-2 0 146 69"><path d="M0 52H140" stroke="#ffffff38"/><polyline points="${trace}" fill="none" stroke="#ffca70" stroke-width="3" stroke-linejoin="round"/><text x="0" y="66" fill="#d7f4e8" font-size="10">${trend.length} stock reports</text></svg>`:''}
     <div class="cc-flex">${[['Receipt','receipt'],['Consumption','consumption']].map(([l,k])=>`<div><small>${l} · MT</small><b>${num(sum(rows,k))}</b></div>`).join('')}<div><small>Below 5 days</small><b>${rows.length?rows.filter(r=>r.availability_days!=null&&r.availability_days<5).length:'—'}</b></div></div></div>`;
     if(SP.error&&!lig)h+=`<div class="alert err">${esc(SP.error)}</div>`;
     if(plants.length)h+=`<div class="cc-panel cc-stations ${lig?'cc-lig':''}"><div class="cc-flex"><h3>${lig?'Lignite':'Coal'} station cover</h3><span class="cc-note">Stock in MT</span></div><p class="cc-note">Bars show up to 15 days of supply. Amber below 10 days, red below 5.</p>${plants.map(p=>{
       const r=rows.find(x=>x.plant===p),d=r?.availability_days,c=d<5?'#c4492d':d<10?'#cd8214':'#078677';
       return `<div class="cc-row"><b>${esc(p)}</b><div>${num(r?.end_stock)}<div class="cc-track"><i style="width:${Math.min(100,Math.max(0,Number(d)||0)*100/15)}%;background:${c}"></i></div></div><span style="color:${d==null?'#697971':c}">${d==null?'Pending':fmt(d,1)+' days'}</span></div>`;
     }).join('')}</div>`;
   }
   }
   if(can('gcv'))h+='<button class="cc-btn" data-cc="gcv">GCV register &amp; analysis ›</button>';
   if(can('rakes')){
     const inside=kRakes().filter(kInside).length;
     h+=`<div class="cc-pair">${[['Inside station',inside,'Inside'],['In transit',kRakes().length-inside,'In Pipeline']].map(([label,n,status])=>`<button class="cc-btn" data-kact="status" data-karg="${status}"><span>${label}<b>${K.data?.last_sync?num(n):'—'}</b></span>${icon('rakes')}</button>`).join('')}</div><div class="cc-note">FOIS · ${K.busy?'Refreshing…':esc(K.error||K.data?.last_sync||'Awaiting railway data')}${K.relayAt?' · Shared snapshot':''}</div>`;
   }
   if(can('entry'))h+=`<div class="cc-pair">${RK_PLANTS.length?`<button class="cc-btn cc-entry" data-cc="rakeEntry">Rake entry ${icon('entry')}</button>`:''}<button class="cc-btn" data-cc="stockEntry">Stock entry ${icon('entry')}</button></div>`;
   if(can('sum'))h+=`<button class="cc-btn" data-cc="sum">Rail summary &amp; detention ${icon('next')}</button>`;
   return `<div class="cc-home">${h}</div>`;
 }
 function button(k){return `<button data-cc="${k}" class="${K.tab===k?'active':''}">${icon(k)}${labels[k]}</button>`;}
 kRender=function(){
   if(!$('v-coal').classList.contains('on'))return;
   if(!access)return;
   if(!can(K.tab))K.tab='home';
   $('cc-label').textContent=(isCorporate()?'Corporate Office':access?.station||'')+' · '+(K.detail?'Journey details':labels[K.tab]);
   $('cc-nav').innerHTML=['home',...['stock','rakes','gcv','entry'].filter(can),'more'].map(button).join('');
   $('cc-head').querySelector('[data-cc="refresh"]').hidden=K.tab==='entry';
   if(K.tab==='gcv'){if(!$('cvroot'))cvOpen();return;}
   if(K.tab==='home'&&!K.detail)box.innerHTML=overview();
   else renderOriginal();
 };
 function navigate(k){
   if(k==='retry')return verifyLocation();
   if(k==='more'){
     menu.innerHTML=`<div class="cc-flex"><img src="gsecl_logo.png" alt="GSECL" width="42" height="42" style="object-fit:contain;border-radius:12px;background:white;padding:4px;box-sizing:border-box"><h3 style="flex:1">GSECL Coal</h3><button data-cc="close" style="width:auto" aria-label="Close">${icon('close')}</button></div>${['home',...allowed()].map(button).join('')}<hr><button data-cc="out">Sign out</button>`;
     menu.showModal();return;
   }
   menu.close();
   if(k==='out')return $('accOut').click();
   if(k==='close')return;
   if(k==='refresh'){
     if(K.tab==='gcv'){if(!$('cvForm'))cvOpen();return;}
     if(K.tab==='entry')return;
     if(can('stock'))spLoad(true);
     if(can('rakes'))kRefresh();
     return;
   }
   if(k==='stockEntry'||k==='rakeEntry'){if(!can('entry'))return;SP.form=k==='rakeEntry'?'rake':'stock';k='entry';}
   if(k!=='home'&&!can(k))return;
   if(K.tab==='gcv'&&$('cvForm')&&!confirm('Discard changes to this sample?'))return;
   if(K.tab==='entry'&&typeof spKeepTyped==='function')spKeepTyped();
   kOpenTab(k);
 }
 document.addEventListener('click',e=>{const b=e.target.closest('[data-cc]');if(b)navigate(b.dataset.cc);});
 window.appBack=()=>{if(menu.open){menu.close();return true;}if(K.detail){kGo(null);return true;}if(K.tab!=='home'){navigate('home');return true;}return false;};
 K.tab='home';
 document.querySelectorAll('.view').forEach(s=>s.classList.toggle('on',s.id==='v-coal'));
 async function verifyLocation(){
   box.innerHTML='<div class="card">Checking your assigned location…</div>';
   const r=APP_SOLAR_ONLY?{ok:false}:await conCall('coal_access');
   const a=r.data;
   if(!r.ok||!a||!['CO','WTPS','GTPS','UTPS','STPS','BLTPS','KLTPS'].includes(a.station)){
     box.innerHTML='<div class="card"><h2>Station access unavailable</h2><p>'+esc(r.error||'Check the station on your employee record.')+'</p><button class="btn" data-cc="retry">Retry</button> <button class="btn" data-cc="out">Sign out</button></div>';
     return;
   }
   access=a;
   window.coalStation=a.station;
   if(!isCorporate()){
     for(const key of Object.keys(K_STATION_COLOR))if(key!==railCode[a.station])delete K_STATION_COLOR[key];
     RK_PLANTS.splice(0,RK_PLANTS.length,...RK_PLANTS.filter(p=>p===a.station));
   }
   if(can('rakes')&&hasRake())kLoadCached();
   kRender();
   if(can('stock'))spLoad(true);
   if(can('rakes')&&hasRake())kRefresh();
 }
 const cv={kind:'rake',seq:0,items:[],units:{},limit:40};
 const cvNames={rake:'Rail samples',unit:'As fired',road:'Road loading'};
 const cvEsc=x=>esc(String(x??'')).replace(/"/g,'&quot;').replace(/'/g,'&#39;');
 const cvGroup=x=>[x.tps,String(x.rr_no||x.key).trim().toUpperCase().replace(/\s/g,''),String(x.rr_date||x.date||'').slice(0,7)].join('|');
 const cvSource=x=>x.unit_no||x.colliery_washery||x.siding_colliery||'Unspecified';
 const cvLabel=k=>({rr_no:'RR number',rr_date:'RR date',rr_qty_mt:'RR quantity · MT',receipt_qty_mt:'Receipt · MT',tps:'Station',gcv_as_fired:'As-fired GCV',unit_no:'Unit',is_nis:'Not in service',colliery_washery:'Colliery / washery',ul_tps_arb_gcv:'Unloading · TPS ARB',sample_seq:'Sample sequence',do_rr_no:'DO / RR number'}[k]||k.replace(/^ul_/,'unloading ').replace(/^ld_/,'loading ').replaceAll('_',' ').toUpperCase());
 const cvOptions=(items,val)=>items.map(x=>`<option value="${cvEsc(x)}" ${x===val?'selected':''}>${cvEsc(x)}</option>`).join('');
 const cvPlants=()=>isCorporate()?Object.keys(SP_NAME):[access.station];
 const cvStyle=`<style>#cvroot{display:grid;gap:12px;min-width:0;color:#183931}#cvroot .cv-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(145px,100%),1fr));gap:10px}#cvroot label{font:600 11px system-ui;color:#526963;display:block;min-width:0}#cvroot input,#cvroot select{display:block;background:white;border:1px solid #ccdcd4;color:#163833;font:14px system-ui;padding:9px;width:100%;min-width:0;box-sizing:border-box;margin-top:5px}#cvroot button{background:#e8f2eb;color:#164d46;border:0;border-radius:10px;padding:11px;font-size:13px;font-weight:650;min-height:42px}#cvroot button.sel{background:#07685a;color:white}#cvroot summary{font-weight:650;padding:12px 0;cursor:pointer}#cvroot small{font-size:12px;color:#526963}#cvroot details{border-bottom:1px solid #dae3dd}#cvroot .cvline{padding:12px 0;border-bottom:1px solid #e1eae4;font-size:13px}#cvroot .cvline button{padding:7px;min-height:34px}#cvroot p{font-size:12px;line-height:1.55}#cvroot .cc-flex{flex-wrap:wrap}#cvroot .cv-error{color:#a14216}#cvroot h3{margin:0 0 10px;font-size:17px}</style>`;
 async function cvOpen(kind=cv.kind,msg=''){
   const seq=++cv.seq;
   cv.kind=kind;cv.limit=40;
   box.innerHTML=`<div id="cvroot">${cvStyle}<div class="cc-flex">${Object.entries(cvNames).map(([k,n])=>`<button data-cv="tab" data-key="${k}" class="${k===kind?'sel':''}">${n}</button>`).join('')}</div><div id="cvpage" class="cc-panel">Reading ${cvNames[kind]}…</div></div>`;
   const res=await conCall('gcv_list',{kind});
   if(seq!==cv.seq||!$('cvpage'))return;
   if(!res.ok||!res.data?.schema){$('cvpage').innerHTML=`<p class="cv-error">${cvEsc(res.error||'Update DSM Code.gs to enable GCV.')}</p><button data-cv="tab" data-key="${kind}">Retry</button>`;return;}
   cv.items=res.data.rows.sort((a,b)=>String(b.date).localeCompare(a.date));cv.units=res.data.units;cv.schema=res.data.schema;cv.today=res.data.today;
   const basis=kind==='unit'?['gcv_as_fired']:Object.keys(cv.schema).filter(k=>k.endsWith('_gcv'));
   const groups=kind==='unit'?['Station','Station and unit']:kind==='road'?['Station','Colliery']:['Station','Washery','Colliery','Coal type','Source and type','Station by month','Fortnight by coal type'];
   $('cvpage').innerHTML=`<div class="cc-flex"><h3>Gross calorific value</h3>${access.edit?'<button class="sel" data-cv="new">+ New sample</button>':''}</div>
   <p>${cvEsc(msg)} ${kind==='rake'?'RR numbers are grouped by station and RR month. Receipt month is used when RR date is missing.':'Results in kcal/kg.'}</p>
   <div class="cv-grid" id="cvfilters">
   <label>Station<select id="cvstation">${cvOptions(isCorporate()?['All',...cvPlants()]:cvPlants())}</select></label>
   <label>Group by<select id="cvgroup">${cvOptions(groups,kind==='unit'?groups[1]:groups[0])}</select></label>
   <label>Test basis<select id="cvbasis">${basis.map(k=>`<option value="${k}" ${['ul_tps_arb_gcv','eq_gcv'].includes(k)?'selected':''}>${cvLabel(k)}</option>`).join('')}</select></label>
   <label>From<input type="date" id="cvfrom" value="2026-04-01"></label><label>Through<input type="date" id="cvto" value="${cv.today}"></label>
   <label>RR month<input type="month" id="cvmonth" ${kind==='unit'?'disabled':''}></label></div>
   <input id="cvfind" placeholder="Search RR, rake, source, unit or sample"><div id="cvresults"></div>`;
   $('cvfilters').onchange=$('cvfind').oninput=()=>{cv.limit=40;cvResults();};cvResults();
 }
 function cvSummary(rows,basis,rail){
   let quantity=0,weight=0,sum=0,n=0;
   for(const r of rows){
     const w=rail?(Number(r.receipt_qty_mt)||Number(r.rr_qty_mt)||0):1;
     quantity+=w;
     if(+r.is_nis||!(Number(r[basis])>0)||w<=0)continue;
     sum+=w*Number(r[basis]);weight+=w;n++;
   }
   return {mean:weight?sum/weight:null,n,quantity};
 }
 function cvResults(){
   const val=k=>$('cv'+k).value,q=val('find').trim().toUpperCase(),basis=val('basis'),group=val('group'),station=val('station'),from=val('from'),to=val('to'),month=val('month');
   const rows=cv.items.filter(x=>(station==='All'||station===x.tps)&&(!from||x.date>=from)&&(!to||x.date<=to)&&(!month||(x.rr_date||x.date||'').startsWith(month))&&
     (group!=='Washery'||x.coal_type==='WASHED')&&(group!=='Colliery'||(cv.kind==='road'||!['WASHED','IMPORTED'].includes(x.coal_type)))&&
     (!q||[x.rr_no,x.do_rr_no,x.rake_no,x.sample_id,x.sample_no,x.lab_sample_type,x.tps,cvSource(x)].join(' ').toUpperCase().includes(q)));
   const rail=cv.kind==='rake', stats=cvSummary(rows,basis,rail), groups=new Map(),count=new Set(),rowsInGroup=new Map();
   for(const x of rows){
     const k=group==='Station'?x.tps:group==='Station and unit'?x.tps+' · '+x.unit_no:
       group==='Station by month'?x.date.slice(0,7)+' · '+x.tps:
       group==='Fortnight by coal type'?x.date.slice(0,7)+' · '+(Number(x.date.slice(8))<=15?'1–15':'16–end')+' · '+x.coal_type:
       group==='Coal type'?x.coal_type:group==='Source and type'?cvSource(x)+' · '+x.coal_type:cvSource(x);
     if(!groups.has(k))groups.set(k,[]);
     groups.get(k).push(x); count.add(cvGroup(x));rowsInGroup.set(cvGroup(x),(rowsInGroup.get(cvGroup(x))||0)+1);
   }
   const display=v=>v==null?'—':Number(v).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
   const parts=[...groups].map(([label,a])=>({label,...cvSummary(a,basis,rail)})).sort((a,b)=>group.includes('month')||group.includes('Fortnight')?b.label.localeCompare(a.label):b.mean-a.mean);
   const peak=Math.max(1,...parts.map(p=>p.mean||0)),review=rows.filter(x=>x.review).length;
   $('cvresults').innerHTML=`<div class="cc-hero" style="margin:14px 0"><small>${rail?'Weighted GCV':'Mean GCV'} · kcal/kg</small><strong>${display(stats.mean)}</strong><small>${stats.n} valid tests · ${rows.length} records ${rail?'· '+count.size+' rake groups':''}</small>
   ${rail?'<small>Portal quantity · '+display(stats.quantity)+' MT</small>':''}</div>
   ${rail?`<div class="cv-grid">${[['Declared','declared_gcv'],['TPS ADB','ul_tps_adb_gcv'],['TPS ARB','ul_tps_arb_gcv'],['QCI ARB','ul_qci_arb_gcv']].map(([label,k])=>'<div class="cc-panel"><small>'+label+'</small><br><b>'+display(cvSummary(rows,k,true).mean)+'</b></div>').join('')}</div>`:''}
   <p>${rail?'Receipt MT, otherwise RR MT, per sample as in the portal. Repeated samples may repeat tonnage. Dates use receipt then RR.':'Mean of positive results. NIS excluded.'}${review?' <b class="cv-error">'+review+' records need date review.</b>':''}</p>
   ${parts.map(g=>`<div class="cvline"><div class="cc-flex"><b>${cvEsc(g.label)}</b><span>${g.n} tests · <b>${display(g.mean)}</b></span></div><div class="cc-track"><i style="width:${(g.mean||0)*100/peak}%;background:#108574"></i></div></div>`).join('')}
   <h3 style="margin-top:20px">Sample register</h3>
   ${rows.slice(0,cv.limit).map(x=>`<div class="cvline"><div class="cc-flex"><b>${cvEsc(x.tps)} · ${cvEsc(x.unit_no||x.rr_no||x.do_rr_no||x.sample_id||'No RR')}</b><b>${+x.is_nis?'NIS':num(x[basis])}</b></div>
   <p>${cvEsc(x.date)} · ${cvEsc(cvSource(x))} ${x.review?'<b class="cv-error">Check dates</b>':''}${cv.kind==='rake'?'<br>RR '+cvEsc(x.rr_date||'undated')+' · '+cvEsc(x.lab_sample_type||'Sample')+' #'+cvEsc(x.sample_seq)+' · '+rowsInGroup.get(cvGroup(x))+' in group':''}</p>
   <div class="cc-flex"><button data-cv="view" data-key="${cvEsc(x.key)}">${access.edit?'View / edit':'View tests'}</button>${access.edit&&cv.kind==='rake'?`<button data-cv="another" data-key="${cvEsc(x.key)}">+ Same RR</button>`:''}</div></div>`).join('')||'<p>No matching records.</p>'}
   ${rows.length>cv.limit?'<button data-cv="more">Show more</button>':''}`;
 }
 async function cvForm(key,another){
   const kind=cv.kind,seq=++cv.seq;
   if(!access.edit&&(!key||another))return;
   let x={tps:isCorporate()?'':access.station,sample_seq:1,sample_category:'REGULAR',lab_sample_type:'TPS_UNLOADING',is_nis:0,gcv_date:cv.today,sample_date:cv.today},rev;
   if(key){
     const r=await conCall('gcv_list',{kind,key});
     if(seq!==cv.seq||!$('cvpage'))return;
     if(!r.ok)return alert(r.error);
     if(another){
       for(const k of ['tps','rr_no','rr_date','receipt_date','rake_no','coal_type','colliery_washery','rr_qty_mt','receipt_qty_mt','declared_gcv','declared_band','siding_name','area_name'])x[k]=r.data.fields[k];
       x.sample_seq=1+Math.max(0,...cv.items.filter(a=>cvGroup(a)===cvGroup(x)).map(a=>Number(a.sample_seq)||0));key=null;
     }else{x=r.data.fields;rev=r.data.revision;}
   }
   const basics=kind==='unit'?['tps','unit_no','gcv_date','is_nis','gcv_as_fired','coal_factor','testing_date','remarks']:kind==='road'?['tps','siding_colliery','sample_date','sample_id','do_rr_no','rr_date','dispatch_mode','qty_do','adb_gcv','eq_gcv']:['tps','rr_no','rr_date','receipt_date','rake_no','coal_type','colliery_washery','sample_seq','sample_category','lab_sample_type','sample_no','rr_qty_mt','receipt_qty_mt','declared_gcv','declared_band'];
   const field=k=>{
     const v=x[k]??'',type=cv.schema[k],opts=k==='tps'?['',...cvPlants()]:k==='unit_no'?['',...(cv.units[x.tps]||[])]:null;
     const attrs=`name="${k}" ${k==='tps'&&(key||!isCorporate())?'disabled':''}`;
     return `<label>${cvLabel(k)}${k==='is_nis'?`<select ${attrs}><option value="0">In service</option><option value="1" ${+v?'selected':''}>NIS</option></select>`:opts?`<select ${attrs}>${cvOptions([...new Set(opts.concat(v))],v)}</select>`:`<input ${attrs} type="${type}" ${type==='number'?'min="0" step="any"':''} ${type==='date'?`max="${cv.today}"`:''} value="${cvEsc(v)}" ${k==='lab_sample_type'||k==='coal_type'?`list="cv_${k}"`:''}>`}</label>`;
   };
   const grid=a=>`<div class="cv-grid">${a.map(field).join('')}</div>`;
   const sections=new Map();
   for(const k of Object.keys(cv.schema)){
     if(basics.includes(k)||['id','source_file','entered_by','created_at','updated_at'].includes(k))continue;
     const label=/^ld_tpa/.test(k)?'Loading · TPA':/^ld_tps/.test(k)?'Loading · TPS':/^ul_qci/.test(k)?'Unloading · QCI':/^ul_tps/.test(k)?'Unloading · TPS':/^ul_belt/.test(k)?'Belt samples':/^(ref|protest|challeng)/.test(k)?'Protest and referee':'Other details';
     if(!sections.has(label))sections.set(label,[]);sections.get(label).push(k);
   }
   $('cvpage').innerHTML=`<div class="cc-flex"><h3>${key?'Sample details':'New sample'}</h3><button data-cv="cancel">Back</button></div>
   <form id="cvForm"><fieldset style="border:0;padding:0;min-width:0" ${access.edit?'':'disabled'}>
   ${kind==='rake'&&!key&&!another?'<button type="button" id="cvlookup">Link a received rake</button><div id="cvreceipts"></div>':''}
   <datalist id="cv_lab_sample_type">${cvOptions(['TPS_UNLOADING','QCI_UNLOADING','TPA_LOADING','TPS_LOADING','BELT','REFEREE'])}</datalist>
   <datalist id="cv_coal_type">${cvOptions(['WASHED','SECL-KR','NCL','WCL','IMPORTED'])}</datalist>
   ${grid(basics)}${[...sections].map(([l,keys])=>`<details ${keys.some(k=>x[k]!=null&&x[k]!=='')?'open':''}><summary>${l}</summary>${grid(keys)}</details>`).join('')}</fieldset>
   <p id="cverror" class="cv-error"></p>${access.edit?'<button type="submit" class="sel">Save to Google Sheet</button>':''}</form>`;
   window.scrollTo(0,0);
   const form=$('cvForm'),e=form.elements;
   if(kind==='unit'){
     e.tps.onchange=()=>{e.unit_no.innerHTML=cvOptions(['',...(cv.units[e.tps.value]||[])]);};
     e.is_nis.onchange=()=>{e.coal_factor.disabled=e.gcv_as_fired.disabled=e.is_nis.value==='1';};e.is_nis.onchange();
   }
   if($('cvlookup'))$('cvlookup').onclick=async()=>{
     const tps=e.tps.value;
     if(!tps)return alert('Select a station first.');
     $('cvreceipts').textContent='Loading recent receipts…';
     const r=await conCall('rake_receipts',{from:spIso(-90),to:spIso(),register_only:true});
     if(form!==$('cvForm'))return;
     const rec=(r.data?.rows||[]).filter(a=>a.plant===tps&&a.rr_no);
     if(!rec.length){$('cvreceipts').textContent=r.error||'No linked receipts in the last 90 days. Enter the RR manually.';return;}
     $('cvreceipts').innerHTML=`<select id="cvpick"><option value="">Select RR and date</option>${rec.map((a,i)=>`<option value="${i}">${cvEsc(a.rr_no)} · ${cvEsc(a.rr_date||a.receipt_date)} · ${cvEsc(a.source)}</option>`).join('')}</select>`;
     $('cvpick').onchange=()=>{
       const a=rec[$('cvpick').value];if(!a||e.tps.value!==a.plant)return;
       const link={rr_no:a.rr_no,rr_date:a.rr_date,receipt_date:a.receipt_date,rake_no:a.fois_rake,rr_qty_mt:a.rr_weight_mt,receipt_qty_mt:a.tps_weight_mt,colliery_washery:a.source};
       for(const [k,v] of Object.entries(link))e[k].value=v??'';
       e.sample_seq.value=1+Math.max(0,...cv.items.filter(x=>cvGroup(x)===cvGroup({...link,tps})).map(x=>+x.sample_seq||0));
     };
   };
   form.onsubmit=async event=>{
     event.preventDefault();if(!access.edit)return;
     const fields=Object.fromEntries(new FormData(form));fields.tps=e.tps.value;
     const submit=form.querySelector('[type=submit]');submit.disabled=true;
     const r=await conCall('gcv_save',{kind,key,revision:rev,fields});
     if(form!==$('cvForm'))return;
     if(!r.ok){submit.disabled=false;$('cverror').textContent=r.error||'Save failed';return;}
     cvOpen(kind,'Sample saved.');
   };
 }
 box.addEventListener('click',event=>{
   const b=event.target.closest('[data-cv]');if(!b||K.tab!=='gcv'||!can('gcv'))return;
   const {cv:act,key}=b.dataset;
   if(act==='tab'||act==='cancel'){if(!$('cvForm')||!access.edit||confirm('Leave this sample without saving?'))cvOpen(key||cv.kind);}
   else if(act==='more'){cv.limit+=40;cvResults();}
   else cvForm(key,act==='another');
 });
 verifyLocation();
})();

