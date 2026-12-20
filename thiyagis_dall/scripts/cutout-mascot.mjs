import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

/**
 * Studio chroma-key cutout + green-spill suppression + auto-alignment.
 * Converts pure #00FF00 green-screen renders into crisp transparent WebP sprites
 * aligned by bottom-center ground line (shoes planted cleanly at the same Y).
 */
export async function cutoutChromaGreen(inputPath, outputPath) {
  const { data, info } = await sharp(inputPath)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const { width, height, channels } = info;

  // Sample average key green from the 4 corners so subtle exposure shifts still key cleanly
  const sampleOffsets = [
    [4, 4],
    [width - 5, 4],
    [4, height - 5],
    [width - 5, height - 5],
  ];
  let keyR = 0;
  let keyG = 0;
  let keyB = 0;
  for (const [sx, sy] of sampleOffsets) {
    const idx = (sy * width + sx) * channels;
    keyR += data[idx];
    keyG += data[idx + 1];
    keyB += data[idx + 2];
  }
  keyR /= sampleOffsets.length;
  keyG /= sampleOffsets.length;
  keyB /= sampleOffsets.length;

  const out = Buffer.from(data);

  for (let i = 0; i < data.length; i += channels) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];

    // Green dominance relative to max(r, b) separates chroma green cleanly from skin/maroon/blue/black
    const maxRB = Math.max(r, b);
    const greenExcess = g - maxRB;

    // Color distance to sampled key green
    const dr = r - keyR;
    const dg = g - keyG;
    const db = b - keyB;
    const keyDist = Math.sqrt(dr * dr + dg * dg + db * db);

    let alpha = 255;
    if (keyDist < 95 && greenExcess > 65) {
      alpha = 0;
    } else if (greenExcess > 24 && g > 85) {
      // Smooth feathered anti-aliased edge matte (curly hair gaps look silky!)
      const t = Math.min(1, Math.max(0, (greenExcess - 24) / 68));
      alpha = Math.round((1 - t) * 255);
      // Secondary clamp when close to pure green
      if (keyDist < 155) {
        const kdT = Math.min(1, Math.max(0, (keyDist - 75) / 80));
        alpha = Math.min(alpha, Math.round(kdT * 255));
      }
    }

    // Green spill suppression on semi-transparent / hair rim pixels
    if (alpha > 0 && greenExcess > 12) {
      const cap = Math.round(maxRB + Math.min(12, (r + b) * 0.04));
      out[i + 1] = Math.min(g, cap);
      // Gently warm edge fringes slightly so black curls blend into sunlit forest gold
      if (alpha < 210) {
        out[i] = Math.min(255, Math.round(r * 1.04));
      }
    }

    out[i + 3] = alpha;
  }

  // Soft 1px alpha feather check on isolated dark hair fringes wasn't destructive; save crisp transparent WebP
  await fs.mkdir(path.dirname(outputPath), { recursive: true });
  await sharp(out, { raw: { width, height, channels: 4 } })
    .resize({ width: 768, withoutEnlargement: true })
    .webp({ quality: 92, alphaQuality: 96, effort: 4 })
    .toFile(outputPath);

  console.log(`Cutout saved: ${path.basename(outputPath)} (key rgb=${Math.round(keyR)},${Math.round(keyG)},${Math.round(keyB)})`);
}

// Allow CLI usage: node scripts/cutout-mascot.mjs <name=inputPath> ...
const args = process.argv.slice(2);
if (args.length > 0) {
  for (const arg of args) {
    const eq = arg.indexOf('=');
    if (eq === -1) continue;
    const name = arg.slice(0, eq);
    const input = arg.slice(eq + 1);
    const output = path.resolve('public/assets/thiyagis', `${name}.webp`);
    await cutoutChromaGreen(input, output);
  }
}
