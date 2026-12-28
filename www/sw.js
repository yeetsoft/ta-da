/* Ta-da — service worker. Keeps the page and every file it needs, so a kid's grid opens with no
 * connection after one visit with one. The list and its hashes are written by `node tools/offline.js`:
 * run it after any change to a stored file (test/offline.test.js fails until you do). No DOM, no imports.
 * Photos are not its business: they stay in IndexedDB. It never reloads the page.
 */
'use strict';

// BEGIN offline
const CACHE = 'tada-edc1a4b60b3e';
const FILES = {
  'icons/icon-180.png': '42551c9f60d07ef270190c04d76224436a838c53d83ce931134f28224b53e98e',
  'icons/icon-192.png': 'cb8df0350caa1585c81330ed0affc6b0810ee8408dded096b54a434c825fada6',
  'icons/icon-512.png': 'fddcbf87fddfd11acdc51fcf39cc87dcc3f7aea0e25a73894e6519cebf09ee20',
  'icons/icon-maskable-512.png': 'fddcbf87fddfd11acdc51fcf39cc87dcc3f7aea0e25a73894e6519cebf09ee20',
  'icons/preview.png': '94d60d3b86d64c6fcb0a1933eb2250f5ba0093295b2ddb237695cffec7410f3b',
  'index.html': 'b9fa0a0c37e97e1698c687b4e960b48fbd995acedf433b1f05b518cecf83b7f3',
  'manifest.webmanifest': '985515d4f98fe47e35403eeffb0abeb42a28369cff5d12b6743f59b366dfc80a',
  'privacy.html': '1b450b06ef951243e76a5f03ee4dfb8966703f48326a645d4d8138b1d4452890',
  'src/app.js': 'd5c7bf83dd07be1cc428f7f2a7ef47229f816b61e047db5b8910ea592ca9f388',
  'src/photo.js': '368c79945f7090be272d7b364487056e6c65f121c233f2ee0a96501bfcb8a5de',
  'src/picture.js': '3a2927c53dcd19d67aedb73a7ab7e3fc01e166bd063e8b28e1c57a1def65be67',
  'src/store.js': '04d35c31ad1742f477fc7b4df0120b2a2681316d1df4972ea487d9880c280e87',
  'src/tada.js': 'c5e6dfd9193a66743ef8a198b516d4b05886e1e28227249432c141abcf7c2959',
  'support.html': '235dae86101825460c3a3807ef3e78606dbd33e3c0bc9a724d06037e8cb9bc75',
};
// END offline

const ROOT = new URL(self.registration.scope);               // this folder, with its trailing slash
const at = (path) => new URL(path, ROOT).href;

const hex = (buf) => Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');

/** Every file fetched past the browser's HTTP cache and checked, then stored in one go. */
async function install() {
  const got = [];
  for (const path of Object.keys(FILES)) {
    const res = await fetch(at(path), { cache: 'reload' });
    if (!res.ok) throw new Error(path + ' answered ' + res.status);
    const copy = res.clone();
    if (hex(await crypto.subtle.digest('SHA-256', await res.arrayBuffer())) !== FILES[path]) {
      throw new Error(path + ' is not the version this worker was made for');
    }
    got.push([path, copy]);
  }
  try {
    const cache = await caches.open(CACHE);
    for (const [path, res] of got) {
      await cache.put(at(path), res.clone());
      if (path === 'index.html') await cache.put(ROOT.href, res.clone());   // ./ and index.html are one file
    }
  } catch (e) {
    await caches.delete(CACHE);
    throw e;
  }
}

// Every tool on this origin shares one cache store: only older tada- caches are ours to delete.
async function activate() {
  for (const key of await caches.keys()) if (key.startsWith('tada-') && key !== CACHE) await caches.delete(key);
  await self.clients.claim();
}

/** The stored copy of a file, or the network if the store has none. */
async function stored(url, request) {
  const hit = await (await caches.open(CACHE)).match(url, { ignoreSearch: true });
  return hit || fetch(request);
}

self.addEventListener('install', (event) => {
  event.waitUntil(install().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(activate());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== ROOT.origin || !url.pathname.startsWith(ROOT.pathname)) return;
  const path = url.pathname.slice(ROOT.pathname.length);
  if (Object.prototype.hasOwnProperty.call(FILES, path)) return event.respondWith(stored(at(path), request));
  if (request.mode === 'navigate') event.respondWith(stored(ROOT.href, request));
});
