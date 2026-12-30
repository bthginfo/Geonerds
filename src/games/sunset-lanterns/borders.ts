import * as THREE from "three";
import { mesh } from "topojson-client";
import { toVec3 } from "@/components/globe/math";
import { GEO_COMPANIONS } from "@/lib/geo-companions";

interface Shape { id?: string | number; properties?: { name?: string } }
const PARENT = new Map(Object.entries(GEO_COMPANIONS).flatMap(([id, names]) => names.map((name) => [name, id] as const)));
const owner = (shape: Shape) => PARENT.get(shape.properties?.name ?? "") ?? String(shape.id ?? shape.properties?.name);

let request: Promise<[number, number][][]> | null = null;
/** Lines between countries, without the coasts: the picture of the Earth shows those already. */
export function loadBorders(): Promise<[number, number][][]> {
  request ??= fetch("/geo/countries-110m.json").then((response) => {
    if (!response.ok) throw new Error(`Borders ${response.status}`);
    return response.json();
  }).then((topology) => mesh(topology, topology.objects.countries, (a, b) => owner(a as Shape) !== owner(b as Shape)).coordinates as [number, number][][]);
  request.catch(() => { request = null; });
  return request;
}

/** Lines of a constant width on screen, two triangles for each piece. `size` is half the picture in pixels. */
export function bordersMesh(lines: [number, number][][], width: number, size: THREE.Vector2) {
  const from: number[] = [], to: number[] = [], corner: number[] = [], index: number[] = [];
  for (const line of lines) for (let i = 1; i < line.length; i++) {
    const a = toVec3(line[i - 1][1], line[i - 1][0], 1.0022), b = toVec3(line[i][1], line[i][0], 1.0022), first = corner.length / 2;
    for (const [end, side] of [[0, -1], [0, 1], [1, -1], [1, 1]]) { from.push(...a); to.push(...b); corner.push(end, side); }
    index.push(first, first + 1, first + 2, first + 2, first + 1, first + 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(from, 3));
  geometry.setAttribute("to", new THREE.Float32BufferAttribute(to, 3));
  geometry.setAttribute("corner", new THREE.Float32BufferAttribute(corner, 2));
  geometry.setIndex(index);
  const lineMesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uSize: { value: size }, uWidth: { value: width / 2 } },
    vertexShader: `attribute vec3 to; attribute vec2 corner; uniform vec2 uSize; uniform float uWidth; varying float vFacing;
      void main() {
        vec4 a = projectionMatrix * viewMatrix * vec4(position, 1.0), b = projectionMatrix * viewMatrix * vec4(to, 1.0);
        vec2 along = (b.xy / b.w - a.xy / a.w) * uSize; along = length(along) > 1e-4 ? normalize(along) : vec2(1.0, 0.0);
        vec3 here = corner.x < 0.5 ? position : to; vFacing = dot(normalize(here), normalize(cameraPosition - here));
        gl_Position = corner.x < 0.5 ? a : b; gl_Position.xy += vec2(-along.y, along.x) * corner.y * uWidth / uSize * gl_Position.w; }`,
    fragmentShader: `varying float vFacing; void main() { gl_FragColor = vec4(vec3(0.93, 0.97, 1.0), 0.34 * smoothstep(0.02, 0.35, vFacing)); }`,
  }));
  lineMesh.renderOrder = 1;
  return lineMesh;
}
