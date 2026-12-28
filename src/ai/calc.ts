// Logarithme, exponentielle et puissance de l'IA, écrits avec les seules opérations que la norme rend exactes.
// Math.log et Math.pow diffèrent au dernier chiffre d'un navigateur à l'autre, et de Rust : une partie simulée finirait par diverger.
// Copie conforme en Rust : sim/src/calc.rs.
const f64 = new Float64Array(1), u32 = new Uint32Array(f64.buffer);
const LN2_HI = 6.93147180369123816490e-1, LN2_LO = 1.90821492927058770002e-10;

/** Logarithme népérien d'un nombre normal strictement positif. */
export function log(x: number): number {
  f64[0] = x;
  let k = (u32[1] >>> 20) - 1023;
  u32[1] = (u32[1] & 0xfffff) | 0x3ff00000;
  let m = f64[0]; if (m > 1.4142135623730951) { m *= 0.5; k += 1; }
  const s = (m - 1) / (m + 1), z = s * s;
  let p = 1 / 21; for (let i = 19; i >= 3; i -= 2) p = p * z + 1 / i;
  return k * LN2_HI + (2 * s + (2 * s * z * p + k * LN2_LO));
}
/** Exponentielle. Au-delà de ±700, le résultat est 0 ou l'infini. */
export function exp(x: number): number {
  if (x < -700) return 0; if (x > 700) return Infinity;
  const k = Math.floor(x * 1.4426950408889634 + 0.5), r = x - k * LN2_HI - k * LN2_LO;
  let p = 1; for (let i = 13; i >= 1; i--) p = 1 + (p * r) / i;
  f64[0] = 0; u32[1] = (k + 1023) << 20;
  return p * f64[0];
}
/** Puissance d'un nombre positif ou nul. */
export const pow = (x: number, y: number): number => (x === 1 ? 1 : x === 0 ? (y === 0 ? 1 : 0) : exp(y * log(x)));
