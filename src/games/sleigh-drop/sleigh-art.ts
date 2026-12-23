/** Santa's sleigh with two reindeer, flying to the left. Drawn for this game; also used on the home page. */
const deer = (x: number, y: number, nose: string) => `<g transform="translate(${x} ${y})">
<path d="M20 30 8 44M27 32 20 47M50 31l12 12M56 28l13 9" stroke="#7a4a2b" stroke-width="4" stroke-linecap="round" fill="none"/>
<path d="M16 22c8-6 32-6 42-1 5 3 4 11-2 12-12 3-27 3-36 1-6-2-8-9-4-12z" fill="#a86a3d"/>
<path d="M57 20c4-3 8-3 9-1-1 3-4 5-8 6z" fill="#f4e6d4"/>
<path d="M22 26C16 22 12 14 11 9l9-3c2 6 6 11 12 14z" fill="#a86a3d"/>
<path d="M20 5C16 1 9 2 5 6 1 9 0 13 3 14c5 1 12 0 16-3 2-2 3-4 1-6z" fill="#b97a49"/>
<path d="M18 4c0-6-5-7-6-12M15-3c-3 0-6-2-7-5M21 4c3-5 8-5 10-11M25-1c3 0 6-1 8-4" stroke="#e9d2ac" stroke-width="2.4" stroke-linecap="round" fill="none"/>
<circle cx="3" cy="10" r="3.1" fill="${nose}"/><circle cx="12" cy="6.5" r="1.3" fill="#2b1a10"/>
<path d="M27 19c2 5 2 10 0 15" stroke="#d8262f" stroke-width="4" fill="none"/><circle cx="27" cy="35" r="2.4" fill="#ffd35c"/></g>`;

export const SLEIGH_WIDTH = 250, SLEIGH_HEIGHT = 92;
export const SLEIGH_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 250 92" width="500" height="184">
<path d="M28 43C70 50 110 48 160 52M103 40c22 6 40 9 58 11" stroke="#ffd35c" stroke-width="1.8" fill="none"/>
${deer(4, 18, "#ff3b3b")}${deer(80, 14, "#3a2418")}
<path d="M158 84h70c10 0 16-6 15-13" stroke="#ffd35c" stroke-width="4" stroke-linecap="round" fill="none"/>
<path d="M158 84c-9 0-13-6-9-11" stroke="#ffd35c" stroke-width="4" stroke-linecap="round" fill="none"/>
<path d="M174 74v9M218 74v9" stroke="#ffd35c" stroke-width="3.4"/>
<path d="M206 47c-8-14 3-27 17-26 15 1 23 15 16 30z" fill="#8a5a34"/><path d="M212 24c5 3 13 3 18 0" stroke="#ffd35c" stroke-width="3" fill="none"/>
<path d="M205 21h13v13h-13z" fill="#2fa36b"/><path d="M211 21v13M205 27h13" stroke="#fff" stroke-width="2"/>
<path d="M176 52c-2-14 6-22 15-22 10 0 17 9 15 23z" fill="#d8262f"/>
<path d="M178 40c-7 0-12 4-15 9" stroke="#d8262f" stroke-width="7" stroke-linecap="round" fill="none"/><circle cx="162" cy="50" r="4" fill="#fff"/>
<circle cx="189" cy="23" r="8" fill="#f6c9a5"/><path d="M181 24c0 9 5 14 10 14s8-6 7-13c-4 3-12 3-17-1z" fill="#fff"/>
<path d="M180 20c1-9 8-14 15-11 6 2 11 9 14 13l-5 3c-2-4-5-6-7-6z" fill="#d8262f"/><path d="M180 20c6-3 12-3 18-1" stroke="#fff" stroke-width="4.4" stroke-linecap="round"/><circle cx="208" cy="24" r="3.6" fill="#fff"/>
<circle cx="184" cy="23" r="1.2" fill="#2b1a10"/><circle cx="180.500" cy="25" r="1.800" fill="#eb8d7a"/>
<path d="M150 47c12 5 18 7 32 6l52-3c6-1 10-6 11-12 6 14 0 36-16 37h-60c-13-1-21-14-19-28z" fill="#c21f2b"/>
<path d="M150 47c12 5 18 7 32 6l52-3c6-1 10-6 11-12" stroke="#ffd35c" stroke-width="3.4" stroke-linecap="round" fill="none"/>
<path d="M170 65c14 4 40 4 56-2" stroke="#ffd35c" stroke-width="1.8" fill="none" opacity=".8"/>
</svg>`;
export const SLEIGH_URL = `data:image/svg+xml,${encodeURIComponent(SLEIGH_SVG)}`;
