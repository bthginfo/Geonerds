import * as THREE from "three";

/** Folded paper: every facet is flat, its direction comes from the picture itself. The light sits at the viewer's upper left. */
export const FACETS = /* glsl */ `
uniform vec3 uColor, uInside;
varying vec3 vView;
void main() {
  vec3 n = normalize(cross(dFdx(vView), dFdy(vView)));
  vec3 light = normalize(vec3(-0.6, 0.74, 0.55));
  float lit = dot(n, light);
  vec3 color = mix(uColor, uInside, smoothstep(0.62, 0.95, lit) * 0.55);
  color *= mix(0.5, 1.16, smoothstep(-0.25, 0.95, lit));
  gl_FragColor = vec4(color, 1.0);
  #include <colorspace_fragment>
}`;

export const facetMaterial = (color: string, inside = color) => new THREE.ShaderMaterial({
  side: THREE.DoubleSide,
  uniforms: { uColor: { value: new THREE.Color(color) }, uInside: { value: new THREE.Color(inside) } },
  vertexShader: "varying vec3 vView; void main() { vec4 view = modelViewMatrix * vec4(position, 1.0); vView = view.xyz; gl_Position = projectionMatrix * view; }",
  fragmentShader: FACETS,
});
