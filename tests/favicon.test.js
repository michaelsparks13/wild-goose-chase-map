// favicon.test.js — every built page's icon links resolve.
//
// The SVG favicon was replaced by a PNG in May 2026 and the map templates were
// updated, but the landing page kept pointing at the deleted SVG and 404ed on
// every visit for months. Scan every built page so no icon link can go stale.

import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

const DIST = path.resolve(__dirname, '..', 'dist');

function htmlFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return htmlFiles(full);
    return entry.name.endsWith('.html') ? [full] : [];
  });
}

function iconHrefs(html) {
  return [...html.matchAll(/<link\b[^>]*\brel="(?:icon|apple-touch-icon)"[^>]*>/g)]
    .map(([tag]) => tag.match(/\bhref="([^"]+)"/)[1]);
}

// Every page loads the favicon, so it is held to icon size. It once shipped
// as the 1254 px, 1.7 MB master logo.
const FAVICON = path.join(DIST, 'assets', 'favicon.png');
const FAVICON_MAX_BYTES = 32_000;
const FAVICON_MAX_PX = 256;

describe('favicons', () => {
  const pages = htmlFiles(DIST);

  it('the landing page declares an icon', () => {
    expect(iconHrefs(fs.readFileSync(path.join(DIST, 'index.html'), 'utf8')).length).toBeGreaterThan(0);
  });

  it('every icon link on every built page resolves to a file in dist', () => {
    expect(pages.length).toBeGreaterThan(1);
    for (const page of pages) {
      for (const href of iconHrefs(fs.readFileSync(page, 'utf8'))) {
        if (/^(https?:|data:)/.test(href)) continue;
        expect(href.startsWith('/'), `${path.relative(DIST, page)}: ${href} should be site-absolute`).toBe(true);
        expect(fs.existsSync(path.join(DIST, href.slice(1))), `${path.relative(DIST, page)}: ${href}`).toBe(true);
      }
    }
  });

  it('ships the favicon at icon size, not as the master logo', () => {
    const buf = fs.readFileSync(FAVICON);
    // PNG IHDR: width and height are the big-endian words at bytes 16 and 20.
    const width = buf.readUInt32BE(16);
    const height = buf.readUInt32BE(20);
    expect(width).toBe(height);
    expect(width).toBeLessThanOrEqual(FAVICON_MAX_PX);
    expect(buf.length).toBeLessThanOrEqual(FAVICON_MAX_BYTES);
  });
});
