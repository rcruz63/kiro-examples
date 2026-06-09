# Flappy Kiro — Visual & Audio Design Standards

These standards govern all rendering, animation, particle effects, audio, and UI feedback in Flappy Kiro. They complement `game-coding-standards.md` (which covers code patterns and performance) and `ghosty-sprites.md` (which defines sprite frame layout).

---

## 1. Sprite Rendering

### Spritesheet atlas usage

All Ghosty frames are packed into a single horizontal atlas (`assets/ghosty-sheet.png`, 224×32px). Use the source-rect form of `drawImage` to select the correct frame — never load separate images per frame:

```javascript
// CORRECT — single atlas, offset source x
ctx.drawImage(
  assets.ghostySheet,     // atlas image
  frameX, 0,              // source x offset, y=0 (single row)
  32, 32,                 // source width, height (one frame)
  ghosty.cx - 16,         // dest x (centred on hitbox)
  renderY - 16,           // dest y (centred, sub-frame interpolated)
  32, 32                  // dest width, height (1:1, no scaling)
);

// AVOID — loading separate images per state
const idleImg = new Image(); idleImg.src = 'ghosty-idle.png';
const flapImg = new Image(); flapImg.src = 'ghosty-flap.png';
```

### Frame selection map

```javascript
const SPRITE_FRAMES = {
  idle:  [0, 32, 64],    // source x offsets for idle frames 0-2
  flap:  [96, 128],      // source x offsets for flap frames 3-4
  death: [160, 192],     // source x offsets for death frames 5-6
};
```

Select the active frame based on game and animation state:

```javascript
function getGhostyFrameX(ghosty, gameState) {
  if (gameState.state === 'dead') {
    return ghosty.flashFrames > 0
      ? SPRITE_FRAMES.death[0]   // frame 5: white flash
      : SPRITE_FRAMES.death[1];  // frame 6: tumble
  }
  if (ghosty.flapAnimFrame > 0) {
    const idx = ghosty.flapAnimFrame > 1 ? 0 : 1;  // 2-frame sequence
    return SPRITE_FRAMES.flap[idx];
  }
  // Idle loop at 8 FPS (one frame every 7.5 game frames at 60 FPS)
  const idleIdx = Math.floor((gameState.frameCount / 7.5) % 3);
  return SPRITE_FRAMES.idle[idleIdx];
}
```

### Fallback chain

Always render something — never skip Ghosty entirely:

```javascript
if (assets.ghostySheet) {
  // Primary: spritesheet with animation frames
  ctx.drawImage(assets.ghostySheet, frameX, 0, 32, 32, dx, dy, 32, 32);
} else if (assets.ghostyImage) {
  // Secondary: single ghosty.png (no animation)
  ctx.drawImage(assets.ghostyImage, dx, dy, 32, 32);
} else {
  // Tertiary: white circle (no assets at all)
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(ghosty.cx, renderY, 16, 0, Math.PI * 2);
  ctx.fill();
}
```

### Sprite rotation

Apply rotation via `ctx.save()` / `ctx.translate()` / `ctx.rotate()` / `ctx.restore()`. Rotate around the sprite centre, not the top-left corner:

```javascript
ctx.save();
ctx.translate(ghosty.cx, renderY);          // move origin to sprite centre
ctx.rotate(ghosty.rotation * Math.PI / 180); // convert degrees to radians
ctx.drawImage(
  assets.ghostySheet,
  frameX, 0, 32, 32,
  -16, -16, 32, 32     // draw centred on the translated origin
);
ctx.restore();
```

This is one of the two permitted `ctx.save()`/`ctx.restore()` calls per frame (the other wraps screen shake).

---

## 2. Ghosty Animations

### Idle bob (Idle_State)

- Plays continuously while in `Idle_State`
- Loops frames 0 → 1 → 2 → 1 → 0 at **8 FPS** (one frame every 7.5 game frames)
- Use `gameState.frameCount` to drive timing (increments only in `Idle_State`)
- No rotation applied during idle

### Flap sequence (Active_State)

- Triggered by every flap input
- Plays frames 3 → 4 **once** at ~24 FPS (2 game frames total), then returns to falling pose
- Track with a `flapAnimFrame` counter (starts at 2, decrements each frame):

```javascript
// On flap:
ghosty.flapAnimFrame = 2;
ghosty.rotation = CONFIG.rotationUp;  // -25°

// Each frame in update():
if (ghosty.flapAnimFrame > 0) ghosty.flapAnimFrame--;
```

### Falling pose

- No dedicated frame — uses idle frame 0 with progressive rotation from Physics_Engine
- Rotation increases 180°/s toward +90° (nose-down) while `vy > 0`

### Death sequence (Dead_State)

- **Phase 1 — White flash** (3 frames): use spritesheet frame 5; optionally override with `fillStyle = '#FFFFFF'` for a full-white flash effect
- **Phase 2 — Tumble** (20 frames): use spritesheet frame 6; Physics_Engine applies +15°/frame rotation on top of current angle
- **Phase 3 — Freeze**: hold final rotation angle; show Game_Over_Screen overlay

```javascript
// VFX update each frame after collision:
if (ghosty.flashFrames > 0) {
  ghosty.flashFrames--;
} else if (ghosty.deathAnimFrames > 0) {
  ghosty.rotation += 15;   // degrees/frame — intentionally frame-rate dependent for drama
  ghosty.deathAnimFrames--;
} else {
  // Show game over overlay
}
```

### Invincibility visual

- While `invincibilityFrames > 0`: render Ghosty at 50% opacity
- Apply before drawing, restore after:

```javascript
if (ghosty.invincibilityFrames > 0) ctx.globalAlpha = 0.5;
// ... draw Ghosty ...
ctx.globalAlpha = 1.0;  // always restore explicitly
```

---

## 3. Background and Parallax

### Sky background

A single `fillRect` covers the entire canvas each frame. No gradient, no pattern — solid flat colour for the retro aesthetic:

```javascript
ctx.fillStyle = CONFIG.bgColor;   // '#87CEEB'
ctx.fillRect(0, 0, CONFIG.width, CONFIG.height);
```

### Parallax cloud layers

Clouds are decorative only — they do not affect gameplay. Rules:

- 8 clouds initialised at startup with random positions, sizes, and opacities
- Opacity range: **0.3–0.8** (semi-transparent, never fully opaque)
- Scroll speed is **directly proportional to opacity**: `cloud.speed = cloud.opacity * 2` (px/s per unit — multiply by `dt` for time-based movement)
- Lower opacity = slower scroll = appears further away — this is the parallax effect
- Clouds wrap when `cloud.x + cloud.width < 0` → reset to `cloud.x = CONFIG.width`
- Clouds scroll in `Active_State` only; frozen in `Paused_State` and `Dead_State`; slowly drift in `Idle_State`

```javascript
// Initialise (once at startup)
const clouds = Array.from({ length: 8 }, () => ({
  x:       Math.random() * CONFIG.width,
  y:       20 + Math.random() * 300,
  width:   60 + Math.random() * 80,
  height:  30 + Math.random() * 40,
  opacity: 0.3 + Math.random() * 0.5,   // 0.3–0.8
  get speed() { return this.opacity * 2; }
}));

// Update (each active frame)
for (let i = 0; i < clouds.length; i++) {
  clouds[i].x -= clouds[i].speed * dt;
  if (clouds[i].x + clouds[i].width < 0) clouds[i].x = CONFIG.width;
}

// Render (batch all clouds at once)
for (let i = 0; i < clouds.length; i++) {
  ctx.globalAlpha = clouds[i].opacity;
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.roundRect(clouds[i].x, clouds[i].y, clouds[i].width, clouds[i].height, 12);
  ctx.fill();
}
ctx.globalAlpha = 1.0;  // restore after cloud batch
```

### Pipe wall rendering

Pipes are solid green rectangles with a darker cap at the gap edge for depth:

```javascript
// Set once for the entire pipe batch
ctx.fillStyle = CONFIG.pipeColor;   // '#4CAF50'

for (let i = 0; i < pipePool.length; i++) {
  const pipe = pipePool[i];
  if (!pipe.active) continue;

  // Top pipe body
  ctx.fillRect(pipe.x, 0, CONFIG.pipeWidth, pipe.gapTop);

  // Top pipe cap (slightly darker, 8px tall)
  ctx.fillStyle = '#388E3C';
  ctx.fillRect(pipe.x - 4, pipe.gapTop - 8, CONFIG.pipeWidth + 8, 8);
  ctx.fillStyle = CONFIG.pipeColor;  // restore for next pipe body

  // Bottom pipe body
  ctx.fillRect(pipe.x, pipe.gapBottom, CONFIG.pipeWidth, CONFIG.height - CONFIG.scoreBarHeight - pipe.gapBottom);

  // Bottom pipe cap
  ctx.fillStyle = '#388E3C';
  ctx.fillRect(pipe.x - 4, pipe.gapBottom, CONFIG.pipeWidth + 8, 8);
  ctx.fillStyle = CONFIG.pipeColor;
}
```

---

## 4. Particle Effects

### Ghost trail

One particle spawned per frame at Ghosty's position while `Active_State`:

```javascript
// Spawn (each active frame)
const p = acquireParticle();
if (p) {
  p.x      = ghosty.cx;
  p.y      = ghosty.cy;
  p.radius = 3 + Math.random() * 2;     // 3–5px
  p.life   = CONFIG.particleLifeDuration * CONFIG.targetFps;  // frames (~20 at 60 FPS)
  p.maxLife = p.life;
  p.vy     = -15;   // px/s upward drift
  p.active = true;
}

// Update (each frame, all particles)
for (let i = 0; i < particlePool.length; i++) {
  const p = particlePool[i];
  if (!p.active) continue;
  p.y    += p.vy * dt;
  p.life -= 1;
  if (p.life <= 0) p.active = false;
}

// Render (batch after setting fillStyle once)
ctx.fillStyle = '#FFFFFF';
for (let i = 0; i < particlePool.length; i++) {
  const p = particlePool[i];
  if (!p.active) continue;
  ctx.globalAlpha = p.life / p.maxLife;  // fade out linearly
  ctx.beginPath();
  ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
  ctx.fill();
}
ctx.globalAlpha = 1.0;
```

### Score indicators (+1 floaters)

Spawned once per score increment at Ghosty's position:

```javascript
// Spawn (on score increment)
const ind = acquireIndicator();
if (ind) {
  ind.x       = ghosty.cx;
  ind.y       = ghosty.cy - 20;
  ind.life    = CONFIG.scoreIndicatorDuration * CONFIG.targetFps;  // ~30 frames
  ind.maxLife = ind.life;
  ind.active  = true;
}

// Update + Render (each frame)
ctx.font = '16px monospace';
ctx.fillStyle = '#FFD700';
for (let i = 0; i < indicatorPool.length; i++) {
  const ind = indicatorPool[i];
  if (!ind.active) continue;
  ind.y    -= 2 * dt * 60;   // 2px/frame upward drift, time-normalised
  ind.life -= 1;
  if (ind.life <= 0) { ind.active = false; continue; }
  ctx.globalAlpha = ind.life / ind.maxLife;
  ctx.fillText('+1', ind.x - 8, ind.y);
}
ctx.globalAlpha = 1.0;
```

---

## 5. Screen Shake

Applied as a canvas-level `translate` wrapping the entire draw pass. Linear decay — strongest at start, zero at end:

```javascript
// On collision: initialise
gameState.shakeFrames     = Math.round(CONFIG.shakeDuration * CONFIG.targetFps);  // ~12
gameState.shakeTotalFrames = gameState.shakeFrames;

// Each VFX update frame:
if (gameState.shakeFrames > 0) {
  const mag = CONFIG.shakeMagnitude * (gameState.shakeFrames / gameState.shakeTotalFrames);
  gameState.shakeX = (Math.random() * 2 - 1) * mag;
  gameState.shakeY = (Math.random() * 2 - 1) * mag;
  gameState.shakeFrames--;
} else {
  gameState.shakeX = 0;
  gameState.shakeY = 0;
}

// In Renderer.draw() — outermost save/restore:
ctx.save();
ctx.translate(gameState.shakeX, gameState.shakeY);
// ... draw everything ...
ctx.restore();
```

Rules:
- Screen shake affects **everything** including the score bar — do not exclude any layer.
- Use linear decay, not random magnitude — this avoids the jarring "pop" when shake ends.
- Reset `shakeX`/`shakeY` to exactly `0` when done — do not let floating-point drift accumulate.

---

## 6. UI Overlay Rendering

### Common overlay pattern

All overlays use the same semi-transparent background approach:

```javascript
function drawOverlay(ctx, alpha = 0.45) {
  ctx.fillStyle = `rgba(0, 0, 0, ${alpha})`;
  ctx.fillRect(0, 0, CONFIG.width, CONFIG.height - CONFIG.scoreBarHeight);
}
```

Draw the overlay fill first, then text on top. Never set `globalAlpha` for overlays — use `rgba()` in `fillStyle` directly to avoid affecting other draw calls.

### Text rendering conventions

| Element | Font | Size | Colour | Alignment |
|---|---|---|---|---|
| Title "FLAPPY KIRO" | monospace, bold | 36px | `#FFFFFF` | centre |
| "GAME OVER" | monospace, bold | 36px | `#E74C3C` | centre |
| Score value | monospace | 24px | `#FFFFFF` | centre |
| Best score | monospace | 20px | `#FFD700` | centre |
| "NEW BEST!" | monospace, bold | 20px | `#FFD700` | centre |
| Instructions | monospace | 16px | `#FFFFFF` | centre |
| Score bar | monospace | 18px | `#FFFFFF` | centre |
| Live score (in-game) | monospace, bold | 28px | `#FFFFFF` | left (x=16) |

Always set `ctx.textAlign = 'center'` and `ctx.textBaseline = 'middle'` before drawing centred text, then restore defaults.

### Pulsing instruction text

Instructions pulse between 100% and 40% opacity to draw the player's attention:

```javascript
// In Renderer.draw():
const pulse = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(gameState.frameCount * 0.07));
ctx.globalAlpha = pulse;
ctx.fillText('Tap or press Space to start', CONFIG.width / 2, 420);
ctx.globalAlpha = 1.0;
```

### Score bar

Always drawn last in the overlay stack, **below** the canvas shake transform so it stays anchored:

```javascript
// Score bar — always visible, anchored to bottom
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
```

---

## 7. Audio-Visual Integration

### Sound trigger points

| Event | Sound | Trigger location |
|---|---|---|
| Flap input (Active_State only) | `jumpSound` | `InputHandler`, after `applyFlap` |
| Pipe passage scored | `scoreSound` | `ScoreManager.checkPassage()` |
| Collision → Dead_State | `gameOverSound` | State transition handler |
| Active_State start | `music` play | State transition handler |
| Pause / Dead | `music` pause | State transition handler |
| Resume from pause | `music` resume | State transition handler |

### Audio playback helper

Restart short sounds from the beginning on each trigger (prevents flap sound cutting out on rapid flaps):

```javascript
function playSound(buffer, audioCtx) {
  if (!buffer || !audioCtx) return;
  if (audioCtx.state === 'suspended') audioCtx.resume();
  const source = audioCtx.createBufferSource();
  source.buffer = buffer;
  source.connect(audioCtx.destination);
  source.start(0);   // always from the beginning
}
```

For background music, use an `<audio>` element rather than Web Audio API (simpler looping control):

```javascript
// On Active_State start:
if (assets.music) {
  assets.music.volume  = CONFIG.musicVolume;
  assets.music.loop    = true;
  assets.music.currentTime = 0;   // restart from beginning each new session
  assets.music.play().catch(() => {});   // swallow autoplay policy rejection silently
}
```

### Autoplay gate

Browser autoplay policy blocks audio until a user gesture. Gate all audio behind a flag:

```javascript
// Set on first user interaction (any event in InputHandler):
if (!gameState.audioUnlocked) {
  gameState.audioUnlocked = true;
  audioCtx = new (window.AudioContext || window.webkitAudioContext)();
}

// In playSound():
if (!gameState.audioUnlocked) return;  // silently skip if not unlocked
```

### Audio-visual synchronisation

Screen shake and `gameOverSound` must trigger in the **same frame** as the Dead_State transition — never defer one and not the other:

```javascript
function transitionToDead() {
  gameState.state          = 'dead';
  gameState.shakeFrames    = Math.round(CONFIG.shakeDuration * CONFIG.targetFps);
  gameState.shakeTotalFrames = gameState.shakeFrames;
  gameState.flashFrames    = 3;
  gameState.deathAnimFrames = 20;
  playSound(assets.gameOverSound, audioCtx);   // same frame, not deferred
  if (assets.music) assets.music.pause();
}
```
