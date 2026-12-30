import { PAPER } from "./painter";

/** The passengers, cut from paper: cinnabar on cream, drawn in a box of 48 by 48. */

const RED = PAPER.cinnabar, CREAM = PAPER.cream;
export const PORTRAITS = 10;

const eyes = <g fill={RED} stroke="none"><circle cx="20.3" cy="21.2" r="1.2" /><circle cx="27.7" cy="21.2" r="1.2" /></g>;
const smile = <path d="M21.4 26q2.6 2.1 5.2 0" fill="none" strokeWidth="1.3" />;
const cheeks = <><circle cx="17.7" cy="24.4" r="1.15" fill={RED} opacity=".55" stroke="none" /><circle cx="30.3" cy="24.4" r="1.15" fill={RED} opacity=".55" stroke="none" /></>;
const face = <ellipse cx="24" cy="21.5" rx="8.6" ry="9.4" fill={CREAM} strokeWidth="1.5" />;
/** Shoulders with a cut collar. */
const coat = (collar: React.ReactNode) => <><path d="M7 48c.4-9.6 7-14.6 17-14.6S40.6 38.4 41 48z" fill={RED} stroke="none" />{collar}</>;
const buttons = <g fill={CREAM} stroke="none"><path d="M20 33.3 24 38.5 28 33.3 26.5 32.5h-5z" /><circle cx="24" cy="42" r="1" /><circle cx="24" cy="45.6" r="1" /></g>;
const scarf = <g><path d="M14.5 33.8q9.5 5.4 19 0l1 4q-10.5 5.6-21 0z" fill={CREAM} strokeWidth="1.3" /><path d="M18 37.7v2.2M22 38.7v2.3M26 38.7v2.3M30 37.7v2.2" strokeWidth="1.2" /></g>;
const zip = <path d="M24 34v14M17 35.5l7 3.3 7-3.3" fill="none" stroke={CREAM} strokeWidth="1.5" />;
const flower = <g fill={CREAM} stroke="none"><circle cx="15.5" cy="41" r="1.2" /><circle cx="13.3" cy="42.6" r="1.2" /><circle cx="14.2" cy="45" r="1.2" /><circle cx="16.8" cy="45" r="1.2" /><circle cx="17.7" cy="42.6" r="1.2" /></g>;

/** Hair, hats and everything that makes somebody somebody. `behind` lies under the face, `front` over it. */
const LOOKS: readonly { behind?: React.ReactNode; front: React.ReactNode; coat: React.ReactNode; bare?: boolean }[] = [
  { // Grandmother with a bun and glasses
    behind: <><circle cx="24" cy="8" r="4.6" fill={RED} stroke="none" /><ellipse cx="24" cy="19" rx="10.6" ry="10" fill={RED} stroke="none" /></>,
    front: <><path d="M15.3 19.5c1-6 5-8.3 8.7-8.3s7.7 2.3 8.7 8.3c-2.8-3.6-5.5-5-8.7-5s-5.9 1.4-8.7 5z" fill={RED} stroke="none" /><path d="M17.2 6.6 31 8.4" stroke={CREAM} strokeWidth="1.1" /><g fill="none" strokeWidth="1.1"><circle cx="20.2" cy="21" r="2.9" /><circle cx="27.8" cy="21" r="2.9" /><path d="M23.1 20.6h1.8" /></g></>,
    coat: coat(<>{buttons}{flower}</>), bare: true,
  },
  { // Man in a flat cap
    front: <><path d="M14.8 17.3c-.8-6 3.2-9.3 9.4-9.3 6.5 0 10 3 9.6 8.6z" fill={RED} stroke="none" /><path d="M13.2 17.8c5-2.3 13-2.7 18-1.3 3 .8 3.9 2 3.4 3.3-6-2.6-14-2.7-21-.6-1-.3-1.2-1-.4-1.4z" fill={RED} stroke={CREAM} strokeWidth=".8" /></>,
    coat: coat(zip),
  },
  { // Young woman with a ponytail
    behind: <path d="M33 11c6 1 7.6 8 5.4 13.4-.8 2-2.8 3.2-4.4 2.2 1.5-3.2.6-8-3.4-11z" fill={RED} stroke="none" />,
    front: <path d="M14.9 21.5C13.4 13 18 8.3 24.3 8.3c6.2 0 10.3 4.4 8.8 12.6-1.3-3.3-3.6-5.2-6.3-6.4-2 2.7-7.4 3.3-11.9 7z" fill={RED} stroke="none" />,
    coat: coat(scarf),
  },
  { // Little girl with two knots of hair
    behind: <><circle cx="14" cy="10.5" r="4.6" fill={RED} stroke="none" /><circle cx="34" cy="10.5" r="4.6" fill={RED} stroke="none" /></>,
    front: <><path d="M15 20c0-7.4 4-10.5 9-10.5s9 3.1 9 10.5c-1.7-2.6-3.4-3.7-5-4l-1.7 2-2.3-2.2-2.3 2.2-1.7-2c-1.6.3-3.3 1.4-5 4z" fill={RED} stroke="none" /><path d="m17 12.6-1.6-2M31 12.6l1.6-2" stroke={CREAM} strokeWidth="1.3" /></>,
    coat: coat(<>{buttons}{flower}</>),
  },
  { // Student with headphones
    front: <><path d="M15 20.5c-.6-8 3.6-11.6 9.2-11.6 5.4 0 9.3 3.6 8.8 11.2-1.7-1.7-2.5-3.3-2.8-4.9-4.6 1.5-9.4 1.3-12-.2-.8 1.6-1.8 3.6-3.2 5.5z" fill={RED} stroke="none" /><path d="M13.6 21c-.6-9.6 4.6-14.3 10.4-14.3S35 11.4 34.4 21" fill="none" strokeWidth="1.9" /><rect x="11.8" y="18.8" width="4" height="7" rx="1.9" fill={RED} stroke={CREAM} strokeWidth=".8" /><rect x="32.2" y="18.8" width="4" height="7" rx="1.9" fill={RED} stroke={CREAM} strokeWidth=".8" /></>,
    coat: coat(zip),
  },
  { // Grandfather with a moustache
    front: <><path d="M15.4 15.8c-1.7 1.7-2.2 5-1.1 7.9M32.6 15.8c1.7 1.7 2.2 5 1.1 7.9" fill="none" strokeWidth="2.8" /><path d="M19.6 26.3c1.2-1.7 3.3-1.9 4.4-.8 1.1-1.1 3.2-.9 4.4.8-1.5.9-3.3.8-4.4-.1-1.1.9-2.9 1-4.4.1z" fill={RED} stroke="none" /><path d="m18.4 17.7 3.3-.8M29.6 17.7l-3.3-.8" strokeWidth="1.5" /><path d="M19.5 13.2q4.5-1.5 9 0" fill="none" strokeWidth=".9" /></>,
    coat: coat(<>{buttons}</>), bare: true,
  },
  { // Woman with long hair
    behind: <path d="M12.7 34c-2-11.6-.8-25.6 11.3-25.6S37.3 22.4 35.3 34c-7 2-15.6 2-22.6 0z" fill={RED} stroke="none" />,
    front: <path d="M15.2 21.5c.2-5 1.6-8.2 6-10 1.7 3.6 6 6.4 11.6 7.3-.5-6-4-9.5-8.8-9.5-5.3 0-9.3 4.6-8.8 12.2z" fill={RED} stroke="none" />,
    coat: coat(<>{buttons}</>),
  },
  { // Boy in a bobble hat
    front: <><circle cx="24" cy="5.8" r="3" fill={RED} stroke="none" /><path d="M14.7 17.5C14.7 11 18.5 8 24 8s9.3 3 9.3 9.5z" fill={RED} stroke="none" /><rect x="13.4" y="15.6" width="21.2" height="4.3" rx="2.1" fill={RED} stroke={CREAM} strokeWidth=".9" /><path d="M20 9.5v4.7M24 9v5.2M28 9.5v4.7" stroke={CREAM} strokeWidth="1" /></>,
    coat: coat(scarf),
  },
  { // Woman with a bob and earrings
    behind: <path d="M13.4 27.5c-2-11 1.7-18.7 10.6-18.7S36.6 16.5 34.6 27.5c-2 1.2-4 1-5 .3h-11.2c-1 .7-3 .9-5-.3z" fill={RED} stroke="none" />,
    front: <><path d="M15.3 19.8c.4-5.6 3.7-9 8.7-9s8.3 3.4 8.7 9c-5.6-1-11.8-1-17.4 0z" fill={RED} stroke="none" /><circle cx="14.9" cy="28.6" r="1.3" fill={CREAM} strokeWidth=".9" /><circle cx="33.1" cy="28.6" r="1.3" fill={CREAM} strokeWidth=".9" /></>,
    coat: coat(<>{buttons}{flower}</>),
  },
  { // Young man with glasses
    front: <><path d="M15.1 19.5c-1.5-4.3-.3-8.3 2.4-10l.6 1.6 2-3.3 1.3 2 2.6-2.9 1.2 2.5 3-1.5.4 2.5c3.6 1.2 5.2 4.8 4.3 9.1-1.3-2-2.3-3.3-4-4-3.7 1.2-9.3 1-11.2 0-1.2 1.2-2 2.5-2.6 4z" fill={RED} stroke="none" /><g fill="none" strokeWidth="1.1"><rect x="16.8" y="18.8" width="6" height="4.6" rx="1.5" /><rect x="25.2" y="18.8" width="6" height="4.6" rx="1.5" /><path d="M22.8 20.3h2.4" /></g></>,
    coat: coat(zip),
  },
];

/** Head and shoulders of a passenger, as part of an svg. */
export function Bust({ look }: { look: number }) {
  const { behind, front, coat: clothes, bare } = LOOKS[look % LOOKS.length];
  return (
    <g stroke={RED} strokeLinecap="round" strokeLinejoin="round">
      {behind}
      <path d="M20.5 28h7v7h-7z" fill={CREAM} strokeWidth="1.3" />
      {clothes}
      {face}
      {front}
      {eyes}
      {!bare || look === 0 ? smile : null}
      {cheeks}
    </g>
  );
}

/** Somebody who has just got off: coat, suitcase and an arm that waves. */
export function Traveller({ look, armClass }: { look: number; armClass?: string }) {
  return (
    <svg viewBox="-4 -2 60 80" className="h-full w-full overflow-visible" aria-hidden>
      <g stroke={CREAM} strokeWidth="5" strokeLinejoin="round" strokeLinecap="round" fill={CREAM}>
        <path d="M12 44h24l5 26H7z" /><path d="M35 46 48 28" strokeWidth="11" /><rect x="-1" y="56" width="13" height="16" rx="2" /><path d="M16 70v5M32 70v5" strokeWidth="9" /><circle cx="24" cy="21" r="14" />
      </g>
      <g stroke={RED} strokeLinecap="round" strokeLinejoin="round">
        <path d="M17 68v6.5h-3.5M31 68v6.5h3.5" fill="none" strokeWidth="3.2" />
        <g className={armClass} style={{ transformOrigin: "35px 45px" }}><path d="M34.5 46 47 29" strokeWidth="6" /><circle cx="48" cy="27" r="3.4" fill={CREAM} strokeWidth="1.3" /></g>
        <path d="M12 45c4-3 8-4 12-4s8 1 12 4l5 25H7z" fill={RED} stroke="none" />
        <path d="M24 43v26" stroke={CREAM} strokeWidth="1.3" /><path d="M13.5 62c3.5 1.5 6 1.5 9 0M25.5 62c3 1.5 5.5 1.5 9 0" stroke={CREAM} strokeWidth="1.2" fill="none" />
        <path d="M13 46 8 57" strokeWidth="5" />
        <rect x="-1" y="58" width="13" height="14" rx="2" fill={RED} stroke={CREAM} strokeWidth="1" /><path d="M2.5 58v-2.5h6V58" fill="none" strokeWidth="1.5" /><path d="M2 62h7M2 68h7" stroke={CREAM} strokeWidth="1" />
      </g>
      <g transform="translate(0 -1)"><Bust look={look} /></g>
    </svg>
  );
}
