// GSECL Connect for the web: keeps the app's own files on the device, so it opens quickly and without a network.
// Calls to the GSECL Connect service and data sources always go to the network (nothing of them is stored here).
// GSECL Connect and GSECL Logbook may share a site: each keeps (and clears) only its own copies.
const APP = 'connect', VERSION = APP + ':3.40.2-web-d541835aa4';
const mine = k => k.startsWith(APP + ':') || (APP === 'connect' && k.indexOf(':') < 0);   // Connect's copies before 3.29 had no prefix
const FILES = ["./", "admin2.js", "admin3.js", "app-main-1.js", "app-main-2.js", "apple-touch-icon.png", "ask.js", "chartint.js", "chat.js", "coal-ui.js", "coal.js", "coalmap.js", "coalstock.js", "config.js", "connect.js", "dash2.js", "dashimp.js", "dataexp.js", "daypick.js", "dsm.js", "dsmlive.js", "energy.js", "genpages.js", "gerc.js", "gsecl_logo.png", "gujarat.js", "gujtrend.js", "hysol.js", "icon-192.png", "icon-512.png", "icon-maskable.png", "index.html", "leaflet.css", "leaflet.js", "loadfc.js", "logic.js", "manifest.webmanifest", "mode.js", "morning.js", "paf.js", "plan.js", "profile.js", "projects.js", "rake-entry.js", "rake-report.js", "sa.js", "safety.js", "srcmix.js", "stage3.js", "topbar.js", "trend.js", "viz.js", "web-bridge.js", "web-dsm.js", "web-start.js", "web.css", "work.js", "wtps8.js", "xlsx.js"];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => mine(k) && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== self.location.origin) return;     // the service and other sites: network only
  if (u.pathname.endsWith('/config.js') || u.searchParams.has('update')) {
    e.respondWith(fetch(e.request,{cache:'no-store'}).catch(()=>caches.match(e.request,{ignoreSearch:true})));
    return;
  }
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(hit => hit || fetch(e.request)));
});
