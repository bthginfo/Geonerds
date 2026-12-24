/**
 * QR codes for short links, so that a friend can join by pointing the camera at
 * the screen. Byte mode, versions 1 to 5, lowest error correction: a screen has
 * no scratches, and fewer modules are easier to read from across a table.
 */
const DATA_WORDS = [19, 34, 55, 80, 108], CHECK_WORDS = [7, 10, 15, 20, 26];

const EXP: number[] = [], LOG: number[] = [];
for (let i = 0, value = 1; i < 255; i++) { EXP[i] = EXP[i + 255] = value; LOG[value] = i; value = (value << 1) ^ (value & 128 ? 0x11d : 0); }
const times = (a: number, b: number) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);

/** Reed-Solomon check words. */
export function checkWords(data: readonly number[], count: number): number[] {
  let generator = [1];
  for (let i = 0; i < count; i++) { const old = generator; generator = [...old, 0].map((value, at) => value ^ times(old[at - 1] ?? 0, EXP[i])); }
  const rest = [...data, ...Array<number>(count).fill(0)];
  for (let i = 0; i < data.length; i++) { const lead = rest[i]; if (lead) generator.forEach((value, at) => { rest[i + at] ^= times(value, lead); }); }
  return rest.slice(data.length);
}

const MASKS: ((row: number, column: number) => boolean)[] = [
  (r, c) => (r + c) % 2 === 0, (r) => r % 2 === 0, (_, c) => c % 3 === 0, (r, c) => (r + c) % 3 === 0,
  (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0, (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
  (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0, (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
];

/** How hard a pattern is to read: long runs, blocks, false finder patterns, too dark or too light. */
function penalty(grid: readonly (readonly boolean[])[]): number {
  const size = grid.length, lines = [...grid, ...grid.map((_, c) => grid.map((row) => row[c]))];
  let sum = 0;
  for (const line of lines) {
    const text = line.map((dark) => (dark ? "1" : "0")).join("");
    for (const run of text.match(/0{5,}|1{5,}/g) ?? []) sum += run.length - 2;
    for (let i = 0; i + 11 <= size; i++) if (["10111010000", "00001011101"].includes(text.slice(i, i + 11))) sum += 40;
  }
  for (let r = 1; r < size; r++) for (let c = 1; c < size; c++) if (grid[r][c] === grid[r - 1][c] && grid[r][c] === grid[r][c - 1] && grid[r][c] === grid[r - 1][c - 1]) sum += 3;
  const dark = grid.flat().filter(Boolean).length / size ** 2;
  return sum + Math.floor(Math.abs(dark - 0.5) * 20) * 10;
}

/** Rows of modules, true for dark. Null if the text is too long. */
export function qrCode(text: string): boolean[][] | null {
  const bytes = [...new TextEncoder().encode(text)];
  const version = DATA_WORDS.findIndex((words) => bytes.length + 2 <= words) + 1;
  if (!version) return null;
  const capacity = DATA_WORDS[version - 1];
  // Mode 0100, length, bytes, end 0000, then the two filler words.
  const bits = ["0100", ...[bytes.length, ...bytes].map((value) => value.toString(2).padStart(8, "0")), "0000"].join("");
  const data = bits.match(/.{8}/g)!.map((word) => parseInt(word, 2));
  for (let i = 0; data.length < capacity; i++) data.push(i % 2 ? 0x11 : 0xec);
  const stream = [...data, ...checkWords(data, CHECK_WORDS[version - 1])].map((word) => word.toString(2).padStart(8, "0")).join("");

  const size = 17 + 4 * version;
  const fixed: (boolean | undefined)[][] = Array.from({ length: size }, () => Array<boolean | undefined>(size).fill(undefined));
  const square = (row: number, column: number, reach: number, light: number) => {
    for (let r = -reach; r <= reach; r++) for (let c = -reach; c <= reach; c++) if (fixed[row + r] && column + c >= 0 && column + c < size) { const ring = Math.max(Math.abs(r), Math.abs(c)); fixed[row + r][column + c] = ring !== light && ring !== 4; }
  };
  for (const [row, column] of [[3, 3], [3, size - 4], [size - 4, 3]]) square(row, column, 4, 2);
  if (version > 1) square(size - 7, size - 7, 2, 1);
  for (let i = 8; i < size - 8; i++) fixed[6][i] = fixed[i][6] = i % 2 === 0;

  /** Error correction level and mask, written twice around the corners. */
  const format = (grid: (boolean | undefined)[][], mask: number) => {
    let rest = (0b01000 | mask) << 10;
    for (let bit = 14; bit >= 10; bit--) if (rest & (1 << bit)) rest ^= 0x537 << (bit - 10);
    const word = (((0b01000 | mask) << 10) | rest) ^ 0x5412, at = (bit: number) => Boolean((word >> bit) & 1);
    for (let i = 0; i < 15; i++) {
      grid[i < 6 ? i : i < 8 ? i + 1 : size - 15 + i][8] = at(i);
      grid[8][i < 8 ? size - 1 - i : i === 8 ? 7 : 14 - i] = at(i);
    }
    grid[size - 8][8] = true;
  };
  format(fixed, 0);

  let best: boolean[][] | null = null, least = Infinity;
  MASKS.forEach((flips, mask) => {
    const grid = fixed.map((row) => [...row]);
    let next = 0;
    for (let right = size - 1, up = true; right > 0; right -= 2, up = !up) {
      if (right === 6) right--;
      for (let step = 0; step < size; step++) for (const column of [right, right - 1]) {
        const row = up ? size - 1 - step : step;
        if (grid[row][column] === undefined) grid[row][column] = (stream[next++] === "1") !== flips(row, column);
      }
    }
    format(grid, mask);
    const done = grid as boolean[][], cost = penalty(done);
    if (cost < least) { least = cost; best = done; }
  });
  return best;
}

/** The dark modules as one drawing path. */
export const qrPath = (code: readonly (readonly boolean[])[]) => code.map((row, y) => {
  let path = "";
  for (let x = 0; x < row.length; x++) if (row[x]) { const from = x; while (row[x + 1]) x++; path += `M${from} ${y}h${x - from + 1}v1h-${x - from + 1}z`; }
  return path;
}).join("");
