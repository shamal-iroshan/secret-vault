export type GeneratorOptions = {
  length: number;
  upper: boolean;
  lower: boolean;
  digits: boolean;
  symbols: boolean;
  excludeAmbiguous: boolean;
};

export const DEFAULT_GENERATOR: GeneratorOptions = {
  length: 20,
  upper: true,
  lower: true,
  digits: true,
  symbols: true,
  excludeAmbiguous: true,
};

export const MIN_LENGTH = 8;
export const MAX_LENGTH = 64;

const SETS = {
  upper: "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
  lower: "abcdefghijklmnopqrstuvwxyz",
  digits: "0123456789",
  symbols: "!@#$%^&*()-_=+[]{};:,.?/~",
} as const;

const AMBIGUOUS = /[Il1O0o]/g;

/** Uniform random integer in [0, max) using rejection sampling (no modulo bias). */
export function randomInt(max: number): number {
  if (!Number.isInteger(max) || max <= 0 || max > 2 ** 32) {
    throw new RangeError("max must be an integer in (0, 2^32]");
  }
  const limit = Math.floor(2 ** 32 / max) * max;
  const buffer = new Uint32Array(1);
  for (;;) {
    crypto.getRandomValues(buffer);
    if (buffer[0] < limit) return buffer[0] % max;
  }
}

export function characterSets(options: GeneratorOptions): string[] {
  return (Object.keys(SETS) as Array<keyof typeof SETS>)
    .filter((name) => options[name])
    .map((name) =>
      options.excludeAmbiguous ? SETS[name].replace(AMBIGUOUS, "") : SETS[name],
    );
}

/**
 * Generates a password that contains at least one character from every
 * selected set, then shuffles so required characters aren't at fixed positions.
 */
export function generatePassword(options: GeneratorOptions): string {
  const sets = characterSets(options);
  if (sets.length === 0) throw new Error("Select at least one character set");

  const length = Math.min(MAX_LENGTH, Math.max(MIN_LENGTH, Math.round(options.length)));
  const pool = sets.join("");
  const chars = sets.map((set) => set[randomInt(set.length)]);

  while (chars.length < length) chars.push(pool[randomInt(pool.length)]);

  for (let index = chars.length - 1; index > 0; index -= 1) {
    const swap = randomInt(index + 1);
    [chars[index], chars[swap]] = [chars[swap], chars[index]];
  }
  return chars.join("");
}

export type Strength = {
  bits: number;
  score: 0 | 1 | 2 | 3 | 4;
  label: "Very weak" | "Weak" | "Fair" | "Good" | "Strong";
};

/**
 * Rough entropy estimate: character-pool size × effective length, where
 * repeated and sequential characters (aaa, abc, 123) count for less.
 */
export function estimateStrength(password: string): Strength {
  if (!password) return { bits: 0, score: 0, label: "Very weak" };

  let pool = 0;
  if (/[a-z]/.test(password)) pool += 26;
  if (/[A-Z]/.test(password)) pool += 26;
  if (/\d/.test(password)) pool += 10;
  if (/[^a-zA-Z\d]/.test(password)) pool += 33;

  let effective = 1;
  for (let index = 1; index < password.length; index += 1) {
    const diff = password.charCodeAt(index) - password.charCodeAt(index - 1);
    effective += Math.abs(diff) <= 1 ? 0.25 : 1;
  }

  const bits = Math.round(effective * Math.log2(Math.max(pool, 2)));
  const score = bits < 28 ? 0 : bits < 40 ? 1 : bits < 60 ? 2 : bits < 80 ? 3 : 4;
  const labels = ["Very weak", "Weak", "Fair", "Good", "Strong"] as const;
  return { bits, score, label: labels[score] };
}
