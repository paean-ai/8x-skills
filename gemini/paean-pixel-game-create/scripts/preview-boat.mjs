// Write a standalone offline reference scene. Node is used only to assemble the preview.
import { readFileSync, writeFileSync } from 'node:fs';

function runHarbour() {
  const canvas = document.querySelector('#harbour');
  const ctx = canvas.getContext('2d');
  const heading = document.querySelector('#heading');
  const crossing = document.querySelector('#crossing');
  const cached = document.querySelector('#cached');
  const play = document.querySelector('#play');
  const width = 19, depth = 33, layers = 12;
  const sheet = document.createElement('canvas');
  sheet.width = width * layers;
  sheet.height = depth;
  const brush = sheet.getContext('2d');

  // The bow tapers toward +y. All slices share the same footprint and centre.
  for (let z = 0; z < layers; z++) {
    brush.save();
    brush.translate(z * width, 0);
    if (z < 5) {
      for (let y = 2; y < 32; y++) {
        const half = Math.min(8, Math.floor((32 - y) * 0.65), 4 + y) - (z === 0 ? 1 : 0);
        if (half < 0) continue;
        brush.fillStyle = ['#233c49', '#36515a', '#ae483a', '#eb9959', '#f7d99c'][z];
        brush.fillRect(9 - half, y, 2 * half + 1, 1);
      }
      if (z === 4) {
        brush.fillStyle = '#8e6554';
        brush.fillRect(5, 5, 9, 4);
        brush.fillRect(7, 24, 5, 4);
      }
    } else if (z < 10) {
      brush.fillStyle = z === 9 ? '#3a6568' : '#fcdf9d';
      brush.fillRect(4, 10, 11, 12);
      if (z === 7 || z === 8) {
        brush.fillStyle = '#295463';
        brush.fillRect(4, 12, 11, 3);
        brush.fillRect(4, 17, 11, 3);
        brush.fillRect(5, 20, 4, 2);
        brush.fillRect(10, 20, 4, 2);
      }
      if (z === 9) {
        brush.fillStyle = '#a9c5a6';
        brush.fillRect(5, 10, 9, 1);
        brush.fillRect(5, 11, 1, 9);
      }
    } else {
      brush.fillStyle = z === 11 ? '#a94435' : '#684a47';
      brush.fillRect(7, 11, 3, 4);
    }
    brush.restore();
  }

  const boat = window.PaeanPixelStack.fromStrip(sheet, layers);
  const drawBaked = boat.bake(16);
  function drawDock() {
    ctx.fillStyle = '#324d4e';
    ctx.fillRect(48, 50, 9, 20);
    ctx.fillRect(88, 50, 9, 20);
    ctx.fillStyle = '#794f40';
    ctx.fillRect(42, 48, 61, 8);
    ctx.fillStyle = '#d5a56a';
    ctx.fillRect(42, 45, 61, 6);
    for (let x = 45; x < 103; x += 5) {
      ctx.fillStyle = '#a57b50';
      ctx.fillRect(x, 45, 1, 6);
    }
    ctx.fillStyle = '#f0d395';
    ctx.fillRect(49, 37, 4, 11);
    ctx.fillRect(93, 37, 4, 11);
  }
  function paint() {
    const angle = Number(heading.value) * Math.PI / 180;
    const y = Number(crossing.value);
    ctx.fillStyle = '#477e83';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#78a39c';
    for (let i = 0; i < 45; i++) ctx.fillRect((i * 47) % 145, (i * 17) % 100, 2 + i % 5, 1);
    const drawBoat = () => (cached.checked ? drawBaked : boat.draw)(ctx, 73, y, angle);
    if (y < 54) { drawBoat(); drawDock(); }
    else { drawDock(); drawBoat(); }
  }
  let running = false, handle = 0, previous;
  function animate(now) {
    if (previous !== undefined) heading.value = (Number(heading.value) + Math.min(100, now - previous) * 0.065) % 360;
    previous = now;
    paint();
    handle = requestAnimationFrame(animate);
  }
  function stop() {
    running = false;
    cancelAnimationFrame(handle);
    previous = undefined;
    play.textContent = 'Rotate';
    play.setAttribute('aria-pressed', 'false');
  }
  play.onclick = () => {
    if (running) { stop(); return; }
    running = true;
    play.textContent = 'Pause';
    play.setAttribute('aria-pressed', 'true');
    handle = requestAnimationFrame(animate);
  };
  heading.oninput = () => { stop(); paint(); };
  crossing.oninput = cached.onchange = paint;
  paint();
}

if (process.argv.length !== 3) {
  console.error('Usage: node preview-boat.mjs <new-preview.html>');
  process.exitCode = 1;
} else {
  const renderer = readFileSync(new URL('sprite-stack.js', import.meta.url), 'utf8');
  const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Harbour launch · sprite stacking</title><style>
*{box-sizing:border-box}body{margin:2em auto;max-width:38em;padding:0 1em;background:#f7efda;color:#233c49;font:16px/1.55 system-ui}
canvas{display:block;background:#477e83;image-rendering:pixelated;max-width:100%;width:435px;height:auto}label,button{display:block;margin:.65em 0}input{vertical-align:middle}
</style><h1>Harbour launch</h1><canvas id="harbour" width="145" height="100" aria-label="Pixel boat and a timber dock"></canvas>
<button id="play" aria-pressed="false">Rotate</button><label>Heading <input id="heading" type="range" min="0" max="360" step="any" value="42"></label>
<label>Behind / in front of dock <input id="crossing" type="range" min="35" max="79" value="64"></label>
<label><input id="cached" type="checkbox"> Use 16 baked headings</label>
<script>${renderer}\n(${runHarbour.toString()})();</script></html>\n`;
  writeFileSync(process.argv[2], html, { flag: 'wx' });
}
