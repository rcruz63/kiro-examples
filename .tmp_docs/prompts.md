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

## Correctness Properties

