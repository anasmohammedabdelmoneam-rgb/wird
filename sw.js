/* Service Worker — شبكة أولاً مع كاش احتياطي لملفات التطبيق */
var CACHE = "wird-v6";
var SHELL = ["index.html", "app.html", "landing.html", "styles.css", "app.js", "data.js", "manifest.json", "assets/icon.svg"];
self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(SHELL); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener("fetch", function (e) {
  var url = e.request;
  if (url.method !== "GET") return;
  if (/api\.alquran\.cloud|islamic\.network|mp3quran/.test(url.url)) return;
  e.respondWith(
    fetch(url).then(function (res) {
      var copy = res.clone();
      caches.open(CACHE).then(function (c) { c.put(url, copy); });
      return res;
    }).catch(function () { return caches.match(url); })
  );
});
