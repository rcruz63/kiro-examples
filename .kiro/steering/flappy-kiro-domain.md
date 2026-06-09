# Flappy Kiro — Domain Logic Standards

These standards govern game state management, session lifecycle, scoring, difficulty progression, obstacle generation, Ghosty behaviour, and collision responses. They complement `game-coding-standards.md` (code patterns) and `visual-design.md` (rendering).

---

## 1. Game State Machine

### Valid states

```
'idle'   → waiting for first input; main menu shown
'active' → game loop running; Ghosty in motion
'paused' → game loop frozen; pause overlay shown
'dead'   → collision occurred; death animation playing; game over screen shown
```

### Transition table

| From | Input / Event | To | Side effects |
|---|---|---|---|
| `idle` | flap | `active` | Set invincibility window; start music; hide overlay |
| `active` | flap | `active` | Apply flap velocity; play jump sound |
| `active` | Esc / P | `paused` | Freeze updates; pause music |
| `active` | collision | `dead` | Trigger death animation; screen shake; play game over sound; pause music |
| `paused` | Esc / P | `active` | Resume updates; resume music |
| `dead` | flap | `idle` | Reset all game-world state; reset score |

Any input not in this table is **silently ignored** — no error, no log.

### State transition function

Centralise all transitions in a single `transitionTo(newState)` function. Never mutate `gameState.state` directly elsewhere:

```javascript
function transitionTo(newState) {
  const prev = gameState.state;
  gameState.state = newState;

  if (newState === 'active' && prev === 'idle') {
    resetSession();
    setInvincibilityWindow();
    startMusic();
  } else if (newState === 'active' && prev === 'paused') {
    resumeMusic();
  } else if (newState === 'paused') {
    pauseMusic();
  } else if (newState === 'dead') {
    triggerDeathSequence();
    pauseMusic();
    ScoreManager.finalise();
  } else if (newState === 'idle' && prev === 'dead') {
    ScoreManager.reset();
    stopMusic();
  }
}
```

---

## 2. Session Lifecycle

### Session start (`idle` → `active`)

A new session resets all game-world state. The high score is **never** reset on session start:

```javascript
function resetSession() {
  // Ghosty
  gameState.ghosty.x              = CONFIG.width * 0.25;   // fixed horizontal position
  gameState.ghosty.y              = (CONFIG.height - CONFIG.scoreBarHeight) / 2;
  gameState.ghosty.prevY          = gameState.ghosty.y;
  gameState.ghosty.vy             = 0;
  gameState.ghosty.rotation       = 0;
  gameState.ghosty.flapAnimFrame  = 0;
  gameState.ghosty.flashFrames    = 0;
  gameState.ghosty.deathAnimFrames = 0;

  // Pipes — release all back to pool
  for (let i = 0; i < pipePool.length; i++) pipePool[i].active = false;

  // Particles + indicators — release all
  for (let i = 0; i < particlePool.length; i++) particlePool[i].active = false;
  for (let i = 0; i < indicatorPool.length; i++) indicatorPool[i].active = false;

  // Scroll speed — reset to initial
  gameState.scrollSpeed        = CONFIG.initialSpeed;
  gameState.lastSpawnX         = Config.width;

  // Score — reset current; preserve highScore
  gameState.score              = 0;

  // Shake
  gameState.shakeFrames        = 0;
  gameState.shakeX             = 0;
  gameState.shakeY             = 0;

  // Frame counter
  gameState.frameCount         = 0;
}
```

### Session end (`active` → `dead`)

The score is preserved at its final value for display on the game over screen. The high score is updated immediately if beaten:

```javascript
// In ScoreManager.finalise():
function finalise() {
  if (gameState.score > gameState.highScore) {
    gameState.highScore = gameState.score;
    try {
      localStorage.setItem('flappyKiroHighScore', gameState.highScore);
    } catch (e) {
      console.error('localStorage write failed:', e);
    }
  }
}
```

### Restart (`dead` → `idle`)

Restarting transitions to `idle`, not directly to `active`. This forces the player to see the main menu (with updated high score) before the next session begins:

```javascript
// On flap in 'dead' state:
ScoreManager.reset();       // score = 0 (highScore unchanged)
transitionTo('idle');       // show main menu, NOT transitionTo('active')
```

---

## 3. Score Persistence

### localStorage contract

| Key | Type | Valid values | Default |
|---|---|---|---|
| `flappyKiroHighScore` | string (integer) | Non-negative integer string | `"0"` |

Read on page load, write immediately when beaten mid-session:

```javascript
// Read (in ScoreManager.init()):
function init() {
  let stored;
  try { stored = localStorage.getItem('flappyKiroHighScore'); } catch (e) { stored = null; }
  const parsed = parseInt(stored, 10);
  gameState.highScore = (Number.isInteger(parsed) && parsed >= 0) ? parsed : 0;
}

// Write (in ScoreManager.checkPassage(), not deferred to session end):
if (gameState.score > gameState.highScore) {
  gameState.highScore = gameState.score;
  try {
    localStorage.setItem('flappyKiroHighScore', String(gameState.highScore));
  } catch (e) {
    console.error('High score save failed:', e);
    // Non-fatal — score still displays correctly in-session
  }
}
```

### Score increment rules

- Increment by exactly **1** when Ghosty's leading edge (`ghosty.cx + CONFIG.hitboxRadius`) crosses a pipe's trailing edge (`pipe.x + CONFIG.pipeWidth`)
- Each pipe has a `scored: boolean` flag — set to `true` on increment to prevent double-counting
- Never increment during `paused` state — `ScoreManager.checkPassage()` is skipped when not `active`
- Never increment during the invincibility window (scoring is independent of invincibility — a pipe can be scored while Ghosty is invincible)

```javascript
// In ScoreManager.checkPassage(ghosty, pipes):
for (let i = 0; i < pipes.length; i++) {
  const pipe = pipes[i];
  if (!pipe.active || pipe.scored) continue;
  if (ghosty.cx + CONFIG.hitboxRadius > pipe.x + CONFIG.pipeWidth) {
    pipe.scored = true;
    gameState.score++;
    onScoreIncrement();   // triggers sound, indicator, speed update
  }
}
```

---

## 4. Difficulty Progression

### Speed increase schedule

Scroll speed increases by a fixed increment every `CONFIG.speedMilestone` (5) points, capped at `CONFIG.maxSpeed`:

```javascript
// Applied in onScoreIncrement():
if (gameState.score % CONFIG.speedMilestone === 0) {
  gameState.scrollSpeed = Math.min(
    gameState.scrollSpeed + CONFIG.speedIncrement,   // +15 px/s
    CONFIG.maxSpeed                                   // 300 px/s
  );
}
```

Speed milestones and corresponding values at 60 FPS:

| Score | Speed (px/s) | px/frame |
|---|---|---|
| 0 | 120 | 2.0 |
| 5 | 135 | 2.25 |
| 10 | 150 | 2.5 |
| 15 | 165 | 2.75 |
| … | … | … |
| 60 | 300 (max) | 5.0 |

### Gap size

Gap size is **constant** at `CONFIG.gapSize` (140px) for the entire session — it does not shrink with difficulty. The challenge increase comes entirely from scroll speed, not narrowing gaps.

### Pipe spacing

Pipe spacing is **constant** at `CONFIG.spacing` (350px) in screen space. As scroll speed increases, pipes arrive more frequently in real time but visual spacing stays the same. This is intentional — denser pipes would feel unfair at high speeds.

---

## 5. Obstacle Generation

### Spawn trigger

Pipes spawn when the distance since the last spawn reaches `CONFIG.spacing`. Use a tracked `lastSpawnX` value that decrements with the scroll speed each frame:

```javascript
// Each active frame:
gameState.lastSpawnX -= gameState.scrollSpeed * dt;

if (gameState.lastSpawnX <= CONFIG.width - Config.spacing) {
  spawnPipe();
  gameState.lastSpawnX = CONFIG.width;
}
```

This is **distance-based**, not time-based or frame-based — spacing stays visually consistent at all speeds.

### Gap positioning algorithm

Gap centre is uniformly random within a safe band:

```javascript
function randomGapCentre() {
  const playableHeight = CONFIG.height - CONFIG.scoreBarHeight;  // 600px
  const minCentre = playableHeight * 0.25;   // 150px from top
  const maxCentre = playableHeight * 0.75;   // 450px from top
  return minCentre + Math.random() * (maxCentre - minCentre);
}
```

The safe band guarantees:
- Top pipe always has at least 150px of body (gap can't be flush to the ceiling)
- Bottom pipe always has at least 150px of body (gap can't be flush to the floor)
- Ghosty can always physically reach any gap centre without a perfect flap sequence

### Pipe acquisition from pool

Always use `acquirePipe()` — never create new objects:

```javascript
function spawnPipe() {
  const pipe = acquirePipe();
  if (!pipe) return;   // pool exhausted — skip silently, never throw

  const gapCentre  = randomGapCentre();
  pipe.x           = CONFIG.width;
  pipe.gapTop      = gapCentre - Config.gapSize / 2;
  pipe.gapBottom   = gapCentre + Config.gapSize / 2;
  pipe.scored      = false;
  pipe.active      = true;
}
```

If `acquirePipe()` returns `null`, skip the spawn. This is a graceful degradation — at max pool occupancy (5 active pipes), an 8-slot pool has 3 spare slots, so exhaustion should never occur in normal gameplay.

---

## 6. Ghosty Behaviour

### Horizontal position

Ghosty's horizontal position is **fixed** at `CONFIG.width * 0.25` (120px from left). Ghosty never moves horizontally — the world scrolls to the left instead. Never update `ghosty.x` after session start.

### Flap behaviour

A flap is an **unconditional velocity override** — it always sets `vy` to exactly `CONFIG.flapVelocity` regardless of current velocity. There is no "cooldown" between flaps. Rapid tapping produces rapid ascent, which is intentional and skill-rewarding.

### Ceiling behaviour

Ghosty cannot pass through the ceiling. On ceiling contact, velocity is killed (not bounced):

```javascript
if (ghosty.y - CONFIG.hitboxRadius < 0) {
  ghosty.y  = CONFIG.hitboxRadius;
  ghosty.vy = 0;   // no bounce — ceiling is a hard stop
}
```

This is handled by **Physics_Engine**, not Collision_Detector. It is a position clamp, not a collision event, so it does NOT trigger the death sequence.

### Invincibility window

On each new session start (`idle` → `active`), Ghosty receives an invincibility window:

```javascript
function setInvincibilityWindow() {
  ghosty.invincibilityFrames = Math.round(
    CONFIG.invincibilityDuration * CONFIG.targetFps   // 1.5s × 60 = 90 frames
  );
}
```

During the window:
- Collision detection runs but does **not** trigger death
- Ghosty renders at 50% opacity (visual cue to player)
- Scoring still works normally — passing a pipe while invincible increments the score
- Counter decrements every active frame, regardless of flap or position

---

## 7. Collision Responses

### Pipe collision → Dead_State

The canonical collision response sequence. All steps happen in the same frame:

```javascript
function handleCollision() {
  transitionTo('dead');
  // transitionTo handles: death animation init, screen shake, game over sound, music pause
}
```

The Collision_Detector only **detects** — it returns a boolean or boundary string. The Game_Loop calls `handleCollision()`. The Collision_Detector never mutates game state.

### Floor collision (`dead`)

Floor collision (Ghosty's bottom edge below Score_Bar top) triggers the same `handleCollision()` as pipe collision. There is no special floor behaviour — Ghosty does not land or bounce.

### Ceiling contact (NOT a collision)

Ceiling contact is a **position clamp** handled by Physics_Engine (see §6). It does not call `handleCollision()`. The player can flap against the ceiling without dying.

### Death animation sequence

```
Frame 0:     Collision detected → transitionTo('dead')
Frames 1–3:  flashFrames countdown (white flash, frame 5 of spritesheet)
Frames 4–23: deathAnimFrames countdown (tumble, frame 6, +15°/frame rotation)
Frame 24:    deathAnimFrames === 0 → display Game_Over_Screen overlay
```

The game loop continues ticking during the death animation (particles and shake still update). Only pipe scroll, physics update, collision detection, and scoring are suspended.

### Game over display

The Game_Over_Screen overlay appears only **after** the death animation completes (deathAnimFrames === 0 and flashFrames === 0). Showing it immediately on collision would clip the animation.

Content requirements:
- "GAME OVER" (always)
- "Score: [final score]" (always)
- "Best: [highScore]" — shown when `score < highScore`
- "NEW BEST!" — shown when `score === highScore` (replaces the Best line)
- "Tap or press Space to restart" (always, pulsing)
