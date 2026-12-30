import type { ReactNode } from "react";
import type { Kind } from "./puzzles";

/** What stands in the window once its shutters are open: one little picture for each kind of puzzle, 60 by 60, standing on the sill at 55. */

const star = (x: number, y: number, outer: number, inner: number, points = 5, turn = -90) =>
  `M${Array.from({ length: points * 2 }, (_, i) => { const r = i % 2 ? inner : outer, a = ((turn + (i * 180) / points) * Math.PI) / 180; return `${(x + Math.cos(a) * r).toFixed(1)} ${(y + Math.sin(a) * r).toFixed(1)}`; }).join("L")}Z`;

const Cinnamon = ({ x, y, r, turn }: { x: number; y: number; r: number; turn: number }) => <>
  <path d={star(x, y + 1.6, r, r * 0.58, 6, turn)} fill="#6d3413" stroke="#6d3413" strokeWidth={3} strokeLinejoin="round" />
  <path d={star(x, y, r, r * 0.58, 6, turn)} fill="#a9612c" stroke="#a9612c" strokeWidth={3} strokeLinejoin="round" />
  <path d={star(x, y, r * 0.82, r * 0.5, 6, turn)} fill="#fffaf0" stroke="#fffaf0" strokeWidth={2} strokeLinejoin="round" />
</>;
const Flame = ({ x, y }: { x: number; y: number }) => <><circle cx={x} cy={y - 4} r={7} fill="#fff3b8" opacity={0.65} /><path d={`M${x} ${y}c-3.4 0-3.8-4 0-9.5c3.8 5.5 3.4 9.5 0 9.500Z`} fill="#ff8a1f" /><path d={`M${x} ${y}c-1.7 0-1.9-2.4 0-5.200c1.9 2.8 1.7 5.2 0 5.200Z`} fill="#fff0a8" /></>;

export const MOTIFS: Record<Kind, ReactNode> = {
  cookie: <>
    <path d="M30 6v8" stroke="#c8202f" strokeWidth={2} />
    <path d="M30 55C10 40 6 30 10 20.500C13.6 12 25 11.5 30 21C35 11.5 46.4 12 50 20.500C54 30 50 40 30 55Z" fill="#7a3b16" transform="translate(0 1.5)" />
    <path d="M30 54C10 39 6 29.5 10 20C13.6 11.5 25 11 30 20.500C35 11 46.4 11.5 50 20C54 29.5 50 39 30 54Z" fill="#a65a26" />
    <path d="M30 48C14.5 36.5 11.5 29 14.5 22.500C17.5 16.5 26 17 30 25.500C34 17 42.5 16.5 45.5 22.500C48.5 29 45.5 36.5 30 48Z" fill="none" stroke="#fff8ea" strokeWidth={2.2} strokeDasharray=".1 4.2" strokeLinecap="round" />
    <path d={star(30, 32.5, 6.5, 3)} fill="#e23b3b" stroke="#fff8ea" strokeWidth={1.6} strokeLinejoin="round" />
  </>,
  bauble: <>
    <path d="M4 8C18 14 40 14 56 7" stroke="#5a3a1c" strokeWidth={2} fill="none" />
    <path d="M6 8.5l-3 8M10 10l-3 10M14 11l-2 10M18 11.5l-1 9M22 12v9M38 12v9M42 11.5l1 9M46 10.5l3 9M50 9.5l4 8M54 8l4 6M8 9.5l5 8M13 11l6 8M19 12l6 6M25 12.5l3 6M35 12.5l-3 6M41 12l-6 6M47 10.5l-5 8M53 9l-5 8" stroke="#1d6b41" strokeWidth={2.2} strokeLinecap="round" /><path d="M8 7.5l2-5M16 9.5l2-6M26 10.5l1-6M35 10.5v-6M44 9l-1-6M52 7l-1-5" stroke="#2b8a57" strokeWidth={2.2} strokeLinecap="round" />
    <rect x={26.5} y={18} width={7} height={5} rx={1} fill="#f2c14b" />
    <circle cx={30} cy={38} r={16} fill="#cf2233" /><path d="M14.2 36c10 5 21.6 5 31.6 0c.3 2 .2 4-.2 6c-10 4.5-21.2 4.5-31.2 0c-.4-2-.5-4-.2-6Z" fill="#f7d469" />
    <path d="M17 39.500l3 2l3-2l3 2.600l4-2.600l4 2.600l3-2.600l3 2l3-2" stroke="#cf2233" strokeWidth={1.4} fill="none" />
    <path d="M20 45.500a13 13 0 0 1-2-4" stroke="none" /><ellipse cx={23.5} cy={29.5} rx={4} ry={2.8} fill="#fff" opacity={0.75} transform="rotate(-38 23.5 29.5)" />
    <path d="M44.5 44a16 16 0 0 1-22 8a18 18 0 0 0 22-8Z" fill="#7d0f22" opacity={0.6} />
  </>,
  letters: <><Cinnamon x={19} y={41} r={12} turn={-80} /><Cinnamon x={43} y={43} r={10} turn={-95} /><Cinnamon x={31} y={21} r={12.5} turn={-90} />
    <g fill="#a9612c" fontSize={11} fontWeight={800} textAnchor="middle" fontFamily="inherit"><text x={31} y={25}>A</text><text x={19} y={45}>B</text><text x={43} y={46.5} fontSize={9}>C</text></g>
  </>,
  stars: <>
    <path d={star(46, 13, 6, 2.6)} fill="#fffbe6" stroke="#e59a1c" strokeWidth={1} />
    <path d="M27 38L17 55M27 38l11 17M27 38v17" stroke="#5a3417" strokeWidth={3} strokeLinecap="round" />
    <path d="M9 41L6.5 35.500L35 20l4.5 8.500Z" fill="#18606b" /><path d="M9 41l-1-2.200L37.5 24l2 4.500Z" fill="#0d3f49" /><path d="M35 20l4.5 8.500l5-2.500L40 17Z" fill="#f2c14b" /><path d="M20 28l4 8" stroke="#f2c14b" strokeWidth={2.5} /><circle cx={27} cy={38} r={3.6} fill="#f2c14b" />
  </>,
  scarf: <>
    <path d="M10 14L38 46M50 14L22 46" stroke="#7a4a21" strokeWidth={2.6} strokeLinecap="round" /><circle cx={9.5} cy={13.5} r={2.8} fill="#f2c14b" /><circle cx={50.5} cy={13.5} r={2.8} fill="#f2c14b" />
    <circle cx={30} cy={39} r={16} fill="#1f6fb2" /><path d="M16 33c8-7 20-9 28-2M14.5 40c10-8 22-9 31-1M17 47.500c8-7 19-8 27-2M23 25c-5 8-5 19 1 28M33 23.500c-5 9-4 21 2 30M42 29c-4 7-4 15-1 22" stroke="#7cc0ee" strokeWidth={1.7} fill="none" strokeLinecap="round" />
    <path d="M42 51c5 5 9-1 15 3" stroke="#1f6fb2" strokeWidth={2.2} fill="none" strokeLinecap="round" />
  </>,
  post: <g transform="rotate(-6 30 36)">
    <rect x={7} y={21} width={46} height={32} rx={2.5} fill="#d9c39a" transform="translate(0 1.5)" /><rect x={7} y={20} width={46} height={32} rx={2.5} fill="#fff9ec" />
    <path d="M7.5 50.500L26 35M52.5 50.500L34 35" stroke="#d9c39a" strokeWidth={1.5} /><path d="M7.5 21.500L30 40L52.5 21.5" fill="#fdeecb" stroke="#d9c39a" strokeWidth={1.5} strokeLinejoin="round" />
    <path d="M30 45.500c-7-5-8-8.5-6.5-11c1.5-2.5 5-2.4 6.5.700c1.5-3.1 5-3.2 6.5-.700c1.5 2.5.5 6-6.5 11Z" fill="#cf2233" />
  </g>,
  ribbons: <>
    <rect x={8} y={33} width={44} height={22} rx={1.5} fill="#1c7a4d" /><rect x={6} y={30} width={48} height={7} rx={1.5} fill="#249360" /><rect x={25.5} y={30} width={9} height={25} fill="#e6333f" />
    <rect x={15} y={16} width={30} height={14} rx={1.5} fill="#cf2233" /><rect x={13} y={13} width={34} height={5.5} rx={1.5} fill="#e8434d" /><rect x={27} y={13} width={6} height={17} fill="#ffd76a" />
    <path d="M30 13C22 12 18 8 20 5c2.5-3.5 8.5 0 10 8c1.5-8 7.5-11.5 10-8c2 3-2 7-10 8Z" fill="#ffd76a" stroke="#d99a22" strokeWidth={1.2} />
  </>,
  compass: <>
    <g stroke="#5b3416" strokeWidth={3} fill="none" strokeLinecap="round"><path d="M22 23C14 19 11 12 13 5M14 15L7 11M18 20l-9-.500M38 23c8-4 11-11 9-18M46 15l7-4M42 20l9-.5" /></g>
    <path d="M17 27l-9-1.500c1 5 4 7.5 8.5 7ZM43 27l9-1.500c-1 5-4 7.5-8.5 7Z" fill="#8a5227" />
    <path d="M18 27c0-8 24-8 24 0c0 7-2.5 10-3 16c-.5 6-4 8.5-9 8.500s-8.5-2.5-9-8.500c-.5-6-3-9-3-16Z" fill="#a8683a" /><path d="M21.5 41c2-3 15-3 17 0c.5 7-3.5 10.5-8.5 10.500s-9-3.5-8.5-10.500Z" fill="#e6bd8e" />
    <circle cx={23.5} cy={32} r={2.2} fill="#2a1608" /><circle cx={36.5} cy={32} r={2.2} fill="#2a1608" /><circle cx={30} cy={42} r={5} fill="#e3202f" /><circle cx={28.5} cy={40.3} r={1.5} fill="#fff" opacity={0.8} />
    <path d="M16 55c1-4 5-6 14-6s13 2 14 6Z" fill="#1c7a4d" />
  </>,
  flight: <>
    <path d="M31 26c-2-8 3-15 11-14c8 1 10 8 7 15Z" fill="#8a5a2b" /><path d="M39 13.500c-1-4 7-4 6 .5" fill="none" stroke="#e6333f" strokeWidth={2.5} />
    <path d="M7 24c5-2 9 1 9 6c0 3 3 4 7 4h11c4 0 5-9 14-9c6 0 7 4 5 7c-2 9-6 14-13 14H20C11 46 5 34 7 24Z" fill="#c81f30" /><path d="M9.5 27c0 9 5 15 11 15h19c5 0 8-3 10-8" stroke="#ffd76a" strokeWidth={1.8} fill="none" strokeLinecap="round" />
    <path d="M20 46v6M40 46v6M8 52h40c5 0 7-3 6-7" stroke="#e0a02c" strokeWidth={2.8} fill="none" strokeLinecap="round" />
  </>,
  clock: <>
    <path d="M17 50l-4 5M43 50l4 5" stroke="#0d3f49" strokeWidth={4} strokeLinecap="round" /><path d="M12 22a10 10 0 0 1 13-10ZM48 22a10 10 0 0 0-13-10Z" fill="#f2c14b" /><path d="M30 13V8M26 8h8" stroke="#0d3f49" strokeWidth={2.6} strokeLinecap="round" />
    <circle cx={30} cy={34} r={20} fill="#18707c" /><circle cx={30} cy={34} r={15.5} fill="#fffaf0" />
    <path d="M30 21.500v2.500M30 44v2.500M17.5 34H20M40 34h2.5" stroke="#0d3f49" strokeWidth={2} strokeLinecap="round" /><path d="M30 34V25M30 34l-5.5-10" stroke="#c81f30" strokeWidth={2.6} strokeLinecap="round" /><circle cx={30} cy={34} r={2.2} fill="#0d3f49" />
  </>,
  route: <>
    <g fill="#fff" opacity={0.85}><circle cx={17} cy={15} r={3.5} /><circle cx={24} cy={9.5} r={5} /><circle cx={34} cy={6.5} r={4} /></g>
    <rect x={11.5} y={20} width={7} height={13} fill="#0d3f49" /><rect x={10} y={18} width={10} height={4} rx={1} fill="#f2c14b" />
    <path d="M7 32h29v15H7a7.5 7.5 0 0 1 0-15Z" fill="#1c7a4d" /><path d="M33 20h20v27H33Z" fill="#c81f30" /><path d="M30 17h26v5H30Z" fill="#0d3f49" /><rect x={38} y={26} width={10} height={9} rx={1} fill="#ffe9a8" />
    <path d="M24 32v15" stroke="#ffd76a" strokeWidth={2} /><path d="M2 47h54v3H2Z" fill="#0d3f49" />
    <g fill="#5a3417" stroke="#ffd76a" strokeWidth={2}><circle cx={12} cy={50} r={5} /><circle cx={25} cy={50} r={5} /><circle cx={44} cy={49} r={6.5} /></g>
  </>,
  tree: <>
    <path d="M22 48h16l-2 8H24Z" fill="#c81f30" /><rect x={27.5} y={43} width={5} height={6} fill="#5a3417" />
    <path d="M30 6L41 21h-5l9 12h-6l9 12H12l9-12h-6l9-12h-5Z" fill="#1a6b43" strokeLinejoin="round" stroke="#1a6b43" strokeWidth={2} /><path d="M30 6L41 21h-5l9 12h-6l9 12H34C38 32 34 18 30 6Z" fill="#0f4f30" opacity={0.65} />
    <path d="M20 24c6 3 13 3 19-1M16 37c9 4 20 4 28-1" stroke="#ffd76a" strokeWidth={1.6} fill="none" />
    <g fill="#ff5a4f"><circle cx={27} cy={18} r={2.3} /><circle cx={35} cy={30} r={2.6} /><circle cx={21} cy={42} r={2.6} /></g><g fill="#7fd0ff"><circle cx={24} cy={31} r={2.4} /><circle cx={40} cy={42} r={2.4} /></g><path d={star(30, 6.5, 5, 2.2)} fill="#ffe27a" stroke="#d98a14" strokeWidth={0.8} />
  </>,
  candles: <>
    <rect x={10.5} y={30} width={8} height={18} rx={1} fill="#e8434d" /><rect x={26} y={22} width={8} height={26} rx={1} fill="#fff6e2" /><rect x={41.5} y={34} width={8} height={14} rx={1} fill="#e8434d" />
    <Flame x={14.5} y={29} /><Flame x={30} y={21} /><Flame x={45.5} y={33} />
    <path d="M4 49c8-5 44-5 52 0c2 4-6 7-26 7S2 53 4 49Z" fill="#17603c" /><path d="M8 48l-4-4M16 47l-3-5M24 46.500l-1-5M37 46.500l1-5M44 47l3-5M52 48l4-4M20 53l-5 3M40 53l5 3" stroke="#27895a" strokeWidth={2} strokeLinecap="round" /><g fill="#ff4b46"><circle cx={21} cy={50} r={2.2} /><circle cx={24.5} cy={51.5} r={2} /><circle cx={38} cy={50.5} r={2.2} /></g>
  </>,
  intruder: <>
    <path d="M20 53l-5 3h13ZM40 53l5 3H32Z" fill="#f08a1c" /><path d="M14 37C8 42 8 47 10 49C14 47 16 44 17 41ZM46 37c6 5 6 10 4 12c-4-2-6-5-7-8Z" fill="#1c2b46" />
    <path d="M30 14c-10 0-16 9-16 23c0 11 6 18 16 18s16-7 16-18c0-14-6-23-16-23Z" fill="#26375a" /><path d="M30 25c-7-4-11 0-10.5 6c0 14 2 22 10.5 22s10.5-8 10.5-22c.5-6-3.5-10-10.5-6Z" fill="#fffaf0" />
    <circle cx={25} cy={28} r={2} fill="#14203a" /><circle cx={35} cy={28} r={2} fill="#14203a" /><path d="M26.5 32h7L30 37Z" fill="#f08a1c" />
    <path d="M15.5 22C18 8 34 3 45 12c3 3 4 6 4 8L44 23C36 17 24 17 15.5 22Z" fill="#cf2233" /><path d="M15 21c8-5 22-5 30 0" stroke="#fffaf0" strokeWidth={5} strokeLinecap="round" /><circle cx={50} cy={22} r={4} fill="#fffaf0" />
  </>,
  memory: <>
    <path d="M3 9C20 15 40 15 57 9" stroke="#7a4a21" strokeWidth={1.6} fill="none" /><g fill="#f2c14b"><rect x={15} y={9} width={3.5} height={9} rx={1} /><rect x={42} y={9} width={3.5} height={9} rx={1} /></g>
    {[0, 27].map((x) => <g key={x} transform={x ? "translate(60 0) scale(-1 1)" : undefined}><path d="M9 26c0-4 15-4 15 0v14c4-3 7-1 5 3c-2 5-6 9-12 9S8 48 8 42Z" fill="#cf2233" /><rect x={7.5} y={17} width={18} height={9} rx={3} fill="#fffaf0" /><path d="M16.5 31v12M11.5 34l10 6M21.5 34l-10 6" stroke="#fffaf0" strokeWidth={1.7} strokeLinecap="round" /></g>)}
  </>,
  swap: <>
    <rect x={19} y={51} width={22} height={5} rx={1} fill="#1c7a4d" /><path d="M24 40h5v12h-5ZM31 40h5v12h-5Z" fill="#fffaf0" /><path d="M22 47h7.500v5H22ZM30.5 47H38v5h-7.500Z" fill="#1c2b46" />
    <rect x={20} y={27} width={20} height={16} rx={2} fill="#cf2233" /><path d="M20 38h20" stroke="#1c2b46" strokeWidth={2.6} /><path d="M30 28v14" stroke="#ffd76a" strokeWidth={2} /><rect x={14.5} y={27} width={5} height={15} rx={2.5} fill="#a3172a" /><rect x={40.5} y={27} width={5} height={15} rx={2.5} fill="#a3172a" /><path d="M13.5 27.500h7M39.5 27.500h7" stroke="#ffd76a" strokeWidth={2.5} strokeLinecap="round" />
    <rect x={22} y={13} width={16} height={14} rx={2.5} fill="#f6cfa6" /><path d="M22 21c3 4 13 4 16 0v6H22Z" fill="#fffaf0" /><rect x={26} y={20.5} width={8} height={3.5} fill="#fff" stroke="#8a2a1c" strokeWidth={1} /><circle cx={26.5} cy={17} r={1.5} fill="#1c2b46" /><circle cx={33.5} cy={17} r={1.5} fill="#1c2b46" /><path d="M24 14h4M32 14h4" stroke="#5a3417" strokeWidth={1.5} />
    <rect x={20.5} y={3} width={19} height={10} rx={2} fill="#1c2b46" /><path d="M20.5 11h19" stroke="#ffd76a" strokeWidth={2.4} /><path d={star(30, 6.5, 3, 1.3)} fill="#ffd76a" />
  </>,
  gap: <>
    <path d="M3 45c10-5 44-5 54 0c1 6-3 10-27 10S2 51 3 45Z" fill="#f3dda8" /><path d="M3 47c10 6 44 6 54 0c0 5-4 8-27 8S3 52 3 47Z" fill="#d9b876" />
    <path d={star(20, 47, 6.5, 3)} transform="matrix(1 0 0 .6 0 18)" fill="#a7793a" />
    <g transform="rotate(-28 32 24)"><rect x={2} y={21} width={60} height={6} rx={3} fill="#a3172a" /><rect x={12} y={16} width={40} height={16} rx={4} fill="#d59c5c" /><path d="M14 19h36" stroke="#f1c890" strokeWidth={2.5} strokeLinecap="round" /></g>
    <path d={star(43, 45, 9, 4.2)} transform="matrix(1 0 0 .7 0 13)" fill="none" stroke="#8d9bb0" strokeWidth={3} strokeLinejoin="round" />
  </>,
  wishes: <>
    <path d="M13 9h30c4 0 6 3 6 6v2h-8v32c0 4-3 6-6 6H16c4 0 5-3 5-6V15c0-3-3-6-8-6Z" fill="#fff9ec" /><path d="M13 9c-5 0-6 8 0 8h8v-2c0-3-3-6-8-6Z" fill="#e4cfa2" /><path d="M16 55c-6 0-7-8 0-8h19c-1 5 1 8 4 7c-1 1-3 1-4 1Z" fill="#e4cfa2" />
    <path d="M26 22h10M26 28h10M26 34h7M26 40h10" stroke="#8a5227" strokeWidth={1.9} strokeLinecap="round" />
    <path d="M55 14C44 20 39 31 37 44c8-6 16-14 18-30Z" fill="#cf2233" /><path d="M54 16C46 26 41 36 35 49" stroke="#7d0f22" strokeWidth={1.5} fill="none" strokeLinecap="round" />
  </>,
  starcount: <>
    <path d="M30 0v10" stroke="#7a4a21" strokeWidth={1.5} />
    <path d={star(30, 32, 23, 8, 8)} fill="#ffe9a0" stroke="#e59a1c" strokeWidth={1} strokeLinejoin="round" />
    {Array.from({ length: 8 }, (_, i) => <path key={i} d="M30 32L30 9L33.1 24.500Z" fill="#e0342f" transform={`rotate(${i * 45} 30 32)`} />)}<circle cx={30} cy={32} r={3.5} fill="#fffbe6" />
  </>,
  north: <>
    <ellipse cx={30} cy={43} rx={17} ry={13} fill="#eef4ff" /><path d="M13 45c-3 5-2 10 4 10h7c0-6-5-10-11-10ZM47 45c3 5 2 10-4 10h-7c0-6 5-10 11-10Z" fill="#d6e2f7" />
    <circle cx={18.5} cy={14} r={4.5} fill="#dbe6fa" /><circle cx={41.5} cy={14} r={4.5} fill="#dbe6fa" /><path d="M30 8c-10 0-15 6-15 13s6 12 15 12s15-5 15-12S40 8 30 8Z" fill="#f7faff" />
    <circle cx={24} cy={19} r={1.9} fill="#17233c" /><circle cx={36} cy={19} r={1.9} fill="#17233c" /><ellipse cx={30} cy={25.5} rx={7} ry={5} fill="#e1eafb" /><ellipse cx={30} cy={23.5} rx={2.8} ry={2} fill="#17233c" /><path d="M30 25.500v2.5" stroke="#17233c" strokeWidth={1.2} />
    <path d="M17 31c8 5 18 5 26 0l1 5c-8 5-20 5-28 0Z" fill="#cf2233" /><path d="M36 35l6-1l2 13l-6 1Z" fill="#cf2233" /><path d="M37 43l6.5-1" stroke="#fffaf0" strokeWidth={2} />
  </>,
  parcel: <>
    <path d="M8 24C8 10 17 3 30 3s22 7 22 21c-4-4-8-4-11 0c-3-4-7.5-4-11 0c-3.5-4-8-4-11 0c-3-4-7-4-11 0Z" fill="#fffaf0" /><path d="M19 24C19 12 23 5 30 3c7 2 11 9 11 21c-3-4-7.5-4-11 0c-3.5-4-8-4-11 0Z" fill="#cf2233" /><path d="M30 3v21" stroke="#fffaf0" strokeWidth={0.8} />
    <path d="M8 24L23 40M19 24l6 16M41 24l-6 16M52 24L37 40" stroke="#5a3417" strokeWidth={1.2} /><rect x={20} y={39} width={20} height={16} rx={1.5} fill="#1c7a4d" /><path d="M30 39v16M20 46h20" stroke="#ffd76a" strokeWidth={3} />
  </>,
  places: <>
    <circle cx={30} cy={28} r={21} fill="#bfe0f5" /><path d="M10.5 36c8-5 14 2 20-1s12-3 18 1c-3 8-10 13-19 13s-16-5-19-13Z" fill="#fff" />
    <path d="M22 37V24l8-7l8 7v13Z" fill="#c2543a" /><path d="M20 25.500l10-9l10 9" stroke="#fff" strokeWidth={3} fill="none" strokeLinecap="round" /><rect x={27} y={29} width={6} height={8} rx={3} fill="#ffe27a" /><path d="M30 17V9M27.5 11.500h5" stroke="#5a3417" strokeWidth={1.6} />
    <g fill="#fff"><circle cx={17} cy={20} r={1.5} /><circle cx={42} cy={15} r={1.6} /><circle cx={45} cy={27} r={1.4} /><circle cx={20} cy={12} r={1.3} /><circle cx={15} cy={30} r={1.2} /></g><circle cx={30} cy={28} r={21} fill="none" stroke="#fff" strokeWidth={1.6} opacity={0.9} /><path d="M15 19a17 17 0 0 1 7-7" stroke="#fff" strokeWidth={2.5} fill="none" strokeLinecap="round" />
    <path d="M14 47h32l4 8H10Z" fill="#7a3b16" /><path d="M13 50.500h34" stroke="#f2c14b" strokeWidth={1.6} />
  </>,
  fib: <>
    <path d="M44 53c9 0 12-6 9-13" stroke="#2b2340" strokeWidth={4.5} fill="none" strokeLinecap="round" /><path d="M15 55c-2-12 3-20 15-20s17 8 15 20Z" fill="#2b2340" />
    <path d="M14 15l3 12M46 15l-3 12" stroke="none" /><path d="M13.5 26L13 12l10 7h14l10-7l-.5 14c1 9-6 14-16.5 14s-17.5-5-16.5-14Z" fill="#372d52" />
    <ellipse cx={22.5} cy={27} rx={4} ry={4.4} fill="#b8f06a" /><ellipse cx={37.5} cy={27} rx={4} ry={4.4} fill="#b8f06a" /><ellipse cx={23.5} cy={27} rx={1.3} ry={3.8} fill="#151024" /><ellipse cx={38.5} cy={27} rx={1.3} ry={3.8} fill="#151024" /><path d="M28.5 32h3L30 34ZM30 34c0 2-3 2.5-4 1M30 34c0 2 3 2.5 4 1" stroke="#ff9aa8" strokeWidth={1.2} fill="#ff9aa8" />
    <path d="M19 18C21 5 34 2 42 6c5 2 7 5 8 8L42 19Z" fill="#cf2233" /><path d="M18.5 19.5c7-3 16-3.5 23.5-1" stroke="#fffaf0" strokeWidth={5} strokeLinecap="round" /><circle cx={51} cy={15.5} r={3.5} fill="#fffaf0" />
  </>,
  final: <>
    {Array.from({ length: 12 }, (_, i) => <path key={i} d="M30 30L28.5 -6h3Z" fill="#fff6cf" opacity={0.65} transform={`rotate(${i * 30} 30 30)`} />)}
    <path d={star(30, 31, 25, 10.5)} fill="#f0a020" stroke="#f0a020" strokeWidth={3} strokeLinejoin="round" /><path d={star(30, 30, 23, 9.8)} fill="#ffe07a" stroke="#ffe07a" strokeWidth={2} strokeLinejoin="round" />
    <path d="M30 30L30 6L36 22ZM30 30L53 22.500L39.5 33ZM30 30L44 49L30 40ZM30 30L16 49L20.5 33ZM30 30L7 22.500L24 22Z" fill="#fff8d8" opacity={0.9} />
  </>,
};

export function Motif({ kind, className }: { kind: Kind; className?: string }) {
  return <svg viewBox="0 0 60 60" aria-hidden className={className}>{MOTIFS[kind]}</svg>;
}
