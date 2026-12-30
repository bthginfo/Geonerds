import { PAPER } from "./painter";

/** A paper lantern in a box of 24 by 32, its middle at 12, 14. Dark while somebody is still waited for, lit when they are home. */
export function Lantern({ lit }: { lit: boolean }) {
  const skin = lit ? "#b8321f" : "#e6d2ad", rib = lit ? "#ffcf7d" : PAPER.cinnabar, metal = lit ? PAPER.gold : PAPER.cinnabar;
  return (
    <g strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 26v3.5M9.5 26v2.5M14.5 26v2.5" stroke={metal} strokeWidth="1.3" />
      <ellipse cx="12" cy="14.5" rx="10.5" ry="8.8" fill={skin} stroke={PAPER.deep} strokeWidth="1.3" />
      {lit && <ellipse cx="12" cy="14.5" rx="5.2" ry="6.4" fill="#ffd98c" opacity=".9" />}
      <path d="M12 5.9v17.2M7.4 6.9c-3 4-3 11.2 0 15.2M16.6 6.9c3 4 3 11.2 0 15.2" fill="none" stroke={rib} strokeWidth="1.1" />
      <rect x="7.5" y="3.6" width="9" height="3" rx="1.2" fill={metal} stroke={PAPER.deep} strokeWidth=".9" />
      <rect x="7.5" y="22.4" width="9" height="3" rx="1.2" fill={metal} stroke={PAPER.deep} strokeWidth=".9" />
    </g>
  );
}
