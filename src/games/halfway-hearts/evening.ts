import * as THREE from "three";
import { PAPER } from "./paper";

/** Scallops around the lace, each with a heart punched into it. */
const SCALLOPS = 28;

const FRAGMENT = /* glsl */ `
uniform vec2 uCentre;
uniform float uRadius, uRatio, uFar;
uniform vec3 uEvening, uDusk, uNight, uLace, uEdge;

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }

/** Signed distance to a heart of about two units, tip down. */
float heart(vec2 p) {
  p.x = abs(p.x); p.y += 0.52;
  if (p.y + p.x > 1.0) return length(p - vec2(0.25, 0.75)) - 0.3535534;
  vec2 a = p - vec2(0.0, 1.0), b = p - 0.5 * max(p.x + p.y, 0.0);
  return sqrt(min(dot(a, a), dot(b, b))) * sign(p.x - p.y);
}

/** Distance to the lace sheet in globe radii: negative on the paper, positive in the holes and outside. */
float lace(vec2 p) {
  float r = length(p), turn = atan(p.x, p.y) * ${(SCALLOPS / (2 * Math.PI)).toFixed(6)};
  float cell = fract(turn) - 0.5, unit = ${((2 * Math.PI) / SCALLOPS).toFixed(6)};
  // Round bumps along the rim.
  vec2 bump = vec2(cell * unit * 1.245, r - 1.245);
  float d = min(r - 1.245, length(bump) - unit * 0.6);
  // A heart in every bump, dots between them, a ring of slits closer to the globe.
  float hearts = heart(vec2(cell * unit * 1.245, r - 1.252) / 0.062) * 0.062;
  float between = fract(turn + 0.5) - 0.5;
  float dots = length(vec2(between * unit * 1.19, r - 1.186)) - 0.0125;
  float slits = max(abs(r - 1.118) - 0.019, abs(cell) * unit * 1.118 - 0.05);
  return max(d, -min(hearts, min(dots, slits)));
}

void main() {
  vec2 px = gl_FragCoord.xy / uRatio - uCentre;
  vec2 p = px / uRadius;
  float far = length(px) / uFar;
  vec3 color = mix(mix(uEvening, uDusk, smoothstep(0.1, 0.62, far)), uNight, smoothstep(0.5, 1.12, far));

  // Pin-pricks in the dark card: the light behind it shines through.
  vec2 cell = floor(gl_FragCoord.xy / uRatio / 34.0), spot = fract(gl_FragCoord.xy / uRatio / 34.0) - 0.5;
  float chance = hash(cell);
  if (chance > 0.72) {
    vec2 off = vec2(hash(cell + 7.1), hash(cell + 3.7)) - 0.5;
    float size = mix(0.55, 1.35, hash(cell + 1.3));
    color += vec3(1.0, 0.82, 0.78) * smoothstep(size + 0.6, size - 0.4, length(spot - off * 0.7) * 34.0) * mix(0.16, 0.5, hash(cell + 9.2));
  }

  float px1 = 1.0 / uRadius, d = lace(p);
  float shade = lace(p + vec2(-0.012, 0.02));
  color *= 1.0 - 0.42 * smoothstep(0.045, -0.02, shade);
  float paper = smoothstep(px1 * 0.7, -px1 * 0.7, d);
  vec3 sheet = uLace * (1.0 + 0.16 * dot(normalize(p), vec2(-0.6, 0.8)));
  // A lit upper left edge gives the sheet its thickness.
  float lit = smoothstep(px1 * 0.6, -px1 * 0.6, d) * smoothstep(-px1 * 1.6, px1 * 0.4, lace(p + vec2(-1.2, 1.2) * px1));
  sheet = mix(sheet, uEdge, lit * 0.55);
  // The globe throws its shadow on the lace.
  sheet *= 1.0 - 0.5 * smoothstep(1.2, 0.98, length(p + vec2(-0.035, 0.05)));
  color = mix(color, sheet, paper);
  gl_FragColor = vec4(color, 1.0);
  #include <colorspace_fragment>
}`;

/** The card behind the globe: a wine-coloured evening and a sheet of paper lace. Painted only where nothing covers it. */
export class Evening {
  readonly mesh: THREE.Mesh;
  private readonly material: THREE.ShaderMaterial;

  constructor() {
    this.material = new THREE.ShaderMaterial({
      depthWrite: false,
      uniforms: {
        uCentre: { value: new THREE.Vector2() }, uRadius: { value: 100 }, uRatio: { value: 1 }, uFar: { value: 500 },
        uEvening: { value: new THREE.Color(PAPER.evening) }, uDusk: { value: new THREE.Color(PAPER.dusk) }, uNight: { value: new THREE.Color(PAPER.night) },
        uLace: { value: new THREE.Color(PAPER.lace) }, uEdge: { value: new THREE.Color(PAPER.laceEdge) },
      },
      vertexShader: "void main() { gl_Position = vec4(position.xy, 0.99999, 1.0); }",
      fragmentShader: FRAGMENT,
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -1;
  }

  /** Centre and radius of the globe on the screen in CSS pixels, measured from the lower left. */
  update(x: number, y: number, radius: number, ratio: number, width: number, height: number) {
    const u = this.material.uniforms;
    (u.uCentre.value as THREE.Vector2).set(x, y);
    u.uRadius.value = radius;
    u.uRatio.value = ratio;
    u.uFar.value = Math.hypot(width, height) * 0.62;
  }
}
