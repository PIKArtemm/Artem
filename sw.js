'use strict';
const CACHE='objects-independent-v24';
const ASSETS=['./','./index.html','./app-v24.js','./offline24.js','./manifest.webmanifest','./icon-180.png','./icon-192.png','./icon-512.png'];
self.addEventListener('install',function(event){event.waitUntil(caches.open(CACHE).then(function(cache){return cache.addAll(ASSETS.map(path=>new Request(new URL(path,self.location.href),{cache:'reload'})))}).then(function(){return self.skipWaiting()}))});
self.addEventListener('activate',function(event){event.waitUntil(caches.keys().then(function(keys){return Promise.all(keys.filter(function(k){return k.indexOf('objects-independent-')===0&&k!==CACHE}).map(function(k){return caches.delete(k)}))}).then(function(){return self.clients.claim()}))});
self.addEventListener('fetch',function(event){if(event.request.method!=='GET'||new URL(event.request.url).origin!==self.location.origin)return;
event.respondWith(caches.open(CACHE).then(async cache=>{
 const nav=event.request.mode==='navigate';
 const hit=await cache.match(nav?'./index.html':event.request);
 if(hit)return hit;
 return fetch(event.request)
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
