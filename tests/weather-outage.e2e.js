// weather-outage.e2e.js — the page must shrug off a weather API outage.
//
// On 2026-12-01 Open-Meteo returned 503s and live weather failures
// surfaced as console errors on every map with a weather panel. Here
// every weather host answers 503 and we assert the calm path: both
// weather surfaces show their unavailable state, nothing throws, the
// radar never requests tiles, and the course map still works.
//
// pocantico-hills gets live-weather.js through the shared bundle;
// wild-goose (skipSharedJs) gets it through the injected weather
// runtime. Covering both guards each build include path.

import { test, expect, isWeatherOutageError } from './fixtures/weather.js';

test.use({ weatherMode: 'down' });

for (const slug of ['pocantico-hills', 'wild-goose']) {
  test.describe(`${slug} — weather APIs return 503`, () => {
    test('weather surfaces degrade quietly and the map keeps working', async ({ page }) => {
      const errors = [];
      const tileRequests = [];
      page.on('pageerror', err => errors.push('pageerror: ' + err.message));
      page.on('console', msg => {
        if (msg.type() === 'error' && !isWeatherOutageError(msg)) errors.push(msg.text());
      });
      page.on('request', req => {
        if (new URL(req.url()).hostname === 'tilecache.rainviewer.com') tileRequests.push(req.url());
      });

      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(`/maps/${slug}/`);
      await page.waitForFunction(() => window.map && window.map.loaded());

      // Weather panel: calm placeholder, and no pulsing "live" dot.
      const current = page.locator('#weatherCurrent');
      await expect(current).toContainText('Live conditions unavailable');
      await expect(current.locator('.live-dot')).toHaveCount(0);

      // Radar is lazy — bring it into view so its metadata call fires.
      await page.locator('#weatherRadar').scrollIntoViewIfNeeded();
      await expect(page.locator('#weatherRadar')).toContainText('Radar unavailable');
      expect(tileRequests).toEqual([]);

      // Top-bar widget: hides rather than showing a stale or empty cell.
      await expect(page.locator('#rdsWeather')).toHaveClass(/rds-weather--unavailable/);

      // The course map is unaffected.
      const zoom = await page.evaluate(() => {
        const before = window.map.getZoom();
        window.map.jumpTo({ zoom: before + 1 });
        return { before, after: window.map.getZoom() };
      });
      expect(zoom.after).toBeCloseTo(zoom.before + 1);

      expect(errors).toEqual([]);
    });
  });
}
