'use strict';
const CACHE='cubenote-pages-shell-v1';
const root=self.registration.scope;
const shell=['./','index.html','logo.svg','cube.svg','style.css','practice.js','study.js','cube.js','coach.js','lab.js','solve-core.js','solve-vision.js','solve-capture.js','solve-ui.js','app.js','pwa.js','pretendard.woff2',
  'manifest.webmanifest','icon-192.png','icon-512.png','library.json'];
const urls=new Set(shell.map(file=>new URL(file,root).href));
self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(CACHE);
    await cache.addAll(shell.map(f=>new Request(new URL(f,root),{cache:'reload'})));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url);
  if(event.request.method!=='GET'||!url.href.startsWith(root))return;
  url.search='';url.hash='';
  if(!urls.has(url.href))return;
  event.respondWith((async()=>{
    const cache=await caches.open(CACHE);
    const abort=new AbortController();
    const old=await cache.match(url.href);
    const timer=old&&setTimeout(()=>abort.abort(),4500);
    try{
      const response=await fetch(event.request,{cache:'no-cache',signal:abort.signal});
      if(response.ok){
        try{await cache.put(url.href,response.clone())}catch{}
        return response;
      }
      return old||response;
    }catch{
      return old||Response.error();
    }finally{clearTimeout(timer)}
  })());
});
