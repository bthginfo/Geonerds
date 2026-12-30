"use client";

import { useId } from "react";
import { paperOf, type Ground, type Lake } from "./ground";
import { FISH_BODY, FISH_TAIL } from "./islands";
import { drawRings } from "./plane";
import { posesOf, type Pose } from "./poses";
import { LINE_HEIGHT, starRadius, type Scene } from "./scene";
import { tintOf } from "./tints";
import css from "./atlas.module.css";

const STAR = Array.from({ length: 10 }, (_, i) => { const reach = i % 2 ? 0.42 : 1, turn = (i * Math.PI) / 5; return `${(Math.sin(turn) * reach).toFixed(3)},${(-Math.cos(turn) * reach).toFixed(3)}`; }).join(" ");
const fillOf = (code: string) => { const tint = tintOf(code); return tint === null ? "var(--bare)" : `var(--tint-${tint})`; };

/** One or two lines of writing around the point 0, 0. */
function Words({ lines, size, className, part, opacity }: { lines: readonly string[]; size: number; className: string; part?: string; opacity?: number }) {
  return (
    <text className={className} fontSize={size} strokeWidth={size * 0.22} data-part={part} opacity={opacity}>
      {lines.map((line, i) => <tspan key={i} x={0} y={((i - (lines.length - 1) / 2) * LINE_HEIGHT + 0.345) * size}>{line}</tspan>)}
    </text>
  );
}

export function AtlasMap({ scene, progress }: { scene: Scene; /** How far each prank is put right, 0 or 1 in a still picture. */ progress: (prank: number) => number }) {
  const { ground, font, actors } = scene, { size: { width, height }, lands, lakes } = ground;
  const poses = posesOf(scene, progress), pose = (id: string): Pose => poses.get(id) ?? {};
  const touched = new Set(actors.filter((actor) => !actor.copy).map((actor) => actor.land.code)), still = lands.filter((land) => !touched.has(land.code));
  const unit = font / 12, box = `0 0 ${width} ${height}`, layer = { viewBox: box, className: css.layer, "aria-hidden": true } as const;
  // A lake goes with its country; one on a border is cut along the coast that is left.
  const name = useId().replace(/[^a-zA-Z0-9]/g, ""), split = lakes.filter((lake) => lake.within.some((code) => touched.has(code)));
  const lake = ({ id, d }: Lake, clip?: string) => <path key={id} className={css.lake} d={d} strokeWidth={0.6 * unit} vectorEffect="non-scaling-stroke" clipPath={clip && `url(#${clip})`} />;
  const idOf = (actor: Scene["actors"][number]) => `land:${actor.land.code}:${actor.copy ? "copy" : "own"}`;
  return (
    <>
      <svg {...layer}>
        <path className={css.grid} d={ground.grid} strokeWidth={0.8 * unit} />
        {still.map((land) => <path key={land.code} className={css.shoal} d={land.d} strokeWidth={6 * unit} />)}
        {actors.map((actor) => <path key={idOf(actor)} className={css.shoal} d={actor.land.d} strokeWidth={6 * unit} vectorEffect="non-scaling-stroke" data-part={idOf(actor)} {...pose(idOf(actor))} />)}
        {scene.islands.map((island) => <path key={island.id} className={css.shoal} d={drawRings([island.ring])} strokeWidth={6 * unit} vectorEffect="non-scaling-stroke" data-part={`island:${island.id}`} {...pose(`island:${island.id}`)} />)}
      </svg>
      <svg {...layer}>
        {still.map((land) => <path key={land.code} className={css.land} d={land.d} fill={fillOf(land.code)} strokeWidth={0.9 * unit} />)}
        {split.length > 0 && <clipPath id={`${name}still`}>{still.filter((land) => split.some((one) => one.within.includes(land.code))).map((land) => <path key={land.code} d={land.d} />)}</clipPath>}
        {lakes.map((one) => (split.includes(one) ? one.within.some((code) => !touched.has(code)) && lake(one, `${name}still`) : lake(one)))}
      </svg>
      <svg {...layer}>
        {actors.map((actor, i) => {
          const own = lakes.filter((one) => one.within.includes(actor.land.code)), shared = own.some((one) => one.within.length > 1);
          return (
            <g key={idOf(actor)} data-part={idOf(actor)} {...pose(idOf(actor))}>
              <path className={css.land} d={actor.land.d} fill={fillOf(actor.land.code)} strokeWidth={0.9 * unit} vectorEffect="non-scaling-stroke" />
              {shared && <clipPath id={`${name}own${i}`}><path d={actor.land.d} /></clipPath>}
              {own.map((one) => lake(one, one.within.length > 1 ? `${name}own${i}` : undefined))}
            </g>
          );
        })}
        {scene.islands.map((island) => <path key={island.id} className={css.land} d={drawRings([island.ring])} fill="var(--tint-3)" strokeWidth={0.9 * unit} vectorEffect="non-scaling-stroke" data-part={`island:${island.id}`} {...pose(`island:${island.id}`)} />)}
        {scene.lines.map((line) => <path key={line.id} className={css.stroke} strokeWidth={1.2 * unit} strokeDasharray={line.id === "equator" ? undefined : `${5 * unit} ${3 * unit}`} data-part={`path:${line.id}`} {...pose(`path:${line.id}`)} />)}
        {scene.lines.map((line) => <Moving key={line.id} id={`line:${line.id}`} mark={line} className={`${css.text} ${css.parallel}`} font={font} pose={pose} />)}
        {scene.seas.map((sea) => <Moving key={sea.id} id={`sea:${sea.id}`} mark={sea} className={`${css.text} ${css.sea}`} font={font} pose={pose} />)}
        <Rose scene={scene} pose={pose} />
        {scene.capitals.map((seat) => (
          <g key={seat.code}>
            <g data-part={`star:${seat.code}`} {...pose(`star:${seat.code}`)}><polygon className={css.star} points={STAR} transform={`scale(${starRadius(font)})`} strokeWidth={0.62} /></g>
            <Moving id={`capital:${seat.code}`} mark={seat} className={`${css.text} ${css.seat}`} font={font} pose={pose} />
          </g>
        ))}
        {scene.names.map((name, i) => <Moving key={i} id={`name:${name.code}:${i}`} mark={name} className={css.text} font={font} pose={pose} />)}
        {scene.flags.map((flag) => (
          <g key={flag.code} data-part={`flag:${flag.code}`} {...pose(`flag:${flag.code}`)}>
            <image href={`/flags-true/${flag.flag}.svg`} x={-flag.width / 2} y={-flag.height / 2} width={flag.width} height={flag.height} preserveAspectRatio="none" />
            <rect className={css.flag} x={-flag.width / 2} y={-flag.height / 2} width={flag.width} height={flag.height} strokeWidth={0.7 * unit} />
          </g>
        ))}
        {scene.islands.map((island) => (
          <g key={island.id}>
            <g data-part={`swimmer:${island.id}`} {...pose(`swimmer:${island.id}`)}><path d={FISH_TAIL} fill="#d99a10" /><path d={FISH_BODY} fill="#ffc93c" stroke="#b87f08" strokeWidth={2} /><circle cx={36} cy={-5} r={5.4} fill="#fff" /><circle cx={37.5} cy={-5} r={2.6} fill="#16213a" /></g>
            <g data-part={`islandname:${island.id}`} {...pose(`islandname:${island.id}`)}><Words lines={island.name} size={font} className={css.text} /></g>
          </g>
        ))}
      </svg>
    </>
  );
}

function Moving({ id, mark, className, font, pose }: { id: string; mark: Scene["names"][number] | Scene["seas"][number]; className: string; font: number; pose: (id: string) => Pose }) {
  const { wrong, right } = mark.lines;
  return (
    <g data-part={id} {...pose(id)}>
      {wrong.join() === right.join() ? <Words lines={right} size={font} className={className} /> : <><Words lines={wrong} size={font} className={className} part={`${id}:was`} {...pose(`${id}:was`)} /><Words lines={right} size={font} className={className} part={`${id}:is`} {...pose(`${id}:is`)} /></>}
    </g>
  );
}

function Rose({ scene, pose }: { scene: Scene; pose: (id: string) => Pose }) {
  const { compass, font } = scene, long = compass.radius * 0.52, wide = compass.radius * 0.15;
  return (
    <>
      <g data-part="rose" {...pose("rose")}>
        <circle className={css.rim} r={compass.radius * 0.36} strokeWidth={font * 0.05} />
        {[0, 90, 180, 270].map((turn) => {
          const reach = turn === 0 ? long * 1.06 : long * 0.86;
          return <g key={turn} transform={`rotate(${turn})`}><path className={turn === 0 ? css.north : css.south} d={`M0 ${-reach}L${wide} ${-wide}L0 0z`} /><path className={css.light} d={`M0 ${-reach}L${-wide} ${-wide}L0 0z`} /><path className={css.rim} d={`M0 ${-reach}L${wide} ${-wide}L0 0L${-wide} ${-wide}z`} strokeWidth={font * 0.05} strokeLinejoin="round" /></g>;
        })}
      </g>
      {compass.letters.right.map((letter, i) => <g key={i} data-part={`letter:${i}`} {...pose(`letter:${i}`)}><Words lines={[letter]} size={font} className={css.text} /></g>)}
    </>
  );
}

/** The frame of the page with its black and white degree marks. */
export function Frame({ ground }: { ground: Ground }) {
  const { size: { width, height }, ticks } = ground, { unit } = paperOf(ground.size), gap = 1.6 * unit, band = 3.6 * unit, out = gap + band;
  const strips = (marks: readonly number[], length: number) => { const at = [-gap, ...marks, length + gap]; return at.slice(1).flatMap((end, i) => (i % 2 ? [] : [[at[i], end] as const])); };
  return (
    <svg className={css.frame} viewBox={`0 0 ${width} ${height}`} style={{ left: 0, top: 0, width, height }} aria-hidden>
      <rect className={css.bar} x={-out} y={-out} width={width + 2 * out} height={height + 2 * out} strokeWidth={0.9 * unit} fillOpacity={0} />
      <g className={css.zebra} strokeWidth={band - 1.2 * unit}>
        {strips(ticks[0], width).map(([a, b], i) => <path key={`t${i}`} d={`M${a} ${-gap - band / 2}H${b}`} />)}
        {strips(ticks[2], width).map(([a, b], i) => <path key={`b${i}`} d={`M${a} ${height + gap + band / 2}H${b}`} />)}
        {strips(ticks[3], height).map(([a, b], i) => <path key={`l${i}`} d={`M${-gap - band / 2} ${a}V${b}`} />)}
        {strips(ticks[1], height).map(([a, b], i) => <path key={`r${i}`} d={`M${width + gap + band / 2} ${a}V${b}`} />)}
      </g>
      <rect className={css.rim} x={-gap} y={-gap} width={width + 2 * gap} height={height + 2 * gap} strokeWidth={0.7 * unit} />
    </svg>
  );
}
