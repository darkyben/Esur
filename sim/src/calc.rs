//! Copie conforme de src/ai/calc.ts : les mêmes opérations, dans le même ordre, donc les mêmes bits.
const LN2_HI: f64 = 6.93147180369123816490e-1;
const LN2_LO: f64 = 1.90821492927058770002e-10;

#[inline]
pub fn log(x: f64) -> f64 {
    let b = x.to_bits();
    let mut k = ((b >> 52) as i32 - 1023) as f64;
    let mut m = f64::from_bits((b & 0x000f_ffff_ffff_ffff) | 0x3ff0_0000_0000_0000);
    if m > 1.4142135623730951 { m *= 0.5; k += 1.0; }
    let s = (m - 1.0) / (m + 1.0);
    let z = s * s;
    let mut p = 1.0 / 21.0;
    let mut i = 19;
    while i >= 3 { p = p * z + 1.0 / i as f64; i -= 2; }
    k * LN2_HI + (2.0 * s + (2.0 * s * z * p + k * LN2_LO))
}
#[inline]
pub fn exp(x: f64) -> f64 {
    if x < -700.0 { return 0.0; }
    if x > 700.0 { return f64::INFINITY; }
    let k = (x * 1.4426950408889634 + 0.5).floor();
    let r = x - k * LN2_HI - k * LN2_LO;
    let mut p = 1.0;
    let mut i = 13;
    while i >= 1 { p = 1.0 + (p * r) / i as f64; i -= 1; }
    p * f64::from_bits(((k as i64 + 1023) as u64) << 52)
}
#[inline]
pub fn pow(x: f64, y: f64) -> f64 {
    if x == 1.0 { 1.0 } else if x == 0.0 { if y == 0.0 { 1.0 } else { 0.0 } } else { exp(y * log(x)) }
}

// Fonctions de JavaScript dont l'équivalent Rust diffère sur un détail.
/// `Math.round` : 0,5 va vers le haut, aussi pour les négatifs.
#[inline]
pub fn jround(x: f64) -> f64 { let f = x.floor(); if x - f >= 0.5 { f + 1.0 } else { f } }
/// `Math.max` : NaN l'emporte.
#[inline]
pub fn jmax(a: f64, b: f64) -> f64 { if a.is_nan() || b.is_nan() { f64::NAN } else if a > b { a } else { b } }

/// Le générateur du jeu (`nextRandom`).
#[derive(Clone, Copy, Debug)]
pub struct Rng(pub i32);
impl Rng {
    #[inline]
    pub fn next(&mut self) -> f64 {
        self.0 = self.0.wrapping_add(0x6d2b79f5);
        let s = self.0 as u32;
        let mut t = (s ^ (s >> 15)).wrapping_mul(1 | s);
        t = t.wrapping_add((t ^ (t >> 7)).wrapping_mul(61 | t)) ^ t;
        (t ^ (t >> 14)) as f64 / 4294967296.0
    }
    /// `Math.floor(rand() * n)`
    #[inline]
    pub fn below(&mut self, n: usize) -> usize { (self.next() * n as f64) as usize }
    /// Une nouvelle graine : `Math.floor(rand() * 2 ** 31)`
    #[inline]
    pub fn seed(&mut self) -> i32 { (self.next() * 2147483648.0) as i32 }
    pub fn shuffle<T>(&mut self, a: &mut [T]) {
        for i in (1..a.len()).rev() { let j = self.below(i + 1); a.swap(i, j); }
    }
}
