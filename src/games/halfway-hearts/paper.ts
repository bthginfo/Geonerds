/** The papers this valentine is made of. Hues stay between 340 and 10, clear of the red that means wrong. */
export const PAPER = {
  /** Sky around the globe, from its middle to the corners. */
  evening: "#6b1c3f", dusk: "#3f0f27", night: "#220614",
  /** The sheet of lace behind the globe, and its lit edge. */
  lace: "#6a2142", laceEdge: "#a9556f",
  cream: "#f5e8da", rose: "#e19aa8", border: "#a84a64",
  /** Multiplies a paper that lies in the shade. */
  shade: "#b98294", rim: "#ffd9d2",
  berry: "#b31555", wine: "#571735", blush: "#f6cfd3", white: "#fffaf3",
  /** The glossy card of the player's heart in the light and in the shade. */
  heart: "#cf1c58", heartDeep: "#7d0c39",
  /** The two birds: the paper and its lighter side. */
  birdA: "#c8245f", birdALight: "#ffc9d3", birdB: "#6b2350", birdBLight: "#f2b9d2",
} as const;
