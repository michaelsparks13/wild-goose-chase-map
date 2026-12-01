# Graph Report - src  (2026-10-01)

## Corpus Check
- 92 files · ~118,796 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 87 file(s) not represented in the graph (top: .geojson 48, .gpx 19, .css 16)

## Summary
- 706 nodes · 1280 edges · 33 communities (25 shown, 8 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 14 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `043e6e3f`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- adirondack-marathon/override.js
- gran-fondo-badlands/override.js
- pocantico-hills/override.js
- tupper-lake-tinman/override.js
- wild-goose/override.js
- wild-goose-ringwood/override.js
- javelina-jundred/override.js
- pocket-map.js
- ar-viewer.js
- gran-fondo-badlands/config.js
- adirondack-marathon/config.js
- tupper-lake-tinman/config.js
- wild-goose/config.js
- wild-goose-ringwood/config.js
- race-theme.ts
- pocantico-hills/config.js
- weather-ui.js
- ref_fs
- javelina-jundred/config.js
- editorial-runtime.js
- embed-modal.js
- sim-engine.js
- coord-helpers.js
- map-toggles.js
- `src/themes/` — per-race editorial themes
- sleeping-giant/config.js
- sim-renderers.js
- drawElevationProfile

## God Nodes (most connected - your core abstractions)
1. `getEl()` - 25 edges
2. `initMap()` - 19 edges
3. `initMap()` - 16 edges
4. `initMap()` - 15 edges
5. `setHtml()` - 13 edges
6. `renderSim()` - 12 edges
7. `renderSim()` - 12 edges
8. `renderSim()` - 12 edges
9. `renderSim()` - 12 edges
10. `initMap()` - 12 edges

## Surprising Connections (you probably didn't know these)
- None detected - all connections are within the same source files.

## Import Cycles
- None detected.

## Communities (33 total, 8 thin omitted)

### Community 0 - "adirondack-marathon/override.js"
Cohesion: 0.07
Nodes (61): addHqStartLayer(), addLakeLabel(), addLoopLayers(), addVillageLabels(), addWildernessLabel(), aidMile(), applyTerrain(), bootstrap() (+53 more)

### Community 1 - "gran-fondo-badlands/override.js"
Cohesion: 0.07
Nodes (57): addHqStartLayer(), addLoopLayers(), applyTerrain(), bootstrap(), buildStreetviewPopupHtml(), clearActiveSegment(), clearAidMarkers(), clearStreetviewMarkers() (+49 more)

### Community 2 - "pocantico-hills/override.js"
Cohesion: 0.07
Nodes (53): addHqStartLayer(), addLoopLayers(), applyTerrain(), bootstrap(), clearActiveSegment(), clearAidMarkers(), coordsBetweenMiles(), directionArrow() (+45 more)

### Community 3 - "tupper-lake-tinman/override.js"
Cohesion: 0.10
Nodes (51): addDirectionsHighlightLayers(), addMileMarkers(), addStartArrowLayers(), buildCards(), buildGoalTimeUI(), buildSimProfile(), buildSimRaces(), buildSimScrubber() (+43 more)

### Community 4 - "wild-goose/override.js"
Cohesion: 0.08
Nodes (46): addHqMarker(), addTurnMarkers(), buildAssemblyStrip(), buildGoalTimeUI(), buildInterleavedListFor(), buildSimProfile(), buildSimRaces(), buildSimScrubber() (+38 more)

### Community 5 - "wild-goose-ringwood/override.js"
Cohesion: 0.08
Nodes (43): addHqMarker(), buildAssemblyStrip(), buildGoalTimeUI(), buildInterleavedListFor(), buildSimProfile(), buildSimRaces(), buildSimScrubber(), coordsBetweenMiles() (+35 more)

### Community 6 - "javelina-jundred/override.js"
Cohesion: 0.12
Nodes (27): buildCards(), buildGoalTimeUI(), buildSimProfile(), buildSimRaces(), buildSimScrubber(), drawCombined(), drawProfile(), drawProfileFromVisible() (+19 more)

### Community 7 - "pocket-map.js"
Cohesion: 0.13
Nodes (29): assemblePocketMap(), buildPocketAidCards(), buildPocketCoordHelpersSource(), buildPocketCSS(), buildPocketCueSheet(), buildPocketElevationSource(), buildPocketGPSSource(), buildPocketHTML() (+21 more)

### Community 8 - "ar-viewer.js"
Cohesion: 0.08
Nodes (23): aidCard, aidCardClose, aidCardMile, aidCardName, aidCardServices, enterXR(), onSelect(), hideAidCard() (+15 more)

### Community 9 - "gran-fondo-badlands/config.js"
Cohesion: 0.08
Nodes (21): aidStationsJs, brontoGeo, brontoProfile, brontoTurns, DINOSAUR_SVGS, dinoSvgsJs, fs, loopGeometry (+13 more)

### Community 10 - "adirondack-marathon/config.js"
Cohesion: 0.10
Nodes (17): aidStationsJs, aidStationsWithLoopMiles, buildDirectionsHtml(), distanceNumeralSvg(), fs, halfGeo, halfProfile, halfProfileScaled (+9 more)

### Community 11 - "tupper-lake-tinman/config.js"
Cohesion: 0.10
Nodes (18): AID_STATIONS, aidStationsRaw, fs, olympicGeo, olympicProfile, olympicSteps, olympicTurns, path (+10 more)

### Community 12 - "wild-goose/config.js"
Cohesion: 0.10
Nodes (16): blueGeo, blueProfile, blueTurns, checkeredGeo, checkeredProfile, checkeredTurns, fs, loopGeometry (+8 more)

### Community 13 - "wild-goose-ringwood/config.js"
Cohesion: 0.10
Nodes (16): blueGeo, blueProfile, blueTurns, checkeredGeo, checkeredProfile, checkeredTurns, fs, loopGeometry (+8 more)

### Community 14 - "race-theme.ts"
Cohesion: 0.11
Nodes (18): AidStation, AssemblyStep, CartographerNote, CrossLink, Discipline, Distance, LoopCue, RaceCutoff (+10 more)

### Community 15 - "pocantico-hills/config.js"
Cohesion: 0.12
Nodes (14): aidStationsJs, buildDirectionsHtml(), distanceNumeralSvg(), fs, halfGeo, halfProfile, halfTurns, loopsJsLines (+6 more)

### Community 16 - "weather-ui.js"
Cohesion: 0.23
Nodes (14): conditionLabel(), currentWeatherIcon(), fetchCurrentWeather(), fetchRadarTimestamps(), formatRaceDate(), renderCurrentConditions(), renderCurrentError(), renderDailyAverages() (+6 more)

### Community 17 - "ref_fs"
Cohesion: 0.16
Nodes (8): fs, path, fs, path, fs, path, ref_fs, ref_path

### Community 18 - "javelina-jundred/config.js"
Cohesion: 0.18
Nodes (9): escondidoGeo, escondidoProfile, fs, loop1Geo, loop1Profile, path, standardGeo, standardProfile (+1 more)

### Community 19 - "editorial-runtime.js"
Cohesion: 0.31
Nodes (8): boot(), describeWmoCode(), detectEmbedMode(), hydrateTopBarCollapse(), relocateLegacySections(), renderCountdown(), wireCueHoverSync(), wireWeatherWidget()

### Community 20 - "embed-modal.js"
Cohesion: 0.43
Nodes (6): buildEmbedSnippet(), copyEmbedCode(), getEmbedSlug(), getEmbedUrl(), openEmbedModal(), updateEmbedCode()

### Community 21 - "sim-engine.js"
Cohesion: 0.43
Nodes (5): initSim(), simTick(), togglePlay(), updateGoalPace(), updateGoalTime()

### Community 22 - "coord-helpers.js"
Cohesion: 0.53
Nodes (4): getCoordAtDist(), getEleAtDist(), getGradeAtDist(), loopDist()

### Community 24 - "`src/themes/` — per-race editorial themes"
Cohesion: 0.33
Nodes (5): Adding the next race in three moves, `src/themes/` — per-race editorial themes, Voice → font direction, What you get for free, What you must NOT do

### Community 27 - "sim-renderers.js"
Cohesion: 0.83
Nodes (3): renderCourseMap(), renderSim(), renderSimProfile()

## Knowledge Gaps
- **153 isolated node(s):** `mv`, `scrubber`, `trackFill`, `mileNow`, `playBtn` (+148 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 254 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **8 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **What connects `mv`, `scrubber`, `trackFill` to the rest of the system?**
  _153 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `adirondack-marathon/override.js` be split into smaller, more focused modules?**
  _Cohesion score 0.06905370843989769 - nodes in this community are weakly interconnected._
- **Should `gran-fondo-badlands/override.js` be split into smaller, more focused modules?**
  _Cohesion score 0.07146087743102668 - nodes in this community are weakly interconnected._
- **Should `pocantico-hills/override.js` be split into smaller, more focused modules?**
  _Cohesion score 0.0742447516641065 - nodes in this community are weakly interconnected._
- **Should `tupper-lake-tinman/override.js` be split into smaller, more focused modules?**
  _Cohesion score 0.09898989898989899 - nodes in this community are weakly interconnected._
- **Should `wild-goose/override.js` be split into smaller, more focused modules?**
  _Cohesion score 0.0803633822501747 - nodes in this community are weakly interconnected._
- **Should `wild-goose-ringwood/override.js` be split into smaller, more focused modules?**
  _Cohesion score 0.08220211161387632 - nodes in this community are weakly interconnected._