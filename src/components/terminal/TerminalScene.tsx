import { useEffect, useMemo, useRef, type RefObject } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Environment, Lightformer, MeshReflectorMaterial } from "@react-three/drei";
import { Bloom, EffectComposer, N8AO, ToneMapping, Vignette } from "@react-three/postprocessing";
import { ToneMappingMode } from "postprocessing";
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Airport } from "./airports";
import type { NavigationState } from "./TerminalExplorer";

type Vec3 = [number, number, number];
interface Part { p: Vec3; s: Vec3; r?: Vec3 }
const STEEL = "#c6c9c5";
const DARK = "#252d31";
const FLOOR_WIDTH = 63;

function Boxes({ parts, color, metalness = 0.15, roughness = 0.5, emissive = false }: { parts: Part[]; color: string; metalness?: number; roughness?: number; emissive?: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    if (!ref.current) return;
    const dummy = new THREE.Object3D();
    parts.forEach((part, index) => {
      dummy.position.set(...part.p); dummy.scale.set(...part.s);
      dummy.rotation.set(...(part.r ?? [0, 0, 0])); dummy.updateMatrix();
      ref.current?.setMatrixAt(index, dummy.matrix);
    });
    ref.current.instanceMatrix.needsUpdate = true;
    ref.current.computeBoundingSphere();
  }, [parts]);
  return <instancedMesh ref={ref} args={[undefined, undefined, parts.length]} castShadow={!emissive} receiveShadow><boxGeometry /><meshStandardMaterial color={color} metalness={metalness} roughness={roughness} emissive={emissive ? color : "#000000"} emissiveIntensity={emissive ? 2 : 0} /></instancedMesh>;
}
function TexturedPlanes({ parts, texture }: { parts: Part[]; texture: THREE.Texture }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    const dummy = new THREE.Object3D();
    parts.forEach((part, index) => { dummy.position.set(...part.p); dummy.scale.set(...part.s); dummy.rotation.set(...(part.r ?? [0, 0, 0])); dummy.updateMatrix(); ref.current?.setMatrixAt(index, dummy.matrix); });
    if (ref.current) { ref.current.instanceMatrix.needsUpdate = true; ref.current.computeBoundingSphere(); }
  }, [parts]);
  return <instancedMesh ref={ref} args={[undefined, undefined, parts.length]}><planeGeometry /><meshBasicMaterial map={texture} toneMapped={false} /></instancedMesh>;
}
function segment(a: Vec3, b: Vec3, thickness: number, depth = thickness): Part {
  const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b);
  const direction = end.clone().sub(start);
  const quaternion = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.clone().normalize());
  const euler = new THREE.Euler().setFromQuaternion(quaternion);
  return { p: start.add(end).multiplyScalar(0.5).toArray() as Vec3, s: [thickness, direction.length(), depth], r: [euler.x, euler.y, euler.z] };
}
function canvasTexture(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas"); canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext("2d"); if (ctx) draw(ctx);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8; return texture;
}
function makeFloor() {
  const texture = canvasTexture(1024, 1024, (ctx) => {
    ctx.fillStyle = "#b8b8ad"; ctx.fillRect(0, 0, 1024, 1024);
    for (let i = 0; i < 52000; i++) {
      const x = ((i * 137.137) % 1024), y = ((i * 273.731) % 1024);
      ctx.fillStyle = i % 2 ? "rgba(69,67,57,.075)" : "rgba(245,241,226,.12)";
      ctx.fillRect(x, y, 1.7, 1.7);
    }
    ctx.strokeStyle = "#92978f"; ctx.lineWidth = 1.5;
    for (let i = 0; i <= 1024; i += 256) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 1024); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(1024, i); ctx.stroke(); }
  });
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping; texture.repeat.set(12, 30); return texture;
}
function makeCeiling() {
  const texture = canvasTexture(256, 256, (ctx) => {
    ctx.fillStyle = "#d4d6d0"; ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 256; i += 8) { ctx.fillStyle = "#b5bab4"; ctx.fillRect(i, 0, 1.5, 256); ctx.fillStyle = "#eef0e9"; ctx.fillRect(i + 2, 0, 1, 256); }
    ctx.fillStyle = "#aab0a9"; ctx.fillRect(0, 0, 256, 1);
  });
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping; texture.repeat.set(13, 24); return texture;
}
function roofGeometry(airport: Airport, zStart: number, zEnd: number) {
  const positions: number[] = [], uv: number[] = [], indices: number[] = [];
  for (let i = 0; i <= 80; i++) {
    const x = -31 + (i / 80) * 62;
    const y = airport.roofEdge + (airport.roofHeight - airport.roofEdge) * (1 - (x / 31) ** 2);
    positions.push(x, y, zStart, x, y, zEnd); uv.push(i / 80, zStart / 160, i / 80, zEnd / 160);
    if (i < 80) { const n = i * 2; indices.push(n, n + 1, n + 2, n + 1, n + 3, n + 2); }
  }
  const geometry = new THREE.BufferGeometry(); geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3)); geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); geometry.setIndex(indices); geometry.computeVertexNormals(); return geometry;
}
function Architecture({ airport }: { airport: Airport }) {
  const ceiling = useMemo(makeCeiling, []);
  const data = useMemo(() => {
    const beams: Part[] = [], columns: Part[] = [], mullions: Part[] = [], lightStrips: Part[] = [], rails: Part[] = [];
    for (let z = -109; z <= 51; z += 8) {
      for (let i = 0; i < 32; i++) {
        const x1 = -31 + i / 32 * 62, x2 = -31 + (i + 1) / 32 * 62;
        const height = (x: number) => airport.roofEdge + (airport.roofHeight - airport.roofEdge) * (1 - (x / 31) ** 2) - .35;
        beams.push(segment([x1, height(x1), z], [x2, height(x2), z], airport.id === "LHR" ? .38 : .25, .6));
        if (airport.id === "YYZ") {
          beams.push(segment([x1, height(x1) - .95, z], [x2, height(x2) - .95, z], .1, .12));
          if (i % 2 === 0) beams.push(segment([x1, height(x1), z], [x2, height(x2) - .95, z], .075));
        }
      }
      for (const side of [-1, 1]) {
        columns.push({ p: [side * 29.8, airport.roofEdge / 2, z], s: [.65, airport.roofEdge, .65] });
        if (airport.id === "LHR") {
          beams.push(segment([side * 29.8, 7, z], [side * 24, airport.roofEdge + 2, z - 3], .35));
          beams.push(segment([side * 29.8, 7, z], [side * 24, airport.roofEdge + 2, z + 3], .35));
        }
      }
    }
    for (let z = -110; z <= 53; z += 3.4) {
      for (const side of [-1, 1]) mullions.push({ p: [side * 31, airport.roofEdge / 2, z], s: [.13, airport.roofEdge, .13] });
    }
    for (const side of [-1, 1]) {
      for (let y = 2; y <= airport.roofEdge; y += 2.5) mullions.push({ p: [side * 31, y, -29], s: [.14, .12, 164] });
    }
    for (const x of [-24, -16, -8, 0, 8, 16, 24]) {
      const y = airport.roofEdge + (airport.roofHeight - airport.roofEdge) * (1 - (x / 31) ** 2);
      beams.push({ p: [x, y - .1, -29], s: [.095, .12, 164] });
      if (Math.abs(x) === 16) for (let z = -103; z < 49; z += 8) lightStrips.push({ p: [x, y - .24, z], s: [.16, .055, 5.8] });
    }
    for (let x = -30; x < 32; x += 3) mullions.push({ p: [x, airport.roofEdge / 2, -110], s: [.12, airport.roofEdge, .13] });
    for (let x = -30; x < 32; x += 1.8) rails.push({ p: [x, 1.1, -101], s: [.065, 2.2, .07] });
    rails.push({ p: [0, 2.2, -101], s: [62, .09, .09] });
    return { beams, columns, mullions, lightStrips, rails };
  }, [airport]);
  const panels = useMemo(() => {
    const result: { geometry: THREE.BufferGeometry; glass: boolean }[] = [];
    for (let z = -110, index = 0; z < 54; z += 8, index++) {
      result.push({ geometry: roofGeometry(airport, z, z + 6.9), glass: false });
      result.push({ geometry: roofGeometry(airport, z + 6.9, z + 8), glass: airport.id !== "ATL" || index % 4 === 0 });
    }
    const merged = [false, true].flatMap(glass => {
      const geometries = result.filter(panel => panel.glass === glass).map(panel => panel.geometry);
      if (!geometries.length) return [];
      const geometry = mergeGeometries(geometries);
      geometries.forEach(item => item.dispose());
      return geometry ? [{ geometry, glass }] : [];
    });
    return merged;
  }, [airport]);
  useEffect(() => () => panels.forEach((panel) => panel.geometry.dispose()), [panels]);
  return <group>
    {panels.map((panel, i) => <mesh key={i} geometry={panel.geometry} receiveShadow><meshStandardMaterial map={panel.glass ? null : ceiling} color={panel.glass ? "#cce2e5" : airport.id === "LHR" ? "#acb2b4" : "#ecebe2"} side={THREE.DoubleSide} roughness={panel.glass ? .18 : .6} metalness={panel.glass ? .15 : .15} emissive={panel.glass ? "#c8e0e3" : "#c8c9bc"} emissiveIntensity={panel.glass ? .65 : .22} /></mesh>)}
    <Boxes parts={data.beams} color={STEEL} metalness={.55} />
    <Boxes parts={data.columns} color={airport.id === "ATL" ? "#d3c9b7" : STEEL} metalness={.35} />
    <Boxes parts={data.mullions} color="#849696" metalness={.75} />
    <Boxes parts={data.lightStrips} color="#fff5dc" emissive />
    <Boxes parts={data.rails} color="#adb8b5" metalness={.8} />
    {[-1, 1].map((side) => <group key={side}><mesh position={[side * 31.1, airport.roofEdge / 2, -29]}><boxGeometry args={[.07, airport.roofEdge, 164]} /><meshPhysicalMaterial color="#b8d3d7" transparent opacity={.18} roughness={.05} metalness={.1} depthWrite={false} /></mesh><mesh position={[side * 45, 1, -29]}><boxGeometry args={[25, 2, 180]} /><meshStandardMaterial color="#b8b9ad" map={ceiling} roughness={.9} /></mesh></group>)}
    <mesh position={[0, airport.roofEdge / 2, -110.15]}><boxGeometry args={[62, airport.roofEdge, .08]} /><meshStandardMaterial color="#c2d7d7" roughness={.18} metalness={.3} /></mesh>
    {airport.id === "ATL" && <group position={[0, 11.85, -30]}><mesh rotation={[-Math.PI / 2, 0, 0]}><circleGeometry args={[13, 64]} /><meshStandardMaterial color="#d5e8ed" emissive="#dae9ed" emissiveIntensity={1} side={THREE.DoubleSide} /></mesh><mesh rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[13, .3, 8, 64]} /><meshStandardMaterial color={STEEL} /></mesh>{Array.from({length: 12}, (_, i) => <mesh key={i} position={[Math.cos(i / 12 * Math.PI * 2) * 6.5, -.1, Math.sin(i / 12 * Math.PI * 2) * 6.5]} rotation={[0, -i / 12 * Math.PI * 2, 0]}><boxGeometry args={[13, .15, .16]} /><meshStandardMaterial color={STEEL} /></mesh>)}</group>}
  </group>;
}
function Sign({ label, sublabel = "", airport, position, width = 8, height = 1.5, rotation = 0 }: { label: string; sublabel?: string; airport: Airport; position: Vec3; width?: number; height?: number; rotation?: number }) {
  const texture = useMemo(() => canvasTexture(1536, 256, (ctx) => {
    ctx.fillStyle = airport.signColor; ctx.fillRect(0, 0, 1536, 256);
    ctx.fillStyle = airport.signText; ctx.font = "500 86px Arial, sans-serif"; ctx.fillText("↑", 60, 150);
    ctx.font = "500 69px Arial, sans-serif"; ctx.fillText(label, 195, sublabel ? 112 : 155);
    if (sublabel) { ctx.font = "30px Arial, sans-serif"; ctx.globalAlpha = .8; ctx.fillText(sublabel, 198, 174); }
    ctx.globalAlpha = .7; ctx.fillRect(0, 247, 1536, 2);
  }), [label, sublabel, airport]);
  useEffect(() => () => texture.dispose(), [texture]);
  return <group position={position} rotation={[0, rotation, 0]}><mesh castShadow><boxGeometry args={[width, height, .2]} /><meshStandardMaterial color={airport.signColor} /></mesh><mesh position={[0, 0, .106]}><planeGeometry args={[width - .04, height - .04]} /><meshBasicMaterial map={texture} toneMapped={false} /></mesh></group>;
}
function FlightDisplay({ airport, position }: { airport: Airport; position: Vec3 }) {
  const texture = useMemo(() => canvasTexture(768, 1024, (ctx) => {
    ctx.fillStyle = "#101e26"; ctx.fillRect(0, 0, 768, 1024);
    ctx.fillStyle = "#f2cd63"; ctx.font = "500 51px Arial"; ctx.fillText("Departures", 43, 80);
    ctx.fillStyle = "#d4e2df"; ctx.font = "22px Arial"; ctx.fillText("TIME     DESTINATION          FLIGHT       STATUS", 42, 137);
    const destinations = airport.id === "LHR" ? ["New York", "Singapore", "Paris", "Los Angeles", "Dubai", "Rome", "Tokyo", "Madrid", "Hong Kong", "Boston", "Delhi"] : airport.id === "ATL" ? ["New York", "Orlando", "Los Angeles", "Chicago", "Boston", "Miami", "Dallas", "London", "Seattle", "Paris", "Denver"] : ["Vancouver", "London", "Montreal", "New York", "Frankfurt", "Tokyo", "Calgary", "Paris", "Dubai", "Boston", "Rome"];
    destinations.forEach((city, i) => {
      const y = 207 + i * 66;
      if (i % 2 === 0) { ctx.fillStyle = "#192b35"; ctx.fillRect(20, y - 36, 728, 57); }
      ctx.font = "26px Arial"; ctx.fillStyle = "#e2e9e4"; ctx.fillText(`${14 + Math.floor(i / 5)}:${String((i * 10 + 5) % 60).padStart(2, "0")}`, 43, y); ctx.fillText(city, 145, y);
      ctx.font = "22px Arial"; ctx.fillText(`${airport.id === "YYZ" ? "AC" : airport.id === "LHR" ? "BA" : "DL"} ${102 + i * 13}`, 425, y); ctx.fillStyle = i % 3 === 0 ? "#edd76c" : "#8bcbc4"; ctx.fillText(i % 3 === 0 ? "Boarding" : "On time", 585, y);
    });
    ctx.fillStyle = "#7b969b"; ctx.font = "19px Arial"; ctx.fillText("ILLUSTRATIVE DEPARTURE INFORMATION", 42, 979);
  }), [airport]);
  useEffect(() => () => texture.dispose(), [texture]);
  return <group position={position}><mesh castShadow><boxGeometry args={[3.6, 4.8, .25]} /><meshStandardMaterial color="#141d23" /></mesh><mesh position={[0, 0, .132]}><planeGeometry args={[3.4, 4.55]} /><meshBasicMaterial map={texture} toneMapped={false} /></mesh><mesh position={[0, -3.15, 0]}><boxGeometry args={[.3, 1.7, .3]} /><meshStandardMaterial color={DARK} /></mesh></group>;
}
function CheckIn({ airport }: { airport: Airport }) {
  const airlineTexture = useMemo(() => canvasTexture(1024, 128, (ctx) => {
    ctx.fillStyle = airport.airlineColor; ctx.fillRect(0, 0, 1024, 128);
    ctx.fillStyle = "#f1f3ec"; ctx.font = "500 40px Arial"; ctx.textAlign = "center"; ctx.fillText(airport.airline, 512, 79);
    if (airport.id === "ATL") { ctx.fillStyle = "#c3303a"; ctx.beginPath(); ctx.moveTo(280, 40); ctx.lineTo(257, 88); ctx.lineTo(303, 88); ctx.fill(); }
  }), [airport]);
  const kioskTexture = useMemo(() => canvasTexture(128, 192, (ctx) => {
    ctx.fillStyle = "#133d51"; ctx.fillRect(0, 0, 128, 192); ctx.fillStyle = "#d3e7e7"; ctx.font = "14px Arial"; ctx.textAlign = "center"; ctx.fillText("Welcome", 64, 45); ctx.font = "10px Arial"; ctx.fillText("Check in for your flight", 64, 65); ctx.fillStyle = "#5fa8a7"; ctx.fillRect(15, 102, 98, 28); ctx.fillStyle = "#edf3ed"; ctx.fillText("Start check-in", 64, 120);
  }), []);
  const kioskScreens = useMemo(() => [-18, 18].flatMap(x => [12, -25, -62].flatMap(z => [0, 1, 2, 3].map(i => ({ p: [x - 4.5 + i * 3, 1.48, z + 15.338], s: [.5, .55, 1], r: [-.16, 0, 0] } as Part)))), []);
  const parts = useMemo(() => {
    const counters: Part[] = [], tops: Part[] = [], monitors: Part[] = [], posts: Part[] = [], belts: Part[] = [], kiosks: Part[] = [], bases: Part[] = [], chairs: Part[] = [], chairFrames: Part[] = [];
    for (const x of [-18, 18]) for (const z of [12, -25, -62]) {
      counters.push({ p: [x, .55, z], s: [13, 1.1, 2.5] });
      tops.push({ p: [x, 1.13, z], s: [13.2, .15, 2.65] });
      for (let i = 0; i < 6; i++) {
        monitors.push({ p: [x - 5.5 + i * 2.2, 1.67, z - .45], s: [.7, .5, .09] });
        posts.push({ p: [x - 5.5 + i * 2.2, 1.4, z - .45], s: [.07, .6, .08] });
        counters.push({ p: [x - 5.5 + i * 2.2, .75, z + 1.32], s: [1.95, .7, .13] });
      }
      for (let row = 0; row < 3; row++) for (let col = 0; col < 7; col++) {
        posts.push({ p: [x - 6 + col * 2, .54, z + 4 + row * 2.6], s: [.055, 1.08, .055] });
        bases.push({ p: [x - 6 + col * 2, .055, z + 4 + row * 2.6], s: [.32, .1, .32] });
        if (col < 6) belts.push({ p: [x - 5 + col * 2, 1, z + 4 + row * 2.6], s: [2, .075, .03] });
      }
      for (let i = 0; i < 4; i++) {
        const kx = x - 4.5 + i * 3;
        kiosks.push({ p: [kx, .8, z + 15], s: [.62, 1.55, .65] });
        bases.push({ p: [kx, .05, z + 15], s: [.85, .1, .86] });
      }
    }
    for (const x of [-26, 26]) for (let z = -88; z < 38; z += 17) for (let i = 0; i < 4; i++) {
      const cz = z + i * .8;
      chairs.push({ p: [x, .55, cz], s: [.85, .12, .66] }); chairs.push({ p: [x + (x > 0 ? .39 : -.39), .91, cz], s: [.12, .65, .66] });
      chairFrames.push({ p: [x, .29, cz], s: [.07, .5, .53] }); chairFrames.push({ p: [x, .75, cz - .36], s: [.9, .055, .045] });
    }
    return { counters, tops, monitors, posts, belts, kiosks, bases, chairs, chairFrames };
  }, [airport]);
  useEffect(() => () => { airlineTexture.dispose(); kioskTexture.dispose(); }, [airlineTexture, kioskTexture]);
  return <group><TexturedPlanes parts={kioskScreens} texture={kioskTexture} /><Boxes parts={parts.counters} color={airport.id === "ATL" ? "#d5c4b0" : "#d5d7cf"} /><Boxes parts={parts.tops} color="#788381" metalness={.7} roughness={.22} /><Boxes parts={parts.monitors} color="#142c36" /><Boxes parts={parts.posts} color="#9ca9a6" metalness={.85} /><Boxes parts={parts.belts} color={airport.airlineColor} /><Boxes parts={parts.kiosks} color="#c7cdca" metalness={.4} /><Boxes parts={parts.bases} color="#64716f" metalness={.7} /><Boxes parts={parts.chairs} color={airport.id === "LHR" ? "#393946" : "#364a4b"} roughness={.75} /><Boxes parts={parts.chairFrames} color="#939f9d" metalness={.8} />
    {[-18, 18].map(x => [12, -25, -62].map((z, index) => <group key={`${x}-${z}`}><mesh position={[x, 3.1, z - 1]} castShadow><boxGeometry args={[13.3, .9, 1]} /><meshStandardMaterial color={airport.airlineColor} /></mesh><mesh position={[x, 3.1, z - .492]}><planeGeometry args={[12.6, .8]} /><meshBasicMaterial map={airlineTexture} toneMapped={false} /></mesh><mesh position={[x - 6.2, 1.75, z - 1.1]}><boxGeometry args={[.13, 2.7, .13]} /><meshStandardMaterial color="#849492" /></mesh><mesh position={[x + 6.2, 1.75, z - 1.1]}><boxGeometry args={[.13, 2.7, .13]} /><meshStandardMaterial color="#849492" /></mesh><Sign label={`Check-in ${String.fromCharCode(65 + index + (x > 0 ? 3 : 0))}`} sublabel="Bag drop · Assistance" airport={airport} position={[x, 4.7, z - 1]} width={6} height={1} /></group>))}
  </group>;
}
function HallDetails({ airport }: { airport: Airport }) {
  const hangers = useMemo(() => [-5, -52, -89].flatMap(z => [-3.6, 3.6].map(x => ({ p: [x, 10.5, z], s: [.025, 9.2, .025] } as Part))), []);
  const floorLines = useMemo(() => [-8.2, 8.2].map(x => ({ p: [x, .018, -29], s: [.06, .025, 162] } as Part)), []);
  return <group>
    <Boxes parts={hangers} color="#7b8782" metalness={.7} />
    <Boxes parts={floorLines} color="#737f7b" />
    <Sign label="Departures" sublabel={airport.id === "YYZ" ? "Départs  ·  Security / Sécurité" : airport.id === "LHR" ? "All departures  ·  Security" : "All gates  ·  Main checkpoint"} airport={airport} position={[0, 6.3, -5]} width={9.5} height={1.6} />
    <Sign label={airport.id === "LHR" ? "Security   A–G" : "Security   →"} sublabel={airport.id === "YYZ" ? "D gates  ·  E gates  ·  F gates" : airport.id === "ATL" ? "Concourses T · A · B · C · D · E · F" : "North security  ·  All gates"} airport={airport} position={[0, 6.3, -52]} width={9.5} height={1.6} />
    <Sign label="To all gates" airport={airport} position={[0, 6.3, -89]} width={8} height={1.3} />
    <FlightDisplay airport={airport} position={[-7.6, 3.25, 2]} /><FlightDisplay airport={airport} position={[7.6, 3.25, -43]} />
    {[-1, 1].map(side => <group key={side} position={[side * 23, 0, -96]}><mesh castShadow position={[0, 2.4, 0]}><boxGeometry args={[13, 4.8, 4]} /><meshStandardMaterial color="#dfded3" /></mesh><mesh position={[0, 2.4, 2.015]}><boxGeometry args={[10.5, 2.8, .06]} /><meshStandardMaterial color="#243d44" roughness={.15} metalness={.3} /></mesh><Sign label={side < 0 ? "Lounges & cafés" : "Airport services"} airport={airport} position={[0, 4.3, 2.06]} width={10.5} height={.9} /></group>)}
    <mesh position={[0, .09, -100]}><boxGeometry args={[14, .18, 9]} /><meshStandardMaterial color="#777f7a" /></mesh>
    {Array.from({length: 5}, (_, i) => <group key={i} position={[-5 + i * 2.5, 0, -96]}><mesh position={[0, .85, 0]} castShadow><boxGeometry args={[.5, 1.7, 1.8]} /><meshStandardMaterial color="#9aa8a4" metalness={.65} /></mesh><mesh position={[0, .85, 1.2]}><boxGeometry args={[1.7, .03, .8]} /><meshStandardMaterial color="#cedde0" transparent opacity={.5} /></mesh></group>)}
  </group>;
}
function CameraRig({ navigation, onReady, onProgress }: { navigation: RefObject<NavigationState>; onReady: () => void; onProgress: (n: number) => void }) {
  const { camera, gl, scene } = useThree();
  const keys = useRef(new Set<string>()), drag = useRef<{ x: number; y: number } | null>(null);
  const offset = useRef(new THREE.Vector3());
  const previousReset = useRef(-1), lastStop = useRef(-1), frame = useRef(0);
  const target = useMemo(() => new THREE.Vector3(), []), forward = useMemo(() => new THREE.Vector3(), []), right = useMemo(() => new THREE.Vector3(), []);
  const yaw = useRef(0), pitch = useRef(0);
  useEffect(() => {
    const el = gl.domElement;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 100 : 1);
      if (e.ctrlKey && camera instanceof THREE.PerspectiveCamera) { camera.fov = THREE.MathUtils.clamp(camera.fov * Math.exp(dy * .001), 40, 85); camera.updateProjectionMatrix(); }
      else navigation.current.progress = THREE.MathUtils.clamp(navigation.current.progress + dy * .00035, 0, 1);
    };
    const down = (e: PointerEvent) => { drag.current = { x: e.clientX, y: e.clientY }; el.setPointerCapture(e.pointerId); };
    const move = (e: PointerEvent) => {
      if (!drag.current) return;
      navigation.current.yaw -= (e.clientX - drag.current.x) * .003;
      navigation.current.pitch = THREE.MathUtils.clamp(navigation.current.pitch - (e.clientY - drag.current.y) * .0025, -.65, .65);
      drag.current = { x: e.clientX, y: e.clientY };
    };
    const up = () => { drag.current = null; };
    const keyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && ["INPUT", "TEXTAREA", "BUTTON"].includes(e.target.tagName)) return;
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "KeyW", "KeyA", "KeyS", "KeyD"].includes(e.code)) { e.preventDefault(); keys.current.add(e.code); }
      if (e.code === "KeyR") { navigation.current.reset += 1; navigation.current.progress = 0; navigation.current.yaw = 0; navigation.current.pitch = 0; }
    };
    const keyUp = (e: KeyboardEvent) => keys.current.delete(e.code);
    const clear = () => { keys.current.clear(); drag.current = null; };
    el.addEventListener("wheel", wheel, { passive: false }); el.addEventListener("pointerdown", down); el.addEventListener("pointermove", move); el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
    window.addEventListener("keydown", keyDown); window.addEventListener("keyup", keyUp); window.addEventListener("blur", clear);
    return () => { el.removeEventListener("wheel", wheel); el.removeEventListener("pointerdown", down); el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up); window.removeEventListener("keydown", keyDown); window.removeEventListener("keyup", keyUp); window.removeEventListener("blur", clear); };
  }, [camera, gl, navigation]);
  useFrame((state, dt) => {
    const delta = Math.min(dt, .05), nav = navigation.current;
    if (previousReset.current !== nav.reset) { offset.current.set(0, 0, 0); previousReset.current = nav.reset; }
    const p = nav.progress, overview = THREE.MathUtils.smoothstep(p, .7, 1);
    target.set(9 + overview * 11, 3.2 + overview * 8.5, 42 - p * 125).add(offset.current);
    state.camera.getWorldDirection(forward); forward.y = 0; forward.normalize(); right.crossVectors(forward, state.camera.up).normalize();
    const fwd = Number(keys.current.has("KeyW") || keys.current.has("ArrowUp")) - Number(keys.current.has("KeyS") || keys.current.has("ArrowDown"));
    const strafe = Number(keys.current.has("KeyD") || keys.current.has("ArrowRight")) - Number(keys.current.has("KeyA") || keys.current.has("ArrowLeft"));
    offset.current.addScaledVector(forward, fwd * delta * 9).addScaledVector(right, strafe * delta * 9);
    offset.current.x = THREE.MathUtils.clamp(offset.current.x, -28 - (9 + overview * 11), 28 - (9 + overview * 11));
    offset.current.z = THREE.MathUtils.clamp(offset.current.z, -98 - (42 - p * 125), 49 - (42 - p * 125));
    state.camera.position.lerp(target, 1 - Math.exp(-delta * 5));
    yaw.current = THREE.MathUtils.damp(yaw.current, nav.yaw, 8, delta); pitch.current = THREE.MathUtils.damp(pitch.current, nav.pitch, 8, delta);
    state.camera.rotation.order = "YXZ";
    state.camera.rotation.set(.09 - overview * .3 + pitch.current, .1 + overview * .35 + yaw.current, 0);
    const nextStop = Math.round(p * 3); if (nextStop !== lastStop.current) { lastStop.current = nextStop; onProgress(p); }
    if (scene.environment && frame.current < 3) { frame.current++; if (frame.current === 3) onReady(); }
  });
  return null;
}
export default function TerminalScene({ airport, navigation, onReady, onProgress }: { airport: Airport; navigation: RefObject<NavigationState>; onReady: () => void; onProgress: (n: number) => void }) {
  const floor = useMemo(makeFloor, []);
  useEffect(() => () => floor.dispose(), [floor]);
  return <>
    <color attach="background" args={["#c9dadd"]} />
    <fog attach="fog" args={["#c8d1cd", 100, 225]} />
    <Environment resolution={128} environmentIntensity={.8}><Lightformer intensity={1.8} color="#edece2" position={[0, 2, -25]} rotation={[-Math.PI / 2, 0, 0]} scale={[55, 145, 1]} /><Lightformer form="rect" intensity={2.5} color="#e8f0f0" position={[0, 24, -15]} rotation={[Math.PI / 2, 0, 0]} scale={[55, 140, 1]} /><Lightformer intensity={2.8} color="#d0e1e5" position={[-36, 11, -25]} rotation={[0, Math.PI / 2, 0]} scale={[140, 18, 1]} /><Lightformer intensity={1.2} color="#f7edd8" position={[36, 10, -20]} rotation={[0, -Math.PI / 2, 0]} scale={[140, 20, 1]} /></Environment>
    <directionalLight position={[-28, 45, 20]} intensity={2.5} color="#fff6e5" castShadow shadow-mapSize={[2048, 2048]} shadow-normalBias={.045} shadow-bias={-.0001} shadow-camera-left={-65} shadow-camera-right={65} shadow-camera-top={85} shadow-camera-bottom={-85} shadow-camera-far={170} />
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -.012, -29]} receiveShadow><planeGeometry args={[FLOOR_WIDTH, 168]} /><MeshReflectorMaterial map={floor} resolution={512} blur={[220, 80]} mixBlur={.9} mixStrength={.35} roughness={.48} metalness={.22} color="#d1d0c4" mirror={.18} depthScale={.3} minDepthThreshold={.4} maxDepthThreshold={1.4} /></mesh>
    <Architecture airport={airport} />
    <CheckIn airport={airport} />
    <HallDetails airport={airport} />
    <CameraRig navigation={navigation} onReady={onReady} onProgress={onProgress} />
    <EffectComposer multisampling={0}><N8AO aoRadius={.55} intensity={1.5} halfRes /><Bloom mipmapBlur luminanceThreshold={1.2} intensity={.15} /><Vignette offset={.15} darkness={.27} /><ToneMapping mode={ToneMappingMode.ACES_FILMIC} /></EffectComposer>
  </>;
}
