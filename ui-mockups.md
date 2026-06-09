# UI Mockups — Flappy Kiro

All screens render on a 480×640px canvas. The bottom 40px is always occupied by the Score_Bar. Overlays are drawn on top of the game world (which continues to render in the background during Idle and Dead states for visual continuity).

> **Note on buttons**: Flappy Kiro uses a single-input control scheme (tap/click/space = flap). There are no clickable buttons — all state transitions are triggered by a flap input. A "High Scores" button/screen is not part of the current design; the best score is displayed inline on the main menu and game over screen. Adding a dedicated high scores screen would require a new game state.

---

## 1. Main Menu (Idle_State)

Displayed on page load and after restarting from the game over screen.

```
┌────────────────────────────────────────────────┐  y=0
│                                                │
│         ░░░░░░░░   ░░░░░░░░░░░░░░             │  ← clouds (parallax, semi-transparent)
│                                                │
│                                                │
│  ┌──────────────────────────────────────────┐  │
│  │          F L A P P Y  K I R O           │  │  ← title, large retro font, white
│  │                                          │  │     centred at y≈180
│  └──────────────────────────────────────────┘  │
│                                                │
│                  👻                            │  ← Ghosty idle animation (centred)
│                                                │     y≈300, bobbing gently
│                                                │
│  ┌──────────────────────────────────────────┐  │
│  │       Tap or press Space to start        │  │  ← instruction, small font, white
│  └──────────────────────────────────────────┘  │     centred at y≈420, pulses opacity
│                                                │
│  ┌──────────────────────────────────────────┐  │
│  │               Best: 0                   │  │  ← high score, gold/yellow text
│  └──────────────────────────────────────────┘  │     centred at y≈460
│                                                │
│                                                │
├────────────────────────────────────────────────┤  y=600
│             Score: 0 | High: 0                 │  ← Score_Bar (40px, dark strip)
└────────────────────────────────────────────────┘  y=640
```

### Element Specifications

| Element | Position | Font / Style | Notes |
|---|---|---|---|
| Title "FLAPPY KIRO" | Centre x, y≈180 | Bold, monospace, 36px, white | Letter-spaced |
| Ghosty sprite | Centre x, y≈300 | 32×32px | Idle animation loop (frames 0–2) |
| Instruction text | Centre x, y≈420 | Monospace, 16px, white | Pulses between 100% and 40% opacity every 60 frames |
| Best score | Centre x, y≈460 | Monospace, 18px, `#FFD700` (gold) | Hidden if highScore === 0 |
| Score_Bar | Full width, y=600–640 | Monospace, 18px, white on `#2C3E50` | Always visible |

---

## 2. In-Game HUD (Active_State)

No overlay — the HUD is the Score_Bar at the bottom plus a live score display in the top-left corner.

```
┌────────────────────────────────────────────────┐  y=0
│  5                                             │  ← live score (top-left, large)
│                                                │     y≈30, x=16, white, semi-transparent bg
│         ░░░░   ░░░░░░░░░░░░░░                 │  ← clouds scrolling
│                                                │
│  ║║║                         ║║║              │  ← pipes
│                                                │
│              👻                               │  ← Ghosty with particle trail
│  ║║║                         ║║║              │
│                                                │
│                                                │
│  Invincibility indicator (first 90 frames):   │
│  ┌──────────────────────────────────────────┐  │
│  │  ✦ GO! ✦  (fades out at 1.5s)           │  │  ← small text, centre-top, y≈60
│  └──────────────────────────────────────────┘  │     visible only during invincibility window
│                                                │
├────────────────────────────────────────────────┤  y=600
│            Score: 5 | High: 12                 │  ← Score_Bar, updates live each frame
└────────────────────────────────────────────────┘  y=640
```

### Element Specifications

| Element | Position | Font / Style | Notes |
|---|---|---|---|
| Live score | x=16, y=30 | Bold, monospace, 28px, white | Semi-transparent dark background pill behind text |
| Score_Bar | Full width, y=600–640 | Monospace, 18px, white on `#2C3E50` | "Score: X \| High: Y" |
| Invincibility hint | Centre x, y≈60 | Monospace, 14px, `#FFD700` | Visible only while `invincibilityFrames > 0`; fades out |
| "+1" indicators | Ghosty position | Monospace, 16px, `#FFD700` | Floats up 2px/frame, fades over 0.5s |
| Particle trail | Behind Ghosty | White circles r=3–5px | Fades over 0.33s |

---

## 3. Pause Screen (Paused_State)

A semi-transparent dark overlay covers the game world. The game world is frozen but still visible underneath.

```
┌────────────────────────────────────────────────┐  y=0
│▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓│
│▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓│  ← rgba(0,0,0,0.5) overlay
│▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓│
│▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓│
│▓▓▓▓                                      ▓▓▓▓│
│▓▓▓▓               ⏸ PAUSED              ▓▓▓▓│  ← centred, y≈260, monospace 32px, white
│▓▓▓▓                                      ▓▓▓▓│
│▓▓▓▓     Press Escape or P to resume      ▓▓▓▓│  ← centred, y≈310, monospace 16px, white
│▓▓▓▓                                      ▓▓▓▓│
│▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓│
│▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓│
│▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓│
├────────────────────────────────────────────────┤  y=600
│            Score: 5 | High: 12                 │  ← Score_Bar still visible
└────────────────────────────────────────────────┘  y=640
```

### Element Specifications

| Element | Position | Font / Style | Notes |
|---|---|---|---|
| Overlay | Full canvas | `rgba(0,0,0,0.5)` fill | Covers game world |
| "PAUSED" | Centre x, y≈260 | Bold, monospace, 32px, white | `⏸` character optional |
| Resume instruction | Centre x, y≈310 | Monospace, 16px, `rgba(255,255,255,0.8)` | Static — no pulse |
| Score_Bar | Full width, y=600–640 | Unchanged | Preserved through overlay |

---

## 4. Game Over Screen (Dead_State)

Displayed after the death animation completes (~23 frames / ~0.38s after collision).

```
┌────────────────────────────────────────────────┐  y=0
│                                                │
│         ░░░░░░░░   ░░░░░░░░░░░░░░             │  ← game world still visible (frozen)
│                                                │
│  ║║║                         ║║║              │  ← pipes frozen in last position
│                                                │
│              💀                               │  ← Ghosty on death frame 6 (tumbled)
│  ║║║                         ║║║              │
│                                                │
│  ┌──────────────────────────────────────────┐  │
│  │              GAME OVER                  │  │  ← y≈210, red-orange, monospace 36px
│  ├──────────────────────────────────────────┤  │
│  │             Score:  7                   │  │  ← y≈270, white, monospace 24px
│  │             Best:  12                   │  │  ← y≈305, gold, monospace 20px
│  │                                          │  │
│  │  (NEW BEST! shown here when score=best) │  │  ← y≈305, gold, monospace 20px
│  │                                          │  │     replaces "Best: X" line
│  ├──────────────────────────────────────────┤  │
│  │    Tap or press Space to restart         │  │  ← y≈370, white, 16px, pulses
│  └──────────────────────────────────────────┘  │
│                                                │
├────────────────────────────────────────────────┤  y=600
│            Score: 7 | High: 12                 │  ← Score_Bar (preserved final score)
└────────────────────────────────────────────────┘  y=640
```

### Element Specifications

| Element | Position | Font / Style | Notes |
|---|---|---|---|
| "GAME OVER" | Centre x, y≈210 | Bold, monospace, 36px, `#E74C3C` (red) | Slide-in from top optional |
| "Score: X" | Centre x, y≈270 | Monospace, 24px, white | Final score from current session |
| "Best: X" | Centre x, y≈305 | Monospace, 20px, `#FFD700` (gold) | Shown when score < highScore |
| "NEW BEST!" | Centre x, y≈305 | Monospace, 20px, `#FFD700`, bold | Replaces "Best: X" when score === highScore |
| Restart instruction | Centre x, y≈370 | Monospace, 16px, white | Pulses opacity 100%↔40% every 60 frames |
| Score_Bar | Full width, y=600–640 | Unchanged | Shows final score |

---

## 5. Screen Shake (collision VFX)

Not a separate screen — a canvas-level translation applied during the transition into Dead_State.

- Duration: 0.2s (12 frames at 60 FPS)
- Magnitude: ±8px on both axes, random each frame
- Easing: linear decay (magnitude reduces each frame: `8 * (framesRemaining / 12)`)
- Applied via `ctx.save()` → `ctx.translate(shakeX, shakeY)` → draw everything → `ctx.restore()`

---

## Colour Palette

| Role | Hex | Usage |
|---|---|---|
| Sky background | `#87CEEB` | Canvas background fill |
| Score bar | `#2C3E50` | Bottom strip background |
| Pipe green | `#4CAF50` | Pipe fill colour |
| White | `#FFFFFF` | Text, Ghosty, clouds |
| Gold | `#FFD700` | High score, "+1" indicators, invincibility hint |
| Red | `#E74C3C` | "GAME OVER" title |
| Overlay dark | `rgba(0,0,0,0.5)` | Pause overlay |
| Overlay medium | `rgba(0,0,0,0.3)` | Semi-transparent text backgrounds |
