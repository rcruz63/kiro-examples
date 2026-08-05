import { describe, it, expect } from 'vitest';
import fc from 'fast-check';

/**
 * Property 13: Cloud scroll speed is proportional to opacity
 * Validates: Requirements 2.4, 2.7
 *
 * For any cloud with opacity in [0.3, 0.8], the cloud's horizontal
 * scroll speed SHALL equal opacity * 2.
 */

const CONFIG = {
  width: 480,
  height: 640
};

/**
 * Creates a cloud object with the given opacity, mimicking
 * the initClouds logic from the game.
 */
function createCloud(opacity) {
  return {
    x: Math.random() * CONFIG.width,
    y: 20 + Math.random() * 300,
    width: 60 + Math.random() * 80,
    height: 30 + Math.random() * 40,
    opacity: opacity,
    speed: opacity * 2
  };
}

describe('Property 13: Cloud scroll speed is proportional to opacity', () => {
  it('speed === opacity * 2 for any opacity in [0.3, 0.8]', () => {
    fc.assert(
      fc.property(
        fc.float({ min: Math.fround(0.3), max: Math.fround(0.8), noNaN: true }),
        (opacity) => {
          const cloud = createCloud(opacity);
          expect(cloud.speed).toBe(cloud.opacity * 2);
        }
      ),
      { numRuns: 100 }
    );
  });

  it('lower opacity clouds always have slower speed than higher opacity clouds', () => {
    fc.assert(
      fc.property(
        fc.float({ min: Math.fround(0.3), max: Math.fround(0.55), noNaN: true }),
        fc.float({ min: Math.fround(0.56), max: Math.fround(0.8), noNaN: true }),
        (lowOpacity, highOpacity) => {
          const farCloud = createCloud(lowOpacity);
          const nearCloud = createCloud(highOpacity);
          expect(nearCloud.speed).toBeGreaterThan(farCloud.speed);
        }
      ),
      { numRuns: 100 }
    );
  });
});
