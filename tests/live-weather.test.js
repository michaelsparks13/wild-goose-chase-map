import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { readFileSync, readdirSync, existsSync } from 'fs';
import { resolve } from 'path';
import liveWeather from '../src/shared/live-weather.js';

// live-weather.js owns every runtime call to a third-party weather API.
// On 2026-12-01 Open-Meteo returned 503s for hours; these tests pin the
// contract that keeps such an outage quiet: one failure path, no
// unhandled rejections, and a refresh loop that backs off.

const { fetchJson, nextRefreshDelay, poll } = liveWeather;
const MIN = 60 * 1000;

function response(status, body) {
  return { ok: status >= 200 && status < 300, status, json: vi.fn(() => Promise.resolve(body)) };
}

describe('fetchJson', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('resolves the parsed body for a 2xx response', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(response(200, { current: { temperature_2m: 61 } }))));
    await expect(fetchJson('https://api.open-meteo.com/v1/forecast')).resolves.toEqual({ current: { temperature_2m: 61 } });
  });

  it('passes fetch options through', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(response(200, {})));
    vi.stubGlobal('fetch', fetchMock);
    await fetchJson('https://example.test/a', { cache: 'force-cache' });
    expect(fetchMock).toHaveBeenCalledWith('https://example.test/a', { cache: 'force-cache' });
  });

  it('rejects on a non-2xx status without parsing the body', async () => {
    const res = response(503, { error: true });
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(res)));
    await expect(fetchJson('https://api.open-meteo.com/v1/forecast')).rejects.toThrow('HTTP 503');
    expect(res.json).not.toHaveBeenCalled();
  });

  it('rejects on a network error', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))));
    await expect(fetchJson('https://api.rainviewer.com/public/weather-maps.json')).rejects.toThrow('Failed to fetch');
  });
});

describe('nextRefreshDelay', () => {
  it('is the 10-minute base cadence while healthy', () => {
    expect(nextRefreshDelay(0)).toBe(10 * MIN);
  });

  it('doubles per consecutive failure and caps at 60 minutes', () => {
    expect([1, 2, 3, 4, 10].map(nextRefreshDelay)).toEqual([20 * MIN, 40 * MIN, 60 * MIN, 60 * MIN, 60 * MIN]);
  });

  it('treats nonsense input as healthy', () => {
    expect(nextRefreshDelay(-3)).toBe(10 * MIN);
    expect(nextRefreshDelay(undefined)).toBe(10 * MIN);
  });
});

describe('poll', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  // Let the task's promise settle and the next timeout get scheduled.
  const settle = () => vi.advanceTimersByTimeAsync(0);

  it('runs the task immediately, then every 10 minutes while it succeeds', async () => {
    const task = vi.fn(() => Promise.resolve());
    poll(task);
    expect(task).toHaveBeenCalledTimes(1);
    await settle();
    await vi.advanceTimersByTimeAsync(10 * MIN);
    expect(task).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(10 * MIN);
    expect(task).toHaveBeenCalledTimes(3);
  });

  it('backs off 20 → 40 → 60 minutes while the task keeps failing', async () => {
    const task = vi.fn(() => Promise.reject(new Error('HTTP 503')));
    poll(task);
    await settle();
    await vi.advanceTimersByTimeAsync(20 * MIN - 1);
    expect(task).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(task).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(40 * MIN);
    expect(task).toHaveBeenCalledTimes(3);
    await vi.advanceTimersByTimeAsync(60 * MIN);
    expect(task).toHaveBeenCalledTimes(4);
    await vi.advanceTimersByTimeAsync(60 * MIN);
    expect(task).toHaveBeenCalledTimes(5);
  });

  it('returns to the base cadence once the API recovers', async () => {
    let up = false;
    const task = vi.fn(() => (up ? Promise.resolve() : Promise.reject(new Error('down'))));
    poll(task);
    await settle();
    up = true;
    await vi.advanceTimersByTimeAsync(20 * MIN); // retry after one failure succeeds
    expect(task).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(10 * MIN);
    expect(task).toHaveBeenCalledTimes(3);
  });

  it('swallows task failures so nothing surfaces as an unhandled rejection', async () => {
    const unhandled = vi.fn();
    process.on('unhandledRejection', unhandled);
    try {
      poll(() => Promise.reject(new Error('HTTP 503')));
      await settle();
      await vi.advanceTimersByTimeAsync(20 * MIN);
      expect(unhandled).not.toHaveBeenCalled();
    } finally {
      process.off('unhandledRejection', unhandled);
    }
  });

  it('stop() cancels the pending refresh', async () => {
    const task = vi.fn(() => Promise.resolve());
    const stop = poll(task);
    await settle();
    stop();
    await vi.advanceTimersByTimeAsync(120 * MIN);
    expect(task).toHaveBeenCalledTimes(1);
  });
});

describe('built pages', () => {
  const dist = resolve(__dirname, '../dist/maps');
  const pages = readdirSync(dist)
    .map(slug => resolve(dist, slug, 'index.html'))
    .filter(existsSync)
    .map(file => ({ file, html: readFileSync(file, 'utf-8') }))
    .filter(({ html }) => /id="weatherPanel"|id="rdsWeather"/.test(html));

  it('covers every map with live weather', () => {
    expect(pages.length).toBeGreaterThan(0);
  });

  it.each(pages.map(p => [p.file.split('/').slice(-2, -1)[0], p.html]))(
    '%s defines FSSLiveWeather exactly once, before any caller',
    (_slug, html) => {
      const definitions = html.match(/window\.FSSLiveWeather = /g) || [];
      expect(definitions).toHaveLength(1);
      expect(html.indexOf('window.FSSLiveWeather = ')).toBeLessThan(html.indexOf('FSSLiveWeather.fetchJson('));
    }
  );

  it('weather runtime code never logs to the console', () => {
    for (const f of ['weather-ui.js', 'editorial-runtime.js', 'live-weather.js']) {
      const src = readFileSync(resolve(__dirname, '../src/shared', f), 'utf-8');
      expect(src, f).not.toMatch(/console\.(warn|error|log)/);
    }
  });
});
