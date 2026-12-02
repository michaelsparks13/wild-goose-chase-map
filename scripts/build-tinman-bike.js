#!/usr/bin/env node
'use strict';

// Build the Tupper Lake Tinman bike-leg data from the official Strava route
// exports (Alpha Win, 2027 edition).
//
// Every bike course is one out-and-back from T1 on Demars Boulevard, through
// the village on Main Street, then west on State Route 3. The three distances
// differ only in where they turn around, so the cue list is built from the
// named-road transitions plus the turnaround rather than from turn detection.
//
// Outputs, per race, into src/maps/tupper-lake-tinman/data/:
//   {slug}-bike.geojson            out + back LineString features
//   {slug}-bike-profile.json       [{ d: miles, e: feet }]
//   {slug}-bike-steps.json         cue list (same schema as the run steps)
//   {slug}-bike-turnarounds.json   [{ lng, lat, mile, kind }]
// Plus bike-aid-stations.json and bike-summary.json (distance + gain per race).
//
// Run: node scripts/build-tinman-bike.js [gpxDir]

const fs = require('fs');
const path = require('path');

const DEFAULT_GPX_DIR = '/Users/Sparks/Documents/false-summit-studio/tinman/gpx/2027/bike';
const DATA_DIR = path.join(__dirname, '..', 'src', 'maps', 'tupper-lake-tinman', 'data');

const RACES = ['sprint', 'olympic', 'tinman'];
const M_PER_MI = 1609.344;
const FT_PER_M = 3.28084;

// Roads the course actually rides. Cross streets in the OSM extract are
// ignored so a GPX point near an intersection cannot flip the road name.
const COURSE_ROADS = ['Demars Boulevard', 'Main Street', 'State Route 3'];
// A road must be held for this long before it counts as a name change.
const NAME_HOLD_M = 120;
// West edge of the village road extract; everything beyond is State Route 3.
const ROUTE_3_ONLY_WEST_OF_LNG = -74.53;

// NY-56 leaves State Route 3 at Sevey's Corner. It is the only junction on
// the long course where a rider could leave the route by going straight.
const SEVEYS_CORNER = { lng: -74.720696, lat: 44.292492 };
const JUNCTION_MATCH_M = 150;

// Aid stations drawn on the 2027 bike layout: one at the Olympic turnaround
// and one at the long-course turnaround. Names follow the race-info page.
const AID_NAMES = { olympic: 'Thirsty Moose', tinman: 'Cranberry Lake' };

function distM(a, b) {
  const k = Math.cos(((a[1] + b[1]) / 2) * Math.PI / 180);
  const dx = (b[0] - a[0]) * k * 111320;
  const dy = (b[1] - a[1]) * 110540;
  return Math.sqrt(dx * dx + dy * dy);
}

function bearing(a, b) {
  const k = Math.cos(((a[1] + b[1]) / 2) * Math.PI / 180);
  const deg = Math.atan2((b[0] - a[0]) * k, b[1] - a[1]) * 180 / Math.PI;
  return Math.round((deg + 360) % 360);
}

function parseGpx(file) {
  const xml = fs.readFileSync(file, 'utf8');
  const re = /<trkpt\s+lat="([-\d.]+)"\s+lon="([-\d.]+)">\s*<ele>([-\d.]+)<\/ele>/g;
  const pts = [];
  for (const m of xml.matchAll(re)) {
    pts.push({ lng: +(+m[2]).toFixed(6), lat: +(+m[1]).toFixed(6), ele: +m[3] });
  }
  return pts;
}

function cumulativeMiles(pts) {
  const out = [0];
  for (let i = 1; i < pts.length; i++) {
    out.push(out[i - 1] + distM([pts[i - 1].lng, pts[i - 1].lat], [pts[i].lng, pts[i].lat]) / M_PER_MI);
  }
  return out;
}

function turnaroundIndex(pts) {
  const start = [pts[0].lng, pts[0].lat];
  let best = 0, bestD = -1;
  for (let i = 0; i < pts.length; i++) {
    const d = distM(start, [pts[i].lng, pts[i].lat]);
    if (d > bestD) { bestD = d; best = i; }
  }
  return best;
}

function loadCourseRoads() {
  const osm = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'osm-roads.json'), 'utf8'));
  return osm.elements
    .filter(w => w.type === 'way' && w.tags && COURSE_ROADS.includes(w.tags.name))
    .map(w => ({ name: w.tags.name, coords: w.geometry.map(g => [g.lon, g.lat]) }));
}

function distToSegmentM(p, a, b) {
  const k = Math.cos(p[1] * Math.PI / 180);
  const ax = (a[0] - p[0]) * k * 111320, ay = (a[1] - p[1]) * 110540;
  const bx = (b[0] - p[0]) * k * 111320, by = (b[1] - p[1]) * 110540;
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2));
  return Math.hypot(ax + t * dx, ay + t * dy);
}

function roadNameAt(pt, roads) {
  if (pt.lng < ROUTE_3_ONLY_WEST_OF_LNG) return 'State Route 3';
  let best = null, bestD = Infinity;
  for (const road of roads) {
    for (let i = 1; i < road.coords.length; i++) {
      const d = distToSegmentM([pt.lng, pt.lat], road.coords[i - 1], road.coords[i]);
      if (d < bestD) { bestD = d; best = road.name; }
    }
  }
  return best;
}

// Collapse per-point road names into runs, dropping any run shorter than
// NAME_HOLD_M (intersection noise). Returns [{ name, startIdx }].
function roadRuns(pts, miles, roads) {
  const raw = [];
  pts.forEach((p, i) => {
    const name = roadNameAt(p, roads);
    if (!raw.length || raw[raw.length - 1].name !== name) raw.push({ name, startIdx: i });
  });
  const held = raw.filter((run, i) => {
    const endIdx = i + 1 < raw.length ? raw[i + 1].startIdx : pts.length - 1;
    return (miles[endIdx] - miles[run.startIdx]) * M_PER_MI >= NAME_HOLD_M;
  });
  return held.filter((run, i) => i === 0 || held[i - 1].name !== run.name);
}

function nearestIndex(pts, target, from, to) {
  let best = from, bestD = Infinity;
  for (let i = from; i <= to; i++) {
    const d = distM([pts[i].lng, pts[i].lat], [target.lng, target.lat]);
    if (d < bestD) { bestD = d; best = i; }
  }
  return { idx: best, distM: bestD };
}

function headingAround(pts, idx) {
  const before = pts[Math.max(0, idx - 2)], here = pts[idx], after = pts[Math.min(pts.length - 1, idx + 2)];
  return {
    bearingBefore: bearing([before.lng, before.lat], [here.lng, here.lat]),
    bearingAfter: bearing([here.lng, here.lat], [after.lng, after.lat]),
  };
}

const COMPASS = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];
function compass(deg) { return COMPASS[Math.round(deg / 45) % 8]; }

function buildSteps(slug, pts, miles, turnIdx, roads) {
  const label = slug.charAt(0).toUpperCase() + slug.slice(1);
  const events = [];
  const runs = roadRuns(pts, miles, roads);

  runs.forEach((run, i) => {
    const h = headingAround(pts, run.startIdx);
    if (i === 0) {
      events.push({
        idx: 0, type: 'depart', modifier: null, name: run.name,
        instruction: 'Leave T1 and head ' + compass(h.bearingAfter) + ' on ' + run.name,
        bearingBefore: 0, bearingAfter: h.bearingAfter,
      });
    } else {
      events.push({
        idx: run.startIdx, type: 'continue', modifier: 'straight', name: run.name,
        instruction: 'Continue onto ' + run.name,
        bearingBefore: h.bearingBefore, bearingAfter: h.bearingAfter,
      });
    }
  });

  [[0, turnIdx], [turnIdx, pts.length - 1]].forEach(([from, to]) => {
    const hit = nearestIndex(pts, SEVEYS_CORNER, from, to);
    if (hit.distM > JUNCTION_MATCH_M) return;
    const h = headingAround(pts, hit.idx);
    events.push({
      idx: hit.idx, type: 'continue', modifier: 'straight', name: 'State Route 3',
      instruction: "Stay on State Route 3 at Sevey's Corner (NY-56 junction)",
      bearingBefore: h.bearingBefore, bearingAfter: h.bearingAfter,
    });
  });

  const before = pts[turnIdx - 1], at = pts[turnIdx], after = pts[turnIdx + 1];
  events.push({
    idx: turnIdx, type: 'continue', modifier: 'uturn', name: 'State Route 3',
    instruction: 'Make a U-turn at the ' + label + ' turnaround on State Route 3',
    bearingBefore: bearing([before.lng, before.lat], [at.lng, at.lat]),
    bearingAfter: bearing([at.lng, at.lat], [after.lng, after.lat]),
  });

  const last = pts.length - 1;
  events.push({
    idx: last, type: 'arrive', modifier: null, name: null,
    instruction: 'Arrive at T2 and rack your bike',
    bearingBefore: headingAround(pts, last).bearingBefore, bearingAfter: 0,
  });

  events.sort((a, b) => a.idx - b.idx);
  return events.map((e, i) => {
    const next = events[i + 1];
    return {
      n: i + 1,
      instruction: e.instruction,
      name: e.name,
      type: e.type,
      modifier: e.modifier,
      mile: +miles[e.idx].toFixed(2),
      distMi: next ? +(miles[next.idx] - miles[e.idx]).toFixed(2) : 0,
      location: [pts[e.idx].lng, pts[e.idx].lat],
      bearingAfter: e.bearingAfter,
      bearingBefore: e.bearingBefore,
    };
  });
}

function processRace(slug, gpxDir, roads) {
  const pts = parseGpx(path.join(gpxDir, 'tinman_2027_bike_' + slug + '.gpx'));
  if (pts.length < 10) throw new Error(slug + ': GPX has no usable track points');
  const miles = cumulativeMiles(pts);
  const totalMiles = miles[miles.length - 1];
  const turnIdx = turnaroundIndex(pts);

  // Strava route elevations are already DEM-smoothed; summing them directly
  // reproduces the gain Strava publishes for each route.
  const eleFt = pts.map(p => p.ele * FT_PER_M);
  let gain = 0;
  for (let i = 1; i < eleFt.length; i++) gain += Math.max(0, eleFt[i] - eleFt[i - 1]);

  const coords = pts.map(p => [p.lng, p.lat]);
  const geojson = {
    type: 'FeatureCollection',
    features: [
      { type: 'Feature', properties: { name: slug + '-bike', phase: 'out', segIdx: 0 },
        geometry: { type: 'LineString', coordinates: coords.slice(0, turnIdx + 1) } },
      { type: 'Feature', properties: { name: slug + '-bike', phase: 'back', segIdx: 1 },
        geometry: { type: 'LineString', coordinates: coords.slice(turnIdx) } },
    ],
  };

  const stride = Math.max(1, Math.ceil(pts.length / 220));
  const profile = [];
  for (let i = 0; i < pts.length; i += stride) profile.push({ d: +miles[i].toFixed(4), e: Math.round(eleFt[i] * 10) / 10 });
  const lastIdx = pts.length - 1;
  if (profile[profile.length - 1].d !== +miles[lastIdx].toFixed(4)) {
    profile.push({ d: +miles[lastIdx].toFixed(4), e: Math.round(eleFt[lastIdx] * 10) / 10 });
  }

  const steps = buildSteps(slug, pts, miles, turnIdx, roads);
  const turnarounds = [{ lng: pts[turnIdx].lng, lat: pts[turnIdx].lat, mile: +miles[turnIdx].toFixed(2), kind: 'major' }];

  const write = (name, data) => fs.writeFileSync(path.join(DATA_DIR, name), JSON.stringify(data));
  write(slug + '-bike.geojson', geojson);
  write(slug + '-bike-profile.json', profile);
  fs.writeFileSync(path.join(DATA_DIR, slug + '-bike-steps.json'), JSON.stringify(steps, null, 2));
  write(slug + '-bike-turnarounds.json', turnarounds);

  console.log(slug + ': ' + totalMiles.toFixed(2) + ' mi, +' + Math.round(gain) + ' ft, turnaround at mi ' +
    miles[turnIdx].toFixed(2) + ', ' + steps.length + ' cues');
  return { slug, pts, miles, turnIdx, totalMiles: +totalMiles.toFixed(2), gain: Math.round(gain) };
}

// One entry per physical station. `passes[race]` lists the bike miles at
// which that race reaches it, so the map can show only the relevant ones.
function buildAidStations(results) {
  const bySlug = Object.fromEntries(results.map(r => [r.slug, r]));
  return Object.keys(AID_NAMES).map(owner => {
    const o = bySlug[owner];
    const at = o.pts[o.turnIdx];
    const passes = {};
    results.forEach(r => {
      if (r.slug === owner) { passes[r.slug] = [+r.miles[r.turnIdx].toFixed(1)]; return; }
      const out = nearestIndex(r.pts, at, 0, r.turnIdx);
      const back = nearestIndex(r.pts, at, r.turnIdx, r.pts.length - 1);
      if (out.distM > JUNCTION_MATCH_M || r.turnIdx - out.idx < 3) return;
      passes[r.slug] = [+r.miles[out.idx].toFixed(1), +r.miles[back.idx].toFixed(1)];
    });
    return { name: AID_NAMES[owner], lng: at.lng, lat: at.lat, passes };
  });
}

function main() {
  const gpxDir = process.argv[2] || DEFAULT_GPX_DIR;
  const roads = loadCourseRoads();
  const results = RACES.map(slug => processRace(slug, gpxDir, roads));
  fs.writeFileSync(path.join(DATA_DIR, 'bike-aid-stations.json'), JSON.stringify(buildAidStations(results), null, 2));
  const summary = Object.fromEntries(results.map(r => [r.slug, { miles: r.totalMiles, gain: r.gain }]));
  fs.writeFileSync(path.join(DATA_DIR, 'bike-summary.json'), JSON.stringify(summary, null, 2));
}

if (require.main === module) main();

module.exports = { distM, bearing, cumulativeMiles, turnaroundIndex, roadRuns, compass };
