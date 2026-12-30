/**
 * The arithmetic of lamps that switch their neighbours. A set of countries is a number whose bit i stands for country i.
 * Order never matters and two taps cancel out, so a solution is a set of taps: a system of linear equations over 0 and 1.
 */
export type Bits = number;

export const bit = (index: number): Bits => 1 << index;
export const has = (set: Bits, index: number) => (set & (1 << index)) !== 0;
export function countBits(set: Bits): number {
  let count = 0;
  for (let rest = set; rest; rest &= rest - 1) count++;
  return count;
}
export const members = (set: Bits): number[] => { const list: number[] = []; for (let i = 0; set >> i; i++) if (has(set, i)) list.push(i); return list; };

/** For every country the lamps that one tap turns over: its own and those of its neighbours. */
export const switchesOf = (neighbours: readonly (readonly number[])[]): Bits[] => neighbours.map((list, index) => list.reduce((set, other) => set | bit(other), bit(index)));

/** The lamps that change when each of these countries is tapped once. */
export const effectOf = (switches: readonly Bits[], taps: Iterable<number>): Bits => { let change = 0; for (const tap of taps) change ^= switches[tap]; return change; };

export interface Solver {
  /** All shortest sets of taps that light these dark lamps; empty if there is none. */
  shortest: (dark: Bits) => Bits[];
  /** Taps needed at least; Infinity if the lamps cannot all be lit. */
  par: (dark: Bits) => number;
  /** Sets of taps that together change nothing, without the empty one. */
  idle: readonly Bits[];
}

export function solverFor(switches: readonly Bits[]): Solver {
  /* Gauss: every row lights one lamp of its own (`lead`) that no other row touches. */
  const rows: { lead: Bits; lamps: Bits; taps: Bits }[] = [], loops: Bits[] = [];
  switches.forEach((own, index) => {
    let lamps = own, taps = bit(index);
    for (const row of rows) if (lamps & row.lead) { lamps ^= row.lamps; taps ^= row.taps; }
    if (!lamps) { loops.push(taps); return; }
    const lead = lamps & -lamps;
    for (const row of rows) if (row.lamps & lead) { row.lamps ^= lamps; row.taps ^= taps; }
    rows.push({ lead, lamps, taps });
  });
  const idle = loops.reduce<Bits[]>((sets, loop) => [...sets, ...sets.map((set) => set ^ loop)], [0]);

  const shortest = (dark: Bits): Bits[] => {
    let rest = dark, taps = 0;
    for (const row of rows) if (rest & row.lead) { rest ^= row.lamps; taps ^= row.taps; }
    if (rest) return [];
    // Adding taps that change nothing gives every other solution.
    const all = idle.map((set) => taps ^ set), least = Math.min(...all.map(countBits));
    return all.filter((set) => countBits(set) === least);
  };
  return { shortest, par: (dark) => { const [first] = shortest(dark); return first === undefined ? Infinity : countBits(first); }, idle: idle.slice(1) };
}

/** Whether the taps can be put in an order in which it gets brighter every time. */
export function brightens(switches: readonly Bits[], dark: Bits, taps: Bits): boolean {
  if (!taps) return true;
  return members(taps).some((tap) => {
    const after = dark ^ switches[tap];
    return countBits(after) < countBits(dark) && brightens(switches, after, taps ^ bit(tap));
  });
}
