'use strict';
// Draws the App Store screenshots into fastlane/screenshots/en-US, at the sizes Apple asks for.
// Run it on a Mac to get the same rounded font as the app. The "photos" are drawings.
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('@playwright/test');
const { serve } = require('./serve.js');
const Tada = require('../www/src/tada.js');

const OUT = path.join(__dirname, '../fastlane/screenshots/en-US');
const DEVICES = [
  { name: 'iphone-6.9', viewport: { width: 440, height: 956 }, deviceScaleFactor: 3 },
  { name: 'ipad-13', viewport: { width: 1032, height: 1376 }, deviceScaleFactor: 2 },
];
const CHART = { kid: 'Mia', parent: 'Dad', chores: Tada.DEFAULT_CHORES };
const PHONE_FRAGMENT = Tada.encode(CHART);

const scene = (wall, floor, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900" viewBox="0 0 400 300">
<rect width="400" height="300" fill="${wall}"/><rect y="215" width="400" height="85" fill="${floor}"/>${body}</svg>`;
const SCENES = [
  scene('#F3E3CF', '#B98A5E', '<rect x="60" y="60" width="280" height="12" rx="6" fill="#8A5A34"/><path d="M100 72l-28 100h56z" fill="#E4572E"/><path d="M200 72l-30 110h60z" fill="#2E86AB"/><path d="M300 72l-28 95h56z" fill="#5B8C5A"/><rect x="90" y="225" width="50" height="22" rx="10" fill="#4A4A68"/><rect x="150" y="225" width="50" height="22" rx="10" fill="#4A4A68"/>'),
  scene('#DDEFF5', '#C9CED6', '<rect x="60" y="195" width="280" height="24" rx="8" fill="#8D99AE"/><g stroke="#B8C4D0" stroke-width="5" fill="#fff"><circle cx="120" cy="150" r="46"/><circle cx="185" cy="150" r="46"/><circle cx="250" cy="150" r="46"/></g><rect x="300" y="135" width="34" height="60" rx="6" fill="#FFC233"/>'),
  scene('#FBEFD9', '#D9B98C', '<rect x="40" y="150" width="320" height="26" rx="8" fill="#9C6B3F"/><rect x="66" y="176" width="18" height="90" fill="#7E5430"/><rect x="316" y="176" width="18" height="90" fill="#7E5430"/><path d="M180 150l6-46h28l6 46z" fill="#6FB1D6"/><g fill="#F26C8C"><circle cx="186" cy="88" r="16"/><circle cx="212" cy="80" r="18"/></g>'),
  scene('#E6E0F2', '#C7A98B', '<rect x="50" y="90" width="300" height="110" rx="26" fill="#6A8D92"/><rect x="34" y="140" width="332" height="86" rx="24" fill="#7FA6AB"/><rect x="80" y="104" width="68" height="62" rx="14" fill="#FFC233"/><rect x="252" y="104" width="68" height="62" rx="14" fill="#FF8F7E"/>'),
  scene('#F7E6E1', '#A8795A', '<g fill="#C99A6B" stroke="#8A5A34" stroke-width="4"><rect x="60" y="215" width="280" height="42"/><rect x="100" y="173" width="240" height="42"/><rect x="140" y="131" width="200" height="42"/><rect x="180" y="89" width="160" height="42"/></g>'),
  scene('#E3F0DD', '#A9794F', '<rect x="90" y="70" width="220" height="160" rx="6" fill="#fff" stroke="#C9CED6" stroke-width="4"/><g stroke="#9DB4C0" stroke-width="6" stroke-linecap="round"><path d="M115 105h120M115 135h165M115 165h140M115 195h90"/></g><path d="M262 190l14 16 28-40" fill="none" stroke="#3FA66B" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/>'),
];

(async () => {
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });
  const server = await serve(0);
  const url = `http://localhost:${server.address().port}/`;
  const browser = await chromium.launch();
  try {
    const drawer = await browser.newPage({ viewport: { width: 1200, height: 900 } });
    const photos = [];
    for (const svg of SCENES) {
      await drawer.setContent(`<body style="margin:0">${svg}</body>`);
      photos.push({ name: 'photo.png', mimeType: 'image/png', buffer: await drawer.screenshot() });
    }
    for (const { name, ...device } of DEVICES) {
      const context = await browser.newContext({ ...device, reducedMotion: 'reduce', serviceWorkers: 'block' });
      await context.addInitScript(() => { window.Capacitor = { isNativePlatform: () => true, Plugins: {} }; });
      const page = await context.newPage();
      const shot = (n) => page.screenshot({ path: path.join(OUT, `${name}-${n}.png`) });
      const snap = async (from, to) => {
        for (let i = from; i < to; i++) {
          await page.setInputFiles('#photo-' + i, photos[i]);
          await page.waitForFunction((n) => document.getElementById('count').textContent.startsWith(n + ' of'), i + 1);
        }
        await page.evaluate(() => document.activeElement.blur());
      };
      await page.goto(url + '#' + PHONE_FRAGMENT);
      await page.locator('#hello').waitFor();
      await snap(0, 4);
      await shot('1-grid');
      await snap(4, 6);
      await shot('2-done');
      await page.locator('#show-btn').click();
      await page.locator('#show-list .photo-btn').nth(1).click();
      await page.evaluate(() => document.activeElement.blur());
      await shot('3-photo');
      await page.locator('#viewer-close').click();
      await page.locator('#show-close').click();
      await page.locator('#edit').click();
      await page.locator('#kid-name').fill(CHART.kid);
      await page.locator('#parent-name').fill(CHART.parent);
      await page.evaluate(() => { document.activeElement.blur(); window.scrollTo(0, 0); });
      await shot('4-setup');
      await context.close();
    }
  } finally {
    await browser.close();
    server.close();
  }
})();
