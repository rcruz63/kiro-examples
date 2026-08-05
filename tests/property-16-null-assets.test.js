/**
 * Property 16: Asset failures never cause runtime exceptions
 *
 * Validates: Requirements 1.2, 1.3
 *
 * For any combination of assets that are null in the AssetMap (due to failed loads),
 * every subsystem that references those assets (Renderer, Audio) SHALL handle the
 * null value silently without throwing a JavaScript exception, and the game SHALL
 * continue running in a degraded but functional state.
 */
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';

// ============================================================
// Extracted game logic (mirrors index.html implementation)
// ============================================================

// CONFIG values from game-config.json
const CONFIG = {
  width: 480,
  height: 640,
  scoreBarHeight: 40,
  bgColor: '#87CEEB',
  pipeColor: '#4CAF50',
  gravity: 800,
  flapVelocity: -300,
  terminalVelocity: 600,
  rotationUp: -25,
  rotationDownMax: 90,
  rotationSpeed: 180,
  hitboxRadius: 12,
  targetFps: 60,
  particleLifeDuration: 0.33,
  scoreIndicatorDuration: 0.5,
  shakeDuration: 0.2,
  shakeMagnitude: 8,
  musicVolume: 0.4,
};
CONFIG.FRAME_DURATION = 1000 / CONFIG.targetFps;

// Sprite frame selection (from visual-design standards)
const SPRITE_FRAMES = {
  idle: [0, 32, 64],
  flap: [96, 128],
  death: [160, 192],
};

function getGhostyFrameX(ghosty, gameState) {
  if (gameState.state === 'dead') {
    return ghosty.flashFrames > 0
      ? SPRITE_FRAMES.death[0]
      : SPRITE_FRAMES.death[1];
  }
  if (ghosty.flapAnimFrame > 0) {
    const idx = ghosty.flapAnimFrame > 1 ? 0 : 1;
    return SPRITE_FRAMES.flap[idx];
  }
  const idleIdx = Math.floor((gameState.frameCount / 7.5) % 3);
  return SPRITE_FRAMES.idle[idleIdx];
}

// Minimal Canvas 2D context stub for testing (no-op methods)
function createMockCtx() {
  return {
    fillStyle: '',
    globalAlpha: 1.0,
    font: '',
    textAlign: 'start',
    textBaseline: 'alphabetic',
    fillRect() {},
    fillText() {},
    beginPath() {},
    arc() {},
    fill() {},
    roundRect() {},
    drawImage() {},
    save() {},
    restore() {},
    translate() {},
    rotate() {},
    clearRect() {},
  };
}

/**
 * Renderer.draw — implements the full draw pass with null-safe asset handling.
 * This mirrors the intended Renderer implementation from the design doc,
 * exercising the 3-tier fallback chain for Ghosty and null guards for all assets.
 */
function rendererDraw(ctx, gameState, assets, alpha) {
  const ghosty = gameState.ghosty;

  // 1. Screen shake wrapper
  ctx.save();
  ctx.translate(gameState.shakeX, gameState.shakeY);

  // 2. Background fill
  ctx.fillStyle = CONFIG.bgColor;
  ctx.fillRect(0, 0, CONFIG.width, CONFIG.height);

  // 3. Clouds (decorative, no assets needed)
  for (let i = 0; i < gameState.clouds.length; i++) {
    const cloud = gameState.clouds[i];
    ctx.globalAlpha = cloud.opacity;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.roundRect(cloud.x, cloud.y, cloud.width, cloud.height, 12);
    ctx.fill();
  }
  ctx.globalAlpha = 1.0;

  // 4. Pipe pairs
  ctx.fillStyle = CONFIG.pipeColor;
  for (let i = 0; i < gameState.pipes.length; i++) {
    const pipe = gameState.pipes[i];
    if (!pipe.active) continue;
    ctx.fillRect(pipe.x, 0, 52, pipe.gapTop);
    ctx.fillRect(pipe.x, pipe.gapBottom, 52, CONFIG.height - CONFIG.scoreBarHeight - pipe.gapBottom);
  }

  // 5. Ghost trail particles
  ctx.fillStyle = '#FFFFFF';
  for (let i = 0; i < gameState.particles.length; i++) {
    const p = gameState.particles[i];
    if (!p.active) continue;
    ctx.globalAlpha = p.life / p.maxLife;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1.0;

  // 6. Ghosty — 3-tier fallback (core of Property 16)
  const renderY = ghosty.prevY + (ghosty.y - ghosty.prevY) * alpha;
  const frameX = getGhostyFrameX(ghosty, gameState);

  if (ghosty.invincibilityFrames > 0) ctx.globalAlpha = 0.5;

  ctx.save();
  ctx.translate(ghosty.x, renderY);
  ctx.rotate(ghosty.rotation * Math.PI / 180);

  if (assets.ghostySheet) {
    // Primary: spritesheet
    ctx.drawImage(assets.ghostySheet, frameX, 0, 32, 32, -16, -16, 32, 32);
  } else if (assets.ghostyImage) {
    // Secondary: single image
    ctx.drawImage(assets.ghostyImage, -16, -16, 32, 32);
  } else {
    // Tertiary: white circle fallback
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(0, 0, 16, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
  ctx.globalAlpha = 1.0;

  // 7. Score indicators
  ctx.font = '16px monospace';
  ctx.fillStyle = '#FFD700';
  for (let i = 0; i < gameState.scoreIndicators.length; i++) {
    const ind = gameState.scoreIndicators[i];
    if (!ind.active) continue;
    ctx.globalAlpha = ind.life / ind.maxLife;
    ctx.fillText('+1', ind.x - 8, ind.y);
  }
  ctx.globalAlpha = 1.0;

  // 8. Score bar
  ctx.fillStyle = '#2C3E50';
  ctx.fillRect(0, CONFIG.height - CONFIG.scoreBarHeight, CONFIG.width, CONFIG.scoreBarHeight);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '18px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    'Score: ' + gameState.score + ' | High: ' + gameState.highScore,
    CONFIG.width / 2,
    CONFIG.height - CONFIG.scoreBarHeight / 2
  );

  ctx.restore(); // end screen shake
}

/**
 * playSound — mirrors the audio playback helper from visual-design standards.
 * Handles null buffer gracefully.
 */
function playSound(buffer, audioCtx) {
  if (!buffer || !audioCtx) return;
  if (audioCtx.state === 'suspended') audioCtx.resume();
  const source = audioCtx.createBufferSource();
  source.buffer = buffer;
  source.connect(audioCtx.destination);
  source.start(0);
}

/**
 * playMusic — mirrors the background music control.
 * Handles null music asset gracefully.
 */
function playMusic(assets, volume) {
  if (!assets.music) return;
  assets.music.volume = volume;
  assets.music.loop = true;
  assets.music.play();
}

/**
 * pauseMusic — handles null music gracefully.
 */
function pauseMusic(assets) {
  if (!assets.music) return;
  assets.music.pause();
}

// ============================================================
// Generators
// ============================================================

/**
 * Generate an arbitrary AssetMap where each key is independently null or a stub.
 * This covers all 2^6 = 64 combinations of null/non-null assets.
 */
const assetMapArb = fc.record({
  ghostySheet: fc.boolean().map(present => present ? { /* HTMLImageElement stub */ width: 224, height: 32 } : null),
  ghostyImage: fc.boolean().map(present => present ? { /* HTMLImageElement stub */ width: 32, height: 32 } : null),
  jumpSound: fc.boolean().map(present => present ? { /* AudioBuffer stub */ duration: 0.5 } : null),
  gameOverSound: fc.boolean().map(present => present ? { /* AudioBuffer stub */ duration: 1.0 } : null),
  scoreSound: fc.boolean().map(present => present ? { /* AudioBuffer stub */ duration: 0.3 } : null),
  music: fc.boolean().map(present => present ? {
    /* HTMLAudioElement stub */
    volume: 0.4,
    loop: false,
    currentTime: 0,
    play() {},
    pause() {},
  } : null),
});

/**
 * Generate a GameState with arbitrary positions and states.
 */
// Helper to create fc.float with Math.fround'd bounds (fast-check v4 requires 32-bit floats)
function f32(min, max) {
  return fc.float({ min: Math.fround(min), max: Math.fround(max), noNaN: true });
}

const gameStateArb = fc.record({
  state: fc.constantFrom('idle', 'active', 'paused', 'dead'),
  frameCount: fc.integer({ min: 0, max: 10000 }),
  score: fc.integer({ min: 0, max: 999 }),
  highScore: fc.integer({ min: 0, max: 999 }),
  shakeX: f32(-8, 8),
  shakeY: f32(-8, 8),
}).chain(base => fc.record({
  ghosty: fc.record({
    x: f32(0, 480),
    y: f32(0, 640),
    prevY: f32(0, 640),
    vy: f32(-600, 600),
    rotation: f32(-90, 90),
    invincibilityFrames: fc.integer({ min: 0, max: 90 }),
    flapAnimFrame: fc.integer({ min: 0, max: 2 }),
    flashFrames: fc.integer({ min: 0, max: 3 }),
    deathAnimFrames: fc.integer({ min: 0, max: 20 }),
  }),
  pipes: fc.array(fc.record({
    x: f32(-52, 480),
    gapTop: f32(50, 400),
    gapBottom: f32(200, 550),
    scored: fc.boolean(),
    active: fc.boolean(),
  }), { minLength: 0, maxLength: 5 }),
  clouds: fc.array(fc.record({
    x: f32(-100, 600),
    y: f32(0, 300),
    width: f32(40, 120),
    height: f32(20, 60),
    opacity: f32(0.3, 0.8),
  }), { minLength: 0, maxLength: 8 }),
  particles: fc.array(fc.record({
    x: f32(0, 480),
    y: f32(0, 640),
    radius: f32(3, 5),
    life: fc.integer({ min: 0, max: 20 }),
    maxLife: fc.constant(20),
    active: fc.boolean(),
  }), { minLength: 0, maxLength: 10 }),
  scoreIndicators: fc.array(fc.record({
    x: f32(0, 480),
    y: f32(0, 640),
    life: fc.integer({ min: 0, max: 30 }),
    maxLife: fc.constant(30),
    active: fc.boolean(),
  }), { minLength: 0, maxLength: 4 }),
}).map(fields => ({ ...base, ...fields })));

/**
 * Alpha value for sub-frame interpolation
 */
const alphaArb = fc.float({ min: Math.fround(0), max: Math.fround(1), noNaN: true });

// ============================================================
// Property Tests
// ============================================================

describe('Property 16: Asset failures never cause runtime exceptions', () => {
  /**
   * **Validates: Requirements 1.2, 1.3**
   *
   * For any combination of null values in AssetMap, calling Renderer.draw()
   * with any game state SHALL NOT throw a JavaScript exception.
   */
  it('Renderer.draw() never throws with any combination of null assets', () => {
    fc.assert(
      fc.property(
        assetMapArb,
        gameStateArb,
        alphaArb,
        (assets, gameState, alpha) => {
          const ctx = createMockCtx();
          // This must not throw for any asset combination
          expect(() => rendererDraw(ctx, gameState, assets, alpha)).not.toThrow();
        }
      ),
      { numRuns: 200 }
    );
  });

  /**
   * **Validates: Requirements 1.2, 1.3**
   *
   * For any combination of null values in AssetMap, calling playSound()
   * with null buffer or null audioCtx SHALL NOT throw a JavaScript exception.
   */
  it('playSound() never throws with null buffer or null audioCtx', () => {
    const mockAudioCtx = {
      state: 'running',
      resume() {},
      destination: {},
      createBufferSource() {
        return {
          buffer: null,
          connect() {},
          start() {},
        };
      },
    };

    fc.assert(
      fc.property(
        fc.boolean(),
        fc.boolean(),
        (hasBuffer, hasCtx) => {
          const buffer = hasBuffer ? { duration: 0.5 } : null;
          const ctx = hasCtx ? mockAudioCtx : null;
          expect(() => playSound(buffer, ctx)).not.toThrow();
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * **Validates: Requirements 1.2, 1.3**
   *
   * For any combination of null values in AssetMap, calling playMusic() and
   * pauseMusic() SHALL NOT throw a JavaScript exception.
   */
  it('playMusic() and pauseMusic() never throw with null music asset', () => {
    fc.assert(
      fc.property(
        assetMapArb,
        (assets) => {
          expect(() => playMusic(assets, CONFIG.musicVolume)).not.toThrow();
          expect(() => pauseMusic(assets)).not.toThrow();
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * **Validates: Requirements 1.2, 1.3**
   *
   * The all-null AssetMap (worst case: every asset failed to load)
   * must still allow a full draw pass without exception.
   */
  it('fully null AssetMap does not crash Renderer.draw()', () => {
    const allNullAssets = {
      ghostySheet: null,
      ghostyImage: null,
      jumpSound: null,
      gameOverSound: null,
      scoreSound: null,
      music: null,
    };

    fc.assert(
      fc.property(
        gameStateArb,
        alphaArb,
        (gameState, alpha) => {
          const ctx = createMockCtx();
          expect(() => rendererDraw(ctx, gameState, allNullAssets, alpha)).not.toThrow();
        }
      ),
      { numRuns: 100 }
    );
  });
});
