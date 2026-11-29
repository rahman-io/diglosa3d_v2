export const MIN_RANDOM_WAVE_MONSTERS = 20;
export const MAX_RANDOM_WAVE_MONSTERS = 50;

function createSeededRng(seed: number): () => number {
  let a = (seed >>> 0) || 1;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateRandomWaveSeed(): number {
  return Math.max(1, Math.floor(1 + Math.random() * 2147483640));
}

export function rollRandomWaveCount(seed?: number): number {
  const rng = typeof seed === 'number' ? createSeededRng(seed ^ 0x9e3779b9) : Math.random;
  const span = MAX_RANDOM_WAVE_MONSTERS - MIN_RANDOM_WAVE_MONSTERS + 1;
  return MIN_RANDOM_WAVE_MONSTERS + Math.floor(rng() * span);
}

export function clampWaveCount(count?: number): number {
  if (typeof count !== 'number' || !Number.isFinite(count)) {
    return rollRandomWaveCount();
  }
  return Math.max(
    MIN_RANDOM_WAVE_MONSTERS,
    Math.min(MAX_RANDOM_WAVE_MONSTERS, Math.round(count)),
  );
}
