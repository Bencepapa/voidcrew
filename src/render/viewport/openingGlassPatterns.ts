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

const RIM_DIRECTIONS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];

export function drawShardRim(ctx: CanvasRenderingContext2D, image: HTMLImageElement,
  [top, bottom]: readonly [number, number], random: () => number) {
  const size = GLASS_TILE_SIZE;
  ctx.drawImage(image, 0, top * image.height, image.width, (bottom - top) * image.height, 0, 0, size, size);
  const source = ctx.getImageData(0, 0, size, size).data;
  const rim = ctx.createImageData(size, size);
  const phase = random() * 16;
  const solid = (x: number, y: number) => x >= 0 && y >= 0 && x < size && y < size && source[(y * size + x) * 4 + 3] >= 128;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (solid(x, y)) continue;
      const offset = (y * size + x) * 4;
      for (const [dx, dy] of RIM_DIRECTIONS) {
        const along = Math.abs(x * dy - y * dx) + phase;
        const zig = Math.abs((along % 13) - 6.5);
        const reach = 2 + Math.floor(zig * 0.85);
        for (let step = 1; step <= reach; step++) {
          if (!solid(x + dx * step, y + dy * step)) continue;
          const glint = step === reach;
          rim.data[offset] = glint ? 190 : 130;
          rim.data[offset + 1] = glint ? 226 : 184;
          rim.data[offset + 2] = 247;
          rim.data[offset + 3] = Math.max(rim.data[offset + 3], glint ? 190 : 101);
          break;
        }
      }
    }
  }
  ctx.putImageData(rim, 0, 0);
}
