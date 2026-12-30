/** Advance widths of Barlow Semi Condensed Bold in thousandths of the font size. Labels are set one weight lighter, so the results are a little too wide, never too narrow. */
const ADVANCE: Record<string, number> = Object.fromEntries(
  ([[200, " "], [227, "l"], [235, "j"], [237, "iíìî"], [247, ".,'’"], [246, "IÍ"], [319, "1:"], [335, "t"], [354, "rf"], [370, "-"], [416, "z"], [457, "sș"], [464, "y7"], [478, "v9"], [487, "3aáâãäåzcç"], [492, "5689ekéèêëx"], [499, "uüúghnñF2L"], [505, "oóôõöbdpq"], [518, "0EÉSJT"], [531, "QPC"], [546, "GRB4YOÖÓD"], [555, "XUÜHVKß"], [577, "AÄÁ"], [590, "N"], [631, "M"], [698, "w"], [755, "m"], [783, "W"]] as [number, string][])
    .flatMap(([width, chars]) => [...chars].map((char) => [char, width])),
);

export function textWidth(text: string, size: number): number {
  let sum = 0;
  for (const char of text) sum += ADVANCE[char] ?? 560;
  return (sum * size) / 1000;
}
