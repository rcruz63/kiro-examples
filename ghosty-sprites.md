# Ghosty Sprite Specification

## Overview

Ghosty is the player-controlled ghost character in Flappy Kiro. All animation frames are packed into a single horizontal spritesheet (`assets/ghosty-sheet.png`). The Renderer selects the correct frame by offsetting the `drawImage` source x-coordinate.

The existing `assets/ghosty.png` is used as a **fallback** when the spritesheet is unavailable.

---

## Sprite Dimensions

| Property | Value |
|---|---|
| Frame width | 32 px |
| Frame height | 32 px |
| Spritesheet layout | Horizontal strip |
| Total frames | 7 (3 idle + 2 flap + 2 death) |
| Spritesheet width | 224 px (7 × 32) |
| Spritesheet height | 32 px |
| File | `assets/ghosty-sheet.png` |
| Fallback | `assets/ghosty.png` (single frame, any size) |

---

## Hitbox

| Property | Value |
|---|---|
| Shape | Circle |
| Radius | 12 px |
| Centre | Sprite centre (16, 16) |
| Notes | Intentionally smaller than the 32×32 frame for forgiving collision |

The hitbox circle sits entirely within the sprite bounding box, leaving a 4px margin on all sides.

```
┌────────────────────────────────┐
│  32×32 px sprite frame         │
│                                │
│     ┌──────────────┐           │
│     │  ○  12px r   │           │
│     │    hitbox    │           │
│     └──────────────┘           │
│                                │
└────────────────────────────────┘
  ← 4px margin on all sides →
```

---

## Animation States

### Idle (frames 0–2)

Played while the game is in `Idle_State` (main menu). Loops continuously at **8 FPS** (one frame every 7.5 game frames at 60 FPS).

| Frame index | Source x | Description |
|---|---|---|
| 0 | 0 | Neutral — ghost floating, eyes open |
| 1 | 32 | Slight upward bob — body slightly raised |
| 2 | 64 | Slight downward bob — body slightly lowered |

Loop: 0 → 1 → 2 → 1 → 0 → …

---

### Flap (frames 3–4)

Triggered on each flap input. Plays **once** (no loop) at **24 FPS**, then returns to the last idle or falling frame. Lasts ~2 game frames at 60 FPS.

| Frame index | Source x | Description |
|---|---|---|
| 3 | 96 | Flap start — body compressed, arms/tails up |
| 4 | 128 | Flap peak — body elongated upward, arms spread |

The Renderer applies a −25° rotation on frame 3 and gradually rotates back as velocity decreases (handled by Physics_Engine, not the spritesheet).

---

### Falling (no dedicated frame)

When `vy > 0` (falling) and no flap animation is playing, the Renderer uses **idle frame 0** and rotates it progressively toward +90° via the Physics_Engine rotation value. No additional spritesheet frame is needed.

---

### Death (frames 5–6)

Triggered when transitioning to `Dead_State`. Plays **once** at **12 FPS**, then freezes on the last frame until the Game_Over_Screen appears.

| Frame index | Source x | Description |
|---|---|---|
| 5 | 160 | Impact flash — white/pale ghost, wide eyes, startled |
| 6 | 192 | Tumble — ghost spinning, eyes closed or X'd |

The Renderer uses frame 5 during the 3-frame white flash phase, then frame 6 during the 20-frame tumble phase (with progressive rotation applied on top).

---

## Renderer Integration

```javascript
// Frame source coordinates (x offset into the spritesheet)
const FRAMES = {
  idle:  [0, 32, 64],   // 3 idle frames
  flap:  [96, 128],     // 2 flap frames
  death: [160, 192],    // 2 death frames
};

// Drawing a frame:
ctx.drawImage(
  assets.ghostySheet,   // spritesheet image
  frameX, 0,            // source x, y
  32, 32,               // source width, height
  ghosty.x - 16,        // dest x (centred on hitbox)
  renderY   - 16,       // dest y (centred, interpolated)
  32, 32                // dest width, height
);
```

When `assets.ghostySheet` is `null` (spritesheet not yet available), the Renderer falls back to `assets/ghosty.png` drawn at the same position, or a white filled circle of radius 16 px if both are null.

---

## Asset Status

| File | Status | Notes |
|---|---|---|
| `assets/ghosty.png` | ✅ Exists | Single frame; used as fallback |
| `assets/ghosty-sheet.png` | ❌ Needs to be created | 224×32 px, 7 frames as above |

The game is fully playable with only `assets/ghosty.png`. The spritesheet unlocks frame animations but is not required for MVP.

---

## Art Guidelines

- **Style**: Simple, rounded ghost silhouette; retro/cute aesthetic consistent with the sketchy background
- **Palette**: White or off-white body, dark eyes, semi-transparent edges welcome
- **Background**: Transparent PNG (no background fill in any frame)
- **Eye expressions**: Open/friendly for idle and flap; wide/startled for death frame 5; closed/X for death frame 6
- **Consistency**: All 7 frames must share the same body centre position (16, 16) so the hitbox stays aligned across frames
