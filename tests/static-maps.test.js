import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync, statSync } from 'fs';
import { resolve } from 'path';

/**
 * The static-map gallery at /static-maps/ is hand-authored in static/ and
 * copied verbatim into dist/. Outreach emails deep-link to each map by its
 * section id, so the ids, the images behind them, and their byte budgets are
 * the contract these tests hold.
 */
const ROOT = resolve(__dirname, '..');
const DIST = resolve(ROOT, 'dist');
const PAGE = resolve(DIST, 'static-maps/index.html');

const MAP_IDS = ['wild-goose', 'big-bear-south', 'pocantico-rd'];
const DISPLAY_BUDGET = 450_000;
const FULL_BUDGET = 1_500_000;

const html = existsSync(PAGE) ? readFileSync(PAGE, 'utf-8') : '';

/** Site-absolute URL ("/static-maps/img/x.jpg") to its file in dist/. */
function distPath(url) {
  expect(url.startsWith('/'), `${url} should be site-absolute`).toBe(true);
  return resolve(DIST, url.slice(1));
}

/** Width and height from a baseline or progressive JPEG's SOF segment. */
function jpegSize(file) {
  const buf = readFileSync(file);
  let i = 2;
  while (i < buf.length) {
    const marker = buf[i + 1];
    const length = buf.readUInt16BE(i + 2);
    if (marker >= 0xc0 && marker <= 0xc2) {
      return { width: buf.readUInt16BE(i + 7), height: buf.readUInt16BE(i + 5) };
    }
    i += 2 + length;
  }
  throw new Error(`no SOF marker in ${file}`);
}

function sections() {
  return [...html.matchAll(/<section[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/section>/g)]
    .map(([, id, body]) => ({ id, body }));
}

/** The expected map sections, each guaranteed present, so no check passes vacuously. */
function mapSections() {
  const found = new Map(sections().map((s) => [s.id, s.body]));
  return MAP_IDS.map((id) => {
    expect(found.has(id), `section #${id}`).toBe(true);
    return { id, body: found.get(id) };
  });
}

describe('static-maps passthrough', () => {
  it('publishes the gallery at /static-maps/', () => {
    expect(existsSync(PAGE)).toBe(true);
  });

  // vitest reads dist/ but never builds it; fail loud on a stale build.
  it('dist carries the current static/ source, not a stale build', () => {
    const source = resolve(ROOT, 'static/static-maps/index.html');
    expect(html).toBe(readFileSync(source, 'utf-8'));
  });

  it('does not publish the internal README', () => {
    expect(existsSync(resolve(ROOT, 'static/static-maps/README.md'))).toBe(true);
    expect(existsSync(resolve(DIST, 'static-maps/README.md'))).toBe(false);
  });

  it('is linked from the landing page nav', () => {
    const landing = readFileSync(resolve(DIST, 'index.html'), 'utf-8');
    const nav = landing.match(/<nav>([\s\S]*?)<\/nav>/)[1];
    expect(nav).toContain('<a href="/static-maps/">Static Maps</a>');
  });
});

describe('static-maps page', () => {
  it('has one section per map, in order, with unique ids', () => {
    expect(sections().map((s) => s.id)).toEqual(MAP_IDS);
    const allIds = [...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
    expect(new Set(allIds).size).toBe(allIds.length);
  });

  it('gives each section a heading, one image and a full-size link', () => {
    for (const { id, body } of mapSections()) {
      expect(body.match(/<h2[^>]*>[^<]+<\/h2>/g), id).toHaveLength(1);
      expect(body.match(/<img\b/g), id).toHaveLength(1);
      expect(body.match(/>View full size</g), id).toHaveLength(1);
    }
  });

  it('points every image and full-size link at a built file', () => {
    for (const { id, body } of mapSections()) {
      const src = body.match(/<img[^>]*\bsrc="([^"]+)"/)[1];
      const full = body.match(/<a[^>]*\bhref="([^"]+)"[^>]*>View full size</)[1];
      expect(src).toBe(`/static-maps/img/${id}-display.jpg`);
      expect(full).toBe(`/static-maps/img/${id}-full.jpg`);
      expect(existsSync(distPath(src)), src).toBe(true);
      expect(existsSync(distPath(full)), full).toBe(true);
    }
  });

  it('keeps every image within its byte budget', () => {
    for (const id of MAP_IDS) {
      const display = statSync(resolve(DIST, `static-maps/img/${id}-display.jpg`)).size;
      const full = statSync(resolve(DIST, `static-maps/img/${id}-full.jpg`)).size;
      expect(display, `${id} display`).toBeLessThanOrEqual(DISPLAY_BUDGET);
      expect(full, `${id} full`).toBeLessThanOrEqual(FULL_BUDGET);
    }
  });

  // Mismatched attributes distort the map or shift the layout as it loads.
  it('declares each image at its real pixel size, with alt text', () => {
    for (const { id, body } of mapSections()) {
      const img = body.match(/<img[^>]*>/)[0];
      const attr = (name) => (img.match(new RegExp(`\\b${name}="([^"]*)"`)) || [])[1];
      const { width, height } = jpegSize(distPath(attr('src')));
      expect(Number(attr('width')), id).toBe(width);
      expect(Number(attr('height')), id).toBe(height);
      expect(attr('alt').length, id).toBeGreaterThan(40);
    }
  });

  it('lazy-loads every image but the first', () => {
    const loading = mapSections().map(({ body }) => /\bloading="lazy"/.test(body.match(/<img[^>]*>/)[0]));
    expect(loading).toEqual([false, true, true]);
  });

  it('carries canonical, social card and favicon metadata', () => {
    expect(html).toContain('<link rel="canonical" href="https://falsesummitstudio.com/static-maps/">');
    expect(html).toMatch(/<meta name="description" content="[^"]{40,}">/);
    expect(html).toContain('<meta name="twitter:card" content="summary_large_image">');
    const og = html.match(/<meta property="og:image" content="https:\/\/falsesummitstudio\.com(\/[^"]+)">/);
    expect(og[1]).toBe('/static-maps/img/wild-goose-display.jpg');
    expect(existsSync(distPath(og[1]))).toBe(true);
    const icon = html.match(/<link rel="icon"[^>]*href="([^"]+)"/)[1];
    expect(existsSync(distPath(icon)), icon).toBe(true);
  });

  it('asks for the next race by email', () => {
    expect(html).toContain('Want one for your race?');
    expect(html).toContain('href="mailto:michael@falsesummitstudio.com"');
  });
});
