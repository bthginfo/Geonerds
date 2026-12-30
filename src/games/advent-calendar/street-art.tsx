import type { ReactNode } from "react";
import { STREETS, type Slot, type Street } from "./calendar";

/** The painted part of the street: four old houses in the snow, in units of the drawing. Windows and gates are real buttons on top. */

export const HOUSE = 200, GABLE = 104, FLOOR = 78, GATE = 112, SKY = 40, MARGIN = 14;
export type HouseType = "timber" | "bell" | "brick" | "mansard";
export const HOUSES: Record<Street, HouseType[]> = { tall: ["timber", "bell"], wide: ["brick", "timber", "bell", "mansard"] };
/** No two houses have their floors at the same height. */
const LIFT: Record<HouseType, number> = { timber: 0, bell: 9, brick: 5, mansard: 12 };

export const streetSize = (street: Street) => ({ width: STREETS[street].houses * HOUSE + 2 * MARGIN, height: SKY + GABLE + STREETS[street].floors * FLOOR + GATE });

export interface Box { x: number; y: number; w: number; h: number }
/** Where a window is in the drawing. */
export function slotBox(slot: Slot, street: Street): Box {
  const left = MARGIN + slot.house * HOUSE, lift = LIFT[HOUSES[street][slot.house]], ground = streetSize(street).height;
  if (slot.place === "gate") return { x: left + 46, y: ground - 88, w: 108, h: 88 };
  if (slot.place === "gable") return { x: left + 72, y: SKY + 44 - lift + 6, w: 56, h: 52 };
  return { x: left + (slot.side ? 114 : 26), y: SKY + GABLE + slot.floor * FLOOR + 12 - lift + 6, w: 60, h: 58 };
}

const SNOW = "#f3f7ff", SHADE = "#c3d1f0";
interface Paint { wall: string; dark: string; trim: string; roof: string }
const PAINT: Record<HouseType, Paint> = {
  brick: { wall: "#9c3f31", dark: "#7a2c25", trim: "#ecd2a4", roof: "#5b2430" },
  timber: { wall: "#e2cfa6", dark: "#4a2d1e", trim: "#4a2d1e", roof: "#6d2f2a" },
  bell: { wall: "#2d7d80", dark: "#1f5f66", trim: "#f2e8d2", roof: "#1b4a57" },
  mansard: { wall: "#75508c", dark: "#583a70", trim: "#f0dcc0", roof: "#33375f" },
};

/** Snow lying on an edge from x to x + w, a little uneven. */
function drift(x: number, y: number, w: number, thick = 6) {
  const n = Math.max(2, Math.round(w / 22)), step = w / n;
  let d = `M${x - 2} ${y + 1}q-1-${thick} 5-${thick}`;
  d += `H${x + w - 3}q6 0 5 ${thick}`;
  for (let i = 0; i < n; i++) d += `q${-step / 2} ${i % 2 ? thick * 0.5 : thick * 0.95} ${-step} 0`;
  return `${d}Z`;
}
const Ledge = ({ x, y, w, thick = 6 }: { x: number; y: number; w: number; thick?: number }) => <path d={drift(x, y, w, thick)} fill={SNOW} />;

const Lantern = ({ x, y }: { x: number; y: number }) => <g transform={`translate(${x} ${y})`}><circle cy={11} r={26} fill="#ffc65a" opacity={0.2} /><circle cy={11} r={14} fill="#ffd98a" opacity={0.3} /><path d="M0 0v3M-6 4h12l-2 14h-8Z" fill="#ffe7a0" stroke="#1d2036" strokeWidth={2} strokeLinejoin="round" /><path d="M-8 4L0-2.500L8 4Z" fill="#1d2036" /><path d="M-8 3.500Q0-7 8 3.500Q0-1-8 3.500Z" fill={SNOW} /></g>;
const Shrub = ({ x, y, s = 1 }: { x: number; y: number; s?: number }) => <g transform={`translate(${x} ${y}) scale(${s})`}><path d="M-7-10H7L5 0H-5Z" fill="#7d3f2a" /><path d="M0-48L10-31H6L14-19H9L16-8H-16L-9-19H-14L-6-31H-10Z" fill="#17553a" /><path d="M0-48L10-31C5-29 3-34 0-33C-3-34-5-29-10-31ZM-6-31C-3-28 3-28 6-31L14-19C9-16 6-21 0-20C-6-21-9-16-14-19Z" fill={SNOW} opacity={0.92} /></g>;
/** Fir twigs around the arch of a gate. */
function Wreath({ x, y, w }: { x: number; y: number; w: number }) {
  const r = w / 2, count = 17, spots = Array.from({ length: count }, (_, i) => { const a = Math.PI - (i / (count - 1)) * Math.PI; return [x + r + Math.cos(a) * (r + 7), y + 48 - Math.sin(a) * 55] as const; });
  return <g><path d={`M${spots.map(([a, b]) => `${a.toFixed(1)} ${b.toFixed(1)}`).join("L")}`} stroke="#154c34" strokeWidth={11} fill="none" strokeLinecap="round" strokeLinejoin="round" />{spots.map(([a, b], i) => <path key={i} d={`M${a} ${b}l${i % 2 ? 6 : -6} 5M${a} ${b}l${i % 2 ? -5 : 5} 6M${a} ${b}l0-8`} stroke="#23754f" strokeWidth={2.6} strokeLinecap="round" />)}{spots.filter((_, i) => i % 2).map(([a, b], i) => <circle key={i} cx={a} cy={b + 1} r={2.8} fill={i % 2 ? "#ffd76a" : "#e8434d"} />)}<path d={`M${x + r - 13} ${y - 11}c4-7 11-5 13 1c2-6 9-8 13-1c2 6-7 9-13 5c-6 4-15 1-13-5Z`} fill="#cf2233" /></g>;
}
const SIGNS: Record<HouseType, ReactNode> = {
  // Bakery, tavern, post and toy shop.
  timber: <path d="M-7 13C-14 5-6-3 0 4C6-3 14 5 7 13M-7 13C-3 18 3 6 0 4M7 13C3 18-3 6 0 4" stroke="#d98a34" strokeWidth={3.4} fill="none" strokeLinecap="round" />,
  bell: <><circle cx={-1} cy={9} r={5.5} fill="none" stroke="#f2c14b" strokeWidth={2.6} /><path d="M4 7L12 2V15L5 11Z" fill="#f2c14b" /></>,
  brick: <><path d="M-7 3h11v14H-7Z" fill="#fff4d8" /><path d="M4 6h5v8H4" fill="none" stroke="#fff4d8" strokeWidth={2.4} /><path d="M-8 3c1-5 5-4 6-3c3-3 7 0 6 3Z" fill="#fff" /></>,
  mansard: <><path d="M-10 17C-4 21 6 21 11 17" stroke="#f2c14b" strokeWidth={2.4} fill="none" strokeLinecap="round" /><path d="M-6 17l1-7h7l2 7h-3l-1-4h-2l-1 4ZM1 11l4-8l4 2l-1 3l-3 0l-2 5Z" fill="#fff4d8" /></>,
};
const Shield = ({ type, x, y }: { type: HouseType; x: number; y: number }) => <g transform={`translate(${x} ${y})`}><path d="M-22-9H8M0-9v5" stroke="#1d2036" strokeWidth={2.4} strokeLinecap="round" /><circle cy={9} r={15} fill="#1d2440" stroke="#f2c14b" strokeWidth={1.4} />{SIGNS[type]}<path d="M-24-10q0-4 5-4H6q5 0 5 4Z" fill={SNOW} /></g>;

/** Outline of the wall with its gable. */
function wallPath(type: HouseType, x: number, top: number, ground: number) {
  const r = x + HOUSE, shoulder = top + GABLE;
  if (type === "brick") return `M${x} ${ground}V${shoulder - 14}h14v-24h16v-22h16v-20h16v-16h12v-8h52v8h12v16h16v20h16v22h16v24h14V${ground}Z`;
  if (type === "bell") return `M${x} ${ground}V${shoulder - 4}c10 0 16-6 17-18c1-18 14-20 21-28c9-11 12-34 30-46h64c18 12 21 35 30 46c7 8 20 10 21 28c1 12 7 18 17 18V${ground}Z`;
  if (type === "mansard") return `M${x} ${ground}V${shoulder - 2}H${r}V${ground}Z`;
  return `M${x + 4} ${ground}V${shoulder - 4}L${x + 100} ${top + 2}L${r - 4} ${shoulder - 4}V${ground}Z`;
}

function House({ type, x, floors, ground }: { type: HouseType; x: number; floors: number; ground: number }) {
  const { wall, dark, trim, roof } = PAINT[type], top = SKY - LIFT[type] + 6, shoulder = top + GABLE, r = x + HOUSE, hall = shoulder + floors * FLOOR, id = `street-${type}`;
  return <g>
    <clipPath id={id}><path d={wallPath(type, x, top, ground)} /></clipPath>
    {/* Chimney */}
    {type !== "brick" && <g><rect x={x + (type === "mansard" ? 150 : 146)} y={top - (type === "mansard" ? 6 : 4)} width={18} height={58} fill={type === "timber" ? "#7c3a30" : roof} /><Ledge x={x + (type === "mansard" ? 148 : 144)} y={top - (type === "mansard" ? 5 : 3)} w={22} thick={8} /></g>}
    {type === "mansard" && <><path d={`M${x - 3} ${shoulder}C${x + 6} ${shoulder - 40} ${x + 16} ${top + 24} ${x + 28} ${top + 8}H${r - 28}C${r - 16} ${top + 24} ${r - 6} ${shoulder - 40} ${r + 3} ${shoulder}Z`} fill={roof} />
      <g stroke="#474c7c" strokeWidth={1.5} fill="none">{[24, 40, 56, 72, 88].map((d, i) => <path key={d} d={`M${x + 26 - d * 0.27} ${top + d}${Array.from({ length: 12 + (i > 2 ? 1 : 0) }, () => "q6.5 6 13 0").join("")}`} />)}</g>
      <path d={`M${x + 25} ${top + 10}c4-9 10-11 18-11h114c8 0 14 2 18 11c-6 6-12 0-20 3c-10 5-18-1-28 1c-12 4-20-2-32 0c-12 4-22-1-34 1c-10 3-24 2-36-5Z`} fill={SNOW} />
      <path d={`M${x - 5} ${shoulder + 2}c-1-8 3-14 8-12c6 0 8-3 12-2h170c5-1 7 2 12 2c5-2 9 4 8 12Z`} fill={SNOW} />
      <path d={`M${x + 62} ${top + 104}V${top + 44}q38-30 76 0v60Z`} fill={wall} /><path d={`M${x + 55} ${top + 48}c0-9 6-10 10-14c22-20 48-20 70 0c4 4 10 5 10 14c-6 4-10-2-14-5c-20-16-42-16-62 0c-4 3-8 9-14 5Z`} fill={SNOW} /></>}
    <path d={wallPath(type, x, top, ground)} fill={wall} />
    <g clipPath={`url(#${id})`}>
      {type === "brick" && <path d={Array.from({ length: Math.ceil((ground - top) / 9) }, (_, row) => `M${x} ${top + row * 9}h200${Array.from({ length: 11 }, (_, i) => `M${x + i * 20 + (row % 2 ? 10 : 0)} ${top + row * 9}v9`).join("")}`).join("")} stroke={dark} strokeWidth={1.3} fill="none" opacity={0.75} />}
      {type === "timber" && <g stroke={dark} strokeWidth={7} fill="none">
        <path d={`M${x + 8} ${shoulder - 6}V${ground}M${r - 8} ${shoulder - 6}V${ground}M${x + 100} ${shoulder + 2}V${hall}`} />
        {Array.from({ length: floors + 1 }, (_, i) => <path key={i} d={`M${x} ${shoulder + i * FLOOR + 2}H${r}`} />)}
        {Array.from({ length: floors }, (_, i) => <path key={i} strokeWidth={5} d={`M${x + 11} ${shoulder + i * FLOOR + 74}l12-26M${r - 11} ${shoulder + i * FLOOR + 74}l-12-26M${x + 94} ${shoulder + i * FLOOR + 8}l0 0`} />)}
        <path strokeWidth={5} d={`M${x + 62} ${shoulder}V${top + 40}M${x + 138} ${shoulder}V${top + 40}M${x + 58} ${shoulder - 6}L${x + 34} ${shoulder - 34}M${x + 142} ${shoulder - 6}L${x + 166} ${shoulder - 34}M${x + 52} ${top + 39}H${x + 148}`} />
      </g>}
      {type === "bell" && <g fill={trim} opacity={0.92}>{Array.from({ length: floors + 1 }, (_, i) => <rect key={i} x={x} y={shoulder + i * FLOOR - 1} width={HOUSE} height={4} />)}<path d={`M${x + 4} ${shoulder}h7V${ground}h-7ZM${r - 11} ${shoulder}h7V${ground}h-7Z`} opacity={0.75} /></g>}
      {type === "mansard" && <g><path d={Array.from({ length: Math.ceil((ground - shoulder) / 13) }, (_, i) => `M${x} ${shoulder + 13 * i}h200`).join("")} stroke={dark} strokeWidth={1.4} opacity={0.65} /><g fill={trim}>{Array.from({ length: floors + 1 }, (_, i) => <rect key={i} x={x} y={shoulder + i * FLOOR} width={HOUSE} height={3.5} opacity={0.85} />)}</g>{Array.from({ length: Math.ceil((ground - shoulder) / 26) }, (_, i) => <path key={i} d={`M${x} ${shoulder + 8 + i * 26}h${i % 2 ? 12 : 17}v13h-${i % 2 ? 12 : 17}ZM${r} ${shoulder + 8 + i * 26}h-${i % 2 ? 12 : 17}v13h${i % 2 ? 12 : 17}Z`} fill={trim} opacity={0.5} />)}</g>}
      {/* The ground floor is a shade darker, and the eaves throw a shadow. */}
      <rect x={x} y={hall + 5} width={HOUSE} height={ground - hall} fill={dark} opacity={type === "timber" ? 0.16 : 0.5} />
      <path d={`M${x} ${ground}h200v-26c-60-8-140-8-200 0Z`} fill="#dfe8ff" opacity={0.13} />
      <rect x={x} y={shoulder} width={HOUSE} height={9} fill="#0d1130" opacity={0.18} />
    </g>
    {/* Snow on the gable */}
    {type === "brick" && [[0, 14], [14, 38], [30, 60], [46, 80], [62, 96]].map(([dx, up]) => <g key={dx}><Ledge x={x + dx - 1} y={shoulder - up} w={dx === 0 ? 15 : 17} thick={7} /><Ledge x={r - dx - (dx === 0 ? 14 : 16)} y={shoulder - up} w={dx === 0 ? 15 : 17} thick={7} /></g>)}
    {type === "brick" && <><Ledge x={x + 73} y={shoulder - 104} w={54} thick={9} /><path d={`M${x + 100} ${top - 8}v-16`} stroke="#1d2036" strokeWidth={2} /><path d={`M${x + 91} ${top - 23}h13l7 4l-7 4H${x + 91}l3-4Z`} fill="#f2c14b" /></>}
    {type === "timber" && <><path d={`M${x - 6} ${shoulder + 3}L${x + 100} ${top - 10}L${r + 6} ${shoulder + 3}l-9 5L${x + 100} ${top + 8}L${x + 3} ${shoulder + 8}Z`} fill={roof} /><path d={`M${x - 9} ${shoulder + 2}c-2-6 1-9 5-12L${x + 92} ${top - 14}q8-8 16 0L${r + 4} ${shoulder - 10}c4 3 7 6 5 12c-6 3-11-1-16-6L${x + 106} ${top + 1}q-6-4-12 0L${x + 7} ${shoulder - 4}c-5 5-10 9-16 6Z`} fill={SNOW} /><path d={`M${x + 100} ${top + 1}L${r - 4} ${shoulder - 3}`} stroke={SHADE} strokeWidth={2.5} strokeLinecap="round" opacity={0.7} /></>}
    {type === "bell" && <><path d={`M${x - 3} ${shoulder - 2}c-1-8 4-8 8-8c7-2 6-8 8-16c4-15 15-17 22-25c9-12 12-34 30-46c2-10 14-13 35-13s33 3 35 13c18 12 21 34 30 46c7 8 18 10 22 25c2 8 1 14 8 16c4 0 9 0 8 8c-10 3-20-2-21-16c-1-16-14-19-21-26c-10-10-13-34-29-46c-20-7-44-7-64 0c-16 12-19 36-29 46c-7 7-20 10-21 26c-1 14-11 19-21 16Z`} fill={SNOW} /><circle cx={x + 100} cy={top + 20} r={12} fill={trim} /><circle cx={x + 100} cy={top + 20} r={9} fill="#ffe9a8" /><path d={`M${x + 100} ${top + 20}v-6M${x + 100} ${top + 20}l-3-4`} stroke="#1d2036" strokeWidth={1.8} strokeLinecap="round" /></>}
    <Shield type={type} x={x + 178} y={hall + 22} />
    <Lantern x={x + 24} y={hall + 20} />
    <Shrub x={x + 22} y={ground} s={0.92} />{type !== "bell" && <Shrub x={r - 20} y={ground} s={0.7} />}
  </g>;
}

/** Frame, sill and snow of one window. */
function Frame({ box: { x, y, w, h }, type, gate }: { box: Box; type: HouseType; gate: boolean }) {
  const { trim } = PAINT[type];
  if (gate) return <g><path d={`M${x - 7} ${y + h}V${y + 48}a${w / 2 + 7} 55 0 0 1 ${w + 14} 0V${y + h}Z`} fill={type === "timber" ? "#6b4630" : trim} /><Wreath x={x} y={y} w={w} /></g>;
  const arch = type === "bell" || type === "mansard";
  return <g>
    <path d={arch ? `M${x - 5} ${y + h + 4}V${y + 9}q${w / 2 + 5}-26 ${w + 10} 0V${y + h + 4}Z` : `M${x - 5} ${y - 5}h${w + 10}v${h + 9}h-${w + 10}Z`} fill={trim} />
    {type === "brick" && <path d={`M${x + w / 2 - 5} ${y - 9}h10l-2 9h-6Z`} fill={trim} stroke={PAINT.brick.dark} strokeWidth={1} />}
    <path d={`M${x - 9} ${y + h + 3}h${w + 18}v5h-${w + 18}Z`} fill={type === "timber" ? "#6b4630" : trim} /><path d={`M${x - 9} ${y + h + 7}h${w + 18}v2.500h-${w + 18}Z`} fill="#0d1130" opacity={0.25} />
    <Ledge x={x - 8} y={y + h + 3.5} w={w + 16} thick={6} />
    {!arch && <Ledge x={x - 5} y={y - 4.5} w={w + 10} thick={4.5} />}
  </g>;
}

/** The lamps strung along the street: one more burns for every door that is open. */
export function bulbs(street: Street) {
  const { width, height } = streetSize(street), count = 24, span = width - 2 * MARGIN;
  return Array.from({ length: count }, (_, i) => {
    const t = (i + 0.5) / count, swing = STREETS[street].houses * 1.5, u = (t * swing) % 1;
    return { x: MARGIN + t * span, y: height - GATE - 3 + 22 * 4 * u * (1 - u) * 0.62 };
  });
}
const LAMPS = ["#ffd76a", "#ff7a62", "#8ed7ff", "#b6f09a"];

export function StreetArt({ street, slots, lit, className }: { street: Street; slots: readonly Slot[]; /** How many lamps burn. */ lit: number; className?: string }) {
  const { width, height } = streetSize(street), { floors } = STREETS[street], types = HOUSES[street], lamps = bulbs(street);
  return <svg viewBox={`0 0 ${width} ${height}`} aria-hidden className={className}>
    {types.map((type, i) => <House key={type} type={type} x={MARGIN + i * HOUSE} floors={floors} ground={height} />)}
    {slots.map((slot) => <Frame key={slot.door} box={slotBox(slot, street)} type={types[slot.house]} gate={slot.place === "gate"} />)}
    <path d={`M${lamps.map((lamp) => `${lamp.x.toFixed(1)} ${lamp.y.toFixed(1)}`).join("L")}`} stroke="#141a38" strokeWidth={1.6} fill="none" />
    {lamps.map((lamp, i) => <g key={i} transform={`translate(${lamp.x.toFixed(1)} ${lamp.y.toFixed(1)})`}>{i < lit && <circle cy={5} r={9} fill={LAMPS[i % 4]} opacity={0.35} />}<path d="M-1.5 0h3v2.500h-3Z" fill="#141a38" /><ellipse cy={6} rx={3.2} ry={4.2} fill={i < lit ? LAMPS[i % 4] : "#56608c"} /></g>)}
  </svg>;
}
