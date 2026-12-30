import { Fragment } from "react";
import type { Layout } from "./layout";

/** How the words of the ghost are set. */

/** Breaks a text between its sentences rather than inside them. The stops in "50 v. Chr." do not end one. */
export const whole = (text: string) => text.split(/(?<=[.:?!])(?<! [vn]\.) (?=\p{Lu})/u).map((sentence, i) => <Fragment key={i}>{i > 0 && " "}<span className="inline-block align-top">{sentence}</span></Fragment>);

/** Long names of states get smaller letters, so that they stay on two lines, or three on a small phone. */
export function sizeOfName(line: string, { place, words, low }: Layout): string {
  const room = words.w / line.length;
  if (low) return room > 11 ? "text-2xl" : "text-xl";
  if (words.w > 520 || (place === "beside" && room > 17)) return "text-4xl";
  if (place === "beside") return room > 9 ? "text-3xl" : "text-2xl";
  return room > 13 ? "text-[1.75rem]" : room > 8 ? "text-2xl" : room > 3.7 ? "text-xl" : "text-lg";
}

/** The question or a remark. Its height is fixed, so that nothing moves when one takes the place of the other. */
export const sizeOfTalk = ({ place, words, low }: Layout) => (words.w > 520 || (place === "beside" && !low) ? "h-[2.9em] text-lg" : words.w < 240 ? "h-[4.35em] text-[15px]" : "h-[2.9em] text-[15px]");
