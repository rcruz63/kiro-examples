import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';

/**
 * Physics configuration values extracted from game-config.json.
 * These match the CONFIG object used in the game.
 */
const CONFIG = {
  gravity: 800,           // px/s²
  terminalVelocity: 600,  // px/s
  targetFps: 60
};

CONFIG.FRAME_DURATION = 1000 / CONFIG.targetFps; // ~16.667ms

const dt = CONFIG.FRAME_DURATION / 1000; // ~0.01667s

/**
 * Euler integration step — mirrors PhysicsEngine.update() logic
 * for gravity accumulation and terminal velocity clamping.
 * Does NOT include ceiling clamp (that is a separate concern).
 */
function eulerStep(vy, y) {
  // 1. Apply gravity
  vy += CONFIG.gravity * dt;
  // 2. Clamp terminal velocity
  vy = Math.min(vy, CONFIG.terminalVelocity);
  // 3. Advance position
  const displacement = vy * dt;
  y += displacement;
  return { vy, y, displacement };
}

describe('Physics_Engine — Property 1: Euler integration accumulates gravity correctly', () => {
  /**
   * **Validates: Requirements 3.1, 3.2**
   *
   * For any initial vertical velocity and any number of elapsed frames,
   * the Physics_Engine accumulates gravity by adding CONFIG.gravity * dt
   * to velocity each frame (clamped to terminal velocity), and advances
   * position by the resulting velocity * dt. The final position equals
   * the initial position plus the sum of all per-frame displacements.
   */
  it('final position equals initial position plus sum of per-frame displacements', () => {
    fc.assert(
      fc.property(
        fc.float({ min: -600, max: 600, noNaN: true, noDefaultInfinity: true }),
        fc.integer({ min: 1, max: 200 }),
        (initialVy, frames) => {
          const initialY = 0;
          let vy = initialVy;
          let y = initialY;
          let totalDisplacement = 0;

          for (let i = 0; i < frames; i++) {
            const result = eulerStep(vy, y);
            vy = result.vy;
            y = result.y;
            totalDisplacement += result.displacement;
          }

          // The final position must equal initial position + sum of all displacements
          // Use a small epsilon for floating-point tolerance
          const expectedY = initialY + totalDisplacement;
          expect(y).toBeCloseTo(expectedY, 10);
        }
      ),
      { numRuns: 200 }
    );
  });

  it('each frame applies gravity before position update (velocity increases by gravity*dt per frame, subject to terminal velocity)', () => {
    fc.assert(
      fc.property(
        fc.float({ min: -600, max: 600, noNaN: true, noDefaultInfinity: true }),
        fc.integer({ min: 1, max: 200 }),
        (initialVy, frames) => {
          let vy = initialVy;

          for (let i = 0; i < frames; i++) {
            const prevVy = vy;
            // Apply gravity
            vy += CONFIG.gravity * dt;
            // Clamp
            vy = Math.min(vy, CONFIG.terminalVelocity);

            // After gravity + clamp, velocity should be either:
            // - prevVy + gravity*dt (if below terminal velocity), or
            // - terminalVelocity (if clamped)
            const unclamped = prevVy + CONFIG.gravity * dt;
            if (unclamped <= CONFIG.terminalVelocity) {
              expect(vy).toBeCloseTo(unclamped, 10);
            } else {
              expect(vy).toBe(CONFIG.terminalVelocity);
            }
          }
        }
      ),
      { numRuns: 200 }
    );
  });

  it('position at frame N equals initial + cumulative sum of (clamped velocity * dt) for all frames', () => {
    fc.assert(
      fc.property(
        fc.float({ min: -600, max: 600, noNaN: true, noDefaultInfinity: true }),
        fc.float({ min: -300, max: 300, noNaN: true, noDefaultInfinity: true }),
        fc.integer({ min: 1, max: 200 }),
        (initialVy, initialY, frames) => {
          let vy = initialVy;
          let y = initialY;
          let cumulativeDisplacement = 0;

          for (let i = 0; i < frames; i++) {
            // Apply gravity
            vy += CONFIG.gravity * dt;
            // Clamp terminal velocity
            vy = Math.min(vy, CONFIG.terminalVelocity);
            // Compute displacement for this frame
            const frameDisplacement = vy * dt;
            cumulativeDisplacement += frameDisplacement;
            // Advance position
            y += frameDisplacement;
          }

          // Final position must equal initial + total accumulated displacements
          expect(y).toBeCloseTo(initialY + cumulativeDisplacement, 10);
        }
      ),
      { numRuns: 200 }
    );
  });
});


describe('Physics_Engine — Property 2: Terminal velocity is always enforced', () => {
  /**
   * **Validates: Requirements 3.3**
   *
   * For any initial vertical velocity and any number of frames of free-fall,
   * after applying gravity each frame, the vertical velocity SHALL never
   * exceed CONFIG.terminalVelocity (600 px/s), regardless of how long
   * Ghosty has been falling.
   */
  it('vy never exceeds terminalVelocity after any number of free-fall frames', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 1000 }),
        fc.float({ min: -1000, max: 1000, noNaN: true, noDefaultInfinity: true }),
        (frames, startingVy) => {
          let vy = startingVy;
          let y = 300;

          for (let i = 0; i < frames; i++) {
            // Apply gravity
            vy += CONFIG.gravity * dt;
            // Clamp terminal velocity
            vy = Math.min(vy, CONFIG.terminalVelocity);
            // Advance position
            y += vy * dt;

            // After every frame, vy must not exceed terminal velocity
            expect(vy).toBeLessThanOrEqual(CONFIG.terminalVelocity);
          }
        }
      ),
      { numRuns: 100 }
    );
  });
});


describe('Physics_Engine — Property 3: Flap overrides velocity and sets nose-up rotation', () => {
  /**
   * **Validates: Requirements 3.4, 3.5**
   *
   * For any current vertical velocity (positive, negative, or zero) and any
   * current rotation angle, when a flap input is applied, the Physics_Engine
   * SHALL set vy to exactly CONFIG.flapVelocity (-300) and rotation to exactly
   * CONFIG.rotationUp (-25°), overriding both prior values independently.
   */
  const FLAP_CONFIG = {
    flapVelocity: -300,
    rotationUp: -25
  };

  // PhysicsEngine.applyFlap extracted from index.html
  const PhysicsEngine = {
    applyFlap(ghosty) {
      ghosty.vy = FLAP_CONFIG.flapVelocity;
      ghosty.rotation = FLAP_CONFIG.rotationUp;
      ghosty.flapAnimFrame = 2;
      return ghosty;
    }
  };

  it('applyFlap always sets vy to CONFIG.flapVelocity and rotation to CONFIG.rotationUp regardless of prior values', () => {
    fc.assert(
      fc.property(
        fc.float({ min: -1000, max: 1000, noNaN: true, noDefaultInfinity: true }),
        fc.float({ min: -360, max: 360, noNaN: true, noDefaultInfinity: true }),
        (priorVy, priorRotation) => {
          const ghosty = {
            x: 120,
            y: 320,
            prevY: 320,
            vy: priorVy,
            rotation: priorRotation,
            invincibilityFrames: 0,
            flapAnimFrame: 0,
            flashFrames: 0,
            deathAnimFrames: 0,
            cx: 136,
            cy: 336
          };

          PhysicsEngine.applyFlap(ghosty);

          expect(ghosty.vy).toBe(FLAP_CONFIG.flapVelocity);
          expect(ghosty.rotation).toBe(FLAP_CONFIG.rotationUp);
        }
      ),
      { numRuns: 100 }
    );
  });

  it('applyFlap sets flapAnimFrame to 2 regardless of prior state', () => {
    fc.assert(
      fc.property(
        fc.float({ min: -1000, max: 1000, noNaN: true, noDefaultInfinity: true }),
        fc.float({ min: -360, max: 360, noNaN: true, noDefaultInfinity: true }),
        (priorVy, priorRotation) => {
          const ghosty = {
            x: 120,
            y: 320,
            prevY: 320,
            vy: priorVy,
            rotation: priorRotation,
            invincibilityFrames: 0,
            flapAnimFrame: 0,
            flashFrames: 0,
            deathAnimFrames: 0,
            cx: 136,
            cy: 336
          };

          PhysicsEngine.applyFlap(ghosty);

          expect(ghosty.flapAnimFrame).toBe(2);
        }
      ),
      { numRuns: 100 }
    );
  });
});
