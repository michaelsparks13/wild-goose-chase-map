# static-maps — hand-authored, edit here

Unlike `leadville-2026/`, which is generated upstream and must never be edited
in place, `index.html` here **is the source of truth**. Edit it directly.
`build.js` copies `static/` into `dist/` untouched (minus this README), so the
page lands at `/static-maps/`.

Outreach emails deep-link to each map by section id. Those ids are a public
contract; `tests/static-maps.test.js` holds them:

    https://falsesummitstudio.com/static-maps/#wild-goose
    https://falsesummitstudio.com/static-maps/#big-bear-south
    https://falsesummitstudio.com/static-maps/#pocantico-rd

## Images

`img/` holds two JPEGs per map, generated from the print deliverables in
`../../../static-maps/` (outside this repo; the multi-MB sources are not
committed):

    <id>-display.jpg   long edge 2000 px, at most 450,000 bytes
    <id>-full.jpg      long edge 3600 px, at most 1,500,000 bytes

Regenerate from the repo root:

    python3 scripts/build-static-maps-images.py

The source paths live in that script's `MAPS` table. If an image's pixel size
changes, update the `width` and `height` on its `<img>`; the tests check them.

## Adding a map

1. Add its id and source path to `MAPS` in the script, and run it.
2. Add a `<section class="map" id="...">` to `index.html`, copying an existing
   one. Only the first image on the page is eagerly loaded.
3. Add the id to `MAP_IDS` in `tests/static-maps.test.js`.
