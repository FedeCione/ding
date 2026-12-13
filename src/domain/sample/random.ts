/** The same text always gives the same numbers (mulberry32). */
export function createRandom(seed: string) {
  let state = 2166136261;
  for (const letter of seed) {
    state = Math.imul(state ^ letter.codePointAt(0)!, 16777619);
  }

  const next = () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  return {
    chance: (probability: number) => next() < probability,
    between: (min: number, max: number) =>
      min + Math.floor(next() * (max - min + 1)),
    pick: <T>(list: readonly T[]): T => list[Math.floor(next() * list.length)],
    weighted: <T>(list: readonly T[], weight: (item: T) => number): T => {
      const total = list.reduce((sum, item) => sum + weight(item), 0);
      let left = next() * total;
      for (const item of list) {
        left -= weight(item);
        if (left <= 0) return item;
      }
      return list[list.length - 1];
    },
  };
}

export type Random = ReturnType<typeof createRandom>;
