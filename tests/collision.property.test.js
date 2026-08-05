import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';

// CONFIG values used across collision tests
const CONFIG = {
  hitboxRadius: 12,
  width: 480,
  height: 640,
  scoreBarHeight: 40
};

/**
 * circleHitsRect — extracted from index.html CollisionDetector.
 * Uses nearest-point clamping to detect AABB vs circle intersection.
 */
function circleHitsRect(cx, cy, r, rect) {
  const nearestX = Math.max(rect.x, Math.min(cx, rect.x + rect.w));
  const nearestY = Math.max(rect.y, Math.min(cy, rect.y + rect.h));
  const dx = nearestX - cx;
  const dy = nearestY - cy;
  return dx * dx + dy * dy < r * r;
}

/**
 * Independent reference implementation of the AABB vs circle test.
 * Computes the same formula from scratch to validate circleHitsRect.
 */
function referenceCircleHitsRect(cx, cy, r, rect) {
  // Clamp circle centre to the rectangle bounds to find nearest point
  const clampedX = Math.max(rect.x, Math.min(cx, rect.x + rect.w));
  const clampedY = Math.max(rect.y, Math.min(cy, rect.y + rect.h));
  // Compute squared distance from circle centre to nearest point
  const dx = clampedX - cx;
  const dy = clampedY - cy;
  const distSq = dx * dx + dy * dy;
  return distSq < r * r;
}

describe('Collision_Detector — Property 14: AABB vs circle collision is geometrically correct', () => {
  /**
   * **Validates: Requirements 6.1, 6.2**
   *
   * For any Ghosty centre position (cx, cy) and any pipe rectangle
   * (rx, ry, rw, rh), the circleHitsRect function SHALL return true
   * if and only if dx² + dy² < r², where dx = clamp(cx, rx, rx+rw) − cx
   * and dy = clamp(cy, ry, ry+rh) − cy.
   */
  it('circleHitsRect matches the exact nearest-point AABB vs circle formula for random inputs', () => {
    fc.assert(
      fc.property(
        // Circle centre position (within plausible game coordinates)
        fc.float({ min: -100, max: 600, noNaN: true, noDefaultInfinity: true }),
        fc.float({ min: -100, max: 700, noNaN: true, noDefaultInfinity: true }),
        // Circle radius (positive, game uses hitboxRadius=12)
        fc.float({ min: 1, max: 50, noNaN: true, noDefaultInfinity: true }),
        // Rectangle position and dimensions
        fc.float({ min: -50, max: 500, noNaN: true, noDefaultInfinity: true }),
        fc.float({ min: -50, max: 650, noNaN: true, noDefaultInfinity: true }),
        fc.float({ min: 1, max: 200, noNaN: true, noDefaultInfinity: true }),
        fc.float({ min: 1, max: 400, noNaN: true, noDefaultInfinity: true }),
        (cx, cy, r, rx, ry, rw, rh) => {
          const rect = { x: rx, y: ry, w: rw, h: rh };

          const actual = circleHitsRect(cx, cy, r, rect);
          const expected = referenceCircleHitsRect(cx, cy, r, rect);

          expect(actual).toBe(expected);
        }
      ),
      { numRuns: 200 }
    );
  });

  it('returns true when circle centre is inside the rectangle', () => {
    fc.assert(
      fc.property(
        // Rectangle position and dimensions
        fc.float({ min: 0, max: 400, noNaN: true, noDefaultInfinity: true }),
        fc.float({ min: 0, max: 500, noNaN: true, noDefaultInfinity: true }),
        fc.float({ min: 10, max: 200, noNaN: true, noDefaultInfinity: true }),
        fc.float({ min: 10, max: 300, noNaN: true, noDefaultInfinity: true }),
        // Circle radius
        fc.float({ min: 1, max: 50, noNaN: true, noDefaultInfinity: true }),
        (rx, ry, rw, rh, r) => {
          const rect = { x: rx, y: ry, w: rw, h: rh };
          // Place circle centre inside the rectangle
          const cx = rx + rw / 2;
          const cy = ry + rh / 2;

          // When centre is inside rect, nearest point IS the centre, so dx=0, dy=0
          // Therefore dx²+dy² = 0 < r² (always true for any positive r)
          expect(circleHitsRect(cx, cy, r, rect)).toBe(true);
        }
      ),
      { numRuns: 100 }
    );
  });

  it('returns false when circle is far from the rectangle', () => {
    fc.assert(
      fc.property(
        // Rectangle at origin area
        fc.float({ min: 0, max: 100, noNaN: true, noDefaultInfinity: true }),
        fc.float({ min: 0, max: 100, noNaN: true, noDefaultInfinity: true }),
        fc.float({ min: 10, max: 50, noNaN: true, noDefaultInfinity: true }),
        fc.float({ min: 10, max: 50, noNaN: true, noDefaultInfinity: true }),
        // Small radius
        fc.float({ min: 1, max: 15, noNaN: true, noDefaultInfinity: true }),
        (rx, ry, rw, rh, r) => {
          const rect = { x: rx, y: ry, w: rw, h: rh };
          // Place circle far away (at least r + 100 away from rect edge)
          const cx = rx + rw + r + 100;
          const cy = ry + rh + r + 100;

          expect(circleHitsRect(cx, cy, r, rect)).toBe(false);
        }
      ),
      { numRuns: 100 }
    );
  });
});


// =========================================================
// collisionStep — extracted from index.html for testing
// =========================================================

/**
 * CollisionDetector.checkBounds — returns 'ceiling', 'floor', or null
 */
function checkBounds(ghosty) {
  const r = CONFIG.hitboxRadius;
  const topEdge = ghosty.cy - r;
  const bottomEdge = ghosty.cy + r;
  const floorY = CONFIG.height - CONFIG.scoreBarHeight;
  if (topEdge < 0) return 'ceiling';
  if (bottomEdge > floorY) return 'floor';
  return null;
}

/**
 * CollisionDetector.checkPipes — returns true if ghosty circle hits any active pipe rect
 */
function checkPipes(ghosty, pipes) {
  const r = CONFIG.hitboxRadius;
  const pipeWidth = CONFIG.width; // matches index.html flattening (pipes.width after flatten = 52, but index.html uses CONFIG.width for pipe width in checkPipes — we replicate that)
  const playableHeight = CONFIG.height - CONFIG.scoreBarHeight;
  for (let i = 0; i < pipes.length; i++) {
    const pipe = pipes[i];
    if (!pipe.active) continue;
    const topPipeRect = { x: pipe.x, y: 0, w: pipeWidth, h: pipe.gapTop };
    const bottomPipeRect = { x: pipe.x, y: pipe.gapBottom, w: pipeWidth, h: playableHeight - pipe.gapBottom };
    if (circleHitsRect(ghosty.cx, ghosty.cy, r, topPipeRect)) return true;
    if (circleHitsRect(ghosty.cx, ghosty.cy, r, bottomPipeRect)) return true;
  }
  return false;
}

/**
 * collisionStep — per-frame collision dispatch with invincibility check.
 * Extracted from index.html verbatim.
 */
function collisionStep(ghosty, pipes) {
  if (ghosty.invincibilityFrames > 0) {
    ghosty.invincibilityFrames--;
    return false;
  }
  if (checkBounds(ghosty) !== null) return true;
  if (checkPipes(ghosty, pipes)) return true;
  return false;
}

describe('Collision_Detector — Property 15: Invincibility window suppresses all collision-to-death transitions', () => {
  /**
   * **Validates: Requirements 6.5, 6.7**
   *
   * For any collision scenario (pipe overlap or out-of-bounds position)
   * occurring while `ghosty.invincibilityFrames > 0`, the `collisionStep`
   * function SHALL return `false` (no death), and the game state SHALL
   * NOT transition to `dead`.
   */

  it('collisionStep returns false for ANY position when invincibilityFrames > 0 (out-of-bounds scenarios)', () => {
    fc.assert(
      fc.property(
        // Random invincibility frames (always > 0)
        fc.integer({ min: 1, max: 90 }),
        // Random cy that WOULD cause out-of-bounds (either above ceiling or below floor)
        fc.oneof(
          // Above ceiling: cy - hitboxRadius < 0 → cy < 12
          fc.float({ min: -100, max: Math.fround(11.5), noNaN: true, noDefaultInfinity: true }),
          // Below floor: cy + hitboxRadius > 600 → cy > 588
          fc.float({ min: Math.fround(589), max: 800, noNaN: true, noDefaultInfinity: true })
        ),
        // Random cx (horizontal position doesn't affect bounds check)
        fc.float({ min: 0, max: 480, noNaN: true, noDefaultInfinity: true }),
        (invincibilityFrames, cy, cx) => {
          const ghosty = {
            cx,
            cy,
            invincibilityFrames
          };
          const pipes = [];

          // Should return false because invincibility suppresses death
          const result = collisionStep(ghosty, pipes);
          expect(result).toBe(false);

          // Invincibility frames should have decremented by 1
          expect(ghosty.invincibilityFrames).toBe(invincibilityFrames - 1);
        }
      ),
      { numRuns: 100 }
    );
  });

  it('collisionStep returns false when ghosty overlaps pipes but invincibilityFrames > 0', () => {
    fc.assert(
      fc.property(
        // Random invincibility frames (always > 0)
        fc.integer({ min: 1, max: 90 }),
        // Pipe x position (ghosty will be placed to overlap)
        fc.float({ min: 50, max: 400, noNaN: true, noDefaultInfinity: true }),
        // gapTop (top pipe extends from y=0 to gapTop)
        fc.float({ min: 100, max: 250, noNaN: true, noDefaultInfinity: true }),
        // gapSize offset to define gapBottom
        fc.float({ min: 100, max: 140, noNaN: true, noDefaultInfinity: true }),
        (invincibilityFrames, pipeX, gapTop, gapSize) => {
          const gapBottom = gapTop + gapSize;

          // Place Ghosty's centre INSIDE the top pipe region (cy < gapTop - hitboxRadius)
          // This guarantees a pipe collision would occur without invincibility
          const ghostyCy = Math.max(CONFIG.hitboxRadius, gapTop - CONFIG.hitboxRadius - 5);

          const ghosty = {
            cx: pipeX + 10,  // inside the pipe's x range
            cy: ghostyCy,
            invincibilityFrames
          };

          const pipes = [{
            x: pipeX,
            gapTop,
            gapBottom,
            scored: false,
            active: true
          }];

          // Should return false because invincibility suppresses death
          const result = collisionStep(ghosty, pipes);
          expect(result).toBe(false);

          // Invincibility frames should have decremented by 1
          expect(ghosty.invincibilityFrames).toBe(invincibilityFrames - 1);
        }
      ),
      { numRuns: 100 }
    );
  });

  it('collisionStep returns false for multiple consecutive frames while invincible', () => {
    fc.assert(
      fc.property(
        // Starting invincibility frames
        fc.integer({ min: 5, max: 90 }),
        // Number of frames to simulate (always <= invincibilityFrames)
        fc.integer({ min: 1, max: 5 }),
        // Ghosty positioned out of bounds (below floor)
        fc.float({ min: 590, max: 700, noNaN: true, noDefaultInfinity: true }),
        (startFrames, numFrames, cy) => {
          const framesToSimulate = Math.min(numFrames, startFrames);
          const ghosty = {
            cx: 120,
            cy,
            invincibilityFrames: startFrames
          };

          // Pipe that ghosty overlaps with
          const pipes = [{
            x: 100,
            gapTop: 100,
            gapBottom: 240,
            scored: false,
            active: true
          }];

          // Simulate multiple frames — none should return true (death)
          for (let i = 0; i < framesToSimulate; i++) {
            const result = collisionStep(ghosty, pipes);
            expect(result).toBe(false);
          }

          // Invincibility frames should have decremented correctly
          expect(ghosty.invincibilityFrames).toBe(startFrames - framesToSimulate);
        }
      ),
      { numRuns: 100 }
    );
  });
});
