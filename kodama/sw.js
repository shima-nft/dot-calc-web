// こだま：一度開けば、電波がなくても開けるようにする
// 画面は「新しいものを取りに行き、だめならためこみ」、字幕の部品は「ためこみ優先」
var CACHE="kodama-v1",FILES=["./","./index.html","./icon.png"];
self.addEventListener("install",function(e){e.waitUntil(caches.open(CACHE).then(function(c){return c.addAll(FILES)}).then(function(){return self.skipWaiting()}))});
self.addEventListener("activate",function(e){e.waitUntil(caches.keys().then(function(k){return Promise.all(k.map(function(n){return n.indexOf("kodama-")===0&&n!==CACHE?caches.delete(n):null}))}).then(function(){return self.clients.claim()}))});
self.addEventListener("fetch",function(e){
  var q=e.request,u=new URL(q.url);if(q.method!=="GET")return;
  if(u.hostname==="cdn.jsdelivr.net"){
    e.respondWith(caches.open(CACHE).then(function(c){return c.match(q).then(function(hit){return hit||fetch(q).then(function(r){if(r.ok)c.put(q,r.clone());return r})})}));return}
  if(u.origin!==self.location.origin||u.pathname.indexOf("/kodama/")<0)return;
  e.respondWith(fetch(q).then(function(r){if(r.ok){var c2=r.clone();caches.open(CACHE).then(function(c){c.put(q,c2)})}return r}).catch(function(){return caches.match(q,{ignoreSearch:true}).then(function(h){return h||caches.match("./index.html")})}));
});
