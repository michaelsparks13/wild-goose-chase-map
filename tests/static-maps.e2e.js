// static-maps.e2e.js — the static-map gallery at /static-maps/.
//
// Outreach emails link straight to /static-maps/#<id>, so each anchor must
// land its map's heading in view, clear of the fixed nav, at desktop and
// phone sizes, and every map image must actually load.

import { test, expect } from '@playwright/test';

const PAGE = '/static-maps/';
const MAP_IDS = ['wild-goose', 'big-bear-south', 'pocantico-rd'];
const VIEWPORTS = {
  desktop: { width: 1440, height: 900 },
  mobile: { width: 390, height: 844 },
};

function collectErrors(page) {
  const errors = [];
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  page.on('pageerror', err => errors.push(err.message));
  page.on('requestfailed', req => errors.push(`${req.url()} ${req.failure().errorText}`));
  page.on('response', res => { if (res.status() >= 400) errors.push(`${res.status()} ${res.url()}`); });
  return errors;
}

test.describe('static maps gallery', () => {
  test('loads with zero console errors', async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto(PAGE);
    await expect(page.locator('h1')).toHaveText('Static maps');
    await page.waitForLoadState('networkidle');
    expect(errors).toEqual([]);
  });

  test('every map image loads', async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto(PAGE);
    const images = page.locator('.map img');
    await expect(images).toHaveCount(MAP_IDS.length);
    for (let i = 0; i < MAP_IDS.length; i++) {
      const img = images.nth(i);
      await img.scrollIntoViewIfNeeded();
      await expect.poll(() => img.evaluate(el => el.complete && el.naturalWidth)).toBeGreaterThan(0);
    }
    expect(errors).toEqual([]);
  });

  for (const [name, viewport] of Object.entries(VIEWPORTS)) {
    test.describe(`${name} ${viewport.width}×${viewport.height}`, () => {
      test.use({ viewport });

      for (const id of MAP_IDS) {
        test(`#${id} lands its heading in view, below the nav`, async ({ page }) => {
          await page.goto(`${PAGE}#${id}`);
          const heading = page.locator(`#${id} h2`);
          await expect(heading).toBeInViewport();
          // Images above the anchor finishing late must not push it away.
          await page.waitForLoadState('networkidle');
          await expect(heading).toBeInViewport();
          const navBottom = await page.locator('nav').evaluate(el => el.getBoundingClientRect().bottom);
          await expect.poll(() => heading.evaluate(el => el.getBoundingClientRect().top))
            .toBeGreaterThanOrEqual(navBottom - 1);
        });
      }

      test('no map is taller than 1.5 viewports', async ({ page }) => {
        await page.goto(PAGE);
        const heights = await page.locator('.map img').evaluateAll(els => els.map(el => el.getBoundingClientRect().height));
        for (const h of heights) expect(h).toBeLessThanOrEqual(viewport.height * 1.5 + 1);
      });
    });
  }

  test.describe('phone width', () => {
    test.use({ viewport: VIEWPORTS.mobile });

    test('has no horizontal scroll at 390px', async ({ page }) => {
      await page.goto(PAGE);
      await page.waitForLoadState('networkidle');
      const { scrollWidth, innerWidth } = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }));
      expect(scrollWidth).toBeLessThanOrEqual(innerWidth);
    });

    // The landing page clips horizontal overflow, so a nav that outgrows the
    // phone would lose its last link silently rather than add a scrollbar.
    // Each item must also stay on one line: "Static Maps" broken over two
    // lines fits on screen but reads as two links.
    for (const path of ['/', PAGE]) {
      test(`${path} nav fits every item on screen, one line each`, async ({ page }) => {
        await page.goto(path);
        await page.evaluate(() => document.fonts.ready);
        const items = await page.locator('nav .logo, nav .links a').evaluateAll(els => els.map(el => ({
          text: el.textContent,
          right: el.getBoundingClientRect().right,
          lines: el.getClientRects().length,
          height: el.getBoundingClientRect().height,
          lineHeight: parseFloat(getComputedStyle(el).lineHeight) || parseFloat(getComputedStyle(el).fontSize) * 1.6,
        })));
        expect(items).toHaveLength(5);
        for (const item of items) {
          expect(item.right, item.text).toBeLessThanOrEqual(VIEWPORTS.mobile.width);
          expect(item.lines, item.text).toBe(1);
          expect(item.height, item.text).toBeLessThan(item.lineHeight * 1.5);
        }
      });
    }
  });
});
