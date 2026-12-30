import * as THREE from "three";

/**
 * The fanous: a six-sided metal lantern with coloured panes, a small dome and a ring to carry it.
 * One unit high up to the dome, standing on y = 0. About 250 triangles; frames and tracery of the
 * panes are drawn in the shader, so they stay crisp at any size.
 */

const SIDES = 6;
/** What a face is made of. */
const METAL = 0, LOWER_PANE = 1, UPPER_PANE = 2, DOME = 3;

/** Outline from the foot to the tip: radius, height, and the material of the band that starts there. */
const PROFILE: [number, number, number][] = [
  [0.3, 0, METAL], [0.31, 0.05, METAL], [0.215, 0.095, METAL], [0.225, 0.12, LOWER_PANE],
  [0.355, 0.5, METAL], [0.4, 0.515, METAL], [0.4, 0.56, METAL], [0.35, 0.58, UPPER_PANE],
  [0.205, 0.79, METAL], [0.25, 0.805, METAL], [0.25, 0.835, METAL], [0.165, 0.855, DOME],
  [0.185, 0.905, DOME], [0.155, 0.965, DOME], [0.085, 1.02, METAL], [0.028, 1.06, METAL],
  [0.05, 1.095, METAL], [0, 1.13, METAL],
];

export function fanousGeometry(): THREE.BufferGeometry {
  const position: number[] = [], normal: number[] = [], look: number[] = [];
  const corner = (radius: number, y: number, side: number) => new THREE.Vector3(Math.sin((side / SIDES) * Math.PI * 2) * radius, y, Math.cos((side / SIDES) * Math.PI * 2) * radius);
  const face = new THREE.Vector3(), edge = new THREE.Vector3();
  const quad = (points: THREE.Vector3[], part: number, side: number, corners: [number, number][] = [[0, 0], [1, 0], [1, 1], [0, 1]]) => {
    face.subVectors(points[1], points[0]).cross(edge.subVectors(points[2], points[0])).normalize();
    for (const i of [0, 1, 2, 0, 2, 3]) {
      position.push(points[i].x, points[i].y, points[i].z);
      normal.push(face.x, face.y, face.z);
      look.push(corners[i][0], corners[i][1], part, side);
    }
  };
  for (let row = 0; row < PROFILE.length - 1; row++) {
    const [r0, y0, part] = PROFILE[row], [r1, y1] = PROFILE[row + 1];
    for (let side = 0; side < SIDES; side++) quad([corner(r0, y0, side), corner(r0, y0, side + 1), corner(r1, y1, side + 1), corner(r1, y1, side)], part, side);
  }
  // A leaning lantern shows its bottom.
  for (let side = 0; side < SIDES; side++) quad([corner(PROFILE[0][0], 0, side + 1), corner(PROFILE[0][0], 0, side), corner(0, 0, side), corner(0, 0, side)], METAL, side);
  const ring = new THREE.TorusGeometry(0.075, 0.016, 4, 9).translate(0, 1.2, 0).toNonIndexed();
  const at = ring.getAttribute("position"), up = ring.getAttribute("normal");
  for (let i = 0; i < at.count; i++) {
    position.push(at.getX(i), at.getY(i), at.getZ(i));
    normal.push(up.getX(i), up.getY(i), up.getZ(i));
    look.push(0, 0, METAL, 0);
  }
  ring.dispose();
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
  geometry.setAttribute("look", new THREE.Float32BufferAttribute(look, 4));
  return geometry;
}

/** Glass colours besides amber. Red and green stay free for wrong and right. */
export const GLASS = [0x18b7c9, 0xe0457f, 0x3f6bff, 0xa357f0] as const;
export const AMBER = 0xffab2e;
const glsl = (hex: number) => { const c = new THREE.Color(hex); return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`; };

/** Shared by the lanterns, their halos and the light on the ground. */
export const GLASS_GLSL = /* glsl */ `
vec3 glassColor(float tint) {
  return tint < 0.5 ? ${glsl(GLASS[0])} : tint < 1.5 ? ${glsl(GLASS[1])} : tint < 2.5 ? ${glsl(GLASS[2])} : ${glsl(GLASS[3])};
}
const vec3 AMBER = ${glsl(AMBER)};
`;

/**
 * vPart is the place on the model and vEye the direction to the camera seen from there, both in the
 * lantern's own axes. vLit goes from cold to burning, vShade from night to full sun.
 */
export const FANOUS_FRAGMENT = /* glsl */ `
varying vec4 vLook;
varying vec3 vPart, vEye, vWorldNormal;
varying float vLit, vTint, vShade;
uniform vec3 uSun;
${GLASS_GLSL}
/** 1 inside, 0 outside, softened over one pixel. */
float inside(float distance) { float w = max(fwidth(distance), 1e-4); return clamp(0.5 - distance / w, 0.0, 1.0); }
void main() {
  float part = vLook.z, x = abs(vLook.x - 0.5) * 2.0, y = vLook.y;
  bool pane = part > 0.5 && part < 2.5;
  vec3 eye = normalize(vEye), n = normalize(vWorldNormal);

  // The flame burns in the middle: a pane is brightest where you look straight at it.
  vec3 toFlame = vec3(0.0, 0.42, 0.0) - vPart;
  float past = length(cross(eye, toFlame));
  float flame = exp(-past * past * 11.0);

  float metal = 1.0, inner = 0.0;
  if (pane) {
    float frame = max(x - 0.84, abs(y - 0.5) * 2.0 - 0.9);
    // A pointed window in the lower panes, a diamond in the upper ones.
    float shape = part < 1.5 ? max(x - 0.6 * (1.0 - pow(max(y - 0.42, 0.0) / 0.46, 1.7)), abs(y - 0.47) - 0.36) : x * 0.62 + abs(y - 0.5) * 1.25 - 0.4;
    inner = inside(shape);
    float line = inside(abs(shape + 0.03) - 0.035) * smoothstep(0.28, 0.1, fwidth(shape));
    metal = max(1.0 - inside(frame), line * 0.85);
  }
  bool odd = mod(floor(vLook.w + 0.5), 2.0) > 0.5;
  vec3 accent = glassColor(vTint), glass = (inner > 0.5) == odd ? AMBER : accent;

  // Which way this face of the lantern points, seen in its own axes.
  vec3 face = normalize(cross(dFdx(vPart), dFdy(vPart)));
  face *= sign(dot(face, eye));
  float light = clamp(dot(n, uSun) * 0.6 + 0.4, 0.0, 1.0) * vShade, shine = pow(max(dot(face, normalize(vec3(-0.5, 0.55, 0.67))), 0.0), 14.0);
  vec3 iron = vec3(0.105, 0.068, 0.036) * (0.45 + 1.5 * light) + vec3(0.62, 0.45, 0.26) * shine * (0.05 + 0.3 * light);
  // Ledges above and below the panes catch their light; everything else stands dark in front of it.
  float ledge = pane || part > 2.5 ? 0.0 : smoothstep(0.2, 0.9, abs(face.y)) * step(0.01, vPart.y);
  vec3 brass = vec3(0.3, 0.125, 0.028) * (0.55 + 0.5 * flame) + vec3(0.78, 0.4, 0.1) * ledge * 0.75 + vec3(1.0, 0.62, 0.26) * shine * 0.42;
  vec3 dark = glass * glass * 0.13 * (0.7 + light) + vec3(0.018, 0.028, 0.04) + vec3(0.3, 0.36, 0.42) * pow(light, 9.0) * 0.5;
  vec3 burning = glass * (0.5 + 1.15 * flame) + vec3(1.0, 0.72, 0.34) * pow(flame, 4.0) * 0.75;

  vec3 color = mix(mix(dark, burning, vLit), mix(iron, brass, min(vLit, 1.0)), pane ? metal : 1.0);
  if (part > 2.5) {
    // Small holes in the dome let the light out.
    float hole = inside(length(vec2((fract(vLook.x * 2.0) - 0.5) * 1.3, y - 0.5)) - 0.24) * smoothstep(0.5, 0.2, fwidth(y));
    color = mix(color, mix(vec3(0.02), vec3(1.0, 0.66, 0.28), vLit), hole * 0.9);
  }
  gl_FragColor = vec4(color, 1.0);
  #include <colorspace_fragment>
}`;
