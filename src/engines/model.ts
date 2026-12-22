import * as T from "three";
import type { Out } from "./worker";
import { enc, dec } from "./util";

const J = {
  stl: () => import("three/examples/jsm/loaders/STLLoader.js"), obj: () => import("three/examples/jsm/loaders/OBJLoader.js"), gltf: () => import("three/examples/jsm/loaders/GLTFLoader.js"),
  ply: () => import("three/examples/jsm/loaders/PLYLoader.js"), mf: () => import("three/examples/jsm/loaders/3MFLoader.js"), fbx: () => import("three/examples/jsm/loaders/FBXLoader.js"),
  dae: () => import("three/examples/jsm/loaders/ColladaLoader.js"), tds: () => import("three/examples/jsm/loaders/TDSLoader.js"), amf: () => import("three/examples/jsm/loaders/AMFLoader.js"),
  wrl: () => import("three/examples/jsm/loaders/VRMLLoader.js"), usdz: () => import("three/examples/jsm/loaders/USDLoader.js"), vtk: () => import("three/examples/jsm/loaders/VTKLoader.js"),
  pcd: () => import("three/examples/jsm/loaders/PCDLoader.js"), xyz: () => import("three/examples/jsm/loaders/XYZLoader.js"), lwo: () => import("three/examples/jsm/loaders/LWOLoader.js"),
  vox: () => import("three/examples/jsm/loaders/VOXLoader.js"), kmz: () => import("three/examples/jsm/loaders/KMZLoader.js"),
};
const geo = (g: T.BufferGeometry): T.Object3D => {
  if (!g.index && !g.attributes.normal && g.attributes.position && g.attributes.position.count % 3 === 0) g.computeVertexNormals();
  else if (g.index && !g.attributes.normal) g.computeVertexNormals();
  return new T.Mesh(g, new T.MeshStandardMaterial({ color: 0xffffff, vertexColors: !!g.attributes.color }));
};
const cloud = (g: T.BufferGeometry) => new T.Points(g, new T.PointsMaterial({ size: 0.01, vertexColors: !!g.attributes.color }));

async function read(b: Uint8Array, from: string): Promise<T.Object3D> {
  const buf = b.slice().buffer as ArrayBuffer;
  switch (from) {
    case "stl": return geo(new (await J.stl()).STLLoader().parse(buf));
    case "obj": return new (await J.obj()).OBJLoader().parse(dec(b).replace(/^(mtllib|usemtl).*$/gm, ""));
    case "glb": case "gltf": {
      const L = new (await J.gltf()).GLTFLoader();
      return (await L.parseAsync(from === "gltf" ? dec(b) : buf, "").catch(() => { throw new Error("El glTF depende de archivos externos o usa compresión no compatible"); })).scene as unknown as T.Object3D;
    }
    case "ply": { const g = new (await J.ply()).PLYLoader().parse(buf); return g.index ? geo(g) : cloud(g); }
    case "3mf": return new (await J.mf()).ThreeMFLoader().parse(buf);
    case "fbx": return new (await J.fbx()).FBXLoader().parse(buf, "");
    case "dae": return new (await J.dae()).ColladaLoader().parse(dec(b), "")!.scene as unknown as T.Object3D;
    case "3ds": return new (await J.tds()).TDSLoader().parse(buf, "");
    case "amf": return new (await J.amf()).AMFLoader().parse(buf);
    case "wrl": return new (await J.wrl()).VRMLLoader().parse(dec(b), "");
    case "usdz": return new (await J.usdz()).USDLoader().parse(buf, "") as T.Object3D;
    // el lector mira los primeros 250 bytes sin comprobar el tamaño
    case "vtk": if (buf.byteLength < 250) return read(enc(dec(b) + "\n".repeat(250)), from);
      return geo(new (await J.vtk()).VTKLoader().parse(buf, ""));
    case "pcd": return new (await J.pcd()).PCDLoader().parse(buf);
    case "xyz": return cloud(new (await J.xyz()).XYZLoader().parse(dec(b), () => {}) as T.BufferGeometry);
    case "lwo": { const g = new T.Group(); g.add(...new (await J.lwo()).LWOLoader().parse(buf, "", "modelo").meshes); return g; }
    case "vox": { const m: any = await J.vox(), r: any = new m.VOXLoader().parse(buf); if (r.scene) return r.scene; const g = new T.Group(); for (const c of r.chunks ?? r) g.add(m.buildMesh ? m.buildMesh(c) : new m.VOXMesh(c)); return g; }
    case "kmz": return new (await J.kmz()).KMZLoader().parse(buf).scene;
  }
  throw new Error("Modelo no admitido");
}

export async function model(b: Uint8Array, base: string, from: string, to: string): Promise<Out[]> {
  let o: T.Object3D;
  try { o = await read(b, from); } catch (e: any) { throw new Error(/glTF/.test(e?.message) ? e.message : "No se pudo leer el modelo 3D"); }
  let mesh = 0, pts = 0;
  o.traverse((x: any) => {
    if (x.isMesh) mesh++; else if (x.isPoints) pts++;
    // materiales antiguos -> estándar, que es lo que entienden glTF y USDZ
    if (x.isMesh && (to === "usdz" || to === "glb" || to === "gltf")) {
      const f = (m: any) => m.isMeshStandardMaterial ? m : new T.MeshStandardMaterial({ color: m.color ?? 0xffffff, map: m.map ?? null, vertexColors: !!m.vertexColors, transparent: m.transparent, opacity: m.opacity, name: m.name });
      x.material = Array.isArray(x.material) ? x.material.map(f) : f(x.material);
      if (to === "usdz" && Array.isArray(x.material)) x.material = x.material[0];
    }
  });
  if (!mesh && !pts) throw new Error("El modelo no contiene geometría");
  if (!mesh && (to === "stl" || to === "usdz" || to === "obj")) throw new Error("Es una nube de puntos: conviértela a PLY o GLB");
  const scene = new T.Scene(); scene.add(o); scene.updateMatrixWorld(true);
  const u8 = (d: any) => typeof d === "string" ? enc(d) : d instanceof DataView ? new Uint8Array(d.buffer, d.byteOffset, d.byteLength) : new Uint8Array(d);
  let d: any;
  if (to === "stl") d = new (await import("three/examples/jsm/exporters/STLExporter.js")).STLExporter().parse(scene, { binary: true });
  else if (to === "obj") d = new (await import("three/examples/jsm/exporters/OBJExporter.js")).OBJExporter().parse(scene);
  else if (to === "ply") { const E = new (await import("three/examples/jsm/exporters/PLYExporter.js")).PLYExporter(); d = await new Promise(r => { const x = (E as any).parse(scene, r, { binary: true }); if (x) r(x); }); }
  else if (to === "usdz") d = await new (await import("three/examples/jsm/exporters/USDZExporter.js")).USDZExporter().parseAsync(scene);
  else { const r = await new (await import("three/examples/jsm/exporters/GLTFExporter.js")).GLTFExporter().parseAsync(scene, { binary: to === "glb" }); d = to === "glb" ? r : JSON.stringify(r); }
  return [{ name: `${base}.${to}`, bytes: u8(d) }];
}
