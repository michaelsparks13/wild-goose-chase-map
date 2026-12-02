import { test, expect } from './fixtures/weather.js';

// E2E coverage for the Swim / Bike / Run leg switcher on the Tinman map.
// The run leg is the default and is covered by tinman-directions.e2e.js;
// these tests pin what changes when the athlete picks another leg.

const courseVisible = (page, id) => page.evaluate(
  layer => window.map.getLayoutProperty(layer, 'visibility') !== 'none', id);

test.describe('Tinman leg switcher', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/maps/tupper-lake-tinman/');
    await page.waitForFunction(() =>
      window.map && window.map.loaded && window.map.loaded() &&
      window.map.getSource('dir-active-segment') && window.map.getLayer('tinman-bike')
    );
  });

  test('opens on the run leg with all three leg tabs', async ({ page }) => {
    await expect(page.locator('.dir-leg-tab')).toHaveText(['Swim', 'Bike', 'Run']);
    await expect(page.locator('.dir-leg-tab.active')).toHaveText('Run');
    await expect(page.locator('.dir-leg-tab[data-leg="run"]')).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('#directionsRaceLabel')).toHaveText('Tinman Run · 13.1 mi');
    await expect(page.locator('#dirLegNote')).toBeHidden();
    expect(await courseVisible(page, 'tinman')).toBe(true);
    expect(await courseVisible(page, 'tinman-bike')).toBe(false);
    expect(await courseVisible(page, 'tinman-swim')).toBe(false);
  });

  test('Bike shows the bike course, cues and distances', async ({ page }) => {
    await page.locator('.dir-leg-tab[data-leg="bike"]').click();
    await expect(page.locator('.dir-leg-tab.active')).toHaveText('Bike');
    await expect(page.locator('#directionsRaceLabel')).toHaveText('Tinman Bike · 56 mi');
    await expect(page.locator('.dir-race-mi')).toHaveText(['12.4 mi', '24.8 mi', '56 mi']);
    await expect(page.locator('.hq-badge .text')).toHaveText('BIKE START');
    await expect(page.locator('#directionsList .dir-step')).toHaveCount(9);
    await expect(page.locator('#directionsList .dir-step').first()).toContainText('Demars Boulevard');
    await expect(page.locator('#directionsList .dir-step').first()).toHaveClass(/active/);
    await expect(page.locator('#profileTitle')).toHaveText('Elevation — Tinman Bike');
    expect(await courseVisible(page, 'tinman-bike')).toBe(true);
    expect(await courseVisible(page, 'tinman')).toBe(false);
  });

  test('Bike has no Street View, and turns it off if it was on', async ({ page }) => {
    await page.locator('.map-toggles #streetviewBtn').click();
    await expect(page.locator('.streetview-marker').first()).toBeVisible();
    await page.locator('.dir-leg-tab[data-leg="bike"]').click();
    await expect(page.locator('.map-toggles #streetviewBtn')).toBeHidden();
    await expect(page.locator('.streetview-marker:visible')).toHaveCount(0);
    await page.locator('.dir-leg-tab[data-leg="run"]').click();
    await expect(page.locator('.map-toggles #streetviewBtn')).toBeVisible();
    await expect(page.locator('.map-toggles #streetviewBtn')).not.toHaveClass(/active/);
  });

  test('bike aid stations follow the selected distance', async ({ page }) => {
    await page.locator('.dir-leg-tab[data-leg="bike"]').click();
    await page.locator('.map-toggles #aidBtn').click();
    const visibleAid = page.locator('.aid-marker:visible');
    await expect(visibleAid).toHaveCount(2);
    await page.locator('.dir-race-tab[data-race="olympic"]').click();
    await expect(visibleAid).toHaveCount(1);
    await page.locator('.dir-race-tab[data-race="sprint"]').click();
    await expect(visibleAid).toHaveCount(0);
    // Back on the run, the run's own stations take over.
    await page.locator('.dir-leg-tab[data-leg="run"]').click();
    expect(await visibleAid.count()).toBeGreaterThanOrEqual(7);
  });

  test('clicking a bike cue highlights that stretch of road', async ({ page }) => {
    await page.locator('.dir-leg-tab[data-leg="bike"]').click();
    await page.locator('#directionsList .dir-step').nth(4).click();
    await expect(page.locator('#directionsList .dir-step').nth(4)).toHaveClass(/active/);
    const n = await page.evaluate(() =>
      window.map.getSource('dir-active-segment').serialize().data.geometry.coordinates.length);
    expect(n).toBeGreaterThan(50);
  });

  test('Swim shows laps, meters, buoys and the traced-course note', async ({ page }) => {
    await page.locator('.dir-leg-tab[data-leg="swim"]').click();
    await expect(page.locator('#directionsRaceLabel')).toHaveText('Tinman Swim · 1.2 mi · 2 laps');
    await expect(page.locator('.dir-race-mi')).toHaveText(['750 m', '1,500 m', '1.2 mi']);
    await expect(page.locator('.hq-badge .text')).toHaveText('SWIM START');
    await expect(page.locator('#dirLegNote')).toContainText('Buoy positions are approximate');
    await expect(page.locator('#directionsList .dir-step')).toHaveCount(9);
    await expect(page.locator('#directionsList .dir-mile').last()).toHaveText('1,930 m');
    await expect(page.locator('.map-toggles #aidBtn')).toBeHidden();
    await expect(page.locator('.map-toggles #streetviewBtn')).toBeHidden();
    await expect(page.locator('#profileTitle')).toContainText('no elevation profile');
    await expect(page.locator('.swim-marker--start:visible')).toHaveCount(1);
    await expect(page.locator('.swim-marker--exit:visible')).toHaveCount(1);
    await expect(page.locator('.swim-marker--buoy:visible')).toHaveCount(4);
    expect(await courseVisible(page, 'tinman-swim')).toBe(true);
  });

  test('Sprint swim is one lap with two turn buoys', async ({ page }) => {
    await page.locator('.dir-leg-tab[data-leg="swim"]').click();
    await page.locator('.dir-race-tab[data-race="sprint"]').click();
    await expect(page.locator('#directionsRaceLabel')).toHaveText('Sprint Swim · 750 m');
    await expect(page.locator('#directionsList .dir-step')).toHaveCount(4);
    await expect(page.locator('.swim-marker--buoy:visible')).toHaveCount(2);
  });

  test('the map zooms in to the swim and back out for the bike', async ({ page }) => {
    await page.locator('.dir-leg-tab[data-leg="swim"]').click();
    const swimZoom = await page.evaluate(() => window.map.getZoom());
    await page.locator('.dir-leg-tab[data-leg="bike"]').click();
    const bikeZoom = await page.evaluate(() => window.map.getZoom());
    expect(swimZoom).toBeGreaterThan(14);
    expect(bikeZoom).toBeLessThan(12);
  });

  test('the leg persists while switching distance, and Run restores the run', async ({ page }) => {
    await page.locator('.dir-leg-tab[data-leg="bike"]').click();
    await page.locator('.dir-race-tab[data-race="olympic"]').click();
    await expect(page.locator('#directionsRaceLabel')).toHaveText('Olympic Bike · 24.8 mi');
    await page.locator('.dir-leg-tab[data-leg="run"]').click();
    await expect(page.locator('#directionsRaceLabel')).toHaveText('Olympic Run · 6.2 mi');
    await expect(page.locator('.dir-race-mi')).toHaveText(['3.1 mi', '6.2 mi', '13.1 mi']);
    await expect(page.locator('.hq-badge .text')).toHaveText('RUN START');
    await expect(page.locator('.swim-marker:visible')).toHaveCount(0);
    expect(await courseVisible(page, 'olympic')).toBe(true);
    expect(await courseVisible(page, 'olympic-bike')).toBe(false);
  });

  test('switching legs raises no console errors', async ({ page }) => {
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    for (const leg of ['swim', 'bike', 'run']) {
      for (const race of ['sprint', 'olympic', 'tinman']) {
        await page.locator(`.dir-leg-tab[data-leg="${leg}"]`).click();
        await page.locator(`.dir-race-tab[data-race="${race}"]`).click();
      }
    }
    expect(errors).toEqual([]);
  });
});
