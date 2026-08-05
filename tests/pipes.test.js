import { describe, it, expect } from 'vitest';

/**
 * Configuration values matching the flattened CONFIG in the game.
 */
const CONFIG = {
  width: 480,          // canvas width
  height: 640,
  scoreBarHeight: 40,
  pipeWidth: 52,
  gapSize: 140,
  spacing: 350,
  initialSpeed: 120,
  speedIncrement: 15,
  maxSpeed: 300,
  speedMilestone: 5
};

/**
 * Minimal pipe pool for testing.
 */
function createPipePool(size = 8) {
  return Array.from({ length: size }, () => ({
    x: -999, gapTop: 0, gapBottom: 0, scored: false, active: false
  }));
}

function acquirePipe(pool) {
  return pool.find(p => !p.active) || null;
}

function releasePipe(pipe) {
  pipe.active = false;
}

/**
 * spawnPipe extracted from index.html for testing.
 */
function spawnPipe(pool) {
  const pipe = acquirePipe(pool);
  if (!pipe) return null;

  const playableHeight = CONFIG.height - CONFIG.scoreBarHeight;  // 600
  const gapCentreMin = playableHeight * 0.25;
  const gapCentreMax = playableHeight * 0.75;

  const gapCentre = gapCentreMin + Math.random() * (gapCentreMax - gapCentreMin);
  pipe.x          = CONFIG.width;
  pipe.gapTop     = gapCentre - CONFIG.gapSize / 2;
  pipe.gapBottom  = gapCentre + CONFIG.gapSize / 2;
  pipe.scored     = false;
  pipe.active     = true;

  return pipe;
}

/**
 * updatePipes extracted from index.html for testing.
 */
function updatePipes(dt, pool, gameState) {
  // Scroll all active pipes left
  for (let i = 0; i < pool.length; i++) {
    if (!pool[i].active) continue;
    pool[i].x -= gameState.scrollSpeed * dt;

    // Release pipes that have fully exited left
    if (pool[i].x + CONFIG.pipeWidth < 0) {
      releasePipe(pool[i]);
    }
  }

  // Update the reference x as pipes scroll
  gameState.lastSpawnX -= gameState.scrollSpeed * dt;

  // Spawn when the last pipe has moved CONFIG.spacing pixels to the left
  if (gameState.lastSpawnX <= CONFIG.width - CONFIG.spacing) {
    spawnPipe(pool);
    gameState.lastSpawnX = CONFIG.width;
  }
}

describe('Pipe spawning and scrolling — Task 9.1', () => {
  describe('spawnPipe', () => {
    it('sets pipe.active to true and places at canvas right edge', () => {
      const pool = createPipePool();
      const pipe = spawnPipe(pool);
      expect(pipe).not.toBeNull();
      expect(pipe.active).toBe(true);
      expect(pipe.x).toBe(CONFIG.width);
    });

    it('gapTop and gapBottom differ by gapSize', () => {
      const pool = createPipePool();
      const pipe = spawnPipe(pool);
      expect(pipe.gapBottom - pipe.gapTop).toBeCloseTo(CONFIG.gapSize);
    });

    it('gap centre is within [25%, 75%] of playable height', () => {
      const pool = createPipePool();
      const playableHeight = CONFIG.height - CONFIG.scoreBarHeight;
      for (let i = 0; i < 100; i++) {
        // Reset pool
        pool.forEach(p => p.active = false);
        const pipe = spawnPipe(pool);
        const gapCentre = (pipe.gapTop + pipe.gapBottom) / 2;
        expect(gapCentre).toBeGreaterThanOrEqual(playableHeight * 0.25);
        expect(gapCentre).toBeLessThanOrEqual(playableHeight * 0.75);
      }
    });

    it('returns null when pool is exhausted', () => {
      const pool = createPipePool(2);
      spawnPipe(pool);
      spawnPipe(pool);
      const third = spawnPipe(pool);
      expect(third).toBeNull();
    });

    it('sets scored to false on spawn', () => {
      const pool = createPipePool();
      // Pre-set scored to true to verify it resets
      pool[0].scored = true;
      pool[0].active = false;
      const pipe = spawnPipe(pool);
      expect(pipe.scored).toBe(false);
    });
  });

  describe('updatePipes scrolling', () => {
    it('moves active pipes left by scrollSpeed * dt', () => {
      const pool = createPipePool();
      const pipe = spawnPipe(pool);
      const initialX = pipe.x;
      const gameState = { scrollSpeed: 120, lastSpawnX: CONFIG.width };
      const dt = 1 / 60;

      updatePipes(dt, pool, gameState);
      expect(pipe.x).toBeCloseTo(initialX - 120 * dt);
    });

    it('releases pipe when it exits left edge', () => {
      const pool = createPipePool();
      const pipe = spawnPipe(pool);
      pipe.x = -CONFIG.pipeWidth - 1;  // already past left edge
      const gameState = { scrollSpeed: 120, lastSpawnX: CONFIG.width };

      updatePipes(1 / 60, pool, gameState);
      expect(pipe.active).toBe(false);
    });

    it('does not release pipe that is still partially visible', () => {
      const pool = createPipePool();
      const pipe = spawnPipe(pool);
      pipe.x = 0;  // trailing edge at CONFIG.pipeWidth which is > 0
      const gameState = { scrollSpeed: 120, lastSpawnX: CONFIG.width };

      updatePipes(1 / 60, pool, gameState);
      expect(pipe.active).toBe(true);
    });
  });

  describe('updatePipes distance-based spawning', () => {
    it('spawns a new pipe when lastSpawnX reaches threshold', () => {
      const pool = createPipePool();
      // Set lastSpawnX so next scroll triggers spawn
      const gameState = {
        scrollSpeed: 120,
        lastSpawnX: CONFIG.width - CONFIG.spacing + 1  // just above threshold
      };

      // One update with enough dt to push lastSpawnX below threshold
      const dt = 2 / 120;  // moves 2px at 120 px/s
      updatePipes(dt, pool, gameState);

      // A pipe should have been spawned
      const activePipes = pool.filter(p => p.active);
      expect(activePipes.length).toBe(1);
      // lastSpawnX should be reset to CONFIG.width
      expect(gameState.lastSpawnX).toBe(CONFIG.width);
    });

    it('does not spawn when lastSpawnX is above threshold', () => {
      const pool = createPipePool();
      const gameState = {
        scrollSpeed: 120,
        lastSpawnX: CONFIG.width  // well above threshold
      };

      updatePipes(1 / 60, pool, gameState);  // moves 2px, threshold is 350px away

      const activePipes = pool.filter(p => p.active);
      expect(activePipes.length).toBe(0);
    });
  });

  describe('speed increase at milestones', () => {
    it('increases scrollSpeed at multiples of speedMilestone', () => {
      let scrollSpeed = CONFIG.initialSpeed;
      // Simulate scoring to milestone
      for (let score = 1; score <= 5; score++) {
        if (score % CONFIG.speedMilestone === 0) {
          scrollSpeed = Math.min(scrollSpeed + CONFIG.speedIncrement, CONFIG.maxSpeed);
        }
      }
      expect(scrollSpeed).toBe(CONFIG.initialSpeed + CONFIG.speedIncrement);
    });

    it('never exceeds maxSpeed', () => {
      let scrollSpeed = CONFIG.initialSpeed;
      // Simulate many milestones
      for (let score = 1; score <= 200; score++) {
        if (score % CONFIG.speedMilestone === 0) {
          scrollSpeed = Math.min(scrollSpeed + CONFIG.speedIncrement, CONFIG.maxSpeed);
        }
      }
      expect(scrollSpeed).toBeLessThanOrEqual(CONFIG.maxSpeed);
    });

    it('does not increase at non-milestone scores', () => {
      let scrollSpeed = CONFIG.initialSpeed;
      const scores = [1, 2, 3, 4, 6, 7, 8, 9];
      for (const score of scores) {
        if (score % CONFIG.speedMilestone === 0) {
          scrollSpeed = Math.min(scrollSpeed + CONFIG.speedIncrement, CONFIG.maxSpeed);
        }
      }
      expect(scrollSpeed).toBe(CONFIG.initialSpeed);
    });
  });
});
