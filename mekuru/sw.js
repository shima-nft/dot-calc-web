// 電波があれば新しい版、なければ保存した版で開く
const C='mekuru-1',FILES=['./','words.js','icon.png','manifest.webmanifest','andika-latin-400-normal.woff2','andika-latin-700-normal.woff2'];
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})))).then(()=>skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('mekuru-')&&x!==C).map(x=>caches.delete(x)))).then(()=>clients.claim())));
self.addEventListener('fetch',e=>{
  const q=e.request;if(q.method!=='GET'||!q.url.startsWith(registration.scope))return;
  const key=q.mode==='navigate'?'./':q;
  e.respondWith((async()=>{
    const c=await caches.open(C),old=await c.match(key);
    if(old&&/\.(woff2|png)$/.test(q.url))return old;
    const net=fetch(q.url,{cache:'no-cache'}).then(async r=>{if(r.ok)await c.put(key,r.clone());return r});
    if(!old)return net;
    e.waitUntil(net.catch(()=>{}));
    return Promise.race([net.then(r=>r.ok?r:old),new Promise(f=>setTimeout(()=>f(old),2500))]).catch(()=>old);
  })());
});
