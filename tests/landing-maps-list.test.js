// landing-maps-list.test.js — the home page's "Race Maps" portfolio list.
//
// Every row must link to a page the build actually emits, and rows must
// be numbered 01..N in order, so adding a map can't ship a dead link or
// a skipped/duplicated number.

import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

const ROOT = path.resolve(__dirname, '..');
const landingHtml = fs.readFileSync(path.join(ROOT, 'dist', 'index.html'), 'utf8');

function mapRows(html) {
  const rowPattern = /<a href="([^"]+)" class="map-row[^"]*">\s*<span class="num">(\d+)<\/span>\s*<span class="name">([^<]+)<\/span>/g;
  return [...html.matchAll(rowPattern)].map(([, href, num, name]) => ({ href, num, name }));
}

describe('landing page maps list', () => {
  const rows = mapRows(landingHtml);

  it('lists the Tupper Lake Tinman map', () => {
    expect(rows.map(r => r.href)).toContain('maps/tupper-lake-tinman/index.html');
  });

  it('links every row to a built page', () => {
    expect(rows.length).toBeGreaterThan(0);
    for (const { href } of rows) {
      expect(fs.existsSync(path.join(ROOT, 'dist', href)), href).toBe(true);
    }
  });

  it('numbers rows sequentially from 01', () => {
    rows.forEach((row, i) => {
      expect(row.num).toBe(String(i + 1).padStart(2, '0'));
    });
  });
});
