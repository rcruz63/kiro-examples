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

### Subsystems as plain objects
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

## 4. Performance Guidelines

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

### Use object pools
Pipes, particles, and score indicators must use pre-allocated pools. Always acquire/release:

```javascript
function acquirePipe() {
  return pipePool.find(p => !p.active) ?? null;  // returns null if pool exhausted
}
function releasePipe(pipe) {
  pipe.active = false;
}
```

Never push to or splice from `pipePool` — it is fixed-size.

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

### Pre-declare loop variables outside the loop
```javascript
// CORRECT — declared once
let i, pipe, dx, dy;

for (i = 0; i < pipePool.length; i++) {
  pipe = pipePool[i];
  ...
}

// AVOID — `let` inside loop body re-declares each iteration
for (let i = 0; i < pipePool.length; i++) {
  let pipe = pipePool[i];
  ...
}
```

---

## 5. Asset Handling

- Always check for `null` before using any asset — the Asset_Loader sets unavailable assets to `null`:
  ```javascript
  // CORRECT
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

## 6. Code Organisation (within `index.html`)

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

## 7. Error Handling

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
