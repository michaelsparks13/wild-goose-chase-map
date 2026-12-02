#!/usr/bin/env node
'use strict';

// Build the Tupper Lake Tinman swim-leg data.
//
// The race publishes the swim only as a layout diagram
// (tupperlaketinman.com/s/SWIM-Layout.jpg), so the loops here are traced
// from that image, not surveyed. Buoy positions are approximate and the
// map labels them that way.
//
// Method:
//   1. Georeference the diagram. Four road features that appear in both the
//      diagram and OpenStreetMap (CONTROL_POINTS) give a least-squares
//      similarity transform from image pixels to the ground.
//   2. Trace each course along its drawn line: the start, every corner, the
//      lap turn and the exit, in pixels of the diagram scaled to 1600 px wide.
//   3. Push the result through the transform.
//
// The diagram draws the loops shorter than their stated distances (the
// sprint loop measures about 600 m on the ground, not 750 m), so the line on
// the map is the diagram's shape and cue distances are stated against the
// official distance instead.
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
const M_PER_DEG_LAT = 111200;

// Image pixel (diagram at 1600 px wide) -> OSM coordinate of the same feature.
const CONTROL_POINTS = [
  { name: 'Santa Clara Ave at Demars Blvd',   px: [1215, 205], lng: -74.46436, lat: 44.2323 },
  { name: 'Park access road at Demars Blvd',  px: [1330, 562], lng: -74.46377, lat: 44.23073 },
  { name: 'Park access road bend',            px: [1180, 575], lng: -74.46458, lat: 44.23056 },
  { name: 'West end of Ohio Street',          px: [630, 250],  lng: -74.4682,  lat: 44.23214 },
];

// Traced from the diagram, in the same 1600 px frame. Start and exit are
// where the course lines meet the start/finish discs, just off the beach.
const PX = {
  start: [1105, 606],
  exit: [1105, 720],
  lapTurn: [1075, 658],
  lapBuoy: [1048, 658],
  medium: { corners: [[695, 535], [705, 845]], buoys: [[728, 569], [749, 804]] },
  big: { corners: [[705, 490], [372, 697], [745, 882]], buoys: [[728, 569], [419, 696], [749, 804]] },
};

const RACES = {
  sprint:  { loop: 'medium', laps: 1, meters: 750 },
  olympic: { loop: 'medium', laps: 2, meters: 1500 },
  tinman:  { loop: 'big',    laps: 2, meters: 1.2 * M_PER_MI },
};

// Least-squares similarity transform (uniform scale + rotation + shift)
// from image pixels to meters east/north of the control points' centroid.
function fitTransform(points) {
  const n = points.length;
  const lat0 = points.reduce((s, p) => s + p.lat, 0) / n;
  const lng0 = points.reduce((s, p) => s + p.lng, 0) / n;
  const mPerDegLng = M_PER_DEG_LAT * Math.cos(lat0 * Math.PI / 180);
  // Image y grows downward; flip it so both frames are x east, y north.
  const img = points.map(p => [p.px[0], -p.px[1]]);
  const gnd = points.map(p => [(p.lng - lng0) * mPerDegLng, (p.lat - lat0) * M_PER_DEG_LAT]);
  const mean = arr => [arr.reduce((s, q) => s + q[0], 0) / n, arr.reduce((s, q) => s + q[1], 0) / n];
  const ci = mean(img), cg = mean(gnd);
  let num1 = 0, num2 = 0, den = 0;
  for (let i = 0; i < n; i++) {
    const u = img[i][0] - ci[0], v = img[i][1] - ci[1];
    const x = gnd[i][0] - cg[0], y = gnd[i][1] - cg[1];
    num1 += u * x + v * y;
    num2 += u * y - v * x;
    den += u * u + v * v;
  }
  const a = num1 / den, b = num2 / den;
  const toMeters = px => {
    const u = px[0] - ci[0], v = -px[1] - ci[1];
    return [a * u - b * v + cg[0], b * u + a * v + cg[1]];
  };
  const toLngLat = px => {
    const m = toMeters(px);
    return [+(lng0 + m[0] / mPerDegLng).toFixed(6), +(lat0 + m[1] / M_PER_DEG_LAT).toFixed(6)];
  };
  const residuals = points.map((p, i) => {
    const m = toMeters(p.px);
    return Math.hypot(m[0] - gnd[i][0], m[1] - gnd[i][1]);
  });
  return {
    toMeters, toLngLat, residuals,
    metersPerPx: Math.hypot(a, b),
    rotationDeg: Math.atan2(b, a) * 180 / Math.PI,
  };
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

function buildRace(slug, transform) {
  const race = RACES[slug];
  const { px, kinds } = swimPath(race);
  const meters = px.map(transform.toMeters);
  const tracedMeters = pathLength(meters);
  // Stretch cue distances so the last cue lands on the official distance.
  const toOfficial = race.meters / tracedMeters;
  const coords = px.map(transform.toLngLat);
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
      properties: { name: slug + '-swim', laps: race.laps, meters: Math.round(race.meters), source: 'traced from race layout diagram' },
      geometry: { type: 'LineString', coordinates: coords },
    }],
  };

  fs.writeFileSync(path.join(DATA_DIR, slug + '-swim.geojson'), JSON.stringify(geojson));
  fs.writeFileSync(path.join(DATA_DIR, slug + '-swim-steps.json'), JSON.stringify(steps, null, 2));

  const toPoint = p => { const c = transform.toLngLat(p); return { lng: c[0], lat: c[1] }; };
  console.log(slug + ': official ' + Math.round(race.meters) + ' m, diagram ' + Math.round(tracedMeters) + ' m, ' +
    race.laps + ' lap(s), ' + steps.length + ' cues');
  return {
    laps: race.laps,
    meters: Math.round(race.meters),
    miles: +(race.meters / M_PER_MI).toFixed(2),
    start: toPoint(PX.start),
    exit: toPoint(PX.exit),
    buoys: PX[race.loop].buoys.concat(race.laps > 1 ? [PX.lapBuoy] : []).map(toPoint),
  };
}

function main() {
  const transform = fitTransform(CONTROL_POINTS);
  console.log('georeference: ' + transform.metersPerPx.toFixed(3) + ' m/px, rotation ' + transform.rotationDeg.toFixed(1) +
    ' deg, residuals ' + transform.residuals.map(r => r.toFixed(1)).join(' / ') + ' m');
  const points = {};
  Object.keys(RACES).forEach(slug => { points[slug] = buildRace(slug, transform); });
  fs.writeFileSync(path.join(DATA_DIR, 'swim-points.json'), JSON.stringify(points, null, 2));
}

if (require.main === module) main();

module.exports = { fitTransform, pathLength, swimPath, RACES, PX, CONTROL_POINTS };
