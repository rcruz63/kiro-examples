import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';

/**
 * Configuration values extracted from game-config.json.
 */
const CONFIG = {
  particleLifeDuration: 0.33, // seconds
  targetFps: 60
};

CONFIG.FRAME_DURATION = 1000 / CONFIG.targetFps; // ~16.667ms

const dt = CONFIG.FRAME_DURATION / 1000; // ~0.01667s

/**
 * Simulates the particle update logic from index.html:
 *
 *   for (let i = 0; i < particlePool.length; i++) {
 *     const part = particlePool[i];
 *     if (!part.active) continue;
 *     part.y += part.vy * dt;
 *     part.life -= 1;
 *     if (part.life <= 0) part.active = false;
 *   }
 */
function updateParticles(pool) {
  for (let i = 0; i < pool.length; i++) {
    const part = pool[i];
    if (!part.active) continue;
    part.y += part.vy * dt;
    part.life -= 1;
    if (part.life <= 0) part.active = false;
  }
}

describe('Particles — Property 17: Particle lifetime decrements correctly each frame', () => {
  /**
   * **Validates: Requirements 9.9**
   *
   * For any particle in the trail, its `life` counter SHALL decrement by exactly
   * 1 each frame, and the particle SHALL be set to inactive when `life` reaches 0,
   * so that no particle survives beyond its starting lifespan.
   */
  it('life decrements by 1 per frame and particle deactivates when life reaches 0', () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            startingLife: fc.integer({ min: 1, max: 30 }),
            vy: fc.float({ min: -30, max: 0, noNaN: true, noDefaultInfinity: true })
          }),
          { minLength: 1, maxLength: 24 }
        ),
        fc.integer({ min: 1, max: 60 }),
        (particleConfigs, framesToSimulate) => {
          // Initialise a pool of particles with random starting life values
          const pool = particleConfigs.map(config => ({
            x: 100,
            y: 300,
            radius: 4,
            life: config.startingLife,
            maxLife: config.startingLife,
            vy: config.vy,
            active: true
          }));

          // Simulate N frames of the decrement logic
          for (let frame = 0; frame < framesToSimulate; frame++) {
            updateParticles(pool);
          }

          // Assert each particle's life and active state
          for (let i = 0; i < pool.length; i++) {
            const startingLife = particleConfigs[i].startingLife;
            const expectedLife = Math.max(startingLife - framesToSimulate, 0);
            const expectedActive = expectedLife > 0;

            expect(pool[i].life).toBe(expectedLife);
            expect(pool[i].active).toBe(expectedActive);
          }
        }
      ),
      { numRuns: 100 }
    );
  });

  it('particle deactivates on the exact frame life reaches 0', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 30 }),
        (startingLife) => {
          const particle = {
            x: 100,
            y: 300,
            radius: 4,
            life: startingLife,
            maxLife: startingLife,
            vy: -15,
            active: true
          };

          const pool = [particle];

          // Simulate exactly startingLife frames — particle should deactivate on last frame
          for (let frame = 0; frame < startingLife; frame++) {
            // Before this frame's update, particle should still be active
            expect(pool[0].active).toBe(true);
            expect(pool[0].life).toBe(startingLife - frame);

            updateParticles(pool);
          }

          // After exactly startingLife frames, life should be 0 and particle inactive
          expect(pool[0].life).toBe(0);
          expect(pool[0].active).toBe(false);
        }
      ),
      { numRuns: 100 }
    );
  });

  it('inactive particles are not updated (life remains unchanged)', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 30 }),
        fc.integer({ min: 1, max: 60 }),
        (lifeValue, framesToSimulate) => {
          const particle = {
            x: 100,
            y: 300,
            radius: 4,
            life: lifeValue,
            maxLife: lifeValue,
            vy: -15,
            active: false // already inactive
          };

          const pool = [particle];
          const originalLife = particle.life;
          const originalY = particle.y;

          // Simulate N frames — inactive particle should not change
          for (let frame = 0; frame < framesToSimulate; frame++) {
            updateParticles(pool);
          }

          expect(pool[0].life).toBe(originalLife);
          expect(pool[0].y).toBe(originalY);
          expect(pool[0].active).toBe(false);
        }
      ),
      { numRuns: 100 }
    );
  });
});
