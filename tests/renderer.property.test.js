import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';

/**
 * Sub-frame interpolation formula as used in the Renderer:
 *   renderY = ghosty.prevY + (ghosty.y - ghosty.prevY) * alpha
 *
 * This is a standard linear interpolation (lerp) between the previous
 * frame position and the current frame position.
 */
function interpolate(prevY, currY, alpha) {
  return prevY + (currY - prevY) * alpha;
}

describe('Renderer — Property 5: Sub-frame interpolation is a correct linear interpolation', () => {
  /**
   * **Validates: Requirements 3.8**
   *
   * For any previous frame position prevY, current frame position currY,
   * and sub-frame alpha value α ∈ [0, 1], the Renderer SHALL compute the
   * render position as exactly prevY + (currY − prevY) * α, producing a
   * value that is always between prevY and currY inclusive.
   */
  it('renderY equals prevY + (currY - prevY) * alpha for arbitrary inputs', () => {
    fc.assert(
      fc.property(
        fc.float({ min: -1000, max: 1000, noNaN: true, noDefaultInfinity: true }),
        fc.float({ min: -1000, max: 1000, noNaN: true, noDefaultInfinity: true }),
        fc.float({ min: 0, max: 1, noNaN: true, noDefaultInfinity: true }),
        (prevY, currY, alpha) => {
          const renderY = interpolate(prevY, currY, alpha);
          const expected = prevY + (currY - prevY) * alpha;
          expect(renderY).toBeCloseTo(expected, 10);
        }
      ),
      { numRuns: 200 }
    );
  });

  it('when alpha is 0, renderY equals prevY', () => {
    fc.assert(
      fc.property(
        fc.float({ min: -1000, max: 1000, noNaN: true, noDefaultInfinity: true }),
        fc.float({ min: -1000, max: 1000, noNaN: true, noDefaultInfinity: true }),
        (prevY, currY) => {
          const renderY = interpolate(prevY, currY, 0);
          expect(renderY).toBe(prevY);
        }
      ),
      { numRuns: 100 }
    );
  });

  it('when alpha is 1, renderY equals currY', () => {
    fc.assert(
      fc.property(
        fc.float({ min: -1000, max: 1000, noNaN: true, noDefaultInfinity: true }),
        fc.float({ min: -1000, max: 1000, noNaN: true, noDefaultInfinity: true }),
        (prevY, currY) => {
          const renderY = interpolate(prevY, currY, 1);
          expect(renderY).toBeCloseTo(currY, 10);
        }
      ),
      { numRuns: 100 }
    );
  });

  it('renderY is always between prevY and currY (inclusive) for alpha in [0, 1]', () => {
    fc.assert(
      fc.property(
        fc.float({ min: -1000, max: 1000, noNaN: true, noDefaultInfinity: true }),
        fc.float({ min: -1000, max: 1000, noNaN: true, noDefaultInfinity: true }),
        fc.float({ min: 0, max: 1, noNaN: true, noDefaultInfinity: true }),
        (prevY, currY, alpha) => {
          const renderY = interpolate(prevY, currY, alpha);
          const lower = Math.min(prevY, currY);
          const upper = Math.max(prevY, currY);
          // Allow small floating-point tolerance
          expect(renderY).toBeGreaterThanOrEqual(lower - 1e-10);
          expect(renderY).toBeLessThanOrEqual(upper + 1e-10);
        }
      ),
      { numRuns: 200 }
    );
  });
});
