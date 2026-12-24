/**
 * Copyright 2018 Google Inc. All Rights Reserved.
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *     http://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

// If the loader is already loaded, just stop.
if (!self.define) {
  let registry = {};

  // Used for `eval` and `importScripts` where we can't get script URL by other means.
  // In both cases, it's safe to use a global var because those functions are synchronous.
  let nextDefineUri;

  const singleRequire = (uri, parentUri) => {
    uri = new URL(uri + ".js", parentUri).href;
    return registry[uri] || (
      
        new Promise(resolve => {
          if ("document" in self) {
            const script = document.createElement("script");
            script.src = uri;
            script.onload = resolve;
            document.head.appendChild(script);
          } else {
            nextDefineUri = uri;
            importScripts(uri);
            resolve();
          }
        })
      
      .then(() => {
        let promise = registry[uri];
        if (!promise) {
          throw new Error(`Module ${uri} didn’t register its module`);
        }
        return promise;
      })
    );
  };

  self.define = (depsNames, factory) => {
    const uri = nextDefineUri || ("document" in self ? document.currentScript.src : "") || location.href;
    if (registry[uri]) {
      // Module is already loading or loaded.
      return;
    }
    let exports = {};
    const require = depUri => singleRequire(depUri, uri);
    const specialDeps = {
      module: { uri },
      exports,
      require
    };
    registry[uri] = Promise.all(depsNames.map(
      depName => specialDeps[depName] || require(depName)
    )).then(deps => {
      factory(...deps);
      return exports;
    });
  };
}
define(['./workbox-53feb3a3'], (function (workbox) { 'use strict';

  self.skipWaiting();
  workbox.clientsClaim();
  /**
   * The precacheAndRoute() method efficiently caches and responds to
   * requests for URLs in the manifest.
   * See https://goo.gl/S9QRab
   */
  workbox.precacheAndRoute([{
    "url": "registerSW.js",
    "revision": "1872c500de691dce40960bb85481de07"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "1fbbbc7c0dd0d598fba08b3ef7d544c8"
  }, {
    "url": "pwa-512x512.png",
    "revision": "7404cb8498aa753b538358b9c1be6122"
  }, {
    "url": "pwa-192x192.png",
    "revision": "ea8fdc8d237770734175edbebab6b583"
  }, {
    "url": "index.html",
    "revision": "0065b482459cce954befef5b6440f1b4"
  }, {
    "url": "icon.svg",
    "revision": "fb9b5ef342fdae435c5b2d6f6da6c0af"
  }, {
    "url": "favicon.ico",
    "revision": "d6070209bf67717dafea0453fc45a38a"
  }, {
    "url": "apple-touch-icon.png",
    "revision": "a1ae9e152a56aa3560001e51c6369966"
  }, {
    "url": "src/assets/images/school_science_lab_1796497466613.jpg",
    "revision": "f3e603873e99f2fc534e6984952a2433"
  }, {
    "url": "src/assets/images/school_campus_hero_1796497465407.jpg",
    "revision": "daa63b8af26122f5220afb3f1b1b55ba"
  }, {
    "url": "src/assets/images/school_awards_ceremony_1796497466681.jpg",
    "revision": "4bfced5782a64b8468d8d68e9b5cd9e0"
  }, {
    "url": "src/assets/images/saas_smart_school_hero_1797538332611.jpg",
    "revision": "72ff0e4c23965a67c82fa1235ec3510b"
  }, {
    "url": "assets/web-aWxDH9dt.js",
    "revision": null
  }, {
    "url": "assets/web-BEfTL1_q.js",
    "revision": null
  }, {
    "url": "assets/index-Cn0m2WvV.css",
    "revision": null
  }, {
    "url": "assets/index-CXGEHVo9.js",
    "revision": null
  }, {
    "url": "apple-touch-icon.png",
    "revision": "a1ae9e152a56aa3560001e51c6369966"
  }, {
    "url": "favicon.ico",
    "revision": "d6070209bf67717dafea0453fc45a38a"
  }, {
    "url": "icon.svg",
    "revision": "fb9b5ef342fdae435c5b2d6f6da6c0af"
  }, {
    "url": "pwa-192x192.png",
    "revision": "ea8fdc8d237770734175edbebab6b583"
  }, {
    "url": "pwa-512x512.png",
    "revision": "7404cb8498aa753b538358b9c1be6122"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "1fbbbc7c0dd0d598fba08b3ef7d544c8"
  }, {
    "url": "manifest.json",
    "revision": "c8f6f0a6bfd48141f2ff168b31de80f0"
  }], {});
  workbox.cleanupOutdatedCaches();
  workbox.registerRoute(new workbox.NavigationRoute(workbox.createHandlerBoundToURL("/index.html"), {
    denylist: [/^\/api\//]
  }));
  workbox.registerRoute(/^https:\/\/fonts\.googleapis\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "najah-google-fonts-css",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 12,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(/^https:\/\/fonts\.gstatic\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "najah-google-fonts-assets",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 20,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(/\.(?:png|jpg|jpeg|svg|gif|webp|ico)$/i, new workbox.StaleWhileRevalidate({
    "cacheName": "najah-images-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 80,
      maxAgeSeconds: 2592000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(/\/api\/public\/.*/i, new workbox.NetworkFirst({
    "cacheName": "najah-public-api-cache",
    "networkTimeoutSeconds": 4,
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 20,
      maxAgeSeconds: 86400
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');

}));
