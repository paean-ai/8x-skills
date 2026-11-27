# Rotating pixel props in Canvas 2D

A harbour launch in a raised view needs a readable bow and a stable waterline at every heading.
Represent it as transparent top-down slices on one grid. The first slice touches the water;
higher slices add the deck, cabin and chimney. Coordinates and collision stay in the game's
existing world. Only the object's drawing changes.

## Make the slices

Choose the input you already have:

- **Code-only asset.** Draw each layer into an equal-size tile in an offscreen canvas. Place
  the tiles in one horizontal strip in ascending height order. Keep the same ground pivot in
  every tile, including asymmetric upper details. The [boat example](../scripts/preview-boat.mjs)
  draws a stepped hull, cabin windows and chimney this way.
- **Four pixel views.** Use orthographic top, side, front and back views at a common scale.
  The top view's width and length must match the corresponding front and side dimensions.
  A single perspective illustration leaves these dimensions ambiguous. The optional pinned
  Daniel White slicer accepts a separated four-view sheet and outputs a transparent slice strip.
  From its checkout, with Python, Pillow and NumPy available in the authoring environment, run:

  ```sh
  python3 skills/sprite-stacking/scripts/views_to_slices.py views.png slices.png --order reading --top-nose down --slices 24 --preview check.png
  ```

  For this command arrange top, side, front and back in reading order, with the nose down
  in top view and left in side view. Inspect the extracted views and oblique previews. The
  intersection of silhouettes can fill a hidden recess like an open cargo well; edit those
  slices directly. Keep the actual output layer count with the strip. Bundle only the chosen
  art and renderer in the game. Retain the upstream copyright and permission notice if
  redistributing upstream software. [Pinned slicer and documentation](https://github.com/danielwh2/sprite-stacking/tree/0cce02efe6aa81fffcd05744d7ab65d40f412de2/skills/sprite-stacking) · [MIT license](https://github.com/danielwh2/sprite-stacking/blob/0cce02efe6aa81fffcd05744d7ab65d40f412de2/LICENSE)

## Draw in the game's renderer

Copy [sprite-stack.js](../scripts/sprite-stack.js) into the game directory and load it as a
classic script. Pass a decoded image or a canvas. For each object, supply the screen position
of its ground pivot in logical pixels and its heading in radians (zero points down, positive
turns clockwise). The helper projects, rotates and raises the slices inside the current Canvas
transform. Its fixed centred pivot suits a strip padded symmetrically about that anchor.

```js
// During scene setup, after the locally bundled strip has loaded:
const boat = window.PaeanPixelStack.fromStrip(sliceImage, layerCount);
const drawCachedBoat = boat.bake(16); // optional; build once and reuse across instances

// During the ordinary scene draw, use one of these for this boat:
boat.draw(ctx, screenX, screenY, heading);       // continuous heading
// drawCachedBoat(ctx, screenX, screenY, heading); // nearest pre-rendered heading
```

Sort complete props and actors together by their ground contact Y. Bake fixed scenery once.
Compare live slices and cached headings with the intended number of moving actors on the target
screen; each cache trades memory for fewer draw calls. Keep the collision footprint anchored
when the upper deck turns.

## Check the result

To run the example, from this skill's directory run `node scripts/preview-boat.mjs boat-preview.html`
with an unused output path and open the HTML locally. It embeds both the art and renderer.
Turn the boat through a full circle, switch the 16-heading cache on and off, then slide it
across the dock's depth. At a baked heading both modes should agree. Inspect diagonals for missing
details, the centre for pivot wobble, and foreground crossings for slices leaking through the dock.
Repeat at the actual game scale with the camera moving.
