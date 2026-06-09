# Requirements Document

## Introduction

Flappy Kiro is a retro-styled, browser-based endless scroller game delivered as a minimal set of static files (targeting a single HTML file). The player guides a ghost character (Ghosty) through gaps between vertically-scrolling pipes. The game runs entirely in the browser using HTML5 Canvas, CSS, and vanilla JavaScript with no external frameworks. Audio feedback, persistent high scores, and a sketchy/retro visual aesthetic are core to the experience.

## Glossary

- **Game**: The Flappy Kiro browser application in its entirety.
- **Ghosty**: The player-controlled ghost character sprite rendered from `assets/ghosty.png`.
- **Pipe_Pair**: A pair of green pipes (one from the top, one from the bottom) with a gap between them through which Ghosty must fly.
- **Gap**: The vertical opening between the top and bottom pipe of a Pipe_Pair.
- **Cloud**: A decorative floating obstacle rendered in the background layer with a sketchy aesthetic.
- **Score**: The integer count of Pipe_Pairs successfully passed by Ghosty during the current session.
- **High_Score**: The highest Score ever achieved, persisted across sessions via `localStorage`.
- **Score_Bar**: The UI element at the bottom of the canvas displaying the current Score and High_Score.
- **Game_Loop**: The `requestAnimationFrame`-driven render and update cycle.
- **Canvas**: The HTML5 `<canvas>` element on which all game graphics are rendered.
- **Renderer**: The subsystem responsible for drawing all game elements to the Canvas.
- **Physics_Engine**: The subsystem responsible for applying gravity and velocity to Ghosty.
- **Input_Handler**: The subsystem that captures player input (click, tap, spacebar).
- **Collision_Detector**: The subsystem that checks for intersections between Ghosty and Pipe_Pairs or canvas boundaries.
- **Score_Manager**: The subsystem that tracks Score, updates High_Score, and persists to `localStorage`.
- **Asset_Loader**: The subsystem that preloads `assets/ghosty.png`, `assets/jump.wav`, and `assets/game_over.wav` before the game starts.
- **Jump_Sound**: The audio clip at `assets/jump.wav` played when Ghosty flaps.
- **Game_Over_Sound**: The audio clip at `assets/game_over.wav` played when the game ends.
- **Start_Screen**: The initial overlay shown before a game session begins.
- **Game_Over_Screen**: The overlay shown after Ghosty collides or goes out of bounds.
- **Active_State**: The game state in which the Game_Loop is running and Ghosty is in motion.
- **Idle_State**: The game state before a session starts (Start_Screen is shown).
- **Dead_State**: The game state immediately after a collision (Game_Over_Screen is shown).

---

## Requirements

### Requirement 1: Asset Loading

**User Story:** As a player, I want all game assets to be loaded before play begins, so that the game does not stutter or display broken graphics during a session.

#### Acceptance Criteria

1. WHEN the page loads, THE Asset_Loader SHALL preload `assets/ghosty.png`, `assets/jump.wav`, and `assets/game_over.wav` and SHALL NOT transition to the Idle_State until all load attempts have completed (success or failure).
2. IF any asset fails to load, THEN THE Asset_Loader SHALL log an error to the browser console that identifies the asset path and the reason for the failure, and SHALL continue to the Idle_State with the affected asset omitted.
3. WHEN an asset has been omitted due to a failed load, THE Asset_Loader SHALL mark that asset as unavailable so that all subsystems that reference it skip it silently without throwing a runtime error.

---

### Requirement 2: Game Rendering

**User Story:** As a player, I want a visually coherent retro/sketchy aesthetic, so that the game feels polished and thematically consistent.

#### Acceptance Criteria

1. THE Renderer SHALL fill the Canvas background with a solid light-blue colour (`#87CEEB` or equivalent).
2. THE Renderer SHALL draw Pipe_Pairs as filled green rectangles (`#4CAF50` or equivalent) with each pipe extending from the top or bottom edge of the Canvas to the corresponding edge of the Gap, occupying the full canvas width portion assigned to that pipe.
3. WHEN the Ghosty sprite asset is available, THE Renderer SHALL draw Ghosty using the sprite from `assets/ghosty.png` at its current position and rotation; IF the sprite is unavailable, THE Renderer SHALL draw a white filled circle of radius 16px as a fallback.
4. THE Renderer SHALL draw Clouds as semi-transparent (opacity between 0.3 and 0.8) white or off-white rounded shapes layered above the background fill and below the Pipe_Pairs, where Clouds with lower opacity SHALL scroll slower than Clouds with higher opacity to produce a parallax depth effect.
5. THE Renderer SHALL draw the Score_Bar as a filled rectangle at the bottom of the Canvas with a height of at least 40px, displaying "Score: [Score] | High: [High_Score]" in a monospace font of at least 18px.
6. WHEN the Game_Loop executes each frame, THE Renderer SHALL clear the full Canvas and redraw all elements in the following order: background, Clouds, Pipe_Pairs, Ghosty, Score_Bar, overlay (if any).
7. WHILE the game is in Active_State, THE Game_Loop SHALL scroll each Cloud horizontally at a speed proportional to its opacity (e.g. a Cloud at opacity 0.3 scrolls at 0.6 units/frame; a Cloud at opacity 0.8 scrolls at 1.6 units/frame), and SHALL wrap each Cloud back to the right edge of the Canvas when it exits the left edge.

---

### Requirement 3: Physics and Movement

**User Story:** As a player, I want Ghosty to respond naturally to gravity and my inputs, so that the game feels responsive and skill-based.

#### Acceptance Criteria

1. WHILE the game is in Active_State, THE Physics_Engine SHALL apply a constant downward gravitational acceleration of 0.5 units/frame² to Ghosty each frame.
2. WHILE the game is in Active_State, THE Physics_Engine SHALL update Ghosty's vertical position by adding the current vertical velocity to it each frame.
3. IF Ghosty's downward velocity exceeds 10 units/frame, THEN THE Physics_Engine SHALL clamp it to 10 units/frame (terminal velocity).
4. WHEN the Input_Handler receives a flap input, THE Physics_Engine SHALL set Ghosty's vertical velocity to −8 units/frame (upward), overriding any current velocity.
5. WHEN the Input_Handler receives a flap input, THE Physics_Engine SHALL set Ghosty's sprite rotation to −25 degrees (nose-up).
6. WHILE Ghosty's vertical velocity is positive (falling), THE Physics_Engine SHALL increase Ghosty's sprite rotation by 3 degrees per frame toward a maximum of +90 degrees (nose-down).
7. WHEN Ghosty's vertical position moves above the top edge of the Canvas, THE Physics_Engine SHALL clamp Ghosty's position to the top edge and set vertical velocity to 0.

---

### Requirement 4: Input Handling

**User Story:** As a player, I want to control Ghosty using a mouse click, a screen tap, or the spacebar, so that the game is accessible on both desktop and mobile devices.

#### Acceptance Criteria

1. WHEN the player presses the spacebar, THE Input_Handler SHALL trigger a flap action.
2. WHEN the player clicks the Canvas with a mouse, THE Input_Handler SHALL trigger a flap action.
3. WHEN the player performs a `touchstart` event on the Canvas, THE Input_Handler SHALL trigger a flap action using the first touch point, and SHALL suppress any subsequent synthetic `click` event generated by the same gesture to prevent double-flapping.
4. WHILE the game is in Idle_State, WHEN a flap action is triggered, THE Input_Handler SHALL transition the game to Active_State.
5. WHILE the game is in Active_State, WHEN a flap action is triggered, THE Input_Handler SHALL instruct the Physics_Engine to apply an upward velocity to Ghosty and play the Jump_Sound.
6. WHILE the game is in Dead_State, WHEN a flap action is triggered, THE Input_Handler SHALL reset the game and transition to Idle_State.

---

### Requirement 5: Pipe Generation and Scrolling

**User Story:** As a player, I want pipes to scroll toward me at a consistent speed with randomised gap positions, so that each run presents a unique challenge.

#### Acceptance Criteria

1. WHILE the game is in Active_State, THE Game_Loop SHALL spawn a new Pipe_Pair at the right edge of the Canvas at an interval of 60 frames.
2. WHILE the game is in Active_State, THE Game_Loop SHALL move all active Pipe_Pairs toward the left edge of the Canvas at a constant scroll speed of 3 units/frame each frame.
3. WHEN a Pipe_Pair's trailing edge crosses x=0, THE Game_Loop SHALL remove it from the active Pipe_Pair list.
4. WHEN a new Pipe_Pair is spawned, THE Game_Loop SHALL randomise the vertical centre of the Gap such that it falls between 20% and 80% of the canvas height, ensuring the Gap is fully reachable and avoidable.
5. THE Game_Loop SHALL maintain a Gap size of at least 120px so that the gap is always passable.

---

### Requirement 6: Collision Detection

**User Story:** As a player, I want the game to accurately detect when Ghosty hits a pipe or flies out of bounds, so that the game rules are enforced fairly.

#### Acceptance Criteria

1. WHEN Ghosty's axis-aligned bounding box (matching the sprite dimensions) overlaps with any Pipe_Pair rectangle, THE Collision_Detector SHALL signal a collision event.
2. WHEN Ghosty's top edge moves above the top edge of the Canvas, THE Collision_Detector SHALL signal a collision event.
3. WHEN Ghosty's bottom edge moves below the top edge of the Score_Bar, THE Collision_Detector SHALL signal a collision event.
4. WHEN a collision event is signalled, THE Game_Loop SHALL transition the game to Dead_State.

---

### Requirement 7: Scoring

**User Story:** As a player, I want my score to increment each time I successfully pass through a pipe gap, and my best score to be saved, so that I can track my progress over time.

#### Acceptance Criteria

1. WHEN Ghosty's horizontal position passes the trailing edge of a Pipe_Pair without a collision, THE Score_Manager SHALL increment the Score by 1, and SHALL NOT increment it again for the same Pipe_Pair.
2. WHEN the Score exceeds the High_Score, THE Score_Manager SHALL update the High_Score to equal the current Score.
3. WHEN the High_Score is updated, THE Score_Manager SHALL persist the new High_Score to `localStorage` under the key `flappyKiroHighScore`.
4. WHEN the page loads, THE Score_Manager SHALL read the High_Score from `localStorage` under the key `flappyKiroHighScore` and initialise the High_Score to that value; IF the stored value is absent or not a valid non-negative integer, THE Score_Manager SHALL initialise the High_Score to 0.
5. WHEN the game transitions to Dead_State, THE Score_Manager SHALL preserve the Score for display on the Game_Over_Screen without resetting it.
6. WHEN the game transitions from Dead_State to Idle_State, THE Score_Manager SHALL reset the Score to 0.
7. WHILE the game is in Active_State, THE Score_Manager SHALL update the Score_Bar display each frame to reflect the current Score and High_Score.

---

### Requirement 8: Game State Management

**User Story:** As a player, I want clear transitions between game states (start, playing, game over), so that I always know what is happening and can restart easily.

#### Acceptance Criteria

1. WHEN the page loads, THE Game SHALL initialise in Idle_State and display the Start_Screen.
2. WHILE the game is in Idle_State, THE Start_Screen SHALL display the text "Flappy Kiro" and the instruction "Tap or press Space to start".
3. WHEN the game transitions to Dead_State, THE Game_Over_Screen SHALL display the final Score, the High_Score, and the instruction "Tap or press Space to restart".
4. WHEN the game transitions to Active_State, THE Game SHALL hide any visible overlay (Start_Screen or Game_Over_Screen) and begin the Game_Loop.
5. WHEN the game transitions to Dead_State, THE Game_Loop SHALL cease updating game-world positions (pipes and Ghosty) and display the Game_Over_Screen.
6. WHEN the game transitions from Dead_State to Idle_State, THE Game SHALL hide the Game_Over_Screen and display the Start_Screen.

---

### Requirement 9: Audio Feedback

**User Story:** As a player, I want audio cues for flapping and game over, so that the game feels alive and satisfying to play.

#### Acceptance Criteria

1. WHILE the game is in Active_State, WHEN a flap action is triggered, THE Game SHALL play the Jump_Sound from `assets/jump.wav`; IF the sound is already playing, THE Game SHALL restart it from the beginning.
2. WHEN the game transitions to Dead_State, THE Game SHALL play the Game_Over_Sound from `assets/game_over.wav`.
3. WHEN the page loads, THE Game SHALL defer all audio playback until after the first user interaction event (click, touchstart, or keydown) has been received, to comply with browser autoplay policies.

---

### Requirement 10: Responsive Layout and Delivery

**User Story:** As a player, I want the game to run in a standard browser without installation or build steps, so that I can play it immediately.

#### Acceptance Criteria

1. THE Game SHALL be delivered as a single `index.html` file that references only the existing assets in the `assets/` directory and SHALL NOT load any external resources from the network (no CDN scripts, fonts, or stylesheets).
2. THE Game SHALL run without JavaScript exceptions or rendering failures in the latest stable versions of Chrome, Firefox, and Safari on both desktop and mobile.
3. WHEN the page loads or the browser window is resized, THE Canvas SHALL scale to fit within the browser viewport while maintaining the fixed logical resolution of 480×640, with any remaining viewport area filled with a solid black background.
4. THE Game SHALL require no server-side processing; all logic SHALL execute client-side.
