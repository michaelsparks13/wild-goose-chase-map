// wild-goose-theme.test.js — schema + content contract for the new
// loop-based extension to RaceTheme. Validates the theme is internally
// consistent (loop assemblies sum to declared distance miles) and that
// race-brand palette + trail-party type stack hold.

import { describe, it, expect } from 'vitest';

const theme = require('../src/themes/wild-goose.js');

describe('wild-goose theme — identity + scope', () => {
  it('has the required identity fields', () => {
    expect(theme.identity.name).toBe('Wild Goose Trail Festival');
    expect(theme.identity.shortName).toBe('Wild Goose');
    expect(theme.identity.hostOrg).toBe('Sassquad Trail Running');
    expect(theme.identity.hostUrl).toMatch(/^https:\/\/.*sassquadtrailrunning/);
  });
  it('does NOT declare a scopeNote field (removed sitewide · May 2026)', () => {
    // The scope-note band was retired — host link in top bar +
    // cartographer's notes carry scope context now.
    expect('scopeNote' in theme).toBe(false);
  });
});

describe('wild-goose theme — palette (extracted from Sassquad Wix tokens)', () => {
  it('paper is ivory (#FFFFF0) — user-specified v5 substrate', () => {
    // v5: paper bumped to ivory #FFFFF0 (255,255,240) per user request.
    // Just enough warmth to avoid clinical pure-white per the brief.
    expect(theme.palette.paper.toLowerCase()).not.toBe('#ffffff');
    expect(theme.palette.paper.toUpperCase()).toBe('#FFFFF0');
  });
  it('headerAccent is the user-specified chartreuse-yellow for wordmark + countdown', () => {
    expect(theme.palette.headerAccent).toBe('#b7e815');
  });
  it('race-brand is Sassquad dark forest (Wix --color_25)', () => {
    // v4: user feedback said v3's #4F5F2D was still too light. Going
    // to Sassquad's actual deepest forest green (color_25) for the
    // brand color so it has real contrast on the cream substrate.
    expect(theme.palette.raceBrand).toBe('#353F1E');
  });
  it('accent is Sassquad chartreuse (Wix --color_22)', () => {
    expect(theme.palette.accent).toBe('#D4FC79');
  });
  it('darkForest is Sassquad dark forest (Wix --color_25)', () => {
    expect(theme.palette.darkForest).toBe('#353F1E');
  });
  it('aidStation is Sassquad golden yellow (Wix --color_28)', () => {
    expect(theme.palette.aidStation).toBe('#FDD80D');
  });
  it('ink is warm near-black', () => {
    expect(theme.palette.raceInk.toLowerCase()).toMatch(/^#1[0-9a-f]/);
  });
  it('hazard color is distinct from loop colors', () => {
    const loopColors = theme.raceFormat.loops.map(l => l.color.toLowerCase());
    expect(loopColors).not.toContain(theme.palette.hazard.toLowerCase());
  });
});

describe('wild-goose theme — type stack (Sassquad-extracted: Bangers + Barlow)', () => {
  it('uses Bangers + Barlow + JetBrains Mono', () => {
    // Bangers is Sassquad's actual h1/h2/h3 font (Wix orig_bangers_regular).
    // Barlow is the closest open analog to Sassquad's DIN Next W01 body.
    expect(theme.type.display).toBe('Bangers');
    expect(theme.type.body).toBe('Barlow');
    expect(theme.type.micro).toBe('JetBrains Mono');
  });
  it('avoids the brief\'s forbidden families across all stacks', () => {
    const stacks = [theme.type.display, theme.type.body, theme.type.micro,
                    theme.type.displayStack, theme.type.bodyStack, theme.type.microStack];
    const forbidden = ['Inter', 'Roboto,', 'Arial,', 'Space Grotesk', 'Poppins'];
    for (const f of stacks) {
      for (const ban of forbidden) {
        expect(f).not.toContain(ban);
      }
    }
  });
  it('exposes a Google Fonts href that loads all three families', () => {
    expect(theme.type.googleFontsHref).toMatch(/family=Bangers/);
    expect(theme.type.googleFontsHref).toMatch(/family=Barlow/);
    expect(theme.type.googleFontsHref).toMatch(/family=JetBrains\+Mono/);
  });
});

describe('wild-goose theme — loop-based raceFormat', () => {
  it('declares three named loops with blaze colors', () => {
    const ids = theme.raceFormat.loops.map(l => l.id).sort();
    expect(ids).toEqual(['blue', 'checkered', 'pink']);
    const byId = Object.fromEntries(theme.raceFormat.loops.map(l => [l.id, l]));
    expect(byId.pink.color).toBe('#E7338C');
    expect(byId.blue.color).toBe('#1E66D0');
    expect(byId.checkered.pattern).toBe('checkered');
  });
  it('every loop has miles, gain, defaultDirection', () => {
    for (const l of theme.raceFormat.loops) {
      expect(typeof l.miles).toBe('number');
      expect(typeof l.elevationGain).toBe('number');
      expect(['CW', 'CCW']).toContain(l.defaultDirection);
    }
  });
  it('each loop carries terrain-aware cues (not flat turn-by-turn)', () => {
    for (const l of theme.raceFormat.loops) {
      expect(l.cues.length).toBeGreaterThan(0);
      for (const c of l.cues) {
        expect(['surface', 'hazard', 'landmark', 'water']).toContain(c.kind);
        expect(c.text.length).toBeGreaterThan(0);
      }
    }
  });
  it('Pink loop calls out the wood-plank boardwalks + non-ADA hazard', () => {
    const pink = theme.raceFormat.loops.find(l => l.id === 'pink');
    const hazardText = pink.cues.filter(c => c.kind === 'hazard').map(c => c.text).join(' | ');
    expect(hazardText).toMatch(/boardwalk|plank/i);
    expect(hazardText.toLowerCase()).toMatch(/single-file|narrow|pole/);
  });
});

describe('wild-goose theme — distances + assemblies', () => {
  const byId = Object.fromEntries(theme.raceFormat.loops.map(l => [l.id, l]));
  it('exposes the seven 2027 race distances in chip order (no "all")', () => {
    const ids = theme.raceFormat.distances.map(d => d.id);
    expect(ids).toEqual(['10k', 'half', '30k', '50k', '50m', '100k', '100m']);
  });
  it('every distance assembly references valid loop ids only', () => {
    const validIds = new Set(theme.raceFormat.loops.map(l => l.id));
    for (const d of theme.raceFormat.distances) {
      expect(d.assembly).toBeTruthy();
      for (const step of d.assembly) {
        expect(validIds.has(step.loopId)).toBe(true);
        expect(['CW', 'CCW']).toContain(step.direction);
      }
    }
  });
  it('every distance assembly sum-of-miles is within 2% of declared runMiles', () => {
    for (const d of theme.raceFormat.distances) {
      const sum = d.assembly.reduce((s, step) => s + byId[step.loopId].miles, 0);
      const drift = Math.abs(sum - d.runMiles) / d.runMiles;
      expect(drift).toBeLessThan(0.02);
    }
  });
  it('every distance has a brand-distinct color', () => {
    const colors = theme.raceFormat.distances.map(d => d.color.toLowerCase());
    expect(new Set(colors).size).toBe(colors.length);
  });
  it('100M / 100K / 50M / 50K declare ultra-grade cutoffs', () => {
    const byDistId = Object.fromEntries(theme.raceFormat.distances.map(d => [d.id, d]));
    expect(byDistId['100m'].cutoff).toBe('36h');
    expect(byDistId['100k'].cutoff).toBe('36h');
    expect(byDistId['50m'].cutoff).toBe('36h');
    expect(byDistId['50k'].cutoff).toBe('12h');
  });
});

describe('wild-goose theme — aid + logistics + race day', () => {
  it('aid stations is the SINGLE Squatch HQ entry', () => {
    expect(theme.aidStations).toHaveLength(1);
    expect(theme.aidStations[0].name).toBe('Squatch HQ');
    expect(theme.aidStations[0].mile).toBe(0);
    expect(theme.aidStations[0].stocked.toLowerCase()).toMatch(/water|skratch/);
    expect(theme.aidStations[0].stocked.toLowerCase()).toMatch(/medical|emt|aed/);
  });
  it('logistics surfaces the $5 cash park fee and camping note', () => {
    expect(theme.logistics.parking.toLowerCase()).toMatch(/\$5.*cash|cash.*\$5/);
    expect(theme.logistics.shuttle.toLowerCase()).toMatch(/camping/);
  });
  it('race day is Saturday Sept 18 2027 inside the Fri-Sun Sep 17-19 festival window', () => {
    expect(theme.raceDay.date).toBe('2027-09-18');
    expect(theme.raceDay.displayDate).toBe('Fri-Sun, Sep 17-19, 2027');
  });
  it('sunrise and sunset are computed for race Saturday at Squatch HQ', () => {
    expect(theme.raceDay.sunrise).toBe('6:41 AM');
    expect(theme.raceDay.sunset).toBe('7:01 PM');
  });
  it('lists a start time for every distance; the new 30K is flagged TBA', () => {
    const listed = theme.raceDay.startTimes.map(s => s.distance).sort();
    const ids = theme.raceFormat.distances.map(d => d.id).sort();
    expect(listed).toEqual(ids);
    const thirty = theme.raceDay.startTimes.find(s => s.distance === '30k');
    expect(thirty.time).toMatch(/TBA/);
  });
});

describe('wild-goose theme — cartographer notes (run-only, trail-festival)', () => {
  it('mentions the technical sections, boardwalks, and ADA constraint', () => {
    const notes = theme.cartographerNotes;
    expect(notes.length).toBeGreaterThan(150);
    expect(notes.toLowerCase()).toMatch(/boardwalk|plank/);
    expect(notes.toLowerCase()).toMatch(/wheelchair|adaptive|accessible/);
    expect(notes.toLowerCase()).toMatch(/bear|snake|wildlife/);
  });
  it('does not pretend to map the Kids 1M course', () => {
    expect(theme.cartographerNotes.toLowerCase()).toMatch(/kids.*not mapped|kids.*separate|kids.*non-loop/);
  });
});

describe('wild-goose theme — cross-links', () => {
  it('points at 3–5 other studio maps', () => {
    expect(theme.crossLinks.length).toBeGreaterThanOrEqual(3);
    expect(theme.crossLinks.length).toBeLessThanOrEqual(5);
  });
  it('cross-links target only built map slugs', () => {
    const known = new Set([
      'tupper-lake-tinman', 'escarpment', 'manitous-revenge',
      'sleeping-giant', 'golden-leaf', 'javelina-jundred',
    ]);
    for (const l of theme.crossLinks) {
      expect(known.has(l.slug)).toBe(true);
    }
  });
});

describe('wild-goose theme — 2027 Wawayanda edition', () => {
  const loops = Object.fromEntries(theme.raceFormat.loops.map(l => [l.id, l]));
  const dist = Object.fromEntries(theme.raceFormat.distances.map(d => [d.id, d]));
  const seq = id => dist[id].assembly.map(s => s.loopId.charAt(0).toUpperCase()).join('');

  it('loop gain comes from the 2027 trail-snapped GPX', () => {
    expect(loops.pink.elevationGain).toBe(876);
    expect(loops.blue.elevationGain).toBe(671);
    expect(loops.checkered.elevationGain).toBe(504);
  });
  it('loop miles stay at Sassquad\'s nominal lengths', () => {
    expect(loops.pink.miles).toBe(7.75);
    expect(loops.blue.miles).toBe(6.0);
    expect(loops.checkered.miles).toBe(4.75);
  });
  it('the half is labelled 13.1M and the 30K is Pink → Checkered → Blue', () => {
    expect(dist.half.label).toBe('13.1M');
    expect(seq('half')).toBe('BP');
    expect(seq('30k')).toBe('PCB');
  });
  it('assemblies match the delivered 2027 race GPX files', () => {
    expect(seq('10k')).toBe('B');
    expect(seq('50k')).toBe('PCBPC');
    expect(seq('50m')).toBe('PCBPCBPB');
    expect(seq('100k')).toBe('PCBPCBPCBP');
    expect(seq('100m')).toBe('PCB'.repeat(5) + 'P');
  });
  it('every distance gain equals the sum of its loop gains (±1% for seam rounding)', () => {
    for (const d of theme.raceFormat.distances) {
      const sum = d.assembly.reduce((s, step) => s + loops[step.loopId].elevationGain, 0);
      expect(Math.abs(sum - d.runGainFt) / d.runGainFt).toBeLessThan(0.01);
    }
  });
});
