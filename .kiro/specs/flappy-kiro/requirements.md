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
- **Asset_Loader**: The subsystem that preloads `assets/ghosty.png`, `assets/jump.wav`, `assets/game_over.wav`, `assets/score.wav`, and `assets/music.mp3` before the game starts.
- **Jump_Sound**: The audio clip at `assets/jump.wav` played when Ghosty flaps.
- **Score_Sound**: The audio clip at `assets/score.wav` played when Ghosty passes through a pipe gap.
- **Game_Over_Sound**: The audio clip at `assets/game_over.wav` played when the game ends.
- **Background_Music**: The looping audio track at `assets/music.mp3` played during Active_State.
- **Start_Screen**: The initial overlay shown before a game session begins.
- **Game_Over_Screen**: The overlay shown after Ghosty collides or goes out of bounds.
- **Active_State**: The game state in which the Game_Loop is running and Ghosty is in motion.
- **Idle_State**: The game state before a session starts (Start_Screen / main menu is shown).
- **Dead_State**: The game state immediately after a collision (Game_Over_Screen is shown).
- **Paused_State**: The game state in which the Game_Loop is suspended mid-session and a pause overlay is shown.

---

## Requirements

### Requirement 1: Asset Loading

**User Story:** As a player, I want all game assets to be loaded before play begins, so that the game does not stutter or display broken graphics during a session.

#### Acceptance Criteria

1. WHEN the page loads, THE Asset_Loader SHALL preload `assets/ghosty.png`, `assets/jump.wav`, `assets/game_over.wav`, `assets/score.wav`, and `assets/music.mp3` and SHALL NOT transition to the Idle_State until all load attempts have completed (success or failure).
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

1. WHILE the game is in Active_State, THE Physics_Engine SHALL apply a constant downward gravitational acceleration of 0.5 units/frame² to Ghosty's vertical velocity each frame.
2. WHILE the game is in Active_State, THE Physics_Engine SHALL update Ghosty's vertical position each frame by adding the current vertical velocity to the previous position (Euler integration), preserving momentum between frames without resetting velocity unless a flap or boundary clamp occurs.
3. IF Ghosty's downward velocity exceeds 10 units/frame, THEN THE Physics_Engine SHALL clamp it to 10 units/frame (terminal velocity), preventing acceleration beyond that cap regardless of elapsed falling time.
4. WHEN the Input_Handler receives a flap input, THE Physics_Engine SHALL set Ghosty's vertical velocity to −8 units/frame (upward impulse), overriding any current velocity to ensure consistent, predictable ascent on every flap.
5. WHEN the Input_Handler receives a flap input, THE Physics_Engine SHALL set Ghosty's sprite rotation to −25 degrees (nose-up).
6. WHILE Ghosty's vertical velocity is positive (falling), THE Physics_Engine SHALL increase Ghosty's sprite rotation by 3 degrees per frame toward a maximum of +90 degrees (nose-down).
7. WHEN Ghosty's vertical position moves above the top edge of the Canvas, THE Physics_Engine SHALL clamp Ghosty's position to the top edge and set vertical velocity to 0.
8. WHEN rendering Ghosty's position, THE Renderer SHALL interpolate between the previous frame position and the current frame position using the sub-frame time fraction (linear interpolation), so that Ghosty's on-screen movement appears smooth even at variable frame rates.
9. THE Physics_Engine SHALL expose the following named constants used in all physics calculations: `GRAVITY = 0.5`, `FLAP_VELOCITY = -8`, `TERMINAL_VELOCITY = 10`, `ROTATION_UP = -25` (degrees), `ROTATION_DOWN_MAX = 90` (degrees), `ROTATION_SPEED = 3` (degrees/frame), so that tuning any value requires changing only one definition.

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

1. WHILE the game is in Active_State, THE Game_Loop SHALL spawn a new Pipe_Pair at the right edge of the Canvas at a horizontal interval of 90 frames, measured from the moment the previous Pipe_Pair was spawned.
2. WHEN a Pipe_Pair is spawned, THE Game_Loop SHALL set its pipe width to 52px.
3. WHEN a Pipe_Pair is spawned, THE Game_Loop SHALL set its Gap size to 140px, ensuring the opening is always passable.
4. WHEN a new Pipe_Pair is spawned, THE Game_Loop SHALL randomise the vertical centre of the Gap using a uniform distribution between 25% and 75% of the playable canvas height (excluding the Score_Bar), so that the Gap is always fully reachable and avoidable.
5. WHILE the game is in Active_State, THE Game_Loop SHALL move all active Pipe_Pairs toward the left edge of the Canvas each frame at the current scroll speed, starting at an initial speed of 3 units/frame.
6. WHEN Ghosty's score reaches a multiple of 5, THE Game_Loop SHALL increase the scroll speed by 0.4 units/frame, up to a maximum scroll speed of 8 units/frame.
7. WHEN a Pipe_Pair's trailing edge crosses x=0, THE Game_Loop SHALL remove it from the active Pipe_Pair list.
8. THE Game_Loop SHALL expose the following named constants: `PIPE_WIDTH = 52`, `GAP_SIZE = 140`, `SPAWN_INTERVAL = 90` (frames), `INITIAL_SPEED = 3`, `SPEED_INCREMENT = 0.4`, `MAX_SPEED = 8`, so that all obstacle parameters can be tuned in one place.

---

### Requirement 6: Collision Detection

**User Story:** As a player, I want the game to accurately detect when Ghosty hits a pipe or flies out of bounds, so that the game rules are enforced fairly.

#### Acceptance Criteria

1. THE Collision_Detector SHALL use a circular hitbox centred on Ghosty with a radius of 10px (smaller than the sprite, for forgiving collision), defined as `HITBOX_RADIUS = 10`.
2. WHEN Ghosty's circular hitbox overlaps with any Pipe_Pair rectangle (AABB vs circle test), THE Collision_Detector SHALL signal a pipe collision event.
3. WHEN Ghosty's top edge (centre y − HITBOX_RADIUS) moves above y=0, THE Collision_Detector SHALL signal a ceiling collision event.
4. WHEN Ghosty's bottom edge (centre y + HITBOX_RADIUS) moves below the top edge of the Score_Bar, THE Collision_Detector SHALL signal a floor collision event.
5. WHEN a collision event is signalled and Ghosty is NOT in an invincibility window, THE Game_Loop SHALL transition the game to Dead_State.
6. WHEN the game transitions to Dead_State, THE Renderer SHALL play a collision response animation: Ghosty SHALL flash white for 3 frames, then tumble (rotation increases by 15 degrees/frame) for 20 frames; simultaneously THE Renderer SHALL apply a screen shake effect (as defined in Requirement 9, criterion 8) before the Game_Over_Screen is displayed.
7. WHEN the game transitions to Active_State from Idle_State at the start of a new session, THE Collision_Detector SHALL grant Ghosty an invincibility window of 90 frames during which collision events are ignored, allowing the player to establish control before the first pipe arrives.
8. WHILE Ghosty is within the invincibility window, THE Renderer SHALL render Ghosty at 50% opacity to indicate the invincibility state.

---

### Requirement 7: Scoring

**User Story:** As a player, I want my score to increment each time I successfully pass through a pipe gap, and my best score to be saved across sessions, so that I can track my progress over time.

#### Acceptance Criteria

1. WHEN Ghosty's horizontal position passes the trailing edge of a Pipe_Pair without a collision, THE Score_Manager SHALL increment the Score by 1, and SHALL NOT increment it again for the same Pipe_Pair.
2. WHEN the Score exceeds the High_Score, THE Score_Manager SHALL immediately update the High_Score to equal the current Score and persist it to `localStorage` under the key `flappyKiroHighScore`.
3. WHEN the page loads, THE Score_Manager SHALL read the High_Score from `localStorage` under the key `flappyKiroHighScore`; IF the stored value is absent or not a valid non-negative integer, THE Score_Manager SHALL initialise the High_Score to 0.
4. WHILE the game is in Active_State, THE Score_Manager SHALL update the Score_Bar display each frame to reflect the current Score and High_Score in real time.
5. WHEN the game transitions to Dead_State, THE Score_Manager SHALL preserve the final Score for display on the Game_Over_Screen without resetting it.
6. WHEN the game transitions from Dead_State to Idle_State, THE Score_Manager SHALL reset the Score to 0 while retaining the persisted High_Score.
7. WHEN the game is in Paused_State, THE Score_Manager SHALL freeze score increments until the game returns to Active_State.

---

### Requirement 8: Game State Management

**User Story:** As a player, I want clear transitions between game states (main menu, playing, paused, game over), so that I always know what is happening and can restart or pause at any time.

#### Acceptance Criteria

1. WHEN the page loads, THE Game SHALL initialise in Idle_State and display the main menu (Start_Screen).
2. WHILE the game is in Idle_State, THE Start_Screen SHALL display the game title "Flappy Kiro", the current High_Score formatted as "Best: [High_Score]", and the instruction "Tap or press Space to start".
3. WHEN the game transitions to Active_State, THE Game SHALL hide any visible overlay and begin the Game_Loop, with the Score_Bar updating in real time each frame.
4. WHILE the game is in Active_State, WHEN the player presses the Escape key or the "P" key, THE Game SHALL transition to Paused_State, freeze all game-world updates (pipes, Ghosty, Clouds), and display a pause overlay with the text "Paused — press Escape or P to resume".
5. WHILE the game is in Paused_State, WHEN the player presses the Escape key or the "P" key, THE Game SHALL transition back to Active_State and resume the Game_Loop from the exact state it was frozen in.
6. WHILE the game is in Paused_State, input events other than the resume keys SHALL be ignored (no flap, no restart).
7. WHEN the game transitions to Dead_State, THE Game_Loop SHALL cease updating game-world positions and display the Game_Over_Screen showing: the final Score formatted as "Score: [Score]", the High_Score formatted as "Best: [High_Score]", a new-best indicator "NEW BEST!" when the final Score equals the High_Score, and the instruction "Tap or press Space to restart".
8. WHILE the game is in Dead_State, WHEN a flap action is triggered, THE Game SHALL reset all game-world state and transition to Idle_State.
9. WHEN the game transitions from Dead_State to Idle_State, THE Game SHALL hide the Game_Over_Screen and display the Start_Screen with the updated High_Score.

---

### Requirement 9: Audio and Visual Feedback

**User Story:** As a player, I want audio and visual cues for my actions and game events, so that the game feels alive, responsive, and satisfying to play.

#### Acceptance Criteria

1. WHILE the game is in Active_State, WHEN a flap action is triggered, THE Game SHALL play the Jump_Sound from `assets/jump.wav`; IF the sound is already playing, THE Game SHALL restart it from the beginning.
2. WHEN Ghosty's Score is incremented, THE Game SHALL play the Score_Sound from `assets/score.wav`.
3. WHEN the game transitions to Dead_State, THE Game SHALL play the Game_Over_Sound from `assets/game_over.wav`.
4. WHEN the game transitions to Active_State, THE Game SHALL begin looping the Background_Music from `assets/music.mp3` at a volume of 0.4 (40% of maximum).
5. WHEN the game transitions out of Active_State (to Paused_State or Dead_State), THE Game SHALL pause the Background_Music without resetting its playback position.
6. WHEN the game resumes from Paused_State to Active_State, THE Game SHALL resume the Background_Music from where it was paused.
7. WHEN the page loads, THE Game SHALL defer all audio playback until after the first user interaction event (click, touchstart, or keydown) has been received, to comply with browser autoplay policies.
8. WHEN a collision event is signalled, THE Renderer SHALL apply a screen shake effect by translating the Canvas origin by a random offset of up to ±8px on both axes for 12 frames, then returning smoothly to the origin.
9. WHILE the game is in Active_State, THE Renderer SHALL emit a particle trail behind Ghosty consisting of small (radius 3–5px) semi-transparent white circles that fade out over 20 frames and drift slightly upward, spawning one particle per frame at Ghosty's current position.
10. WHEN Ghosty's Score is incremented, THE Renderer SHALL display a floating score indicator ("+1") in yellow at Ghosty's position that drifts upward by 2px/frame and fades out over 30 frames.

---

### Requirement 10: Responsive Layout and Delivery

**User Story:** As a player, I want the game to run in a standard browser without installation or build steps, so that I can play it immediately.

#### Acceptance Criteria

1. THE Game SHALL be delivered as a single `index.html` file that references only the existing assets in the `assets/` directory and SHALL NOT load any external resources from the network (no CDN scripts, fonts, or stylesheets).
2. THE Game SHALL run without JavaScript exceptions or rendering failures in the latest stable versions of Chrome, Firefox, and Safari on both desktop and mobile.
3. WHEN the page loads or the browser window is resized, THE Canvas SHALL scale to fit within the browser viewport while maintaining the fixed logical resolution of 480×640, with any remaining viewport area filled with a solid black background.
4. THE Game SHALL require no server-side processing; all logic SHALL execute client-side.
