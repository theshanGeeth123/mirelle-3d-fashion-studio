import { clamp, type Surface, type Values } from './catalog';
import { centimeters } from './units';
export const cuts = {
  Long: 84,
  'Mid calf': 73,
  'Below knee': 60,
  Knee: 52,
  'Above knee': 46,
  Short: 39,
  Mini: 32
};
export const silhouettes = ['Straight', 'A-line', 'Box pleat', 'Knife pleat', 'Tapered'];
export const fits = {
  Relaxed: [57, 65, 60],
  Regular: [0, 0, 0],
  Tailored: [-22, -31, -35],
  Slim: [-46, -55, -73]
};
export function pattern(s: Surface, h: Values, one: boolean) {
  const unit = centimeters(h);
  const knee = -3.52 - 0.00272 * h.South + 0.0017775 * h.West - 0.0037173 * h.leg + 0.0036972 * h.knee;
  const waist = 0.86 + 0.74 - 0.006005 * h.South + 0.003555 * h.West + 0.00013 * (h.muscle + h.torso) + (one ? s.neckline * 0.0022 : 0) + s.rise * 0.0018;
  const length = waist - knee;
  const requested = s.custom ? s.fixed ? s.lengthCm / unit : s.lengthCm * length / 52 : one ? length + 1.47 - s.hem * 0.0067 : waist + 5.54 - s.hem * 0.0115;
  const drop = clamp(requested, waist + 1.56, waist + 7.02);
  const cm = Math.round(drop * unit);
  return {
    unit,
    knee,
    waist,
    hem: waist - drop,
    cm,
    placement: Math.round((drop - length) * unit),
    min: Math.ceil((waist + 1.56) * unit),
    max: Math.floor((waist + 7.02) * unit),
    relative: Math.round(52 * drop / length),
    limited: Math.abs(requested - drop) > 0.03
  };
}
// Build a radial support field in bind space. Reserve clearance around the hips,
// bridge both thighs and leave a wider opening for strides below the knee.
export function support(p: ArrayLike<number>, s: Surface) {
  const table = new Float32Array(52 * 64);
  for (let i = 0; i < p.length; i += 3) {
    const x = p[i],
      y = p[i + 1],
      z = p[i + 2] - 0.31;
    if (y < -3 || y > 2.15 || Math.abs(x) > 2.36) continue;
    const a = Math.round(32 * Math.atan2(x, z) / Math.PI);
    const r = Math.hypot(x, z);
    for (let j = -2; j <= 2; j++) for (let v = -2; v <= 2; v++) {
      const n = clamp(Math.round((y + 3) * 10) + j, 0, 51) * 64 + (a + v + 64) % 64;
      table[n] = Math.max(table[n], r - 0.014 * (Math.abs(v) + Math.abs(j)));
    }
  }
  for (let k = 0; k < 16; k++) {
    const before = table.slice();
    for (let y = 1; y < 51; y++) for (let a = 0; a < 64; a++) {
      const i = y * 64 + a;
      const mean = 0.25 * (before[i - 64] + before[i + 64] + before[y * 64 + (a + 1) % 64] + before[y * 64 + (a + 63) % 64]);
      table[i] = Math.max(before[i] - 0.002, mean);
    }
  }
  // A taut panel bridges low spots. A separable, periodic average removes
  // the grid footprints of the scattered hip samples. Retain a small margin.
  for (let pass = 0; pass < 3; pass++) {
    const raw = table.slice();
    for (let y = 2; y < 50; y++) for (let x = 0; x < 64; x++) {
      const i = y * 64 + x;
      let total = 0;
      for (let j = -2; j <= 2; j++) {
        const row = (y + j) * 64;
        total += (3 - Math.abs(j)) * (raw[row + (x + 63 & 63)] + 2 * raw[row + x] + raw[row + (x + 1 & 63)]);
      }
      table[i] = total / 36;
    }
  }
  const pad = s.fabric === 'Wool' || s.fabric === 'Denim' ? 0.078 : 0.052;
  return (a: number, y: number) => {
    const t = clamp((y + 3) * 10, 2, 50.99),
      n = Math.floor(t),
      v = (a * 32 / Math.PI + 64) % 64,
      i = Math.floor(v);
    const sample = (j: number) => table[64 * j + i] * (1 - v + i) + table[64 * j + (i + 1) % 64] * (v - i);
    return sample(n) * (1 - t + n) + sample(n + 1) * (t - n) + pad;
  };
}
