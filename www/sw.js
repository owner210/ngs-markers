const SHELL='shell-v1',RUNTIME='runtime-v1';
const ASSETS=['./','index.html','style.css','app.js','config.js','manifest.webmanifest','icon.svg','vendor/leaflet.js','vendor/leaflet.css'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(SHELL).then(c=>c.addAll(ASSETS)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(clients.claim())});
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET')return;
  const isTile=u.hostname.endsWith('openstreetmap.org');
  const isApi=u.hostname.includes('geodesy.noaa.gov');
  if(isTile||isApi){
    e.respondWith(caches.open(RUNTIME).then(async c=>{
      const hit=await c.match(e.request);
      const net=fetch(e.request).then(r=>{if(r.ok)c.put(e.request,r.clone());return r}).catch(()=>hit);
      return isTile?(hit||net):net.then(r=>r||hit);
    }));return;
  }
  e.respondWith(caches.match(e.request).then(h=>h||fetch(e.request)));
});
