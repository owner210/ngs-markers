(() => {
const C = window.CONFIG, $ = id => document.getElementById(id);
const LS = {get:(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}},set:(k,v)=>localStorage.setItem(k,JSON.stringify(v))};
let log = LS.get('ngs_log', {});
let cache = LS.get('ngs_marks', {});
const markers = new Map();
const LOCAL = new Map(); let localList = [], localFailed = false; const ICONS = new Map();
const inIowa = c => c.lat > 40.5 && c.lat < 43.4 && c.lng > -96.5 && c.lng < -90.2;
let map, me = null, meMarker = null, target = null, heading = null, selected = null, filter = 'all';

const MAX_RESULTS = 100; // NGS API hard limit per request
const norm = a => ({pid:a.pid, name:a.name||'', lat:parseFloat(a.lat), lon:parseFloat(a.lon)});
// Try NGS directly first; if the browser blocks it (CORS) fall back to a proxy. Remembers what worked.
const ROUTES = C.PROXY ? [C.PROXY] : ['', 'https://corsproxy.io/?url=', 'https://api.allorigins.win/raw?url='];
let route = 0;
async function apiFetch(path, params, signal){
  const raw = `${C.API}/${path}?` + new URLSearchParams(params).toString();
  let lastErr;
  for (let i = 0; i < ROUTES.length; i++) {
    const idx = (route + i) % ROUTES.length;
    try {
      const r = await fetch(ROUTES[idx] ? ROUTES[idx] + encodeURIComponent(raw) : raw, {signal});
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const d = await r.json();
      route = idx; return d;
    } catch (e) { if (e.name === 'AbortError') throw e; lastErr = e; }
  }
  throw lastErr;
}
// API returns a JSON array; be tolerant of a single object or a wrapped list
const toList = d => Array.isArray(d) ? d : (d && Array.isArray(d.data) ? d.data : (d && Array.isArray(d.marks) ? d.marks : (d && d.pid ? [d] : [])));
const status = t => $('status').textContent = t;
const save = () => { LS.set('ngs_log', log); };
const saveCache = () => { const k = Object.keys(cache); if (k.length > 5000) k.slice(0, k.length - 5000).forEach(x => delete cache[x]); LS.set('ngs_marks', cache); };

function cls(pid){ const l = log[pid]||{}; return 's-' + (l.status || (l.todo ? 'todo' : 'none')); }
function kind(pid){
  const o = LOCAL.get(pid), t = ((o && o.marker) || '').toUpperCase();
  if (!t) return ['?', '#757575'];
  if (t.includes('BENCH MARK') || t.includes('VERTICAL CONTROL')) return ['B', '#1565c0'];
  if (t.includes('TRIANGULATION')) return ['\u25B2', '#2e7d32'];
  if (t.includes('GPS ANTENNA')) return ['G', '#6a1b9a'];
  if (/CHURCH|TANK|TOWER|SPIRE|MAST|STACK|DOME|CUPOLA|BELFRY|STANDPIPE|ELEVATOR|BEACON|FLAGPOLE|FINIAL/.test(t)) return ['S', '#ef6c00'];
  if (t.includes('DISK')) return ['D', '#00838f'];
  if (/ROD|PIPE|RIVET|BOLT|NAIL|SPIKE|DRILL|CAP|CROSS|ALUMINUM/.test(t)) return ['R', '#6d4c41'];
  return ['?', '#757575'];
}
function icon(pid){
  const l = log[pid] || {}, [g, c] = kind(pid);
  const ring = {found:'#00e676', notfound:'#ff1744', destroyed:'#000'}[l.status] || (l.todo ? '#ffd600' : '#fff');
    const key = g + c + ring;
  let ic = ICONS.get(key);
  if (!ic) {
    ic = L.divIcon({className:'', iconSize:[26,26], iconAnchor:[13,13],
      html:`<div style="width:26px;height:26px;border-radius:50%;background:${c};color:#fff;border:3px solid ${ring};display:flex;align-items:center;justify-content:center;font:700 13px sans-serif;box-shadow:0 1px 4px #0006">${g}</div>`});
    ICONS.set(key, ic);
  }
  return ic;
}
  
function addMark(m){
  if (!m.pid || !isFinite(m.lat) || !isFinite(m.lon)) return;
  cache[m.pid] = m;
  let mk = markers.get(m.pid);
  if (mk) { mk.setIcon(icon(m.pid)); return; }
  mk = L.marker([m.lat, m.lon], {icon: icon(m.pid)}).addTo(map).on('click', () => openPanel(m.pid));
  markers.set(m.pid, mk);
}
function refreshIcon(pid){ const mk = markers.get(pid); if (mk) mk.setIcon(icon(pid)); }

let loadTimer, inflight;
async function loadView(){
  if (map.getZoom() < 13) { status('Zoom in to load marks (' + map.getZoom() + '/13)'); return; }
  if (!localFailed && inIowa(map.getCenter())) { showLocal(); return; }
  const b = map.getBounds();
  inflight?.abort(); inflight = new AbortController();
  status('Loading marks...');
  try {
    const data = await apiFetch('bounds', {minlat: b.getSouth(), maxlat: b.getNorth(), minlon: b.getWest(), maxlon: b.getEast()}, inflight.signal);
    if (data && data.error) throw new Error(data.error.message || data.error || 'service error');
    const arr = toList(data).map(norm);
    arr.forEach(addMark); saveCache();
    status(arr.length + ' marks' + (arr.length >= MAX_RESULTS ? ' (limit hit, zoom in for more)' : ''));
  } catch (e) {
    if (e.name === 'AbortError') return;
    Object.values(cache).filter(m => b.contains([m.lat, m.lon])).forEach(addMark);
    status('Could not reach NGS (' + e.message + '). Showing cached marks.'); console.error('NGS load failed', e);
  }
}
const schedule = () => { clearTimeout(loadTimer); loadTimer = setTimeout(loadView, 100); };

function dist(a,b,c,d){ const R=6371000,t=x=>x*Math.PI/180,dl=t(c-a),dn=t(d-b);
  const h=Math.sin(dl/2)**2+Math.cos(t(a))*Math.cos(t(c))*Math.sin(dn/2)**2; return 2*R*Math.asin(Math.sqrt(h)); }
function bearing(a,b,c,d){ const t=x=>x*Math.PI/180,y=Math.sin(t(d-b))*Math.cos(t(c)),
  x=Math.cos(t(a))*Math.sin(t(c))-Math.sin(t(a))*Math.cos(t(c))*Math.cos(t(d-b)); return (Math.atan2(y,x)*180/Math.PI+360)%360; }
const fmtD = m => m > 1609 ? (m/1609.34).toFixed(2)+' mi' : Math.round(m*3.281)+' ft';

function openPanel(pid){
  selected = pid; const m = cache[pid]; if (!m) return;
  const l = log[pid] || {};
  const d = me ? fmtD(dist(me.lat, me.lon, m.lat, m.lon)) : '-';
  const row = (k,v) => v && String(v).trim() ? `<tr><td>${k}</td><td>${v}</td></tr>` : '';
  const st = s => `<button data-s="${s}" class="${l.status===s?'on':''}">${s}</button>`;
  $('panelBody').innerHTML = `<h3>${m.pid} - ${m.name}</h3><div>Distance: ${d}</div>
  <table>${row('Lat/Lon', m.lat+', '+m.lon)}${(()=>{const o=LOCAL.get(pid);return o?row('County',o.county)+row('Marker',o.marker)+row('Last report',(o.cond||'none')+' '+o.condDate)+row('Height (ft)',o.heightFt)+row('Position',o.posType):''})()}</table>${LOCAL.get(pid)?'<p>'+LOCAL.get(pid).desc+'</p>':''}
  <div class="row">${st('found')}${st('notfound')}${st('destroyed')}
  <button id="favB" class="${l.fav?'on':''}">&#9733; Fav</button><button id="todoB" class="${l.todo?'on':''}">To hunt</button></div>
  <textarea id="note" placeholder="Notes (stored on this device)">${l.note||''}</textarea>
  <div class="row"><button id="nav">Navigate here</button>
  <button onclick="window.open('${C.DATASHEET_URL}${m.pid}','_blank')">Datasheet</button>
  <button onclick="window.open('https://maps.google.com/?q=${m.lat},${m.lon}','_blank')">Open in Maps</button></div>`;
  $('panel').classList.remove('hidden');
  $('panelBody').querySelectorAll('[data-s]').forEach(b => b.onclick = () => upd(pid, {status: log[pid]?.status===b.dataset.s ? '' : b.dataset.s}));
  $('favB').onclick = () => upd(pid, {fav: !log[pid]?.fav});
  $('todoB').onclick = () => upd(pid, {todo: !log[pid]?.todo});
  $('note').oninput = e => upd(pid, {note: e.target.value}, true);
  $('nav').onclick = () => startNav(pid);
}
function upd(pid, patch, quiet){
  log[pid] = Object.assign({}, log[pid], patch, {ts: Date.now()}); save(); refreshIcon(pid);
  if (!quiet) openPanel(pid); renderList();
}

function startNav(pid){ target = cache[pid]; $('hud').classList.remove('hidden'); $('panel').classList.add('hidden'); locate(); hud();
  window.addEventListener('deviceorientationabsolute', onOri, true); window.addEventListener('deviceorientation', onOri, true); }
function onOri(e){ heading = e.webkitCompassHeading ?? (e.absolute && e.alpha != null ? 360 - e.alpha : heading); hud(); }
function hud(){ if (!target || !me) { $('hudText').textContent = 'Waiting for GPS...'; return; }
  const dd = dist(me.lat, me.lon, target.lat, target.lon), br = bearing(me.lat, me.lon, target.lat, target.lon);
  $('arrow').style.transform = `rotate(${br - (heading ?? 0) - 90}deg)`;
  $('hudText').textContent = `${target.pid}: ${fmtD(dd)} @ ${Math.round(br)}\u00b0` + (heading == null ? ' (no compass)' : '');
  if (dd < 5) $('hudText').textContent += ' - You are here!'; }
$('hudStop').onclick = () => { target = null; $('hud').classList.add('hidden'); };

let watch;
function locate(){
  if (watch) return;
  if (!navigator.geolocation) return status('No geolocation');
  watch = navigator.geolocation.watchPosition(p => {
    const first = !me; me = {lat: p.coords.latitude, lon: p.coords.longitude};
    if (!meMarker) meMarker = L.circleMarker([me.lat, me.lon], {radius:8, color:'#fff', fillColor:'#e91e63', fillOpacity:1, weight:3}).addTo(map);
    else meMarker.setLatLng([me.lat, me.lon]);
    if (first) map.setView([me.lat, me.lon], 16);
    hud();
  }, e => status('GPS: ' + e.message), {enableHighAccuracy:true, maximumAge:2000});
}
$('locate').onclick = () => { locate(); if (me) map.setView([me.lat, me.lon], Math.max(map.getZoom(),16)); };

$('pidGo').onclick = async () => {
  const pid = $('pidSearch').value.trim().toUpperCase().replace(/[^A-Z0-9]/g, ''); if (!pid) return;
  try {
    const list = toList(await apiFetch('pid', {pid}));
    if (!list.length) throw new Error('not found');
    const m = norm(list[0]);
    if (!isFinite(m.lat) || !isFinite(m.lon)) throw new Error('no coordinates');
    addMark(m); saveCache(); map.setView([m.lat, m.lon], 17); openPanel(m.pid);
  } catch (e) { status('PID lookup failed: ' + e.message); }
};

function renderList(){
  const items = Object.entries(log).filter(([p,l]) => filter==='all' || (filter==='found' && l.status==='found') || (filter==='todo' && l.todo) || (filter==='fav' && l.fav));
  $('myList').innerHTML = items.map(([p,l]) => `<li data-p="${p}"><b>${p}</b> ${cache[p]?.name||''}<br><small>${l.status||''} ${l.fav?'\u2605':''} ${l.todo?'[hunt]':''} ${l.note||''}</small></li>`).join('') || '<li>Nothing yet</li>';
  $('myList').querySelectorAll('li[data-p]').forEach(li => li.onclick = () => { const m = cache[li.dataset.p]; if (m){ addMark(m); map.setView([m.lat,m.lon],17); openPanel(m.pid); $('menu').classList.add('hidden'); } });
}
document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => { filter = b.dataset.f; document.querySelectorAll('.tabs button').forEach(x => x.classList.toggle('on', x===b)); renderList(); });
$('menuBtn').onclick = () => { renderList(); $('menu').classList.remove('hidden'); };
$('closeMenu').onclick = () => $('menu').classList.add('hidden');
$('closePanel').onclick = () => $('panel').classList.add('hidden');
$('export').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(log,null,2)],{type:'application/json'})); a.download = 'ngs-log.json'; a.click(); };
$('clearCache').onclick = async () => { for (const k of await caches.keys()) await caches.delete(k); cache = {}; LS.set('ngs_marks', {}); status('Cache cleared'); };

map = L.map('map', {zoomControl:false}).setView([41.6, -90.5], 14);
L.control.zoom({position:'bottomright'}).addTo(map);
const street = L.tileLayer(C.TILE_URL, {maxZoom:20, maxNativeZoom:19, attribution:'&copy; OpenStreetMap'});
const sat = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {maxZoom:20, maxNativeZoom:18, attribution:'Tiles &copy; Esri &mdash; Esri, Vantor, Earthstar Geographics, and the GIS User Community'});
const labels = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}', {maxZoom:20, maxNativeZoom:18});
const hybrid = L.layerGroup([sat, labels]);
(LS.get('ngs_base', 'sat') === 'street' ? street : hybrid).addTo(map);
L.control.layers({'Satellite': hybrid, 'Street': street}, null, {position:'topright'}).addTo(map);
map.on('baselayerchange', e => LS.set('ngs_base', e.name === 'Street' ? 'street' : 'sat'));
map.on('moveend', schedule);
Object.values(cache).forEach(addMark);
loadView();
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js');

fetch('data/IA.json').then(r => r.json()).then(d => {
  const F = d.fields;
  localList = d.marks.map(a => { const o = {}; F.forEach((k, i) => o[k] = a[i]); return o; });
  localList.forEach(o => LOCAL.set(o.pid, o));
  markers.forEach((mk, pid) => mk.setIcon(icon(pid)));
  showLocal();
}).catch(() => { localFailed = true; loadView(); });
function showLocal(){
  if (!localList.length || map.getZoom() < 13) return;
  const b = map.getBounds(); let n = 0;
  for (const o of localList) {
    if (n >= 500) break;
    if (b.contains([o.lat, o.lon])) { addMark({pid:o.pid, name:o.name, lat:o.lat, lon:o.lon}); n++; }
  }
  status(n + ' marks (saved on this device)' + (n >= 500 ? ' - zoom in for more' : ''));
}
map.on('moveend', showLocal);

})();
