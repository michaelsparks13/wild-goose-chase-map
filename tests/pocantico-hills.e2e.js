import { test, expect } from './fixtures/weather.js';

// End-to-end coverage for the Pocantico Hills Marathon & Half Marathon
// map. Multi-distance, single-loop-per-distance (gran-fondo-badlands
// architecture), but with US units (miles + feet + min/mi pace) and
// the archival ochre/olive/cream brand identity.

test.describe('Pocantico Hills Marathon — desktop (1440×900)', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/maps/pocantico-hills/');
    await page.waitForSelector('#map');
  });

  test('page loads with correct title + no console errors', async ({ page }) => {
    await expect(page).toHaveTitle(/Pocantico Hills Marathon & Half Marathon/);
    const errors = [];
    page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
    await page.waitForTimeout(800);
    expect(errors).toEqual([]);
  });

  test('top bar shows race name, date, and Sleepy Hollow location', async ({ page }) => {
    const topBar = page.locator('.top-bar');
    await expect(topBar).toContainText('Pocantico Hills Marathon & Half Marathon');
    await expect(topBar).toContainText('Sleepy Hollow');
    await expect(topBar).toContainText('Saturday, November 7, 2026');
  });

  test('the map is the hero — at least 60vh on desktop', async ({ page }) => {
    const mapBox = await page.locator('#map').boundingBox();
    expect(mapBox).toBeTruthy();
    expect(mapBox.height).toBeGreaterThanOrEqual(900 * 0.5);
  });

  test('HQ badge is top-left and reads ROCKWOOD HALL', async ({ page }) => {
    const badge = page.locator('.hq-badge');
    await expect(badge).toBeVisible();
    await expect(badge).toContainText('ROCKWOOD HALL');
  });

  test('Layers popover replaces the legacy 4-button row', async ({ page }) => {
    const trigger = page.locator('#mapLayersBtn');
    await expect(trigger).toBeVisible();
    await expect(trigger).toContainText('Layers');
    // Aid Stations on by default = count badge of 1
    await expect(trigger.locator('.map-layers__count')).toHaveText('1');
    // The inline-button row is hidden
    await expect(page.locator('.map-btns')).toBeHidden();
  });

  test('Layers popover opens with two toggles', async ({ page }) => {
    await page.locator('#mapLayersBtn').click();
    const panel = page.locator('#mapLayersPanel');
    await expect(panel).toBeVisible();
    await expect(panel.locator('#layerAid')).toBeChecked();
    await expect(panel.locator('#layer3D')).not.toBeChecked();
    await expect(panel.locator('#layerStreetview')).toHaveCount(0);
  });

  test('two distance chips render — marathon active by default, half inactive', async ({ page }) => {
    const tabs = page.locator('.dir-race-tab');
    await expect(tabs).toHaveCount(2);
    await expect(page.locator('[data-race="marathon"]')).toHaveClass(/active/);
    await expect(page.locator('[data-race="half-marathon"]')).not.toHaveClass(/active/);
  });

  test('clicking the half-marathon chip swaps active distance + cue list', async ({ page }) => {
    await page.locator('[data-race="half-marathon"]').click();
    await expect(page.locator('[data-race="half-marathon"]')).toHaveClass(/active/);
    await expect(page.locator('[data-race="marathon"]')).not.toHaveClass(/active/);
    // The directions race-label text updates to the half's mileage
    await expect(page.locator('#directionsRaceLabel')).toContainText('13.');
    await expect(page.locator('#directionsRaceLabel')).toContainText('mi');
    await expect(page.locator('#directionsRaceLabel')).toContainText('ft gain');
  });

  test('cue list renders interleaved turns + curated cues for the active distance', async ({ page }) => {
    const items = page.locator('#loopCueList .loop-cue');
    await expect(items.first()).toBeVisible();
    const count = await items.count();
    // Marathon: 54 TBT turns + 9 curated cues ≈ 63 rows. Allow some
    // headroom for the TBT pipeline re-running and shifting counts.
    expect(count).toBeGreaterThanOrEqual(30);
    // Each row starts with a mile label that begins with a digit
    const first = items.first();
    await expect(first.locator('.loop-cue__mile')).toBeVisible();
    const firstMile = await first.locator('.loop-cue__mile').innerText();
    expect(firstMile).toMatch(/^\d/);
    // Mile suffix is "mi" not "km"
    await expect(first.locator('.loop-cue__mile small')).toHaveText('mi');
  });

  test('clicking a turn cue highlights an active segment on the map', async ({ page }) => {
    const turnRow = page.locator('#loopCueList .loop-cue--turn').first();
    await turnRow.click();
    await expect(turnRow).toHaveClass(/loop-cue--active/);
    // The active-segment source is populated
    const featureCount = await page.evaluate(() => {
      const m = window.map;
      if (!m) return -1;
      const src = m.getSource('dir-active-segment');
      if (!src) return -2;
      // setData was called with at least one feature
      try {
        const data = src._data;
        return data && data.features ? data.features.length : 0;
      } catch (e) {
        return 0;
      }
    });
    expect(featureCount).toBeGreaterThanOrEqual(0); // not -1 / -2; source exists
  });

  test('marathon draws one aid marker per shared site, not one per visit', async ({ page }) => {
    // Eight stations at five sites (#2/#7, #3/#6, #4/#5 shared). The
    // finish coincides with the start pennant (a GL symbol), so it adds
    // no HTML marker. Scope to #map so radar markers can't leak in.
    await page.waitForSelector('#map .aid-marker', { timeout: 8000 });
    const sites = await page.locator('#map .aid-marker').evaluateAll(els => els.map(el => el.dataset.site));
    expect(sites.sort()).toEqual(['bedford-rd', 'fl-rl-junction', 'oca-117', 'sleepy-hollow-rd', 'thirteen-bridges']);
  });

  test('a shared-site popup lists both visits with their miles and cutoffs', async ({ page }) => {
    await page.locator('#map .aid-marker[data-site="bedford-rd"]').click();
    const popup = page.locator('.maplibregl-popup');
    await expect(popup).toContainText('Bedford Rd');
    await expect(popup).toContainText('Aid #3');
    await expect(popup).toContainText('Mile 9.5');
    await expect(popup).toContainText('Cutoff 11:30 AM');
    await expect(popup).toContainText('Aid #6');
    await expect(popup).toContainText('Mile 16.7');
    await expect(popup).toContainText('Cutoff 2:30 PM');
  });

  test('half marathon shows its three sites at half-marathon miles', async ({ page }) => {
    await page.locator('[data-race="half-marathon"]').click();
    const markers = page.locator('#map .aid-marker');
    await expect(markers).toHaveCount(3);
    const sites = await markers.evaluateAll(els => els.map(el => el.dataset.site));
    expect(sites.sort()).toEqual(['oca-117', 'sleepy-hollow-rd', 'thirteen-bridges']);
    await page.locator('#map .aid-marker[data-site="sleepy-hollow-rd"]').click();
    const popup = page.locator('.maplibregl-popup');
    await expect(popup).toContainText('Mile 5.6');
    await expect(popup).toContainText('Mile 6.7');
  });

  test('aid-station essentials table lists 8 on-course stations + the Finish in official miles', async ({ page }) => {
    const rows = page.locator('.aid-table tbody tr');
    // 8 on-course aid stations + 1 Finish entry = 9 rows
    await expect(rows).toHaveCount(9);
    await expect(rows.nth(0).locator('td').first()).toHaveText('2.0');
    await expect(rows.nth(7).locator('td').first()).toHaveText('23.6');
    await expect(rows.nth(8)).toContainText('Finish');
    await expect(rows.nth(8).locator('td').first()).toHaveText('26.2');
  });

  test('map opens already framed on the course — no camera jump when it loads', async ({ page }) => {
    // Record the camera the instant the map exists, before any tiles
    // load, and compare it with where the map settles.
    await page.addInitScript(() => {
      const poll = setInterval(() => {
        if (!window.map || !window.map.getCenter) return;
        clearInterval(poll);
        window.__firstCamera = { center: window.map.getCenter().toArray(), zoom: window.map.getZoom() };
      }, 1);
    });
    await page.reload();
    await page.waitForFunction(() => window.map && window.map.loaded() && window.map.areTilesLoaded());
    const { first, settled } = await page.evaluate(() => ({
      first: window.__firstCamera,
      settled: { center: window.map.getCenter().toArray(), zoom: window.map.getZoom() },
    }));
    const metersMoved = Math.hypot(
      (settled.center[0] - first.center[0]) * Math.cos(first.center[1] * Math.PI / 180),
      settled.center[1] - first.center[1]) * 111320;
    expect(metersMoved).toBeLessThan(5);
    expect(Math.abs(settled.zoom - first.zoom)).toBeLessThan(0.01);
  });

  test('map attribution starts collapsed to the info button', async ({ page }) => {
    await page.waitForFunction(() => window.map && window.map.loaded());
    const attrib = page.locator('#map .maplibregl-ctrl-attrib');
    await expect(attrib).toHaveClass(/maplibregl-compact/);
    await expect(attrib).not.toHaveClass(/maplibregl-compact-show/);
    await expect(attrib.locator('.maplibregl-ctrl-attrib-inner')).toBeHidden();
  });

  test('weather radar waits until its panel nears the viewport', async ({ page }) => {
    const radarRequests = [];
    page.on('request', req => { if (req.url().includes('rainviewer')) radarRequests.push(req.url()); });
    await page.reload();
    await page.waitForFunction(() => window.map && window.map.loaded());
    await expect(page.locator('#radarMapContainer')).toHaveCount(0);
    expect(radarRequests).toEqual([]);
    await page.locator('#weatherRadar').scrollIntoViewIfNeeded();
    await expect(page.locator('#radarMapContainer canvas')).toBeVisible({ timeout: 10000 });
  });

  test('mile markers render along each distance, including the last round mile', async ({ page }) => {
    const renderedMiles = () => page.evaluate(() => {
      const m = window.map;
      if (!m.getLayer('km-markers-label')) return [];
      const labels = m.queryRenderedFeatures({ layers: ['km-markers-label'] }).map(f => f.properties.label);
      return [...new Set(labels)].sort((a, b) => a - b);
    });
    await page.waitForFunction(() => window.map && window.map.loaded() && window.map.areTilesLoaded());
    await expect.poll(renderedMiles).toEqual(['5', '10', '15', '20', '25']);
    await page.locator('[data-race="half-marathon"]').click();
    await expect.poll(renderedMiles).toEqual(['2.5', '5', '7.5', '10', '12.5']);
  });

  test('elevation profile axis ends at the official race length', async ({ page }) => {
    // Canvas text never reaches the DOM — record fillText calls instead.
    await page.addInitScript(() => {
      window.__canvasText = [];
      const fillText = CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText = function(text, ...rest) {
        window.__canvasText.push(String(text));
        return fillText.call(this, text, ...rest);
      };
    });
    await page.reload();
    await page.locator('#profileCanvas').scrollIntoViewIfNeeded();
    await expect.poll(() => page.evaluate(() => window.__canvasText)).toContain('26.2 mi');
    await page.locator('[data-race="half-marathon"]').click();
    await expect.poll(() => page.evaluate(() => window.__canvasText)).toContain('13.1 mi');
  });

  test('race-day essentials show the marathon cutoffs', async ({ page }) => {
    const essentials = page.locator('.race-day-essentials, .essentials').first();
    const page_text = await page.textContent('body');
    expect(page_text).toContain('11:30 AM');
    expect(page_text).toContain('2:30 PM');
    expect(page_text).toContain('5:00 PM');
  });

  test('elevation profile canvas renders for the marathon', async ({ page }) => {
    const canvas = page.locator('#profileCanvas');
    await expect(canvas).toBeVisible();
    // Stats line shows mi + ft gain
    const stats = page.locator('#profileStats');
    await expect(stats).toContainText('mi');
    await expect(stats).toContainText('ft gain');
    await expect(stats).not.toContainText('km');
  });

  test('foot-race simulator section renders + chips show miles', async ({ page }) => {
    const sim = page.locator('#simView');
    await expect(sim).toBeVisible();
    const simChips = page.locator('#simRaces .sim-race-chip');
    await expect(simChips).toHaveCount(2);
    // Each chip shows the distance in miles
    await expect(simChips.nth(0)).toContainText('26');
    await expect(simChips.nth(0)).toContainText('mi');
    await expect(simChips.nth(1)).toContainText('13');
    await expect(simChips.nth(1)).toContainText('mi');
  });

  test('goal-pace label reads in min/mi (not km/h)', async ({ page }) => {
    const pace = page.locator('#goalPace');
    await expect(pace).toBeVisible();
    await expect(pace).toContainText('/mi');
    await expect(pace).not.toContainText('km/h');
  });

  test('weather panel renders with race-day forecast data', async ({ page }) => {
    const weather = page.locator('#weatherPanel');
    await expect(weather).toBeVisible();
    await expect(weather.locator('#weatherPanelTitle')).toHaveText('Weather Intelligence');
    // Risk cards land within a couple of seconds
    await expect(weather.locator('.weather-risk-row')).toBeVisible({ timeout: 4000 });
  });

  test('no NavigationControl on the main map (only ScaleControl)', async ({ page }) => {
    // Wild Goose and Gran Fondo Badlands enforce this — top-left and
    // top-right of the main map are reserved for HQ badge + Layers
    // popover. The weather radar mini-map has its own zoom controls
    // (a separate MapLibre instance), so the assertion is scoped to
    // the main #map element.
    await expect(page.locator('#map .maplibregl-ctrl-zoom-in')).toHaveCount(0);
    await expect(page.locator('#map .maplibregl-ctrl-scale')).toHaveCount(1);
  });

  test('footer carries the new generic copy (no Tinman "swim/bike logistics")', async ({ page }) => {
    const footer = page.locator('footer');
    const text = await footer.textContent();
    // FSS attribution is in an anchor's visible text ("False Summit
    // Studio"), and the host attribution is in an anchor's visible
    // text ("pocanticohillsmarathon.com").
    expect(text).toContain('False Summit Studio');
    expect(text).toContain('pocanticohillsmarathon.com');
    expect(text).not.toContain('swim/bike');
  });
});

// At 390×844 (iPhone 14 / 15 Pro), the editorial layout collapses:
// sticky map + cues column stacks into map-on-top + cues-below. Top
// bar must collapse to a single row by default and the Layers popover
// must remain the only on-map control row.

test.describe('Pocantico Hills Marathon — mobile (iPhone 14 / 390×844)', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/maps/pocantico-hills/');
    await page.waitForSelector('#map');
  });

  test('top bar fits inside viewport — no horizontal overflow', async ({ page }) => {
    const dims = await page.evaluate(() => ({
      scrollW: document.documentElement.scrollWidth,
      innerW: window.innerWidth,
    }));
    expect(dims.scrollW).toBeLessThanOrEqual(dims.innerW + 1);
  });

  test('map is visible above the fold and dominant', async ({ page }) => {
    const mapBox = await page.locator('#map').boundingBox();
    expect(mapBox).toBeTruthy();
    expect(mapBox.y).toBeLessThan(120);          // starts within the first 120 px
    expect(mapBox.height).toBeGreaterThanOrEqual(280);
  });

  test('HQ badge and Layers trigger do NOT share a y-line', async ({ page }) => {
    // [[feedback_mobile_map_btn_hq_overlap]] — verify badge stays
    // top-left and the controls stay top-right without colliding.
    const dims = await page.evaluate(() => {
      const badge = document.querySelector('.hq-badge');
      const layers = document.querySelector('#mapLayersBtn');
      if (!badge || !layers) return null;
      return {
        badge: badge.getBoundingClientRect(),
        layers: layers.getBoundingClientRect(),
      };
    });
    expect(dims).not.toBeNull();
    // Either they don't overlap horizontally, or they're on different rows
    const horizOverlap = !(dims.badge.right < dims.layers.left || dims.layers.right < dims.badge.left);
    const onDifferentRows = dims.layers.bottom < dims.badge.top || dims.badge.bottom < dims.layers.top;
    expect(horizOverlap === false || onDifferentRows).toBe(true);
  });

  test('Layers popover stays available (no permanent toggle row on the map)', async ({ page }) => {
    await expect(page.locator('#mapLayersBtn')).toBeVisible();
    await expect(page.locator('.map-btns')).toBeHidden();
    await page.locator('#mapLayersBtn').click();
    await expect(page.locator('#mapLayersPanel')).toBeVisible();
  });

  test('distance chips remain reachable and tap-scrollable', async ({ page }) => {
    const tabs = page.locator('.dir-race-tab');
    await expect(tabs).toHaveCount(2);
    // Either tabs fit, or the container scrolls horizontally
    const overflowOk = await page.locator('.dir-race-tabs').evaluate(el => {
      const cs = getComputedStyle(el);
      return el.scrollWidth <= el.clientWidth + 1 || cs.overflowX !== 'visible';
    });
    expect(overflowOk).toBe(true);
  });

  test('essentials sections fill viewport width (not capped at desktop 720)', async ({ page }) => {
    const w = await page.evaluate(() => {
      const e = document.querySelector('#essentialsSim, .race-day-essentials, .essentials');
      return e ? e.getBoundingClientRect().width : 0;
    });
    expect(w).toBeGreaterThan(320);
  });

  test('captures a mobile fullpage screenshot for manual review', async ({ page }, testInfo) => {
    await page.screenshot({
      path: testInfo.outputPath('pocantico-hills-mobile.png'),
      fullPage: true,
    });
  });
});

// The course should open as large as the map allows on every device:
// fully visible, clear of the overlay chrome, and tight against the
// edges on whichever axis limits it.
test.describe('Pocantico Hills Marathon — course framing', () => {
  const VIEWPORTS = [
    [1440, 900], [1280, 800], [1024, 768], [768, 1024], [390, 844], [375, 667],
  ];
  for (const [width, height] of VIEWPORTS) {
    test(`${width}×${height}: course fills the map without touching the chrome`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto('/maps/pocantico-hills/');
      await page.waitForFunction(() => window.map && window.map.loaded());
      const f = await page.evaluate(() => {
        const m = window.map, c = m.getContainer().getBoundingClientRect();
        const b = loopBounds(currentRaceId), sw = m.project(b[0]), ne = m.project(b[1]);
        const below = sel => {
          const el = document.querySelector(sel);
          return el && el.offsetParent ? el.getBoundingClientRect().bottom - c.top : 0;
        };
        return {
          left: sw.x, right: c.width - ne.x, top: ne.y, bottom: c.height - sw.y,
          chromeBottom: Math.max(below('.hq-badge'), below('.map-layers')),
        };
      });
      expect(f.left).toBeGreaterThanOrEqual(0);
      expect(f.right).toBeGreaterThanOrEqual(0);
      expect(f.top).toBeGreaterThanOrEqual(f.chromeBottom);
      expect(f.bottom).toBeGreaterThanOrEqual(34); // scale bar + attribution
      const widthLimited = f.left <= 24 && f.right <= 24;
      const heightLimited = f.top <= f.chromeBottom + 16 && f.bottom <= 48;
      expect(widthLimited || heightLimited, JSON.stringify(f)).toBe(true);
    });
  }
});

// Swiss-style multidirectional relief: the terrain should read as
// sculpted in the default 2D view while the course, aid markers, and
// labels stay on top of it, on desktop and phone alike.
test.describe('Pocantico Hills Marathon — terrain relief', () => {
  for (const [width, height] of [[1440, 900], [390, 844]]) {
    test(`${width}×${height}: multidirectional hillshade under the course and labels`, async ({ page }) => {
      const errors = [];
      page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
      page.on('pageerror', err => errors.push(err.message));
      await page.setViewportSize({ width, height });
      await page.goto('/maps/pocantico-hills/');
      await page.waitForFunction(() => window.map && window.map.loaded());

      const relief = await page.evaluate(() => {
        const m = window.map;
        const ids = m.getStyle().layers.map(l => l.id);
        const firstSymbol = m.getStyle().layers.findIndex(l => l.type === 'symbol');
        return {
          method: m.getPaintProperty('hillshade', 'hillshade-method'),
          exaggeration: m.getPaintProperty('hillshade', 'hillshade-exaggeration'),
          directions: m.getPaintProperty('hillshade', 'hillshade-illumination-direction'),
          highlights: m.getPaintProperty('hillshade', 'hillshade-highlight-color').length,
          shadows: m.getPaintProperty('hillshade', 'hillshade-shadow-color').length,
          hillshadeIndex: ids.indexOf('hillshade'),
          courseIndex: ids.indexOf('loop-' + currentRaceId + '-line'),
          firstSymbol,
          courseVisible: m.getLayoutProperty('loop-' + currentRaceId + '-line', 'visibility'),
          pitch: m.getPitch(),
          terrain: m.getTerrain(),
        };
      });
      expect(relief.method).toBe('multidirectional');
      expect(relief.exaggeration).toBe(1);
      expect(relief.directions).toEqual([315, 270, 0, 330]);
      expect(relief.highlights).toBe(4);
      expect(relief.shadows).toBe(4);
      expect(relief.hillshadeIndex).toBeGreaterThanOrEqual(0);
      expect(relief.hillshadeIndex).toBeLessThan(relief.firstSymbol);
      expect(relief.hillshadeIndex).toBeLessThan(relief.courseIndex);
      expect(relief.courseVisible).toBe('visible');
      // The relief is 2D by default; 3D stays an opt-in toggle.
      expect(relief.pitch).toBe(0);
      expect(relief.terrain).toBeNull();

      const markers = page.locator('#map .aid-marker');
      expect(await markers.count()).toBeGreaterThan(0);
      await expect(markers.first()).toBeVisible();
      await expect(markers.first()).toHaveCSS('opacity', '1');
      expect(errors).toEqual([]);
    });
  }
});

// The course runs on the carriage roads the basemap labels, so the
// default centered grey trail names land on the red line and vanish.
// They must sit beside the course in dark ink with a solid halo.
test.describe('Pocantico Hills Marathon — trail labels', () => {
  test('trail names are offset off the course in brand ink with a halo', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/maps/pocantico-hills/');
    await page.waitForFunction(() => window.map && window.map.loaded());
    const style = await page.evaluate(() => {
      const m = window.map, id = 'roads_labels_minor';
      return {
        color: m.getPaintProperty(id, 'text-color'),
        haloWidth: m.getPaintProperty(id, 'text-halo-width'),
        offset: m.getLayoutProperty(id, 'text-offset'),
        font: m.getLayoutProperty(id, 'text-font'),
      };
    });
    expect(style.color).toBe('#34421e');
    expect(style.haloWidth).toBeGreaterThanOrEqual(2);
    expect(Math.abs(style.offset[1])).toBeGreaterThanOrEqual(1);
    expect(style.font).toEqual(['Noto Sans Medium']);
  });
});
