# Listado de prompts usados

## Prompt inicial

I would like to create `Flappy Kiro`, a retro game that will run in a browser.
The game will be a endless scroller, where you guide a ghost character through a set of pipes.
It should look something like the attached screenshot.

## Prompt to Update the clouds

Clouds should be semi transparent, and move at different speeds to give the appearance of perspective.

## Prompts para refinar las especificaciones

- Add comprehensive physics system including: Ghosty's gravity constant, ascent velocity on spacebar press, terminal velocity limits, momentum conservation, and smooth movement interpolation.
- Include detailed obstacle generation: wall pair spacing, gap size, random gap positioning, wall movement speed, and progressive speed increase.
- Enhance collision detection with: precise hitbox definitions, wall collision boundaries, ground and ceiling detection, collision response animations, and invincibility frames.
- Expand game state management: main menu with high score display, gameplay state with real-time scoring, pause functionality, game over screen with restart option, and persistent score storage.
- Add audio and visual feedback: sound effects for flapping, scoring, collisions, background music, screen shake on collision, particle trails for Ghosty, and visual score indicators.

## Move to the design phase

Move to the design phase

## Ejemplos de refinamiento de diseño

- I want to be able to change constants and parameters easily. What do you suggest?
- Should I separate code from numerical values?

## Aditional design features

- Add precise detection algorithms: circular collision for Ghosty, rectangular bounds for walls, ground/ceiling detection.
- Use optimization guidelines including a target of 60 FPS, efficient sprite batching and memory management for obstacle pooling.

## Refine implementation tasks

- Generate `game-config.json` with complete physics parameters: gravity (800 px/s²), jump velocity (-300 px/s), wall speed (120 px/s), gap size (140px), wall spacing (350px).
- Create `ghosty-sprites.md` with detailed character specifications: sprite dimensions (32x32px), animation frames for idle/flap/death states, hitbox radius (12px).
- Develop `audio-assets.md` with sound design specifications: flap sound (short whoosh, 0.1s), score sound (pleasant chime, 0.2s), collision sound (soft thud, 0.3s).
- Generate `ui-mockups.md` with interface designs: main menu layout with play/high scores buttons, in-game HUD with current score display, game over screen with final score and restart option.

## Prompt para hacer commit

- Generate a commit message and commit to Git.
- Commit the changes to Git. Look at the changes and create a git commit message to show what's changed. Highlight it's the end of the implementation phase.

## Create game coding standars

- Create `.kiro/steering/game-coding-standards.md` with JavaScript game patterns, class naming conventions, and performance optimization guidelines.
- Generate coding standards for game development including entity-component patterns, game loop structure, and memory management.
- Create steering file with Canvas API patterns, animation frame handling, and efficient collision detection algorithms.
- Generate game architecture standards with modular systems, event handling patterns, and state management for Flappy Kiro.

## Create visual guidelines

- Create `.kiro/steering/visual-design.md` with sprite rendering patterns, animation systems, and particle effect guidelines.
- Generate visual design steering with Ghosty character animations, wall textures, and background parallax effects.
- Create steering file with Canvas drawing optimization, sprite atlas usage, and visual feedback patterns.
- Generate audio-visual steering with sound effect integration, screen shake mechanics, and UI animation patterns.

# Create game domain knowledge

- Create `.kiro/steering/flappy-kiro-domain.md` with game state management, score persistence, and difficulty progression patterns.
- Generate Flappy Kiro domain steering with obstacle generation rules, gap sizing algorithms, and progressive speed increases.
- Create steering file with game session management, high score tracking, and restart functionality patterns.
- Generate domain steering with Ghosty behavior patterns, wall collision responses, and game over state handling.
