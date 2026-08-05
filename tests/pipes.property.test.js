import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';

/**
 * Configuration values matching the flattened CONFIG in the game.
 */
const CONFIG = {
  width: 480,
  height: 640,
  scoreBarHeight: 40,
  gapSize: 140
};

/**
 * spawnPipe gap randomisation logic extracted from index.html for testing.
 * Uses a provided random value (0–1) instead of Math.random() to enable
 * property-based testing with controlled inputs.
 */
function computeGapCentre(randomValue) {
  const playableHeight = CONFIG.height - CONFIG.scoreBarHeight; // 600
  const gapCentreMin = playableHeight * 0.25; // 150
  const gapCentreMax = playableHeight * 0.75; // 450

  return gapCentreMin + randomValue * (gapCentreMax - gapCentreMin);
}

/**
 * Full spawnPipe logic extracted from index.html.
 * Uses Math.random() directly — matches production code.
 */
function spawnPipe() {
  const playableHeight = CONFIG.height - CONFIG.scoreBarHeight; // 600
  const gapCentreMin = playableHeight * 0.25; // 150
  const gapCentreMax = playableHeight * 0.75; // 450

  const gapCentre = gapCentreMin + Math.random() * (gapCentreMax - gapCentreMin);
  return {
    x: CONFIG.width,
    gapTop: gapCentre - CONFIG.gapSize / 2,
    gapBottom: gapCentre + CONFIG.gapSize / 2,
    gapCentre,
    scored: false,
    active: true
  };
}

describe('Pipes — Property 11: Pipe gap centre is always within reachable bounds', () => {
  /**
   * **Validates: Requirements 5.4**
   *
   * For any newly spawned Pipe_Pair, the vertical centre of its Gap SHALL lie
   * within [25%, 75%] of the playable canvas height (i.e., between
   * playableHeight * 0.25 and playableHeight * 0.75), ensuring the gap is
   * always fully reachable and avoidable.
   */

  const playableHeight = CONFIG.height - CONFIG.scoreBarHeight; // 600
  const expectedMin = playableHeight * 0.25; // 150
  const expectedMax = playableHeight * 0.75; // 450

  it('gap centre is within [150, 450] for any random value in [0, 1]', () => {
    fc.assert(
      fc.property(
        fc.float({ min: 0, max: 1, noNaN: true, noDefaultInfinity: true }),
        (randomValue) => {
          const gapCentre = computeGapCentre(randomValue);

          expect(gapCentre).toBeGreaterThanOrEqual(expectedMin);
          expect(gapCentre).toBeLessThanOrEqual(expectedMax);
        }
      ),
      { numRuns: 200 }
    );
  });

  it('spawnPipe always produces gap centre within [150, 450] across many calls', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 10 }),
        () => {
          const pipe = spawnPipe();
          const gapCentre = (pipe.gapTop + pipe.gapBottom) / 2;

          expect(gapCentre).toBeGreaterThanOrEqual(expectedMin);
          expect(gapCentre).toBeLessThanOrEqual(expectedMax);
        }
      ),
      { numRuns: 200 }
    );
  });

  it('gapTop and gapBottom are correctly derived from gap centre', () => {
    fc.assert(
      fc.property(
        fc.float({ min: 0, max: 1, noNaN: true, noDefaultInfinity: true }),
        (randomValue) => {
          const gapCentre = computeGapCentre(randomValue);
          const gapTop = gapCentre - CONFIG.gapSize / 2;
          const gapBottom = gapCentre + CONFIG.gapSize / 2;

          // Gap size is always exactly CONFIG.gapSize
          expect(gapBottom - gapTop).toBeCloseTo(CONFIG.gapSize);

          // gapTop is always non-negative (gap never clips through ceiling)
          expect(gapTop).toBeGreaterThanOrEqual(0);

          // gapBottom never exceeds playable height (gap never clips through floor)
          expect(gapBottom).toBeLessThanOrEqual(playableHeight);
        }
      ),
      { numRuns: 200 }
    );
  });
});
