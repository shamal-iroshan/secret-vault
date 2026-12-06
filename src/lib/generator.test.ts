import { describe, expect, it } from "vitest";

import {
  characterSets,
  DEFAULT_GENERATOR,
  estimateStrength,
  generatePassword,
  MAX_LENGTH,
  MIN_LENGTH,
  randomInt,
} from "@/lib/generator";

describe("generatePassword", () => {
  it("respects the requested length and clamps out-of-range values", () => {
    expect(generatePassword({ ...DEFAULT_GENERATOR, length: 32 })).toHaveLength(32);
    expect(generatePassword({ ...DEFAULT_GENERATOR, length: 2 })).toHaveLength(MIN_LENGTH);
    expect(generatePassword({ ...DEFAULT_GENERATOR, length: 500 })).toHaveLength(MAX_LENGTH);
  });

  it("always includes every selected character set", () => {
    for (let run = 0; run < 200; run += 1) {
      const password = generatePassword({ ...DEFAULT_GENERATOR, length: MIN_LENGTH });
      expect(password).toMatch(/[A-Z]/);
      expect(password).toMatch(/[a-z]/);
      expect(password).toMatch(/\d/);
      expect(password).toMatch(/[^A-Za-z\d]/);
    }
  });

  it("only uses selected sets and excludes ambiguous characters", () => {
    const options = {
      ...DEFAULT_GENERATOR,
      upper: false,
      symbols: false,
      excludeAmbiguous: true,
      length: 64,
    };
    for (let run = 0; run < 50; run += 1) {
      expect(generatePassword(options)).toMatch(/^[a-z2-9]+$/);
      expect(generatePassword(options)).not.toMatch(/[l1o0]/);
    }
  });

  it("throws when no character set is selected", () => {
    expect(() =>
      generatePassword({
        ...DEFAULT_GENERATOR,
        upper: false,
        lower: false,
        digits: false,
        symbols: false,
      }),
    ).toThrow();
  });

  it("characters are roughly uniformly distributed", () => {
    const pool = characterSets({ ...DEFAULT_GENERATOR, upper: false, symbols: false, lower: false })
      .join("");
    const counts = new Map<string, number>();
    const samples = 50_000;
    for (let i = 0; i < samples; i += 1) {
      const char = pool[randomInt(pool.length)];
      counts.set(char, (counts.get(char) ?? 0) + 1);
    }
    const expected = samples / pool.length;
    for (const char of pool) {
      expect(Math.abs((counts.get(char) ?? 0) - expected) / expected).toBeLessThan(0.1);
    }
  });
});

describe("estimateStrength", () => {
  it("rates common weak patterns low and generated passwords high", () => {
    expect(estimateStrength("").score).toBe(0);
    expect(estimateStrength("aaaaaaaa").score).toBeLessThanOrEqual(1);
    expect(estimateStrength("password123").bits).toBeLessThan(60);
    expect(estimateStrength(generatePassword(DEFAULT_GENERATOR)).score).toBe(4);
  });
});
