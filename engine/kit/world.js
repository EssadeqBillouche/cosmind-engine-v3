// World kit: low-poly ground, trees, sea with tides, coral reef — flat-shaded, navy/blue palette, lit by the stage.
import * as THREE from 'three';
import { mulberry32 } from '../runtime/rand.js';

/** Cheap deterministic value noise in 2D. */
export function noise2(seed = 1) {
  const R = mulberry32(seed), P = Array.from({ length: 256 }, () => R());
  const h = (x, y) => P[((x * 73856093) ^ (y * 19349663)) & 255];
  const s = t => t * t * (3 - 2 * t);
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const a = h(xi, yi), b = h(xi + 1, yi), c = h(xi, yi + 1), d = h(xi + 1, yi + 1);
    return a + (b - a) * s(xf) + (c - a) * s(yf) + (a - b - c + d) * s(xf) * s(yf);
  };
}

/** Low-poly terrain on XZ. heightFn(x,z) overrides noise. */
export function terrain({ w = 20, d = 20, seg = 48, height = 1.2, scale = 0.25, seed = 4, color = '#1d3f7a', heightFn = null } = {}) {
  const geo = new THREE.PlaneGeometry(w, d, seg, seg); geo.rotateX(-Math.PI / 2);
  const n = noise2(seed), p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    p.setY(i, heightFn ? heightFn(x, z) : (n(x * scale, z * scale) * 0.7 + n(x * scale * 2.3, z * scale * 2.3) * 0.3) * height);
  }
  const g2 = geo.toNonIndexed(); g2.computeVertexNormals();
  return new THREE.Mesh(g2, new THREE.MeshStandardMaterial({ color: new THREE.Color(color), flatShading: true, roughness: 0.95, metalness: 0 }));
}

/** Instanced low-poly cone trees scattered where accept(x,z) is true. */
export function trees({ count = 60, area = [16, 10], seed = 8, color = '#163a63', y = (x, z) => 0, accept = () => true, size = [0.35, 0.9] } = {}) {
  const R = mulberry32(seed), geo = new THREE.ConeGeometry(0.5, 1.6, 6); geo.translate(0, 0.8, 0);
  const mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: new THREE.Color(color), flatShading: true, roughness: 1 }), count);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), v = new THREE.Vector3();
  let k = 0, guard = 0;
  while (k < count && guard++ < count * 20) {
    const x = (R() - 0.5) * area[0], z = (R() - 0.5) * area[1];
    if (!accept(x, z)) continue;
    const sc = size[0] + R() * (size[1] - size[0]);
    m.compose(v.set(x, y(x, z) - 0.05, z), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), R() * 6), s.set(sc, sc * (0.9 + R() * 0.5), sc)); mesh.setMatrixAt(k++, m);
  }
  mesh.count = k; return mesh;
}

/** Faceted sea. set(t, level, amp) animates waves on the CPU (small grid) — level = tide height. */
export function sea({ w = 30, d = 30, seg = 40, color = '#2a66c9', opacity = 0.88, seed = 5 } = {}) {
  const geo = new THREE.PlaneGeometry(w, d, seg, seg); geo.rotateX(-Math.PI / 2);
  const flat = geo.toNonIndexed(), p = flat.attributes.position, base = Float32Array.from(p.array);
  const mat = new THREE.MeshStandardMaterial({ color: new THREE.Color(color), flatShading: true, roughness: 0.35, metalness: 0.05, transparent: true, opacity });
  const mesh = new THREE.Mesh(flat, mat);
  return {
    object: mesh, material: mat,
    set(t, level = 0, amp = 0.06) {
      for (let i = 0; i < p.count; i++) {
        const x = base[i * 3], z = base[i * 3 + 2];
        p.setY(i, level + amp * (Math.sin(x * 1.3 + t * 1.6) * 0.6 + Math.sin(z * 1.7 - t * 1.2 + x * 0.4) * 0.4));
      }
      p.needsUpdate = true; flat.computeVertexNormals();
    },
  };
}

/** Low-poly coral reef: branching cylinders, round brain corals and fans, in blue/violet/cyan with a few warm accents. */
export function reef({ count = 38, area = [9, 5], seed = 12, palette = ['#3b7bff', '#6a5cff', '#28c2d8', '#9a7dff', '#ff7aa8'] } = {}) {
  const R = mulberry32(seed), g = new THREE.Group();
  const mats = palette.map(c => new THREE.MeshStandardMaterial({ color: new THREE.Color(c), flatShading: true, roughness: 0.8, emissive: new THREE.Color(c), emissiveIntensity: 0.08 }));
  for (let i = 0; i < count; i++) {
    const x = (R() - 0.5) * area[0], z = (R() - 0.5) * area[1], mat = mats[Math.floor(R() * R() * mats.length)];
    const kind = R();
    if (kind < 0.4) {
      const n = 3 + Math.floor(R() * 4);
      for (let b = 0; b < n; b++) {
        const h = 0.4 + R() * 0.9, c = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.07, h, 5), mat);
        c.position.set(x + (R() - 0.5) * 0.3, h / 2, z + (R() - 0.5) * 0.3); c.rotation.set((R() - 0.5) * 0.7, 0, (R() - 0.5) * 0.7); g.add(c);
      }
    } else if (kind < 0.75) {
      const s = 0.25 + R() * 0.45, m = new THREE.Mesh(new THREE.IcosahedronGeometry(s, 1), mat); m.scale.y = 0.65; m.position.set(x, s * 0.35, z); g.add(m);
    } else {
      const f = new THREE.Mesh(new THREE.CircleGeometry(0.45 + R() * 0.35, 7, 0, Math.PI), mat); f.material = mat.clone(); f.material.side = THREE.DoubleSide;
      f.position.set(x, 0.05, z); f.rotation.y = R() * 3; g.add(f);
    }
  }
  return g;
}

/**
 * Layered hill silhouettes (unlit flat colours, darker in front) with little cone trees on the ridges — reads clearly
 * against the navy sky. layers: [{ z, y, height, color, seed, trees }]. Returns a Group.
 */
export function skyline({ width = 40, layers = [
  { z: -18, y: -0.6, height: 2.6, color: '#16336e', seed: 3, trees: 0 },
  { z: -11, y: -1.4, height: 2.0, color: '#0f2656', seed: 5, trees: 14 },
  { z: -5, y: -2.1, height: 1.4, color: '#081a3e', seed: 7, trees: 22 },
] } = {}) {
  const g = new THREE.Group();
  for (const L of layers) {
    const n = noise2(L.seed), R = mulberry32(L.seed * 7), sh = new THREE.Shape(), pts = [];
    const steps = 60, x0 = -width / 2;
    for (let i = 0; i <= steps; i++) { const x = x0 + width * i / steps; pts.push([x, (n(x * 0.18, 0.5) * 0.75 + n(x * 0.5, 2.5) * 0.25) * L.height]); }
    sh.moveTo(x0, -12); pts.forEach(([x, y]) => sh.lineTo(x, y)); sh.lineTo(-x0, -12); sh.lineTo(x0, -12);
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(L.color), fog: false });
    const hill = new THREE.Mesh(new THREE.ShapeGeometry(sh), mat); hill.position.set(0, L.y, L.z); g.add(hill);
    const tg = new THREE.ConeGeometry(0.22, 0.9, 5); tg.translate(0, 0.42, 0);
    for (let k = 0; k < (L.trees || 0); k++) {
      const x = x0 + R() * width, i = Math.round((x - x0) / width * steps), y = pts[Math.min(steps, Math.max(0, i))][1];
      const tr = new THREE.Mesh(tg, mat); const s = 0.7 + R() * 0.8; tr.scale.set(s, s * (0.9 + R() * 0.6), s); tr.position.set(x, L.y + y - 0.08, L.z + 0.01); g.add(tr);
    }
  }
  return g;
}
