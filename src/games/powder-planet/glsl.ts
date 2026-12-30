/** Shader pieces shared by the globe and the pass that paints its powder. */

export const MAPPING = /* glsl */ `
  const float TAU = 6.2831853;
  vec2 onMap(vec3 p) { return vec2(atan(-p.z, p.x) / TAU + 0.5, asin(clamp(p.y, -1.0, 1.0)) / 3.1415927 + 0.5); }
  vec3 offMap(vec2 uv) { float lng = (uv.x - 0.5) * TAU, lat = (uv.y - 0.5) * 3.1415927; return vec3(cos(lng) * cos(lat), sin(lat), -sin(lng) * cos(lat)); }
  float arc(vec3 a, vec3 b) { return 2.0 * asin(min(1.0, distance(a, b) * 0.5)); }
  // The powder map keeps a place on the colour ring as a direction, so that it can be blended.
  float placeIn(vec4 k) { return atan(k.g - 0.5, k.r - 0.5) / TAU; }
  float wayBetween(float from, float to) { return fract(to - from + 0.5) - 0.5; }`;

export const NOISE = /* glsl */ `
  float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float noise(vec3 x) {
    vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
               mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
  }`;

/**
 * Grains that keep their size on the screen at every zoom. Three random numbers for
 * each grain and how far its middle is. The cells are those of a body-centred
 * lattice, which are nearly round, and stand askew, so that no rows show.
 */
export const GRAINS = /* glsl */ `
  const mat3 ASKEW = mat3(0.36, 0.48, -0.8, -0.8, 0.6, 0.0, 0.48, 0.64, 0.6);
  vec4 grain(vec3 q) {
    vec3 a = floor(q + 0.5), b = floor(q) + 0.5, da = q - a, db = q - b;
    float fa = dot(da, da), fb = dot(db, db);
    uvec3 v = uvec3(ivec3((fa < fb ? a : b) * 2.0) + 1048576);
    v = v * 1664525u + 1013904223u;
    v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
    v ^= v >> 16u;
    v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
    return vec4(vec3(v >> 8u) / 16777216.0, sqrt(min(fa, fb)) / 0.56);
  }
  vec4 grains(vec3 p, float size) {
    float level = log2(size), low = floor(level);
    vec3 q = ASKEW * p;
    return mix(grain(q / exp2(low)), grain(q / exp2(low + 1.0)), smoothstep(0.3, 0.7, level - low));
  }`;

/** The evening violet of the Holi home page, in screen colours, with a little noise, or the gradient shows bands. */
export const SKY = /* glsl */ `
  vec3 sky(vec2 at) {
    float t = clamp((1.0 - at.y) * 0.86 + at.x * 0.14, 0.0, 1.0);
    vec3 color = mix(mix(vec3(0.165, 0.071, 0.384), vec3(0.271, 0.102, 0.502), smoothstep(0.0, 0.52, t)), vec3(0.427, 0.122, 0.486), smoothstep(0.52, 1.0, t));
    return color + (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
  }`;
