// RVM Premium Service Worker v15
const CACHE_NAME = 'rvm-premium-v15';
const VERSION = '15';
const OFFLINE_URL = '/rvmapp/index.html';
const CORE_ASSETS = ['/rvmapp/index.html','/rvmapp/status.html','/rvmapp/midway.html','/rvmapp/notices.html','/rvmapp/passes.html','/rvmapp/weather.html','/rvmapp/map.html','/rvmapp/manifest.json','/rvmapp/icon_192.png','/rvmapp/icon_512.png'];
const NO_CACHE_PATTERNS = ['firebaseio.com','firestore.googleapis.com','googleapis.com','open-meteo.com'];
const isNoCache = url => NO_CACHE_PATTERNS.some(h => url.hostname.includes(h));

let messaging = null;
try {
  importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js');
  importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js');
  firebase.initializeApp({apiKey:"AIzaSyCRDkusyC05EzBiT8ZBj8JpZd8E5qVd-4g",authDomain:"rvm-software-manifest.firebaseapp.com",databaseURL:"https://rvm-software-manifest-default-rtdb.firebaseio.com",projectId:"rvm-software-manifest",storageBucket:"rvm-software-manifest.appspot.com",messagingSenderId:"1096220577213",appId:"1:1096220577213:web:8c9a0f8f1a2b3c4d5e6f7a"});
  messaging = firebase.messaging();
  messaging.onBackgroundMessage(payload => {
    const title = payload.notification?.title || payload.data?.title || 'River Valley Metro';
    return self.registration.showNotification(title,{body:payload.notification?.body||payload.data?.body||payload.data?.message||'New alert from Dispatch',icon:'/rvmapp/icon_192.png',badge:'/rvmapp/icon_192.png',vibrate:[200,100,200],tag:payload.data?.tag||'rvm-alert',renotify:true,data:{url:payload.data?.url||'/rvmapp/status.html',dateOfArrival:Date.now()}});
  });
} catch(e){ console.warn('[SW] Push init skipped:',e); }

self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const cache = await caches.open(CACHE_NAME);
    await Promise.allSettled(CORE_ASSETS.map(async url=>{
      const res = await fetch(url+'?v='+VERSION,{cache:'no-store'});
      if(res.ok) await cache.put(url,res);
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    const keys = await caches.keys();
    await Promise.all(keys.filter(k=>k!==CACHE_NAME).map(k=>caches.delete(k)));
    await self.clients.claim();
    const clients = await self.clients.matchAll({type:'window'});
    clients.forEach(c=>c.navigate(c.url));
  })());
});

self.addEventListener('fetch',event=>{
  const req = event.request;
  if(req.method!=='GET') return;
  const url = new URL(req.url);
  if(isNoCache(url)){ event.respondWith(fetch(req).catch(()=>caches.match(req))); return; }

  const isHTML = req.mode==='navigate' || url.pathname.endsWith('.html') || url.pathname.endsWith('/') || url.pathname.endsWith('manifest.json');
  if(isHTML){
    event.respondWith(fetch(req,{cache:'no-store'}).then(res=>{
      if(res.ok && url.origin===self.location.origin){
        const clone=res.clone();
        caches.open(CACHE_NAME).then(c=>c.put(url.pathname,clone));
      }
      return res;
    }).catch(async()=>(await caches.match(url.pathname))||(await caches.match(req))||(await caches.match(OFFLINE_URL))));
    return;
  }

  if(url.origin===self.location.origin){
    event.respondWith(caches.match(req).then(cached=>{
      const network=fetch(req).then(res=>{
        if(res.ok){const clone=res.clone();caches.open(CACHE_NAME).then(c=>c.put(req,clone));}
        return res;
      }).catch(()=>cached);
      return cached||network;
    }));
    return;
  }
  event.respondWith(fetch(req).catch(()=>caches.match(req)));
});

self.addEventListener('push',event=>{
  let data={title:'RVM Alert',body:'New system alert'};
  try{ if(event.data) data=event.data.json(); }
  catch(e){ data={title:'River Valley Metro',body:event.data?event.data.text():'Check app'}; }
  event.waitUntil(self.registration.showNotification(data.title||'River Valley Metro',{body:data.body||data.message||'Check app for updates',icon:'/rvmapp/icon_192.png',badge:'/rvmapp/icon_192.png',vibrate:[200,100,200],tag:data.tag||'rvm-alert',renotify:true,data:{url:data.url||'/rvmapp/status.html',dateOfArrival:Date.now()}}));
});

self.addEventListener('notificationclick',event=>{
  event.notification.close();
  const target=new URL(event.notification.data?.url||'/rvmapp/index.html',self.location.origin).href;
  event.waitUntil(clients.matchAll({type:'window',includeUncontrolled:true}).then(list=>{
    for(const client of list){
      if('focus' in client && new URL(client.url).origin===self.location.origin){ client.navigate(target); return client.focus(); }
    }
    if(clients.openWindow) return clients.openWindow(target);
  }));
});

self.addEventListener('sync',event=>{
  if(event.tag==='rvm-sync-alerts') event.waitUntil(fetch('/rvmapp/manifest.json',{cache:'no-store'}).catch(()=>{}));
});
