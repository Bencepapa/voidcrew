export const GLASS_TILE_SIZE = 128;

export function drawCracks(ctx: CanvasRenderingContext2D, random: () => number) {
  const size = GLASS_TILE_SIZE;
  const x = size * (0.25 + 0.5 * random()), y = size * (0.32 + 0.36 * random());
  const phase = random() * Math.PI * 2;
  for (let ray = 0; ray < 7; ray++) {
    const heading = phase + ray * Math.PI * 2 / 7 + random() * 0.35;
    let px = x, py = y;
    ctx.beginPath();
    ctx.moveTo(px, py);
    for (let step = 0; step < 6; step++) {
      const direction = heading + (random() - 0.5) * 0.65;
      const length = 8 + random() * 15;
      px += Math.cos(direction) * length;
      py += Math.sin(direction) * length;
      ctx.lineTo(px, py);
      if (step === 1 || step === 3) {
        const branch = direction + (ray % 2 ? 0.9 : -0.9);
        ctx.lineTo(px + Math.cos(branch) * 18, py + Math.sin(branch) * 18);
        ctx.moveTo(px, py);
      }
    }
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = "rgba(12, 24, 35, .58)";
    ctx.stroke();
    ctx.lineWidth = 0.85;
    ctx.strokeStyle = "rgba(214, 237, 255, .86)";
    ctx.stroke();
  }
}

// what's left of a pane: how far in (pixels) the glass still reaches at each spot along an edge - uneven shards,
// bare frame between some of them
function shardReach(random: () => number) {
  const reach = new Float32Array(GLASS_TILE_SIZE);
  for (let at = -Math.floor(random() * 8); at < GLASS_TILE_SIZE;) {
    const width = 6 + Math.floor(random() * 15);
    const height = random() < 0.25 ? 0 : 3 + random() ** 2 * 24;
    const peak = width * (0.15 + random() * 0.7);
    for (let i = Math.max(0, -at); i < width && at + i < GLASS_TILE_SIZE; i++) {
      reach[at + i] = height * (i < peak ? i / peak : (width - i) / (width - peak));
    }
    at += width;
  }
  return reach;
}

const EDGES = [[0, 1], [0, -1], [1, 0], [-1, 0]];

export function drawShardRim(ctx: CanvasRenderingContext2D, image: HTMLImageElement,
  [top, bottom]: readonly [number, number], random: () => number) {
  const size = GLASS_TILE_SIZE;
  ctx.drawImage(image, 0, top * image.height, image.width, (bottom - top) * image.height, 0, 0, size, size);
  const source = ctx.getImageData(0, 0, size, size).data;
  const rim = ctx.createImageData(size, size);
  const solid = (x: number, y: number) => x >= 0 && y >= 0 && x < size && y < size && source[(y * size + x) * 4 + 3] >= 128;
  for (const [dx, dy] of EDGES) {
    const reach = shardReach(random);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if (solid(x, y)) continue;
        const limit = reach[dx ? y : x];
        for (let step = 1; step <= limit; step++) {
          if (!solid(x + dx * step, y + dy * step)) continue;
          // clear glass with a bright broken edge
          const cut = limit - step < 1.5;
          const offset = (y * size + x) * 4;
          const alpha = cut ? 200 : 62;
          if (alpha > rim.data[offset + 3]) rim.data.set(cut ? [206, 228, 240, alpha] : [120, 152, 176, alpha], offset);
          break;
        }
      }
    }
  }
  ctx.putImageData(rim, 0, 0);
}
