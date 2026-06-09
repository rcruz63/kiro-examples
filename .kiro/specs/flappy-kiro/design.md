# Design Document: Flappy Kiro

## Overview

Flappy Kiro is a retro endless-scroller delivered as a **single `index.html`** file. The player steers a ghost character (Ghosty) through moving pipe gaps by tapping, clicking, or pressing Space to flap. The experience is self-contained — no build step, no network dependencies, no frameworks.

### Key Design Goals

| Goal | Approach |
|---|---|
| Zero dependencies | Vanilla JS, HTML5 Canvas, single file |
| Responsive layout | CSS + Canvas scaling with fixed 480×640 logical resolution |
| Smooth gameplay | `requestAnimationFrame` loop with sub-frame interpolation |
| Graceful degradation | Asset fallbacks; audio skipped silently if unavailable |
| Persistence | `localStorage` for high score |

### Technology Choices

- **Rendering**: HTML5 Canvas 2D API — straightforward, no external library needed for a 2D pixel game of this scope.
- **Physics**: Custom Euler integrator — sufficient accuracy for a single-body system with simple gravity and impulse mechanics.
- **Audio**: Web Audio API with `<audio>` element fallback — enables low-latency sound replay on flap without the restrictions of `autoplay` policies (user-gesture requirement handled explicitly).
- **State Machine**: Plain JS object with transition guards — keeps game logic explicit and easy to reason about.

---

## Configuration

All tuneable numerical values are stored in `game-config.json` at the project root and loaded at startup. Inside the game script, the parsed JSON is merged into a `CONFIG` object that every subsystem reads. No magic numbers appear anywhere else in the codebase.

### game-config.json

```json
{
  "canvas":    { "width": 480, "height": 640, "scoreBarHeight": 40,
                 "bgColor": "#87CEEB", "pipeColor": "#4CAF50" },
  "physics":   { "gravity": 800, "flapVelocity": -300, "terminalVelocity": 600,
                 "rotationUp": -25, "rotationDownMax": 90, "rotationSpeed": 180 },
  "pipes":     { "width": 52, "gapSize": 140, "spacing": 350,
                 "initialSpeed": 120, "speedIncrement": 15, "maxSpeed": 300,
                 "speedMilestone": 5 },
  "collision": { "hitboxRadius": 10, "invincibilityDuration": 1.5 },
  "vfx":       { "particleLifeDuration": 0.33, "scoreIndicatorDuration": 0.5,
                 "shakeDuration": 0.2, "shakeMagnitude": 8 },
  "audio":     { "musicVolume": 0.4 },
  "gameLoop":  { "targetFps": 60 }
}
```

### Loading and flattening into CONFIG

```javascript
const CONFIG = {};   // populated at startup

async function loadConfig() {
  const res  = await fetch('game-config.json');
  const json = await res.json();
  // Flatten nested sections into a single CONFIG namespace
  Object.assign(CONFIG, json.canvas, json.physics, json.pipes,
                        json.collision, json.vfx, json.audio, json.gameLoop);
  // Derive computed values
  CONFIG.FRAME_DURATION = 1000 / CONFIG.targetFps;  // ms per logical frame
}
```

### Time-based physics

All physics values use **real-time units** (px/s, px/s²) rather than per-frame units. The game loop passes `dt` (delta time in seconds) to every subsystem:

```javascript
// Per logical frame inside the fixed-timestep accumulator:
const dt = CONFIG.FRAME_DURATION / 1000;  // seconds (1/60 ≈ 0.01667)

// Physics_Engine:
vy  += CONFIG.gravity * dt;                        // px/s
vy   = Math.min(vy, CONFIG.terminalVelocity);      // cap at 600 px/s
y   += vy * dt;                                    // px

// On flap:
vy   = CONFIG.flapVelocity;                        // −300 px/s

// Rotation while falling:
rotation += CONFIG.rotationSpeed * dt;             // degrees/s → degrees/frame
rotation  = Math.min(rotation, CONFIG.rotationDownMax);

// Pipe scroll:
pipe.x -= CONFIG.initialSpeed * dt;               // px/s → px/frame
```

This means the game behaves identically at any frame rate — a 30 FPS device and a 120 FPS device produce the same trajectory.

### Why a separate JSON file

- **Edit without touching code** — tweak gravity or gap size in the JSON and reload; no script changes needed.
- **Swappable difficulty profiles** — a `game-config-hard.json` can be loaded instead with one URL change.
- **Time-based units are frame-rate independent** — 800 px/s² feels the same at 30 FPS or 120 FPS; frame-based values do not.

---

## Architecture

The game is organized into seven cooperating subsystems that communicate through a shared `GameState` object. The `Game_Loop` acts as the orchestrator, calling each subsystem in sequence on every frame.

```mermaid
flowchart TD
    GL[Game_Loop\nrequestAnimationFrame]
    AL[Asset_Loader]
    IH[Input_Handler]
    PE[Physics_Engine]
    CD[Collision_Detector]
    SM[Score_Manager]
    RN[Renderer]
    GS[(GameState)]

    AL -->|assets ready| GL
    IH -->|flap / pause events| GS
    GL -->|read + write| GS
    PE -->|update position/velocity| GS
    CD -->|collision events| GS
    SM -->|score updates| GS
    RN -->|reads| GS
    GL --> PE
    GL --> CD
    GL --> SM
    GL --> RN
```

### Execution Order Per Frame

Each `requestAnimationFrame` tick executes in this fixed order:

1. **Input_Handler** — drain queued events, apply state transitions (Idle→Active, Active→Paused, Dead→Idle)
2. **Physics_Engine** — update Ghosty velocity & position (skipped when Paused or Dead)
3. **Pipe scroll** — move all Pipe_Pairs left, spawn new ones at interval, remove off-screen ones (skipped when not Active)
4. **Particle / VFX update** — advance particle lifetimes, screen shake counter (always runs to allow death animations)
5. **Collision_Detector** — AABB vs circle test, boundary checks (skipped when not Active or in invincibility window)
6. **Score_Manager** — check pipe passage, update score, persist high score (skipped when not Active)
7. **Renderer** — clear canvas, draw everything in layered order

### Game State Machine

```mermaid
stateDiagram-v2
    [*] --> Idle : page load (assets ready)
    Idle --> Active : flap input
    Active --> Paused : Esc / P key
    Active --> Dead : collision detected
    Paused --> Active : Esc / P key
    Dead --> Idle : flap input
```

Transitions are guarded — only valid transitions fire; invalid input in wrong states is silently ignored.

---

## Components and Interfaces

### Asset_Loader

Responsible for preloading all assets before the game starts.

```
AssetLoader
  .load() → Promise<AssetMap>
  
AssetMap {
  ghostySheet: HTMLImageElement | null   // 224×32 spritesheet (7 frames)
  ghostyImage: HTMLImageElement | null   // fallback single-frame sprite
  jumpSound:   AudioBuffer | null
  scoreSound:  AudioBuffer | null
  gameOverSound: AudioBuffer | null
  music:       HTMLAudioElement | null
}
```

**Strategy**: Uses `Promise.allSettled()` so a single failed fetch never blocks the rest. Each failed asset is logged to `console.error` with its path and reason, then stored as `null` in the `AssetMap`. All subsystems check for `null` before use. The Renderer uses `ghostySheet` if available, falls back to `ghostyImage`, then falls back to a white circle.

### Physics_Engine

Pure function — takes current state and `dt` (delta time in seconds), returns next state. No side effects.

```
PhysicsEngine.update(ghosty: GhostyState, dt: number) → GhostyState
PhysicsEngine.applyFlap(ghosty: GhostyState)          → GhostyState
```

All physics values are read from `CONFIG` (see Configuration section). Time-based integration:

```javascript
// Per frame:
vy      += CONFIG.gravity * dt;
vy       = Math.min(vy, CONFIG.terminalVelocity);
prevY    = y;
y       += vy * dt;
rotation = (vy > 0)
  ? Math.min(rotation + CONFIG.rotationSpeed * dt, CONFIG.rotationDownMax)
  : rotation;

// On flap:
vy       = CONFIG.flapVelocity;   // −300 px/s
rotation = CONFIG.rotationUp;     // −25 degrees
```

### Input_Handler

Event-listener facade. Translates raw DOM events into game actions.

```
InputHandler.attach(canvas, gameState)

Events listened:
  keydown     → spacebar → flap; Esc/P → pause/resume
  mousedown   → flap
  touchstart  → flap (prevents default to suppress synthetic click)
```

The handler pushes actions into a queue that the Game_Loop drains at the top of each frame, keeping input processing deterministic relative to physics.

### Renderer

Stateless draw pass. Reads `GameState`, writes to `CanvasRenderingContext2D`.

```
Renderer.draw(ctx, gameState, assets, interpolation)

Draw order:
  1. background fill (#87CEEB)
  2. clouds (parallax layers, semi-transparent)
  3. pipe pairs (green rectangles)
  4. ghost trail particles
  5. Ghosty sprite — select frame from spritesheet (assets/ghosty-sheet.png) based on state:
       Idle_State:    loop frames 0-2 at 8 FPS
       Flap input:    play frames 3-4 once at 24 FPS, then return to idle/falling
       Falling:       frame 0 + progressive rotation from Physics_Engine
       Death flash:   frame 5 (white/startled) during flashFrames counter
       Death tumble:  frame 6 (spinning) during deathAnimFrames counter
     Fallback: ghosty.png single frame, or white circle (radius 16px) if both null
     50% opacity while invincible (invincibilityFrames > 0)
  6. "+1" score indicators
  7. score bar (bottom strip, monospace font)
  8. overlay: start screen | pause screen | game over screen (if applicable)
  9. screen shake translation (applied via ctx.save/translate/restore wrapping steps 1–8)
```

Sub-frame interpolation: `renderY = prevY + (currY - prevY) * alpha` where `alpha = accumulated_time / FRAME_DURATION`.

### Collision_Detector

Pure predicate functions. All boundary values read from `CONFIG`. No state is held — every function returns a result based solely on its inputs.

```
CollisionDetector.checkPipes(ghosty, pipes)  → boolean
CollisionDetector.checkBounds(ghosty)        → 'ceiling' | 'floor' | null
```

#### 1. Circular hitbox for Ghosty

Ghosty's collision shape is a circle centred on the sprite's visual centre:

```
ghosty.cx = ghosty.x + spriteWidth  / 2   // horizontal centre (fixed, 16px)
ghosty.cy = ghosty.y + spriteHeight / 2   // vertical centre (moves, 16px)
r         = CONFIG.hitboxRadius            // 12 px
```

The circle is intentionally smaller than the sprite to give the player forgiving, skill-rewarding collision.

#### 2. Rectangular bounds for walls (AABB vs circle)

Each Pipe_Pair produces two axis-aligned rectangles:

```
topPipeRect    = { x: pipe.x, y: 0,            w: CONFIG.PIPE_WIDTH, h: pipe.gapTop        }
bottomPipeRect = { x: pipe.x, y: pipe.gapBottom, w: CONFIG.PIPE_WIDTH, h: canvasPlayHeight - pipe.gapBottom }
```

For each rectangle, the nearest point on the rect to the circle centre is found by clamping:

```
function circleHitsRect(cx, cy, r, rect):
    nearestX = clamp(cx, rect.x, rect.x + rect.w)
    nearestY = clamp(cy, rect.y, rect.y + rect.h)
    dx = nearestX - cx
    dy = nearestY - cy
    return (dx * dx + dy * dy) < (r * r)
```

`checkPipes` runs this test against all four rectangles (top + bottom of every active pipe) and returns `true` on the first hit.

#### 3. Ground and ceiling detection

Boundary checks use the circle's extreme edges rather than the centre, ensuring Ghosty cannot visually clip through the ceiling or floor:

```
function checkBounds(ghosty):
    topEdge    = ghosty.cy - CONFIG.HITBOX_RADIUS
    bottomEdge = ghosty.cy + CONFIG.HITBOX_RADIUS
    floorY     = CONFIG.HEIGHT - CONFIG.SCORE_BAR_HEIGHT   // 600

    if topEdge < 0:
        return 'ceiling'
    if bottomEdge > floorY:
        return 'floor'
    return null
```

#### Detection call order per frame

```
1. if ghosty.invincibilityFrames > 0 → skip all checks (decrement counter only)
2. if checkBounds(ghosty) !== null   → signal collision
3. if checkPipes(ghosty, pipes)      → signal collision
```

Bounds are checked before pipes to catch the common edge case of the player flying off-screen before reaching the first pipe.

### Score_Manager

```
ScoreManager.init()                   → reads localStorage
ScoreManager.checkPassage(ghosty, pipes) → void  (increments score internally)
ScoreManager.reset()                  → score = 0
ScoreManager.getScore()               → number
ScoreManager.getHighScore()           → number

localStorage key: 'flappyKiroHighScore'
```

A pipe is marked as `scored: true` once Ghosty's leading edge crosses its trailing edge, preventing double-counting.

### Game_Loop

```
GameLoop.start()
GameLoop.stop()
GameLoop.tick(timestamp)   // internal, called by rAF
```

Uses a **fixed timestep** accumulator:

```
FRAME_DURATION = 1000 / 60   // ms per logical frame

accumulator += deltaTime
while (accumulator >= FRAME_DURATION):
    update(FRAME_DURATION)
    accumulator -= FRAME_DURATION
alpha = accumulator / FRAME_DURATION
render(alpha)
```

This decouples simulation rate from display refresh rate and enables sub-frame interpolation.

---

## Data Models

### GameState (central shared object)

```javascript
{
  // State machine
  state: 'idle' | 'active' | 'paused' | 'dead',

  // Ghosty
  ghosty: {
    x: number,          // logical px, fixed horizontal position
    y: number,          // current frame position
    prevY: number,      // previous frame position (for interpolation)
    vy: number,         // vertical velocity units/frame
    rotation: number,   // degrees
    invincibilityFrames: number,  // countdown; 0 = no invincibility
    scored: boolean     // unused here; per-pipe flag below
  },

  // Pipes
  pipes: Array<{
    x: number,          // leading edge x position
    gapTop: number,     // y of top of gap
    gapBottom: number,  // y of bottom of gap (gapTop + GAP_SIZE)
    scored: boolean     // true after Ghosty passes this pipe
  }>,

  // Pipe spawning
  framesSinceLastSpawn: number,
  scrollSpeed: number,

  // Score
  score: number,
  highScore: number,

  // Clouds
  clouds: Array<{
    x: number,
    y: number,
    width: number,
    height: number,
    opacity: number,    // 0.3–0.8
    speed: number       // derived: opacity * 2
  }>,

  // Particles (ghost trail)
  particles: Array<{
    x: number,
    y: number,
    radius: number,     // 3–5px
    life: number,       // frames remaining (max 20)
    vy: number          // slight upward drift
  }>,

  // Score indicators (+1 floaters)
  scoreIndicators: Array<{
    x: number,
    y: number,
    life: number        // frames remaining (max 30)
  }>,

  // Screen shake
  shakeFrames: number,    // countdown (max 12)
  shakeX: number,         // current offset px
  shakeY: number,

  // Death animation
  deathAnimFrames: number,  // countdown (20 for tumble + 3 for flash)
  flashFrames: number,      // 3-frame white flash counter

  // Audio gate
  audioUnlocked: boolean,

  // Misc
  frameCount: number     // total frames since Active_State start
}
```

### Canvas Layout

```
┌─────────────────────────────┐  y=0
│                             │
│    [Clouds - background]    │
│                             │
│  [Pipe]          [Pipe]     │
│         [GHOSTY]            │
│  [Pipe]          [Pipe]     │
│                             │
├─────────────────────────────┤  y = 600 (canvas height - score bar)
│  Score: 5 | High: 12        │  Score_Bar (40px)
└─────────────────────────────┘  y = 640
```

Logical canvas: 480 × 640 px. Score bar occupies the bottom 40px. Playable area for pipe gap randomisation: y ∈ [GAP_SIZE/2 + margin, 600 - GAP_SIZE/2 - margin].

### Pipe Gap Constraint

```
playableHeight = CANVAS_HEIGHT - SCORE_BAR_HEIGHT  // 640 - 40 = 600
gapCentreMin   = playableHeight * 0.25             // 150
gapCentreMax   = playableHeight * 0.75             // 450
gapCentre      = random(gapCentreMin, gapCentreMax)
gapTop         = gapCentre - GAP_SIZE / 2
gapBottom      = gapCentre + GAP_SIZE / 2
```

### CSS Scaling Strategy

```css
body {
  background: #000;
  display: flex;
  justify-content: center;
  align-items: center;
  height: 100vh;
  margin: 0;
}
canvas {
  /* logical: 480×640 */
  max-width: 100vw;
  max-height: 100vh;
  object-fit: contain;
}
```

The canvas element has `width="480" height="640"` as HTML attributes (sets the logical pixel grid). CSS `max-width`/`max-height` with `object-fit: contain` scales it to fit the viewport while preserving aspect ratio. A `resize` event listener calls `canvas.style.width` / `canvas.style.height` recalculation to maintain crisp pixel ratio if needed.

---

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Euler integration accumulates gravity correctly

*For any* initial vertical velocity and any number of elapsed frames without a flap or clamp, the Physics_Engine SHALL accumulate gravity by adding `GRAVITY` (0.5) to velocity each frame and advancing position by the resulting velocity, such that position at frame N equals the initial position plus the sum of all per-frame velocities applied up to that point (subject to terminal velocity clamping).

**Validates: Requirements 3.1, 3.2**

---

### Property 2: Terminal velocity is always enforced

*For any* initial vertical velocity and any number of elapsed frames of free-fall, after applying gravity each frame, the vertical velocity SHALL never exceed `TERMINAL_VELOCITY` (10 units/frame downward), regardless of how long Ghosty has been falling.

**Validates: Requirements 3.3**

---

### Property 3: Flap overrides velocity and sets nose-up rotation

*For any* current vertical velocity (positive, negative, or zero) and any current rotation angle, when a flap input is applied, the Physics_Engine SHALL set `vy` to exactly `FLAP_VELOCITY` (−8) and set `rotation` to exactly `ROTATION_UP` (−25 degrees), overriding both prior values independently of what they were.

**Validates: Requirements 3.4, 3.5**

---

### Property 4: Nose-down rotation accumulates and is capped

*For any* initial rotation angle less than `ROTATION_DOWN_MAX` (90 degrees), while Ghosty's vertical velocity is positive (falling), the Physics_Engine SHALL increase the rotation by `ROTATION_SPEED` (3 degrees) per frame and SHALL never allow rotation to exceed 90 degrees regardless of elapsed time.

**Validates: Requirements 3.6**

---

### Property 5: Sub-frame interpolation is a correct linear interpolation

*For any* previous frame position `prevY`, current frame position `currY`, and sub-frame alpha value `α ∈ [0, 1]`, the Renderer SHALL compute the render position as exactly `prevY + (currY − prevY) * α`, producing a value that is always between `prevY` and `currY` inclusive.

**Validates: Requirements 3.8**

---

### Property 6: Invalid high score in localStorage initialises to zero

*For any* value stored under `flappyKiroHighScore` in `localStorage` that is absent, null, a non-numeric string, a negative number, or a non-integer float, the Score_Manager SHALL initialise `highScore` to 0 rather than using the stored value.

**Validates: Requirements 7.3**

---

### Property 7: Score increment is idempotent per pipe

*For any* Pipe_Pair, regardless of how many consecutive frames Ghosty's horizontal position remains past the pipe's trailing edge, the Score_Manager SHALL increment the Score exactly once for that pipe — never zero times (if Ghosty passed) and never more than once.

**Validates: Requirements 7.1**

---

### Property 8: High score is non-decreasing across sessions

*For any* sequence of game sessions with final scores `s₁, s₂, …, sₙ`, the persisted `highScore` after each session SHALL be `max(s₁, …, sᵢ)` — it increases whenever the session score exceeds the current record and never decreases.

**Validates: Requirements 7.2**

---

### Property 9: Score resets to zero on Dead→Idle transition while preserving high score

*For any* final score value when the game transitions from Dead_State to Idle_State, the Score_Manager SHALL reset `score` to 0 while leaving `highScore` unchanged.

**Validates: Requirements 7.6**

---

### Property 10: Score is frozen during Paused_State

*For any* number of frames elapsed while the game is in Paused_State, with Ghosty positioned past a pipe's trailing edge, the Score_Manager SHALL not increment the score — the score value at the end of the pause SHALL equal the value at the start of the pause.

**Validates: Requirements 7.7**

---

### Property 11: Pipe gap centre is always within reachable bounds

*For any* newly spawned Pipe_Pair, the vertical centre of its Gap SHALL lie within [25%, 75%] of the playable canvas height (i.e., between `playableHeight * 0.25` and `playableHeight * 0.75`), ensuring the gap is always fully reachable and avoidable.

**Validates: Requirements 5.4**

---

### Property 12: Scroll speed is bounded and increases at correct milestones

*For any* score value `s`, the scroll speed SHALL equal `min(INITIAL_SPEED + floor(s / 5) * SPEED_INCREMENT, MAX_SPEED)` — it increases by 0.4 at each multiple of 5 and SHALL never exceed `MAX_SPEED` (8 units/frame) regardless of score magnitude.

**Validates: Requirements 5.5, 5.6**

---

### Property 13: Cloud scroll speed is proportional to opacity

*For any* Cloud with opacity `o ∈ [0.3, 0.8]`, the Cloud's horizontal scroll speed SHALL equal `o * 2`, ensuring lower-opacity clouds always scroll slower than higher-opacity clouds, producing a consistent parallax depth illusion across all cloud configurations.

**Validates: Requirements 2.4, 2.7**

---

### Property 14: AABB vs circle collision is geometrically correct

*For any* Ghosty centre position `(cx, cy)` and any Pipe_Pair rectangle `(rx, ry, rw, rh)`, the Collision_Detector SHALL return `true` if and only if `dx² + dy² < HITBOX_RADIUS²`, where `dx = clamp(cx, rx, rx+rw) − cx` and `dy = clamp(cy, ry, ry+rh) − cy` — matching the exact AABB vs circle intersection formula.

**Validates: Requirements 6.1, 6.2**

---

### Property 15: Invincibility window suppresses all collision-to-death transitions

*For any* collision event (pipe or boundary) that occurs while `ghosty.invincibilityFrames > 0`, the game SHALL NOT transition to Dead_State — the state machine SHALL remain in Active_State regardless of how many collisions are detected during the window.

**Validates: Requirements 6.5, 6.7**

---

### Property 16: Asset failures never cause runtime exceptions

*For any* combination of assets that are `null` in the `AssetMap` (due to failed loads), every subsystem that references those assets (Renderer, Audio, Physics_Engine) SHALL handle the `null` value silently without throwing a JavaScript exception, and the game SHALL continue running in a degraded but functional state.

**Validates: Requirements 1.2, 1.3**

---

### Property 17: Particle lifetime decrements correctly each frame

*For any* particle in the trail, its `life` counter SHALL decrement by exactly 1 each frame, and the particle SHALL be removed from the active particle list when `life` reaches 0, so that no particle survives beyond its 20-frame maximum lifespan.

**Validates: Requirements 9.9**

---

## Performance

### Target

The game SHALL maintain **60 logical frames per second** on mid-range mobile hardware (e.g. iPhone SE 2020, budget Android). The fixed-timestep accumulator in the Game_Loop already decouples simulation rate from display refresh rate, so the simulation remains correct even if a frame is dropped. The renderer uses sub-frame interpolation to keep visual motion smooth.

### Object Pooling

Allocating and garbage-collecting objects every frame causes GC pauses that break the 60 FPS target. All frequently-created objects use **pre-allocated pools** that recycle objects rather than creating new ones.

#### Pipe pool

At most 5 Pipe_Pairs are ever on screen simultaneously (canvas width 480 / spawn interval ~270px spacing at max speed). A fixed-size array of 8 pipe objects is allocated at startup:

```javascript
// Initialised once at startup
const pipePool = Array.from({ length: 8 }, () => ({
  x: -999, gapTop: 0, gapBottom: 0, scored: false, active: false
}));

function acquirePipe() {
  return pipePool.find(p => !p.active);  // O(8) — acceptable
}

function releasePipe(pipe) {
  pipe.active = false;
}
```

`acquirePipe` reuses an inactive slot instead of calling `new Object()`. No pipe object is ever created after the pool is initialised.

#### Particle pool

Up to 20 trail particles can be alive at once (1 spawned/frame × 20-frame lifespan). A fixed pool of 24 particle objects is allocated at startup:

```javascript
const particlePool = Array.from({ length: 24 }, () => ({
  x: 0, y: 0, radius: 0, life: 0, vy: 0, active: false
}));
```

Same acquire/release pattern as pipes.

#### Score indicator pool

Up to 2–3 floating "+1" indicators can overlap (30-frame lifespan, score increments ≥1s apart at max speed). A pool of 6 is sufficient:

```javascript
const indicatorPool = Array.from({ length: 6 }, () => ({
  x: 0, y: 0, life: 0, active: false
}));
```

### Rendering Optimisations

#### Batch draws by type

All draw calls are grouped by type to minimise Canvas 2D state changes (each `fillStyle`, `globalAlpha`, or `font` change is a state flush):

```
1. Set fillStyle = BG_COLOR → fillRect (once)
2. Set globalAlpha per cloud layer → drawCloud batch
3. Set fillStyle = PIPE_COLOR → fillRect all pipes (no state change between pipes)
4. Set globalAlpha per particle → fillArc batch
5. drawImage Ghosty (one call, pre-rotated via ctx.save/transform/restore)
6. Set fillStyle per indicator → fillText batch
7. Set fillStyle = score bar colour → fillRect + fillText (two calls)
8. Overlay text if applicable
```

#### Avoid per-frame allocations

- No `new Array()`, `{}`, or `[]` inside the game loop or render function.
- Intermediate vectors (shake offset, interpolated position) are written into pre-declared variables, not created inline:

```javascript
// Declared once outside the loop:
let renderX = 0, renderY = 0, shakeOffsetX = 0, shakeOffsetY = 0;

// Reused each frame:
renderY = ghosty.prevY + (ghosty.y - ghosty.prevY) * alpha;
```

#### Off-screen canvas for static backgrounds (optional)

If profiling shows the background + cloud static layer is a bottleneck, a secondary off-screen canvas can cache the background fill and slowest cloud layer, blitting it with a single `drawImage` call per frame instead of repainting. This is an opt-in optimisation deferred until profiling confirms it is needed.

#### `ctx.save` / `ctx.restore` budget

`save`/`restore` are used only where transform or globalAlpha changes are scoped:
- Once for the screen shake `translate`
- Once for Ghosty sprite rotation

Excessive `save`/`restore` nesting is avoided — state is manually reset to defaults between subsections instead.

### Memory Management

| Object type | Max alive | Pool size | Allocation strategy |
|---|---|---|---|
| Pipe_Pair | 5 | 8 | Pre-allocated, recycled |
| Trail particle | 20 | 24 | Pre-allocated, recycled |
| Score indicator | 3 | 6 | Pre-allocated, recycled |
| Cloud | 8 (fixed) | 8 | Created at startup, never freed |
| Event queue entries | ≤10/frame | 16 (ring buffer) | Pre-allocated ring buffer |

No dynamic allocation occurs during `Active_State` gameplay after the pool warm-up at session start.

---

## Error Handling

### Asset Load Failures

- Each asset is wrapped in an individual `Promise` using `Promise.allSettled()`.
- Rejected promises log `console.error('Asset load failed: <path> — <reason>')`.
- The failed asset is stored as `null` in `AssetMap`.
- Renderer checks `assets.ghostyImage !== null` before drawing sprite; falls back to white circle.
- Audio subsystem checks each sound buffer for `null` before calling `.play()`; skips silently.

### localStorage Errors

- `localStorage.getItem` is wrapped in a `try/catch` — quota exceeded or private browsing restriction is caught, logged, and the game proceeds with `highScore = 0`.
- `localStorage.setItem` is similarly wrapped — failure is non-fatal (score still displays in-session).

### Audio Autoplay Policy

- All audio objects are created on first user interaction (click, keydown, touchstart).
- `AudioContext.resume()` is called on first interaction to ungate Web Audio API.
- The `audioUnlocked` flag in GameState prevents premature play attempts.

### Canvas Not Supported

- A `<noscript>` tag displays a fallback message for browsers with JS disabled.
- If `getContext('2d')` returns `null`, the game logs an error and halts gracefully without crashing the page.

### Out-of-Bounds Physics

- Ghosty's y position is clamped to `[0, CANVAS_HEIGHT - SCORE_BAR_HEIGHT - HITBOX_RADIUS]` each frame in addition to collision detection, preventing NaN or runaway values.

---

## Testing Strategy

### Unit Tests (example-based)

Since this is a single-file browser game, unit tests target the pure, extractable logic modules:

| Module | Tests |
|---|---|
| `Physics_Engine.update()` | Gravity accumulation; terminal velocity clamp; flap override; rotation accumulation; nose-down cap |
| `Collision_Detector.checkPipes()` | Hit inside pipe; miss through gap; edge case at hitbox boundary |
| `Collision_Detector.checkBounds()` | Above ceiling; below floor; within bounds |
| `Score_Manager` | Score increment; double-count prevention; high-score update; localStorage read/write; invalid stored value → 0 |
| `Gap randomisation` | Centre always within [25%, 75%] of playable height |
| `Scroll speed` | Speed increases at multiples of 5; never exceeds MAX_SPEED |
| `Cloud speed` | speed === opacity * 2 for all opacities |

### Property-Based Tests

Property-based testing is applied to the pure-function subsystems where input variation meaningfully exercises correctness. The recommended library is **[fast-check](https://github.com/dubzzz/fast-check)** (JavaScript, browser-compatible, runs in Node for CI).

Minimum **100 iterations** per property test.

Tag format per test: `// Feature: flappy-kiro, Property N: <property_text>`

| Property | Generator | Assertion |
|---|---|---|
| P1: Euler integration | `fc.float()` initial vy, `fc.integer({min:1,max:200})` frames | position = Σ velocities, vy clamped |
| P2: Terminal velocity enforced | `fc.integer({ min: 1, max: 1000 })` frames of gravity | `vy ≤ TERMINAL_VELOCITY` always |
| P3: Flap overrides vy + rotation | `fc.float()` prior vy, `fc.float()` prior rotation | `vy === -8` and `rotation === -25` |
| P4: Nose-down rotation capped | `fc.float({min:-90,max:89})` initial rotation, `fc.integer({min:1,max:200})` frames | `rotation ≤ 90` always |
| P5: Sub-frame interpolation | `fc.float()` prevY, `fc.float()` currY, `fc.float({min:0,max:1})` alpha | `renderY === prevY + (currY-prevY)*alpha` |
| P6: Invalid high score → 0 | `fc.oneof(fc.string(), fc.float({ min: -1000, max: -0.01 }), fc.constant(null))` | `highScore === 0` |
| P7: Score increment idempotent | Random Ghosty x positions after crossing pipe | Score increments exactly once |
| P8: High score non-decreasing | Arbitrary sequence of session scores | `highScore[n+1] >= highScore[n]` |
| P9: Score resets on dead→idle | `fc.integer({min:1,max:10000})` final score | `score === 0` after reset, highScore unchanged |
| P10: Score frozen in pause | N frames elapsed in paused state | score unchanged |
| P11: Gap within bounds | Repeated random gap spawns | `gapCentre ∈ [150, 450]` |
| P12: Scroll speed bounded & correct | Arbitrary score values | `speed ≤ 8` and matches formula |
| P13: Cloud speed proportional | `fc.float({ min: 0.3, max: 0.8 })` as opacity | `speed === opacity * 2` |
| P14: AABB vs circle geometry | Random Ghosty centre + pipe rect positions | Result matches exact geometric formula |
| P15: Invincibility suppresses death | Random collision events with `invincibilityFrames > 0` | State never transitions to `dead` |
| P16: Null assets no exceptions | Any combination of null in AssetMap | No exception thrown |
| P17: Particle lifetime decrements | Random particle pool, N frames | Each particle life decrements by 1/frame, removed at 0 |

### Integration / Smoke Tests

| Test | Strategy |
|---|---|
| Full game loop renders without exception | Launch headless browser (Playwright), load `index.html`, simulate 10s of gameplay, assert no JS errors |
| Assets loaded correctly | Check `AssetMap` has non-null entries for existing assets |
| localStorage persistence across reload | Set high score, reload page, verify score restored |
| Responsive scaling | Resize window to mobile dimensions, assert canvas scales without overflow |

### Manual Testing Checklist

- Play on Chrome, Firefox, Safari (desktop + mobile)
- Verify audio plays on first tap/click
- Verify high score persists after browser close/reopen
- Verify pause freezes all movement
- Verify invincibility window at start (Ghosty flashes at 50% opacity for 90 frames)
- Verify screen shake and tumble animation on death
- Verify pipe speed increases every 5 points, caps at 8
