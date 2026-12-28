#!/usr/bin/env node
// Zero-dependency Node ESM script that decodes all builtin category PNG sprites,
// extracts real HSV color & shape features, computes pairwise category visual
// confusion and per-sprite ambiguity, and generates js/visualSimilarity.js.

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { createDefaultCategories } from '../js/schema.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const OUTPUT_PATH = path.join(ROOT_DIR, 'js', 'visualSimilarity.js');

// ---------------------------------------------------------------------------
// 1. Zero-dependency PNG Decoder (8-bit RGB, RGBA, Palette, Gray, Gray+Alpha)
//    Supports all 5 standard PNG scanline filters: None, Sub, Up, Average, Paeth
// ---------------------------------------------------------------------------

const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function paethPredictor(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function decodePng(buf, filePath = '') {
  if (buf.length < 33 || !buf.subarray(0, 8).equals(PNG_SIG)) {
    throw new Error(`Invalid PNG signature: ${filePath}`);
  }

  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let interlace = 0;
  let palette = null;
  let trns = null;
  const idatChunks = [];

  while (offset + 8 <= buf.length) {
    const length = buf.readUInt32BE(offset);
    const type = buf.toString('ascii', offset + 4, offset + 8);
    const dataStart = offset + 8;
    const dataEnd = dataStart + length;
    if (dataEnd + 4 > buf.length) {
      throw new Error(`Truncated PNG chunk ${type} in ${filePath}`);
    }
    const data = buf.subarray(dataStart, dataEnd);

    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
      const compression = data[10];
      const filterMethod = data[11];
      interlace = data[12];
      if (compression !== 0 || filterMethod !== 0) {
        throw new Error(`Unsupported PNG compression/filter in ${filePath}`);
      }
      if (interlace !== 0) {
        throw new Error(`Interlaced PNG not supported in ${filePath}`);
      }
      if (bitDepth !== 8) {
        throw new Error(`Unsupported PNG bit depth ${bitDepth} in ${filePath}`);
      }
    } else if (type === 'PLTE') {
      palette = data;
    } else if (type === 'tRNS') {
      trns = data;
    } else if (type === 'IDAT') {
      idatChunks.push(data);
    } else if (type === 'IEND') {
      break;
    }

    offset = dataEnd + 4; // skip CRC
  }

  if (width <= 0 || height <= 0 || idatChunks.length === 0) {
    throw new Error(`Missing IHDR or IDAT in ${filePath}`);
  }

  let channels;
  switch (colorType) {
    case 0: channels = 1; break; // Grayscale
    case 2: channels = 3; break; // RGB
    case 3: channels = 1; break; // Indexed palette
    case 4: channels = 2; break; // Grayscale + Alpha
    case 6: channels = 4; break; // RGBA
    default:
      throw new Error(`Unsupported PNG colorType ${colorType} in ${filePath}`);
  }

  const inflated = zlib.inflateSync(Buffer.concat(idatChunks));
  const bpp = channels; // 8-bit per channel
  const rowBytes = width * bpp;
  const expectedLen = height * (rowBytes + 1);
  if (inflated.length < expectedLen) {
    throw new Error(`Inflated PNG data too short (${inflated.length} < ${expectedLen}) in ${filePath}`);
  }

  const raw = new Uint8Array(height * rowBytes);
  for (let y = 0; y < height; y++) {
    const srcRow = y * (rowBytes + 1);
    const dstRow = y * rowBytes;
    const filterType = inflated[srcRow];
    const prevRow = dstRow - rowBytes;

    for (let x = 0; x < rowBytes; x++) {
      const filt = inflated[srcRow + 1 + x];
      const left = x >= bpp ? raw[dstRow + x - bpp] : 0;
      const up = y > 0 ? raw[prevRow + x] : 0;
      const upLeft = y > 0 && x >= bpp ? raw[prevRow + x - bpp] : 0;

      let recon;
      switch (filterType) {
        case 0: recon = filt; break;
        case 1: recon = (filt + left) & 0xff; break;
        case 2: recon = (filt + up) & 0xff; break;
        case 3: recon = (filt + ((left + up) >> 1)) & 0xff; break;
        case 4: recon = (filt + paethPredictor(left, up, upLeft)) & 0xff; break;
        default:
          throw new Error(`Unknown PNG filter type ${filterType} at row ${y} in ${filePath}`);
      }
      raw[dstRow + x] = recon;
    }
  }

  // Convert to RGBA Uint8Array
  const rgba = new Uint8Array(width * height * 4);
  if (colorType === 6) {
    rgba.set(raw);
  } else if (colorType === 2) {
    const tr = trns && trns.length >= 6 ? trns.readUInt16BE(0) : -1;
    const tg = trns && trns.length >= 6 ? trns.readUInt16BE(2) : -1;
    const tb = trns && trns.length >= 6 ? trns.readUInt16BE(4) : -1;
    for (let i = 0, p = 0; i < width * height; i++, p += 3) {
      const r = raw[p];
      const g = raw[p + 1];
      const b = raw[p + 2];
      const o = i * 4;
      rgba[o] = r;
      rgba[o + 1] = g;
      rgba[o + 2] = b;
      rgba[o + 3] = (r === tr && g === tg && b === tb) ? 0 : 255;
    }
  } else if (colorType === 3) {
    if (!palette) throw new Error(`Indexed PNG missing PLTE in ${filePath}`);
    for (let i = 0; i < width * height; i++) {
      const idx = raw[i];
      const p = idx * 3;
      const o = i * 4;
      rgba[o] = palette[p] || 0;
      rgba[o + 1] = palette[p + 1] || 0;
      rgba[o + 2] = palette[p + 2] || 0;
      rgba[o + 3] = trns && idx < trns.length ? trns[idx] : 255;
    }
  } else if (colorType === 0) {
    const tGray = trns && trns.length >= 2 ? trns.readUInt16BE(0) : -1;
    for (let i = 0; i < width * height; i++) {
      const v = raw[i];
      const o = i * 4;
      rgba[o] = v;
      rgba[o + 1] = v;
      rgba[o + 2] = v;
      rgba[o + 3] = v === tGray ? 0 : 255;
    }
  } else if (colorType === 4) {
    for (let i = 0, p = 0; i < width * height; i++, p += 2) {
      const v = raw[p];
      const o = i * 4;
      rgba[o] = v;
      rgba[o + 1] = v;
      rgba[o + 2] = v;
      rgba[o + 3] = raw[p + 1];
    }
  }

  return { width, height, rgba };
}

// ---------------------------------------------------------------------------
// 2. Visual Feature Extraction (HSV Color Histogram + Shape Features)
// ---------------------------------------------------------------------------

const HUE_BINS = 12;        // 30-degree hue sectors
const ACHROM_BINS = 3;      // dark, mid-gray, light/white
const COLOR_BINS = HUE_BINS + ACHROM_BINS; // 15
const SAT_BINS = 4;
const VAL_BINS = 4;
const ALPHA_THRESHOLD = 32;

function rgbToHsv(r, g, b) {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;

  let h = 0;
  if (d > 1e-6) {
    if (max === rn) {
      h = ((gn - bn) / d) % 6;
    } else if (max === gn) {
      h = (bn - rn) / d + 2;
    } else {
      h = (rn - gn) / d + 4;
    }
    h *= 60;
    if (h < 0) h += 360;
  }
  const s = max === 0 ? 0 : d / max;
  const v = max;
  return [h, s, v];
}

function extractSpriteFeatures({ width, height, rgba }) {
  const colorHist = new Float64Array(COLOR_BINS);
  const satHist = new Float64Array(SAT_BINS);
  const valHist = new Float64Array(VAL_BINS);

  const mask = new Uint8Array(width * height);
  const luma = new Float32Array(width * height);

  let fgCount = 0;
  let minX = width;
  let maxX = -1;
  let minY = height;
  let maxY = -1;
  let sumY = 0;
  let sumS = 0;
  let sumV = 0;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const o = idx * 4;
      const a = rgba[o + 3];
      if (a < ALPHA_THRESHOLD) continue;

      const r = rgba[o];
      const g = rgba[o + 1];
      const b = rgba[o + 2];

      mask[idx] = 1;
      luma[idx] = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      fgCount++;

      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      sumY += y;

      const [h, s, v] = rgbToHsv(r, g, b);
      sumS += s;
      sumV += v;

      // Soft-binned HSV color histogram
      if (s < 0.15 || v < 0.12) {
        if (v < 0.28) colorHist[HUE_BINS + 0] += 1;
        else if (v < 0.72) colorHist[HUE_BINS + 1] += 1;
        else colorHist[HUE_BINS + 2] += 1;
      } else {
        const hf = (h / 360) * HUE_BINS;
        const b0 = Math.floor(hf) % HUE_BINS;
        const b1 = (b0 + 1) % HUE_BINS;
        const frac = hf - Math.floor(hf);
        colorHist[b0] += 1 - frac * 0.35;
        colorHist[b1] += frac * 0.35;
      }

      const sBin = Math.min(SAT_BINS - 1, Math.floor(s * SAT_BINS));
      const vBin = Math.min(VAL_BINS - 1, Math.floor(v * VAL_BINS));
      satHist[sBin] += 1;
      valHist[vBin] += 1;
    }
  }

  if (fgCount === 0) {
    return {
      colorHist: Array.from(colorHist),
      svHist: Array.from(new Float64Array(SAT_BINS + VAL_BINS)),
      shape: [0.5, 0.5, 0.1, 0.1, 0.5]
    };
  }

  // Normalize histograms to sum to 1
  let colorSum = 0;
  for (let i = 0; i < COLOR_BINS; i++) colorSum += colorHist[i];
  for (let i = 0; i < COLOR_BINS; i++) colorHist[i] /= colorSum || 1;

  const svHist = new Float64Array(SAT_BINS + VAL_BINS);
  for (let i = 0; i < SAT_BINS; i++) svHist[i] = satHist[i] / fgCount;
  for (let i = 0; i < VAL_BINS; i++) svHist[SAT_BINS + i] = valHist[i] / fgCount;

  // Shape features
  const fgW = maxX - minX + 1;
  const fgH = maxY - minY + 1;
  const aspectNorm = fgW / (fgW + fgH); // (0, 1), 0.5 = square
  const fillRatio = fgCount / (fgW * fgH); // compactness / solidity
  const verticalCenter = fgH > 1 ? (sumY / fgCount - minY) / (fgH - 1) : 0.5;

  // Boundary complexity & internal edge density
  let boundaryCount = 0;
  let internalEdgeCount = 0;
  let interiorCount = 0;

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const idx = y * width + x;
      if (!mask[idx]) continue;

      const isBorder =
        x === 0 || x === width - 1 || y === 0 || y === height - 1 ||
        !mask[idx - 1] || !mask[idx + 1] || !mask[idx - width] || !mask[idx + width];

      if (isBorder) {
        boundaryCount++;
      } else {
        interiorCount++;
        const gx = Math.abs(luma[idx + 1] - luma[idx - 1]);
        const gy = Math.abs(luma[idx + width] - luma[idx - width]);
        if (gx + gy > 0.16) {
          internalEdgeCount++;
        }
      }
    }
  }

  // Normalize boundary ratio by perimeter-to-area scaling (~sqrt(fgCount))
  // Circle has perimeter / sqrt(area) = 2*sqrt(pi) ~= 3.54
  const shapeComplexity = Math.min(1, (boundaryCount / Math.sqrt(fgCount)) / 10);
  const edgeDensity = interiorCount > 0 ? Math.min(1, (internalEdgeCount / interiorCount) * 2.2) : 0;

  return {
    colorHist: Array.from(colorHist),
    svHist: Array.from(svHist),
    shape: [aspectNorm, fillRatio, shapeComplexity, edgeDensity, verticalCenter]
  };
}

// ---------------------------------------------------------------------------
// 3. Semantic / Thematic Category Group Affinity
// ---------------------------------------------------------------------------

// Tight thematic groups: categories players commonly confuse conceptually
const TIGHT_GROUPS = [
  ['cat_makeup', 'cat_makeup_kit', 'cat_nail_polish', 'cat_perfume_bottles'],
  ['cat_handbag', 'cat_tote_bags', 'cat_backpacks'],
  ['cat_notebooks', 'cat_textbooks'],
  ['cat_drinks', 'cat_juice', 'cat_coffee_drinks'],
  ['cat_candy', 'cat_cupcakes', 'cat_ice_cream', 'cat_snacks'],
  ['cat_fruits', 'cat_vegetables'],
  ['cat_breakfast', 'cat_fast_food', 'cat_noodle', 'cat_sushi'],
  ['cat_jam_jars', 'cat_sauces'],
  ['cat_animals', 'cat_cats', 'cat_dogs', 'cat_birds', 'cat_fish'],
  ['cat_apron', 'cat_baby_bibs'],
  ['cat_ships', 'cat_submarines', 'cat_spaceships'],
  ['cat_corals', 'cat_seashells', 'cat_fish'],
  ['cat_garden_tools', 'cat_repair'],
  ['cat_rotary_phones', 'cat_smartphones', 'cat_radio'],
  ['cat_board_games', 'cat_chess'],
  ['cat_christmas', 'cat_gifts', 'cat_bells'],
  ['cat_candle', 'cat_lamps'],
  ['cat_flower', 'cat_mushroom']
];

// Extra-close sibling pairs (near-synonyms or overlapping domains)
const SIBLING_PAIRS = [
  ['cat_makeup', 'cat_makeup_kit'],
  ['cat_notebooks', 'cat_textbooks'],
  ['cat_handbag', 'cat_tote_bags'],
  ['cat_drinks', 'cat_juice'],
  ['cat_drinks', 'cat_coffee_drinks'],
  ['cat_animals', 'cat_cats'],
  ['cat_animals', 'cat_dogs'],
  ['cat_cats', 'cat_dogs'],
  ['cat_apron', 'cat_baby_bibs'],
  ['cat_fruits', 'cat_vegetables'],
  ['cat_jam_jars', 'cat_sauces'],
  ['cat_rotary_phones', 'cat_smartphones'],
  ['cat_perfume_bottles', 'cat_nail_polish'],
  ['cat_cupcakes', 'cat_ice_cream'],
  ['cat_candy', 'cat_snacks'],
  ['cat_ships', 'cat_submarines'],
  ['cat_garden_tools', 'cat_repair']
];

// Broad thematic domains
const BROAD_GROUPS = [
  [
    'cat_breakfast', 'cat_candy', 'cat_coffee_drinks', 'cat_cupcakes',
    'cat_drinks', 'cat_fast_food', 'cat_fruits', 'cat_ice_cream',
    'cat_jam_jars', 'cat_juice', 'cat_noodle', 'cat_nuts',
    'cat_sauces', 'cat_snacks', 'cat_sushi', 'cat_vegetables'
  ],
  ['cat_notebooks', 'cat_textbooks', 'cat_pens', 'cat_backpacks'],
  [
    'cat_bathroom', 'cat_hair_dryer', 'cat_makeup', 'cat_makeup_kit',
    'cat_nail_polish', 'cat_perfume_bottles', 'cat_first_aid'
  ],
  ['cat_christmas', 'cat_halloween', 'cat_firework', 'cat_gifts', 'cat_bells', 'cat_candle'],
  ['cat_flower', 'cat_mushroom', 'cat_corals', 'cat_seashells', 'cat_fruits', 'cat_vegetables', 'cat_nuts'],
  ['cat_board_games', 'cat_chess', 'cat_beach_toys'],
  ['cat_clock', 'cat_lamps', 'cat_radio', 'cat_rotary_phones', 'cat_keys', 'cat_bells']
];

function getSemanticAffinity(catA, catB) {
  if (catA === catB) return 1;
  for (const [a, b] of SIBLING_PAIRS) {
    if ((a === catA && b === catB) || (a === catB && b === catA)) {
      return 0.92;
    }
  }
  for (const group of TIGHT_GROUPS) {
    if (group.includes(catA) && group.includes(catB)) {
      return 0.72;
    }
  }
  for (const group of BROAD_GROUPS) {
    if (group.includes(catA) && group.includes(catB)) {
      return 0.35;
    }
  }
  return 0;
}

// ---------------------------------------------------------------------------
// 4. Similarity Metrics
// ---------------------------------------------------------------------------

function histIntersection(a, b) {
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    sum += a[i] < b[i] ? a[i] : b[i];
  }
  return sum;
}

function cosineSim(a, b) {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  if (na === 0 || nb === 0) return 0;
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

function shapeSim(a, b) {
  // Weighted Euclidean distance on [aspectNorm, fillRatio, shapeComplexity, edgeDensity, verticalCenter]
  const weights = [2.2, 1.8, 1.5, 1.3, 1.2];
  let sq = 0;
  for (let i = 0; i < a.length; i++) {
    const d = (a[i] - b[i]) * weights[i];
    sq += d * d;
  }
  // Gaussian RBF kernel with sigma tuned for discriminative spread
  return Math.exp(-sq / 0.32);
}

function visualFeatureSimilarity(featA, featB) {
  const colorInter = histIntersection(featA.colorHist, featB.colorHist);
  const colorCos = cosineSim(featA.colorHist, featB.colorHist);
  const svInter = histIntersection(featA.svHist, featB.svHist) / 2; // svHist sums to 2
  const colorScore = 0.45 * colorInter + 0.35 * colorCos + 0.20 * svInter;
  const shapeScore = shapeSim(featA.shape, featB.shape);
  return 0.60 * colorScore + 0.40 * shapeScore;
}

function averageFeatures(list, excludeIndex = -1) {
  const colorHist = new Float64Array(COLOR_BINS);
  const svHist = new Float64Array(SAT_BINS + VAL_BINS);
  const shape = new Float64Array(5);
  let count = 0;

  for (let i = 0; i < list.length; i++) {
    if (i === excludeIndex) continue;
    const f = list[i];
    for (let j = 0; j < COLOR_BINS; j++) colorHist[j] += f.colorHist[j];
    for (let j = 0; j < svHist.length; j++) svHist[j] += f.svHist[j];
    for (let j = 0; j < shape.length; j++) shape[j] += f.shape[j];
    count++;
  }

  if (count > 0) {
    for (let j = 0; j < COLOR_BINS; j++) colorHist[j] /= count;
    for (let j = 0; j < svHist.length; j++) svHist[j] /= count;
    for (let j = 0; j < shape.length; j++) shape[j] /= count;
  }

  return {
    colorHist: Array.from(colorHist),
    svHist: Array.from(svHist),
    shape: Array.from(shape)
  };
}

function clamp01(x) {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

// ---------------------------------------------------------------------------
// 5. Main Pipeline
// ---------------------------------------------------------------------------

function main() {
  // Only analyze categories that have sprite images (skip 0-sprite Level-2 parent group categories)
  const categories = createDefaultCategories().filter(
    (c) => Object.keys(c.spritePreviews || {}).length > 0
  );
  const catFeatures = new Map();
  const catPrototypes = new Map();

  let totalSprites = 0;
  let failedSprites = 0;

  for (const cat of categories) {
    const spriteEntries = Object.entries(cat.spritePreviews)
      .map(([idx, relUrl]) => [Number(idx), relUrl])
      .sort((a, b) => a[0] - b[0]);

    const features = [];
    for (const [idx, relUrl] of spriteEntries) {
      const cleanRel = decodeURIComponent(relUrl.replace(/^\.\//, ''));
      const absPath = path.join(ROOT_DIR, cleanRel);
      totalSprites++;
      try {
        const buf = fs.readFileSync(absPath);
        const img = decodePng(buf, absPath);
        const feat = extractSpriteFeatures(img);
        features[idx] = feat;
      } catch (err) {
        failedSprites++;
        console.error(`[FAIL] ${cat.id}[${idx}] (${absPath}): ${err.message}`);
      }
    }

    catFeatures.set(cat.id, features);
    catPrototypes.set(cat.id, averageFeatures(features));
  }

  if (failedSprites > 0) {
    console.error(`Decoded ${totalSprites - failedSprites}/${totalSprites} sprites with ${failedSprites} failures.`);
    process.exit(1);
  }

  const categoryIds = categories.map((c) => c.id);
  const catById = new Map(categories.map((c) => [c.id, c]));
  const n = categoryIds.length;

  // Compute raw visual similarities for all pairs to calibrate visual spread
  const rawVisMatrix = [];
  for (let i = 0; i < n; i++) {
    const idA = categoryIds[i];
    const protoA = catPrototypes.get(idA);
    const featsA = catFeatures.get(idA);
    for (let j = i + 1; j < n; j++) {
      const idB = categoryIds[j];
      const protoB = catPrototypes.get(idB);
      const featsB = catFeatures.get(idB);

      // Prototype-to-prototype similarity
      const protoSim = visualFeatureSimilarity(protoA, protoB);

      // Top-quartile cross-sprite similarity (captures partial visual overlap between categories)
      let crossTopSum = 0;
      const bestPerSprite = [];
      for (let a = 0; a < featsA.length; a++) {
        let best = 0;
        for (let b = 0; b < featsB.length; b++) {
          const s = visualFeatureSimilarity(featsA[a], featsB[b]);
          if (s > best) best = s;
        }
        bestPerSprite.push(best);
      }
      bestPerSprite.sort((x, y) => y - x);
      const topK = Math.max(1, Math.ceil(bestPerSprite.length * 0.25));
      for (let k = 0; k < topK; k++) crossTopSum += bestPerSprite[k];
      const crossSim = crossTopSum / topK;

      const combinedRawVis = 0.65 * protoSim + 0.35 * crossSim;
      rawVisMatrix.push({ i, j, idA, idB, rawVis: combinedRawVis });
    }
  }

  // Robust percentile normalization of visual similarity so [p5..p99] maps cleanly to [0.04..0.88]
  const sortedRaw = rawVisMatrix.map((e) => e.rawVis).sort((a, b) => a - b);
  const pLow = sortedRaw[Math.floor(sortedRaw.length * 0.05)];
  const pHigh = sortedRaw[Math.floor(sortedRaw.length * 0.995)];
  const span = Math.max(1e-6, pHigh - pLow);

  // Upper-triangular flat array scaled 0..1000 (int) for compact storage
  const pairConfusionInt = new Array((n * (n - 1)) / 2);
  const allPairs = [];

  let ptr = 0;
  for (const entry of rawVisMatrix) {
    const normVis = clamp01((entry.rawVis - pLow) / span);
    // Slight gamma curve so moderate visual differences stay distinguishable
    const visScore = 0.04 + 0.84 * Math.pow(normVis, 1.15);
    const semScore = getSemanticAffinity(entry.idA, entry.idB);

    // Combine visual similarity (62%) + semantic/thematic affinity (38%),
    // with a mild synergy boost when BOTH visual and semantic are high.
    const synergy = visScore * semScore * 0.12;
    const confusion = clamp01(0.62 * visScore + 0.38 * semScore + synergy);
    const scaled = Math.round(confusion * 1000);
    pairConfusionInt[ptr++] = scaled;

    allPairs.push({
      catA: entry.idA,
      catB: entry.idB,
      nameA: catById.get(entry.idA).displayName,
      nameB: catById.get(entry.idB).displayName,
      confusion: scaled / 1000,
      visScore: Math.round(visScore * 1000) / 1000,
      semScore
    });
  }

  // Compute per-sprite ambiguity [0..1]
  // For each sprite s in category C: compare leave-one-out similarity to C
  // vs closest other category prototype D != C, then calibrate via robust
  // percentile normalization so typical sprites sit around 0.25..0.50 and
  // true cross-category outliers reach 0.75..0.95.
  const rawMargins = [];
  const rawAmbByCat = new Map();

  for (let i = 0; i < n; i++) {
    const catId = categoryIds[i];
    const feats = catFeatures.get(catId);
    const margins = [];

    for (let sIdx = 0; sIdx < feats.length; sIdx++) {
      const feat = feats[sIdx];
      const ownProto = averageFeatures(feats, sIdx);
      const ownSim = visualFeatureSimilarity(feat, ownProto);

      let bestOtherSim = 0;
      let secondOtherSim = 0;
      for (let j = 0; j < n; j++) {
        if (j === i) continue;
        const otherId = categoryIds[j];
        const otherProto = catPrototypes.get(otherId);
        const vSim = visualFeatureSimilarity(feat, otherProto);
        const semBoost = getSemanticAffinity(catId, otherId) * 0.08;
        const score = vSim + semBoost;
        if (score > bestOtherSim) {
          secondOtherSim = bestOtherSim;
          bestOtherSim = score;
        } else if (score > secondOtherSim) {
          secondOtherSim = score;
        }
      }

      const otherRef = 0.7 * bestOtherSim + 0.3 * secondOtherSim;
      const margin = otherRef - ownSim;
      margins.push(margin);
      rawMargins.push(margin);
    }

    rawAmbByCat.set(catId, margins);
  }

  const sortedMargins = [...rawMargins].sort((a, b) => a - b);
  const mMed = sortedMargins[Math.floor(sortedMargins.length * 0.5)];
  const mP10 = sortedMargins[Math.floor(sortedMargins.length * 0.10)];
  const mP90 = sortedMargins[Math.floor(sortedMargins.length * 0.90)];
  const mScale = Math.max(1e-4, (mP90 - mP10) / 2.6);

  const spriteAmbiguity = {};
  for (const catId of categoryIds) {
    const margins = rawAmbByCat.get(catId);
    spriteAmbiguity[catId] = margins.map((m) => {
      // Center slightly below 0.5 (at ~0.38) so median sprite is moderately clear,
      // clear sprites drop to ~0.08..0.25, and ambiguous outliers rise to ~0.70..0.95.
      const z = (m - mMed) / mScale;
      const amb = 1 / (1 + Math.exp(-(z - 0.5)));
      return Math.round(clamp01(amb) * 1000) / 1000;
    });
  }

  // Build compact ES module output
  const dataPayload = {
    version: 1,
    categoryCount: n,
    spriteCount: totalSprites,
    categoryIds,
    pairConfusion: pairConfusionInt,
    spriteAmbiguity
  };

  const moduleSource = `// Auto-generated by scripts/buildVisualSimilarity.mjs
// Do not edit manually. Re-run: node scripts/buildVisualSimilarity.mjs
// Zero-dependency static ES module (browser + Cloudflare Worker safe).

export const VISUAL_SIMILARITY_DATA = ${JSON.stringify(dataPayload)};

const _CAT_INDEX = new Map(
  VISUAL_SIMILARITY_DATA.categoryIds.map((id, idx) => [id, idx])
);
const _N = VISUAL_SIMILARITY_DATA.categoryIds.length;
const _PAIRS = VISUAL_SIMILARITY_DATA.pairConfusion;
const _AMBIGUITY = VISUAL_SIMILARITY_DATA.spriteAmbiguity;

/**
 * Returns pairwise visual+thematic confusion score in [0..1].
 * Returns 0 if catA === catB or either category is unknown. Symmetric.
 */
export function getCategoryConfusion(catA, catB) {
  if (!catA || !catB || catA === catB) return 0;
  const idxA = _CAT_INDEX.get(catA);
  const idxB = _CAT_INDEX.get(catB);
  if (idxA === undefined || idxB === undefined) return 0;
  const lo = idxA < idxB ? idxA : idxB;
  const hi = idxA < idxB ? idxB : idxA;
  const flatIdx = lo * _N - ((lo * (lo + 1)) >> 1) + (hi - lo - 1);
  return (_PAIRS[flatIdx] || 0) / 1000;
}

/**
 * Returns per-sprite visual ambiguity in [0..1] (default 0.3 if unknown).
 */
export function getSpriteAmbiguity(catId, spriteIndex) {
  if (!catId) return 0.3;
  const arr = _AMBIGUITY[catId];
  if (!arr || !Number.isInteger(spriteIndex) || spriteIndex < 0 || spriteIndex >= arr.length) {
    return 0.3;
  }
  return arr[spriteIndex];
}

/**
 * Analyzes visual confusion risk for a level.
 * @param {object} level - Level object with cabinets[] and boxQueue[]
 * @param {Array<{id: string, displayName?: string}>} [categories=[]]
 * @returns {{ score: number, riskLevel: 'low'|'medium'|'high', topPairs: Array<{catA: string, catB: string, nameA: string, nameB: string, confusion: number}> }}
 */
export function analyzeLevelVisualRisk(level, categories = []) {
  const catMap = new Map(
    Array.isArray(categories) ? categories.map((c) => [c.id, c]) : []
  );

  const presentSet = new Set();
  let ambSum = 0;
  let ambCount = 0;

  if (level && Array.isArray(level.cabinets)) {
    for (const cab of level.cabinets) {
      if (!cab || !Array.isArray(cab.slots)) continue;
      for (const slot of cab.slots) {
        if (!slot || !Array.isArray(slot.items)) continue;
        for (const it of slot.items) {
          if (!it || it.categoryId == null) continue;
          presentSet.add(it.categoryId);
          ambSum += getSpriteAmbiguity(it.categoryId, Number(it.spriteIndex));
          ambCount++;
        }
      }
    }
  }

  if (level && Array.isArray(level.boxQueue)) {
    for (const box of level.boxQueue) {
      if (box && box.categoryId != null) presentSet.add(box.categoryId);
    }
  }

  const present = Array.from(presentSet);
  if (present.length < 2) {
    return { score: 0, riskLevel: 'low', topPairs: [] };
  }

  const pairs = [];
  let highPairCount = 0;

  for (let i = 0; i < present.length; i++) {
    for (let j = i + 1; j < present.length; j++) {
      const catA = present[i];
      const catB = present[j];
      const confusion = getCategoryConfusion(catA, catB);
      if (confusion >= 0.55) highPairCount++;
      pairs.push({
        catA,
        catB,
        nameA: catMap.get(catA)?.displayName || catA,
        nameB: catMap.get(catB)?.displayName || catB,
        confusion
      });
    }
  }

  pairs.sort((a, b) => b.confusion - a.confusion);
  const topPairs = pairs.slice(0, 5);

  const maxConf = topPairs[0]?.confusion || 0;
  const top3 = pairs.slice(0, 3);
  const top3Mean = top3.reduce((s, p) => s + p.confusion, 0) / top3.length;
  const allMean = pairs.reduce((s, p) => s + p.confusion, 0) / pairs.length;
  const avgAmb = ambCount > 0 ? ambSum / ambCount : 0.3;
  const multiPairBonus = Math.min(0.10, Math.max(0, highPairCount - 1) * 0.025);

  const rawScore = (0.38 * maxConf + 0.28 * top3Mean + 0.16 * allMean + 0.18 * avgAmb + multiPairBonus) * 100;
  const score = Math.max(0, Math.min(100, Math.round(rawScore)));
  const riskLevel = score >= 65 ? 'high' : score >= 40 ? 'medium' : 'low';

  return { score, riskLevel, topPairs };
}
`;

  fs.writeFileSync(OUTPUT_PATH, moduleSource, 'utf8');
  const sizeBytes = Buffer.byteLength(moduleSource, 'utf8');

  console.log(`Decoded ${n} categories, ${totalSprites} sprites (${failedSprites} failures).`);
  console.log(`Generated ${OUTPUT_PATH} (${(sizeBytes / 1024).toFixed(2)} KB).`);

  allPairs.sort((a, b) => b.confusion - a.confusion);
  console.log('\nTop 10 most-confused category pairs:');
  allPairs.slice(0, 10).forEach((p, idx) => {
    console.log(
      `  ${String(idx + 1).padStart(2, ' ')}. ${p.nameA} <-> ${p.nameB} (${p.catA} / ${p.catB}) : ${p.confusion.toFixed(3)} [vis=${p.visScore.toFixed(3)}, sem=${p.semScore.toFixed(2)}]`
    );
  });

  // Print distribution summary
  const confs = allPairs.map((p) => p.confusion);
  const minC = confs[confs.length - 1];
  const medC = confs[Math.floor(confs.length / 2)];
  const maxC = confs[0];
  console.log(`\nPairwise confusion stats (1830 pairs): min=${minC.toFixed(3)}, median=${medC.toFixed(3)}, max=${maxC.toFixed(3)}`);
}

main();
