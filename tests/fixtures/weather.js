// Hermetic third-party weather for the e2e suite.
//
// Every map with a Weather Intelligence panel or top-bar weather widget
// calls Open-Meteo and RainViewer at runtime. Letting the suite hit them
// for real made it fail whenever they did (Open-Meteo 503s, 2026-12-01).
// Specs that load such a map import `test` from here instead of
// '@playwright/test'; an auto fixture answers those hosts with the canned
// payloads in ./weather/ before the page makes its first request.
//
// To exercise an outage, opt a describe block into the 503 mode:
//
//   test.use({ weatherMode: 'down' });
//
// and filter the browser's own "Failed to load resource" lines for those
// hosts out of zero-console-error assertions with isWeatherOutageError().

import { test as base, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';

const fixture = name => fs.readFileSync(path.join(__dirname, 'weather', name));

const RESPONSES = {
  'api.open-meteo.com': { contentType: 'application/json', body: fixture('open-meteo-forecast.json') },
  'air-quality-api.open-meteo.com': { contentType: 'application/json', body: fixture('open-meteo-air-quality.json') },
  'api.rainviewer.com': { contentType: 'application/json', body: fixture('rainviewer-weather-maps.json') },
  'tilecache.rainviewer.com': { contentType: 'image/png', body: fixture('rainviewer-tile.png') },
};

export const WEATHER_HOSTS = Object.keys(RESPONSES);

const isWeatherUrl = url => WEATHER_HOSTS.includes(new URL(url).hostname);

// Chrome logs "Failed to load resource: … 503" for every failed request,
// and page JS cannot suppress it. In 'down' mode those lines are
// expected; everything else still counts as a console error.
export function isWeatherOutageError(msg) {
  const url = msg.location().url;
  return msg.text().startsWith('Failed to load resource: the server responded with a status of 503')
    && Boolean(url) && isWeatherUrl(url);
}

export const test = base.extend({
  weatherMode: ['stub', { option: true }],

  weatherRoutes: [async ({ page, weatherMode }, use) => {
    // The real APIs send CORS headers on errors too, so a 503 reaches the
    // page as a 503 rather than as an opaque CORS failure.
    const headers = { 'access-control-allow-origin': '*' };
    await page.route(isWeatherUrl, route => {
      if (weatherMode === 'down') {
        return route.fulfill({ status: 503, contentType: 'text/plain', body: 'Service Unavailable', headers });
      }
      const { contentType, body } = RESPONSES[new URL(route.request().url()).hostname];
      return route.fulfill({ status: 200, contentType, body, headers });
    });
    await use();
  }, { auto: true }],
});

export { expect };
