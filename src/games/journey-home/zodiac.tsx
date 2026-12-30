import { PAPER } from "./painter";

/** The animal of the year as a paper cut: cinnabar on cream, drawn around 0, 0 in a circle of radius 40. */

const RED = PAPER.cinnabar, CREAM = PAPER.cream;
const eyes = (x: number, y: number, r = 3.6) => <g>{[-x, x].map((at) => <g key={at}><circle cx={at} cy={y} r={r} fill={CREAM} /><circle cx={at * 0.96} cy={y + 0.4} r={r * 0.48} /></g>)}</g>;
/** The same drawing on both sides. */
const both = (half: React.ReactNode) => <>{half}<g transform="scale(-1 1)">{half}</g></>;
const cut = { fill: "none", stroke: CREAM, strokeWidth: 2.2, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const pen = { fill: "none", stroke: RED, strokeLinecap: "round", strokeLinejoin: "round" } as const;

/** In the order of the calendar, starting with 2020, the year of the rat. */
const ANIMALS: readonly React.ReactNode[] = [
  <> {/* Rat */}
    {both(<><circle cx="19" cy="-19" r="12" /><circle cx="19" cy="-19" r="6.5" fill={CREAM} /></>)}
    <path d="M0 31C-9 28-24 10-24-3-24-18-12-24 0-24s24 6 24 21C24 10 9 28 0 31z" />
    {eyes(9.5, -3)}<circle cy="27" r="5" fill={CREAM} /><circle cy="27" r="2.8" />
    {both(<><path d="M6 17q12-3 24-1M6 20q12 1 22 7" {...cut} strokeWidth="1.5" /><path d="M23 16.5h9M20 22.5l9 5" {...pen} strokeWidth="1.7" /><path d="M5-18q3 5 8 5" {...cut} /></>)}
  </>,
  <> {/* Ox */}
    {both(<><path d="M10-20C22-18 33-24 31-38 38-27 34-9 14-9z" /><path d="M18-10c8-3 16-2 20 3-6 5-14 6-20 3z" /></>)}
    <path d="M0-24c12 0 20 6 20 17 0 9-3 14-4 19 4 3 5 8 3 13-3 7-11 8-19 8s-16-1-19-8c-2-5-1-10 3-13-1-5-4-10-4-19 0-11 8-17 20-17z" />
    {eyes(10.5, -4)}<path d="M-14 15q14-6 28 0" {...cut} />{both(<path d="M6 23q3-3 6 0-2 4-6 0z" fill={CREAM} />)}<path d="M-6 29q6 3 12 0" {...cut} strokeWidth="1.7" />
    <path d="M0-20c-5 3-5 8-1 9 3 0 3-4 0-4M0-20c5 3 6 7 4 10" {...cut} strokeWidth="1.8" />
  </>,
  <> {/* Tiger, with the sign for king on its forehead */}
    {both(<><circle cx="20" cy="-20" r="9" /><circle cx="20" cy="-20" r="4.2" fill={CREAM} /></>)}
    <path d="M0-27c17 0 29 11 29 27S16 32 0 32-29 16-29 0-17-27 0-27z" />
    {eyes(11.5, -2, 4.2)}<path d="M-7-21h14M-6-16h12M-8-11H8M0-21v10" {...cut} strokeWidth="2" />
    {both(<><path d="M27-6 18-4M28 2l-9 0M26 10l-8-3" {...cut} strokeWidth="2.6" /><path d="M0 14c3 6 11 6 13 1" {...cut} /></>)}
    <path d="M-5 8h10l-5 5z" fill={CREAM} /><path d="M-4 20q4 5 8 0" {...cut} strokeWidth="1.8" />
  </>,
  <> {/* Rabbit */}
    {both(<><path d="M4-14C2-30 6-41 12-41s10 12 5 28z" /><path d="M9-18c-1-9 1-16 4-16s3 9 0 17z" fill={CREAM} /></>)}
    <path d="M0-19c13 0 22 9 22 23S13 32 0 32-22 18-22 4-13-19 0-19z" />
    {eyes(10, 0, 3.8)}<path d="M-3.5 11h7L0 14.5z" fill={CREAM} /><path d="M0 15v3M0 18q-4 4-8 1M0 18q4 4 8 1" {...cut} strokeWidth="1.8" /><path d="M-3 22h2.6v5H-3zM.4 22H3v5H.4z" fill={CREAM} />
    {both(<path d="M12 11l9-2M12 14l9 2" {...cut} strokeWidth="1.5" />)}
  </>,
  <> {/* Dragon */}
    {both(<><path d="M8-20C9-30 15-34 20-38M12-28c4 1 9 0 12-4M9-23c7 2 13 1 17-3" {...pen} strokeWidth="4" /><path d="M17-6C27-14 34-10 38-16 38-6 33-2 36 4 30 4 28 8 31 15 22 14 18 10 15 6z" /><path d="M9 19C20 14 28 20 27 28c0 5-6 6-7 2" {...pen} strokeWidth="2.6" /></>)}
    <path d="M0-23c10 0 19 6 19 15 0 6-4 10-6 15 3 4 5 9 3 15-2 7-9 11-16 11s-14-4-16-11c-2-6 0-11 3-15-2-5-6-9-6-15 0-9 9-15 19-15z" />
    {eyes(9.5, -5, 4.6)}{both(<><path d="M3-13q8-5 13 1" {...cut} strokeWidth="2.6" /><path d="M8 17c-4-2-6 2-3 4s6-1 4-3" {...cut} strokeWidth="1.8" /></>)}<path d="M-9 27q9 5 18 0M-5 27l1.5 3L-1 28M5 27l-1.5 3L1 28" {...cut} strokeWidth="1.7" /><path d="M0-19v7M-4 5h8M-3 9h6" {...cut} strokeWidth="1.8" />
  </>,
  <> {/* Snake */}
    <path d="M-27 21C-31 6-12-1 4 2 17 4 20 11 14 15 6 20-8 13-17 18M-27 21c3 14 42 15 53 6C35 18 33-2 19-8 8-13-5-10-9-17" {...pen} strokeWidth="11" />
    <path d="M-9-14c-8 1-15-3-16-10-1-8 6-13 14-12 9 1 13 8 11 15-1 5-4 7-9 7z" /><circle cx="-14" cy="-26" r="3.2" fill={CREAM} /><circle cx="-14.6" cy="-26" r="1.5" /><path d="M-24-21c-5 0-7 1-10 4M-29-20c-2-2-4-3-7-3" {...pen} strokeWidth="1.8" />
    <path d="M-24 14l6 5M-14 5l4 6M-2 4l1 6M8 6l-3 5M-18 27l3-6M-7 31l1-7M5 32v-7M17 30l-3-6M27 21l-7-2M29 10l-8 1M25 0l-6 5M15-7l-3 7M4-10l-1 6" {...cut} strokeWidth="2" />
  </>,
  <> {/* Horse */}
    {both(<path d="M5-22c0-8 3-13 8-16 3 6 3 13 0 18z" />)}
    <path d="M0-26c10 0 16 6 16 15 0 10-5 18-5 27 2 3 3 6 2 10-1 6-7 9-13 9s-12-3-13-9c-1-4 0-7 2-10 0-9-5-17-5-27 0-9 6-15 16-15z" />
    <path d="M0-31c-8 5-9 15-3 22-1-5 0-9 3-13 1 6 0 10-1 15 8-5 9-17 1-24z" stroke={CREAM} strokeWidth="1.7" />{eyes(10.5, -9, 3.2)}
    {both(<><path d="M17-20c10 1 14 8 13 16-3-2-6-2-8 0 2 5 1 9-3 13 0-5-2-7-5-8z" /><path d="M5 24q3-3 5 1" {...cut} /></>)}<path d="M-6 30q6 3 12 0M-8 14q8-3 16 0M-9 8q9-3 18 0" {...cut} strokeWidth="1.7" />
  </>,
  <> {/* Goat */}
    {both(<><path d="M4-18C6-34 22-42 33-32c8 8 5 22-5 24-7 1-11-6-7-11 2-3 6-3 7 0 5-4 3-11-2-13-8-3-14 6-14 17z" /><path d="M15-34l1.5 5M23-36v5.5M31-31l-4 4M35-22l-5.5 1M32-12l-4-3.5" {...cut} strokeWidth="1.8" /><path d="M14-6c8-3 18 0 23 7-8 5-18 3-22-2z" /><path d="M19-2q6 0 11 3" {...cut} strokeWidth="1.8" /></>)}
    <path d="M0-21c10 0 16 5 16 14 0 8-5 14-6 21-1 5-5 8-10 8s-9-3-10-8c-1-7-6-13-6-21 0-9 6-14 16-14z" />
    <path d="M-6 21c0 8 2 13 6 18 4-5 6-10 6-18z" /><path d="M-2 26q0 4 1.5 8M2.5 26q0 3-.5 5" {...cut} strokeWidth="1.5" />
    {eyes(9, -4, 3.5)}<path d="M-4.5 11h9L0 15.5zM0 15.5V18" {...cut} fill={CREAM} strokeWidth="1.7" /><path d="M0-17c-4 3-4 6-1 7 3 0 3-3 1-3M0-17c4 2 5 5 3 8" {...cut} strokeWidth="1.7" />
  </>,
  <> {/* Monkey */}
    {both(<><circle cx="26" cy="0" r="9" /><circle cx="26" cy="0" r="4.3" fill={CREAM} /></>)}
    <path d="M0-30c17 0 26 11 26 28S16 32 0 32-26 15-26-2-17-30 0-30z" />
    <path d="M0-12c4-7 18-8 19 4 1 7-4 9-4 13C19 18 11 27 0 27S-19 18-15 5c0-4-5-6-4-13 1-12 15-11 19-4z" fill={CREAM} />
    {both(<><circle cx="9" cy="-3" r="3" /><path d="M1.2 7.5q2-1.5 3 .5" {...pen} strokeWidth="1.8" /><path d="M5-12q5-4 9 0" {...pen} strokeWidth="1.5" /></>)}<path d="M-9 14q9 8 18 0" {...pen} strokeWidth="2.2" /><path d="M-4-26q4 5 8 0M-9-23q9 6 18 0" {...cut} strokeWidth="1.7" />
  </>,
  <> {/* Rooster */}
    <path d="M-3-20C-14-22-13-33-6-31-7-41 4-42 4-33 11-38 17-30 10-24 8-21 3-19-3-20z" />
    <path d="M-1-23c12 0 17 8 17 17 0 8 5 13 13 17-6 1-9 0-12-2 2 6 6 9 12 11-7 3-12 1-15-2 0 6 2 9 6 13-14 5-34 3-42-6-7-8-4-17 0-24 3-6 4-9 4-13 0-7 6-11 17-11z" />
    <circle cx="-4" cy="-10" r="3.8" fill={CREAM} /><circle cx="-4.5" cy="-10" r="1.8" /><path d="M-15-12-29-6-15-2z" stroke={CREAM} strokeWidth="1.8" strokeLinejoin="round" /><path d="M-15-2c-5 3-6 11-2 13s8-3 6-10z" stroke={CREAM} strokeWidth="1.8" />
    <path d="M3 2q4 4 9 4M-2 9q7 6 14 5M-7 17q10 7 20 5M-12 25q10 4 20 3" {...cut} strokeWidth="2" />
  </>,
  <> {/* Dog */}
    {both(<><path d="M12-23c10-6 19 0 20 11s-3 22-9 22-8-9-10-16z" /><path d="M21-14c5 0 7 5 6 11" {...cut} strokeWidth="2" /></>)}
    <path d="M0-26c13 0 21 8 21 21 0 7-1 11-2 15 0 13-9 21-19 21s-19-8-19-21c-1-4-2-8-2-15 0-13 8-21 21-21z" />
    {eyes(9.5, -6, 3.8)}<path d="M0 3c10 0 14 6 13 13-1 6-7 7-13 2-6 5-12 4-13-2-1-7 3-13 13-13z" fill={CREAM} /><path d="M-6 6q6-3.5 12 0-1 6-6 6.5Q-5 12-6 6z" /><path d="M-4.5 21h9c1 9-10 9-9 0z" fill={CREAM} /><path d="M0-22v10" {...cut} strokeWidth="3" />
  </>,
  <> {/* Pig */}
    {both(<><path d="M10-20c6-9 16-12 23-9 1 9-4 17-12 20z" /><path d="M18-19c4-4 7-5 10-5 0 4-3 8-7 10z" fill={CREAM} /></>)}
    <path d="M0-24c18 0 29 11 29 27S17 32 0 32-29 19-29 3-18-24 0-24z" />
    {eyes(13, -4, 3.6)}<ellipse cy="9" rx="12" ry="8.5" fill={CREAM} />{both(<ellipse cx="4.5" cy="9" rx="2" ry="3.3" />)}<path d="M-8 22q8 5 16 0" {...cut} /><path d="M-5-17q5 4 10 0" {...cut} strokeWidth="1.8" />{both(<circle cx="21" cy="9" r="2.6" fill="none" stroke={CREAM} strokeWidth="1.5" />)}
  </>,
];

const TEETH = Array.from({ length: 30 }, (_, i) => { const turn = (i / 30) * Math.PI * 2; return [Math.cos(turn), Math.sin(turn)] as const; });
/** A round paper cut with the animal of a year, in the lace of the map. */
export function Zodiac({ year, className }: { year: number; className?: string }) {
  return (
    <svg viewBox="-64 -64 128 128" className={className} aria-hidden>
      <g fill={RED}><circle r="54" />{TEETH.map(([x, y], i) => <circle key={i} cx={x * 54} cy={y * 54} r="5.6" />)}</g>
      <g fill={PAPER.deep}>{TEETH.map(([x, y], i) => <circle key={i} cx={x * 54} cy={y * 54} r="1.9" />)}</g>
      <circle r="47.5" fill={CREAM} />
      <circle r="44.5" fill="none" stroke={RED} strokeWidth="1" strokeDasharray="3.5 3.490" strokeLinecap="round" />
      <g fill={RED} transform="scale(1.01)">{ANIMALS[(((year - 2020) % 12) + 12) % 12]}</g>
    </svg>
  );
}
