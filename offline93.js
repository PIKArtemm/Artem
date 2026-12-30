'use strict';
window.checkOffline=async function(){
 let msg='Офлайн-копия ещё не готова. Откройте приложение с интернетом.';
 try{
 const cache=await caches.open('objects-independent-v93-goal');
 const hits=await Promise.all(['./index.html','./app-v93.js','./sdk77.js','./cloud78.js','./offline93.js'].map(u=>cache.match(u)));
 if(hits.every(Boolean)&&navigator.serviceWorker.controller)msg='Приложение готово к работе без интернета на этом устройстве.'
 }catch(e){}
 const el=document.getElementById('offlineState');if(el)el.textContent=msg
};
if('serviceWorker' in navigator){
 navigator.serviceWorker.addEventListener('controllerchange',window.checkOffline);
 navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).then(()=>navigator.serviceWorker.ready).then(window.checkOffline).catch(window.checkOffline);
}
