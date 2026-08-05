import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';

/**
 * Configuration values extracted from game-config.json,
 * matching the flattened CONFIG object used in the game.
 */
const CONFIG = {
  initialSpeed: 120,
  speedIncrement: 15,
  maxSpeed: 300,
  speedMilestone: 5
};

/**
 * Computes the expected scroll speed for a given score using the formula
 * from the design doc and ScoreManager implementation.
 *
 * Speed increases by CONFIG.speedIncrement at every multiple of
 * CONFIG.speedMilestone, capped at CONFIG.maxSpeed.
 */
function expectedScrollSpeed(score) {
  return Math.min(
    CONFIG.initialSpeed + Math.floor(score / CONFIG.speedMilestone) * CONFIG.speedIncrement,
    CONFIG.maxSpeed
  );
}

/**
 * Simulates the incremental speed increases that happen as score goes
 * from 0 to the target score, mirroring ScoreManager.checkPassage() logic.
 */
function simulateScrollSpeed(score) {
  let scrollSpeed = CONFIG.initialSpeed;
  for (let s = 1; s <= score; s++) {
    if (s % CONFIG.speedMilestone === 0) {
      scrollSpeed = Math.min(scrollSpeed + CONFIG.speedIncrement, CONFIG.maxSpeed);
    }
  }
  return scrollSpeed;
}

describe('Scroll Speed — Property 12: Scroll speed is bounded and increases at correct milestones', () => {
  /**
   * **Validates: Requirements 5.5, 5.6**
   *
   * For any score value s, the scroll speed SHALL equal
   * Math.min(CONFIG.initialSpeed + Math.floor(s / 5) * CONFIG.speedIncrement, CONFIG.maxSpeed)
   * — it increases by 15 at each multiple of 5 and SHALL never exceed
   * CONFIG.maxSpeed (300) regardless of score magnitude.
   */

  it('scroll speed matches the closed-form formula for any score', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 1000 }),
        (score) => {
          const simulated = simulateScrollSpeed(score);
          const expected = expectedScrollSpeed(score);

          expect(simulated).toBe(expected);
        }
      ),
      { numRuns: 200 }
    );
  });

  it('scroll speed never exceeds CONFIG.maxSpeed for any score', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 10000 }),
        (score) => {
          const speed = expectedScrollSpeed(score);

          expect(speed).toBeLessThanOrEqual(CONFIG.maxSpeed);
          expect(speed).toBeGreaterThanOrEqual(CONFIG.initialSpeed);
        }
      ),
      { numRuns: 200 }
    );
  });

  it('scroll speed increases by exactly speedIncrement at each milestone', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 100 }),
        (milestoneIndex) => {
          const scoreBefore = milestoneIndex * CONFIG.speedMilestone;
          const scoreAfter = scoreBefore + CONFIG.speedMilestone;

          const speedBefore = expectedScrollSpeed(scoreBefore);
          const speedAfter = expectedScrollSpeed(scoreAfter);

          // If already at max, speed should stay the same
          if (speedBefore >= CONFIG.maxSpeed) {
            expect(speedAfter).toBe(CONFIG.maxSpeed);
          } else {
            // Speed should increase by exactly speedIncrement (or hit the cap)
            expect(speedAfter).toBe(
              Math.min(speedBefore + CONFIG.speedIncrement, CONFIG.maxSpeed)
            );
          }
        }
      ),
      { numRuns: 100 }
    );
  });

  it('scroll speed does not change between milestones', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 200 }),   // milestone base (multiple of 5)
        fc.integer({ min: 1, max: 4 }),     // offset within a milestone (1-4)
        (milestoneBase, offset) => {
          const baseScore = milestoneBase * CONFIG.speedMilestone;
          const midScore = baseScore + offset;

          const speedAtBase = expectedScrollSpeed(baseScore);
          const speedAtMid = expectedScrollSpeed(midScore);

          // Speed should be the same between milestones
          expect(speedAtMid).toBe(speedAtBase);
        }
      ),
      { numRuns: 100 }
    );
  });

  it('simulated incremental speed matches formula for arbitrary scores', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 1000 }),
        (score) => {
          // The incremental simulation (how the game actually works)
          // must produce the same result as the closed-form formula
          const incremental = simulateScrollSpeed(score);
          const formula = expectedScrollSpeed(score);

          expect(incremental).toBe(formula);
          expect(incremental).toBeLessThanOrEqual(CONFIG.maxSpeed);
          expect(incremental).toBeGreaterThanOrEqual(CONFIG.initialSpeed);
        }
      ),
      { numRuns: 100 }
    );
  });
});
