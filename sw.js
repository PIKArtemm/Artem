'use strict';
const CACHE='objects-independent-v47-bargain';
const ASSETS=['./scanner/jsQR.js','./scanner/tesseract.min.js','./scanner/worker.min.js','./scanner/tesseract-core-lstm.js','./scanner/tesseract-core-lstm.wasm','./scanner/rus.traineddata.gz','./','./index.html','./app-v47.js','./offline47.js','./manifest.webmanifest','./icon27-180.png','./icon27-192.png','./icon27-512.png'];
self.addEventListener('install',function(event){event.waitUntil(caches.open(CACHE).then(function(cache){return cache.addAll(ASSETS.map(path=>new Request(new URL(path,self.location.href),{cache:'reload'})))}).then(function(){return self.skipWaiting()}))});
self.addEventListener('activate',function(event){event.waitUntil(caches.keys().then(function(keys){return Promise.all(keys.filter(function(k){return k.indexOf('objects-independent-')===0&&k!==CACHE}).map(function(k){return caches.delete(k)}))}).then(function(){return self.clients.claim()}))});
self.addEventListener('fetch',function(event){if(event.request.method!=='GET'||new URL(event.request.url).origin!==self.location.origin)return;
event.respondWith(caches.open(CACHE).then(async cache=>{
 const nav=event.request.mode==='navigate';
 // Online navigation should load the latest application. The installed, version-matched shell is still the fallback offline.
 if(nav){const ac=new AbortController(),timeout=setTimeout(()=>ac.abort(),3500);try{const res=await fetch(event.request,{cache:'no-store',signal:ac.signal});if(res.ok)return res}catch(e){}finally{clearTimeout(timeout)}const offline=await cache.match('./index.html');if(offline)return offline;return fetch(event.request)}
 const hit=await cache.match(event.request);if(hit)return hit;return fetch(event.request)
}))});
self.addEventListener('message',event=>{
 if(event.data!=='refresh-objects-cache'||!event.ports[0])return;
 event.waitUntil((async()=>{
  try{
   const current=await caches.open(CACHE);
   await current.addAll(ASSETS.map(path=>new Request(new URL(path,self.location.href),{cache:'reload'})));
   const keep=new Set(ASSETS.map(path=>new URL(path,self.location.href).href));
   for(const req of await current.keys())if(!keep.has(req.url))await current.delete(req);
   event.ports[0].postMessage(true)
  }catch(e){event.ports[0].postMessage(false)}
 })())
});
