// Classic browser script. A strip contains equal-size top-down slices, ground first.
window.PaeanPixelStack = (() => {
  function fromStrip(strip, layers, { squash = 0.65, lift = 1 } = {}) {
    const width = strip.naturalWidth === undefined ? strip.width : strip.naturalWidth;
    const depth = strip.naturalHeight === undefined ? strip.height : strip.naturalHeight;
    if (!Number.isInteger(layers) || layers < 1 || !width || !depth || width % layers !== 0) {
      throw new RangeError('Load a horizontal strip with one equal-width tile per layer.');
    }
    if (!(squash > 0 && squash <= 1) || !Number.isFinite(lift) || lift < 0) {
      throw new RangeError('Expected 0 < squash <= 1 and a finite, nonnegative lift.');
    }
    const tile = width / layers;
    const fullTurn = Math.PI * 2;

    const radius = Math.ceil(Math.hypot(tile, depth) / 2) + 1;
    const halfDepth = Math.ceil(radius * squash) + 1;
    const pivotY = halfDepth + Math.round((layers - 1) * lift);

    function makeFrame() {
      const frame = document.createElement('canvas');
      frame.width = 2 * radius + 1;
      frame.height = pivotY + halfDepth + 1;
      return frame;
    }

    function paint(frame, angle) {
      const pen = frame.getContext('2d');
      pen.clearRect(0, 0, frame.width, frame.height);
      pen.imageSmoothingEnabled = false;
      for (let z = 0; z < layers; z++) {
        pen.save();
        pen.translate(radius, pivotY - Math.round(z * lift));
        pen.scale(1, squash);
        pen.rotate(angle);
        pen.drawImage(strip, z * tile, 0, tile, depth, -tile / 2, -depth / 2, tile, depth);
        pen.restore();
      }
    }

    function blit(ctx, x, y, frame) {
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(frame, Math.round(x) - radius, Math.round(y) - pivotY);
      ctx.restore();
    }

    // Composite the object on its native grid so switching modes preserves edge pixels.
    const scratch = makeFrame();
    function draw(ctx, x, y, angle) {
      paint(scratch, angle);
      blit(ctx, x, y, scratch);
    }

    function bake(directions = 16) {
      if (!Number.isInteger(directions) || directions < 1) {
        throw new RangeError('Expected a positive integer number of directions.');
      }
      const frames = Array.from({ length: directions }, (_, index) => {
        const frame = makeFrame();
        paint(frame, index * fullTurn / directions);
        return frame;
      });
      return function drawBaked(ctx, x, y, angle) {
        const step = Math.round(angle * directions / fullTurn);
        const index = ((step % directions) + directions) % directions;
        blit(ctx, x, y, frames[index]);
      };
    }
    return { draw, bake };
  }
  return { fromStrip };
})();
