import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'fs';
import { resolve, join } from 'path';
import { createRequire } from 'module';

// Swim and bike legs of the Tupper Lake Tinman map.
// Bike data is built from the official Strava route exports by
// scripts/build-tinman-bike.js; the swim is traced from the race layout
// diagram by scripts/build-tinman-swim.js.

const require = createRequire(import.meta.url);
const bike = require('../scripts/build-tinman-bike.js');
const swim = require('../scripts/build-tinman-swim.js');

const dataDir = resolve(__dirname, '../src/maps/tupper-lake-tinman/data');
const html = readFileSync(resolve(__dirname, '../dist/maps/tupper-lake-tinman/index.html'), 'utf-8');
const embedHtml = readFileSync(resolve(__dirname, '../dist/embed/tupper-lake-tinman/index.html'), 'utf-8');
const readJson = name => JSON.parse(readFileSync(join(dataDir, name), 'utf-8'));

const RACES = ['sprint', 'olympic', 'tinman'];
const M_PER_MI = 1609.344;

function lineMiles(coords) {
  let m = 0;
  for (let i = 1; i < coords.length; i++) m += bike.distM(coords[i - 1], coords[i]);
  return m / M_PER_MI;
}

describe('bike build helpers', () => {
  it('distM is ~111 km per degree of latitude', () => {
    expect(bike.distM([-74.46, 44.0], [-74.46, 45.0])).toBeGreaterThan(110000);
    expect(bike.distM([-74.46, 44.0], [-74.46, 45.0])).toBeLessThan(112000);
  });

  it('bearing is 0 north, 90 east, 270 west', () => {
    expect(bike.bearing([0, 0], [0, 1])).toBe(0);
    expect(bike.bearing([0, 0], [1, 0])).toBe(90);
    expect(bike.bearing([0, 0], [-1, 0])).toBe(270);
  });

  it('compass names the eight points and wraps at 360', () => {
    expect(bike.compass(0)).toBe('north');
    expect(bike.compass(359)).toBe('north');
    expect(bike.compass(135)).toBe('southeast');
    expect(bike.compass(270)).toBe('west');
  });

  it('turnaroundIndex finds the point farthest from the start', () => {
    const pts = [0, 1, 2, 3, 2, 1, 0].map(x => ({ lng: -74 - x * 0.01, lat: 44 }));
    expect(bike.turnaroundIndex(pts)).toBe(3);
  });

  it('cumulativeMiles starts at 0 and never decreases', () => {
    const pts = [0, 1, 2, 1].map(x => ({ lng: -74 - x * 0.01, lat: 44 }));
    const miles = bike.cumulativeMiles(pts);
    expect(miles[0]).toBe(0);
    for (let i = 1; i < miles.length; i++) expect(miles[i]).toBeGreaterThan(miles[i - 1]);
  });

  it('roadRuns drops intersection noise shorter than the hold distance', () => {
    const roads = [
      { name: 'Main Street', coords: [[-74.0, 44.0], [-74.02, 44.0]] },
      { name: 'Demars Boulevard', coords: [[-74.01, 44.0002], [-74.01, 44.0003]] },
    ];
    const pts = [];
    for (let i = 0; i <= 20; i++) pts.push({ lng: -74.0 - i * 0.001, lat: 44.0 });
    // One point nudged toward the cross street mid-way.
    pts[10] = { lng: -74.01, lat: 44.00019 };
    const runs = bike.roadRuns(pts, bike.cumulativeMiles(pts), roads);
    expect(runs.map(r => r.name)).toEqual(['Main Street']);
  });
});

describe('bike data files', () => {
  const summary = readJson('bike-summary.json');
  // Distances from the 2027 bike layout diagram on tupperlaketinman.com.
  const official = { sprint: 12.4, olympic: 24.8, tinman: 56 };

  for (const slug of RACES) {
    describe(slug + ' bike', () => {
      const fc = readJson(slug + '-bike.geojson');
      const steps = readJson(slug + '-bike-steps.json');
      const profile = readJson(slug + '-bike-profile.json');
      const turns = readJson(slug + '-bike-turnarounds.json');

      it('is an out + back pair that meets at the turnaround', () => {
        expect(fc.features.map(f => f.properties.phase)).toEqual(['out', 'back']);
        const out = fc.features[0].geometry.coordinates;
        const back = fc.features[1].geometry.coordinates;
        expect(out[out.length - 1]).toEqual(back[0]);
        expect(back[0]).toEqual([turns[0].lng, turns[0].lat]);
      });

      it('measures within 0.5 mi of the published distance', () => {
        const coords = fc.features[0].geometry.coordinates.concat(fc.features[1].geometry.coordinates.slice(1));
        expect(Math.abs(lineMiles(coords) - official[slug])).toBeLessThan(0.5);
        expect(Math.abs(summary[slug].miles - official[slug])).toBeLessThan(0.5);
      });

      it('starts and finishes at transition in Tupper Lake', () => {
        const out = fc.features[0].geometry.coordinates;
        const back = fc.features[1].geometry.coordinates;
        const t = [-74.46396, 44.2307];
        expect(bike.distM(out[0], t)).toBeLessThan(100);
        expect(bike.distM(back[back.length - 1], t)).toBeLessThan(200);
      });

      it('turns around at the halfway mile', () => {
        expect(turns).toHaveLength(1);
        expect(Math.abs(turns[0].mile - summary[slug].miles / 2)).toBeLessThan(0.2);
      });

      it('cue list runs depart → U-turn → arrive with non-decreasing miles', () => {
        expect(steps[0].type).toBe('depart');
        expect(steps[0].instruction).toContain('Demars Boulevard');
        expect(steps[steps.length - 1].type).toBe('arrive');
        expect(Math.abs(steps[steps.length - 1].mile - summary[slug].miles)).toBeLessThan(0.05);
        const uturns = steps.filter(s => s.modifier === 'uturn');
        expect(uturns).toHaveLength(1);
        expect(uturns[0].mile).toBe(turns[0].mile);
        for (let i = 1; i < steps.length; i++) expect(steps[i].mile).toBeGreaterThanOrEqual(steps[i - 1].mile);
      });

      it('names the three course roads out and back, with no cross streets', () => {
        const names = steps.filter(s => s.type !== 'arrive').map(s => s.name);
        const allowed = ['Demars Boulevard', 'Main Street', 'State Route 3'];
        names.forEach(n => expect(allowed).toContain(n));
        expect(names.slice(0, 3)).toEqual(allowed);
        expect(names.slice(-2)).toEqual(['Main Street', 'Demars Boulevard']);
      });

      it('every cue carries a location and bearings for the map highlight', () => {
        steps.forEach(s => {
          expect(s.location).toHaveLength(2);
          expect(typeof s.bearingAfter).toBe('number');
          expect(typeof s.bearingBefore).toBe('number');
        });
      });

      it('profile spans the full distance and its gain is positive', () => {
        expect(profile[0].d).toBe(0);
        expect(Math.abs(profile[profile.length - 1].d - summary[slug].miles)).toBeLessThan(0.05);
        expect(summary[slug].gain).toBeGreaterThan(300);
      });
    });
  }

  it("only the long course passes Sevey's Corner, once each way", () => {
    const count = slug => readJson(slug + '-bike-steps.json').filter(s => s.instruction.includes("Sevey's Corner")).length;
    expect(count('sprint')).toBe(0);
    expect(count('olympic')).toBe(0);
    expect(count('tinman')).toBe(2);
  });

  it('aid stations sit at the Olympic and long-course turnarounds', () => {
    const aid = readJson('bike-aid-stations.json');
    expect(aid.map(a => a.name)).toEqual(['Thirsty Moose', 'Cranberry Lake']);
    expect(Object.keys(aid[0].passes).sort()).toEqual(['olympic', 'tinman']);
    expect(aid[0].passes.tinman).toHaveLength(2);
    expect(Object.keys(aid[1].passes)).toEqual(['tinman']);
  });
});

describe('swim build helpers', () => {
  const t = swim.fitTransform(swim.CONTROL_POINTS);

  it('georeferences the diagram north-up at about half a meter per pixel', () => {
    expect(t.metersPerPx).toBeGreaterThan(0.45);
    expect(t.metersPerPx).toBeLessThan(0.58);
    expect(Math.abs(t.rotationDeg)).toBeLessThan(3);
  });

  it('fits every road control point to within 15 m', () => {
    expect(swim.CONTROL_POINTS.length).toBeGreaterThanOrEqual(4);
    t.residuals.forEach(r => expect(r).toBeLessThan(15));
  });

  it('recovers an exact scale, rotation and shift from synthetic points', () => {
    // 2 m/px, no rotation: 100 px east is 200 m east, 100 px down is 200 m south.
    const mPerDegLng = 111200 * Math.cos(44 * Math.PI / 180);
    const pts = [[0, 0], [100, 0], [0, 100], [100, 100]].map(([x, y]) => ({
      px: [x, y], lng: -74 + (x * 2) / mPerDegLng, lat: 44 - (y * 2) / 111200,
    }));
    const fit = swim.fitTransform(pts);
    expect(fit.metersPerPx).toBeCloseTo(2, 2);
    expect(fit.rotationDeg).toBeCloseTo(0, 1);
    const [lng, lat] = fit.toLngLat([50, 50]);
    expect(lng).toBeCloseTo(-74 + 100 / mPerDegLng, 5);
    expect(lat).toBeCloseTo(44 - 100 / 111200, 5);
  });

  it('maps pixels left and up to points west and north', () => {
    const base = t.toLngLat([1000, 600]);
    const upLeft = t.toLngLat([800, 400]);
    expect(upLeft[0]).toBeLessThan(base[0]);
    expect(upLeft[1]).toBeGreaterThan(base[1]);
  });

  it('swimPath repeats the corners once per lap with a lap turn between', () => {
    const one = swim.swimPath(swim.RACES.sprint);
    expect(one.px).toHaveLength(2 + 2);
    const two = swim.swimPath(swim.RACES.tinman);
    expect(two.px).toHaveLength(2 + 3 * 2 + 1);
    expect(two.kinds.filter(k => k.lapTurn)).toHaveLength(1);
  });

  it('the drawn loops are shorter than the official swims, never longer', () => {
    // The diagram is schematic; cue distances are stated against the
    // official distance instead (see the "final cue" test below).
    Object.values(swim.RACES).forEach(race => {
      const traced = swim.pathLength(swim.swimPath(race).px.map(t.toMeters));
      expect(traced / race.meters).toBeGreaterThan(0.75);
      expect(traced / race.meters).toBeLessThan(1);
    });
  });
});

describe('swim data files', () => {
  const points = readJson('swim-points.json');
  const expected = { sprint: { meters: 750, laps: 1 }, olympic: { meters: 1500, laps: 2 }, tinman: { meters: 1931, laps: 2 } };

  for (const slug of RACES) {
    describe(slug + ' swim', () => {
      const fc = readJson(slug + '-swim.geojson');
      const steps = readJson(slug + '-swim-steps.json');

      it('matches the published distance and lap count', () => {
        expect(points[slug].meters).toBe(expected[slug].meters);
        expect(points[slug].laps).toBe(expected[slug].laps);
        expect(fc.features[0].properties.laps).toBe(expected[slug].laps);
      });

      it('has one cue per vertex, from in-water start to exit', () => {
        const coords = fc.features[0].geometry.coordinates;
        expect(steps).toHaveLength(coords.length);
        expect(steps[0].type).toBe('depart');
        expect(steps[0].instruction).toContain('In-water start');
        expect(steps[steps.length - 1].type).toBe('arrive');
        steps.forEach((s, i) => expect(s.location).toEqual(coords[i]));
      });

      it('final cue lands on the official distance', () => {
        expect(steps[steps.length - 1].mile * M_PER_MI).toBeCloseTo(expected[slug].meters, -1);
      });

      it('is swum counterclockwise: every turn is a left', () => {
        steps.filter(s => s.type === 'turn').forEach(s => expect(s.modifier).toMatch(/left/));
      });

      it('the swim starts at the park beach, off the access road', () => {
        // The park access road bends at about -74.46458, 44.23056; the
        // start and exit sit on the shoreline 30 to 60 m west of it.
        const k = Math.cos(44.2305 * Math.PI / 180) * 111200;
        [points[slug].start, points[slug].exit].forEach(p => {
          const east = (p.lng - -74.46458) * k, north = (p.lat - 44.23056) * 111200;
          expect(east).toBeLessThan(-30);
          expect(east).toBeGreaterThan(-60);
          expect(Math.abs(north)).toBeLessThan(80);
        });
        expect(points[slug].start.lat).toBeGreaterThan(points[slug].exit.lat);
      });

      it('start, exit and buoys are in the lake west of the shoreline', () => {
        const pts = [points[slug].start, points[slug].exit].concat(points[slug].buoys);
        pts.forEach(p => {
          expect(p.lng).toBeLessThan(-74.4648);
          expect(p.lng).toBeGreaterThan(-74.472);
          expect(p.lat).toBeGreaterThan(44.229);
          expect(p.lat).toBeLessThan(44.2325);
        });
      });
    });
  }

  it('two-lap swims add a lap buoy; the sprint does not', () => {
    expect(points.sprint.buoys).toHaveLength(2);
    expect(points.olympic.buoys).toHaveLength(3);
    expect(points.tinman.buoys).toHaveLength(4);
  });
});

describe('leg switcher in the built page', () => {
  it('renders Swim / Bike / Run tabs with Run selected', () => {
    expect(html).toContain('class="dir-leg-tabs"');
    expect(html).toMatch(/data-leg="swim"[^>]*aria-selected="false"/);
    expect(html).toMatch(/data-leg="bike"[^>]*aria-selected="false"/);
    expect(html).toMatch(/dir-leg-tab active" data-leg="run"[^>]*aria-selected="true"/);
  });

  it('ships the tabs in the embed build too', () => {
    expect(embedHtml).toContain('class="dir-leg-tabs"');
    expect(embedHtml).toContain('function selectLeg');
  });

  it('declares the leg runtime', () => {
    ['var LEGS', 'var LEG_COURSES', 'var BIKE_AID_STATIONS', 'var SWIM_POINTS', 'function courseIdFor',
      'function currentCourseId', 'function selectLeg', 'function showCurrentCourse', 'function syncLegUi',
      'function syncAidMarkers'].forEach(sym => expect(html).toContain(sym));
  });

  it('inlines cue lists for all six swim and bike courses', () => {
    RACES.forEach(r => {
      expect(html).toContain('"' + r + '-bike":[');
      expect(html).toContain('"' + r + '-swim":[');
    });
  });

  it('hides Street View off the run and aid stations on the swim', () => {
    const idx = html.indexOf('function syncLegUi');
    const block = html.substr(idx, 2200);
    expect(block).toContain("svBtn.hidden = currentLeg !== 'run'");
    expect(block).toContain("aidBtn.hidden = currentLeg === 'swim'");
  });

  it('swim cues are formatted in meters', () => {
    expect(html).toContain('function formatSwimMeters');
    expect(html).toContain('isSwim ? formatSwimMeters(displayMile)');
  });

  it('tells the reader the swim is traced, not surveyed', () => {
    expect(html).toContain('Buoy positions are approximate');
  });

  it('titles the page as a full course map, not run-only', () => {
    expect(html).toContain('<title>Tupper Lake Tinman — Swim, Bike & Run Course Map');
  });
});
