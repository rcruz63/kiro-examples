# Implementation Plan: Flappy Kiro

## Overview

Implement Flappy Kiro as a single `index.html` file using HTML5 Canvas and vanilla JavaScript. The implementation follows the seven-subsystem architecture defined in the design: Asset_Loader, Input_Handler, Physics_Engine, Collision_Detector, Score_Manager, Renderer, and Game_Loop. All tasks build incrementally toward a wired, playable game.

## Tasks

- [ ] 1. Scaffold the HTML file with canvas, config loading, and object pools
  - Create `index.html` with the full HTML boilerplate: `<canvas width="480" height="640">`, CSS viewport scaling (`max-width: 100vw; max-height: 100vh; object-fit: contain;`), and a `<noscript>` fallback message
  - At startup, fetch `game-config.json` and flatten all nested sections into a single `CONFIG` object using `Object.assign(CONFIG, json.canvas, json.physics, json.pipes, json.collision, json.vfx, json.audio, json.gameLoop)`; derive `CONFIG.FRAME_DURATION = 1000 / CONFIG.targetFps`
  - Declare the `GameState` object with all fields from the design data model: `state`, `ghosty`, `pipes`, `framesSinceLastSpawn`, `scrollSpeed`, `score`, `highScore`, `clouds`, `particles`, `scoreIndicators`, `shakeFrames`, `shakeX`, `shakeY`, `deathAnimFrames`, `flashFrames`, `audioUnlocked`, `frameCount`
  - Pre-allocate the three object pools: `pipePool` (8 slots), `particlePool` (24 slots), `indicatorPool` (6 slots); also pre-declare `renderX`, `renderY`, `shakeOffsetX`, `shakeOffsetY` loop variables
  - Add a `resize` event listener that recalculates `canvas.style.width`/`canvas.style.height` to maintain the 480×640 aspect ratio within the viewport
  - Do not start the game loop or Asset_Loader until `game-config.json` has been parsed successfully
  - _Requirements: 10.1, 10.3, 10.4_

- [ ] 2. Implement Asset_Loader
  - [ ] 2.1 Write the `AssetLoader.load()` function
    - Use `Promise.allSettled()` to fetch all six assets concurrently: `assets/ghosty-sheet.png` (224×32 spritesheet, HTMLImageElement), `assets/ghosty.png` (fallback single frame, HTMLImageElement), `assets/jump.wav`, `assets/game_over.wav`, `assets/score.wav` (AudioBuffer via Web Audio API), and `assets/music.mp3` (HTMLAudioElement for looping background music)
    - On fulfilled: store asset in the `AssetMap` object under keys `ghostySheet`, `ghostyImage`, `jumpSound`, `gameOverSound`, `scoreSound`, `music`
    - On rejected: call `console.error('Asset load failed: <path> — <reason>')` and store `null` in `AssetMap`
    - Resolve the outer promise only after `allSettled` completes, then transition to `Idle_State`
    - _Requirements: 1.1, 1.2, 1.3_

  - [ ]* 2.2 Write property test for null asset handling (Property 16)
    - **Property 16: Asset failures never cause runtime exceptions**
    - **Validates: Requirements 1.2, 1.3**
    - Generate arbitrary combinations of `null` values in `AssetMap`; assert that calling `Renderer.draw()` and audio play methods with any null-containing `AssetMap` throws no JavaScript exception

- [ ] 3. Implement Physics_Engine
  - [ ] 3.1 Write the `PhysicsEngine.update(ghosty, dt)` pure function
    - `dt` is delta time in seconds (`CONFIG.FRAME_DURATION / 1000`, i.e. ~0.01667s at 60 FPS)
    - Apply gravity: `vy += CONFIG.gravity * dt` (800 px/s²)
    - Clamp terminal velocity: `vy = Math.min(vy, CONFIG.terminalVelocity)` (600 px/s)
    - Save previous position: `prevY = y`
    - Advance position: `y += vy * dt`
    - Apply nose-down rotation: if `vy > 0`, increment `rotation` by `CONFIG.rotationSpeed * dt` (180 deg/s), clamped to `CONFIG.rotationDownMax` (90°)
    - Clamp ceiling: if `y - CONFIG.hitboxRadius < 0`, set `y = CONFIG.hitboxRadius`, set `vy = 0`
    - Return the updated ghosty state
    - _Requirements: 3.1, 3.2, 3.3, 3.6, 3.7, 3.9_

  - [ ]* 3.2 Write property test for Euler integration (Property 1)
    - **Property 1: Euler integration accumulates gravity correctly**
    - **Validates: Requirements 3.1, 3.2**
    - Generate `fc.float()` initial vy and `fc.integer({min:1,max:200})` frames; for each frame compute `vy += CONFIG.gravity * dt; y += vy * dt`; assert final position equals initial position plus sum of all per-frame displacements (subject to terminal velocity clamping)

  - [ ]* 3.3 Write property test for terminal velocity (Property 2)
    - **Property 2: Terminal velocity is always enforced**
    - **Validates: Requirements 3.3**
    - Generate `fc.integer({min:1,max:1000})` frames of free-fall from any starting vy; assert `vy <= CONFIG.terminalVelocity` (600 px/s) after every frame

  - [ ] 3.4 Implement flap input application in Physics_Engine
    - Add `PhysicsEngine.applyFlap(ghosty)` that sets `vy = CONFIG.flapVelocity` (−300 px/s) and `rotation = CONFIG.rotationUp` (−25°), overriding any current values
    - _Requirements: 3.4, 3.5_

  - [ ]* 3.5 Write property test for flap override (Property 3)
    - **Property 3: Flap overrides velocity and sets nose-up rotation**
    - **Validates: Requirements 3.4, 3.5**
    - Generate `fc.float()` prior vy and `fc.float()` prior rotation; assert after `applyFlap`, `vy === CONFIG.flapVelocity` and `rotation === CONFIG.rotationUp`

  - [ ]* 3.6 Write property test for nose-down rotation cap (Property 4)
    - **Property 4: Nose-down rotation accumulates and is capped**
    - **Validates: Requirements 3.6**
    - Generate `fc.float({min:-90,max:89})` initial rotation and `fc.integer({min:1,max:200})` falling frames; assert `rotation <= CONFIG.rotationDownMax` (90°) always

- [ ] 4. Implement Collision_Detector
  - [ ] 4.1 Write `CollisionDetector.checkPipes(ghosty, pipes)` and `CollisionDetector.checkBounds(ghosty)`
    - Implement `circleHitsRect(cx, cy, r, rect)` helper using nearest-point clamping: `nearestX = clamp(cx, rect.x, rect.x+rect.w)`, `nearestY = clamp(cy, rect.y, rect.y+rect.h)`, return `dx*dx + dy*dy < r*r`
    - In `checkPipes`, construct `topPipeRect` and `bottomPipeRect` for each active pipe and run `circleHitsRect` on both using `r = CONFIG.hitboxRadius` (12px); return `true` on first hit
    - In `checkBounds`, compute `topEdge = cy - CONFIG.hitboxRadius` and `bottomEdge = cy + CONFIG.hitboxRadius`; return `'ceiling'` if topEdge < 0, `'floor'` if bottomEdge > `CONFIG.height - CONFIG.scoreBarHeight`, else `null`
    - _Requirements: 6.1, 6.2, 6.3, 6.4_

  - [ ]* 4.2 Write property test for AABB vs circle geometry (Property 14)
    - **Property 14: AABB vs circle collision is geometrically correct**
    - **Validates: Requirements 6.1, 6.2**
    - Generate random Ghosty centre positions and pipe rect dimensions; assert `circleHitsRect` result matches the exact formula `dx² + dy² < r²` computed independently

  - [ ] 4.3 Integrate invincibility window into Game_Loop collision dispatch
    - On transition to `Active_State`, set `ghosty.invincibilityFrames = Math.round(CONFIG.invincibilityDuration / (CONFIG.FRAME_DURATION / 1000))` (converts 1.5s to ~90 frames at 60 FPS)
    - In the per-frame update sequence, if `ghosty.invincibilityFrames > 0`, decrement the counter and skip `checkBounds`/`checkPipes`; otherwise run detection and transition to `dead` on any collision
    - _Requirements: 6.5, 6.7_

  - [ ]* 4.4 Write property test for invincibility suppression (Property 15)
    - **Property 15: Invincibility window suppresses all collision-to-death transitions**
    - **Validates: Requirements 6.5, 6.7**
    - Generate random collision scenarios with `invincibilityFrames > 0`; assert game state never transitions to `dead`

- [ ] 5. Implement Score_Manager
  - [ ] 5.1 Write Score_Manager with localStorage persistence
    - Implement `ScoreManager.init()`: read `localStorage.getItem('flappyKiroHighScore')` in a `try/catch`; validate with `Number.isInteger(v) && v >= 0`; if invalid/absent, set `highScore = 0`
    - Implement `ScoreManager.checkPassage(ghosty, pipes)`: for each active pipe where `!pipe.scored` and `ghosty.x > pipe.x + CONFIG.PIPE_WIDTH`, increment `score`, set `pipe.scored = true`; if `score > highScore`, update `highScore` and call `localStorage.setItem('flappyKiroHighScore', highScore)` in a `try/catch`
    - Implement `ScoreManager.reset()`: set `score = 0` (leave `highScore` unchanged)
    - Implement `ScoreManager.getScore()` and `ScoreManager.getHighScore()` accessors
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6_

  - [ ]* 5.2 Write property test for invalid high score initialisation (Property 6)
    - **Property 6: Invalid high score in localStorage initialises to zero**
    - **Validates: Requirements 7.3**
    - Generate `fc.oneof(fc.string(), fc.float({min:-1000,max:-0.01}), fc.constant(null))`; mock `localStorage.getItem` to return each; assert `highScore === 0`

  - [ ]* 5.3 Write property test for score increment idempotency (Property 7)
    - **Property 7: Score increment is idempotent per pipe**
    - **Validates: Requirements 7.1**
    - Simulate Ghosty remaining past a pipe's trailing edge for N consecutive frames; assert score increments exactly once per pipe

  - [ ]* 5.4 Write property test for high score non-decreasing (Property 8)
    - **Property 8: High score is non-decreasing across sessions**
    - **Validates: Requirements 7.2**
    - Generate an arbitrary sequence of session final scores; assert persisted `highScore` after each session equals the running maximum

  - [ ]* 5.5 Write property test for score reset on Dead→Idle (Property 9)
    - **Property 9: Score resets to zero on Dead→Idle transition**
    - **Validates: Requirements 7.6**
    - Generate `fc.integer({min:1,max:10000})` as final score; call `ScoreManager.reset()`; assert `score === 0` and `highScore` is unchanged

  - [ ]* 5.6 Write property test for score frozen in pause (Property 10)
    - **Property 10: Score is frozen during Paused_State**
    - **Validates: Requirements 7.7**
    - Simulate N frames of `checkPassage` calls while `state === 'paused'`; assert score value at end equals score value at start

- [ ] 6. Checkpoint — Core logic complete
  - Ensure all property tests pass; verify `PhysicsEngine`, `CollisionDetector`, and `ScoreManager` are exercised by the test suite with no failures. Ask the user if any questions arise before proceeding to rendering.

- [ ] 7. Implement Renderer
  - [ ] 7.1 Write the layered `Renderer.draw(ctx, gameState, assets, alpha)` function
    - Apply screen shake translation with `ctx.save()` / `ctx.translate(shakeOffsetX, shakeOffsetY)` / `ctx.restore()` wrapping the entire draw pass
    - Draw in order: (1) background fill `#87CEEB`; (2) clouds with per-cloud `globalAlpha` and horizontal scroll; (3) pipe pairs as `#4CAF50` filled rectangles; (4) ghost trail particles as semi-transparent white filled arcs; (5) Ghosty — select frame from `assets.ghostySheet` based on animation state (idle frames 0–2, flap frames 3–4, death frames 5–6); use `assets.ghostyImage` as fallback, then white circle radius 16px if both null; draw at interpolated position `renderY = prevY + (currY - prevY) * alpha` with `ctx.save()`/`rotate()`/`ctx.restore()`; (6) "+1" score indicators as yellow `fillText`; (7) score bar strip at bottom with monospace font ≥18px; (8) overlay (start screen, pause screen, or game over screen) if applicable
    - While invincible (`invincibilityFrames > 0`), render Ghosty at 50% opacity (`globalAlpha = 0.5`)
    - During death flash (`flashFrames > 0`), use spritesheet frame 5 (white/startled); during tumble (`deathAnimFrames > 0`), use frame 6
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 3.8, 6.6, 6.8_

  - [ ]* 7.2 Write property test for sub-frame interpolation (Property 5)
    - **Property 5: Sub-frame interpolation is a correct linear interpolation**
    - **Validates: Requirements 3.8**
    - Generate `fc.float()` prevY, `fc.float()` currY, `fc.float({min:0,max:1})` alpha; assert `renderY === prevY + (currY - prevY) * alpha`

  - [ ] 7.3 Implement parallax cloud rendering and scrolling
    - Initialise 8 cloud objects at startup with random positions, sizes, and opacities in [0.3, 0.8]; derive `speed = opacity * 2`
    - In the Game_Loop update step, move each cloud left by `cloud.speed` per frame; wrap to right edge when `cloud.x + cloud.width < 0`
    - In the Renderer, draw each cloud as a semi-transparent rounded rectangle or ellipse using `cloud.opacity`
    - _Requirements: 2.4, 2.7_

  - [ ]* 7.4 Write property test for cloud scroll speed proportional to opacity (Property 13)
    - **Property 13: Cloud scroll speed is proportional to opacity**
    - **Validates: Requirements 2.4, 2.7**
    - Generate `fc.float({min:0.3,max:0.8})` as opacity; assert `cloud.speed === opacity * 2`

  - [ ] 7.5 Implement screen shake VFX with linear decay
    - On collision, set `gameState.shakeFrames = Math.round(CONFIG.shakeDuration / (CONFIG.FRAME_DURATION / 1000))` (~12 frames at 60 FPS)
    - Each frame while `shakeFrames > 0`: compute magnitude with linear decay `mag = CONFIG.shakeMagnitude * (shakeFrames / totalShakeFrames)`; set `shakeOffsetX = (Math.random() * 2 - 1) * mag`, `shakeOffsetY = (Math.random() * 2 - 1) * mag`; decrement `shakeFrames`; when `shakeFrames === 0`, reset offsets to 0
    - _Requirements: 9.8_

  - [ ] 7.6 Implement particle trail system (ghost trail + score indicators)
    - Each frame in Active_State, acquire a particle from `particlePool`, set position to Ghosty's current `(x, y)`, `radius` random in [3, 5], `life = CONFIG.PARTICLE_LIFE`, `vy = -0.5` (upward drift)
    - Each frame, decrement `life` for all active particles; set `active = false` when `life <= 0`; draw as white filled arc with `globalAlpha = life / CONFIG.PARTICLE_LIFE`
    - On score increment, acquire a score indicator from `indicatorPool`, set position to Ghosty's `(x, y)`, `life = CONFIG.SCORE_INDICATOR_LIFE`; each frame move up by 2px and decrement life; draw as yellow `fillText('+1')` with `globalAlpha = life / CONFIG.SCORE_INDICATOR_LIFE`
    - _Requirements: 9.9, 9.10_

  - [ ]* 7.7 Write property test for particle lifetime decrement (Property 17)
    - **Property 17: Particle lifetime decrements correctly each frame**
    - **Validates: Requirements 9.9**
    - Initialise a pool of particles with random starting `life` values; simulate N frames; assert each particle's `life` decremented by 1 per frame and was deactivated when `life` reached 0

- [ ] 8. Implement Input_Handler and Audio
  - [ ] 8.1 Write `InputHandler.attach(canvas, gameState)` with event listeners
    - Add `keydown` listener on `document`: spacebar → enqueue flap; Escape/P → enqueue pause/resume
    - Add `mousedown` listener on canvas: enqueue flap
    - Add `touchstart` listener on canvas with `e.preventDefault()` to suppress synthetic click: enqueue flap using `e.touches[0]`
    - At the top of each Game_Loop frame, drain the event queue: if `Idle` and flap → transition to `Active`; if `Active` and flap → call `PhysicsEngine.applyFlap`; if `Active` and pause → transition to `Paused`; if `Paused` and resume → transition to `Active`; if `Dead` and flap → reset and transition to `Idle`; ignore all other state/input combinations
    - Set `gameState.audioUnlocked = true` on the first interaction event
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 8.4, 8.5, 8.6_

  - [ ] 8.2 Implement Web Audio playback for sound effects
    - Create `AudioContext` on first user interaction (after `audioUnlocked = true`); call `audioContext.resume()` if suspended
    - Implement `playSound(buffer)`: if buffer is null, return silently; create `BufferSourceNode`, connect to destination, start from 0 (restart on each call for Jump_Sound)
    - Hook up sound triggers: flap → play `jumpSound`; score increment → play `scoreSound`; transition to Dead → play `gameOverSound`
    - _Requirements: 9.1, 9.2, 9.3, 9.7_

  - [ ] 8.3 Implement background music control
    - On transition to `Active_State`: if `assets.music !== null`, set `music.volume = CONFIG.MUSIC_VOLUME`, `music.loop = true`, call `music.play()`
    - On transition to `Paused_State` or `Dead_State`: call `music.pause()` (preserves playback position)
    - On resume from `Paused_State` to `Active_State`: call `music.play()` (resumes from paused position)
    - _Requirements: 9.4, 9.5, 9.6_

- [ ] 9. Implement pipe spawning, scrolling, and Game_Loop
  - [ ] 9.1 Implement pipe spawn and scroll logic
    - Pipe spacing is distance-based: spawn a new pipe when the last pipe's leading edge has moved `CONFIG.spacing` (350px) to the left; track `lastPipeX` and spawn when `lastPipeX <= CONFIG.width - CONFIG.spacing`
    - On spawn: call `acquirePipe()`, set `pipe.x = CONFIG.width`, randomise `gapCentre = random(playableHeight * 0.25, playableHeight * 0.75)`, derive `gapTop` and `gapBottom`, set `pipe.active = true`, update `lastPipeX = CONFIG.width`
    - Each Active frame, move all active pipes left by `scrollSpeed * dt` (px/s × seconds); call `releasePipe(pipe)` when `pipe.x + CONFIG.width < 0`
    - After each score increment that lands on a multiple of `CONFIG.speedMilestone` (5), apply `scrollSpeed = Math.min(scrollSpeed + CONFIG.speedIncrement, CONFIG.maxSpeed)`
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7, 5.8_

  - [ ]* 9.2 Write property test for pipe gap within bounds (Property 11)
    - **Property 11: Pipe gap centre is always within reachable bounds**
    - **Validates: Requirements 5.4**
    - Call the gap randomisation function N times; assert every result has `gapCentre ∈ [playableHeight * 0.25, playableHeight * 0.75]`

  - [ ]* 9.3 Write property test for scroll speed bounded and correct (Property 12)
    - **Property 12: Scroll speed is bounded and increases at correct milestones**
    - **Validates: Requirements 5.5, 5.6**
    - Generate arbitrary score values; assert `scrollSpeed === Math.min(CONFIG.INITIAL_SPEED + Math.floor(score/5) * CONFIG.SPEED_INCREMENT, CONFIG.MAX_SPEED)`

  - [ ] 9.4 Implement the fixed-timestep Game_Loop with `requestAnimationFrame`
    - In `GameLoop.tick(timestamp)`, compute `deltaTime = timestamp - lastTimestamp`; add to accumulator; while `accumulator >= CONFIG.FRAME_DURATION`: call `update()`; subtract `CONFIG.FRAME_DURATION`; after the loop compute `alpha = accumulator / CONFIG.FRAME_DURATION` and call `Renderer.draw(ctx, gameState, assets, alpha)`
    - The `update()` function runs the full per-frame sequence: Input_Handler drain → Physics_Engine update → pipe scroll → VFX update → Collision_Detector → Score_Manager → (state-dependent guards applied throughout)
    - Implement `GameLoop.start()` (calls `requestAnimationFrame(tick)`) and `GameLoop.stop()` (cancels rAF)
    - _Requirements: 2.6, 8.3_

- [ ] 10. Implement Game State Management and Overlays
  - [ ] 10.1 Wire game state transitions and overlay rendering
    - On transition to `Idle_State`: reset all game-world state (`ghosty` position, pipes released, `score = 0`, `scrollSpeed = CONFIG.INITIAL_SPEED`, `frameCount = 0`); hide Game_Over_Screen; show Start_Screen overlay with title "Flappy Kiro", "Best: [highScore]", and "Tap or press Space to start"
    - On transition to `Active_State`: hide all overlays; set `ghosty.invincibilityFrames = CONFIG.INVINCIBILITY_FRAMES`; start background music; resume Game_Loop
    - On transition to `Paused_State`: freeze all game-world updates; show pause overlay "Paused — press Escape or P to resume"; pause music
    - On transition to `Dead_State`: cease game-world updates; play Game_Over_Sound; show Game_Over_Screen with "Score: [score]", "Best: [highScore]", "NEW BEST!" indicator if `score === highScore`, "Tap or press Space to restart"; pause music; trigger death animation sequence and screen shake
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 8.7, 8.8, 8.9_

  - [ ] 10.2 Implement death animation sequence
    - When transitioning to `Dead_State`, set `flashFrames = 3` and `deathAnimFrames = 20`
    - Each VFX update frame: if `flashFrames > 0`, render Ghosty as white and decrement; then while `deathAnimFrames > 0`, increment `rotation` by 15 degrees/frame and decrement; after both counters reach 0, display the Game_Over_Screen overlay
    - _Requirements: 6.6_

- [ ] 11. Checkpoint — Full integration
  - Run all property-based tests and verify they pass. Load `index.html` in a browser, play through a complete session (start → active → score a point → pause → resume → die → restart), confirm no JavaScript console errors. Ask the user if any questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP delivery
- Each task references specific requirements for traceability
- Checkpoints (tasks 6 and 11) validate incremental progress
- Property tests use **fast-check** and require a minimum of 100 iterations per property
- Unit tests and property tests are complementary — property tests cover universal invariants, unit tests cover specific examples and edge cases
- `game-config.json` is the single source of truth for all tuneable values; all CONFIG key names use camelCase matching the JSON (e.g. `CONFIG.gravity`, `CONFIG.hitboxRadius`)
- Physics values are time-based (px/s, px/s²); always multiply by `dt` (seconds) in the game loop
- The `assets/score.wav`, `assets/music.mp3`, and `assets/ghosty-sheet.png` files are not yet present; the Asset_Loader must handle their absence gracefully via `null` in the `AssetMap`
- All game logic runs in a single `<script>` block inside `index.html` — no modules, no build tools

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1"] },
    { "id": 1, "tasks": ["2.1", "3.1", "3.4", "4.1", "5.1"] },
    { "id": 2, "tasks": ["2.2", "3.2", "3.3", "3.5", "3.6", "4.2", "4.3", "5.2", "5.3", "5.4", "5.5", "5.6"] },
    { "id": 3, "tasks": ["4.4", "7.1", "7.3", "7.5", "7.6", "8.2", "8.3", "9.1"] },
    { "id": 4, "tasks": ["7.2", "7.4", "7.7", "8.1", "9.2", "9.3"] },
    { "id": 5, "tasks": ["9.4", "10.1", "10.2"] }
  ]
}
```
