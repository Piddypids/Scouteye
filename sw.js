/* ScoutEye service worker. Scope: the folder this file is served from (/Scouteye/ on GitHub Pages).
   HTML pages are network-first, so an online visitor always gets the fresh page.
   The cache is only used when the network fails, and then the page shows an offline note. */
var VERSION = "312efeb594ed";
var CACHE = "scouteye-" + VERSION;
var BASE = new URL("./", self.location.href);
var SHELL = [
  "",
  "week/",
  "static/style.css",
  "static/widgets.js",
  "manifest.webmanifest",
  "static/icons/icon-192.png",
  "static/icons/icon-512.png"
].map(function (path) { return new URL(path, BASE).href; });
var HOME = new URL("", BASE).href;

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      return Promise.all(SHELL.map(function (url) {
        return fetch(new Request(url, { cache: "reload" })).then(function (response) {
          if (response && response.ok) return cache.put(url, response);
        }).catch(function () {});
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (key) {
        if (key.indexOf("scouteye-") === 0 && key !== CACHE) return caches.delete(key);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

function isHtml(request) {
  if (request.mode === "navigate") return true;
  var accept = request.headers.get("accept") || "";
  return accept.indexOf("text/html") >= 0;
}

function withTimeout(promise, ms) {
  return new Promise(function (resolve, reject) {
    var timer = setTimeout(function () { reject(new Error("timeout")); }, ms);
    promise.then(function (value) { clearTimeout(timer); resolve(value); }, function (err) { clearTimeout(timer); reject(err); });
  });
}

function cacheKey(request) {
  var url = new URL(request.url);
  url.hash = "";
  return url.href;
}

function savedTime(html) {
  var m = html.match(/<p class="last-updated"[^>]*>\s*<strong>Last updated:<\/strong>\s*([^<]+)</);
  if (m) return m[1].replace(/\s+/g, " ").trim();
  m = html.match(/Saved ([^.<]+(?:, \d\d:\d\d UK time)?)\./);
  if (m) return m[1].trim();
  return "";
}

function offlinePage(response) {
  return response.text().then(function (html) {
    var when = savedTime(html);
    var note = '<div class="offline-note" id="offline-note" role="status"><strong>You\'re offline, showing the last saved briefing'
      + (when ? " from " + when : "") + '.</strong> Connect to the internet and reload for the latest edition.</div>';
    var marker = '<main class="shell wrap" id="content">';
    var at = html.indexOf(marker);
    if (at >= 0) html = html.slice(0, at + marker.length) + note + html.slice(at + marker.length);
    else html = html.replace(/<body[^>]*>/, function (tag) { return tag + note; });
    var headers = new Headers(response.headers);
    headers.set("Content-Type", "text/html; charset=utf-8");
    headers.delete("Content-Length");
    return new Response(html, { status: 200, headers: headers });
  });
}

function fromCache(request) {
  return caches.open(CACHE).then(function (cache) {
    return cache.match(cacheKey(request), { ignoreSearch: true }).then(function (hit) {
      if (hit) return hit;
      if (request.mode === "navigate") return cache.match(HOME);
      return undefined;
    });
  }).then(function (hit) {
    if (!hit) {
      return new Response("<!doctype html><html lang=\"en-GB\"><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width, initial-scale=1\"><title>Offline \u00b7 ScoutEye</title><body><p><strong>You're offline, and no saved briefing is stored on this device yet.</strong> Connect to the internet and reload.</p></body></html>", { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } });
    }
    if (isHtml(request)) return offlinePage(hit);
    return hit;
  });
}

function networkFirst(request, html) {
  var fetching = fetch(request);
  return fetching.then(function (response) {
    if (response && response.ok && response.type === "basic") {
      var copy = response.clone();
      caches.open(CACHE).then(function (cache) { cache.put(cacheKey(request), copy); });
    }
    return response;
  }).catch(function (err) {
    // Only fall back to the cache when the network really failed.
    return fromCache(request);
  });
}

function cacheFirst(request) {
  return caches.open(CACHE).then(function (cache) {
    return cache.match(request).then(function (hit) {
      var fresh = fetch(request).then(function (response) {
        if (response && response.ok && response.type === "basic") cache.put(request, response.clone());
        return response;
      });
      if (hit) {
        fresh.catch(function () {});
        return hit;
      }
      return fresh;
    });
  });
}

self.addEventListener("fetch", function (event) {
  var request = event.request;
  if (request.method !== "GET") return;
  var url = new URL(request.url);
  if (url.origin !== BASE.origin) return;
  if (url.pathname.indexOf(BASE.pathname) !== 0) return;
  if (isHtml(request)) {
    event.respondWith(networkFirst(request, true));
    return;
  }
  if (/\.(css|js|png|svg|ico|woff2?)$/.test(url.pathname) || /manifest\.webmanifest$/.test(url.pathname)) {
    event.respondWith(cacheFirst(request));
  }
});
