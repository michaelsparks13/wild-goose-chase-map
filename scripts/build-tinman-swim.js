#!/usr/bin/env node
'use strict';

// Build the Tupper Lake Tinman swim-leg data.
//
// The race publishes the swim only as a schematic layout image
// (tupperlaketinman.com/s/SWIM-Layout.jpg), so the loops here are traced
// from that image, not surveyed. Buoy positions are approximate and the
// map labels them that way.
//
// Method: turn points and buoys are read off the image in pixels and placed
// on the ground from the shoreline anchor with north up. The diagram's own
// scale bar draws the loops about 25% short of their stated distances, so
// one scale (M_PER_PX) is used instead, chosen so all three traced swims
// land within 3% of the official distance. Cue distances are then stated
// against the official distance.
//
// All three swims share the two inner turn buoys; the long course adds the
// far buoy. The diagram draws the long-course line outside the others only
// so the two can be told apart.
//
// Outputs into src/maps/tupper-lake-tinman/data/:
//   {slug}-swim.geojson      one LineString covering every lap, in swim order
//   {slug}-swim-steps.json   cue list (same schema as the run steps)
//   swim-points.json         start, exit and buoys per race
//
// Run: node scripts/build-tinman-swim.js

const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', 'src', 'maps', 'tupper-lake-tinman', 'data');
const M_PER_MI = 1609.344;

// Shoreline midpoint between the start and exit at Tupper Lake Municipal
// Park, and the pixel it corresponds to in the 800x600 layout image.
const ANCHOR = { lng: -74.46485, lat: 44.2308, px: [590, 362] };
const M_PER_PX = 1.22;

// Pixel coordinates read from the layout image.
const PX = {
  start: [578, 345],
  exit: [578, 378],
  lapTurn: [548, 362],
  medium: { corners: [[348, 298], [350, 452]], buoys: [[365, 318], [375, 435]] },
  big: { corners: [[348, 298], [195, 381], [350, 452]], buoys: [[365, 318], [210, 381], [375, 435]] },
};

const RACES = {
  sprint:  { loop: 'medium', laps: 1, meters: 750 },
  olympic: { loop: 'medium', laps: 2, meters: 1500 },
  tinman:  { loop: 'big',    laps: 2, meters: 1.2 * M_PER_MI },
};

// Pixel -> meters east / north of the anchor.
function pxToMeters(px) {
  return [(px[0] - ANCHOR.px[0]) * M_PER_PX, (ANCHOR.px[1] - px[1]) * M_PER_PX];
}

function pxToLngLat(px) {
  const m = pxToMeters(px);
  const lat = ANCHOR.lat + m[1] / 110540;
  const lng = ANCHOR.lng + m[0] / (111320 * Math.cos(ANCHOR.lat * Math.PI / 180));
  return [+lng.toFixed(6), +lat.toFixed(6)];
}

function pathLength(points) {
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
  }
  return total;
}

function bearing(a, b) {
  const k = Math.cos(((a[1] + b[1]) / 2) * Math.PI / 180);
  const deg = Math.atan2((b[0] - a[0]) * k, b[1] - a[1]) * 180 / Math.PI;
  return Math.round((deg + 360) % 360);
}

// Swim order: start, round every corner once per lap, turn at the lap buoy
// between laps, then exit.
function swimPath(race) {
  const corners = PX[race.loop].corners;
  const kinds = ['start'];
  const px = [PX.start];
  for (let lap = 1; lap <= race.laps; lap++) {
    corners.forEach((c, i) => { px.push(c); kinds.push({ corner: i + 1, lap }); });
    if (lap < race.laps) { px.push(PX.lapTurn); kinds.push({ lapTurn: lap + 1 }); }
  }
  px.push(PX.exit);
  kinds.push('exit');
  return { px, kinds };
}

function ordinal(n) { return ['first', 'second', 'third'][n - 1]; }

function buildRace(slug) {
  const race = RACES[slug];
  const { px, kinds } = swimPath(race);
  const meters = px.map(pxToMeters);
  const tracedMeters = pathLength(meters);
  // Stretch cue distances so the last cue lands on the official distance.
  const toOfficial = race.meters / tracedMeters;
  const coords = px.map(pxToLngLat);
  const cornerCount = PX[race.loop].corners.length;

  const cumMi = [0];
  for (let i = 1; i < meters.length; i++) {
    cumMi.push(cumMi[i - 1] + (Math.hypot(meters[i][0] - meters[i - 1][0], meters[i][1] - meters[i - 1][1]) * toOfficial) / M_PER_MI);
  }

  const steps = kinds.map((kind, i) => {
    const before = i > 0 ? bearing(coords[i - 1], coords[i]) : 0;
    const after = i < coords.length - 1 ? bearing(coords[i], coords[i + 1]) : 0;
    let instruction, type = 'turn', modifier = 'left';
    if (kind === 'start') {
      type = 'depart'; modifier = null;
      instruction = 'In-water start. Swim out from shore with the buoys on your left';
    } else if (kind === 'exit') {
      type = 'arrive'; modifier = null;
      instruction = 'Exit the water and head up to T1';
    } else if (kind.lapTurn) {
      modifier = 'sharp left';
      instruction = 'Turn at the lap buoy and start lap ' + kind.lapTurn + ' of ' + race.laps;
    } else {
      const lapNote = race.laps > 1 ? ' (lap ' + kind.lap + ')' : '';
      instruction = kind.corner === cornerCount
        ? 'Turn left at the ' + ordinal(kind.corner) + ' buoy and swim back toward shore' + lapNote
        : 'Turn left at the ' + ordinal(kind.corner) + ' buoy' + lapNote;
    }
    return {
      n: i + 1, instruction, name: null, type, modifier,
      mile: +cumMi[i].toFixed(3),
      distMi: i < cumMi.length - 1 ? +(cumMi[i + 1] - cumMi[i]).toFixed(3) : 0,
      location: coords[i], bearingAfter: after, bearingBefore: before,
    };
  });

  const geojson = {
    type: 'FeatureCollection',
    features: [{
      type: 'Feature',
      properties: { name: slug + '-swim', laps: race.laps, meters: Math.round(race.meters), source: 'traced from race layout image' },
      geometry: { type: 'LineString', coordinates: coords },
    }],
  };

  fs.writeFileSync(path.join(DATA_DIR, slug + '-swim.geojson'), JSON.stringify(geojson));
  fs.writeFileSync(path.join(DATA_DIR, slug + '-swim-steps.json'), JSON.stringify(steps, null, 2));

  const toPoint = p => { const c = pxToLngLat(p); return { lng: c[0], lat: c[1] }; };
  console.log(slug + ': official ' + Math.round(race.meters) + ' m, traced ' + Math.round(tracedMeters) + ' m (' +
    ((tracedMeters / race.meters - 1) * 100).toFixed(1) + '%), ' + race.laps + ' lap(s), ' + steps.length + ' cues');
  return {
    laps: race.laps,
    meters: Math.round(race.meters),
    miles: +(race.meters / M_PER_MI).toFixed(2),
    start: toPoint(PX.start),
    exit: toPoint(PX.exit),
    buoys: PX[race.loop].buoys.map(toPoint).concat(race.laps > 1 ? [toPoint(PX.lapTurn)] : []),
  };
}

function main() {
  const points = {};
  Object.keys(RACES).forEach(slug => { points[slug] = buildRace(slug); });
  fs.writeFileSync(path.join(DATA_DIR, 'swim-points.json'), JSON.stringify(points, null, 2));
}

if (require.main === module) main();

module.exports = { pxToMeters, pxToLngLat, pathLength, swimPath, RACES, PX, M_PER_PX };
