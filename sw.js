importScripts("./config.js");
const CACHE = (self.SignCalcConfig && self.SignCalcConfig.CACHE_NAME) || "sign-calculator-v1";
const ASSETS = [
  "./",
  "./index.html",
  "./config.js",
  "./styles.css",
  "./app.js",
  "./calc-core.js",
  "./astronomy.browser.min.js",
  "./manifest.json",
  "./icon-192.png",
  "./icon-512.png"
];

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      return cache.addAll(ASSETS);
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

function isOwnCacheFamily(name) {
  // Live and staging share the github.io origin, so Cache Storage is shared.
  // Only delete this copy's family: "sign-calculator-staging-*" or live
  // "sign-calculator-*" (never "sign-calculator-staging-*").
  var staging = self.SignCalcConfig && self.SignCalcConfig.STAGING;
  var slug = (self.SignCalcConfig && self.SignCalcConfig.APP_SLUG) || "sign-calculator";
  if (staging) return name.indexOf(slug + "-staging-") === 0;
  return name.indexOf(slug + "-") === 0 && name.indexOf(slug + "-staging-") !== 0;
}

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) {
        return k !== CACHE && isOwnCacheFamily(k);
      }).map(function (k) {
        return caches.delete(k);
      }));
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener("fetch", function (event) {
  if (event.request.method !== "GET") return;
  event.respondWith(
    caches.match(event.request).then(function (cached) {
      return cached || fetch(event.request).then(function (res) {
        return res;
      }).catch(function () {
        if (event.request.mode === "navigate") return caches.match("./index.html");
      });
    })
  );
});
