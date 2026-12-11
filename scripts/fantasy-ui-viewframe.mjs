// The frame round the 3D view: the panel frame (s1-00) with its dark fill cut out, so only the gold rail covers the
// view, and the corners outside the rail painted dark, so the view does not show round it.
// Run after fantasy-ui-assets.mjs: node scripts/fantasy-ui-viewframe.mjs
import sharp from "sharp";

const { data, info } = await sharp("public/fantasy-ui/s1-00.webp").ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const { width, height } = info;

// every pixel connected to `starts` that `passes`
function flood(starts, passes) {
  const seen = new Uint8Array(width * height);
  const stack = [...starts];
  while (stack.length) {
    const at = stack.pop();
    if (seen[at] || !passes(at * 4)) continue;
    seen[at] = 1;
    const x = at % width;
    if (x > 0) stack.push(at - 1);
    if (x < width - 1) stack.push(at + 1);
    if (at >= width) stack.push(at - width);
    if (at < width * (height - 1)) stack.push(at + width);
  }
  return seen;
}

const inside = flood([Math.floor(height / 2) * width + Math.floor(width / 2)], i => data[i] < 80);
const outside = flood([0, width - 1, width * (height - 1), width * height - 1], i => data[i + 3] < 200);
for (let at = 0; at < width * height; at++) {
  const i = at * 4;
  if (inside[at]) data[i + 3] = 0;
  else if (outside[at]) data.set([18, 11, 6, 255], i);
}
await sharp(data, { raw: info }).webp({ quality: 90, alphaQuality: 100 }).toFile("public/fantasy-ui/s1-00-view.webp");
console.log("public/fantasy-ui/s1-00-view.webp");
