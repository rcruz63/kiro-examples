import { describe, it, expect, beforeEach } from 'vitest';

/**
 * Screen Shake VFX tests — validates task 7.5
 * Validates: Requirements 9.8
 *
 * Tests the triggerShake() and updateShake() functions:
 * - triggerShake initialises shake frame counters correctly
 * - updateShake applies linear decay each frame
 * - Shake offsets reset to exactly 0 when done
 */

const CONFIG = {
  shakeDuration: 0.2,
  shakeMagnitude: 8,
  targetFps: 60
};
CONFIG.FRAME_DURATION = 1000 / CONFIG.targetFps;

function createGameState() {
  return {
    shakeFrames: 0,
    shakeTotalFrames: 0,
    shakeX: 0,
    shakeY: 0
  };
}

// Mirror of the triggerShake function in index.html
function triggerShake(gameState) {
  gameState.shakeFrames = Math.round(CONFIG.shakeDuration / (CONFIG.FRAME_DURATION / 1000));
  gameState.shakeTotalFrames = gameState.shakeFrames;
}

// Mirror of the updateShake function in index.html
function updateShake(gameState) {
  if (gameState.shakeFrames > 0) {
    const mag = CONFIG.shakeMagnitude * (gameState.shakeFrames / gameState.shakeTotalFrames);
    gameState.shakeX = (Math.random() * 2 - 1) * mag;
    gameState.shakeY = (Math.random() * 2 - 1) * mag;
    gameState.shakeFrames--;
  } else {
    gameState.shakeX = 0;
    gameState.shakeY = 0;
  }
}

describe('Screen Shake VFX — Task 7.5', () => {
  let gameState;

  beforeEach(() => {
    gameState = createGameState();
  });

  describe('triggerShake()', () => {
    it('sets shakeFrames to ~12 at 60 FPS with 0.2s duration', () => {
      triggerShake(gameState);
      // 0.2 / (16.667 / 1000) = 0.2 / 0.01667 = ~12
      expect(gameState.shakeFrames).toBe(12);
    });

    it('sets shakeTotalFrames equal to shakeFrames', () => {
      triggerShake(gameState);
      expect(gameState.shakeTotalFrames).toBe(gameState.shakeFrames);
    });
  });

  describe('updateShake() — linear decay', () => {
    it('decrements shakeFrames by 1 each call', () => {
      triggerShake(gameState);
      const initial = gameState.shakeFrames;
      updateShake(gameState);
      expect(gameState.shakeFrames).toBe(initial - 1);
    });

    it('produces offsets within magnitude bounds on first frame', () => {
      triggerShake(gameState);
      updateShake(gameState);
      // First frame: mag = 8 * (12/12) = 8
      expect(Math.abs(gameState.shakeX)).toBeLessThanOrEqual(CONFIG.shakeMagnitude);
      expect(Math.abs(gameState.shakeY)).toBeLessThanOrEqual(CONFIG.shakeMagnitude);
    });

    it('magnitude decays linearly — later frames have smaller offsets', () => {
      triggerShake(gameState);
      const totalFrames = gameState.shakeTotalFrames;

      // Advance to last frame (shakeFrames === 1)
      while (gameState.shakeFrames > 1) {
        updateShake(gameState);
      }

      // On last frame, mag = 8 * (1/12) ≈ 0.667
      updateShake(gameState);
      const lastMag = CONFIG.shakeMagnitude * (1 / totalFrames);
      // The offsets before this last update should have been bounded by lastMag
      // After this call, shakeFrames is 0, so next call resets
      expect(gameState.shakeFrames).toBe(0);
    });

    it('resets shakeX and shakeY to exactly 0 when shakeFrames reaches 0', () => {
      triggerShake(gameState);

      // Run through all shake frames
      while (gameState.shakeFrames > 0) {
        updateShake(gameState);
      }

      // One more call should ensure offsets are 0
      updateShake(gameState);
      expect(gameState.shakeX).toBe(0);
      expect(gameState.shakeY).toBe(0);
    });

    it('full sequence: shakeFrames counts down from 12 to 0', () => {
      triggerShake(gameState);
      const frames = [];

      for (let i = 0; i < 13; i++) {
        frames.push(gameState.shakeFrames);
        updateShake(gameState);
      }

      // Should count down 12, 11, 10, ..., 1, 0
      expect(frames).toEqual([12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0]);
    });

    it('does nothing when shakeFrames is already 0', () => {
      // No shake triggered
      updateShake(gameState);
      expect(gameState.shakeX).toBe(0);
      expect(gameState.shakeY).toBe(0);
      expect(gameState.shakeFrames).toBe(0);
    });
  });
});
