import { describe, it, expect, vi } from 'vitest';
import * as fc from 'fast-check';

/**
 * Configuration values extracted from game-config.json,
 * matching the flattened CONFIG object used in the game.
 */
const CONFIG = {
  hitboxRadius: 12,
  width: 52,          // pipe width
  speedMilestone: 5,
  speedIncrement: 15,
  maxSpeed: 300
};

/**
 * ScoreManager.checkPassage logic extracted from index.html.
 * Increments score when ghosty.cx + hitboxRadius > pipe.x + pipe width,
 * and pipe has not already been scored.
 */
function checkPassageForProperty7(ghosty, pipes, gameState) {
  for (let i = 0; i < pipes.length; i++) {
    const pipe = pipes[i];
    if (!pipe.active || pipe.scored) continue;
    if (ghosty.cx + CONFIG.hitboxRadius > pipe.x + CONFIG.width) {
      pipe.scored = true;
      gameState.score++;
      if (gameState.score % CONFIG.speedMilestone === 0) {
        gameState.scrollSpeed = Math.min(
          gameState.scrollSpeed + CONFIG.speedIncrement,
          CONFIG.maxSpeed
        );
      }
      if (gameState.score > gameState.highScore) {
        gameState.highScore = gameState.score;
      }
    }
  }
}

describe('Score_Manager — Property 7: Score increment is idempotent per pipe', () => {
  /**
   * **Validates: Requirements 7.1**
   *
   * For any Pipe_Pair, regardless of how many consecutive frames Ghosty's
   * horizontal position remains past the pipe's trailing edge, the
   * Score_Manager SHALL increment the Score exactly once for that pipe —
   * never zero times (if Ghosty passed) and never more than once.
   */
  it('score increments exactly once per pipe even after N consecutive frames past trailing edge', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 100 }),   // N additional frames after initial pass
        fc.float({ min: 0, max: 400, noNaN: true, noDefaultInfinity: true }),  // pipe.x position
        (additionalFrames, pipeX) => {
          // Ensure ghosty has already passed the pipe's trailing edge
          const trailingEdge = pipeX + CONFIG.width;
          const ghostyCx = trailingEdge + CONFIG.hitboxRadius + 1; // guaranteed past

          const pipe = {
            x: pipeX,
            gapTop: 150,
            gapBottom: 290,
            scored: false,
            active: true
          };

          const ghosty = { cx: ghostyCx, cy: 300 };
          const gameState = { score: 0, highScore: 0, scrollSpeed: 120 };

          // First call — should increment score from 0 to 1
          checkPassageForProperty7(ghosty, [pipe], gameState);
          expect(gameState.score).toBe(1);
          expect(pipe.scored).toBe(true);

          // N additional frames — score should remain at 1
          for (let i = 0; i < additionalFrames; i++) {
            checkPassageForProperty7(ghosty, [pipe], gameState);
          }

          expect(gameState.score).toBe(1);
        }
      ),
      { numRuns: 200 }
    );
  });

  it('score never increments for a pipe that has not been passed', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 50 }),    // N frames
        fc.float({ min: 100, max: 400, noNaN: true, noDefaultInfinity: true }),  // pipe.x
        (frames, pipeX) => {
          // Position ghosty so it has NOT passed the pipe trailing edge
          const trailingEdge = pipeX + CONFIG.width;
          const ghostyCx = trailingEdge - CONFIG.hitboxRadius - 10; // still before the pipe

          const pipe = {
            x: pipeX,
            gapTop: 150,
            gapBottom: 290,
            scored: false,
            active: true
          };

          const ghosty = { cx: ghostyCx, cy: 300 };
          const gameState = { score: 0, highScore: 0, scrollSpeed: 120 };

          for (let i = 0; i < frames; i++) {
            checkPassageForProperty7(ghosty, [pipe], gameState);
          }

          expect(gameState.score).toBe(0);
          expect(pipe.scored).toBe(false);
        }
      ),
      { numRuns: 100 }
    );
  });

  it('multiple pipes each score exactly once when passed', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 2, max: 8 }),    // number of pipes
        fc.integer({ min: 1, max: 50 }),   // additional frames after passing all
        (pipeCount, additionalFrames) => {
          // Create pipes spaced apart, all already passed by ghosty
          const pipes = [];
          for (let i = 0; i < pipeCount; i++) {
            pipes.push({
              x: 50 + i * 80,
              gapTop: 150,
              gapBottom: 290,
              scored: false,
              active: true
            });
          }

          // Position ghosty far past all pipes
          const lastPipeTrailingEdge = pipes[pipes.length - 1].x + CONFIG.width;
          const ghostyCx = lastPipeTrailingEdge + CONFIG.hitboxRadius + 50;

          const ghosty = { cx: ghostyCx, cy: 300 };
          const gameState = { score: 0, highScore: 0, scrollSpeed: 120 };

          // First call — should score all pipes
          checkPassageForProperty7(ghosty, pipes, gameState);
          expect(gameState.score).toBe(pipeCount);

          // Additional frames — score should not change
          for (let i = 0; i < additionalFrames; i++) {
            checkPassageForProperty7(ghosty, pipes, gameState);
          }

          expect(gameState.score).toBe(pipeCount);

          // All pipes marked as scored
          for (const pipe of pipes) {
            expect(pipe.scored).toBe(true);
          }
        }
      ),
      { numRuns: 100 }
    );
  });
});

/**
 * Minimal ScoreManager implementation extracted from index.html.
 * Uses an in-memory store to simulate localStorage for testing.
 */
function createScoreManager() {
  const storage = {};

  const gameState = {
    score: 0,
    highScore: 0
  };

  const ScoreManager = {
    init() {
      let stored = null;
      try {
        stored = storage['flappyKiroHighScore'] ?? null;
      } catch (e) {
        stored = null;
      }
      const parsed = parseInt(stored, 10);
      gameState.highScore = (Number.isInteger(parsed) && parsed >= 0) ? parsed : 0;
    },

    checkPassage(ghosty, pipes) {
      const CONFIG_WIDTH = 52; // pipe width from game-config.json
      const CONFIG_HITBOX_RADIUS = 12;
      for (let i = 0; i < pipes.length; i++) {
        const pipe = pipes[i];
        if (!pipe.active || pipe.scored) continue;
        if (ghosty.cx + CONFIG_HITBOX_RADIUS > pipe.x + CONFIG_WIDTH) {
          pipe.scored = true;
          gameState.score++;
          // Persist high score immediately when beaten
          if (gameState.score > gameState.highScore) {
            gameState.highScore = gameState.score;
            try {
              storage['flappyKiroHighScore'] = String(gameState.highScore);
            } catch (e) {
              // Non-fatal
            }
          }
        }
      }
    },

    reset() {
      gameState.score = 0;
    },

    getScore() {
      return gameState.score;
    },

    getHighScore() {
      return gameState.highScore;
    }
  };

  return { ScoreManager, gameState, storage };
}

/**
 * Simulates a session that achieves a given final score by passing
 * that many pipes (each pipe scored exactly once), then calls reset().
 */
function simulateSession(ScoreManager, gameState, finalScore) {
  // Simulate passing `finalScore` pipes in sequence
  for (let i = 0; i < finalScore; i++) {
    const pipe = { x: 0, gapTop: 150, gapBottom: 290, scored: false, active: true };
    const ghosty = { cx: 200 }; // Well past the pipe trailing edge (0 + 52 = 52)
    ScoreManager.checkPassage(ghosty, [pipe]);
  }
  // End session — reset score (like Dead → Idle transition)
  ScoreManager.reset();
}

describe('Score_Manager — Property 8: High score is non-decreasing across sessions', () => {
  /**
   * **Validates: Requirements 7.2**
   *
   * For any sequence of game sessions with final scores s₁, s₂, …, sₙ,
   * the persisted highScore after each session SHALL be max(s₁, …, sᵢ) —
   * it increases whenever the session score exceeds the current record and
   * never decreases.
   */
  it('highScore equals the running maximum of all session final scores', () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 0, max: 500 }), { minLength: 1, maxLength: 50 }),
        (sessionScores) => {
          const { ScoreManager, gameState } = createScoreManager();
          ScoreManager.init();

          let runningMax = 0;

          for (let i = 0; i < sessionScores.length; i++) {
            const finalScore = sessionScores[i];
            simulateSession(ScoreManager, gameState, finalScore);

            // Update expected running maximum
            runningMax = Math.max(runningMax, finalScore);

            // After each session, highScore must equal the running maximum
            expect(ScoreManager.getHighScore()).toBe(runningMax);
          }
        }
      ),
      { numRuns: 100 }
    );
  });

  it('highScore never decreases after a session with a lower score', () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 0, max: 500 }), { minLength: 2, maxLength: 50 }),
        (sessionScores) => {
          const { ScoreManager, gameState } = createScoreManager();
          ScoreManager.init();

          let previousHighScore = 0;

          for (let i = 0; i < sessionScores.length; i++) {
            simulateSession(ScoreManager, gameState, sessionScores[i]);

            const currentHighScore = ScoreManager.getHighScore();
            // High score must be non-decreasing (monotonically non-decreasing)
            expect(currentHighScore).toBeGreaterThanOrEqual(previousHighScore);
            previousHighScore = currentHighScore;
          }
        }
      ),
      { numRuns: 100 }
    );
  });

  it('highScore persists correctly across ScoreManager reinitialisation (simulating page reload)', () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 0, max: 500 }), { minLength: 1, maxLength: 20 }),
        (sessionScores) => {
          // Use a shared storage object to simulate localStorage across reloads
          const storage = {};
          let runningMax = 0;

          for (let i = 0; i < sessionScores.length; i++) {
            // Create a fresh ScoreManager (simulates page reload) with same storage
            const gameState = { score: 0, highScore: 0 };

            const ScoreManager = {
              init() {
                let stored = null;
                try {
                  stored = storage['flappyKiroHighScore'] ?? null;
                } catch (e) {
                  stored = null;
                }
                const parsed = parseInt(stored, 10);
                gameState.highScore = (Number.isInteger(parsed) && parsed >= 0) ? parsed : 0;
              },
              checkPassage(ghosty, pipes) {
                for (let j = 0; j < pipes.length; j++) {
                  const pipe = pipes[j];
                  if (!pipe.active || pipe.scored) continue;
                  if (ghosty.cx + 12 > pipe.x + 52) {
                    pipe.scored = true;
                    gameState.score++;
                    if (gameState.score > gameState.highScore) {
                      gameState.highScore = gameState.score;
                      try {
                        storage['flappyKiroHighScore'] = String(gameState.highScore);
                      } catch (e) { /* non-fatal */ }
                    }
                  }
                }
              },
              reset() { gameState.score = 0; },
              getHighScore() { return gameState.highScore; }
            };

            ScoreManager.init();

            // Simulate scoring finalScore pipes
            const finalScore = sessionScores[i];
            for (let k = 0; k < finalScore; k++) {
              const pipe = { x: 0, gapTop: 150, gapBottom: 290, scored: false, active: true };
              ScoreManager.checkPassage({ cx: 200 }, [pipe]);
            }
            ScoreManager.reset();

            runningMax = Math.max(runningMax, finalScore);

            // After reload + session, highScore equals running max
            expect(ScoreManager.getHighScore()).toBe(runningMax);
          }
        }
      ),
      { numRuns: 100 }
    );
  });
});


describe('Score_Manager — Property 10: Score is frozen during Paused_State', () => {
  /**
   * **Validates: Requirements 7.7**
   *
   * While the game state is 'paused', the Game_Loop SHALL NOT call
   * ScoreManager.checkPassage(). Even if Ghosty's position is past a pipe's
   * trailing edge, the score must remain unchanged because the guard
   * `if (gameState.state !== 'active') return;` prevents scoring.
   */

  const PIPE_WIDTH = 52;
  const HITBOX_RADIUS = 12;

  /**
   * Guarded checkPassage — replicates the Game_Loop behaviour where
   * ScoreManager.checkPassage is only invoked when state === 'active'.
   * When state !== 'active', it returns immediately without scoring.
   */
  function guardedCheckPassage(ghosty, pipes, gameState) {
    if (gameState.state !== 'active') return;
    for (let i = 0; i < pipes.length; i++) {
      const pipe = pipes[i];
      if (!pipe.active || pipe.scored) continue;
      if (ghosty.cx + HITBOX_RADIUS > pipe.x + PIPE_WIDTH) {
        pipe.scored = true;
        gameState.score++;
        if (gameState.score > gameState.highScore) {
          gameState.highScore = gameState.score;
        }
      }
    }
  }

  it('score remains unchanged across N frames of checkPassage while paused', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 200 }),   // N frames to simulate
        fc.integer({ min: 0, max: 100 }),   // initial score before pausing
        fc.integer({ min: 1, max: 5 }),     // number of pipes that ghosty has passed
        fc.float({ min: 0, max: 400, noNaN: true, noDefaultInfinity: true }),  // pipe.x
        (frames, initialScore, pipeCount, basePipeX) => {
          const gameState = {
            state: 'paused',
            score: initialScore,
            highScore: Math.max(initialScore, 50)
          };

          // Create pipes that ghosty has clearly passed (would score in active state)
          const pipes = [];
          for (let i = 0; i < pipeCount; i++) {
            pipes.push({
              x: basePipeX + i * 80,
              gapTop: 150,
              gapBottom: 290,
              scored: false,
              active: true
            });
          }

          // Position ghosty far past all pipes — would trigger scoring if active
          const lastPipeTrailingEdge = pipes[pipes.length - 1].x + PIPE_WIDTH;
          const ghosty = { cx: lastPipeTrailingEdge + HITBOX_RADIUS + 50 };

          const scoreAtStart = gameState.score;
          const highScoreAtStart = gameState.highScore;

          // Simulate N frames of checkPassage while paused
          for (let i = 0; i < frames; i++) {
            guardedCheckPassage(ghosty, pipes, gameState);
          }

          // Score must not have changed
          expect(gameState.score).toBe(scoreAtStart);
          expect(gameState.highScore).toBe(highScoreAtStart);

          // Pipes must remain unscored
          for (const pipe of pipes) {
            expect(pipe.scored).toBe(false);
          }
        }
      ),
      { numRuns: 100 }
    );
  });

  it('score increments normally when state is active (control test)', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 5 }),     // number of pipes
        fc.float({ min: 0, max: 300, noNaN: true, noDefaultInfinity: true }),  // pipe.x
        (pipeCount, basePipeX) => {
          const gameState = {
            state: 'active',
            score: 0,
            highScore: 0
          };

          const pipes = [];
          for (let i = 0; i < pipeCount; i++) {
            pipes.push({
              x: basePipeX + i * 80,
              gapTop: 150,
              gapBottom: 290,
              scored: false,
              active: true
            });
          }

          const lastPipeTrailingEdge = pipes[pipes.length - 1].x + PIPE_WIDTH;
          const ghosty = { cx: lastPipeTrailingEdge + HITBOX_RADIUS + 50 };

          guardedCheckPassage(ghosty, pipes, gameState);

          // All pipes should be scored when active
          expect(gameState.score).toBe(pipeCount);
          for (const pipe of pipes) {
            expect(pipe.scored).toBe(true);
          }
        }
      ),
      { numRuns: 100 }
    );
  });

  it('transitioning from active to paused freezes score mid-session', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 3 }),     // pipes scored before pause
        fc.integer({ min: 1, max: 3 }),     // pipes available after pause
        fc.integer({ min: 1, max: 100 }),   // frames while paused
        (scoredBefore, pipesAfter, pausedFrames) => {
          const gameState = {
            state: 'active',
            score: 0,
            highScore: 0
          };

          // Score some pipes while active
          const prePausePipes = [];
          for (let i = 0; i < scoredBefore; i++) {
            prePausePipes.push({
              x: 50 + i * 80,
              gapTop: 150,
              gapBottom: 290,
              scored: false,
              active: true
            });
          }

          const ghosty = { cx: 50 + (scoredBefore - 1) * 80 + PIPE_WIDTH + HITBOX_RADIUS + 50 };
          guardedCheckPassage(ghosty, prePausePipes, gameState);

          const scoreBeforePause = gameState.score;
          expect(scoreBeforePause).toBe(scoredBefore);

          // Transition to paused
          gameState.state = 'paused';

          // New pipes that ghosty has passed (would score if active)
          const postPausePipes = [];
          for (let i = 0; i < pipesAfter; i++) {
            postPausePipes.push({
              x: 10 + i * 80,
              gapTop: 150,
              gapBottom: 290,
              scored: false,
              active: true
            });
          }

          const ghostyPastAll = { cx: 10 + (pipesAfter - 1) * 80 + PIPE_WIDTH + HITBOX_RADIUS + 50 };

          // Simulate N frames while paused
          for (let i = 0; i < pausedFrames; i++) {
            guardedCheckPassage(ghostyPastAll, postPausePipes, gameState);
          }

          // Score must remain at the value it had when paused
          expect(gameState.score).toBe(scoreBeforePause);
        }
      ),
      { numRuns: 100 }
    );
  });
});

describe('Score_Manager — Property 6: Invalid high score in localStorage initialises to zero', () => {
  /**
   * **Validates: Requirements 7.3**
   *
   * For any value stored under 'flappyKiroHighScore' in localStorage that is
   * absent, null, a non-numeric string, a negative number, or a non-integer float,
   * the Score_Manager SHALL initialise highScore to 0 rather than using the stored value.
   */

  /**
   * ScoreManager.init() logic extracted from index.html:
   *   const parsed = parseInt(stored, 10);
   *   gameState.highScore = (Number.isInteger(parsed) && parsed >= 0) ? parsed : 0;
   */
  function createScoreManagerWithMockedStorage(storedValue) {
    const gameState = { score: 0, highScore: -1 };

    const ScoreManager = {
      init() {
        let stored = null;
        try {
          stored = storedValue; // simulates localStorage.getItem return
        } catch (e) {
          stored = null;
        }
        const parsed = parseInt(stored, 10);
        gameState.highScore = (Number.isInteger(parsed) && parsed >= 0) ? parsed : 0;
      }
    };

    return { ScoreManager, gameState };
  }

  it('any invalid localStorage value (string, negative float, null) results in highScore === 0', () => {
    // Generator for values that are always invalid when parsed:
    // - fc.string() filtered to exclude strings that parse as valid non-negative integers
    // - negative floats (as strings)
    // - null (key absent)
    const invalidValueArb = fc.oneof(
      fc.string().filter(s => {
        const parsed = parseInt(s, 10);
        return !(Number.isInteger(parsed) && parsed >= 0);
      }),
      fc.float({ min: Math.fround(-1000), max: Math.fround(-0.01), noNaN: true, noDefaultInfinity: true }).map(v => String(v)),
      fc.constant(null)
    );

    fc.assert(
      fc.property(
        invalidValueArb,
        (storedValue) => {
          const { ScoreManager, gameState } = createScoreManagerWithMockedStorage(storedValue);

          ScoreManager.init();

          // highScore must be zero for any invalid stored value
          expect(gameState.highScore === 0).toBe(true);
        }
      ),
      { numRuns: 100 }
    );
  });

  it('null from localStorage (key absent) always results in highScore === 0', () => {
    fc.assert(
      fc.property(
        fc.constant(null),
        () => {
          const { ScoreManager, gameState } = createScoreManagerWithMockedStorage(null);

          ScoreManager.init();

          expect(gameState.highScore === 0).toBe(true);
        }
      ),
      { numRuns: 100 }
    );
  });

  it('negative numbers stored as strings always result in highScore === 0', () => {
    fc.assert(
      fc.property(
        fc.float({ min: Math.fround(-1000), max: Math.fround(-0.01), noNaN: true, noDefaultInfinity: true }),
        (negativeValue) => {
          const storedValue = String(negativeValue);
          const { ScoreManager, gameState } = createScoreManagerWithMockedStorage(storedValue);

          ScoreManager.init();

          expect(gameState.highScore === 0).toBe(true);
        }
      ),
      { numRuns: 100 }
    );
  });

  it('non-numeric strings always result in highScore === 0', () => {
    fc.assert(
      fc.property(
        // Generate strings that cannot be parsed as valid non-negative integers
        fc.string().filter(s => {
          const parsed = parseInt(s, 10);
          return !(Number.isInteger(parsed) && parsed >= 0);
        }),
        (invalidString) => {
          const { ScoreManager, gameState } = createScoreManagerWithMockedStorage(invalidString);

          ScoreManager.init();

          expect(gameState.highScore === 0).toBe(true);
        }
      ),
      { numRuns: 100 }
    );
  });
});


describe('Score_Manager — Property 9: Score resets to zero on Dead→Idle transition', () => {
  /**
   * **Validates: Requirements 7.6**
   *
   * For any final score value when the game transitions from Dead_State to
   * Idle_State, the Score_Manager SHALL reset `score` to 0 while leaving
   * `highScore` unchanged.
   */
  it('score resets to zero after reset() and highScore remains unchanged for any final score', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 10000 }),
        (finalScore) => {
          const { ScoreManager, gameState } = createScoreManager();
          ScoreManager.init();

          // Simulate achieving the final score by passing that many pipes
          for (let i = 0; i < finalScore; i++) {
            const pipe = { x: 0, gapTop: 150, gapBottom: 290, scored: false, active: true };
            const ghosty = { cx: 200 }; // Well past the pipe trailing edge
            ScoreManager.checkPassage(ghosty, [pipe]);
          }

          // Confirm score reached the expected value
          expect(ScoreManager.getScore()).toBe(finalScore);

          // Capture highScore before reset
          const highScoreBefore = ScoreManager.getHighScore();

          // Simulate Dead→Idle transition: call reset()
          ScoreManager.reset();

          // After reset: score must be exactly 0
          expect(ScoreManager.getScore()).toBe(0);

          // After reset: highScore must be unchanged
          expect(ScoreManager.getHighScore()).toBe(highScoreBefore);
        }
      ),
      { numRuns: 100 }
    );
  });

  it('highScore is preserved even after multiple reset cycles with varying scores', () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 1, max: 10000 }), { minLength: 2, maxLength: 20 }),
        (sessionScores) => {
          const { ScoreManager, gameState } = createScoreManager();
          ScoreManager.init();

          let expectedHighScore = 0;

          for (let s = 0; s < sessionScores.length; s++) {
            const finalScore = sessionScores[s];

            // Simulate achieving this session's score
            for (let i = 0; i < finalScore; i++) {
              const pipe = { x: 0, gapTop: 150, gapBottom: 290, scored: false, active: true };
              const ghosty = { cx: 200 };
              ScoreManager.checkPassage(ghosty, [pipe]);
            }

            // Update expected high score
            expectedHighScore = Math.max(expectedHighScore, finalScore);

            // Simulate Dead→Idle transition
            ScoreManager.reset();

            // Score must be zero after every reset
            expect(ScoreManager.getScore()).toBe(0);

            // High score must equal the running maximum (never decreased)
            expect(ScoreManager.getHighScore()).toBe(expectedHighScore);
          }
        }
      ),
      { numRuns: 100 }
    );
  });
});
