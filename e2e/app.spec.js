'use strict';
const { test, expect } = require('@playwright/test');
const path = require('node:path');
const Tada = require('../www/src/tada.js');

const PHOTO = path.join(__dirname, '../www/icons/preview.png');
const CHART = '#' + Tada.encode({ kid: 'Mia', parent: 'Dad', chores: ['Dishes', 'Homework'] });
const WEB_URL = 'https://yeetsoft.github.io/ta-da/';

/** Stands in for the bridge Capacitor adds to the page inside the iOS app. */
const asApp = (page) => page.addInitScript(() => {
  window.shared = [];
  window.pictures = [];
  window.Capacitor = {
    isNativePlatform: () => true,
    Plugins: {
      PictureShare: { share: (m) => { window.pictures.push(m.data); return Promise.resolve(); } },
      Share: { share: (m) => { window.shared.push(m); return Promise.reject(new Error('Share canceled')); } },
    },
  };
});

test('a kid snaps every chore, shows them, and they survive a reload', async ({ page }) => {
  await page.goto('./' + CHART);
  await expect(page.getByText('Hi Mia!')).toBeVisible();
  await expect(page.locator('#edit')).toBeHidden();
  await page.setInputFiles('#photo-0', PHOTO);
  await expect(page.locator('#count')).toHaveText('1 of 2 done');
  await page.setInputFiles('#photo-1', PHOTO);
  await expect(page.locator('#hello')).toHaveText('Ta-da!');
  await page.reload();
  await expect(page.locator('#count')).toHaveText('2 of 2 done');
  await page.getByRole('button', { name: 'Show Dad' }).click();
  await page.locator('#show-list').getByRole('button', { name: 'Dishes, done' }).click();
  await expect(page.locator('#viewer-place')).toHaveText('1 of 2');
});

test('photos clear after an hour', async ({ page }) => {
  await page.clock.install();
  await page.goto('./' + CHART);
  await page.setInputFiles('#photo-0', PHOTO);
  await expect(page.locator('#count')).toHaveText('1 of 2 done');
  await page.clock.fastForward('01:01:00');
  await expect(page.locator('#count')).toHaveText('0 of 2 done');
});

test('on the web, links use the page address and app-only buttons stay hidden', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('button', { name: 'Copy link' })).toBeVisible();
  await expect(page.locator('#done')).toBeHidden();
});

test('opens with no connection, and so does the privacy page', async ({ page, context }) => {
  await page.goto('./');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await context.setOffline(true);
  await page.goto('./' + CHART);
  await page.reload();
  await expect(page.getByText('Hi Mia!')).toBeVisible();
  await page.goto('./privacy.html');
  await expect(page.getByRole('heading', { name: 'Privacy', exact: true })).toBeVisible();
});

test('in the app: sets up, sends a link, opens the grid, reopens it, and edits from the gear', async ({ page }) => {
  await asApp(page);
  await page.goto('./');
  await expect(page.locator('#copy')).toBeHidden();
  await page.getByLabel("Your kid's name").fill('Mia');
  await page.getByRole('button', { name: 'Send link' }).click();
  const [message] = await page.evaluate(() => window.shared);
  expect(message.url.startsWith(WEB_URL + '#')).toBe(true);
  expect(Tada.decode(new URL(message.url).hash).kid).toBe('Mia');
  await expect(page.locator('#link-box')).toBeHidden();

  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(page.getByText('Hi Mia!')).toBeVisible();
  await page.goto('about:blank');
  await page.goto('./');
  await expect(page.getByText('Hi Mia!')).toBeVisible();

  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByLabel("Your kid's name")).toHaveValue('Mia');
  await page.getByLabel("Your kid's name").fill('Leo');

  // Closed before Done: the next launch still opens the last finished chart.
  await page.goto('about:blank');
  await page.goto('./');
  await expect(page.getByText('Hi Mia!')).toBeVisible();
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(page.getByText('Hi Leo!')).toBeVisible();
  expect(await page.evaluate(() => navigator.serviceWorker.getRegistrations().then((r) => r.length))).toBe(0);
});

/** Reads a JPEG's size in the page. */
const sizeOf = (page, base64) => page.evaluate(async (data) => {
  const img = new Image();
  img.src = 'data:image/jpeg;base64,' + data;
  await img.decode();
  return { w: img.naturalWidth, h: img.naturalHeight };
}, base64);

test('in the app: sends one tall picture of the chores', async ({ page }) => {
  await asApp(page);
  await page.goto('./' + CHART);
  await expect(page.locator('#count')).toHaveText('0 of 2 done');
  await expect(page.locator('#send-btn')).toBeHidden();
  const send = page.getByRole('button', { name: 'Send to Dad' });
  const sent = () => page.evaluate(() => window.pictures);
  await page.setInputFiles('#photo-0', PHOTO);
  await expect(page.getByRole('button', { name: 'Show Dad' })).toBeVisible();
  await send.click();
  await expect.poll(async () => (await sent()).length).toBe(1);
  await page.setInputFiles('#photo-1', PHOTO);
  await expect(page.locator('#count')).toHaveText('2 of 2 done');
  await send.click();
  await expect.poll(async () => (await sent()).length).toBe(2);
  const [one, two] = await sent();
  const a = await sizeOf(page, one);
  const b = await sizeOf(page, two);
  expect(a.w).toBe(1080);
  expect(b.h).toBeGreaterThan(b.w);
  expect(b.h).toBeGreaterThan(a.h);
});

test('on the web: a refused share keeps the picture for a second tap', async ({ page }) => {
  await page.addInitScript(() => {
    window.sent = [];
    navigator.canShare = () => true;
    navigator.share = (m) => {
      window.sent.push(m.files[0].type);
      return window.sent.length === 1 ? Promise.reject(new DOMException('Too late', 'NotAllowedError')) : Promise.resolve();
    };
  });
  await page.goto('./' + CHART);
  await page.setInputFiles('#photo-0', PHOTO);
  await page.getByRole('button', { name: 'Send to Dad' }).click();
  await page.getByRole('button', { name: 'Tap again to send' }).click();
  await expect(page.getByRole('button', { name: 'Send to Dad' })).toBeEnabled();
  expect(await page.evaluate(() => window.sent)).toEqual(['image/jpeg', 'image/jpeg']);
});

test('makes no request to another site', async ({ page }) => {
  const others = [];
  page.on('request', (r) => { if (/^http/.test(r.url()) && !r.url().startsWith('http://localhost:8123/')) others.push(r.url()); });
  await page.goto('./' + CHART);
  await page.setInputFiles('#photo-0', PHOTO);
  await expect(page.locator('#count')).toHaveText('1 of 2 done');
  expect(others).toEqual([]);
});
