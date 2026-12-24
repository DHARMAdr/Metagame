// Metagame — LazyDanger's Elemental Vale
// A self-contained Three.js action-RPG. No build step: open via any static
// server (or GitHub Pages). Optional licensed .glb models can be dropped into
// assets/models/ and enabled in assets/manifest.json — see docs/ASSETS.md.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

/* ---------------- deterministic RNG + value noise ---------------- */
let seed = 1337;
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const rr = (a, b) => a + rand() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function hash(x, z) { let n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return n - Math.floor(n); }
function noise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  return lerp(lerp(hash(xi, zi), hash(xi + 1, zi), u), lerp(hash(xi, zi + 1), hash(xi + 1, zi + 1), u), v) * 2 - 1;
}
const fbm = (x, z) => noise(x, z) * 0.65 + noise(x * 2.3, z * 2.3) * 0.25 + noise(x * 5.1, z * 5.1) * 0.1;

/** Single source of truth for ground height (terrain mesh + gameplay). */
export function terrainHeight(x, z) {
  let h = fbm(x * 0.018, z * 0.018) * 7 + fbm(x * 0.07, z * 0.07) * 1.4 - 1.2;
  const dCenter = Math.hypot(x, z);
  h = lerp(0.25, h, smooth(14, 34, dCenter));                    // flat village green
  const dLake = Math.hypot(x - 42, z + 36);
  h -= 3.4 * Math.exp(-(dLake * dLake) / 260);                  // lake basin
  h += smooth(72, 105, dCenter) * 16;                           // mountain rim
  return h;
}
const WATER_Y = -0.55;

/* ---------------- renderer / scene / atmosphere ---------------- */
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.2;
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.getElementById('game').appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xc7dcee, 80, 260);
// Image-based lighting so PBR materials get realistic reflections/ambient.
{
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
}
const camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.1, 600);
// Subtle bloom for crystals, lanterns, gems and spell effects.
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.32, 0.55, 0.85);
composer.addPass(bloom);
composer.addPass(new OutputPass());
let useBloom = true;

const sunDir = new THREE.Vector3(-0.55, 0.72, 0.35).normalize();
const sun = new THREE.DirectionalLight(0xfff1d6, 3.1);
sun.position.copy(sunDir).multiplyScalar(90);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -55; sun.shadow.camera.right = 55;
sun.shadow.camera.top = 55; sun.shadow.camera.bottom = -55;
sun.shadow.camera.far = 220; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.6; sun.shadow.radius = 4;
scene.add(sun, sun.target);
scene.add(new THREE.HemisphereLight(0xbfe0ff, 0x4a6b3a, 0.85));
scene.add(new THREE.AmbientLight(0xffffff, 0.12));

// Gradient sky dome with sun glow (matches fog + sun direction).
const sky = new THREE.Mesh(
  new THREE.SphereGeometry(420, 32, 16),
  new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { sunDir: { value: sunDir } },
    vertexShader: 'varying vec3 vDir; void main(){ vDir=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: `varying vec3 vDir; uniform vec3 sunDir;
      void main(){
        float h = clamp(vDir.y, -0.08, 1.0);
        vec3 col = mix(vec3(0.86,0.92,0.97), vec3(0.22,0.48,0.82), pow(max(h,0.0),0.55));
        float s = max(dot(vDir, sunDir), 0.0);
        col += vec3(1.0,0.82,0.55) * (pow(s, 350.0) * 1.6 + pow(s, 10.0) * 0.22);
        gl_FragColor = vec4(col, 1.0);
      }`
  })
);
scene.add(sky);

/* ---------------- procedural canvas textures ---------------- */
function canvasTexture(draw, repeat = 1) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  draw(c.getContext('2d'), 256);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
const speckle = (g, n, colors, s = 3) => { for (let i = 0; i < n; i++) { g.fillStyle = colors[(rand() * colors.length) | 0]; g.fillRect(rand() * 256, rand() * 256, rr(1, s), rr(1, s)); } };
const groundTex = canvasTexture(g => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, 256, 256); speckle(g, 5200, ['#e8e8e8', '#cfcfcf', '#f6f6f6', '#bdbdbd'], 4); }, 60);
const woodTex = canvasTexture(g => {
  g.fillStyle = '#8a5a33'; g.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) { g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, y, 256, 3); }
  for (let i = 0; i < 220; i++) { g.strokeStyle = `rgba(${60 + rand() * 60},${35 + rand() * 35},15,.45)`; g.beginPath(); const y = rand() * 256; g.moveTo(0, y); g.bezierCurveTo(80, y + rr(-4, 4), 170, y + rr(-4, 4), 256, y); g.stroke(); }
}, 1);
const stoneTex = canvasTexture(g => {
  g.fillStyle = '#7d7f82'; g.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 4; x++) {
    g.fillStyle = `rgb(${105 + rand() * 45},${108 + rand() * 42},${112 + rand() * 40})`;
    g.fillRect(x * 64 + (y % 2) * 32 - 32 + 3, y * 32 + 3, 58, 26);
  } speckle(g, 1600, ['#5d5f63', '#9a9da2', '#6e7076']);
}, 2);
const roofTex = canvasTexture(g => {
  g.fillStyle = '#7c3f2a'; g.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 24) for (let x = 0; x < 256; x += 32) {
    g.fillStyle = `rgb(${115 + rand() * 45},${58 + rand() * 26},${38 + rand() * 20})`;
    g.fillRect(x + ((y / 24) % 2) * 16 - 16 + 2, y + 2, 28, 20);
  }
}, 3);
const plasterTex = canvasTexture(g => { g.fillStyle = '#e9dcc3'; g.fillRect(0, 0, 256, 256); speckle(g, 2600, ['#dccdaa', '#f4ead2', '#cdbb96'], 5); }, 1);

const MAT = {
  wood: new THREE.MeshStandardMaterial({ map: woodTex, bumpMap: woodTex, bumpScale: 0.6, roughness: 0.82, envMapIntensity: 0.45 }),
  darkWood: new THREE.MeshStandardMaterial({ map: woodTex, color: 0x9a7a5c, roughness: 0.9 }),
  stone: new THREE.MeshStandardMaterial({ map: stoneTex, bumpMap: stoneTex, bumpScale: 1.4, roughness: 0.94, envMapIntensity: 0.4 }),
  roof: new THREE.MeshStandardMaterial({ map: roofTex, bumpMap: roofTex, bumpScale: 1.1, roughness: 0.88, envMapIntensity: 0.45 }),
  plaster: new THREE.MeshStandardMaterial({ map: plasterTex, bumpMap: plasterTex, bumpScale: 0.35, roughness: 0.9, envMapIntensity: 0.4 }),
  glass: new THREE.MeshStandardMaterial({ color: 0xffc46b, emissive: 0xff9d2e, emissiveIntensity: 0.9, roughness: 0.3 }),
  trunk: new THREE.MeshStandardMaterial({ map: woodTex, color: 0x8a6a4a, roughness: 1 }),
  pine: new THREE.MeshStandardMaterial({ color: 0x2a5c30, roughness: 0.95, flatShading: true, envMapIntensity: 0.35 }),
  leaf: new THREE.MeshStandardMaterial({ color: 0x477c31, roughness: 0.95, flatShading: true, envMapIntensity: 0.35 }),
  rock: new THREE.MeshStandardMaterial({ map: stoneTex, color: 0xb8bcc0, roughness: 1, flatShading: true }),
};
const colliders = []; // {x,z,r}
const shadowed = m => { m.castShadow = true; m.receiveShadow = true; return m; };

/* ---------------- terrain + water ---------------- */
{
  const SIZE = 240, SEG = 210;
  const geo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position, colors = [];
  const cGrass = new THREE.Color(0x4e8438), cDry = new THREE.Color(0x93a04e), cDirt = new THREE.Color(0x8a6b48),
        cRock = new THREE.Color(0x7e8288), cSand = new THREE.Color(0xd9c28d), cSnow = new THREE.Color(0xf4f8fb), tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), h = terrainHeight(x, z);
    pos.setY(i, h);
    const slope = Math.abs(terrainHeight(x + 1.4, z) - h) + Math.abs(terrainHeight(x, z + 1.4) - h);
    tmp.copy(cGrass).lerp(cDry, clamp(fbm(x * 0.05 + 9, z * 0.05) * 0.5 + 0.5, 0, 1) * 0.7);
    if (h < 0.15) tmp.lerp(cSand, smooth(0.15, -0.5, h));
    if (slope > 0.85) tmp.lerp(cRock, smooth(0.85, 1.9, slope));
    if (h > 9) tmp.lerp(cSnow, smooth(9, 15, h));
    if (Math.hypot(x, z) < 15) tmp.lerp(cDirt, 0.35 * smooth(15, 6, Math.hypot(x, z)));
    colors.push(tmp.r, tmp.g, tmp.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const terrain = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: groundTex, vertexColors: true, roughness: 1 }));
  terrain.receiveShadow = true;
  scene.add(terrain);

  const water = new THREE.Mesh(
    new THREE.CircleGeometry(30, 48),
    new THREE.MeshPhysicalMaterial({ color: 0x256f9e, transparent: true, opacity: 0.82, roughness: 0.08, metalness: 0.05, bumpMap: (() => { const t = groundTex.clone(); t.repeat.set(14, 14); t.needsUpdate = true; return t; })(), bumpScale: 0.35, envMapIntensity: 1.1 })
  );
  water.rotation.x = -Math.PI / 2; water.position.set(42, WATER_Y, -36); water.receiveShadow = true;
  water.name = 'water'; scene.add(water);
}

/* ---------------- vegetation, rocks, grass (instanced) ---------------- */
function scatter(count, accept) {
  const out = [];
  for (let tries = 0; out.length < count && tries < count * 30; tries++) {
    const x = rr(-105, 105), z = rr(-105, 105), h = terrainHeight(x, z);
    if (accept(x, z, h)) out.push([x, h, z]);
  }
  return out;
}
{
  const dummy = new THREE.Object3D();
  const treeSpots = scatter(240, (x, z, h) => h > 0.3 && h < 8 && Math.hypot(x, z) > 21 && Math.hypot(x - 42, z + 36) > 17);
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.22, 0.38, 2.6, 7), MAT.trunk, treeSpots.length);
  const pineTiers = [0, 1, 2].map(i => new THREE.InstancedMesh(
    new THREE.ConeGeometry(2.05 - i * 0.55, 3.1, 9), MAT.pine, treeSpots.length));
  const canopies = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1.55, 1), MAT.leaf, treeSpots.length * 3);
  let pineCount = 0, leafCount = 0;
  treeSpots.forEach(([x, h, z], i) => {
    const s = rr(0.8, 1.55);
    dummy.position.set(x, h + 1.3 * s, z); dummy.scale.setScalar(s); dummy.rotation.set(0, rand() * 6.28, 0);
    dummy.updateMatrix(); trunks.setMatrixAt(i, dummy.matrix);
    if (rand() < 0.62) {
      pineTiers.forEach((tier, ti) => {
        dummy.position.set(x, h + (3.4 + ti * 1.55) * s, z);
        dummy.scale.setScalar(s); dummy.rotation.set(0, rand() * 6.28, 0);
        dummy.updateMatrix(); tier.setMatrixAt(pineCount, dummy.matrix);
      });
      pineCount++;
    } else {
      for (let k = 0; k < 3; k++) {
        dummy.position.set(x + (k ? rr(-1.1, 1.1) * s : 0), h + (4.15 + (k ? rr(-0.5, 0.55) : 0.35)) * s, z + (k ? rr(-1.1, 1.1) * s : 0));
        dummy.scale.set(s * rr(0.75, 1.05), s * rr(0.7, 0.95), s * rr(0.75, 1.05));
        dummy.rotation.set(rand(), rand() * 6.28, rand());
        dummy.updateMatrix(); canopies.setMatrixAt(leafCount++, dummy.matrix);
      }
    }
    if (Math.hypot(x, z) < 70) colliders.push({ x, z, r: 0.55 * s });
  });
  pineTiers.forEach(t => t.count = pineCount); canopies.count = leafCount;
  [trunks, ...pineTiers, canopies].forEach(m => { m.castShadow = true; m.receiveShadow = true; scene.add(m); });

  const rockSpots = scatter(130, (x, z, h) => h > -0.4 && Math.hypot(x, z) > 18);
  const rocks = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), MAT.rock, rockSpots.length);
  rockSpots.forEach(([x, h, z], i) => {
    const s = rr(0.35, 1.9);
    dummy.position.set(x, h + s * 0.35, z); dummy.scale.set(s, s * rr(0.55, 0.9), s);
    dummy.rotation.set(rand(), rand() * 6.28, rand()); dummy.updateMatrix(); rocks.setMatrixAt(i, dummy.matrix);
    if (s > 0.9) colliders.push({ x, z, r: s * 0.9 });
  });
  rocks.castShadow = rocks.receiveShadow = true; scene.add(rocks);

  const grassSpots = scatter(1400, (x, z, h) => h > 0.1 && h < 6 && Math.hypot(x, z) > 10);
  const grass = new THREE.InstancedMesh(
    new THREE.ConeGeometry(0.16, 0.62, 5),
    new THREE.MeshStandardMaterial({ color: 0x6fa344, roughness: 1, flatShading: true }), grassSpots.length);
  grassSpots.forEach(([x, h, z], i) => {
    dummy.position.set(x, h + 0.28, z); dummy.scale.setScalar(rr(0.7, 1.7));
    dummy.rotation.set(rr(-0.16, 0.16), rand() * 6.28, rr(-0.16, 0.16)); dummy.updateMatrix();
    grass.setMatrixAt(i, dummy.matrix);
  });
  scene.add(grass);

  const flowerSpots = scatter(260, (x, z, h) => h > 0.15 && h < 5 && Math.hypot(x, z) > 9);
  const flowers = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.11, 0),
    new THREE.MeshStandardMaterial({ roughness: 0.7, emissiveIntensity: 0.25 }), flowerSpots.length);
  const palette = [0xff6b9d, 0xffd166, 0xc39bff, 0xffffff, 0xff8c5a].map(c => new THREE.Color(c));
  flowerSpots.forEach(([x, h, z], i) => {
    dummy.position.set(x, h + 0.34, z); dummy.scale.setScalar(rr(0.8, 1.5)); dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix(); flowers.setMatrixAt(i, dummy.matrix);
    flowers.setColorAt(i, palette[(rand() * palette.length) | 0]);
  });
  scene.add(flowers);

  const bushSpots = scatter(170, (x, z, h) => h > 0.2 && h < 6.5 && Math.hypot(x, z) > 12);
  const bushes = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.75, 1),
    new THREE.MeshStandardMaterial({ color: 0x3f7031, roughness: 0.95, flatShading: true, envMapIntensity: 0.35 }), bushSpots.length);
  bushSpots.forEach(([x, h, z], i) => {
    dummy.position.set(x, h + 0.42, z); dummy.scale.set(rr(0.8, 1.7), rr(0.6, 1.05), rr(0.8, 1.7));
    dummy.rotation.set(0, rand() * 6.28, 0); dummy.updateMatrix(); bushes.setMatrixAt(i, dummy.matrix);
  });
  bushes.castShadow = bushes.receiveShadow = true; scene.add(bushes);

  const reedSpots = scatter(220, (x, z, h) => h > -0.9 && h < 0.35 && Math.hypot(x - 42, z + 36) < 24);
  const reeds = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.025, 0.05, 1.5, 5),
    new THREE.MeshStandardMaterial({ color: 0x5d8a45, roughness: 1 }), reedSpots.length);
  reedSpots.forEach(([x, h, z], i) => {
    dummy.position.set(x, Math.max(h, WATER_Y) + 0.62, z); dummy.scale.setScalar(rr(0.75, 1.45));
    dummy.rotation.set(rr(-0.14, 0.14), 0, rr(-0.14, 0.14)); dummy.updateMatrix(); reeds.setMatrixAt(i, dummy.matrix);
  });
  scene.add(reeds);
}

/* ---------------- village: houses, well, stalls, lanterns ---------------- */
function box(w, h, d, mat, x = 0, y = 0, z = 0) {
  const m = shadowed(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat));
  m.position.set(x, y, z); return m;
}
function prismRoof(w, h, d, mat) {
  // Triangular prism via extruded shape — proper pitched roof with overhang.
  const shape = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, h)]);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false });
  geo.translate(0, 0, -d / 2);
  return shadowed(new THREE.Mesh(geo, mat));
}
function house(x, z, rotY, scale = 1, roofColor = 0xffffff) {
  const g = new THREE.Group();
  const w = 5.2 * scale, h = 3.1 * scale, d = 4.4 * scale;
  g.add(box(w + 0.5, 0.7, d + 0.5, MAT.stone, 0, 0.35, 0));                 // stone foundation
  g.add(box(w, h, d, MAT.plaster, 0, 0.7 + h / 2, 0));                      // walls
  // timber framing
  for (const sx of [-1, 1]) for (const sz of [-1, 1])
    g.add(box(0.28, h, 0.28, MAT.darkWood, sx * (w / 2 - 0.1), 0.7 + h / 2, sz * (d / 2 - 0.1)));
  g.add(box(w + 0.1, 0.26, 0.2, MAT.darkWood, 0, 0.7 + h - 0.2, d / 2));
  g.add(box(w + 0.1, 0.26, 0.2, MAT.darkWood, 0, 0.95, d / 2));
  const roofMat = MAT.roof.clone(); roofMat.color.set(roofColor);
  const roof = prismRoof(w + 1.1, 2.1 * scale, d + 1.1, roofMat);
  roof.position.y = 0.7 + h; g.add(roof);
  g.add(box(0.55, 1.5, 0.55, MAT.stone, w * 0.28, 0.7 + h + 1.35 * scale, 0)); // chimney
  const door = box(1.05, 2.1, 0.14, MAT.darkWood, -w * 0.22, 1.75, d / 2 + 0.05); g.add(door);
  g.add(box(1.3, 0.18, 0.7, MAT.stone, -w * 0.22, 0.62, d / 2 + 0.4));      // step
  for (const wx of [w * 0.26, -w * 0.38]) {
    g.add(box(0.95, 1.05, 0.1, MAT.glass, wx, 2.35, d / 2 + 0.04));
    g.add(box(1.1, 0.12, 0.16, MAT.darkWood, wx, 2.92, d / 2 + 0.06));
    g.add(box(0.09, 1.05, 0.13, MAT.darkWood, wx, 2.35, d / 2 + 0.06));
  }
  g.add(box(0.95, 1.05, 0.1, MAT.glass, w / 2 + 0.04, 2.35, 0)).children;
  g.children[g.children.length - 1].rotation.y = Math.PI / 2;
  g.position.set(x, terrainHeight(x, z), z); g.rotation.y = rotY;
  scene.add(g);
  colliders.push({ x, z, r: Math.max(w, d) * 0.58 });
  return g;
}
house(-9, -8, 0.5, 1.05); house(9.5, -7, -0.45, 1, 0xd8e2ee); house(-11, 5, 1.25, 0.92, 0xf2d8b0);
house(11, 6, -1.2, 1.12); house(-4, -14, 0.12, 0.95, 0xe8c9c9); house(5, 13.5, Math.PI + 0.2, 1);
house(-24, -20, 0.8, 1, 0xd8e2ee); house(26, 18, -0.7, 0.95);

{ // well + market stalls + crates/barrels + lanterns + fences
  const well = new THREE.Group();
  const ring = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.15, 0.95, 12, 1, true), MAT.stone));
  ring.position.y = 0.48; well.add(ring);
  for (const sx of [-1, 1]) well.add(box(0.16, 2.2, 0.16, MAT.darkWood, sx * 1.0, 1.1, 0));
  const wr = prismRoof(2.7, 0.8, 1.7, MAT.roof); wr.position.y = 2.2; well.add(wr);
  well.position.set(0, terrainHeight(0, 2), 2); scene.add(well);
  colliders.push({ x: 0, z: 2, r: 1.35 });

  const stall = (x, z, rot, color) => {
    const g = new THREE.Group();
    g.add(box(2.6, 0.16, 1.5, MAT.wood, 0, 1.0, 0));
    for (const sx of [-1.15, 1.15]) for (const sz of [-0.6, 0.6]) g.add(box(0.13, 2.3, 0.13, MAT.darkWood, sx, 1.15, sz));
    const canopy = box(3.0, 0.1, 1.9, new THREE.MeshStandardMaterial({ color, roughness: 0.9 }), 0, 2.35, 0);
    canopy.rotation.z = 0.1; g.add(canopy);
    for (let i = 0; i < 6; i++) {
      const fruit = shadowed(new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8),
        new THREE.MeshStandardMaterial({ color: [0xe8452c, 0xf5a623, 0x7ac74f][i % 3], roughness: 0.55 })));
      fruit.position.set(-0.95 + (i % 3) * 0.85, 1.25, i < 3 ? -0.3 : 0.32); g.add(fruit);
    }
    g.position.set(x, terrainHeight(x, z), z); g.rotation.y = rot; scene.add(g);
    colliders.push({ x, z, r: 1.6 });
  };
  stall(-5.5, 7.5, 0.4, 0xc94f4f); stall(6, 9, -0.5, 0x4f7dc9);

  for (const [x, z] of [[-7, -3], [8, -2], [-3, 10], [13, 1], [-14, 1]]) {
    const crate = box(0.85, 0.85, 0.85, MAT.wood, x, terrainHeight(x, z) + 0.43, z);
    crate.rotation.y = rand() * 3; scene.add(crate); colliders.push({ x, z, r: 0.65 });
    const barrel = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.95, 12), MAT.darkWood));
    barrel.position.set(x + 1, terrainHeight(x + 1, z) + 0.48, z + 0.4); scene.add(barrel);
  }
  let lanternLights = 0;
  for (const [x, z] of [[-4, -4], [4.5, -4.5], [-6, 11], [7, 12], [0, -10]]) {
    const g = new THREE.Group();
    g.add(box(0.14, 2.7, 0.14, MAT.darkWood, 0, 1.35, 0));
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.5, 0.42), MAT.glass);
    lamp.position.y = 2.85; g.add(lamp);
    const cap = prismRoof(0.75, 0.35, 0.75, MAT.roof); cap.position.y = 3.1; g.add(cap);
    if (lanternLights++ < 3) { const p = new THREE.PointLight(0xffb45e, 12, 13, 1.8); p.position.y = 2.85; g.add(p); }
    g.position.set(x, terrainHeight(x, z), z); scene.add(g);
    colliders.push({ x, z, r: 0.3 });
  }
  // ruined stone circle on the hill — quest landmark
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2, x = -38 + Math.cos(a) * 6, z = 30 + Math.sin(a) * 6;
    const stone = box(1.1, rr(2.2, 3.6), 0.8, MAT.stone, x, terrainHeight(x, z) + 1.1, z);
    stone.rotation.set(rr(-0.08, 0.08), -a, rr(-0.08, 0.08)); scene.add(stone);
    colliders.push({ x, z, r: 0.85 });
  }
}

/* distant mountain ring */
{
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x6d7683, roughness: 1, flatShading: true });
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xf2f7fc, roughness: 0.65, flatShading: true });
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2 + rr(-0.08, 0.08), d = rr(138, 175), hgt = rr(30, 58), rad = rr(20, 34);
    const mtn = new THREE.Mesh(new THREE.ConeGeometry(rad, hgt, 7), rockMat);
    mtn.position.set(Math.cos(a) * d, hgt / 2 - 4, Math.sin(a) * d);
    mtn.rotation.y = rand() * 6.28; scene.add(mtn);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(rad * 0.38, hgt * 0.36, 7), snowMat);
    cap.position.set(mtn.position.x, hgt - 4 - hgt * 0.18, mtn.position.z);
    cap.rotation.y = mtn.rotation.y; scene.add(cap);
  }
}

/* clouds + drifting pollen */
const clouds = [];
{
  const tex = canvasTexture(g => {
    g.clearRect(0, 0, 256, 256);
    for (let i = 0; i < 26; i++) {
      const x = 55 + rand() * 146, y = 100 + rand() * 55, r = rr(22, 52);
      const grad = g.createRadialGradient(x, y, 0, x, y, r);
      grad.addColorStop(0, 'rgba(255,255,255,.55)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grad; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
  });
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  for (let i = 0; i < 26; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: rr(0.5, 0.9), depthWrite: false, fog: false }));
    s.position.set(rr(-220, 220), rr(52, 86), rr(-220, 220));
    s.scale.set(rr(48, 95), rr(16, 28), 1); scene.add(s); clouds.push(s);
  }
  const n = 420, p = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { p[i * 3] = rr(-70, 70); p[i * 3 + 1] = rr(0.4, 7); p[i * 3 + 2] = rr(-70, 70); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const pollen = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xfff2b0, size: 0.09, transparent: true, opacity: 0.75 }));
  pollen.name = 'pollen'; scene.add(pollen);
}

/* ---------------- characters ---------------- */
function nameTag(text, color = '#ffffff') {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128;
  const g = c.getContext('2d');
  g.font = '800 58px system-ui'; g.textAlign = 'center';
  g.shadowColor = 'rgba(0,0,0,.85)'; g.shadowBlur = 10;
  g.fillStyle = color; g.fillText(text, 256, 78);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false }));
  s.scale.set(2.4, 0.6, 1); s.position.y = 2.85; return s;
}
function wing(side) {
  const g = new THREE.Group();
  const featherMat = new THREE.MeshStandardMaterial({ color: 0xf3e9ff, emissive: 0x8a6bff, emissiveIntensity: 0.18, roughness: 0.6, side: THREE.DoubleSide });
  for (let i = 0; i < 7; i++) {
    const len = 1.55 - i * 0.13;
    const shape = new THREE.Shape();
    shape.moveTo(0, 0); shape.quadraticCurveTo(len * 0.55, 0.24, len, 0.02); shape.quadraticCurveTo(len * 0.5, -0.2, 0, 0);
    const f = new THREE.Mesh(new THREE.ShapeGeometry(shape, 8), featherMat);
    f.rotation.z = 0.62 - i * 0.17; f.position.set(0, -i * 0.055, -i * 0.035);
    f.castShadow = true; g.add(f);
  }
  g.scale.x = side; g.position.set(side * 0.24, 1.62, -0.24);
  g.rotation.set(0.15, side * 0.5, side * 0.25);
  return g;
}
function humanoid({ skin = 0xe8b48c, tunic = 0x3f6fb5, pants = 0x4a3b2c, hair = 0x3a2618, cloak = null, wings = false, staff = false }) {
  const g = new THREE.Group();
  const m = c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.82 });
  const torso = shadowed(new THREE.Mesh(new THREE.CapsuleGeometry(0.34, 0.55, 6, 14), m(tunic)));
  torso.position.y = 1.28; torso.scale.z = 0.78; g.add(torso);
  const belt = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.38, 0.16, 14), m(0x5a3d22)));
  belt.position.y = 0.98; belt.scale.z = 0.8; g.add(belt);
  const head = shadowed(new THREE.Mesh(new THREE.SphereGeometry(0.27, 20, 16), m(skin)));
  head.position.y = 2.02; g.add(head);
  const hairMesh = shadowed(new THREE.Mesh(new THREE.SphereGeometry(0.285, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), m(hair)));
  hairMesh.position.set(0, 2.06, -0.02); g.add(hairMesh);
  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), m(0x1a1a22));
    eye.position.set(sx * 0.1, 2.05, 0.245); g.add(eye);
  }
  const limb = (mat, r, len) => {
    const pivot = new THREE.Group();
    const mesh = shadowed(new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 5, 10), mat));
    mesh.position.y = -(len / 2 + r * 0.5); pivot.add(mesh); return pivot;
  };
  const armL = limb(m(tunic), 0.115, 0.52), armR = limb(m(tunic), 0.115, 0.52);
  armL.position.set(-0.44, 1.62, 0); armR.position.set(0.44, 1.62, 0);
  for (const arm of [armL, armR]) {
    const hand = shadowed(new THREE.Mesh(new THREE.SphereGeometry(0.105, 10, 8), m(skin)));
    hand.position.y = -0.72; arm.add(hand); g.add(arm);
  }
  const legL = limb(m(pants), 0.14, 0.55), legR = limb(m(pants), 0.14, 0.55);
  legL.position.set(-0.18, 0.92, 0); legR.position.set(0.18, 0.92, 0);
  for (const leg of [legL, legR]) {
    const boot = box(0.2, 0.14, 0.34, m(0x3d2a1a), 0, -0.86, 0.06); leg.add(boot); g.add(leg);
  }
  if (staff) {
    const plate = shadowed(new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 0.42, 6, 14),
      new THREE.MeshStandardMaterial({ color: 0xb9c4d4, roughness: 0.32, metalness: 0.85, envMapIntensity: 1.1 })));
    plate.position.set(0, 1.34, 0.1); plate.scale.set(1.02, 1, 0.62); g.add(plate);
    const scarf = shadowed(new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.09, 10, 20), m(0xc94f6d)));
    scarf.position.y = 1.78; scarf.rotation.x = Math.PI / 2.25; g.add(scarf);
    const rod = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 1.9, 8), MAT.darkWood));
    rod.position.set(0, -0.55, 0.12); rod.rotation.x = 0.12; armR.add(rod);
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0),
      new THREE.MeshPhysicalMaterial({ color: 0x9a6bff, emissive: 0x7b4dff, emissiveIntensity: 1.5, roughness: 0.15 }));
    gem.position.set(0, 0.48, 0.24); armR.add(gem);
    const gemLight = new THREE.PointLight(0x9a6bff, 3.5, 5, 1.8); gemLight.position.copy(gem.position); armR.add(gemLight);
  }
  let wingL = null, wingR = null;
  if (cloak !== null) {
    const c = shadowed(new THREE.Mesh(new THREE.ConeGeometry(0.52, 1.5, 14, 1, true),
      new THREE.MeshStandardMaterial({ color: cloak, roughness: 0.9, side: THREE.DoubleSide })));
    c.position.set(0, 1.05, -0.2); c.rotation.x = 0.16; g.add(c);
  }
  if (wings) { wingL = wing(-1); wingR = wing(1); g.add(wingL, wingR); }
  return { group: g, armL, armR, legL, legR, head, wingL, wingR };
}

const player = humanoid({ tunic: 0x37598f, pants: 0x2f3542, hair: 0x20140c, cloak: 0x5b3a8e, wings: true, staff: true });
player.group.add(nameTag('LazyDanger', '#ffe9a8'));
player.group.position.set(0, terrainHeight(0, 8), 8);
scene.add(player.group);

/* Main character: the user-provided Mythical Warrior GLB, used exactly as
   authored (same mesh, same PBR colours — nothing recoloured or reshaped).
   It is an unrigged A-pose mesh, so locomotion is sold with body lean, bob
   and sway on the wrapper; a rigged/Mixamo version would enable real
   walk/run cycles. The procedural hero stays as an instant fallback until
   the model loads (and if it ever fails). The .glb is also shipped as
   base64 text because the GitHub connector cannot upload binary files. */
let warrior = null;
{
  const applyWarrior = gltf => {
    warrior = new THREE.Group();
    const model = gltf.scene;
    model.scale.setScalar(1.04); // 1.95 m authored height, feet at y=0, +Z front
    model.traverse(o => {
      if (o.isMesh) {
        o.castShadow = true; o.receiveShadow = true;
        if (o.material) o.material.envMapIntensity = 0.75;
      }
    });
    warrior.add(model);
    for (const child of [...player.group.children])
      if (!child.isSprite) child.visible = false; // keep only the LazyDanger name tag
    player.group.add(warrior);
    toast('⚔️ Mythical Warrior ready, LazyDanger!', 2600);
  };
  const loader = new GLTFLoader();
  Promise.all(Array.from({length: 21}, (_, k) => k + 1).map(i =>
      fetch(`assets/models/warrior.part${i}.txt`).then(r => {
        if (!r.ok) throw new Error('missing warrior part ' + i); return r.text();
      })))
    .then(parts => parts.join(''))
    .then(b64 => {
      const bin = atob(b64.trim());
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      loader.parse(bytes.buffer, '', applyWarrior,
        () => loader.load('assets/models/Mythical_Warrior_Web.glb', applyWarrior));
    })
    .catch(() => loader.load('assets/models/Mythical_Warrior_Web.glb', applyWarrior,
      undefined, () => console.warn('Warrior model not found; using procedural hero.')));
}

/* ---------------- NPCs + dialogue ---------------- */
const npcs = [
  { name: 'Mira the Herbalist', pos: [-4.2, 6.2], colors: { tunic: 0x4d8a4a, hair: 0x6b3a1e, skin: 0xf0c09a },
    lines: ['Oh! LazyDanger, your wings are glowing again. The vale notices you.',
            'Six elemental crystals have woken around the vale. Shatter them with 1–6 and a click — each element answers differently.',
            'Nature heals your stamina, by the way. Try casting it when you are winded.'] },
  { name: 'Bram the Blacksmith', pos: [7.6, -3.4], colors: { tunic: 0x7a4a2c, hair: 0x222222, skin: 0xc98a5e },
    lines: ['Mind the slimes past the fences. They bounce, they bite, they ruin good boots.',
            'Sprint with Shift, jump with Space. A moving target is a living target.',
            'Bring me crystal shards someday and I will forge you something worthy of those wings.'] },
  { name: 'Elder Sova', pos: [1.8, -9.5], colors: { tunic: 0x6b5a8e, hair: 0xd9d9d9, skin: 0xe8b48c },
    lines: ['The stone circle on the western hill remembers older magic than mine.',
            'Water rests by the lake, Earth sleeps in the rocks, Wind never rests at all.',
            'When all six crystals fall, return to me. The vale will sing again.'] },
].map(def => {
  const body = humanoid(def.colors);
  body.group.add(nameTag(def.name, '#cfe8ff'));
  body.group.position.set(def.pos[0], terrainHeight(def.pos[0], def.pos[1]), def.pos[1]);
  scene.add(body.group);
  return { ...def, ...body, home: new THREE.Vector2(def.pos[0], def.pos[1]), phase: rand() * 9, line: 0 };
});

/* ---------------- elements, crystals, slimes ---------------- */
const ELEMENTS = [
  { name: 'Nature', icon: '🌿', color: 0x53d769, freq: 523 },
  { name: 'Water', icon: '💧', color: 0x35a7ff, freq: 440 },
  { name: 'Fire', icon: '🔥', color: 0xff6a2a, freq: 330 },
  { name: 'Ice', icon: '❄️', color: 0x9fe8ff, freq: 784 },
  { name: 'Wind', icon: '🌪️', color: 0xd8f7e8, freq: 659 },
  { name: 'Earth', icon: '🪨', color: 0xc98a4b, freq: 196 },
];
const crystals = ELEMENTS.map((el, i) => {
  const spots = [[-38, 30], [42, -24], [30, 34], [-30, -34], [58, 8], [-56, -8]];
  const [x, z] = spots[i];
  const y = Math.max(terrainHeight(x, z), WATER_Y) + 2.1;
  const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.95, 0),
    new THREE.MeshPhysicalMaterial({ color: el.color, emissive: el.color, emissiveIntensity: 0.75, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.94 }));
  mesh.position.set(x, y, z); mesh.castShadow = true; scene.add(mesh);
  const light = new THREE.PointLight(el.color, 16, 15, 1.8); light.position.copy(mesh.position); scene.add(light);
  const base = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1.15, 1.1, 8), MAT.stone));
  base.position.set(x, y - 1.65, z); scene.add(base);
  colliders.push({ x, z, r: 1.1 });
  return { mesh, light, element: el, hp: 3, alive: true, baseY: y, phase: rand() * 9 };
});

const slimes = [];
function spawnSlime() {
  const a = rand() * Math.PI * 2, d = rr(24, 52);
  const x = Math.cos(a) * d, z = Math.sin(a) * d;
  const color = [0x69d66f, 0x5ec8e6, 0xe6a35e][(rand() * 3) | 0];
  const mesh = shadowed(new THREE.Mesh(new THREE.SphereGeometry(0.62, 18, 14),
    new THREE.MeshPhysicalMaterial({ color, roughness: 0.25, transparent: true, opacity: 0.88, emissive: color, emissiveIntensity: 0.12 })));
  mesh.scale.y = 0.78;
  const g = new THREE.Group(); g.add(mesh);
  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), new THREE.MeshStandardMaterial({ color: 0x14202a }));
    eye.position.set(sx * 0.22, 0.18, 0.52); g.add(eye);
  }
  g.position.set(x, terrainHeight(x, z) + 0.5, z); scene.add(g);
  slimes.push({ group: g, mesh, hp: 2, phase: rand() * 9, hop: rand(), dir: rand() * 6.28 });
}
for (let i = 0; i < 8; i++) spawnSlime();

/* ---------------- audio (synthesised, no files needed) ---------------- */
const AudioSys = {
  ctx: null, gains: {},
  init() {
    if (this.ctx) return;
    const ctx = this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    for (const k of ['master', 'music', 'sfx', 'voice']) {
      this.gains[k] = ctx.createGain();
      this.gains[k].connect(k === 'master' ? ctx.destination : this.gains.master);
    }
    this.applyVolumes();
    // wind ambience: looped filtered noise
    const len = ctx.sampleRate * 3, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.03 * w) / 1.03; d[i] = last * 3.2; }
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const filt = ctx.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.value = 480;
    const g = ctx.createGain(); g.gain.value = 0.16;
    src.connect(filt).connect(g).connect(this.gains.sfx); src.start();
    const lfo = ctx.createOscillator(), lfoG = ctx.createGain();
    lfo.frequency.value = 0.07; lfoG.gain.value = 0.07; lfo.connect(lfoG).connect(g.gain); lfo.start();
    this.musicLoop();
  },
  applyVolumes() {
    if (!this.ctx) return;
    const v = id => parseFloat(document.getElementById(id).value);
    const muted = document.getElementById('mute').checked;
    this.gains.master.gain.value = muted ? 0 : v('volMaster');
    this.gains.music.gain.value = v('volMusic');
    this.gains.sfx.gain.value = v('volSfx');
    this.gains.voice.gain.value = v('volVoice');
  },
  tone(freq, dur, type = 'sine', vol = 0.2, bus = 'sfx', slideTo = null) {
    if (!this.ctx) return;
    const ctx = this.ctx, o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime;
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.gains[bus]); o.start(t); o.stop(t + dur + 0.05);
  },
  musicLoop() {
    // Gentle exploration pad: Am – F – C – G, crossfading chord tones.
    const chords = [[220, 261.6, 329.6], [174.6, 220, 261.6], [261.6, 329.6, 392], [196, 246.9, 293.7]];
    let step = 0;
    const play = () => {
      if (!this.ctx) return;
      chords[step++ % chords.length].forEach(f => this.tone(f, 4.6, 'triangle', 0.045, 'music'));
      this.tone(chords[(step - 1) % chords.length][0] / 2, 4.6, 'sine', 0.05, 'music');
      this._musicTimer = setTimeout(play, 4200);
    };
    play();
  },
  cast(el) { this.tone(el.freq, 0.35, 'sawtooth', 0.07, 'sfx', el.freq * 1.9); this.tone(el.freq * 2, 0.25, 'sine', 0.1, 'sfx'); },
  hit() { this.tone(160, 0.18, 'square', 0.12, 'sfx', 70); },
  shatter() { [880, 1174, 1568].forEach((f, i) => setTimeout(() => this.tone(f, 0.5, 'sine', 0.14, 'sfx'), i * 70)); },
  step(surface) { this.tone(surface === 'stone' ? 240 : 110, 0.07, 'triangle', 0.045, 'sfx', 60); },
  voice() { this.tone(rr(300, 420), 0.16, 'triangle', 0.12, 'voice', rr(240, 320)); },
};

/* ---------------- game state + HUD ---------------- */
const state = {
  started: false, hp: 100, maxHp: 100, stamina: 100, xp: 0, level: 1,
  element: 2, crystalsLeft: 6, slimesDefeated: 0, castCooldown: 0, hurtCooldown: 0,
  posture: 0, // 0 stand, 1 crouch, 2 prone
  yaw: Math.PI, pitch: 0.32, dist: 10.5, velY: 0, grounded: true, walkPhase: 0, stepTimer: 0,
};
const $ = id => document.getElementById(id);
const hotbar = $('hotbar');
ELEMENTS.forEach((el, i) => {
  const d = document.createElement('div');
  d.className = 'slot'; d.title = `${el.name} (${i + 1})`;
  d.innerHTML = `<b>${el.icon}</b>${el.name}<small>${i + 1}</small>`;
  d.style.boxShadow = `inset 0 -4px 0 #${el.color.toString(16).padStart(6, '0')}`;
  d.onclick = () => selectElement(i);
  hotbar.appendChild(d);
});
function selectElement(i) {
  state.element = i;
  [...hotbar.children].forEach((c, j) => c.classList.toggle('sel', j === i));
}
selectElement(state.element);
let toastTimer;
function toast(msg, ms = 3200) {
  const t = $('toast'); t.textContent = msg; t.style.display = 'block';
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.style.display = 'none', ms);
}
function updateHUD() {
  const set = (id, v, max, label) => {
    const bar = $(id); bar.querySelector('i').style.width = `${clamp(v / max * 100, 0, 100)}%`;
    bar.querySelector('span').textContent = label;
  };
  set('hp', state.hp, state.maxHp, `HP ${Math.ceil(state.hp)} / ${state.maxHp}`);
  set('st', state.stamina, 100, `Stamina ${Math.floor(state.stamina)}`);
  set('xp', state.xp % 100, 100, `XP ${state.xp % 100} / 100`);
  $('level').textContent = state.level;
  $('questCount').textContent = state.crystalsLeft;
  $('slimeCount').textContent = state.slimesDefeated;
}
function gainXP(n) {
  state.xp += n;
  const newLevel = 1 + Math.floor(state.xp / 100);
  if (newLevel > state.level) {
    state.level = newLevel; state.maxHp += 10; state.hp = state.maxHp;
    toast(`⭐ Level ${state.level}! Max HP increased.`);
    AudioSys.shatter();
  }
  updateHUD();
}
updateHUD();

/* ---------------- posture (stand / crouch / prone) ---------------- */
function setPosture(n) {
  state.posture = state.posture === n ? 0 : n;
  $('btnCrouch')?.classList.toggle('on', state.posture === 1);
  $('btnProne')?.classList.toggle('on', state.posture === 2);
}

/* ---------------- input ---------------- */
const keys = {};
let dragging = false, dragMoved = 0, lastPX = 0, lastPY = 0;
addEventListener('keydown', e => {
  keys[e.code] = true;
  if (e.code.startsWith('Digit')) { const n = +e.code.slice(5); if (n >= 1 && n <= 6) selectElement(n - 1); }
  if (e.code === 'KeyF') cast();
  if (e.code === 'KeyE') interact();
  if (e.code === 'KeyC') setPosture(1);
  if (e.code === 'KeyX') setPosture(2);
  if (e.code === 'KeyM') { const m = $('mute'); m.checked = !m.checked; AudioSys.applyVolumes(); toast(m.checked ? '🔇 Muted' : '🔊 Sound on', 1400); }
  if (e.code === 'Escape') closeDialogue();
  if (e.code === 'Space') e.preventDefault();
});
addEventListener('keyup', e => keys[e.code] = false);
renderer.domElement.addEventListener('pointerdown', e => { dragging = true; dragMoved = 0; lastPX = e.clientX; lastPY = e.clientY; });
addEventListener('pointerup', e => {
  if (dragging && dragMoved < 6 && state.started && e.target === renderer.domElement) cast();
  dragging = false;
});
addEventListener('pointermove', e => {
  if (!dragging) return;
  const dx = e.clientX - lastPX, dy = e.clientY - lastPY;
  lastPX = e.clientX; lastPY = e.clientY; dragMoved += Math.abs(dx) + Math.abs(dy);
  const sens = parseFloat($('sensitivity')?.value || 1);
  state.yaw -= dx * 0.0052 * sens;
  state.pitch = clamp(state.pitch + dy * 0.004 * sens, -0.12, 1.15);
});
addEventListener('wheel', e => state.dist = clamp(state.dist + Math.sign(e.deltaY) * 1.1, 5, 17));
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  composer.setSize(innerWidth, innerHeight);
});

/* ---------------- touch controls (mobile / tablet) ----------------
   Shown only on coarse-pointer (touch) devices, or after the first touch
   on hybrid devices. PC/laptop with mouse+keyboard never sees them. */
const touch = { x: 0, y: 0, active: false, sprint: false, jump: false };
{
  const coarse = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0 && innerWidth < 1024;
  if (coarse) document.body.classList.add('touch');
  addEventListener('touchstart', () => document.body.classList.add('touch'), { once: true, passive: true });
  if (coarse) {
    document.querySelector('#start .keys').textContent =
      'Landscape: left joystick to move · Drag to look · ATTACK / JUMP / CROUCH / PRONE buttons · Tap an element below';
    $('loadMsg').textContent = 'World ready — sound starts when you enter. Best in landscape 📱';
  }
  const base = $('joyBase'), knob = $('joyKnob');
  let joyId = null;
  const setKnob = (dx, dy) => knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
  const joyMove = e => {
    const r = base.getBoundingClientRect();
    let dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
    const len = Math.hypot(dx, dy), max = r.width / 2 - 8;
    if (len > max) { dx *= max / len; dy *= max / len; }
    setKnob(dx, dy);
    const curve = v => Math.sign(v) * Math.pow(Math.abs(v), 1.35);
    touch.x = curve(dx / max); touch.y = curve(dy / max);
    touch.active = Math.hypot(touch.x, touch.y) > 0.14;
  };
  base.addEventListener('pointerdown', e => { joyId = e.pointerId; base.setPointerCapture(joyId); joyMove(e); e.preventDefault(); });
  base.addEventListener('pointermove', e => { if (e.pointerId === joyId) joyMove(e); });
  const joyEnd = e => {
    if (e.pointerId !== joyId) return;
    joyId = null; touch.x = touch.y = 0; touch.active = false; setKnob(0, 0);
  };
  base.addEventListener('pointerup', joyEnd);
  base.addEventListener('pointercancel', joyEnd);

  const bindBtn = (id, fn) => $(id).addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); fn(e); });
  bindBtn('btnCast', () => cast());
  bindBtn('btnJump', () => touch.jump = true);
  bindBtn('btnTalk', () => interact());
  bindBtn('btnCrouch', () => setPosture(1));
  bindBtn('btnProne', () => setPosture(2));
  $('playPortrait').addEventListener('click', () => document.body.classList.remove('playing'));
  bindBtn('btnSprint', () => { touch.sprint = !touch.sprint; $('btnSprint').classList.toggle('on', touch.sprint); });
  $('prompt').addEventListener('click', () => interact());

  // Pinch to zoom (two fingers on the game view).
  const pointers = new Map(); let pinchDist = 0;
  renderer.domElement.addEventListener('pointerdown', e => pointers.set(e.pointerId, [e.clientX, e.clientY]));
  renderer.domElement.addEventListener('pointermove', e => {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (pinchDist) state.dist = clamp(state.dist - (d - pinchDist) * 0.03, 5, 17);
      pinchDist = d; dragMoved = 999; // a pinch is not a tap-to-cast
    }
  });
  const clearPointer = e => { pointers.delete(e.pointerId); if (pointers.size < 2) pinchDist = 0; };
  renderer.domElement.addEventListener('pointerup', clearPointer);
  renderer.domElement.addEventListener('pointercancel', clearPointer);
}

/* ---------------- gamepad (Xbox / PlayStation / generic) ----------------
   Left stick move · right stick camera · A jump · B crouch · Y prone ·
   X talk · RT attack · LB/RB switch element. */
const pad = { x: 0, y: 0, active: false, prev: [] };
addEventListener('gamepadconnected', e => toast(`🎮 Gamepad connected: ${e.gamepad.id.slice(0, 42)}`, 3200));
addEventListener('gamepaddisconnected', () => { pad.active = false; toast('🎮 Gamepad disconnected', 1800); });
function pollGamepad(dt) {
  const gp = navigator.getGamepads?.() && [...navigator.getGamepads()].find(g => g && g.connected);
  pad.active = false;
  if (!gp || !state.started) return;
  const dz = v => Math.abs(v) < 0.18 ? 0 : v;
  pad.x = dz(gp.axes[0] || 0); pad.y = dz(gp.axes[1] || 0);
  pad.active = Math.hypot(pad.x, pad.y) > 0.18;
  const sens = parseFloat($('sensitivity')?.value || 1);
  state.yaw -= dz(gp.axes[2] || 0) * dt * 2.4 * sens;
  state.pitch = clamp(state.pitch + dz(gp.axes[3] || 0) * dt * 1.7 * sens, -0.12, 1.15);
  const pressed = i => !!gp.buttons[i]?.pressed;
  const tapped = i => pressed(i) && !pad.prev[i];
  if (tapped(0)) touch.jump = true;              // A / Cross
  if (tapped(1)) setPosture(1);                  // B / Circle
  if (tapped(3)) setPosture(2);                  // Y / Triangle
  if (tapped(2)) interact();                     // X / Square
  if (pressed(7) && !pad.prev[7]) cast();        // RT / R2
  if (tapped(4)) selectElement((state.element + 5) % 6); // LB
  if (tapped(5)) selectElement((state.element + 1) % 6); // RB
  touch.sprint = touch.sprint && !pressed(10);   // L3 click clears run toggle
  if (tapped(10)) touch.sprint = !touch.sprint;
  pad.prev = gp.buttons.map(b => b.pressed);
}

/* ---------------- casting + particles ---------------- */
const projectiles = [], bursts = [];
let castAnim = 0;
function cast() {
  if (!state.started || state.castCooldown > 0 || dialogueOpen) return;
  const el = ELEMENTS[state.element];
  if (state.stamina < 12) { toast('💨 Not enough stamina!', 1200); return; }
  state.stamina -= 12; state.castCooldown = 0.38; castAnim = 1;
  if (el.name === 'Nature') state.stamina = Math.min(100, state.stamina + 26);
  AudioSys.cast(el);
  const dir = new THREE.Vector3();
  camera.getWorldDirection(dir);
  const start = player.group.position.clone().add(new THREE.Vector3(0, 1.7, 0)).addScaledVector(dir, 0.8);
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.21, 14, 12),
    new THREE.MeshStandardMaterial({ color: el.color, emissive: el.color, emissiveIntensity: 2.2 }));
  mesh.position.copy(start); scene.add(mesh);
  const light = new THREE.PointLight(el.color, 9, 8, 1.8); light.position.copy(start); scene.add(light);
  projectiles.push({ mesh, light, vel: dir.multiplyScalar(30), element: el, life: 2.4 });
  updateHUD();
}
function burst(pos, color, n = 26, speed = 4.5) {
  const p = new Float32Array(n * 3), v = [];
  for (let i = 0; i < n; i++) {
    p.set([pos.x, pos.y, pos.z], i * 3);
    const a = rand() * 6.28, up = rr(-0.4, 1);
    v.push(new THREE.Vector3(Math.cos(a) * rr(0.3, 1), up, Math.sin(a) * rr(0.3, 1)).multiplyScalar(speed * rr(0.4, 1)));
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const points = new THREE.Points(geo, new THREE.PointsMaterial({ color, size: 0.16, transparent: true, opacity: 1 }));
  scene.add(points); bursts.push({ points, v, life: 0.85 });
}
function damageCrystal(c, el) {
  const strong = c.element === el;
  c.hp -= strong ? 2 : 1;
  burst(c.mesh.position, el.color, strong ? 40 : 22, 5.5);
  AudioSys.hit();
  if (c.hp <= 0 && c.alive) {
    c.alive = false; scene.remove(c.mesh, c.light);
    state.crystalsLeft--; gainXP(45); AudioSys.shatter();
    toast(state.crystalsLeft === 0
      ? '🏆 All six crystals shattered! Return to Elder Sova in the village.'
      : `💎 ${c.element.name} crystal shattered! ${state.crystalsLeft} remaining.`, 4200);
  } else if (strong) toast(`✨ ${el.name} is super effective against this crystal!`, 1600);
  updateHUD();
}

/* ---------------- dialogue ---------------- */
let dialogueOpen = false, activeNpc = null;
function nearestNpc() {
  let best = null, bestD = 3.4;
  for (const npc of npcs) {
    const d = npc.group.position.distanceTo(player.group.position);
    if (d < bestD) { best = npc; bestD = d; }
  }
  return best;
}
function interact() {
  if (!state.started) return;
  if (dialogueOpen && activeNpc) {
    activeNpc.line++;
    if (activeNpc.line >= activeNpc.lines.length) { closeDialogue(); return; }
    showLine(); return;
  }
  const npc = nearestNpc();
  if (!npc) return;
  activeNpc = npc; npc.line = 0; dialogueOpen = true;
  if (npc.name === 'Elder Sova' && state.crystalsLeft === 0 && !npc.rewarded) {
    npc.rewarded = true; gainXP(100);
    npc.lines = ['You did it, LazyDanger. The vale sings again — can you hear it?',
                 'Take this blessing: your wings will carry you further than any road.'];
  }
  showLine();
}
function showLine() {
  $('dlgName').textContent = activeNpc.name;
  $('dlgText').textContent = activeNpc.lines[activeNpc.line];
  $('dialogue').style.display = 'block'; $('prompt').style.display = 'none';
  AudioSys.voice();
}
function closeDialogue() {
  dialogueOpen = false; activeNpc = null; $('dialogue').style.display = 'none';
}

/* ---------------- settings / start ---------------- */
$('settingsBtn').onclick = () => {
  const s = $('settings'); s.style.display = s.style.display === 'block' ? 'none' : 'block';
};
for (const id of ['volMaster', 'volMusic', 'volSfx', 'volVoice', 'mute'])
  $(id).addEventListener('input', () => AudioSys.applyVolumes());
function applyQuality(q) {
  renderer.setPixelRatio(Math.min(devicePixelRatio, q === 'low' ? 1 : q === 'medium' ? 1.75 : 2));
  composer.setPixelRatio(Math.min(devicePixelRatio, q === 'low' ? 1 : q === 'medium' ? 1.75 : 2));
  useBloom = q !== 'low';
  const size = q === 'low' ? 1024 : q === 'medium' ? 2048 : 4096;
  if (sun.shadow.mapSize.x !== size) {
    sun.shadow.mapSize.set(size, size);
    if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
  }
}
$('quality').addEventListener('change', e => {
  if (e.target.value !== 'auto') applyQuality(e.target.value);
  toast(`Quality: ${e.target.value}`, 1400);
});
$('play').onclick = () => {
  state.started = true;
  $('start').style.display = 'none';
  document.body.classList.add('playing');
  if (document.body.classList.contains('touch')) {
    // PUBG-style landscape: fullscreen + orientation lock where allowed.
    document.documentElement.requestFullscreen?.()
      .then(() => screen.orientation?.lock?.('landscape'))
      .catch(() => { /* rotate hint covers browsers that refuse */ });
  }
  AudioSys.init();
  toast('🌿 Welcome to the Vale, LazyDanger! Talk to Mira nearby (E).', 4500);
};
$('loadMsg').textContent = 'World ready — sound starts when you enter.';

/* Optional licensed GLB models (assets/manifest.json, "enabled": true). */
fetch('assets/manifest.json').then(r => r.ok ? r.json() : null).then(manifest => {
  if (!manifest) return;
  const loader = new GLTFLoader();
  for (const entry of manifest.assets || []) {
    if (!entry.enabled) continue;
    loader.load(entry.path, gltf => {
      const obj = gltf.scene;
      obj.position.set(...(entry.position || [0, 0, 0]));
      obj.scale.setScalar(entry.scale || 1);
      obj.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      scene.add(obj);
    }, undefined, err => console.warn('Optional asset failed to load:', entry.path, err));
  }
}).catch(() => { /* manifest is optional; procedural world is the fallback */ });

/* ---------------- minimap ---------------- */
const mm = $('minimap').getContext('2d');
function drawMinimap() {
  const S = 168, toMap = v => (v / 230 + 0.5) * S;
  mm.fillStyle = '#2c4a2e'; mm.fillRect(0, 0, S, S);
  mm.fillStyle = '#2e7fb8'; mm.beginPath(); mm.arc(toMap(42), toMap(-36), 17, 0, 7); mm.fill();
  mm.fillStyle = '#c9b18a'; mm.beginPath(); mm.arc(toMap(0), toMap(0), 13, 0, 7); mm.fill();
  for (const c of crystals) if (c.alive) {
    mm.fillStyle = '#' + c.element.color.toString(16).padStart(6, '0');
    mm.beginPath(); mm.arc(toMap(c.mesh.position.x), toMap(c.mesh.position.z), 4, 0, 7); mm.fill();
  }
  mm.fillStyle = '#cfe8ff';
  for (const npc of npcs) { mm.beginPath(); mm.arc(toMap(npc.group.position.x), toMap(npc.group.position.z), 3, 0, 7); mm.fill(); }
  const px = toMap(player.group.position.x), pz = toMap(player.group.position.z);
  mm.save(); mm.translate(px, pz); mm.rotate(Math.atan2(Math.sin(state.yaw), Math.cos(state.yaw)) + Math.PI);
  mm.fillStyle = '#ffe9a8'; mm.beginPath(); mm.moveTo(0, -7); mm.lineTo(5, 6); mm.lineTo(-5, 6); mm.closePath(); mm.fill();
  mm.restore();
}

/* ---------------- main loop ---------------- */
const clock = new THREE.Clock();
let elapsed = 0, minimapTimer = 0, fpsFrames = 0, fpsTime = 0, autoTier = 'medium';
applyQuality(matchMedia('(pointer: coarse)').matches ? 'medium' : 'high');
const fwd = new THREE.Vector3(), right = new THREE.Vector3(), move = new THREE.Vector3();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  elapsed += dt;
  const pos = player.group.position;

  /* --- player movement (camera-relative) --- */
  let speedNow = 0;
  pollGamepad(dt);
  if (state.started && !dialogueOpen) {
    fwd.set(-Math.sin(state.yaw), 0, -Math.cos(state.yaw));
    right.set(-fwd.z, 0, fwd.x);
    move.set(0, 0, 0);
    if (keys.KeyW || keys.ArrowUp) move.add(fwd);
    if (keys.KeyS || keys.ArrowDown) move.sub(fwd);
    if (keys.KeyD || keys.ArrowRight) move.add(right);
    if (keys.KeyA || keys.ArrowLeft) move.sub(right);
    let joyMag = 0;
    if (touch.active) {
      joyMag = Math.min(Math.hypot(touch.x, touch.y), 1);
      move.addScaledVector(fwd, -touch.y).addScaledVector(right, touch.x);
    }
    if (pad.active) {
      joyMag = Math.max(joyMag, Math.min(Math.hypot(pad.x, pad.y), 1));
      move.addScaledVector(fwd, -pad.y).addScaledVector(right, pad.x);
    }
    const sprinting = state.posture === 0 && ((keys.ShiftLeft || keys.ShiftRight) || touch.sprint || joyMag > 0.93)
      && state.stamina > 1 && move.lengthSq() > 0;
    if (move.lengthSq() > 0) {
      move.normalize();
      speedNow = (sprinting ? 10.5 : 6.2) * (state.posture === 1 ? 0.55 : state.posture === 2 ? 0.3 : 1)
        * (joyMag && !keys.KeyW && !keys.KeyA && !keys.KeyS && !keys.KeyD ? Math.max(joyMag, 0.35) : 1);
      if (sprinting) state.stamina = Math.max(0, state.stamina - dt * 16);
      state.vel = state.vel || new THREE.Vector3();
      state.vel.lerp(move.clone().multiplyScalar(speedNow), Math.min(1, dt * 10));
      pos.addScaledVector(state.vel, dt);
      const targetRot = Math.atan2(move.x, move.z);
      let diff = targetRot - player.group.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      player.group.rotation.y += diff * Math.min(1, dt * 12);
      state.walkPhase += dt * (sprinting ? 13 : 9.5);
      state.stepTimer -= dt * (sprinting ? 1.5 : 1);
      if (state.grounded && state.stepTimer <= 0) {
        state.stepTimer = 0.42;
        AudioSys.step(Math.hypot(pos.x, pos.z) < 15 ? 'stone' : 'grass');
      }
    }
    if (move.lengthSq() === 0 && state.vel) { // glide to a stop
      state.vel.multiplyScalar(Math.max(0, 1 - dt * 9));
      if (state.vel.lengthSq() > 0.02) pos.addScaledVector(state.vel, dt);
    }
    if ((keys.Space || touch.jump) && state.grounded) {
      if (state.posture !== 0) setPosture(0); // jump button stands you up first
      else { state.velY = 8.6; state.grounded = false; }
    }
    touch.jump = false;
  }
  // gravity + ground (terrain or shallow water)
  const groundY = Math.max(terrainHeight(pos.x, pos.z), WATER_Y - 0.25);
  if (!state.grounded || pos.y > groundY) {
    state.velY -= 24 * dt; pos.y += state.velY * dt;
    if (pos.y <= groundY) { pos.y = groundY; state.velY = 0; state.grounded = true; }
  } else pos.y = groundY;
  // world bounds + circle colliders
  const dc = Math.hypot(pos.x, pos.z);
  if (dc > 102) { pos.x *= 102 / dc; pos.z *= 102 / dc; }
  for (const c of colliders) {
    const dx = pos.x - c.x, dz = pos.z - c.z, d2 = dx * dx + dz * dz, min = c.r + 0.45;
    if (d2 < min * min && d2 > 0.0001) {
      const d = Math.sqrt(d2);
      pos.x = c.x + dx / d * min; pos.z = c.z + dz / d * min;
    }
  }
  // regen
  state.stamina = Math.min(100, state.stamina + dt * (speedNow > 7 ? 2 : 11));
  state.hp = Math.min(state.maxHp, state.hp + dt * 1.1);
  state.castCooldown = Math.max(0, state.castCooldown - dt);
  state.hurtCooldown = Math.max(0, state.hurtCooldown - dt);
  if ((elapsed * 10 | 0) !== ((elapsed - dt) * 10 | 0)) updateHUD();

  /* --- character animation --- */
  const swing = speedNow > 0 && state.grounded ? Math.sin(state.walkPhase) * 0.75 : 0;
  player.legL.rotation.x = swing; player.legR.rotation.x = -swing;
  player.armL.rotation.x = -swing * 0.8;
  castAnim = Math.max(0, castAnim - dt * 3.2);
  player.armR.rotation.x = castAnim > 0 ? -2.2 * Math.sin(castAnim * Math.PI) : swing * 0.8;
  const flap = Math.sin(elapsed * (state.grounded ? 2.2 : 9)) * (state.grounded ? 0.1 : 0.42);
  if (player.wingL) { player.wingL.rotation.z = -0.25 - flap; player.wingR.rotation.z = 0.25 + flap; }
  player.group.position.y += state.grounded ? Math.abs(Math.sin(state.walkPhase)) * (speedNow > 0 ? 0.07 : 0.015) : 0;
  if (warrior) {
    const targetTilt = state.posture === 2 ? 1.32 : state.posture === 1 ? 0.42
      : speedNow > 0 ? 0.1 + speedNow * 0.012 : Math.sin(elapsed * 1.8) * 0.015;
    warrior.rotation.x = lerp(warrior.rotation.x, targetTilt - castAnim * 0.35, Math.min(1, dt * 9));
    warrior.rotation.z = speedNow > 0 && state.posture === 0
      ? Math.sin(state.walkPhase) * 0.045 : lerp(warrior.rotation.z, 0, Math.min(1, dt * 8));
    warrior.position.y = lerp(warrior.position.y,
      state.posture === 2 ? 0.32 : state.posture === 1 ? -0.52 : 0, Math.min(1, dt * 9));
    const squash = state.posture === 1 ? 0.78 : 1;
    warrior.scale.y = lerp(warrior.scale.y, squash, Math.min(1, dt * 9));
  }

  /* --- camera follow (terrain-aware) --- */
  const camTarget = pos.clone().add(new THREE.Vector3(0, state.posture === 2 ? 0.9 : state.posture === 1 ? 1.45 : 2.1, 0));
  const camPos = camTarget.clone().add(new THREE.Vector3(
    Math.sin(state.yaw) * Math.cos(state.pitch),
    Math.sin(state.pitch),
    Math.cos(state.yaw) * Math.cos(state.pitch)).multiplyScalar(state.dist));
  camPos.y = Math.max(camPos.y, terrainHeight(camPos.x, camPos.z) + 0.7);
  camera.position.lerp(camPos, 1 - Math.exp(-dt * 8));
  camera.lookAt(camTarget);
  const targetFov = speedNow > 8 ? 63 : 58;
  if (Math.abs(camera.fov - targetFov) > 0.05) {
    camera.fov = lerp(camera.fov, targetFov, Math.min(1, dt * 4));
    camera.updateProjectionMatrix();
  }
  sun.position.copy(pos).addScaledVector(sunDir, 90);
  sun.target.position.copy(pos);

  /* --- NPCs: gentle patrol + face player --- */
  for (const npc of npcs) {
    const t = elapsed * 0.22 + npc.phase;
    const tx = npc.home.x + Math.sin(t) * 2.2, tz = npc.home.y + Math.cos(t * 0.8) * 1.6;
    const dx = tx - npc.group.position.x, dz = tz - npc.group.position.z;
    npc.group.position.x += dx * dt * 0.7; npc.group.position.z += dz * dt * 0.7;
    npc.group.position.y = terrainHeight(npc.group.position.x, npc.group.position.z);
    const dPlayer = npc.group.position.distanceTo(pos);
    if (dPlayer < 6) npc.group.rotation.y = Math.atan2(pos.x - npc.group.position.x, pos.z - npc.group.position.z);
    else if (Math.abs(dx) + Math.abs(dz) > 0.05) npc.group.rotation.y = Math.atan2(dx, dz);
    const s = Math.sin(elapsed * 6 + npc.phase) * 0.35;
    npc.armL.rotation.x = s; npc.armR.rotation.x = -s; npc.legL.rotation.x = -s; npc.legR.rotation.x = s;
  }
  const near = state.started && !dialogueOpen ? nearestNpc() : null;
  $('prompt').style.display = near ? 'block' : 'none';
  if (near) $('prompt').textContent = `[E] Talk to ${near.name}`;

  /* --- crystals --- */
  for (const c of crystals) {
    if (!c.alive) continue;
    c.mesh.rotation.y += dt * 1.1;
    c.mesh.position.y = c.baseY + Math.sin(elapsed * 1.6 + c.phase) * 0.28;
    c.light.position.y = c.mesh.position.y;
    c.light.intensity = 14 + Math.sin(elapsed * 3 + c.phase) * 5;
  }

  /* --- slimes: hop toward player when close, wander otherwise --- */
  for (let i = slimes.length - 1; i >= 0; i--) {
    const s = slimes[i], p = s.group.position;
    const dPlayer = Math.hypot(pos.x - p.x, pos.z - p.z);
    s.hop += dt * 1.7;
    if (s.hop > 1) {
      s.hop = 0;
      s.dir = dPlayer < 17 ? Math.atan2(pos.x - p.x, pos.z - p.z) : s.dir + rr(-0.9, 0.9);
    }
    const hopAir = Math.sin(Math.min(s.hop, 1) * Math.PI);
    if (state.started && dPlayer > 1.15) {
      p.x += Math.sin(s.dir) * dt * 3.1 * hopAir;
      p.z += Math.cos(s.dir) * dt * 3.1 * hopAir;
    }
    p.y = Math.max(terrainHeight(p.x, p.z), WATER_Y - 0.2) + 0.5 + hopAir * 0.75;
    s.group.rotation.y = s.dir;
    s.mesh.scale.y = 0.78 - hopAir * 0.16;
    if (state.started && dPlayer < 1.25 && state.hurtCooldown <= 0) {
      state.hurtCooldown = 1.1; state.hp -= 8;
      AudioSys.hit(); burst(pos.clone().add(new THREE.Vector3(0, 1.4, 0)), 0xff5544, 16, 3.5);
      if (state.hp <= 0) {
        state.hp = state.maxHp * 0.6;
        pos.set(0, terrainHeight(0, 8), 8);
        toast('💫 You fainted and woke in the village. The vale is forgiving.', 4200);
      } else toast('💢 A slime bonked you! (-8 HP)', 1500);
      updateHUD();
    }
  }

  /* --- projectiles + bursts --- */
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const pr = projectiles[i];
    pr.life -= dt;
    pr.mesh.position.addScaledVector(pr.vel, dt);
    pr.light.position.copy(pr.mesh.position);
    if ((elapsed * 30 | 0) % 2 === 0) burst(pr.mesh.position, pr.element.color, 2, 0.7);
    let dead = pr.life <= 0 || pr.mesh.position.y < terrainHeight(pr.mesh.position.x, pr.mesh.position.z);
    if (!dead) for (const c of crystals) {
      if (c.alive && pr.mesh.position.distanceTo(c.mesh.position) < 1.45) { damageCrystal(c, pr.element); dead = true; break; }
    }
    if (!dead) for (let j = slimes.length - 1; j >= 0; j--) {
      const s = slimes[j];
      if (pr.mesh.position.distanceTo(s.group.position) < 1.05) {
        s.hp -= pr.element.name === 'Fire' ? 2 : 1;
        burst(s.group.position, pr.element.color, 24, 4); AudioSys.hit(); dead = true;
        if (s.hp <= 0) {
          scene.remove(s.group); slimes.splice(j, 1);
          state.slimesDefeated++; gainXP(18);
          toast('🟢 Slime defeated! +18 XP', 1600);
          setTimeout(spawnSlime, 6000);
        }
        break;
      }
    }
    if (dead) { scene.remove(pr.mesh, pr.light); projectiles.splice(i, 1); }
  }
  for (let i = bursts.length - 1; i >= 0; i--) {
    const b = bursts[i]; b.life -= dt;
    const attr = b.points.geometry.attributes.position;
    for (let j = 0; j < b.v.length; j++) {
      b.v[j].y -= 5.5 * dt;
      attr.setXYZ(j, attr.getX(j) + b.v[j].x * dt, attr.getY(j) + b.v[j].y * dt, attr.getZ(j) + b.v[j].z * dt);
    }
    attr.needsUpdate = true;
    b.points.material.opacity = Math.max(b.life / 0.85, 0);
    if (b.life <= 0) { scene.remove(b.points); b.points.geometry.dispose(); bursts.splice(i, 1); }
  }

  /* --- ambient life --- */
  for (const c of clouds) { c.position.x += dt * 1.1; if (c.position.x > 240) c.position.x = -240; }
  const water = scene.getObjectByName('water');
  if (water) { water.position.y = WATER_Y + Math.sin(elapsed * 0.9) * 0.045;
    water.material.bumpMap.offset.set(elapsed * 0.008, elapsed * 0.005); }
  const pollen = scene.getObjectByName('pollen');
  if (pollen) { pollen.rotation.y = elapsed * 0.012; pollen.position.y = Math.sin(elapsed * 0.5) * 0.35; }

  // Auto quality: step down if the device struggles, up if it cruises.
  if ($('quality').value === 'auto') {
    fpsFrames++; fpsTime += dt;
    if (fpsTime >= 3) {
      const fps = fpsFrames / fpsTime; fpsFrames = 0; fpsTime = 0;
      const tiers = ['low', 'medium', 'high'], i = tiers.indexOf(autoTier);
      if (fps < 38 && i > 0) { autoTier = tiers[i - 1]; applyQuality(autoTier); }
      else if (fps > 57 && i < 2) { autoTier = tiers[i + 1]; applyQuality(autoTier); }
    }
  }
  minimapTimer -= dt;
  if (minimapTimer <= 0) { minimapTimer = 0.12; drawMinimap(); }
  if (useBloom) composer.render(); else renderer.render(scene, camera);
}
camera.position.set(0, 6, 20);
animate();
