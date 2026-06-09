# Flappy Kiro — Game Coding Standards

These standards apply to all JavaScript code written for Flappy Kiro (`index.html`). They are tailored to the single-file, no-framework, HTML5 Canvas architecture defined in the spec.

---

## 1. Configuration

- **All tuneable values live in `game-config.json`** — never hardcode numbers in game logic.
- Reference values via the flattened `CONFIG` object: `CONFIG.gravity`, `CONFIG.hitboxRadius`, etc.
- Keys use **camelCase** matching the JSON exactly.
- Physics values are **time-based** (px/s, px/s²). Always multiply by `dt` (seconds):
  ```javascript
  // CORRECT
  vy += CONFIG.gravity * dt;
  y  += vy * dt;

  // WRONG — frame-based, breaks at non-60 FPS
  vy += 0.5;
  y  += vy;
  ```

---

## 2. Naming Conventions

### Variables and Functions
- **camelCase** for all variables and functions: `ghosty`, `scrollSpeed`, `applyFlap()`
- **Descriptive names** — no single-letter variables except loop indices (`i`, `j`) and well-known math (`dx`, `dy`, `dt`, `alpha`)

### Subsystems
- Named as plain objects with verb-noun methods: `PhysicsEngine.update()`, `CollisionDetector.checkPipes()`
- Subsystem names match the design doc exactly:

| Subsystem | Object name |
|---|---|
| Asset loader | `AssetLoader` |
| Physics | `PhysicsEngine` |
| Input | `InputHandler` |
| Rendering | `Renderer` |
| Collision | `CollisionDetector` |
| Scoring | `ScoreManager` |
| Loop | `GameLoop` |

### Constants in CONFIG
- JSON keys are **camelCase**: `gravity`, `flapVelocity`, `hitboxRadius`
- Accessed as `CONFIG.gravity` — never reassigned after load

### Game States
- String literals, lowercase: `'idle'`, `'active'`, `'paused'`, `'dead'`
- Always compare with `===`: `if (gameState.state === 'active')`

---

## 3. JavaScript Patterns

### Subsystems as plain objects (not ECS)
Flappy Kiro uses a **subsystem architecture**, not an entity-component system. Each subsystem owns a specific concern and operates on the shared `GameState`. Do not introduce entities, components, or systems — the game is too simple to warrant that overhead.

Prefer plain objects with methods over ES6 classes for subsystems — easier to reason about in a single-file context:

```javascript
// CORRECT — plain object subsystem
const PhysicsEngine = {
  update(ghosty, dt) {
    ghosty.prevY = ghosty.y;
    ghosty.vy = Math.min(ghosty.vy + CONFIG.gravity * dt, CONFIG.terminalVelocity);
    ghosty.y += ghosty.vy * dt;
    return ghosty;
  },
  applyFlap(ghosty) {
    ghosty.vy = CONFIG.flapVelocity;
    ghosty.rotation = CONFIG.rotationUp;
    return ghosty;
  }
};

// AVOID — classes add boilerplate for no benefit here
class PhysicsEngine { ... }

// AVOID — ECS is over-engineered for this scope
class GhostyEntity { constructor() { this.components = []; } }
```

### Pure functions for logic subsystems
`PhysicsEngine`, `CollisionDetector`, and `ScoreManager` must be **pure** — no DOM access, no global side effects. They receive state in, return state out:

```javascript
// CORRECT — pure, testable
function circleHitsRect(cx, cy, r, rect) {
  const nearestX = Math.max(rect.x, Math.min(cx, rect.x + rect.w));
  const nearestY = Math.max(rect.y, Math.min(cy, rect.y + rect.h));
  const dx = nearestX - cx;
  const dy = nearestY - cy;
  return dx * dx + dy * dy < r * r;
}

// AVOID — reads from globals, untestable
function checkCollision() {
  if (gameState.ghosty.y > canvas.height) { ... }
}
```

### Event queue pattern for input
Never call game logic directly from event listeners. Push to a queue; drain at the top of each frame:

```javascript
// CORRECT
const inputQueue = [];
canvas.addEventListener('mousedown', () => inputQueue.push('flap'));

// In update():
while (inputQueue.length) {
  const action = inputQueue.shift();
  if (action === 'flap') handleFlap();
}

// AVOID — direct logic in handlers causes timing bugs
canvas.addEventListener('mousedown', () => {
  ghosty.vy = CONFIG.flapVelocity;  // wrong place
});
```

### State machine guard pattern
All state transitions must be guarded. Invalid transitions are silently ignored:

```javascript
function handleFlap() {
  if (gameState.state === 'idle')   { transitionTo('active'); return; }
  if (gameState.state === 'active') { PhysicsEngine.applyFlap(gameState.ghosty); return; }
  if (gameState.state === 'dead')   { resetGame(); transitionTo('idle'); return; }
  // 'paused' — flap is ignored, no default case needed
}
```

---

## 4. Game Loop Structure

The game loop uses a **fixed-timestep accumulator** with a separate render pass. This is the canonical structure — do not deviate from it.

```javascript
const GameLoop = {
  lastTimestamp: 0,
  accumulator: 0,

  tick(timestamp) {
    const deltaTime = Math.min(timestamp - GameLoop.lastTimestamp, 100); // cap at 100ms to avoid spiral of death
    GameLoop.lastTimestamp = timestamp;
    GameLoop.accumulator += deltaTime;

    // Fixed-timestep update (one or more logical frames per render frame)
    while (GameLoop.accumulator >= CONFIG.FRAME_DURATION) {
      update(CONFIG.FRAME_DURATION / 1000);   // dt in seconds
      GameLoop.accumulator -= CONFIG.FRAME_DURATION;
    }

    // Render with sub-frame interpolation alpha
    const alpha = GameLoop.accumulator / CONFIG.FRAME_DURATION;
    Renderer.draw(ctx, gameState, assets, alpha);

    requestAnimationFrame(GameLoop.tick);
  },

  start() { requestAnimationFrame(GameLoop.tick); },
  stop()  { /* cancel rAF handle */ }
};
```

### Update function execution order (per logical frame)
This order is mandatory — changing it causes bugs:

```
1. InputHandler  — drain queue, apply state transitions
2. PhysicsEngine — update Ghosty velocity + position
3. Pipes         — scroll, spawn, release
4. Clouds        — scroll + wrap
5. Particles     — advance lifetimes, release expired
6. Shake/VFX     — decrement counters
7. CollisionDetector — check (skip if invincible or not active)
8. ScoreManager  — check passage (skip if not active)
```

### Delta time cap
Always cap `deltaTime` to a maximum (100ms). This prevents the "spiral of death" when the tab is hidden or the browser pauses JS execution:

```javascript
const deltaTime = Math.min(timestamp - lastTimestamp, 100);
```

---

## 5. Memory Management

### No allocations in the game loop
After pool warm-up, zero objects are created during `Active_State`. These are **forbidden** inside `update()` or `Renderer.draw()`:

```javascript
// FORBIDDEN inside the game loop
new Object()
{}
[]
new Array()
`template ${string}`   // creates a new string each frame — use string concat or pre-built strings
```

**Exception**: `Math.random()` is fine. String concatenation for the score bar is acceptable if done once per frame.

### Use object pools — always acquire/release
Pipes, particles, and score indicators must use pre-allocated fixed-size pools:

```javascript
// Pool initialisation (once, at startup)
const pipePool = Array.from({ length: 8 }, () => ({
  x: -999, gapTop: 0, gapBottom: 0, scored: false, active: false
}));

// Acquire (reuse an inactive slot)
function acquirePipe() {
  return pipePool.find(p => !p.active) ?? null;
}

// Release (mark as available — never delete or null out)
function releasePipe(pipe) {
  pipe.active = false;
}
```

Pool sizes:
| Pool | Size | Max simultaneous live |
|---|---|---|
| `pipePool` | 8 | 5 |
| `particlePool` | 24 | 20 |
| `indicatorPool` | 6 | 3 |

Never `push`, `pop`, `splice`, or `shift` on a pool array — it is fixed at startup.

### Pre-declare reused variables outside the loop

```javascript
// CORRECT — declared once before the loop starts
let i, pipe, dx, dy, nearestX, nearestY;

for (i = 0; i < pipePool.length; i++) {
  pipe = pipePool[i];
  if (!pipe.active) continue;
  // ...
}

// AVOID — creates new binding on every iteration
for (const pipe of pipePool) { ... }     // for-of is fine for readability in non-hot paths
for (let i = 0; i < ...; i++) {
  let pipe = pipePool[i];               // avoid in the hot update loop
}
```

### Avoid string creation in the hot path
Score bar text is the only string built per frame. Build it once per frame, not per draw call:

```javascript
// CORRECT — built once per frame
const scoreText = 'Score: ' + gameState.score + ' | High: ' + gameState.highScore;
ctx.fillText(scoreText, ...);

// AVOID — template literal creates a new string object
ctx.fillText(`Score: ${gameState.score} | High: ${gameState.highScore}`, ...);
```

---

## 6. Rendering Guidelines

### Batch Canvas state changes
Group draw calls by shared state to minimise `fillStyle`/`globalAlpha`/`font` changes:

```javascript
// CORRECT — set once, draw all pipes
ctx.fillStyle = CONFIG.pipeColor;
for (const pipe of pipePool) {
  if (!pipe.active) continue;
  ctx.fillRect(pipe.x, 0, CONFIG.pipeWidth, pipe.gapTop);
  ctx.fillRect(pipe.x, pipe.gapBottom, CONFIG.pipeWidth, playableHeight - pipe.gapBottom);
}

// AVOID — state change per pipe
for (const pipe of pipePool) {
  ctx.fillStyle = '#4CAF50';  // redundant every iteration
  ctx.fillRect(...);
}
```

### Limit `ctx.save()` / `ctx.restore()` to two per frame
- Once for the screen shake `translate` (wraps entire draw pass)
- Once for Ghosty's sprite `rotate` (wraps single `drawImage`)

No other subsystem should call `save`/`restore`.

### Draw order is strict
Always draw in this order to maintain correct layering:

```
1. Background fill
2. Clouds (parallax, semi-transparent)
3. Pipe pairs
4. Ghost trail particles
5. Ghosty sprite (with rotation + interpolation)
6. Score indicators (+1 floaters)
7. Score bar
8. Overlay (if any: start / pause / game over)
```

---

## 7. Asset Handling

- Always check for `null` before using any asset — the Asset_Loader sets unavailable assets to `null`:
  ```javascript
  // CORRECT — 3-tier fallback
  if (assets.ghostySheet) {
    ctx.drawImage(assets.ghostySheet, frameX, 0, 32, 32, dx, dy, 32, 32);
  } else if (assets.ghostyImage) {
    ctx.drawImage(assets.ghostyImage, dx, dy, 32, 32);
  } else {
    ctx.beginPath();
    ctx.arc(ghosty.cx, renderY, 16, 0, Math.PI * 2);
    ctx.fill();
  }
  ```
- Never assume an asset loaded successfully, even `ghosty.png` which exists at project start.

---

## 8. Code Organisation (within `index.html`)

Maintain this section order inside the `<script>` block:

```
1. CONFIG (populated from game-config.json fetch)
2. GameState declaration
3. Object pool declarations (pipePool, particlePool, indicatorPool)
4. Pre-declared loop variables
5. AssetLoader
6. PhysicsEngine
7. CollisionDetector
8. ScoreManager
9. InputHandler
10. Renderer
11. GameLoop
12. Bootstrap (fetch config → load assets → start loop)
```

No subsystem should reference another subsystem defined below it, with the exception of `GameLoop` which orchestrates all of them.

---

## 9. Error Handling

- Wrap all `localStorage` access in `try/catch` — private browsing mode throws on write.
- Wrap `AudioContext` creation in `try/catch` — some environments block it.
- If `getContext('2d')` returns `null`, log and halt gracefully:
  ```javascript
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    console.error('Canvas 2D context not available');
    return;
  }
  ```
- Never use `alert()` or `confirm()` for error reporting — use `console.error()` only.

---

## 10. Game Mechanics Implementation

### Gravity Simulation

Gravity is a constant downward acceleration applied every logical frame via Euler integration. The full sequence per frame is:

```javascript
// 1. Accumulate gravity
ghosty.vy = Math.min(
  ghosty.vy + CONFIG.gravity * dt,   // 800 px/s² × dt
  CONFIG.terminalVelocity            // cap at 600 px/s
);

// 2. Save previous position for sub-frame interpolation
ghosty.prevY = ghosty.y;

// 3. Advance position
ghosty.y += ghosty.vy * dt;

// 4. Ceiling clamp (Physics_Engine responsibility)
if (ghosty.y - CONFIG.hitboxRadius < 0) {
  ghosty.y = CONFIG.hitboxRadius;
  ghosty.vy = 0;   // kill upward velocity, don't bounce
}
```

Rules:
- **Gravity is always applied first**, before position update — never after.
- **Terminal velocity is a clamp, not a drag** — velocity jumps to the cap instantly, not gradually.
- **Ceiling clamp kills velocity** — setting `vy = 0` prevents Ghosty from sticking to the ceiling on repeated flaps.
- **No gravity during Idle or Dead states** — only apply in `Active_State`.
- **Floor is enforced by Collision_Detector**, not Physics_Engine — Physics_Engine only handles the ceiling clamp.

Rotation follows gravity naturally:

```javascript
if (ghosty.vy > 0) {
  // Falling — rotate nose-down progressively
  ghosty.rotation = Math.min(
    ghosty.rotation + CONFIG.rotationSpeed * dt,  // 180 deg/s
    CONFIG.rotationDownMax                         // cap at 90°
  );
}
// Rising (vy < 0) — rotation was already set to -25° by applyFlap()
// No gradual rotation back — the snap on flap is intentional game feel
```

---

### Input Handling Responsiveness

Input must feel **instantaneous** — zero frames of lag between tap and Ghosty response. Achieve this by:

**1. Capture on the earliest possible event**

```javascript
// CORRECT — touchstart fires immediately on finger contact
canvas.addEventListener('touchstart', (e) => {
  e.preventDefault();           // suppress synthetic click ~300ms later
  inputQueue.push('flap');
}, { passive: false });

// AVOID — touchend introduces perceptible lag
canvas.addEventListener('touchend', () => inputQueue.push('flap'));
```

**2. Drain the input queue at the TOP of each update, before physics**

```javascript
function update(dt) {
  // Step 1: input (must be first)
  while (inputQueue.length) {
    handleAction(inputQueue.shift());
  }
  // Step 2: physics
  PhysicsEngine.update(gameState.ghosty, dt);
  // ... rest of update
}
```

If input is drained after physics, the flap velocity is applied one frame late — the delay is invisible at 60 FPS but causes jank at lower frame rates.

**3. Apply flap velocity as an immediate override, not an impulse**

```javascript
// CORRECT — immediate set, consistent feel every flap
ghosty.vy = CONFIG.flapVelocity;   // -300 px/s, always

// AVOID — additive impulse means a flap while rising feels weaker
ghosty.vy -= CONFIG.flapImpulse;
```

**4. Suppress double-input on touch devices**

A single finger tap fires `touchstart` AND a synthetic `click` ~300ms later. Suppress the click:

```javascript
canvas.addEventListener('touchstart', (e) => {
  e.preventDefault();   // this suppresses the synthetic click
  inputQueue.push('flap');
}, { passive: false });
// Do NOT also add a 'click' listener — touchstart handles it
```

**5. Keyboard: only trigger on keydown, ignore keyup and keyrepeat**

```javascript
document.addEventListener('keydown', (e) => {
  if (e.repeat) return;                    // ignore held-key repeat events
  if (e.code === 'Space') {
    e.preventDefault();                    // prevent page scroll
    inputQueue.push('flap');
  }
  if (e.code === 'Escape' || e.code === 'KeyP') {
    inputQueue.push('pause');
  }
});
```

---

### Obstacle Spawning Logic

Pipes spawn based on **screen-space distance**, not time or frame count. This keeps visual spacing consistent regardless of scroll speed.

**Spawn condition** — check once per frame in `Active_State`:

```javascript
// Track the x position of the most recently spawned pipe
let lastSpawnX = CONFIG.width;  // start off-screen right

function updatePipes(dt) {
  // Scroll all active pipes
  for (let i = 0; i < pipePool.length; i++) {
    if (!pipePool[i].active) continue;
    pipePool[i].x -= gameState.scrollSpeed * dt;

    // Release pipes that have fully exited left
    if (pipePool[i].x + CONFIG.pipeWidth < 0) {
      releasePipe(pipePool[i]);
    }
  }

  // Update the reference x as pipes move
  lastSpawnX -= gameState.scrollSpeed * dt;

  // Spawn when the last pipe has moved CONFIG.spacing pixels to the left
  if (lastSpawnX <= CONFIG.width - CONFIG.spacing) {
    spawnPipe();
    lastSpawnX = CONFIG.width;
  }
}
```

**Gap randomisation** — centre of gap is uniformly distributed within safe bounds:

```javascript
function spawnPipe() {
  const pipe = acquirePipe();
  if (!pipe) return;   // pool exhausted — skip silently

  const playableHeight = CONFIG.height - CONFIG.scoreBarHeight;  // 600
  const gapCentreMin   = playableHeight * 0.25;   // 150px from top
  const gapCentreMax   = playableHeight * 0.75;   // 450px from top

  const gapCentre  = gapCentreMin + Math.random() * (gapCentreMax - gapCentreMin);
  pipe.x           = CONFIG.width;
  pipe.gapTop      = gapCentre - CONFIG.gapSize / 2;
  pipe.gapBottom   = gapCentre + CONFIG.gapSize / 2;
  pipe.scored      = false;
  pipe.active      = true;
}
```

**Progressive speed increase** — applied in `ScoreManager` immediately when score hits a milestone:

```javascript
// Inside ScoreManager.checkPassage():
if (scored) {
  gameState.score++;
  if (gameState.score % CONFIG.speedMilestone === 0) {
    gameState.scrollSpeed = Math.min(
      gameState.scrollSpeed + CONFIG.speedIncrement,
      CONFIG.maxSpeed
    );
  }
}
```

Rules:
- Speed increases only on **exact multiples** of `CONFIG.speedMilestone` (5) — not every point.
- Speed is **clamped to `CONFIG.maxSpeed`** (300 px/s) — never exceeds it regardless of score.
- Pipe spacing stays constant regardless of speed — the distance between pipes is fixed at `CONFIG.spacing` (350px) in screen space, so faster speed means pipes arrive more frequently in time but not more crowded visually.
- If `acquirePipe()` returns `null` (pool exhausted), skip the spawn silently — do not throw or create a new object.
