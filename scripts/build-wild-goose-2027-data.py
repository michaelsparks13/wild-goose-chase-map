#!/usr/bin/env python3
"""
build-wild-goose-2027-data.py

Rebuilds the Wild Goose (Wawayanda) loop geometry, elevation profiles and
GPX download files from the 2027 race GPX set produced by the FSS GPX build
(trail-snapped to OSM, 3DEP 1 m lidar elevation, 25 m smoothing).

Inputs  (GPX_DIR):
    wild-goose-2027-loop-{pink,blue,checkered}.gpx
    wild-goose-2027-{10k,13-1m,30k,50k,50m,100k,100m}.gpx
Outputs (src/maps/wild-goose/data/):
    {pink,blue,checkered}.geojson        loop LineString, [lng, lat, ele_m]
    {pink,blue,checkered}-profile.json   [{d: miles, e: feet}] per vertex
    {loop}.gpx / {distance-id}.gpx       download cards (see build.js)

Stdlib only:  python3 scripts/build-wild-goose-2027-data.py
"""

import json
import math
import shutil
import xml.etree.ElementTree as ET
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[1]
GPX_DIR = REPO_ROOT.parent / "static-maps" / "sassquad" / "wild-goose" / "gpx" / "2027"
DATA_DIR = REPO_ROOT / "src" / "maps" / "wild-goose" / "data"

NS = {"g": "http://www.topografix.com/GPX/1/1"}
M_TO_FT = 3.28084
MI_PER_M = 1 / 1609.344

LOOPS = {
    "pink":      {"name": "Pink Loop",      "color": "#E834EC", "nominal_miles": 7.75},
    "blue":      {"name": "Blue Loop",      "color": "#0479FF", "nominal_miles": 6},
    "checkered": {"name": "Checkered Loop", "color": "#D4A017", "nominal_miles": 4.75},
}

# Theme distance id -> 2027 GPX file suffix.
DISTANCE_FILES = {
    "10k": "10k", "half": "13-1m", "30k": "30k", "50k": "50k",
    "50m": "50m", "100k": "100k", "100m": "100m",
}


def haversine_m(a, b):
    lat1, lat2 = math.radians(a[1]), math.radians(b[1])
    dlat = lat2 - lat1
    dlng = math.radians(b[0] - a[0])
    h = math.sin(dlat / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin(dlng / 2) ** 2
    return 2 * 6371008.8 * math.asin(math.sqrt(h))


def read_track(path):
    root = ET.parse(path).getroot()
    pts = root.findall(".//g:trkpt", NS)
    return [(float(p.get("lon")), float(p.get("lat")), float(p.find("g:ele", NS).text)) for p in pts]


def build_loop(loop_id, meta):
    pts = read_track(GPX_DIR / f"wild-goose-2027-loop-{loop_id}.gpx")
    dist_m = [0.0]
    for a, b in zip(pts[:-1], pts[1:]):
        dist_m.append(dist_m[-1] + haversine_m(a, b))
    ele_ft = [p[2] * M_TO_FT for p in pts]
    deltas = [b - a for a, b in zip(ele_ft[:-1], ele_ft[1:])]

    feature = {
        "type": "Feature",
        "properties": {
            "name": meta["name"],
            "loop": loop_id,
            "color": meta["color"],
            "nominal_miles": meta["nominal_miles"],
            "distance_mi": round(dist_m[-1] * MI_PER_M, 2),
            "gain_ft": round(sum(d for d in deltas if d > 0)),
            "loss_ft": round(-sum(d for d in deltas if d < 0)),
            "min_ele_ft": round(min(ele_ft)),
            "max_ele_ft": round(max(ele_ft)),
        },
        "geometry": {
            "type": "LineString",
            "coordinates": [[round(p[0], 6), round(p[1], 6), round(p[2], 1)] for p in pts],
        },
    }
    profile = [{"d": round(d * MI_PER_M, 3), "e": round(e, 1)} for d, e in zip(dist_m, ele_ft)]

    (DATA_DIR / f"{loop_id}.geojson").write_text(
        json.dumps({"type": "FeatureCollection", "features": [feature]}, separators=(",", ":")) + "\n")
    (DATA_DIR / f"{loop_id}-profile.json").write_text(json.dumps(profile, separators=(",", ":")) + "\n")
    shutil.copy(GPX_DIR / f"wild-goose-2027-loop-{loop_id}.gpx", DATA_DIR / f"{loop_id}.gpx")
    return feature["properties"]


def main():
    for loop_id, meta in LOOPS.items():
        props = build_loop(loop_id, meta)
        print(f"{loop_id:10s} {props['distance_mi']:5.2f} mi  +{props['gain_ft']} ft  ({props['min_ele_ft']}-{props['max_ele_ft']} ft)")
    for dist_id, suffix in DISTANCE_FILES.items():
        shutil.copy(GPX_DIR / f"wild-goose-2027-{suffix}.gpx", DATA_DIR / f"{dist_id}.gpx")
        print(f"{dist_id:10s} <- wild-goose-2027-{suffix}.gpx")


if __name__ == "__main__":
    main()
